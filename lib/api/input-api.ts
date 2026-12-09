"use client";

import type { DailyLog } from "@/lib/types";
import {
  actionGetDailyLog,
  actionUpsertDailyLog,
  actionGetRecentDailyLogs,
  actionGetFirstUnclosedLog,
  actionGetInputDates,
  actionGetPreviousWeight,
} from "@/app/actions/log-actions";
import { fetchJson, jsonPost } from "./fetch-json";

/** 날짜 로그 1건. ensure=true 면 없을 때 빈 로그를 만들어 돌려준다. */
export async function fetchDailyLog(date: string, ensure: boolean): Promise<DailyLog | null> {
  const { log } = await fetchJson<{ log: DailyLog | null }>(
    "/api/daily-log",
    async () => {
      const found = await actionGetDailyLog(date);
      if (found || !ensure) return { log: found };
      return { log: await actionUpsertDailyLog(date, {}) };
    },
    jsonPost({ date, ensure })
  );
  return log;
}

/** date 이전 가장 최근 체중 (없으면 null). */
export async function fetchPreviousWeight(date: string): Promise<number | null> {
  const { weight } = await fetchJson<{ weight: number | null }>(
    `/api/daily-log/prev-weight?date=${encodeURIComponent(date)}`,
    async () => ({ weight: await actionGetPreviousWeight(date) })
  );
  return weight;
}

/** 달력 표시용: from ~ 오늘 사이 하나라도 입력한 날짜 목록. */
export async function fetchInputDates(from: string): Promise<string[]> {
  const { dates } = await fetchJson<{ dates: string[] }>(
    `/api/daily-log/input-dates?from=${encodeURIComponent(from)}`,
    async () => ({ dates: await actionGetInputDates(from) })
  );
  return dates;
}

/** 최근 로그 N건 (+선택: 가장 오래된 미마감 로그). */
export function fetchRecentLogs(
  count: number,
  withFirstUnclosed = false
): Promise<{ logs: DailyLog[]; firstUnclosed: DailyLog | null }> {
  return fetchJson(
    `/api/daily-log/recent?count=${count}${withFirstUnclosed ? "&firstUnclosed=1" : ""}`,
    async () => {
      const [logs, firstUnclosed] = await Promise.all([
        actionGetRecentDailyLogs(count),
        withFirstUnclosed ? actionGetFirstUnclosedLog() : Promise.resolve(null),
      ]);
      return { logs, firstUnclosed };
    }
  );
}
