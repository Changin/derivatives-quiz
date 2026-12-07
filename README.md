# 파생상품투자권유자문인력 랜덤 퀴즈

서버 없이 `index.html`을 더블클릭해 브라우저(Chrome·Edge)에서 열면 바로 동작합니다.

## 구성
- `index.html` · `css/style.css` · `js/app.js` — 앱
- `data/questions.js` — 문제 데이터(자동 생성)
- `data/src/*.json` — 단원별 원본 문제 파일
- `build-data.ps1` — 원본 JSON을 검증해서 `data/questions.js`로 합치는 스크립트

## 문제 수정·추가
1. `data/src/` 아래 JSON 파일을 고칩니다.
2. PowerShell에서 실행합니다: `powershell -ExecutionPolicy Bypass -File .\build-data.ps1`

## 학습 기록
푼 기록·오답·별표는 브라우저 localStorage에 저장됩니다. 같은 PC, 같은 브라우저에서만 유지되며 시작 화면의 "학습 기록 초기화"로 지울 수 있습니다.
