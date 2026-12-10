/**
 * 로그인·인증 뒤 돌아갈 경로를 같은 사이트 안으로만 제한한다.
 *
 * `${origin}${next}` 로 이어 붙이는 곳에서 next 를 그대로 쓰면
 *   next="@evil.com"   → https://somalog.vercel.app@evil.com  (evil.com 으로 이동)
 *   next="//evil.com"  → 프로토콜 상대 주소
 * 처럼 바깥으로 튕길 수 있다. "/" 로 시작하는 앱 내부 경로만 통과시킨다.
 */
export function safeNextPath(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  // 백슬래시·제어문자는 브라우저마다 "/" 처럼 해석될 수 있다
  if (/[\\\u0000-\u001f]/.test(raw)) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}
