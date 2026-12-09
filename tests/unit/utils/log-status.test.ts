import { describe, it, expect } from "vitest";
import {
  asSkipped,
  getLogStatus,
  isClosedByUser,
  isSkippedLog,
  pendingPastLogs,
} from "@/lib/utils/log-status";
import { mockDailyLog } from "@/tests/fixtures/mock-data";
import type { DailyLog } from "@/lib/types";

function log(date: string, o: Partial<DailyLog> = {}): DailyLog {
  return { ...mockDailyLog, date, ...o };
}

describe("log-status: 마감 vs 건너뜀", () => {
  it("미마감은 open", () => {
    const l = log("2026-12-01", { closed: false, dailySummary: null });
    expect(getLogStatus(l)).toBe("open");
    expect(isSkippedLog(l)).toBe(false);
    expect(isClosedByUser(l)).toBe(false);
  });

  it("하루평가가 있는 마감은 closed (사용자 마감)", () => {
    const l = log("2026-12-01", { closed: true, dailySummary: "좋은 하루" });
    expect(getLogStatus(l)).toBe("closed");
    expect(isClosedByUser(l)).toBe(true);
    expect(isSkippedLog(l)).toBe(false);
  });

  it("하루평가 없이 닫힌 날은 skipped — 마감으로 세지 않는다", () => {
    const l = log("2026-12-01", { closed: true, dailySummary: null });
    expect(getLogStatus(l)).toBe("skipped");
    expect(isSkippedLog(l)).toBe(true);
    expect(isClosedByUser(l)).toBe(false);
  });

  it("AI 가 빈 문자열을 돌려준 마감도 마감이다 (null 만 건너뜀)", () => {
    const l = log("2026-12-01", { closed: true, dailySummary: "" });
    expect(getLogStatus(l)).toBe("closed");
  });

  it("asSkipped 는 입력값을 남기고 하루평가·한줄평만 지운다", () => {
    const l = log("2026-12-01", { closed: false, weight: 70.1, oneLiner: "x", dailySummary: null });
    const s = asSkipped(l);
    expect(s).toMatchObject({ closed: true, dailySummary: null, oneLiner: null, weight: 70.1 });
    expect(l.closed).toBe(false); // 원본 불변
  });
});

describe("pendingPastLogs", () => {
  const today = "2026-12-09";
  const logs = [
    log("2026-12-09", { closed: false }), // 오늘 — 제외
    log("2026-12-08", { closed: false }),
    log("2026-11-20", { closed: true, dailySummary: null }), // 건너뜀 — 제외
    log("2026-11-10", { closed: false }),
    log("2026-11-12", { closed: true, dailySummary: "평가" }), // 마감 — 제외
  ];

  it("오늘 이전 미마감만, 오래된 순으로", () => {
    expect(pendingPastLogs(logs, today).map((l) => l.date)).toEqual(["2026-11-10", "2026-12-08"]);
  });

  it("빈 목록이면 빈 배열", () => {
    expect(pendingPastLogs([], today)).toEqual([]);
  });
});
