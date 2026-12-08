# 파생상품투자권유자문인력 랜덤 퀴즈

서버 없이 `index.html`을 더블클릭해 브라우저(Chrome·Edge)에서 열면 게스트 모드로 바로 동작합니다. 구글 로그인은 웹(http/https)에 배포했을 때만 쓸 수 있습니다.

## 구성
- `index.html` · `css/style.css` · `js/app.js` — 앱
- `js/cloud.js` · `js/firebase-config.js` — 구글 로그인·계정별 저장(Firebase)
- `firestore.rules` — Firestore 보안 규칙(본인 문서만 접근)
- `data/questions.js` — 문제 데이터(자동 생성)
- `data/src/*.json` — 단원별 원본 문제 파일
- `build-data.ps1` — 원본 JSON을 검증해서 `data/questions.js`로 합치는 스크립트

## 문제 수정·추가
1. `data/src/` 아래 JSON 파일을 고칩니다.
2. PowerShell에서 실행합니다: `powershell -ExecutionPolicy Bypass -File .\build-data.ps1`

## 학습 기록 · 구글 로그인
- 로그인하지 않으면 푼 기록·오답·별표·이어풀기 상태가 **어디에도 저장되지 않습니다**(새로고침하면 초기화).
- Google로 로그인하면 계정(uid)별로 Firestore `users/{uid}` 문서 하나에 자동 저장되고, 다른 기기에서도 이어집니다. 이름·이메일은 저장하지 않습니다.
- 로그인은 http(s) 주소에서만 동작합니다. `index.html`을 더블클릭(file://)해서 열면 로그인 버튼이 동작하지 않습니다.

### 구글 로그인 설정 (최초 1회)
1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만들고 **웹 앱**을 추가합니다.
2. Authentication > Sign-in method에서 **Google**을 사용 설정합니다.
3. Authentication > Settings > 승인된 도메인에 배포 주소(예: `아이디.github.io`)를 추가합니다. 로컬 테스트용 `localhost`는 기본 포함입니다.
4. Firestore Database를 만들고, 규칙 탭에 `firestore.rules` 내용을 붙여넣어 게시합니다. **이 규칙이 본인 기록만 접근하도록 막는 핵심 보안 장치입니다.**
5. 웹 앱의 설정값을 `js/firebase-config.js`에 넣습니다. 이 값은 공개용 식별자라 git에 올려도 됩니다.

## 화면 테마 (기본 / 엑셀)
- 오른쪽 위 **엑셀** 버튼을 누르면 엑셀 통합 문서처럼 보이는 화면으로 바뀝니다(리본·수식 입력줄·눈금선·행/열 머리글·시트 탭). 다시 누르면(**기본**) 원래 화면으로 돌아옵니다.
- 엑셀 화면에서는 탭 제목도 `파생상품 자문인력.xlsx - Excel`로 바뀌고, 수식 입력줄에 현재 문제가 표시됩니다.
- 이 선택값만 브라우저 `localStorage`의 `dqz.skin`에 저장돼 다음에 열 때도 유지됩니다. 학습 기록과는 무관합니다.

## git 배포
이 `quiz` 폴더 자체가 git 저장소 루트입니다. 폴더 안 `.gitignore`가 아래를 제외합니다.
- 비밀값·인증 파일: `.env*`, 서비스 계정 키(`serviceAccount*.json`, `*-adminsdk-*.json`), `.firebase/`, `.firebaserc`, `*.pem`, `*.key`
- 사용자 데이터 백업·내보내기: `progress*.json`, `user-data*/`, `*.backup`, `*.bak`
- 강의 교안 원본(`교안/`), `*.zip`, 로그, 로컬 도구 설정(`.claude/`, `.vscode/`, `.idea/`), OS 파일

`js/firebase-config.js`(공개용 식별자)와 `firestore.rules`는 커밋 대상입니다. 푸시 전 `git status`로 올라가는 파일을 한 번 확인하세요.

```powershell
git add .
git status
git commit -m "Add Google login and per-account progress"
git push
```
