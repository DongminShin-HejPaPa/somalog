import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth",
];

export async function middleware(request: NextRequest) {
  // 에이전트 API 는 쿠키 세션이 아니라 API 키로 들어온다 — 로그인 리다이렉트도,
  // 세션 읽기(쿠키 파싱·토큰 갱신)도 필요 없다. 인증은 라우트(lib/agent-api/auth.ts)가 한다.
  if (request.nextUrl.pathname.startsWith("/api/v1/")) {
    return NextResponse.next();
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const isPublicPath = PUBLIC_PATHS.some((p) =>
    request.nextUrl.pathname.startsWith(p)
  );

  // ── 1단계: 쿠키에서 세션 읽기 (네트워크 호출 없음) ──────────────
  const { data: { session } } = await supabase.auth.getSession();

  // 60초 버퍼: 만료 직전도 갱신 처리
  const BUFFER_MS = 60_000;
  const tokenExpired =
    !session?.access_token ||
    (session.expires_at != null &&
      session.expires_at * 1000 < Date.now() + BUFFER_MS);

  let user = tokenExpired ? null : (session?.user ?? null);

  // ── 2단계: 토큰 만료 시에만 서버 검증 + 갱신 (네트워크 호출) ─────
  if (tokenExpired) {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  if (!user && !isPublicPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    // build-id.json: 빌드 ID 정적 파일(next.config.ts) — 미들웨어(엣지 함수·로그인 리다이렉트)를
    // 거치지 않고 CDN 에서 바로 나가야 한다. 로그인 전 화면에서도 읽힌다.
    "/((?!_next/static|_next/image|favicon.ico|build-id\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
