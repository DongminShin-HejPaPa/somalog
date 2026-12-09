import { describe, it, expect } from "vitest";
import {
  addDays,
  isCalendarDate,
  parseDailyLogWrite,
  parseListQuery,
  resolveDate,
  statusOf,
  toApiDailyLog,
  SKIP,
} from "@/lib/agent-api/daily-log-input";
import type { CustomFieldDef } from "@/lib/types";

const TODAY = "2026-12-09";

describe("날짜", () => {
  it("달력에 없는 날은 거른다", () => {
    expect(isCalendarDate("2026-02-28")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2026-02-29")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("2026-1-01")).toBe(false);
    expect(isCalendarDate("26-01-01")).toBe(false);
  });

  it("달·해 경계를 넘어 더한다", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("today / yesterday / 오늘 / 어제 를 한국 날짜로 푼다", () => {
    expect(resolveDate("today", TODAY)).toBe(TODAY);
    expect(resolveDate("Yesterday", TODAY)).toBe("2026-12-08");
    expect(resolveDate("오늘", TODAY)).toBe(TODAY);
    expect(resolveDate("어제", "2027-01-01")).toBe("2026-12-31");
    expect(resolveDate(" 2026-12-01 ", TODAY)).toBe("2026-12-01");
    expect(resolveDate("2026/12/01", TODAY)).toBeNull();
    expect(resolveDate(20261201, TODAY)).toBeNull();
  });
});

describe("쓰기 본문 해석", () => {
  const parse = (body: Record<string, unknown>, cf: CustomFieldDef | null = null) =>
    parseDailyLogWrite(body, cf);

  it("체중은 kg, 소수 첫째 자리로 반올림 — 숫자 문자열·단위도 받는다", () => {
    expect(parse({ weight: 72.46 })).toEqual({ ok: true, value: { weight: 72.5 } });
    expect(parse({ weight: "72.4" })).toEqual({ ok: true, value: { weight: 72.4 } });
    expect(parse({ weight: "72.4kg" })).toEqual({ ok: true, value: { weight: 72.4 } });
    expect(parse({ weight: null })).toEqual({ ok: true, value: { weight: null } });
  });

  it("말이 안 되는 체중은 막는다", () => {
    const r = parse({ weight: 7240 });
    expect(r.ok).toBe(false);
    expect(parse({ weight: "많이" }).ok).toBe(false);
    expect(parse({ weight: true }).ok).toBe(false);
  });

  it("물은 리터 — ml 로 보낸 듯하면 바꿔 보낼 값을 알려 준다", () => {
    expect(parse({ water: 1.5 })).toEqual({ ok: true, value: { water: 1.5 } });
    const r = parse({ water: 1500 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("1.5");
  });

  it("'안 먹음'·'안 함' 같은 말은 앱의 SKIP 으로 — 문장 속 단어는 그대로", () => {
    expect(parse({ lunch: "안 먹음" })).toEqual({ ok: true, value: { lunch: SKIP } });
    expect(parse({ late_snack: "skip" })).toEqual({ ok: true, value: { lateSnack: SKIP } });
    expect(parse({ exercise: "안함" })).toEqual({ ok: true, value: { exercise: SKIP } });
    expect(parse({ lunch: "샐러드 (밥은 안 먹음)" })).toEqual({
      ok: true,
      value: { lunch: "샐러드 (밥은 안 먹음)" },
    });
    // 운동의 "안 먹음" 은 운동 말이 아니므로 그대로
    expect(parse({ exercise: "안 먹음" })).toEqual({ ok: true, value: { exercise: "안 먹음" } });
  });

  it("빈 문자열은 비우기, 앞뒤 공백은 지운다", () => {
    expect(parse({ dinner: "  " })).toEqual({ ok: true, value: { dinner: null, dinnerAlcohol: null } });
    expect(parse({ note: "  회식  " })).toEqual({ ok: true, value: { note: "회식" } });
  });

  it("끼니를 지우면 술 표시도 함께 지운다 — 술 표시를 직접 보냈으면 그 값", () => {
    expect(parse({ dinner: null })).toEqual({ ok: true, value: { dinner: null, dinnerAlcohol: null } });
    expect(parse({ late_snack: null })).toEqual({
      ok: true,
      value: { lateSnack: null, lateSnackAlcohol: null },
    });
    expect(parse({ dinner: null, dinner_alcohol: true })).toEqual({
      ok: true,
      value: { dinner: null, dinnerAlcohol: true },
    });
    expect(parse({ dinner: "삼겹살", dinner_alcohol: true })).toEqual({
      ok: true,
      value: { dinner: "삼겹살", dinnerAlcohol: true },
    });
  });

  it("술 표시는 boolean 만", () => {
    expect(parse({ dinner_alcohol: "yes" }).ok).toBe(false);
  });

  it("모르는 필드는 막고, camelCase 면 맞는 이름을 알려 준다", () => {
    const r = parse({ lateSnack: "치킨" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("lateSnack → late_snack");
    expect(parse({ calories: 300 }).ok).toBe(false);
  });

  it("GET 결과를 그대로 보내도 읽기 전용 칸은 조용히 지나친다", () => {
    const r = parse({
      date: TODAY,
      day: 30,
      status: "open",
      has_input: true,
      avg_weight_3d: 72,
      weight_change: -3,
      water_goal: 2,
      feedback: "좋아요",
      daily_summary: null,
      one_liner: null,
      updated_at: "x",
      weight: 72.1,
    });
    expect(r).toEqual({ ok: true, value: { weight: 72.1 } });
  });

  it("바꿀 칸이 하나도 없으면 막는다", () => {
    expect(parse({}).ok).toBe(false);
    expect(parse({ date: TODAY }).ok).toBe(false);
  });

  it("글자 수 제한", () => {
    expect(parse({ lunch: "가".repeat(301) }).ok).toBe(false);
    expect(parse({ note: "가".repeat(1000) }).ok).toBe(true);
    expect(parse({ note: "가".repeat(1001) }).ok).toBe(false);
  });

  describe("맞춤 입력", () => {
    const select: CustomFieldDef = { name: "컨디션", type: "select", options: ["좋음", "보통", "나쁨"] };
    const text: CustomFieldDef = { name: "간식", type: "text" };

    it("항목이 없으면 값을 쓸 수 없다 (비우기는 된다)", () => {
      expect(parse({ custom_field_value: "좋음" }).ok).toBe(false);
      expect(parse({ custom_field_value: null })).toEqual({ ok: true, value: { customFieldValue: null } });
    });

    it("선택형은 선택지 중 하나만", () => {
      expect(parse({ custom_field_value: "좋음" }, select)).toEqual({
        ok: true,
        value: { customFieldValue: "좋음" },
      });
      const r = parse({ custom_field_value: "최고" }, select);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toContain("\"보통\"");
    });

    it("자유 입력형은 글자면 된다", () => {
      expect(parse({ custom_field_value: "아몬드 한 줌" }, text)).toEqual({
        ok: true,
        value: { customFieldValue: "아몬드 한 줌" },
      });
    });
  });
});

describe("응답 모양", () => {
  const row = {
    date: "2026-12-08",
    day: 30,
    closed: true,
    weight: "72.4", // PostgREST 가 numeric 을 문자열로 줄 때도
    avg_weight_3d: 72.6,
    weight_change: -2.6,
    water: 1.8,
    water_goal: 2,
    exercise: "N",
    breakfast: null,
    lunch: "비빔밥",
    dinner: SKIP,
    dinner_alcohol: null,
    late_snack: null,
    late_snack_alcohol: null,
    custom_field_value: null,
    note: null,
    feedback: "좋아요",
    daily_summary: "잘했어요",
    one_liner: "한 줄",
    updated_at: "2026-12-08T12:00:00Z",
    user_id: "숨겨야 하는 값",
  };

  it("snake_case 그대로, 숫자는 숫자로, 예전 N 은 SKIP 으로", () => {
    const out = toApiDailyLog(row);
    expect(out.weight).toBe(72.4);
    expect(out.exercise).toBe(SKIP);
    expect(out.dinner).toBe(SKIP);
    expect(out.status).toBe("closed");
    expect(out.has_input).toBe(true);
    expect(out).not.toHaveProperty("user_id");
  });

  it("마감 / 건너뜀 / 열림", () => {
    expect(statusOf({ closed: true, daily_summary: "x" })).toBe("closed");
    expect(statusOf({ closed: true, daily_summary: null })).toBe("skipped");
    expect(statusOf({ closed: false, daily_summary: null })).toBe("open");
  });

  it("빈 날 채우기로 생긴 행은 has_input = false", () => {
    expect(toApiDailyLog({ date: "2026-12-01", day: 23, closed: false }).has_input).toBe(false);
  });
});

describe("목록 조건", () => {
  const q = (s: string) => parseListQuery(new URLSearchParams(s), TODAY);

  it("기본값", () => {
    expect(q("")).toEqual({
      ok: true,
      value: { from: null, to: null, status: null, hasInput: false, order: "desc", limit: 31, offset: 0 },
    });
  });

  it("today / yesterday, 상태, 입력한 날만", () => {
    const r = q("from=yesterday&to=today&status=open&has_input=true&order=asc&limit=10&offset=5");
    expect(r).toEqual({
      ok: true,
      value: { from: "2026-12-08", to: TODAY, status: "open", hasInput: true, order: "asc", limit: 10, offset: 5 },
    });
  });

  it("틀린 조건은 무엇이 틀렸는지 알려 준다", () => {
    expect(q("from=2026-12-10&to=2026-12-01").ok).toBe(false);
    expect(q("from=어제쯤").ok).toBe(false);
    expect(q("status=done").ok).toBe(false);
    expect(q("limit=0").ok).toBe(false);
    expect(q("limit=101").ok).toBe(false);
    expect(q("limit=abc").ok).toBe(false);
  });
});
