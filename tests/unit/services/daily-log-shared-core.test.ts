/**
 * 앱과 에이전트 API 가 함께 쓰는 저장·마감 본체 (upsertDailyLogWith / closeDailyLogWith).
 * 클라이언트를 인자로 받으므로 쿠키 없이 바로 부른다.
 */
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
  getAuthUser: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/services/weekly-log-service", () => ({
  upsertWeeklyLogWith: vi.fn().mockResolvedValue(undefined),
}));

import { vi, describe, it, expect, beforeEach } from "vitest";
import { upsertDailyLogWith, closeDailyLogWith } from "@/lib/services/daily-log-service";
import { mockDailyLog, mockDailyLogRow, mockSettings, MOCK_USER_ID } from "@/tests/fixtures/mock-data";
import type { DbClient } from "@/lib/supabase/types";

const FUTURE = "2099-01-05"; // 오늘 이후 — 뒤 이틀 3일 평균 재계산(지난 날 전용)을 건너뛴다

function makeClient(opts: {
  existing: { data: unknown; error: unknown };
  saved?: Record<string, unknown>;
}) {
  const upsert = vi.fn((row: Record<string, unknown>) => ({
    select: () => ({
      single: async () => ({ data: opts.saved ?? { ...row }, error: null }),
    }),
  }));
  const selectChain = () => {
    const c: Record<string, unknown> = {};
    for (const m of ["eq", "lt", "not", "order", "neq", "gte", "lte"]) c[m] = () => c;
    c.limit = () => ({
      data: [],
      error: null,
      maybeSingle: async () => ({ data: null, error: null }),
    });
    c.maybeSingle = async () => opts.existing;
    c.single = async () => opts.existing;
    return c;
  };
  const client = { from: () => ({ select: selectChain, upsert }) };
  return { client: client as unknown as DbClient, upsert };
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.OPENROUTER_API_KEY; // AI 대신 규칙 기반 문구 — 네트워크 없음
});

describe("upsertDailyLogWith", () => {
  it("기존 행 조회가 실패하면 저장하지 않는다 — 새 로그로 오인해 빈 칸으로 덮어쓰지 않도록", async () => {
    const { client, upsert } = makeClient({ existing: { data: null, error: { message: "timeout" } } });

    await expect(
      upsertDailyLogWith(client, MOCK_USER_ID, FUTURE, { lunch: "비빔밥" }, mockSettings)
    ).rejects.toThrow("timeout");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("새 날이면 created = true, 있던 날이면 false", async () => {
    const fresh = makeClient({ existing: { data: null, error: null } });
    const a = await upsertDailyLogWith(fresh.client, MOCK_USER_ID, FUTURE, { lunch: "비빔밥" }, mockSettings);
    expect(a.created).toBe(true);
    expect(a.log.lunch).toBe("비빔밥");

    const had = makeClient({ existing: { data: { ...mockDailyLogRow, date: FUTURE }, error: null } });
    const b = await upsertDailyLogWith(had.client, MOCK_USER_ID, FUTURE, { lunch: "비빔밥" }, mockSettings);
    expect(b.created).toBe(false);
    // 보낸 칸만 바뀌고 나머지는 그대로
    expect(had.upsert.mock.calls[0][0]).toMatchObject({ lunch: "비빔밥", breakfast: mockDailyLogRow.breakfast });
  });

  it("체중을 지우면 3일 평균·변화량도 함께 비운다", async () => {
    const { client, upsert } = makeClient({
      existing: { data: { ...mockDailyLogRow, date: FUTURE, weight: 80, avg_weight_3d: 80.3, weight_change: -5 }, error: null },
    });

    await upsertDailyLogWith(client, MOCK_USER_ID, FUTURE, { weight: null }, mockSettings);

    expect(upsert.mock.calls[0][0]).toMatchObject({ weight: null, avg_weight_3d: null, weight_change: null });
  });

  it("설정을 Promise 로 받아도 기다린다 (기존 행 조회와 나란히)", async () => {
    const { client } = makeClient({ existing: { data: null, error: null } });
    const r = await upsertDailyLogWith(
      client, MOCK_USER_ID, FUTURE, { weight: 79 }, Promise.resolve({ ...mockSettings, startWeight: 85 })
    );
    expect(r.log.weightChange).toBe(-6);
  });
});

describe("closeDailyLogWith", () => {
  it("마감은 입력 칸을 비우지 않는다 — 앱이 들고 있던 로그가 오래돼도 다른 곳에서 채운 값이 남는다", async () => {
    const { client, upsert } = makeClient({ existing: { data: null, error: null } });
    const stale = { ...mockDailyLog, date: "2024-01-16", lunch: null, note: null, weight: 80 };

    const r = await closeDailyLogWith(client, MOCK_USER_ID, mockSettings, stale, 80.5);

    const row = upsert.mock.calls[0][0];
    expect(row).not.toHaveProperty("lunch");
    expect(row).not.toHaveProperty("note");
    expect(row).toMatchObject({ weight: 80, closed: true, date: "2024-01-16" });
    expect(typeof row.daily_summary).toBe("string");
    expect(r?.log.closed).toBe(true);
  });
});
