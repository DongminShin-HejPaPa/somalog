vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));
vi.mock("@/lib/services/settings-service", () => ({
  getSettings: vi.fn(),
  getSettingsForUser: vi.fn(),
}));
vi.mock("@/lib/services/weekly-log-service", () => ({
  upsertWeeklyLog: vi.fn(),
}));

import { vi, beforeEach, describe, it, expect } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/services/settings-service";
import { mockDailyLogRow, mockSettings, mockUser } from "@/tests/fixtures/mock-data";
import { formatDate } from "@/lib/utils/date-utils";
import {
  skipDailyLog,
  skipPendingBeforeToday,
  fillMissingAndAutoClose,
} from "@/lib/services/daily-log-service";

type Result = { data: unknown; error: unknown };
type Call = { method: string; args: unknown[] };

/**
 * 체이닝 쿼리 기록용 mock — from() 마다 호출을 기록하고, 첫 동작(select/update/upsert)에
 * 맞는 결과를 돌려준다. 모든 메서드는 자신을 반환하고 await 하면 결과로 풀린다.
 */
function makeSupabase(results: { select?: Result; update?: Result; upsert?: Result }) {
  const queries: Call[][] = [];
  const from = vi.fn(() => {
    const calls: Call[] = [];
    queries.push(calls);
    let kind: "select" | "update" | "upsert" | null = null;
    const result = () => (kind && results[kind]) || { data: null, error: null };
    const q: Record<string, unknown> = {};
    for (const m of ["select", "update", "upsert", "eq", "neq", "is", "or", "in", "lt", "lte", "gte", "not", "order", "limit"]) {
      q[m] = (...args: unknown[]) => {
        calls.push({ method: m, args });
        if (!kind && (m === "select" || m === "update" || m === "upsert")) kind = m;
        return q;
      };
    }
    q.maybeSingle = () => Promise.resolve(result());
    q.single = () => Promise.resolve(result());
    q.then = (res: (r: Result) => unknown, rej?: (e: unknown) => unknown) =>
      Promise.resolve(result()).then(res, rej);
    return q;
  });
  const client = { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: mockUser } }) }, from };
  vi.mocked(createClient).mockResolvedValue(client as never);
  return { from, queries };
}

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return formatDate(d);
};
const today = formatDate(new Date());

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSettings).mockResolvedValue(mockSettings);
});

describe("skipDailyLog", () => {
  it("지난 미마감일을 하루평가 없이 닫는다 (AI 호출 없음)", async () => {
    const row = { ...mockDailyLogRow, date: daysAgo(3), closed: true, daily_summary: null, one_liner: null };
    const { queries } = makeSupabase({ update: { data: row, error: null } });

    const log = await skipDailyLog(daysAgo(3));

    expect(log).toMatchObject({ date: daysAgo(3), closed: true, dailySummary: null });
    const calls = queries[0];
    expect(calls[0]).toEqual({
      method: "update",
      args: [{ closed: true, daily_summary: null, one_liner: null }],
    });
    // 이미 마감한 날은 건드리지 않는다
    expect(calls).toContainEqual({ method: "eq", args: ["closed", false] });
    expect(calls).toContainEqual({ method: "eq", args: ["date", daysAgo(3)] });
  });

  it("오늘·미래는 건너뛸 수 없다", async () => {
    const { from } = makeSupabase({});
    expect(await skipDailyLog(today)).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });

  it("대상 행이 없으면(이미 마감 등) null", async () => {
    makeSupabase({ update: { data: null, error: null } });
    expect(await skipDailyLog(daysAgo(1))).toBeNull();
  });
});

describe("skipPendingBeforeToday", () => {
  it("오늘 이전 미마감만 건너뛰고 일수를 돌려준다", async () => {
    const { queries } = makeSupabase({
      update: { data: [{ date: daysAgo(2) }, { date: daysAgo(1) }], error: null },
    });

    expect(await skipPendingBeforeToday()).toBe(2);
    const calls = queries[0];
    expect(calls[0].args[0]).toEqual({ closed: true, daily_summary: null, one_liner: null });
    expect(calls).toContainEqual({ method: "lt", args: ["date", today] });
    expect(calls).toContainEqual({ method: "eq", args: ["closed", false] });
  });

  it("DB 오류는 throw — Server Action 이 null 로 바꿔 클라이언트가 되돌린다", async () => {
    makeSupabase({ update: { data: null, error: { message: "boom" } } });
    await expect(skipPendingBeforeToday()).rejects.toThrow("boom");
  });
});

describe("fillMissingAndAutoClose — 건너뛰기 제안 트리거", () => {
  const rows = (pending: number, closedBefore = 3) => [
    // 빈틈 없이 이어진 기록 (빈틈은 채우기 단계가 미마감으로 메운다)
    ...Array.from({ length: closedBefore }, (_, i) => ({ date: daysAgo(pending + closedBefore - i), closed: true })),
    ...Array.from({ length: pending }, (_, i) => ({ date: daysAgo(pending - i), closed: false })),
  ];

  it("밀린 날이 7일 이상이면 범위·일수를 돌려준다 (빈 날을 이미 채운 뒤에도)", async () => {
    makeSupabase({ select: { data: rows(8), error: null }, update: { data: [], error: null } });
    const r = await fillMissingAndAutoClose();
    expect(r.hadOldUnclosed).toBe(true);
    // (가짜 DB 는 필터를 무시하고 같은 행을 돌려준다 → 앞의 3일이 이어진 건너뜀으로 잡힌다)
    expect(r.oldUnclosedRange).toEqual({
      from: daysAgo(8),
      to: daysAgo(1),
      count: 8,
      earlier: { from: daysAgo(11), to: daysAgo(9), count: 3 },
    });
  });

  it("6일 이하면 묻지 않는다", async () => {
    makeSupabase({ select: { data: rows(6), error: null }, update: { data: [], error: null } });
    const r = await fillMissingAndAutoClose();
    expect(r.hadOldUnclosed).toBe(false);
    expect(r.oldUnclosedRange).toBeNull();
  });

  it("30일 넘은 미마감은 건너뜀(하루평가 없이 닫기)으로 정리한다", async () => {
    const { queries } = makeSupabase({
      select: { data: rows(2), error: null },
      update: { data: [{ date: daysAgo(40) }], error: null },
    });
    const r = await fillMissingAndAutoClose();
    expect(r.closedCount).toBe(1);
    const update = queries.find((q) => q[0]?.method === "update")!;
    expect(update[0].args[0]).toEqual({ closed: true, daily_summary: null, one_liner: null });
  });
});

describe("contiguousSpanBefore", () => {
  it("바로 전날부터 이어진 날짜만", async () => {
    const { contiguousSpanBefore } = await import("@/lib/services/daily-log-service");
    const dates = new Set(["2026-10-16", "2026-10-17", "2026-11-07", "2026-11-08"]);
    expect(contiguousSpanBefore("2026-11-09", dates)).toEqual({ from: "2026-11-07", to: "2026-11-08", count: 2 });
  });
  it("전날이 없으면 null", async () => {
    const { contiguousSpanBefore } = await import("@/lib/services/daily-log-service");
    expect(contiguousSpanBefore("2026-11-09", new Set(["2026-11-07"]))).toBeNull();
  });
  it("월 경계를 넘는다", async () => {
    const { contiguousSpanBefore } = await import("@/lib/services/daily-log-service");
    const dates = new Set(["2026-10-30", "2026-10-31", "2026-11-01"]);
    expect(contiguousSpanBefore("2026-11-02", dates)).toEqual({ from: "2026-10-30", to: "2026-11-01", count: 3 });
  });
});

describe("getDailyLogsFiltered — 마감안한날", () => {
  it("열린 날과 건너뛴 날(하루평가 없이 닫힘)을 함께 찾는다", async () => {
    const { getDailyLogsFiltered } = await import("@/lib/services/daily-log-service");
    const { queries } = makeSupabase({ select: { data: [], error: null } });
    await getDailyLogsFiltered({ filter: "unclosed", limit: 30 });
    expect(queries[0]).toContainEqual({ method: "or", args: ["closed.eq.false,daily_summary.is.null"] });
  });
});

describe("refreshFollowingAvg3d — 지난 날 체중을 고치면 뒤 이틀의 3일 평균을 다시 계산", () => {
  const row = (n: number, weight: number | null, avg: number | null) => ({ date: daysAgo(n), weight, avg_weight_3d: avg });

  it("뒤 이틀만 갱신하고 값이 같으면 건드리지 않는다", async () => {
    const { refreshFollowingAvg3d } = await import("@/lib/services/daily-log-service");
    // n일 전 = 고친 날(10일 전). 뒤 이틀: 9일 전, 8일 전.
    const { queries, from } = makeSupabase({
      select: {
        data: [row(11, 80, null), row(10, 82, null), row(9, 81, 80.5 /* 이미 맞는 값이 아님 */), row(8, 80, 81)],
        error: null,
      },
      update: { data: null, error: null },
    });
    await refreshFollowingAvg3d((await (await import("@/lib/supabase/server")).createClient()) as never, "u1", daysAgo(10));
    const updates = queries.filter((q) => q[0].method === "update");
    // 9일 전: (80+82+81)/3 = 81.0 → 기존 80.5 와 달라 갱신
    // 8일 전: (82+81+80)/3 = 81.0 → 기존 81 과 같아 생략
    expect(updates).toHaveLength(1);
    expect(updates[0][0].args[0]).toEqual({ avg_weight_3d: 81 });
    expect(updates[0]).toContainEqual({ method: "eq", args: ["date", daysAgo(9)] });
    expect(from).toHaveBeenCalled();
  });

  it("오늘·미래는 조회도 하지 않는다", async () => {
    const { refreshFollowingAvg3d } = await import("@/lib/services/daily-log-service");
    const { from } = makeSupabase({ select: { data: [], error: null } });
    const client = await (await import("@/lib/supabase/server")).createClient();
    from.mockClear();
    await refreshFollowingAvg3d(client as never, "u1", today);
    expect(from).not.toHaveBeenCalled();
  });

  it("체중이 없는 날은 건너뛴다", async () => {
    const { refreshFollowingAvg3d } = await import("@/lib/services/daily-log-service");
    const { queries } = makeSupabase({
      select: { data: [row(10, 82, null), row(9, null, 80), row(8, 80, 70)], error: null },
      update: { data: null, error: null },
    });
    await refreshFollowingAvg3d((await (await import("@/lib/supabase/server")).createClient()) as never, "u1", daysAgo(10));
    const updates = queries.filter((q) => q[0].method === "update");
    expect(updates).toHaveLength(1); // 8일 전만: (82+80)/2 = 81
    expect(updates[0][0].args[0]).toEqual({ avg_weight_3d: 81 });
  });
});

describe("getInputDates — 달력의 '입력한 날'", () => {
  it("입력 칼럼 중 하나라도 있는 날짜만, 날짜 칼럼 하나로 조회", async () => {
    const { getInputDates } = await import("@/lib/services/daily-log-service");
    const { queries } = makeSupabase({ select: { data: [{ date: "2026-11-02" }, { date: "2026-11-03" }], error: null } });
    expect(await getInputDates("2026-10-01")).toEqual(["2026-11-02", "2026-11-03"]);
    const q = queries[0];
    expect(q[0]).toEqual({ method: "select", args: ["date"] });
    expect(q).toContainEqual({ method: "gte", args: ["date", "2026-10-01"] });
    const or = q.find((c) => c.method === "or")!.args[0] as string;
    for (const col of ["weight", "water", "exercise", "breakfast", "lunch", "dinner", "late_snack", "note"]) {
      expect(or).toContain(`${col}.not.is.null`);
    }
  });
  it("오류면 빈 목록", async () => {
    const { getInputDates } = await import("@/lib/services/daily-log-service");
    makeSupabase({ select: { data: null, error: { message: "x" } } });
    expect(await getInputDates("2026-10-01")).toEqual([]);
  });
});

describe("getPreviousWeight — 체중 입력 기본값", () => {
  it("date 이전 체중이 있는 가장 최근 날의 체중", async () => {
    const { getPreviousWeight } = await import("@/lib/services/daily-log-service");
    const { queries } = makeSupabase({ select: { data: { weight: 80.2 }, error: null } });
    expect(await getPreviousWeight("2026-10-08")).toBe(80.2);
    const q = queries[0];
    expect(q).toContainEqual({ method: "lt", args: ["date", "2026-10-08"] });
    expect(q).toContainEqual({ method: "not", args: ["weight", "is", null] });
    expect(q).toContainEqual({ method: "order", args: ["date", { ascending: false }] });
  });
  it("없으면 null", async () => {
    const { getPreviousWeight } = await import("@/lib/services/daily-log-service");
    makeSupabase({ select: { data: null, error: null } });
    expect(await getPreviousWeight("2026-10-08")).toBeNull();
  });
});
