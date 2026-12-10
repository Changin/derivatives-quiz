#!/usr/bin/env node
/*
 * 퀴즈 관리자 도구 (로컬 PC에서만 실행)
 *
 *   node quiz-admin.mjs check                 data/src/*.json 검증만 (인증 불필요)
 *   node quiz-admin.mjs classify [--write]    ref 의 교안·페이지로 섹션(sec)을 계산해 보여줌. --write 면 sec 없는 문항에 채워 저장
 *                                             (--force 를 함께 주면 이미 있는 sec 도 다시 계산한 값으로 덮어씀)
 *   node quiz-admin.mjs upload                검증 후 Firestore questions 컬렉션에 업로드 (로컬에 없는 문서는 삭제)
 *   node quiz-admin.mjs approve <이메일...>   승인 명단에 추가
 *   node quiz-admin.mjs revoke <이메일...>    승인 명단에서 삭제
 *   node quiz-admin.mjs list                  승인 명단 보기
 *
 * 인증: Firebase 서비스 계정 키(JSON) 경로를 --key 로 주거나 GOOGLE_APPLICATION_CREDENTIALS 환경변수로 지정.
 *       키 파일은 관리자 권한 전체를 가지므로 저장소 폴더 밖에 두고 절대 커밋하지 마세요.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(HERE, '..', 'data', 'src');
const TAXONOMY_FILE = join(HERE, '..', 'js', 'taxonomy.js');
const MAX_DOC_BYTES = 900 * 1024; // Firestore 문서 한도(1 MiB)보다 여유 있게
const EMAIL_RE = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

function fail(msg) { console.error('오류: ' + msg); process.exit(1); }

function parseArgs(argv) {
  const out = { cmd: argv[0], rest: [], key: process.env.GOOGLE_APPLICATION_CREDENTIALS || '', write: false, force: false };
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--key') out.key = argv[++i] || '';
    else if (argv[i] === '--write') out.write = true;
    else if (argv[i] === '--force') out.force = true;
    else out.rest.push(argv[i]);
  }
  return out;
}

/* ---------- 과목 > 단원 > 섹션 구조 (앱과 같은 js/taxonomy.js 를 읽음) ---------- */
function loadTaxonomy() {
  const ctx = { window: {} };
  try {
    vm.runInNewContext(readFileSync(TAXONOMY_FILE, 'utf8'), ctx, { filename: TAXONOMY_FILE });
  } catch (e) {
    fail(`섹션 구조 파일을 읽지 못했어요: ${TAXONOMY_FILE} (${e.message})`);
  }
  const tax = ctx.window.TAXONOMY;
  if (!Array.isArray(tax)) fail('js/taxonomy.js 에 window.TAXONOMY 배열이 없어요.');
  const secs = new Map();   // id → { subject, unit, section }
  const units = [];
  for (const s of tax) for (const u of s.units) {
    units.push({ ...u, subject: s.subject });
    u.sections.forEach((sec, i) => {
      if (secs.has(sec.id)) fail(`js/taxonomy.js: 섹션 id 중복 ${sec.id}`);
      if (i > 0 && !(sec.from > u.sections[i - 1].from)) fail(`js/taxonomy.js: ${sec.id} 시작 페이지가 앞 섹션보다 커야 해요`);
      secs.set(sec.id, { subject: s.subject, unit: u, section: sec });
    });
  }
  return { secs, units };
}

/* ref 예: "1과목_03 금리선물옵션 p.43~44", "s4_law p.014 관련문항" → 교안(단원)과 첫 페이지로 섹션을 정한다 */
function classifyItem(q, tax) {
  const ref = String(q.ref || '');
  const unit = tax.units.find((u) => u.refs.some((k) => ref.startsWith(k + ' ') || ref === k));
  if (!unit) return { error: `ref 의 교안을 알 수 없음: "${ref}"` };
  if (unit.subject !== q.subject) return { error: `과목 불일치: ${q.subject}과목 문항인데 ref 는 ${unit.subject}과목 교안 (${ref})` };
  const m = ref.match(/p\.?\s*0*(\d+)/);
  if (!m) return { error: `ref 에 페이지가 없음: "${ref}"` };
  const page = Number(m[1]);
  if (page < 1 || page > unit.pages) return { error: `페이지 범위 밖: p.${page} (교안 ${unit.pages}쪽) "${ref}"` };
  let sec = unit.sections[0];
  for (const s of unit.sections) if (s.from <= page) sec = s;
  return { sec: sec.id, unit, page };
}

/* ---------- 문제 검증 (예전 build-data.ps1 과 같은 기준 + 과목 번호·섹션 확인) ---------- */
function loadSources(opts = {}) {
  const tax = opts.requireSec === false ? null : loadTaxonomy();
  const noSec = [];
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
      if (tax) {
        if (x.sec === undefined) noSec.push(id);
        else {
          const s = tax.secs.get(x.sec);
          if (!s) fail(`${name}: ${id} 의 sec "${x.sec}" 은 js/taxonomy.js 에 없는 섹션이에요`);
          if (s.subject !== x.subject) fail(`${name}: ${id} 는 ${x.subject}과목인데 sec ${x.sec} 은 ${s.subject}과목 섹션이에요`);
        }
      }
    }
    const data = JSON.stringify(items);
    const bytes = Buffer.byteLength(data, 'utf8');
    if (bytes > MAX_DOC_BYTES) fail(`${name}: ${bytes} bytes — 문서 하나 한도를 넘어요. 파일을 나눠 주세요.`);
    docs.push({ id: docId, name, items, data, bytes });
  }
  if (noSec.length) {
    fail(`섹션(sec)이 없는 문항 ${noSec.length}개: ${noSec.slice(0, 8).join(', ')}${noSec.length > 8 ? ' …' : ''}\n` +
      '→ node quiz-admin.mjs classify 로 확인한 뒤 classify --write 로 채우세요.');
  }
  return docs;
}

/* sec 키를 chapter 바로 뒤에 넣어 원래 필드 순서를 유지 */
function withSec(q, sec) {
  const o = {};
  let placed = false;
  for (const [k, v] of Object.entries(q)) {
    if (k === 'sec') continue;
    o[k] = v;
    if (k === 'chapter') { o.sec = sec; placed = true; }
  }
  if (!placed) o.sec = sec;
  return o;
}

function classify(args) {
  const tax = loadTaxonomy();
  const docs = loadSources({ requireSec: false });
  const counts = new Map();
  const errors = [];
  const changed = [];
  const kept = [];
  for (const d of docs) {
    d.next = d.items.map((q) => {
      // 이미 sec 이 있으면(직접 고친 값 포함) 그대로 둔다. --force 일 때만 페이지 기준 값으로 다시 계산
      if (q.sec !== undefined && !args.force) {
        counts.set(q.sec, (counts.get(q.sec) || 0) + 1);
        const r = classifyItem(q, tax);
        if (!r.error && r.sec !== q.sec) kept.push(`${q.id}: ${q.sec} 유지 (페이지 기준이면 ${r.sec})`);
        return q;
      }
      const r = classifyItem(q, tax);
      if (r.error) { errors.push(`${d.name} ${q.id}: ${r.error}`); return q; }
      counts.set(r.sec, (counts.get(r.sec) || 0) + 1);
      if (q.sec === r.sec) return q;
      changed.push(`${q.id}: ${q.sec || '(없음)'} → ${r.sec}`);
      return withSec(q, r.sec);
    });
  }
  for (const s of tax.units) {
    const n = s.sections.reduce((a, x) => a + (counts.get(x.id) || 0), 0);
    console.log(`${s.subject}과목 ${s.id} ${s.name} (${n})`);
    for (const x of s.sections) console.log(`    ${x.id.padEnd(7)} ${String(counts.get(x.id) || 0).padStart(4)}  ${x.name}`);
  }
  console.log(`분류 ${[...counts.values()].reduce((a, b) => a + b, 0)}문항 · 새로 채울 문항 ${changed.length}개 · 직접 정한 sec 유지 ${kept.length}개 · 문제 ${errors.length}건`);
  kept.forEach((e) => console.log('  = ' + e));
  errors.forEach((e) => console.log('  ! ' + e));
  if (!args.write) { if (changed.length) console.log('저장하려면 --write 를 붙여 다시 실행하세요.'); return; }
  if (errors.length) fail('분류하지 못한 문항이 있어 저장하지 않았어요. ref 를 고치거나 sec 을 직접 넣어 주세요.');
  let files = 0;
  for (const d of docs) {
    if (d.next.every((q, i) => q === d.items[i])) continue;
    const raw = readFileSync(join(SRC_DIR, d.name), 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const text = JSON.stringify(d.next, null, 2).replace(/\n/g, eol) + (/\r?\n$/.test(raw) ? eol : '');
    writeFileSync(join(SRC_DIR, d.name), text, 'utf8');
    files++;
  }
  console.log(`저장 완료: ${files}개 파일, ${changed.length}문항에 sec 기록`);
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
    case 'classify': {
      classify(args);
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
      console.log('사용법: node quiz-admin.mjs <check|classify|upload|approve|revoke|list> [이메일...] [--write] [--force] [--key 키.json]');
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
