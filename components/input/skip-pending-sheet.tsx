"use client";

import { useEffect } from "react";

export interface SkipPrompt {
  from: string;
  to: string;
  count: number;
  /** 바로 앞에 이어진, 이미 건너뜀으로 정리된 날 (30일 지난 미마감 자동 정리 등) */
  earlier?: { from: string; to: string; count: number } | null;
  /** welcome: 밀린 날이 쌓여 앱 진입 때 자동으로 띄운 경우 / manual: 배너에서 직접 연 경우 */
  reason: "welcome" | "manual";
}

interface SkipPendingSheetProps {
  prompt: SkipPrompt;
  onConfirm: () => void;
  onCancel: () => void;
}

function fmtKoreanDate(dateStr: string): string {
  const [, m, d] = dateStr.split("-");
  return `${parseInt(m)}월 ${parseInt(d)}일`;
}

export function SkipPendingSheet({ prompt, onConfirm, onCancel }: SkipPendingSheetProps) {
  const { from, to, count, reason, earlier } = prompt;
  const range = from === to ? fmtKoreanDate(from) : `${fmtKoreanDate(from)} – ${fmtKoreanDate(to)}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skip-pending-title"
      data-testid="skip-pending-sheet"
    >
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div className="relative bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-[400px] mx-auto px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="skip-pending-title" className="text-lg font-bold leading-snug">
          {count === 1 ? "밀린 하루" : `밀린 ${count}일`}, 건너뛸까요?
        </h2>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">{range}</p>
        {earlier && (
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground break-keep" data-testid="skip-pending-earlier">
            그 전 <span className="tabular-nums">{fmtKoreanDate(earlier.from)} – {fmtKoreanDate(earlier.to)}</span>
            ({earlier.count}일)은 이미 건너뛴 날로 정리돼 있어요.
          </p>
        )}

        <ul className="mt-4 space-y-2 rounded-xl bg-secondary/60 px-4 py-3 text-[13px] leading-relaxed text-foreground/80 break-keep">
          <li className="flex gap-2">
            <span aria-hidden className="mt-[0.55em] w-1 h-1 shrink-0 rounded-full bg-foreground/40" />
            마감한 날로 세지 않아요.
          </li>
          <li className="flex gap-2">
            <span aria-hidden className="mt-[0.55em] w-1 h-1 shrink-0 rounded-full bg-foreground/40" />
            적어 둔 기록은 그대로 남고, 나중에 그날로 가서 언제든 다시 채울 수 있어요.
          </li>
        </ul>

        <button
          type="button"
          onClick={onConfirm}
          data-testid="skip-pending-confirm"
          className="mt-5 w-full min-h-[48px] rounded-xl bg-navy text-white text-sm font-semibold hover:bg-navy/90 active:bg-navy/85 transition-colors"
        >
          건너뛰고 오늘부터 기록
        </button>
        <button
          type="button"
          onClick={onCancel}
          data-testid="skip-pending-cancel"
          className="mt-1.5 w-full min-h-[44px] rounded-xl text-sm text-muted-foreground hover:bg-secondary transition-colors"
        >
          {reason === "welcome" ? "밀린 날부터 채울게요" : "취소"}
        </button>
      </div>
    </div>
  );
}
