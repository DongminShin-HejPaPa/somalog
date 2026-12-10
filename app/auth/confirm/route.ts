import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { logAuthError } from "@/lib/utils/auth-error";
import { safeNextPath } from "@/lib/utils/safe-redirect";
import { authLinkFailureUrl } from "@/lib/utils/auth-link";

/**
 * token_hash 방식 메일 링크 — 어느 기기·브라우저에서 열어도 동작한다.
 *
 * PKCE(/auth/callback)는 링크를 요청한 브라우저에서만 열려, 폰으로 가입하고 PC 메일함에서
 * 열거나 메일 앱 안 브라우저로 열면 막혔다. 메일 템플릿의 링크를
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email       (가입 인증)
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery    (비밀번호 재설정)
 * 로 두면 여기서 바로 인증하고 세션을 만든다. (템플릿 전문: docs/launch-checklist.md)
 */
const TYPES: readonly EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = TYPES.includes(rawType as EmailOtpType) ? (rawType as EmailOtpType) : null;
  const isRecovery = type === "recovery";
  const next = safeNextPath(searchParams.get("next"), isRecovery ? "/reset-password" : "/onboarding");

  let errorCode: string | null = searchParams.get("error_code");
  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    logAuthError(isRecovery ? "reset-update" : "signup", error);
    errorCode = error.code ?? errorCode;
  }

  return NextResponse.redirect(
    authLinkFailureUrl(origin, { kind: isRecovery ? "recovery" : "signup", hadCode: false, errorCode })
  );
}
