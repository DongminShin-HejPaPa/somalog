import Link from "next/link";
import { login } from "./actions";
import { SubmitButton } from "./submit-button";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; email?: string; unconfirmed?: string }>;
}) {
  const { error, message, email, unconfirmed } = await searchParams;

  return (
    <div className="min-h-dvh flex flex-col break-keep">
      {/* 상단 헤더 */}
      <header className="px-4 pt-10 pb-6 text-center">
        <h1 className="text-2xl font-bold text-navy tracking-tight">
          <Link href="/">Soma Log</Link>
        </h1>
        <p className="text-sm text-muted-foreground mt-1">AI 코치와 함께하는 다이어트 기록</p>
      </header>

      {/* 폼 영역 */}
      <main className="flex-1 px-4 pt-2">
        <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
          <h2 className="text-base font-semibold text-foreground mb-4">로그인</h2>

          {error && (
            <div data-testid="login-error" role="alert" className="mb-3 p-3 rounded-lg bg-coral-light border border-coral/30 text-sm text-coral">
              {error}
              {unconfirmed && email && (
                <Link
                  href={`/register/check-email?email=${encodeURIComponent(email)}`}
                  className="block mt-1.5 font-semibold underline underline-offset-2"
                >
                  인증 메일 다시 받기
                </Link>
              )}
            </div>
          )}

          {message && (
            <div className="mb-3 p-3 rounded-lg bg-success-light border border-success/30 text-sm text-success">
              {message}
            </div>
          )}

          <form action={login} className="flex flex-col gap-3">
            {/* 이메일 */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">이메일</label>
              <input
                name="email"
                type="email"
                required
                placeholder="email@example.com"
                defaultValue={email ?? ""}
                data-testid="login-email"
                className="w-full h-11 px-3 rounded-lg border border-border bg-white text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy transition-colors"
              />
            </div>

            {/* 비밀번호 */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground">비밀번호</label>
              <input
                name="password"
                type="password"
                required
                placeholder="비밀번호를 입력하세요"
                data-testid="login-password"
                className="w-full h-11 px-3 rounded-lg border border-border bg-white text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy transition-colors"
              />
            </div>

            {/* 비밀번호 찾기 */}
            <div className="flex justify-end">
              <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-navy transition-colors">
                비밀번호를 잊으셨나요?
              </Link>
            </div>

            {/* 로그인 버튼 */}
            <SubmitButton />
          </form>
        </div>
      </main>

      {/* 회원가입 안내 */}
      <footer className="px-4 py-6 text-center">
        <p className="text-sm text-muted-foreground">
          아직 계정이 없으신가요?{" "}
          <Link href="/register" className="text-navy font-semibold hover:underline">
            회원가입
          </Link>
        </p>
        <p className="text-xs text-muted-foreground mt-3">
          <Link href="/" className="underline underline-offset-2 hover:text-navy">
            Soma Log는 어떤 앱인가요?
          </Link>
        </p>
      </footer>
    </div>
  );
}
