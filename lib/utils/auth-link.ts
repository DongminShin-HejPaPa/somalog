/**
 * 메일 링크(가입 인증·비밀번호 재설정)를 열었는데 세션을 만들지 못했을 때 보낼 곳.
 * /auth/callback(PKCE) 과 /auth/confirm(token_hash) 이 같은 문구를 쓴다.
 */

export type AuthLinkKind = "signup" | "recovery";

export function authLinkFailureUrl(
  origin: string,
  opts: { kind: AuthLinkKind; hadCode: boolean; errorCode: string | null }
): string {
  const expired = opts.errorCode === "otp_expired";

  if (opts.kind === "recovery") {
    const msg = expired
      ? "재설정 링크가 만료됐어요. 비밀번호 찾기를 다시 해주세요."
      : "재설정 링크를 열 수 없어요. 링크는 한 번만 쓸 수 있어요. 비밀번호 찾기를 다시 해주세요.";
    return `${origin}/forgot-password?error=${encodeURIComponent(msg)}`;
  }

  // 가입 인증: ?code= 가 왔다면 Supabase 가 이미 이메일을 인증한 뒤다 — 교환만 실패(다른 브라우저 등)
  if (opts.hadCode && !expired) {
    return `${origin}/login?message=${encodeURIComponent("이메일 인증이 끝났어요. 가입한 이메일로 로그인해 주세요.")}`;
  }
  const msg = expired
    ? "인증 링크가 만료됐어요. 로그인을 시도하면 인증 메일을 다시 받을 수 있어요."
    : "인증 링크를 열 수 없어요. 이미 인증했다면 그대로 로그인해 주세요.";
  return `${origin}/login?error=${encodeURIComponent(msg)}`;
}
