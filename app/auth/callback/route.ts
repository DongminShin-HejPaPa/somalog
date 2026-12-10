import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logAuthError } from "@/lib/utils/auth-error";
import { safeNextPath } from "@/lib/utils/safe-redirect";
import { authLinkFailureUrl } from "@/lib/utils/auth-link";

/**
 * PKCE 코드 교환 — 메일 링크(가입 인증·비밀번호 재설정)가 ?code= 를 달고 돌아오는 곳.
 *
 * 코드 교환에는 요청한 브라우저의 code_verifier 쿠키가 필요하다. 다른 기기·메일 앱 안 브라우저에서
 * 열면 교환은 실패하지만, 가입 인증이라면 Supabase 가 리다이렉트 전에 이미 이메일을 인증해 둔 상태다.
 * (기기와 상관없이 동작하는 링크는 /auth/confirm — 메일 템플릿을 그쪽으로 바꾸는 것을 권장)
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"), "/home");
  const isRecovery = next === "/reset-password";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    logAuthError(isRecovery ? "reset-update" : "login", error);
  }

  return NextResponse.redirect(
    authLinkFailureUrl(origin, {
      kind: isRecovery ? "recovery" : "signup",
      hadCode: Boolean(code),
      errorCode: searchParams.get("error_code"),
    })
  );
}
