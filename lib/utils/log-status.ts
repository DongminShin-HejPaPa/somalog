import type { DailyLog } from "@/lib/types";

/**
 * 하루 기록의 상태 — "마감" 과 "건너뜀" 을 구분한다.
 *
 * 마감은 사용자가 의지를 갖고 하루를 닫는 행위라 반드시 하루평가(daily_summary)가
 * 함께 저장된다 (closeDailyLog: AI 실패 시에도 템플릿 총평으로 채움).
 * 반면 건너뛰기·자동 정리(30일 경과)는 closed 만 세우고 하루평가를 남기지 않는다.
 *
 * 그래서 별도 컬럼 없이 `closed && daily_summary IS NULL` 을 "건너뜀" 으로 본다.
 * - 대기 목록(첫 미마감일, 밀린 날 배너, 홈 활성 로그)에서는 빠진다 → closed 와 같음
 * - 마감 집계(연속 기록, 기록 일수, 마감률)에서는 빠진다 → 마감이 아님
 * - 마이그레이션이 필요 없고, 예전에 자동 마감된 빈 날도 그대로 건너뜀으로 읽힌다.
 *
 * DB 쿼리에서 같은 조건: `.eq("closed", true).not("daily_summary", "is", null)` = 진짜 마감.
 */
export type LogStatus = "open" | "closed" | "skipped";

type StatusFields = Pick<DailyLog, "closed" | "dailySummary">;

export function isSkippedLog(log: StatusFields): boolean {
  return log.closed && log.dailySummary === null;
}

export function isClosedByUser(log: StatusFields): boolean {
  return log.closed && log.dailySummary !== null;
}

export function getLogStatus(log: StatusFields): LogStatus {
  if (!log.closed) return "open";
  return log.dailySummary === null ? "skipped" : "closed";
}

/** 오늘 이전의 아직 닫히지 않은 날 (오래된 순). 건너뛰기 대상. */
export function pendingPastLogs<T extends Pick<DailyLog, "date" | "closed">>(
  logs: readonly T[],
  today: string
): T[] {
  return logs
    .filter((l) => !l.closed && l.date < today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 건너뛴 상태로 바꾼 로그 (낙관적 갱신용 — 서버 skip 과 같은 모양). */
export function asSkipped(log: DailyLog): DailyLog {
  return { ...log, closed: true, dailySummary: null, oneLiner: null };
}
