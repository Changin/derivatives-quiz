/*
 * Firebase 웹 앱 설정값 (README의 "구글 로그인 설정" 참고)
 * - 이 값은 비밀키가 아니라 공개용 식별자이므로 git에 올려도 됩니다.
 *   (실제 보호는 Firestore 보안 규칙 firestore.rules 가 담당)
 * - 아래 YOUR_ 값들을 Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)의 값으로 바꾸세요.
 * - 바꾸기 전에는 로그인 버튼이 숨겨지고 앱은 "저장 없는 게스트 모드"로만 동작합니다.
 */
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD-Urxs9mhlEHPf_j2XWg2MTSAJKRPXxLE',
  authDomain: 'derivatives-quiz.firebaseapp.com',
  projectId: 'derivatives-quiz',
  appId: '1:18360170591:web:ddf0b458888598334a83ea'
};
