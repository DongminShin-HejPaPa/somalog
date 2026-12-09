/**
 * /api/v1/daily-logs 의 실제 읽기·쓰기.
 *
 * 쿠키 세션이 없으므로 서비스 롤(admin)로 다룬다 → RLS 가 대신 걸러 주지 않는다.
 * 그래서 **모든 쿼리**에 `user_id = 키 주인` 을 직접 건다 (읽기뿐 아니라 고치기·지우기의 WHERE 에도).
 *
 * 저장·마감은 앱과 같은 서비스 함수(upsertDailyLogWith / closeDailyLogWith)를 그대로 거친다 —
 * D+N, 3일 평균, 시작 대비 변화량, Hard Reset 판정, 코치 피드백, 하루평가가 앱에서 입력한 것과 똑같이 남는다.
 *
 * 앱과 같은 규칙:
 *   · 미래 날짜, 지금 챕터의 시작일보다 앞선 날짜에는 쓸 수 없다 (앱 달력이 가는 범위와 같음)
 *   · 마감했거나 건너뛴 날은 읽기 전용 — 먼저 reopen 으로 다시 연다 (앱의 "수정하기")
 */

import { createAdminClient } from "@/lib/supabase/admin";
import type { DbClient } from "@/lib/supabase/types";
import { formatDate, getDayNumber } from "@/lib/utils/date-utils";
import { milestoneToastMessage } from "@/lib/utils/milestone-toast";
import { readSettingsWith } from "@/lib/services/settings-service";
import {
  upsertDailyLogWith,
  closeDailyLogWith,
  refreshFollowingAvg3d,
  rowToDailyLog,
  enrichSingleIntensiveDay,
  type CloseContext,
} from "@/lib/services/daily-log-service";
import { evaluateCloseEvents, commitCloseEvent } from "@/lib/services/achievement-service";
import type { Settings } from "@/lib/types";
import type { ApiPrincipal } from "./auth";
import { ApiHttpError, badRequest, serviceUnavailable } from "./run";
import {
  DATE_HINT,
  INPUT_COLUMNS,
  TIMEZONE,
  parseDailyLogWrite,
  resolveDate,
  statusOf,
  toApiDailyLog,
  type ApiDailyLog,
  type ListQuery,
} from "./daily-log-input";

const COLUMNS =
  "date, day, closed, weight, avg_weight_3d, weight_change, water, water_goal, exercise, " +
  "breakfast, lunch, dinner, dinner_alcohol, late_snack, late_snack_alcohol, custom_field_value, " +
  "note, feedback, daily_summary, one_liner, updated_at";

type Row = Record<string, unknown>;

const todayKst = () => formatDate(new Date());

function admin(): DbClient {
  return createAdminClient();
}

/** 경로의 날짜 (YYYY-MM-DD / today / yesterday) */
export function pathDate(raw: string): string {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw); // "%EC%98%A4%EB%8A%98"(오늘) 처럼 인코딩된 채로 올 때
  } catch {
    // 이미 풀린 값 — 그대로
  }
  const date = resolveDate(decoded, todayKst());
  if (!date) throw badRequest(`날짜가 올바르지 않아요: ${raw}. ${DATE_HINT}`);
  return date;
}

function notFound(date: string): ApiHttpError {
  return new ApiHttpError(404, "not_found", `${date} 의 기록이 없어요.`);
}

function closedError(date: string, row: Row): ApiHttpError {
  const skipped = statusOf(row) === "skipped";
  return new ApiHttpError(
    409,
    "day_closed",
    skipped
      ? `${date} 은 건너뛴 날이에요. 기록하려면 먼저 POST /daily-logs/${date}/reopen 으로 다시 열어 주세요.`
      : `${date} 은 이미 마감한 날이에요. 고치려면 먼저 POST /daily-logs/${date}/reopen 으로 다시 열어 주세요. (다시 열면 그날의 하루평가가 지워지고, 고친 뒤 close 로 다시 마감할 수 있어요)`
  );
}

async function loadSettings(db: DbClient, userId: string): Promise<Settings> {
  try {
    return await readSettingsWith(db, userId);
  } catch (e) {
    console.error("[agent-api] 설정 조회 실패", e);
    throw serviceUnavailable();
  }
}

/** 쓰기 전 공통 확인 — 첫 설정, 날짜 범위 */
function assertWritableDate(settings: Settings, date: string): void {
  if (!settings.onboardingComplete) {
    throw new ApiHttpError(409, "onboarding_required", "앱에서 처음 설정(키·체중·목표)을 먼저 마쳐 주세요.");
  }
  const today = todayKst();
  if (date > today) throw badRequest(`미래 날짜(${date})에는 기록할 수 없어요. 오늘은 ${today} 이에요.`);
  if (settings.dietStartDate && date < settings.dietStartDate) {
    throw badRequest(
      `${date} 은 지금 다이어트의 시작일(${settings.dietStartDate})보다 앞선 날이라 기록할 수 없어요.`
    );
  }
}

function dbFailure(where: string, error: unknown): ApiHttpError {
  console.error(`[agent-api] ${where} 실패`, error);
  return serviceUnavailable();
}

// ── 나 ────────────────────────────────────────────────────────────

export async function getMe(who: ApiPrincipal) {
  const db = admin();
  const [settings, latest] = await Promise.all([
    loadSettings(db, who.userId),
    db
      .from("daily_logs")
      .select("date, weight")
      .eq("user_id", who.userId)
      .not("weight", "is", null)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (latest.error) throw dbFailure("최근 체중 조회", latest.error);

  const today = todayKst();
  const latestWeight = latest.data
    ? { date: latest.data.date as string, weight: Number(latest.data.weight) }
    : null;

  return {
    user: { id: who.userId, display_name: who.displayName },
    today,
    timezone: TIMEZONE,
    onboarding_complete: settings.onboardingComplete,
    diet: settings.onboardingComplete
      ? {
          mode: settings.mode,
          start_date: settings.dietStartDate,
          day: getDayNumber(today, settings.dietStartDate),
          start_weight: settings.startWeight,
          target_weight: settings.targetWeight,
          target_months: settings.targetMonths,
          water_goal: settings.waterGoal,
          weight_routine: settings.routineWeightTime,
        }
      : null,
    latest_weight: latestWeight,
    custom_field: settings.customField
      ? {
          name: settings.customField.name,
          type: settings.customField.type,
          options: settings.customField.type === "select" ? settings.customField.options ?? [] : null,
        }
      : null,
  };
}

// ── 읽기 ──────────────────────────────────────────────────────────

export async function listDailyLogs(
  who: ApiPrincipal,
  q: ListQuery
): Promise<{ data: ApiDailyLog[]; has_more: boolean }> {
  let query = admin().from("daily_logs").select(COLUMNS).eq("user_id", who.userId);

  if (q.from) query = query.gte("date", q.from);
  if (q.to) query = query.lte("date", q.to);
  if (q.status === "open") query = query.eq("closed", false);
  if (q.status === "closed") query = query.eq("closed", true).not("daily_summary", "is", null);
  if (q.status === "skipped") query = query.eq("closed", true).is("daily_summary", null);
  if (q.hasInput) query = query.or(INPUT_COLUMNS.map((c) => `${c}.not.is.null`).join(","));

  // 한 건 더 읽어 다음 쪽이 있는지 본다
  const { data, error } = await query
    .order("date", { ascending: q.order === "asc" })
    .range(q.offset, q.offset + q.limit);

  if (error) throw dbFailure("기록 목록", error);
  const rows = (data ?? []) as unknown as Row[];
  return { data: rows.slice(0, q.limit).map(toApiDailyLog), has_more: rows.length > q.limit };
}

async function findRow(db: DbClient, userId: string, date: string): Promise<Row | null> {
  const { data, error } = await db
    .from("daily_logs")
    .select(COLUMNS)
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();
  if (error) throw dbFailure("기록 조회", error);
  return (data as unknown as Row | null) ?? null;
}

export async function getDailyLogApi(who: ApiPrincipal, date: string): Promise<ApiDailyLog> {
  const row = await findRow(admin(), who.userId, date);
  if (!row) throw notFound(date);
  return toApiDailyLog(row);
}

// ── 쓰기 (만들기·고치기 공용 — 그날 칸에 보낸 값만 채운다) ─────────────

export async function writeDailyLog(
  who: ApiPrincipal,
  date: string,
  body: Record<string, unknown>
): Promise<{ log: ApiDailyLog; created: boolean }> {
  const db = admin();
  const [settings, existing] = await Promise.all([
    loadSettings(db, who.userId),
    findRow(db, who.userId, date),
  ]);
  assertWritableDate(settings, date);
  if (existing && existing.closed === true) throw closedError(date, existing);

  const parsed = parseDailyLogWrite(body, settings.customField);
  if (!parsed.ok) throw badRequest(parsed.error);

  try {
    const { row, created } = await upsertDailyLogWith(db, who.userId, date, parsed.value, settings, who.userId);
    return { log: toApiDailyLog(row), created };
  } catch (e) {
    throw dbFailure("기록 저장", e);
  }
}

// ── 지우기 ────────────────────────────────────────────────────────

export async function deleteDailyLog(who: ApiPrincipal, date: string): Promise<void> {
  const db = admin();
  const existing = await findRow(db, who.userId, date);
  if (!existing) throw notFound(date);
  if (existing.closed === true) throw closedError(date, existing);

  // 읽은 뒤 그사이 마감됐다면 지우지 않는다 (closed=false 조건을 WHERE 에 함께)
  const { data, error } = await db
    .from("daily_logs")
    .delete()
    .eq("user_id", who.userId)
    .eq("date", date)
    .eq("closed", false)
    .select("date");
  if (error) throw dbFailure("기록 지우기", error);
  if (!data?.length) throw new ApiHttpError(409, "day_closed", `${date} 의 기록이 방금 바뀌었어요. 다시 확인해 주세요.`);

  // 지운 날의 체중이 뒤 이틀의 3일 평균에 들어가 있었다면 다시 계산
  if (existing.weight !== null && existing.weight !== undefined) {
    await refreshFollowingAvg3d(db, who.userId, date);
  }
}

// ── 마감 · 다시 열기 ───────────────────────────────────────────────

export interface Celebration {
  kind: string;
  message: string;
}

export async function closeDailyLogApi(
  who: ApiPrincipal,
  date: string
): Promise<{ log: ApiDailyLog; already_closed: boolean; celebration: Celebration | null }> {
  const db = admin();
  const [settings, row, prev] = await Promise.all([
    loadSettings(db, who.userId),
    db.from("daily_logs").select("*").eq("user_id", who.userId).eq("date", date).maybeSingle(),
    db
      .from("daily_logs")
      .select("weight")
      .eq("user_id", who.userId)
      .lt("date", date)
      .not("weight", "is", null)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (row.error || prev.error) throw dbFailure("마감 준비", row.error ?? prev.error);
  assertWritableDate(settings, date);

  const current = row.data as Row | null;
  if (!current) throw new ApiHttpError(404, "not_found", `${date} 의 기록이 없어요. 먼저 기록을 남긴 뒤 마감해 주세요.`);
  // 이미 마감한 날 — 다시 보내도 같은 결과 (재시도 안전)
  if (statusOf(current) === "closed") {
    return { log: toApiDailyLog(current), already_closed: true, celebration: null };
  }

  const existing = await enrichSingleIntensiveDay(db, who.userId, rowToDailyLog(current), settings);
  const prevWeight = prev.data?.weight != null ? Number(prev.data.weight) : null;
  const ctx: CloseContext = { supabase: db, userId: who.userId, settings, log: existing, prevWeight };

  // 앱과 같이: 이벤트 판정 읽기를 AI 하루평가 생성과 나란히 돌린다
  const pending = evaluateCloseEvents(ctx).catch(() => null);
  const closed = await closeDailyLogWith(db, who.userId, settings, existing, prevWeight, who.userId);
  if (!closed) throw dbFailure("마감 저장", "upsert 실패");

  let celebration: Celebration | null = null;
  const decision = await pending;
  if (decision) {
    if (decision.goalEvent?.kind === "first") {
      // 목표 첫 달성의 축하 화면은 앱에서만 열린다 — 여기서 기록해 버리면 다시는 볼 수 없다.
      // 기록하지 않고 두면 앱에서 마감할 때(체중이 목표 이하라면) 축하 화면이 열린다.
      celebration = { kind: "goal_reached", message: "🎉 목표 체중 달성! 정말 해냈어요" };
    } else {
      await commitCloseEvent(ctx, decision).catch(() => {});
      if (decision.goalEvent?.kind === "repeat") {
        celebration = { kind: "goal_returned", message: "🎉 목표 체중 복귀! 다시 잘 버텼어요" };
      } else if (decision.milestoneEvent) {
        celebration = {
          kind: decision.milestoneEvent.kind,
          message: milestoneToastMessage(decision.milestoneEvent),
        };
      }
    }
  }

  return { log: toApiDailyLog(closed.row), already_closed: false, celebration };
}

export async function reopenDailyLogApi(who: ApiPrincipal, date: string): Promise<ApiDailyLog> {
  const db = admin();
  // 다시 연 날은 고칠 수 있어야 한다 — 쓸 수 없는 날(미래·지난 챕터)은 열지 않는다
  assertWritableDate(await loadSettings(db, who.userId), date);

  const { data, error } = await db
    .from("daily_logs")
    .update({ closed: false, daily_summary: null, one_liner: null })
    .eq("user_id", who.userId)
    .eq("date", date)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw dbFailure("다시 열기", error);
  if (!data) throw notFound(date);
  return toApiDailyLog(data as unknown as Row);
}
