#!/usr/bin/env node
/*
 * 퀴즈 관리자 도구 (로컬 PC에서만 실행)
 *
 *   node quiz-admin.mjs check                 data/src/*.json 검증만 (인증 불필요)
 *   node quiz-admin.mjs upload                검증 후 Firestore questions 컬렉션에 업로드 (로컬에 없는 문서는 삭제)
 *   node quiz-admin.mjs approve <이메일...>   승인 명단에 추가
 *   node quiz-admin.mjs revoke <이메일...>    승인 명단에서 삭제
 *   node quiz-admin.mjs list                  승인 명단 보기
 *
 * 인증: Firebase 서비스 계정 키(JSON) 경로를 --key 로 주거나 GOOGLE_APPLICATION_CREDENTIALS 환경변수로 지정.
 *       키 파일은 관리자 권한 전체를 가지므로 저장소 폴더 밖에 두고 절대 커밋하지 마세요.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(HERE, '..', 'data', 'src');
const MAX_DOC_BYTES = 900 * 1024; // Firestore 문서 한도(1 MiB)보다 여유 있게
const EMAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

function fail(msg) { console.error('오류: ' + msg); process.exit(1); }

function parseArgs(argv) {
  const out = { cmd: argv[0], rest: [], key: process.env.GOOGLE_APPLICATION_CREDENTIALS || '' };
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--key') out.key = argv[++i] || '';
    else out.rest.push(argv[i]);
  }
  return out;
}

/* ---------- 문제 검증 (예전 build-data.ps1 과 같은 기준 + 과목 번호 확인) ---------- */
function loadSources() {
  let names;
  try {
    names = readdirSync(SRC_DIR).filter((n) => n.toLowerCase().endsWith('.json')).sort();
  } catch (e) {
    fail(`문제 폴더를 찾을 수 없어요: ${SRC_DIR}`);
  }
  if (!names.length) fail(`문제 파일(*.json)이 없어요: ${SRC_DIR}`);

  const seen = new Map();
  const docs = [];
  for (const name of names) {
    const docId = basename(name, '.json');
    if (!/^[A-Za-z0-9_-]+$/.test(docId)) fail(`파일 이름은 영문·숫자·-·_ 만 쓸 수 있어요: ${name}`);
    let items;
    try {
      items = JSON.parse(readFileSync(join(SRC_DIR, name), 'utf8').replace(/^\uFEFF/, ''));
    } catch (e) {
      fail(`${name}: JSON 형식이 올바르지 않아요 (${e.message})`);
    }
    if (!Array.isArray(items)) fail(`${name}: 최상위가 배열이어야 해요`);
    for (const x of items) {
      const id = x && x.id;
      const ok = x && typeof id === 'string' && id &&
        [1, 2, 3, 4].includes(x.subject) &&
        Array.isArray(x.choices) && x.choices.length === 4 &&
        Number.isInteger(x.answer) && x.answer >= 1 && x.answer <= 4 &&
        x.question && x.explanation;
      if (!ok) fail(`${name}: 형식이 올바르지 않은 문항 (${id || '(id 없음)'})`);
      if (seen.has(id)) fail(`중복 id ${id}: ${seen.get(id)}, ${name}`);
      seen.set(id, name);
    }
    const data = JSON.stringify(items);
    const bytes = Buffer.byteLength(data, 'utf8');
    if (bytes > MAX_DOC_BYTES) fail(`${name}: ${bytes} bytes — 문서 하나 한도를 넘어요. 파일을 나눠 주세요.`);
    docs.push({ id: docId, name, items, data, bytes });
  }
  return docs;
}

function printSummary(docs) {
  for (const d of docs) console.log(`${d.name.padEnd(12)} ${String(d.items.length).padStart(4)}문항  ${(d.bytes / 1024).toFixed(1).padStart(7)} KB`);
  const total = docs.reduce((s, d) => s + d.items.length, 0);
  console.log(`합계 ${docs.length}개 문서 · ${total}문항`);
}

/* ---------- Firebase Admin ---------- */
async function connect(keyPath) {
  if (!keyPath) fail('서비스 계정 키가 필요해요. --key <키.json> 또는 GOOGLE_APPLICATION_CREDENTIALS 를 지정하세요.');
  let key;
  try { key = JSON.parse(readFileSync(keyPath, 'utf8')); } catch (e) { fail(`키 파일을 읽지 못했어요: ${keyPath}`); }
  if (key.type !== 'service_account' || !key.project_id) fail('서비스 계정 키(JSON) 파일이 아니에요.');
  let app, fs;
  try {
    app = await import('firebase-admin/app');
    fs = await import('firebase-admin/firestore');
  } catch (e) {
    fail('firebase-admin 이 설치되지 않았어요. admin 폴더에서 npm install 을 먼저 실행하세요.');
  }
  // cert(key)로 넘기면 내부 라이브러리가 "`credentials` option is deprecated" 경고를 띄우므로,
  // 같은 키 파일을 기본 인증 경로(GOOGLE_APPLICATION_CREDENTIALS)로 읽게 한다
  process.env.GOOGLE_APPLICATION_CREDENTIALS = keyPath;
  const fbApp = app.initializeApp({ credential: app.applicationDefault(), projectId: key.project_id });
  console.log(`프로젝트: ${key.project_id}`);
  // 기본 통신(gRPC)은 HTTP/2가 필요해서, HTTP/2를 막는 보안 장비(회사망 TLS 검사 등)가 있으면
  // "14 UNAVAILABLE ... Protocol error"로 실패한다. 이 도구는 실시간 구독을 쓰지 않으므로 REST(HTTP/1.1)로 통신한다.
  return fs.initializeFirestore(fbApp, { preferRest: true });
}

function normEmails(list) {
  if (!list.length) fail('이메일을 하나 이상 적어 주세요.');
  return list.map((e) => {
    const v = String(e).trim().toLowerCase();
    if (!EMAIL_RE.test(v)) fail(`이메일 형식이 아니에요: ${e}`);
    return v;
  });
}

async function upload(db, docs) {
  const col = db.collection('questions');
  const existing = await col.listDocuments();
  const keep = new Set(docs.map((d) => d.id));
  const stale = existing.filter((r) => !keep.has(r.id));
  const batch = db.batch();
  const now = Date.now();
  for (const d of docs) batch.set(col.doc(d.id), { data: d.data, count: d.items.length, updatedAt: now });
  for (const r of stale) batch.delete(r);
  await batch.commit();
  console.log(`업로드 완료: ${docs.length}개 문서` + (stale.length ? `, 삭제: ${stale.map((r) => r.id).join(', ')}` : ''));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  switch (args.cmd) {
    case 'check': {
      printSummary(loadSources());
      console.log('검증 통과');
      break;
    }
    case 'upload': {
      const docs = loadSources();
      printSummary(docs);
      const db = await connect(args.key);
      await upload(db, docs);
      break;
    }
    case 'approve': {
      const emails = normEmails(args.rest);
      const db = await connect(args.key);
      const batch = db.batch();
      for (const e of emails) batch.set(db.collection('allowedUsers').doc(e), { approvedAt: Date.now() });
      await batch.commit();
      console.log('승인했어요: ' + emails.join(', '));
      break;
    }
    case 'revoke': {
      const emails = normEmails(args.rest);
      const db = await connect(args.key);
      const batch = db.batch();
      for (const e of emails) batch.delete(db.collection('allowedUsers').doc(e));
      await batch.commit();
      console.log('승인을 취소했어요: ' + emails.join(', '));
      break;
    }
    case 'list': {
      const db = await connect(args.key);
      const snap = await db.collection('allowedUsers').get();
      if (snap.empty) console.log('(승인된 계정 없음)');
      snap.forEach((d) => {
        const t = d.get('approvedAt');
        console.log(d.id + (t ? '  ' + new Date(t).toLocaleString('ko-KR') : ''));
      });
      break;
    }
    default:
      console.log('사용법: node quiz-admin.mjs <check|upload|approve|revoke|list> [이메일...] [--key 키.json]');
      process.exit(args.cmd ? 1 : 0);
  }
}

main().catch((e) => {
  const msg = e && e.message ? e.message : String(e);
  if (/SELF_SIGNED_CERT|UNABLE_TO_GET_ISSUER_CERT|self-signed certificate/i.test(msg)) {
    fail(msg + "\n→ 회사망 인증서 검사 때문일 수 있어요. PowerShell에서 $env:NODE_OPTIONS='--use-system-ca' 를 먼저 실행하세요.");
  }
  if (/invalid_grant|account not found|Invalid JWT|invalid authentication credentials/i.test(msg)) {
    fail(msg + '\n→ 서비스 계정 키가 잘못됐거나 삭제된 키예요. Firebase 콘솔에서 새 키를 받아 주세요.');
  }
  fail(msg);
});
