# 파생상품투자권유자문인력 랜덤 퀴즈

문제는 저장소에 없고 Firestore에만 있습니다. **관리자가 승인한 Google 계정으로 로그인해야** 문제를 볼 수 있습니다. 로그인하지 않은 게스트나 승인되지 않은 계정에게는 문제를 보내지 않습니다. 이 검사는 Firestore 보안 규칙이 Google 서버에서 합니다.

## 구성
- `index.html` · `css/style.css` · `js/app.js` — 앱
- `js/cloud.js` · `js/firebase-config.js` — 구글 로그인, 승인 확인, 문제·기록 불러오기(Firebase)
- `js/taxonomy.js` — 과목 > 단원 > 섹션 구조 (앱 화면과 관리자 도구가 같이 사용)
- `firestore.rules` — Firestore 보안 규칙 (승인된 계정만 문제·기록 접근)
- `admin/quiz-admin.mjs` — 로컬 관리자 도구 (문제 검증·업로드, 사용자 승인·취소)
- `data/src/*.json` — 단원별 원본 문제 파일. **로컬에만 두고 git에는 올리지 않습니다** (`.gitignore`)

## Firestore 데이터 구조
| 경로 | 내용 | 앱에서 접근 |
|---|---|---|
| `questions/{원본 파일 이름}` | `data`: 문항 배열 JSON 문자열, `count`, `updatedAt` | 승인된 계정만 읽기 |
| `allowedUsers/{소문자 이메일}` | 문서가 있으면 승인. `approvedAt` | 불가 (관리자 도구·콘솔로만) |
| `users/{uid}` | 학습 기록 `data`(JSON 문자열), `updatedAt` | 승인된 본인만 읽기·쓰기 |

승인 조건은 세 가지입니다. Google 로그인을 했고, 이메일이 인증돼 있고(`email_verified`), `allowedUsers/{이메일}` 문서가 있어야 합니다. 승인을 취소하면 그 계정은 다음 요청부터 문제와 기록을 모두 읽을 수 없습니다.

## 최초 설정 (1회)
1. [Firebase 콘솔](https://console.firebase.google.com) > Authentication > Sign-in method에서 **Google**을 사용 설정합니다.
2. Authentication > Settings > 승인된 도메인에 배포 주소(예: `아이디.github.io`)를 추가합니다. 로컬 테스트용 `localhost`는 기본으로 들어 있습니다.
3. Firestore Database > 규칙 탭에 `firestore.rules` 내용을 붙여넣고 **게시**합니다.
4. 프로젝트 설정 > 서비스 계정 > **새 비공개 키 생성**으로 키(JSON)를 받습니다.
   - 이 키는 프로젝트 전체 관리자 권한을 가집니다. **저장소 폴더 밖**(예: `C:\Users\<사용자>\keys\`)에 두고, 절대 커밋하거나 공유하지 마세요.
5. 관리자 도구를 설치합니다 (Node.js 22 이상 필요).
   ```powershell
   cd admin
   npm.cmd install
   ```

## 관리자 도구 사용법
`admin` 폴더에서 실행합니다. 키 경로는 매번 `--key`로 주거나, 세션마다 한 번 환경변수로 지정합니다.

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\Users\<사용자>\keys\derivatives-quiz-xxxx.json'

node quiz-admin.mjs check                      # data/src/*.json 검증만 (키 불필요)
node quiz-admin.mjs classify [--write]         # 섹션(sec) 미리보기 / sec 없는 문항에 채우기 (키 불필요)
node quiz-admin.mjs upload                     # 검증 후 업로드 (로컬에 없는 문서는 Firestore에서도 삭제)
node quiz-admin.mjs approve friend@gmail.com   # 승인 (여러 개 가능)
node quiz-admin.mjs revoke friend@gmail.com    # 승인 취소
node quiz-admin.mjs list                       # 승인 명단
```

- 이메일은 소문자로 바꿔 저장합니다. 상대방이 로그인할 Google 계정 이메일을 그대로 받으면 됩니다.
- Firebase 콘솔에서 직접 승인해도 됩니다. `allowedUsers` 컬렉션에 문서 ID를 **소문자 이메일**로 해서 문서를 추가하면 됩니다. 필드는 아무거나 상관없습니다.
- PowerShell에서 `npm`이 실행 정책 오류로 막히면 `npm.cmd`로 실행하세요.
- 회사망처럼 인증서를 검사하는 네트워크에서 `SELF_SIGNED_CERT_IN_CHAIN` 오류가 나면 `$env:NODE_OPTIONS='--use-system-ca'`를 먼저 실행하세요.
- 관리자 도구는 Firestore와 HTTP/1.1(REST)로 통신합니다. 기본 방식(gRPC)은 HTTP/2가 필요한데, HTTP/2를 막는 보안 장비가 있으면 `14 UNAVAILABLE ... Protocol error`로 실패하기 때문입니다.

## 문제 수정·추가
1. `data/src/` 아래 JSON 파일을 고칩니다. 새 파일을 추가해도 됩니다. 파일 이름은 영문·숫자·`-`·`_`만 쓸 수 있고, 파일 하나가 Firestore 문서 하나가 됩니다(파일당 900KB 이하).
2. `node quiz-admin.mjs check`로 검증합니다.
3. `node quiz-admin.mjs upload`로 올립니다. 사용자는 새로고침하면 바뀐 문제를 받습니다.

`data/src/`는 git에 올리지 않습니다. 원본 파일은 따로 백업해 두세요.

## 문제 출처 선택
- 시작 화면의 **문제 출처**에서 **교안 문제**, **자체 제작**, **둘 다** 중 하나를 고릅니다. 출제범위·풀이 방식과 함께 적용됩니다.
- 문항에 `source` 필드(예: `"예제"`, `"확인문제"`)가 있으면 교안 문제, 없으면 자체 제작 문제로 분류합니다. 새 문제를 추가할 때 이 기준에 맞춰 `source`를 넣거나 빼 주세요.
- 고른 값은 학습 기록과 함께 계정에 저장됩니다. 출처를 바꾸면 이어풀기 덱이 새로 만들어집니다.

## 단원·섹션 선택
- 출제범위의 과목 카드 아래 **단원·섹션 선택**을 펼치면 단원(교안 한 권)과 섹션(교안의 장)을 골라 풀 수 있습니다. 단원을 누르면 그 단원 섹션을 한꺼번에 고르거나 풉니다. 숫자는 `푼 문항/전체 문항`입니다.
- 구조는 `js/taxonomy.js`에 있습니다. 과목 > 단원 > 섹션 순서이고, 섹션마다 교안 시작 페이지(`from`)가 적혀 있습니다.
- 문항마다 `sec` 필드(섹션 id, 예: `"1-3-2"`)가 있어야 합니다. `check`는 `sec`이 없거나 구조에 없는 값이면 실패합니다.
- 새 문항은 `node quiz-admin.mjs classify`로 확인하고 `classify --write`로 채웁니다. `ref`의 교안 이름과 첫 페이지로 섹션을 정합니다(예: `1과목_03 금리선물옵션 p.43` → 금리선물).
  - 이미 `sec`이 있는 문항은 건드리지 않습니다. 강의 끝 확인문제처럼 페이지가 다른 장에 걸린 문항은 `sec`을 직접 고쳐 두었고, 그 목록은 `classify` 실행 결과에 `유지`로 표시됩니다.
  - `--force`를 붙이면 직접 고친 값까지 모두 페이지 기준으로 다시 계산하니 주의하세요.

## 학습 기록
- 승인된 계정으로 로그인하면 푼 기록·오답·별표·이어풀기 상태가 Firestore `users/{uid}` 문서 하나에 자동 저장되고, 다른 기기에서도 이어집니다. 이름·이메일은 저장하지 않습니다.
- 로그아웃하면 화면과 메모리에서 문제와 기록을 모두 비웁니다.
- 로그인은 http(s) 주소에서만 동작합니다. `index.html`을 더블클릭(file://)해서 열면 로그인할 수 없어서 문제도 볼 수 없습니다. 로컬에서 확인하려면 `localhost` 서버로 여세요.

## 화면 테마 (기본 / 엑셀)
- 오른쪽 위 **엑셀** 버튼을 누르면 엑셀 통합 문서처럼 보이는 화면으로 바뀝니다(리본·수식 입력줄·눈금선·행/열 머리글·시트 탭). 다시 누르면(**기본**) 원래 화면으로 돌아옵니다.
- 엑셀 화면에서는 탭 제목도 `파생상품 자문인력.xlsx - Excel`로 바뀌고, 수식 입력줄에 현재 문제가 표시됩니다.
- 이 선택값만 브라우저 `localStorage`의 `dqz.skin`에 저장돼 다음에 열 때도 유지됩니다. 학습 기록과는 무관합니다.

## git 배포
이 `quiz` 폴더 자체가 git 저장소 루트입니다. 폴더 안 `.gitignore`가 아래를 제외합니다.
- 퀴즈 문제: `data/src/`, `data/questions.js`
- 비밀값·인증 파일: `.env*`, 서비스 계정 키(`serviceAccount*.json`, `*-adminsdk-*.json`), `.firebase/`, `.firebaserc`, `*.pem`, `*.key`
- 의존성: `node_modules/`
- 사용자 데이터 백업·내보내기: `progress*.json`, `user-data*/`, `*.backup`, `*.bak`
- 강의 교안 원본(`교안/`), `*.zip`, 로그, 로컬 도구 설정(`.claude/`, `.vscode/`, `.idea/`), OS 파일

`js/firebase-config.js`(공개용 식별자), `firestore.rules`, `admin/`의 스크립트와 `package*.json`은 커밋 대상입니다. 푸시 전 `git status`로 올라가는 파일을 한 번 확인하세요.
