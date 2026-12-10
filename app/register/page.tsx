"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { signup, type RegisterState } from "./actions";

type ConsentKey = "agreeAge" | "agreeTerms" | "agreePrivacy" | "agreeHealth";

/** 필수 동의 4종. 건강정보는 개인정보 보호법상 민감정보라 다른 동의와 따로 받는다(제23조). */
const CONSENTS: { key: ConsentKey; label: string; href?: string }[] = [
  { key: "agreeAge", label: "만 14세 이상입니다" },
  { key: "agreeTerms", label: "이용약관 동의", href: "/terms" },
  { key: "agreePrivacy", label: "개인정보 수집·이용 동의", href: "/privacy" },
  { key: "agreeHealth", label: "건강정보(체중·식단 등) 처리 동의", href: "/privacy#health" },
];

const INPUT_CLASS =
  "w-full h-11 px-3 rounded-lg border border-border bg-white text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy transition-colors";

export default function RegisterPage() {
  const [state, setState] = useState<RegisterState>({ error: null });
  const [isPending, startTransition] = useTransition();
  const [agreed, setAgreed] = useState<Record<ConsentKey, boolean>>({
    agreeAge: false,
    agreeTerms: false,
    agreePrivacy: false,
    agreeHealth: false,
  });
  const agreeAll = CONSENTS.every((c) => agreed[c.key]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    // controlled 체크박스는 formData에 자동으로 포함되지 않으므로 수동으로 추가
    for (const c of CONSENTS) if (agreed[c.key]) formData.set(c.key, "on");

    startTransition(async () => {
      const result = await signup(state, formData);
      setState(result);
    });
  }

  return (
    <div className="min-h-dvh flex flex-col break-keep">
      {/* 상단 헤더 */}
      <header className="px-4 pt-10 pb-6 text-center">
        <Link href="/" className="text-2xl font-bold text-navy tracking-tight">Soma Log</Link>
        <p className="text-sm text-muted-foreground mt-1">AI 코치와 함께하는 다이어트 기록</p>
      </header>

      {/* 폼 영역 */}
      <main className="flex-1 px-4 pt-2 pb-6">
        <div className="bg-white rounded-xl border border-border p-5 shadow-sm">
          <h2 className="text-base font-semibold text-foreground mb-4">회원가입</h2>

          {state.error && (
            <div data-testid="register-error" role="alert" className="mb-3 p-3 rounded-lg bg-coral-light border border-coral/30 text-sm text-coral">
              {state.error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            {/* 이름 — 실명이 아니어도 된다 (코치가 부르는 이름) */}
            <div className="flex flex-col gap-1">
              <label htmlFor="register-name" className="text-xs font-medium text-muted-foreground">이름 (닉네임 가능)</label>
              <input
                id="register-name"
                name="name"
                type="text"
                required
                maxLength={20}
                autoComplete="nickname"
                placeholder="코치가 부를 이름"
                defaultValue={state.fields?.name ?? ""}
                key={`name-${state.fields?.name}`}
                data-testid="register-name"
                className={INPUT_CLASS}
              />
            </div>

            {/* 이메일 */}
            <div className="flex flex-col gap-1">
              <label htmlFor="register-email" className="text-xs font-medium text-muted-foreground">이메일</label>
              <input
                id="register-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="email@example.com"
                defaultValue={state.fields?.email ?? ""}
                key={`email-${state.fields?.email}`}
                data-testid="register-email"
                className={INPUT_CLASS}
              />
              <p className="text-[11px] text-muted-foreground">인증 메일을 받을 수 있는 주소로 적어주세요.</p>
            </div>

            {/* 비밀번호 */}
            <div className="flex flex-col gap-1">
              <label htmlFor="register-password" className="text-xs font-medium text-muted-foreground">비밀번호</label>
              <input
                id="register-password"
                name="password"
                type="password"
                required
                autoComplete="new-password"
                placeholder="8자 이상 입력하세요"
                data-testid="register-password"
                className={INPUT_CLASS}
              />
            </div>

            {/* 비밀번호 확인 */}
            <div className="flex flex-col gap-1">
              <label htmlFor="register-password-confirm" className="text-xs font-medium text-muted-foreground">비밀번호 확인</label>
              <input
                id="register-password-confirm"
                name="passwordConfirm"
                type="password"
                required
                autoComplete="new-password"
                placeholder="비밀번호를 다시 입력하세요"
                data-testid="register-password-confirm"
                className={INPUT_CLASS}
              />
            </div>

            {/* 약관 동의 */}
            <div className="flex flex-col gap-2.5 mt-1 p-3 bg-secondary rounded-lg">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded border-border accent-navy"
                  checked={agreeAll}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setAgreed({ agreeAge: v, agreeTerms: v, agreePrivacy: v, agreeHealth: v });
                  }}
                />
                <span className="text-xs text-foreground font-medium">전체 동의</span>
              </label>
              <div className="h-px bg-border" />
              {CONSENTS.map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-border accent-navy shrink-0"
                      checked={agreed[c.key]}
                      onChange={(e) => setAgreed((prev) => ({ ...prev, [c.key]: e.target.checked }))}
                    />
                    <span className="text-xs text-muted-foreground">
                      <span className="text-coral font-medium">[필수]</span> {c.label}
                    </span>
                  </label>
                  {c.href && (
                    <Link
                      href={c.href}
                      target="_blank"
                      className="shrink-0 text-xs text-muted-foreground underline underline-offset-2"
                    >
                      보기
                    </Link>
                  )}
                </div>
              ))}
              <p className="text-[11px] leading-relaxed text-muted-foreground/80 pt-0.5">
                입력한 기록은 AI 코치 피드백을 만들 때만 AI 모델에 전달돼요. 자세한 내용은 개인정보처리방침에 있어요.
              </p>
            </div>

            {/* 회원가입 버튼 */}
            <button
              type="submit"
              disabled={isPending}
              data-testid="register-submit"
              className="w-full h-11 mt-1 rounded-lg bg-navy text-white text-sm font-semibold hover:bg-navy/90 active:scale-[0.98] disabled:opacity-60 transition-all"
            >
              {isPending ? "처리 중..." : "회원가입"}
            </button>
          </form>
        </div>
      </main>

      {/* 로그인 안내 */}
      <footer className="px-4 py-6 text-center border-t border-border">
        <p className="text-sm text-muted-foreground">
          이미 계정이 있으신가요?{" "}
          <Link href="/login" className="text-navy font-semibold hover:underline">
            로그인
          </Link>
        </p>
      </footer>
    </div>
  );
}
