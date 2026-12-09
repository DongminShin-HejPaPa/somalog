import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logAuthError } from "@/lib/utils/auth-error";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/home";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    logAuthError(next === "/reset-password" ? "reset-update" : "login", error);
  }

  // 링크는 요청한 브라우저에서만 열린다(PKCE) — 메일 앱 안 브라우저 등 다른 곳에서 열었거나 만료된 경우
  if (next === "/reset-password") {
    const msg =
      "재설정 링크를 열 수 없어요. 링크는 비밀번호 찾기를 요청한 브라우저에서 열어야 하고, 한 번만 쓸 수 있어요. 다시 요청해주세요.";
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(msg)}`);
  }
  return NextResponse.redirect(`${origin}/login`);
}
