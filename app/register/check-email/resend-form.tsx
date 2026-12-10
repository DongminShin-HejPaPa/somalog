"use client";

import { useActionState, useEffect, useState } from "react";
import { resendSignupEmail, type ResendState } from "../actions";

/** Supabase 가 같은 주소로는 1분에 한 통만 보낸다 — 버튼도 그만큼 쉰다 */
const COOLDOWN_SEC = 60;

export function ResendForm({ email }: { email: string }) {
  const [state, formAction, isPending] = useActionState<ResendState, FormData>(resendSignupEmail, {});
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (state.ok) setLeft(COOLDOWN_SEC);
  }, [state]);

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="email" value={email} />
      <button
        type="submit"
        disabled={isPending || left > 0}
        className="w-full py-3 rounded-2xl border border-border bg-white text-sm font-semibold text-foreground min-h-[48px] disabled:text-muted-foreground transition-colors"
      >
        {isPending ? "보내는 중..." : left > 0 ? `다시 보냈어요 · ${left}초 뒤 재요청 가능` : "인증 메일 다시 받기"}
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-coral">
          {state.error}
        </p>
      )}
    </form>
  );
}
