"use client";

import { useEffect } from "react";
import Link from "next/link";

/** 예상치 못한 오류 — 영어 기본 화면 대신, 다시 시도할 길을 준다 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app-error]", error.digest ?? "", error.message);
  }, [error]);

  return (
    <div className="min-h-dvh flex items-center justify-center px-6">
      <div className="w-full max-w-sm text-center">
        <p className="text-sm font-semibold text-navy">잠시 문제가 생겼어요</p>
        <h1 className="mt-2 text-xl font-bold">화면을 불러오지 못했어요</h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          입력하던 기록은 저장된 만큼 그대로 있어요. 다시 시도해도 같으면 잠시 뒤에 열어 주세요.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={reset}
            className="h-11 rounded-xl bg-navy text-white text-sm font-semibold hover:bg-navy/90 transition-colors"
          >
            다시 시도
          </button>
          <Link href="/home" className="h-11 rounded-xl border border-border text-sm font-medium flex items-center justify-center">
            홈으로
          </Link>
        </div>
        {error.digest && <p className="mt-4 text-[11px] text-muted-foreground/70">오류 코드 {error.digest}</p>}
      </div>
    </div>
  );
}
