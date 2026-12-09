/**
 * 에이전트 API 의 하루 기록 — 입력 해석·검증, 응답 모양 (순수 함수, DB 없음).
 *
 * 필드 이름은 DB 와 같은 snake_case. 앱 화면의 칸과 1:1 이다.
 * 에이전트가 틀리기 쉬운 것(단위, "안 먹음" 표기, 오늘 날짜)은 여기서 받아 주거나
 * 무엇이 틀렸는지 사람에게 그대로 전해도 되는 한국어로 알려 준다.
 */

import type { CustomFieldDef, DailyLogUpdate } from "@/lib/types";

export const TIMEZONE = "Asia/Seoul";

export const WEIGHT_MIN = 20;
export const WEIGHT_MAX = 300;
export const WATER_MAX = 10;
export const TEXT_MAX = 300;
export const NOTE_MAX = 1000;

export const LIST_LIMIT_DEFAULT = 31;
export const LIST_LIMIT_MAX = 100;

/** 운동·끼니·야식의 "안 함 / 안 먹음" — 앱이 쓰는 값 그대로 */
export const SKIP = "SKIP";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): ParseResult<T> => ({ ok: true, value });
const fail = <T>(error: string): ParseResult<T> => ({ ok: false, error });

// ── 날짜 ──────────────────────────────────────────────────────────

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YYYY-MM-DD 이면서 달력에 있는 날 (2026-02-30 같은 값은 거른다) */
export function isCalendarDate(s: string): boolean {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** 날짜 문자열 더하기 — 시간대와 무관하게 달력 기준 */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

const DATE_ALIASES: Record<string, number> = {
  today: 0,
  yesterday: -1,
  "오늘": 0,
  "어제": -1,
  "그제": -2,
  "그저께": -2,
};

/**
 * 경로·쿼리·본문의 날짜. `today`·`yesterday`(한국 날짜 기준)도 받는다 —
 * 에이전트가 다른 시간대에서 돌아도 "오늘" 이 어긋나지 않게.
 */
export function resolveDate(input: unknown, today: string): string | null {
  if (typeof input !== "string") return null;
  const s = input.trim();
  const alias = DATE_ALIASES[s.toLowerCase()];
  if (alias !== undefined) return addDays(today, alias);
  return isCalendarDate(s) ? s : null;
}

export const DATE_HINT = "날짜는 YYYY-MM-DD(한국 날짜) 또는 today / yesterday 로 보내 주세요.";

// ── 쓰기 ──────────────────────────────────────────────────────────

/** 보낼 수 있는 필드 → 앱 내부 이름 */
const WRITABLE = {
  weight: "weight",
  water: "water",
  exercise: "exercise",
  breakfast: "breakfast",
  lunch: "lunch",
  dinner: "dinner",
  dinner_alcohol: "dinnerAlcohol",
  late_snack: "lateSnack",
  late_snack_alcohol: "lateSnackAlcohol",
  custom_field_value: "customFieldValue",
  note: "note",
} as const satisfies Record<string, keyof DailyLogUpdate>;

export type WritableField = keyof typeof WRITABLE;
export const WRITABLE_FIELDS = Object.keys(WRITABLE) as WritableField[];

/** 응답에만 있는 필드 — GET 결과를 그대로 PATCH 에 넣어도 되도록 조용히 무시한다 */
const READ_ONLY = new Set([
  "date", "day", "status", "has_input", "avg_weight_3d", "weight_change", "water_goal",
  "feedback", "daily_summary", "one_liner", "updated_at",
]);

/** "안 함 / 안 먹음" 으로 읽는 말 — 정확히 이 말일 때만 (문장 속 단어는 건드리지 않는다) */
const SKIP_WORDS_MEAL = new Set(["skip", "none", "안 먹음", "안먹음", "안 먹었음", "안먹었음", "굶음", "x"]);
const SKIP_WORDS_EXERCISE = new Set(["skip", "none", "안 함", "안함", "안 했음", "안했음", "x"]);

function camelToSnake(k: string): string {
  return k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function parseNumber(v: unknown): number | null | undefined {
  if (v === null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.trim().replace(/\s*(kg|l|ℓ)$/i, ""));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

type TextKind = "meal" | "exercise" | "plain";

function parseText(
  field: string,
  v: unknown,
  kind: TextKind,
  max: number
): ParseResult<string | null> {
  if (v === null) return ok(null);
  if (typeof v !== "string") return fail(`${field} 는 문자열이나 null 이어야 해요.`);
  const s = v.trim();
  if (s === "") return ok(null);
  if (kind !== "plain") {
    const words = kind === "meal" ? SKIP_WORDS_MEAL : SKIP_WORDS_EXERCISE;
    if (words.has(s.toLowerCase())) return ok(SKIP);
  }
  if (s.length > max) return fail(`${field} 는 ${max}자까지예요. (지금 ${s.length}자)`);
  return ok(s);
}

/**
 * 본문 → 저장할 값. 보낸 필드만 담긴다 (null = 그 칸 비우기).
 * `date` 는 호출하는 쪽이 따로 다루므로 여기서는 지나친다.
 */
export function parseDailyLogWrite(
  body: Record<string, unknown>,
  customField: CustomFieldDef | null
): ParseResult<DailyLogUpdate> {
  const unknownKeys = Object.keys(body).filter(
    (k) => !(k in WRITABLE) && !READ_ONLY.has(k)
  );
  if (unknownKeys.length > 0) {
    const hints = unknownKeys.map((k) => {
      const snake = camelToSnake(k);
      return snake !== k && snake in WRITABLE ? `${k} → ${snake}` : k;
    });
    return fail(
      `모르는 필드예요: ${hints.join(", ")}. 쓸 수 있는 필드: ${WRITABLE_FIELDS.join(", ")}`
    );
  }

  const out: DailyLogUpdate = {};
  const has = (k: WritableField) => Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined;

  if (has("weight")) {
    const n = parseNumber(body.weight);
    if (n === undefined) return fail("weight 는 kg 단위 숫자예요. (예: 72.4)");
    if (n !== null && (n < WEIGHT_MIN || n > WEIGHT_MAX)) {
      return fail(`weight 는 ${WEIGHT_MIN}~${WEIGHT_MAX}kg 사이여야 해요.`);
    }
    out.weight = n === null ? null : round1(n);
  }

  if (has("water")) {
    const n = parseNumber(body.water);
    if (n === undefined) return fail("water 는 리터(L) 단위 숫자예요. (예: 1.5)");
    if (n !== null && (n < 0 || n > WATER_MAX)) {
      return fail(
        n > WATER_MAX && n <= 10_000
          ? `water 는 리터(L) 단위예요. ${n}ml 는 ${round1(n / 1000)}L 예요.`
          : `water 는 0~${WATER_MAX}L 사이여야 해요.`
      );
    }
    out.water = n === null ? null : round1(n);
  }

  const texts: [WritableField, TextKind, number][] = [
    ["exercise", "exercise", TEXT_MAX],
    ["breakfast", "meal", TEXT_MAX],
    ["lunch", "meal", TEXT_MAX],
    ["dinner", "meal", TEXT_MAX],
    ["late_snack", "meal", TEXT_MAX],
    ["note", "plain", NOTE_MAX],
  ];
  for (const [field, kind, max] of texts) {
    if (!has(field)) continue;
    const r = parseText(field, body[field], kind, max);
    if (!r.ok) return r;
    (out as Record<string, unknown>)[WRITABLE[field]] = r.value;
  }

  for (const field of ["dinner_alcohol", "late_snack_alcohol"] as const) {
    if (!has(field)) continue;
    const v = body[field];
    if (v !== null && typeof v !== "boolean") return fail(`${field} 는 true / false / null 이어야 해요.`);
    (out as Record<string, unknown>)[WRITABLE[field]] = v;
  }

  // 끼니를 지우면 거기 붙은 술 표시도 함께 — 술만 남아 "술 마신 날" 로 세지지 않도록
  if (out.dinner === null && !has("dinner_alcohol")) out.dinnerAlcohol = null;
  if (out.lateSnack === null && !has("late_snack_alcohol")) out.lateSnackAlcohol = null;

  if (has("custom_field_value")) {
    const v = body.custom_field_value;
    if (v !== null && !customField) {
      return fail("맞춤 입력 항목이 설정돼 있지 않아요. 앱 설정에서 먼저 만들어 주세요.");
    }
    const r = parseText("custom_field_value", v, "plain", TEXT_MAX);
    if (!r.ok) return r;
    if (r.value !== null && customField?.type === "select") {
      const options = customField.options ?? [];
      if (!options.includes(r.value)) {
        return fail(`custom_field_value(${customField.name}) 는 ${options.map((o) => `"${o}"`).join(", ")} 중 하나여야 해요.`);
      }
    }
    out.customFieldValue = r.value;
  }

  if (Object.keys(out).length === 0) {
    return fail(`바꿀 필드가 없어요. 쓸 수 있는 필드: ${WRITABLE_FIELDS.join(", ")}`);
  }
  return ok(out);
}

// ── 응답 ──────────────────────────────────────────────────────────

export type ApiLogStatus = "open" | "closed" | "skipped";

export interface ApiDailyLog {
  date: string;
  day: number;
  status: ApiLogStatus;
  has_input: boolean;
  weight: number | null;
  avg_weight_3d: number | null;
  weight_change: number | null;
  water: number | null;
  water_goal: number | null;
  exercise: string | null;
  breakfast: string | null;
  lunch: string | null;
  dinner: string | null;
  dinner_alcohol: boolean | null;
  late_snack: string | null;
  late_snack_alcohol: boolean | null;
  custom_field_value: string | null;
  note: string | null;
  feedback: string | null;
  daily_summary: string | null;
  one_liner: string | null;
  updated_at: string | null;
}

/** "무언가 입력한 날" 판정 칸 — 빈 날 채우기로 생긴 빈 행을 가려낸다 */
export const INPUT_COLUMNS = [
  "weight", "water", "exercise", "breakfast", "lunch", "dinner",
  "late_snack", "note", "custom_field_value",
] as const;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

/** 예전 앱이 쓰던 "N" 은 지금의 "SKIP" 과 같은 뜻 — 에이전트에겐 한 가지로 */
const skipNormalized = (v: unknown): string | null => {
  const s = str(v);
  return s === "N" ? SKIP : s;
};

export function statusOf(row: { closed?: unknown; daily_summary?: unknown }): ApiLogStatus {
  if (row.closed !== true) return "open";
  return row.daily_summary == null ? "skipped" : "closed";
}

export function toApiDailyLog(row: Record<string, unknown>): ApiDailyLog {
  return {
    date: String(row.date),
    day: num(row.day) ?? 0,
    status: statusOf(row),
    has_input: INPUT_COLUMNS.some((c) => row[c] !== null && row[c] !== undefined),
    weight: num(row.weight),
    avg_weight_3d: num(row.avg_weight_3d),
    weight_change: num(row.weight_change),
    water: num(row.water),
    water_goal: num(row.water_goal),
    exercise: skipNormalized(row.exercise),
    breakfast: str(row.breakfast),
    lunch: str(row.lunch),
    dinner: str(row.dinner),
    dinner_alcohol: bool(row.dinner_alcohol),
    late_snack: skipNormalized(row.late_snack),
    late_snack_alcohol: bool(row.late_snack_alcohol),
    custom_field_value: str(row.custom_field_value),
    note: str(row.note),
    feedback: str(row.feedback),
    daily_summary: str(row.daily_summary),
    one_liner: str(row.one_liner),
    updated_at: str(row.updated_at),
  };
}

// ── 목록 조회 조건 ────────────────────────────────────────────────

export interface ListQuery {
  from: string | null;
  to: string | null;
  status: ApiLogStatus | null;
  hasInput: boolean;
  order: "asc" | "desc";
  limit: number;
  offset: number;
}

function parseIntParam(v: string | null, name: string, min: number, max: number, dflt: number): ParseResult<number> {
  if (v === null || v.trim() === "") return ok(dflt);
  if (!/^\d+$/.test(v.trim())) return fail(`${name} 는 ${min} 이상의 정수예요.`);
  const n = Number(v);
  if (n < min || n > max) return fail(`${name} 는 ${min}~${max} 사이예요.`);
  return ok(n);
}

export function parseListQuery(params: URLSearchParams, today: string): ParseResult<ListQuery> {
  const rawFrom = params.get("from");
  const rawTo = params.get("to");
  const from = rawFrom ? resolveDate(rawFrom, today) : null;
  const to = rawTo ? resolveDate(rawTo, today) : null;
  if (rawFrom && !from) return fail(`from 이 올바르지 않아요. ${DATE_HINT}`);
  if (rawTo && !to) return fail(`to 가 올바르지 않아요. ${DATE_HINT}`);
  if (from && to && from > to) return fail("from 이 to 보다 뒤예요.");

  const rawStatus = params.get("status");
  if (rawStatus && !["open", "closed", "skipped"].includes(rawStatus)) {
    return fail("status 는 open / closed / skipped 중 하나예요.");
  }

  const rawHasInput = params.get("has_input");
  if (rawHasInput && !["true", "false"].includes(rawHasInput)) {
    return fail("has_input 은 true / false 예요.");
  }

  const rawOrder = params.get("order");
  if (rawOrder && rawOrder !== "asc" && rawOrder !== "desc") return fail("order 는 asc / desc 예요.");

  const limit = parseIntParam(params.get("limit"), "limit", 1, LIST_LIMIT_MAX, LIST_LIMIT_DEFAULT);
  if (!limit.ok) return limit;
  const offset = parseIntParam(params.get("offset"), "offset", 0, 100_000, 0);
  if (!offset.ok) return offset;

  return ok({
    from,
    to,
    status: (rawStatus as ApiLogStatus | null) ?? null,
    hasInput: rawHasInput === "true",
    order: rawOrder === "asc" ? "asc" : "desc",
    limit: limit.value,
    offset: offset.value,
  });
}
