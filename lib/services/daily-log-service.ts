import { createClient } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/supabase/types";
import type { DailyLog, DailyLogUpdate, WeightPoint, DailyEventPoint, Settings } from "@/lib/types";
import { formatDate, getWeekRange } from "@/lib/utils/date-utils";
import {
  computeDay,
  computeWeightChange,
  computeAvgWeight3d,
  computeIntensiveDay,
  enrichIntensiveDay,
} from "@/lib/utils/compute-daily";
import {
  generateDailySummary,
  generateWeeklySummary,
} from "@/lib/utils/templates";
import {
  generateAiFeedback,
  generateAiOneLiner,
  generateAiDailySummary,
} from "@/lib/ai/coach-service";
import { getSettings, getSettingsForUser } from "./settings-service";
import { upsertWeeklyLogWith } from "./weekly-log-service";
import { mockDailyLogs } from "@/lib/mock-data-new";

export function rowToDailyLog(row: Record<string, unknown>): DailyLog {
  return {
    date: row.date as string,
    day: (row.day as number) ?? 0,
    weight: (row.weight as number | null) ?? null,
    avgWeight3d: (row.avg_weight_3d as number | null) ?? null,
    weightChange: (row.weight_change as number | null) ?? null,
    water: (row.water as number | null) ?? null,
    waterGoal: (row.water_goal as number | null) ?? null,
    exercise: (row.exercise as string | null) ?? null,
    breakfast: (row.breakfast as string | null) ?? null,
    lunch: (row.lunch as string | null) ?? null,
    dinner: (row.dinner as string | null) ?? null,
    dinnerAlcohol: (row.dinner_alcohol as boolean | null) ?? null,
    lateSnack: (row.late_snack as string | null) ?? null,
    lateSnackAlcohol: (row.late_snack_alcohol as boolean | null) ?? null,
    customFieldValue: (row.custom_field_value as string | null) ?? null,
    note: (row.note as string | null) ?? null,
    closed: (row.closed as boolean) ?? false,
    intensiveDay: (row.intensive_day as boolean | null) ?? null,
    feedback: (row.feedback as string | null) ?? null,
    dailySummary: (row.daily_summary as string | null) ?? null,
    oneLiner: (row.one_liner as string | null) ?? null,
  };
}

function dailyLogToRow(
  log: Partial<DailyLog>,
  userId: string
): Record<string, unknown> {
  const row: Record<string, unknown> = { user_id: userId };

  if (log.date !== undefined) row.date = log.date;
  if (log.day !== undefined) row.day = log.day;
  if (log.weight !== undefined) row.weight = log.weight;
  if (log.avgWeight3d !== undefined) row.avg_weight_3d = log.avgWeight3d;
  if (log.weightChange !== undefined) row.weight_change = log.weightChange;
  if (log.water !== undefined) row.water = log.water;
  if (log.waterGoal !== undefined) row.water_goal = log.waterGoal;
  if (log.exercise !== undefined) row.exercise = log.exercise;
  if (log.breakfast !== undefined) row.breakfast = log.breakfast;
  if (log.lunch !== undefined) row.lunch = log.lunch;
  if (log.dinner !== undefined) row.dinner = log.dinner;
  if (log.dinnerAlcohol !== undefined) row.dinner_alcohol = log.dinnerAlcohol;
  if (log.lateSnack !== undefined) row.late_snack = log.lateSnack;
  if (log.lateSnackAlcohol !== undefined) row.late_snack_alcohol = log.lateSnackAlcohol;
  if (log.customFieldValue !== undefined) row.custom_field_value = log.customFieldValue;
  if (log.note !== undefined) row.note = log.note;
  if (log.closed !== undefined) row.closed = log.closed;
  if (log.intensiveDay !== undefined) row.intensive_day = log.intensiveDay;
  if (log.feedback !== undefined) row.feedback = log.feedback;
  if (log.dailySummary !== undefined) row.daily_summary = log.dailySummary;
  if (log.oneLiner !== undefined) row.one_liner = log.oneLiner;

  return row;
}

export async function getTodayLog(): Promise<DailyLog | null> {
  const today = formatDate(new Date());
  return getDailyLog(today);
}

export async function getDailyLog(date: string): Promise<DailyLog | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  // 설정은 행 조회와 나란히 읽는다 — 예전엔 행을 읽은 뒤 getSettings() 가 인증 왕복부터
  // 다시 했다(Route Handler 에선 React.cache 가 동작하지 않음).
  const [{ data, error }, settings] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", date)
      .single(),
    getSettingsForUser(user.id),
  ]);

  if (error || !data) return null;

  const log = rowToDailyLog(data as Record<string, unknown>);
  return enrichSingleIntensiveDay(supabase, user.id, log, settings);
}

/**
 * 단일 로그의 intensiveDay를 '이 날짜 이전의 최저 체중' 기준으로 재계산한다.
 *
 * 저장된 intensive_day 는 쓰기 시점의 최저로 굳어 있어, 이후 다른 날 더 낮은 체중이
 * 입력되면 stale 해진다(예: 오늘 78.8 저장 후 과거 날에 76.8 입력 → 오늘 값은 그대로).
 * 표시용 단일 조회는 항상 이 함수로 재계산해 enrichIntensiveDay(prefix-min)와 동일한
 * 결과를 보장한다. 체중이 없는 날은 직전(이전 날) 체중으로 판정한다.
 */
export async function enrichSingleIntensiveDay(
  supabase: DbClient,
  userId: string,
  log: DailyLog,
  knownSettings?: Settings
): Promise<DailyLog> {
  const settings = knownSettings ?? (await getSettings());
  if (!settings.intensiveDayOn) return log;

  const [{ data: lowestRow }, { data: prevRow }] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("weight")
      .eq("user_id", userId)
      .lt("date", log.date)
      .not("weight", "is", null)
      .order("weight", { ascending: true })
      .limit(1)
      .maybeSingle(),
    log.weight === null
      ? supabase
          .from("daily_logs")
          .select("weight")
          .eq("user_id", userId)
          .lt("date", log.date)
          .not("weight", "is", null)
          .order("date", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null as { weight: number | null } | null }),
  ]);

  const lowestWeight = (lowestRow?.weight as number | null) ?? Infinity;
  const effective = log.weight ?? ((prevRow?.weight as number | null) ?? null);
  return {
    ...log,
    intensiveDay:
      effective !== null
        ? computeIntensiveDay(effective, settings.intensiveDayCriteria, lowestWeight)
        : false,
  };
}

export async function getRecentDailyLogs(count: number): Promise<DailyLog[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const [{ data, error }, settings] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(count),
    getSettings(),
  ]);

  if (error || !data) return [];

  const logs = data.map((row) => rowToDailyLog(row as Record<string, unknown>));
  if (!settings.intensiveDayOn) return logs;

  // prefix-min 방식: 최근 window 안에서 '그 전까지'의 최저 대비 판정한다.
  // 다이어트 중 최저 체중은 보통 최근 구간 안에 있으므로 별도 baseline 쿼리 불필요.
  return enrichIntensiveDay(logs, settings.intensiveDayCriteria);
}

/** date 이전에 체중이 있는 가장 최근 날의 체중. 없으면 null. */
export async function getPreviousWeight(date: string): Promise<number | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("daily_logs")
    .select("weight")
    .eq("user_id", user.id)
    .lt("date", date)
    .not("weight", "is", null)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.weight as number | null | undefined) ?? null;
}

/** "무언가 입력한 날" 판정 칼럼 — 빈 날 채우기로 생긴 빈 행은 제외된다 */
const INPUT_COLUMNS = [
  "weight",
  "water",
  "exercise",
  "breakfast",
  "lunch",
  "dinner",
  "late_snack",
  "note",
  "custom_field_value",
] as const;

/**
 * from ~ 오늘 사이 하나라도 입력한 날짜 목록 (입력 탭 달력 표시용).
 * 날짜 칼럼 하나만 받으므로 1년치여도 수 KB 다.
 */
export async function getInputDates(from: string): Promise<string[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("daily_logs")
    .select("date")
    .eq("user_id", user.id)
    .gte("date", from)
    .lte("date", formatDate(new Date()))
    .or(INPUT_COLUMNS.map((c) => `${c}.not.is.null`).join(","))
    .order("date", { ascending: true })
    .limit(1000);
  if (error || !data) return [];
  return data.map((r) => r.date as string);
}

function shiftDate(date: string, days: number): string {
  const d = new Date(date + "T00:00:00");
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

/**
 * `date` 의 체중이 바뀌면 그 뒤 이틀(3일 평균 창에 들어가는 날)의 3일 평균을 다시 계산한다.
 * 지난 날을 고칠 때만 의미가 있다 — 오늘은 뒤에 날이 없어 조회도 건너뛴다(저장 경로에 왕복 추가 없음).
 * 보조 갱신이라 실패해도 저장 결과에는 영향이 없다.
 */
export async function refreshFollowingAvg3d(
  supabase: DbClient,
  userId: string,
  date: string
): Promise<void> {
  const today = formatDate(new Date());
  if (date >= today) return;
  try {
    const { data } = await supabase
      .from("daily_logs")
      .select("date, weight, avg_weight_3d")
      .eq("user_id", userId)
      .gte("date", shiftDate(date, -1))
      .lte("date", shiftDate(date, 2));
    if (!data || data.length === 0) return;
    const logs = data.map((r) => ({ date: r.date as string, weight: r.weight as number | null })) as DailyLog[];
    for (const target of [shiftDate(date, 1), shiftDate(date, 2)]) {
      const row = data.find((r) => r.date === target);
      // 체중이 없는 날은 3일 평균을 쓰지 않는다 (저장 때도 체중이 있을 때만 계산)
      if (!row || row.weight === null) continue;
      const next = computeAvgWeight3d(target, logs);
      if (next === (row.avg_weight_3d as number | null)) continue;
      await supabase.from("daily_logs").update({ avg_weight_3d: next }).eq("user_id", userId).eq("date", target);
    }
  } catch {
    // 무시 — 다음에 그 날을 저장할 때 다시 계산된다
  }
}

export async function upsertDailyLog(
  date: string,
  data: DailyLogUpdate
): Promise<DailyLog> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { log } = await upsertDailyLogWith(supabase, user.id, date, data, getSettingsForUser(user.id));
  return log;
}

/**
 * 저장 파이프라인 본체 — 앱(쿠키 세션)과 에이전트 API(서비스 롤)가 같은 계산을 거친다.
 * D+N, 수분 목표 스냅샷, 시작 대비 변화량, 3일 평균, Hard Reset 판정, 코치 피드백, 뒤 이틀 3일 평균.
 *
 * - settings: 이미 읽었거나 읽는 중인 설정 (기존 행 조회와 나란히 기다린다)
 * - usageUserId: AI 사용량 기록의 주인 — 쿠키가 없는 경로에서만 넘긴다
 * - 반환 row: 저장된 DB 행 그대로 (API 응답용 updated_at 등)
 */
export async function upsertDailyLogWith(
  supabase: DbClient,
  userId: string,
  date: string,
  data: DailyLogUpdate,
  settingsSource: Settings | Promise<Settings>,
  usageUserId?: string
): Promise<{ log: DailyLog; created: boolean; row: Record<string, unknown> }> {
  // 1. 기존 로그 + 설정을 나란히. 조회 실패를 "새 로그" 로 오인하면 빈 칸으로 덮어쓰게 되므로 throw.
  const [{ data: existingRow, error: existingError }, settings] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", userId)
      .eq("date", date)
      .maybeSingle(),
    settingsSource,
  ]);
  if (existingError) throw new Error(existingError.message);
  const existing = existingRow ? rowToDailyLog(existingRow as Record<string, unknown>) : null;

  const merged: DailyLog = existing
    ? { ...existing, ...data }
    : {
        date,
        day: 0,
        weight: null,
        avgWeight3d: null,
        weightChange: null,
        water: null,
        exercise: null,
        breakfast: null,
        lunch: null,
        dinner: null,
        lateSnack: null,
        note: null,
        closed: false,
        intensiveDay: null,
        feedback: null,
        dailySummary: null,
        oneLiner: null,
        ...data,
      };

  // 체중을 지웠으면 체중에서 나온 값도 함께 비운다 (체중 없는 날은 3일 평균을 쓰지 않는다)
  if (data.weight === null) {
    merged.avgWeight3d = null;
    merged.weightChange = null;
  }

  // 3. day는 항상 계산
  merged.day = computeDay(date, settings.dietStartDate);

  // 수분 목표 스냅샷: 물을 입력한 날은 '그날 적용된 목표'를 함께 저장(추가 쿼리 없음 — settings 재사용).
  // 이후 설정에서 목표를 바꿔도 과거 행은 흔들리지 않는다.
  if (merged.water !== null && merged.water !== undefined) {
    merged.waterGoal = settings.waterGoal;
  }


  // 4. DB에서 파생 필드 계산을 위한 최소 데이터만 조회 (100일 전체 스캔 방지)
  const [
    { data: recentRows },
    { data: lowestRow }
  ] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", userId)
      .lt("date", date)        // 현재 날짜보다 이전 기록만
      .order("date", { ascending: false })
      .limit(7),               // 최근 1주: avg3d 계산 + 피드백 최근 맥락용 공용
    supabase
      .from("daily_logs")
      .select("weight")
      .eq("user_id", userId)
      .neq("date", date)       // 현재 날짜 기록 제외 (새로 입력된 값과 비교)
      .not("weight", "is", null)
      .order("weight", { ascending: true })
      .limit(1)
      .maybeSingle()
  ]);

  // 최근 1주 전체 로그 (날짜 내림차순) — 파생 계산 + 피드백 최근 맥락에 공용
  const recentLogs = (recentRows || []).map((r) =>
    rowToDailyLog(r as Record<string, unknown>)
  );

  // avgWeight3d 계산을 위해 현재 입력 로그(merged)와 최근 로그들을 합성
  const subsetLogs = [merged, ...recentLogs];

  // 직전 체중 기록 (피드백·weightChange를 위해 필요) — 최근 weight가 있는 날
  const prevWeight = recentLogs.find((l) => l.weight !== null)?.weight ?? null;

  // 5. 파생 필드 계산
  const dbLowestW = (lowestRow?.weight as number | null) ?? Infinity;
  const currentW = merged.weight ?? Infinity;
  let lowestW: number | null = Math.min(dbLowestW, currentW);
  if (lowestW === Infinity) lowestW = null;

  if (merged.weight !== null) {
    merged.weightChange = computeWeightChange(merged.weight, settings.startWeight);
    merged.avgWeight3d = computeAvgWeight3d(date, subsetLogs);
    if (settings.intensiveDayOn) {
      merged.intensiveDay = computeIntensiveDay(
        merged.weight,
        settings.intensiveDayCriteria,
        lowestW as number
      );
    }
  } else if (settings.intensiveDayOn && prevWeight !== null) {
    // 오늘 체중 미입력 → 직전 체중 기준으로 intensiveDay 판정
    merged.intensiveDay = computeIntensiveDay(
      prevWeight,
      settings.intensiveDayCriteria,
      lowestW as number
    );
  }

  // 6. 피드백 생성 — 실제로 입력된 항목이 있을 때만 생성
  const changedKeys = (Object.keys(data) as (keyof typeof data)[]).filter(
    (k) => data[k] !== null && data[k] !== undefined
  );
  if (changedKeys.length > 0) {
    const fieldPriority: (keyof typeof data)[] = [
      "weight", "dinner", "lateSnack", "lunch", "breakfast", "exercise", "water", "note",
    ];
    const primaryKey = fieldPriority.find((k) => changedKeys.includes(k)) ?? changedKeys[0] ?? null;
    const fieldLabels: Partial<Record<keyof typeof data, string>> = {
      weight: "체중", water: "수분", exercise: "운동",
      breakfast: "아침 식단", lunch: "점심 식단", dinner: "저녁 식단",
      dinnerAlcohol: "저녁 술", lateSnack: "야식", lateSnackAlcohol: "야식 술", note: "메모",
    };
    const changedField = primaryKey ? (fieldLabels[primaryKey] ?? null) : null;
    merged.feedback = await generateAiFeedback(merged, prevWeight, settings, changedField, recentLogs, usageUserId);
  }
  // changedKeys가 비어 있으면(빈 로그 생성 등) 기존 feedback 그대로 유지 (신규 로그는 null)


  // 6. DB upsert
  const row = dailyLogToRow(merged, userId);

  const { data: upserted, error } = await supabase
    .from("daily_logs")
    .upsert(row, { onConflict: "user_id,date" })
    .select()
    .single();

  if (error || !upserted) throw new Error(error?.message ?? "upsert failed");

  // 지난 날의 체중을 바꿨으면 뒤 이틀의 3일 평균도 맞춘다
  if (data.weight !== undefined && (existing?.weight ?? null) !== merged.weight) {
    await refreshFollowingAvg3d(supabase, userId, date);
  }

  const savedRow = upserted as Record<string, unknown>;
  return { log: rowToDailyLog(savedRow), created: !existingRow, row: savedRow };
}

/** 특정 필드를 null로 초기화 (항목 개별 삭제) */
export async function clearDailyLogField(
  date: string,
  field: "weight" | "water" | "exercise" | "breakfast" | "lunch" | "dinner" | "lateSnack" | "customFieldValue"
): Promise<DailyLog | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const colMap: Record<string, string> = {
    weight: "weight",
    water: "water",
    exercise: "exercise",
    breakfast: "breakfast",
    lunch: "lunch",
    dinner: "dinner",
    lateSnack: "late_snack",
    customFieldValue: "custom_field_value",
  };

  const { data: upserted, error } = await supabase
    .from("daily_logs")
    .update({ [colMap[field]]: null })
    .eq("user_id", user.id)
    .eq("date", date)
    .select()
    .single();

  if (error || !upserted) return null;
  if (field === "weight") await refreshFollowingAvg3d(supabase, user.id, date);
  return rowToDailyLog(upserted as Record<string, unknown>);
}

/** 마감 1회에서 한 번만 확인·조회한 값들 — 마감 이벤트 판정이 재조회 없이 그대로 쓴다. */
export interface CloseContext {
  supabase: DbClient;
  userId: string;
  settings: Settings;
  /** 마감 대상 로그 (마감 직전 상태) */
  log: DailyLog;
  /** 이 날짜 이전 가장 최근 체중 */
  prevWeight: number | null;
}

export async function closeDailyLog(
  date: string,
  existingLog?: DailyLog,
  hooks?: {
    /**
     * 컨텍스트가 준비되는 즉시(AI 총평 생성 전) 동기 호출된다.
     * 호출자는 여기서 마감 이벤트 판정 읽기를 시작해 AI 대기 시간 뒤에 숨긴다.
     */
    onContext?: (ctx: CloseContext) => void;
  }
): Promise<DailyLog | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  // 로그·설정·이전 체중을 한 번에. 설정은 이미 확인한 user.id 로 바로 읽는다 —
  // getSettings() 는 auth.getUser 왕복을 한 번 더 하고, Server Action 안에선
  // React.cache 가 동작하지 않아 부를 때마다 반복된다 (settings-service 주석 참고).
  const [existing, settings, { data: prevRow }] = await Promise.all([
    existingLog ? Promise.resolve(existingLog) : getDailyLog(date),
    getSettingsForUser(user.id),
    supabase
      .from("daily_logs")
      .select("weight")
      .eq("user_id", user.id)
      .lt("date", date)
      .not("weight", "is", null)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!existing) return null;

  const prevWeight = prevRow?.weight ? Number(prevRow.weight) : null;
  hooks?.onContext?.({ supabase, userId: user.id, settings, log: existing, prevWeight });

  const closed = await closeDailyLogWith(supabase, user.id, settings, existing, prevWeight);
  return closed?.log ?? null;
}

/** 마감에서 바꾸지 않는 입력 칸 (+ 거기서 나온 값) */
const CLOSE_PRESERVED_KEYS = [
  "weight", "avgWeight3d", "weightChange", "water", "waterGoal", "exercise",
  "breakfast", "lunch", "dinner", "dinnerAlcohol", "lateSnack", "lateSnackAlcohol",
  "customFieldValue", "note", "feedback",
] as const satisfies readonly (keyof DailyLog)[];

/**
 * 마감 본체 — AI 총평·한줄 → 저장 → (일요일이면) 주간 로그. 앱과 에이전트 API 공용.
 * existing 은 마감 직전 로그, prevWeight 는 이 날짜 이전 가장 최근 체중.
 * 실패 시 null.
 */
export async function closeDailyLogWith(
  supabase: DbClient,
  userId: string,
  settings: Settings,
  existing: DailyLog,
  prevWeight: number | null,
  usageUserId?: string
): Promise<{ log: DailyLog; row: Record<string, unknown> } | null> {
  const date = existing.date;

  // 1. 총평 + 한줄 요약 생성 (AI 실패 시에도 반드시 upsert 진행)
  let dailySummary: string;
  let oneLiner: string;
  try {
    const results = await Promise.all([
      generateAiDailySummary(existing, settings, prevWeight, usageUserId),
      generateAiOneLiner(existing, settings, usageUserId)
    ]);
    dailySummary = results[0];
    oneLiner = results[1];
  } catch {
    // AI 호출 실패 시에만 Rule-based 생성(Fallback)
    dailySummary = generateDailySummary(existing, settings.waterGoal);
    oneLiner = "";
  }

  const updated: Partial<DailyLog> = { ...existing, dailySummary, oneLiner, closed: true };
  // 마감은 입력값을 바꾸지 않는다 — 비어 있는 입력 칸은 보내지 않는다. 앱이 들고 있던 로그가
  // 오래됐을 때(그사이 다른 기기나 에이전트 API 가 채운 값) 빈 칸으로 덮어쓰지 않도록.
  for (const k of CLOSE_PRESERVED_KEYS) {
    if (updated[k] === null) delete updated[k];
  }
  const row = dailyLogToRow(updated, userId);

  const { data: upserted, error } = await supabase
    .from("daily_logs")
    .upsert(row, { onConflict: "user_id,date" })
    .select()
    .single();

  if (error || !upserted) return null; // throw 대신 null 반환 → 클라이언트가 에러 표시

  const closedLog = rowToDailyLog(upserted as Record<string, unknown>);

  // 2. 일요일(0)이면 WeeklyLog 자동 생성
  // 주간 보기 UI는 삭제됐으나 weekly_logs 데이터 생성 로직은 일단 그대로 남겨둔다.
  const dayOfWeek = new Date(date + "T00:00:00").getDay();
  if (dayOfWeek === 0) {
    const { weekStart, weekEnd } = getWeekRange(date);

    const { data: weekRows } = await supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", userId)
      .gte("date", weekStart)
      .lte("date", weekEnd);

    const weekLogs: DailyLog[] = weekRows
      ? weekRows.map((r) => rowToDailyLog(r as Record<string, unknown>))
      : [];

    const weights = weekLogs
      .map((l) => l.weight)
      .filter((w): w is number => w !== null);
    const avgWeight =
      weights.length > 0
        ? Math.round(
            (weights.reduce((s, w) => s + w, 0) / weights.length) * 10
          ) / 10
        : 0;
    const exerciseDays = weekLogs.filter((l) => l.exercise !== null && l.exercise !== "N" && l.exercise !== "SKIP").length;
    const lateSnackCount = weekLogs.filter((l) => l.lateSnack !== null && l.lateSnack !== "N" && l.lateSnack !== "SKIP").length;

    await upsertWeeklyLogWith(supabase, userId, {
      weekStart,
      weekEnd,
      avgWeight,
      exerciseDays,
      lateSnackCount,
      weeklySummary: generateWeeklySummary(
        weekLogs,
        avgWeight,
        exerciseDays,
        lateSnackCount
      ),
    });
  }

  return { log: closedLog, row: upserted as Record<string, unknown> };
}

export async function regenerateDailySummary(date: string): Promise<DailyLog | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [existing, settings, { data: prevRow }] = await Promise.all([
    getDailyLog(date),
    getSettings(),
    supabase
      .from("daily_logs")
      .select("weight")
      .eq("user_id", user.id)
      .lt("date", date)
      .not("weight", "is", null)
      .order("date", { ascending: false })
      .limit(1)
      .single(),
  ]);
  // 건너뛴 날(closed + 하루평가 없음)은 대상이 아니다 — 재생성하면 마감으로 바뀌어 버린다.
  if (!existing || !existing.closed || existing.dailySummary === null) return null;

  const prevWeight = (prevRow?.weight as number | null) ?? null;

  // AI로 총평과 한줄 요약을 모두 재생성 (코치 스타일 반영)
  let dailySummary: string;
  let oneLiner: string;
  try {
    [dailySummary, oneLiner] = await Promise.all([
      generateAiDailySummary(existing, settings, prevWeight),
      generateAiOneLiner(existing, settings),
    ]);
  } catch {
    dailySummary = generateDailySummary(existing, settings.waterGoal);
    oneLiner = existing.oneLiner ?? "";
  }

  const updated: DailyLog = { ...existing, dailySummary, oneLiner };
  const row = dailyLogToRow(updated, user.id);

  const { data: upserted, error } = await supabase
    .from("daily_logs")
    .upsert(row, { onConflict: "user_id,date" })
    .select()
    .single();

  if (error || !upserted) return null;
  return rowToDailyLog(upserted as Record<string, unknown>);
}

export async function reopenDailyLog(date: string): Promise<DailyLog | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data, error } = await supabase
    .from("daily_logs")
    .update({ closed: false, daily_summary: null, one_liner: null })
    .eq("user_id", user.id)
    .eq("date", date)
    .select()
    .single();

  if (error || !data) return null;
  return rowToDailyLog(data as Record<string, unknown>);
}

export async function resetDailyLogs(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  await supabase.from("daily_logs").delete().eq("user_id", user.id);
}

export async function loadMockDailyLogs(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  const settings = await getSettings();

  const rows = mockDailyLogs.map((log) => ({
    user_id: user.id,
    date: log.date,
    day: log.day,
    weight: log.weight,
    avg_weight_3d: log.avgWeight3d,
    weight_change: log.weightChange,
    water: log.water,
    water_goal: log.water != null ? settings.waterGoal : null,
    exercise: log.exercise,
    breakfast: log.breakfast,
    lunch: log.lunch,
    dinner: log.dinner,
    dinner_alcohol: log.dinnerAlcohol ?? null,
    late_snack: log.lateSnack,
    late_snack_alcohol: log.lateSnackAlcohol ?? null,
    note: log.note,
    closed: log.closed,
    intensive_day: log.intensiveDay,
    feedback: log.feedback,
    daily_summary: log.dailySummary,
    one_liner: log.oneLiner,
  }));

  await supabase
    .from("daily_logs")
    .upsert(rows, { onConflict: "user_id,date" });
}

/** 날짜 범위 (YYYY-MM-DD, 양 끝 포함) */
export interface DateSpan {
  from: string;
  to: string;
  count: number;
}
/**
 * 건너뛸지 물을 밀린 날 범위. earlier: 그 바로 앞에 이어진, 이미 건너뜀으로 정리된 날
 * (30일 지난 미마감 자동 정리 등). "마지막 기록 이후 며칠" 이라는 사용자 기억과 화면 숫자가
 * 어긋나지 않도록 함께 보여 준다.
 */
export interface PendingRange extends DateSpan {
  earlier: DateSpan | null;
}

/** 밀린 날이 이만큼 쌓이면 앱 진입 시 "건너뛸까요?" 를 먼저 묻는다 */
const WELCOME_SKIP_MIN_PENDING = 7;

/**
 * 누락된 날짜 생성 + 오래된 미마감 로그 일괄 마감.
 *
 * 동작:
 * 1. 최근 1년 이내 기존 로그 전체 조회
 * 2. 첫 로그 ~ 어제 사이 빠진 날짜를 closed=false 빈 로그로 채움
 * 3. 30일 넘게 지난 미마감일은 조용히 건너뜀 처리 (closed=true, 하루평가 없음 —
 *    마감 집계에는 들어가지 않는다. lib/utils/log-status.ts 참고)
 * 4. 남은 미마감일이 WELCOME_SKIP_MIN_PENDING 일 이상이면 범위·일수를 반환
 *    (바로 앞에 이어진 이미 건너뛴 날도 earlier 로 함께)
 *    → 클라이언트가 건너뛸지 묻는다 (여기선 건너뛰지 않음)
 *
 * 예전엔 "마지막 로그 행으로부터 7일 경과"로 판단했는데, 첫 접속에서 빈 날을 채우고 나면
 * 그 값이 1이 돼 다시는 묻지 않았다 — 밀린 날이 30일 쌓인 채로 남는 원인이었다.
 */
export async function fillMissingAndAutoClose(): Promise<{
  filledCount: number;
  closedCount: number;
  hadOldUnclosed: boolean;
  oldUnclosedRange: PendingRange | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { filledCount: 0, closedCount: 0, hadOldUnclosed: false, oldUnclosedRange: null };

  const today = formatDate(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = formatDate(yesterdayDate);

  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const oneYearAgoStr = formatDate(oneYearAgo);

  // 최근 1년 이내 로그 날짜 + 마감 여부 조회
  const { data: existingRows } = await supabase
    .from("daily_logs")
    .select("date, closed")
    .eq("user_id", user.id)
    .gte("date", oneYearAgoStr)
    .lte("date", yesterday)
    .order("date", { ascending: true });

  if (!existingRows || existingRows.length === 0) {
    return { filledCount: 0, closedCount: 0, hadOldUnclosed: false, oldUnclosedRange: null };
  }

  // 기존 날짜 맵 (date → closed)
  const existingMap = new Map<string, boolean>();
  for (const row of existingRows) {
    existingMap.set(row.date as string, row.closed as boolean);
  }

  // 첫 로그 날짜 ~ 어제 사이 누락된 날짜 탐색
  const rangeStart = existingRows[0].date as string;
  const missingDates: string[] = [];
  const cur = new Date(rangeStart + "T00:00:00");
  const endDate = new Date(yesterday + "T00:00:00");
  while (cur <= endDate) {
    const d = formatDate(cur);
    if (!existingMap.has(d)) missingDates.push(d);
    cur.setDate(cur.getDate() + 1);
  }

  // 누락 날짜 → closed=true 빈 로그로 일괄 생성
  let filledCount = 0;
  if (missingDates.length > 0) {
    const settings = await getSettings();
    const rows = missingDates.map((date) => ({
      user_id: user.id,
      date,
      day: computeDay(date, settings.dietStartDate),
      closed: false,
    }));
    const { error } = await supabase
      .from("daily_logs")
      .upsert(rows, { onConflict: "user_id,date" });
    if (!error) {
      filledCount = missingDates.length;
      for (const date of missingDates) existingMap.set(date, false);
    }
  }

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const cutoff30d = formatDate(thirtyDaysAgo);

  // 트리거: (30일 정리 후에도) 남은 미마감일이 일주일치 이상
  const unclosedDates = [...existingMap.entries()]
    .filter(([date, closed]) => !closed && date !== today && date >= cutoff30d)
    .map(([date]) => date)
    .sort();

  const hadOldUnclosed = unclosedDates.length >= WELCOME_SKIP_MIN_PENDING;
  const oldUnclosedRange: PendingRange | null = hadOldUnclosed
    ? {
        from: unclosedDates[0],
        to: unclosedDates[unclosedDates.length - 1],
        count: unclosedDates.length,
        earlier: null,
      }
    : null;

  // 30일 초과 미마감은 조용히 건너뜀 처리 — 하루평가를 남기지 않으므로 마감으로 세지 않는다.
  let closedCount = 0;
  const { data: closedData, error: closeErr } = await supabase
    .from("daily_logs")
    .update({ closed: true, daily_summary: null, one_liner: null })
    .eq("user_id", user.id)
    .eq("closed", false)
    .lt("date", cutoff30d)
    .select("date");
  if (!closeErr && closedData) closedCount = closedData.length;

  // 물을 때만: 밀린 범위 바로 앞에 이어진 건너뛴 날 (방금 정리한 날 포함)
  if (oldUnclosedRange) {
    const { data: skippedRows } = await supabase
      .from("daily_logs")
      .select("date")
      .eq("user_id", user.id)
      .eq("closed", true)
      .is("daily_summary", null)
      .gte("date", oneYearAgoStr)
      .lt("date", oldUnclosedRange.from)
      .order("date", { ascending: false })
      .limit(366);
    oldUnclosedRange.earlier = contiguousSpanBefore(
      oldUnclosedRange.from,
      new Set((skippedRows ?? []).map((r) => r.date as string))
    );
  }

  return { filledCount, closedCount, hadOldUnclosed, oldUnclosedRange };
}

/** `before` 전날부터 거꾸로, dates 에 연속으로 있는 날짜 범위. 없으면 null. */
export function contiguousSpanBefore(before: string, dates: Set<string>): DateSpan | null {
  const cur = new Date(before + "T00:00:00");
  cur.setDate(cur.getDate() - 1);
  const to = formatDate(cur);
  let from: string | null = null;
  let count = 0;
  while (dates.has(formatDate(cur))) {
    from = formatDate(cur);
    count++;
    cur.setDate(cur.getDate() - 1);
  }
  return from ? { from, to, count } : null;
}

/** 건너뛰기 = 하루평가 없이 닫기. 마감 집계에서 빠진다 (lib/utils/log-status.ts). */
const SKIP_PATCH = { closed: true, daily_summary: null, one_liner: null } as const;

/**
 * 오늘 이전의 밀린 날(미마감)을 모두 건너뛴다. 입력 값은 그대로 둔다.
 * 반환: 건너뛴 날짜 수. 실패 시 throw.
 */
export async function skipPendingBeforeToday(): Promise<number> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 0;

  const today = formatDate(new Date());
  const { data, error } = await supabase
    .from("daily_logs")
    .update(SKIP_PATCH)
    .eq("user_id", user.id)
    .eq("closed", false)
    .lt("date", today)
    .select("date");

  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

/**
 * 지난 하루를 건너뛴다 (AI 호출 없음). 오늘·마감된 날은 대상이 아니다 → null.
 */
export async function skipDailyLog(date: string): Promise<DailyLog | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const today = formatDate(new Date());
  if (date >= today) return null;

  const { data, error } = await supabase
    .from("daily_logs")
    .update(SKIP_PATCH)
    .eq("user_id", user.id)
    .eq("date", date)
    .eq("closed", false)
    .select()
    .maybeSingle();

  if (error || !data) return null;
  return rowToDailyLog(data as Record<string, unknown>);
}

/**
 * 오늘 이하 날짜 중 마감되지 않은 가장 오래된 로그 1건 반환.
 * 입력탭·홈탭 진입 시 초기 날짜 결정에 사용.
 */
export async function getFirstUnclosedLog(): Promise<DailyLog | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const today = formatDate(new Date());

  const { data, error } = await supabase
    .from("daily_logs")
    .select("*")
    .eq("user_id", user.id)
    .eq("closed", false)
    .lte("date", today)
    .order("date", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  const log = rowToDailyLog(data as Record<string, unknown>);
  // 저장된 intensive_day stale 방지 — 항상 '이 날짜 이전 최저' 기준으로 재계산
  return enrichSingleIntensiveDay(supabase, user.id, log);
}

/**
 * 커서(날짜) 기반 페이지네이션 — cursorDate 보다 이전 날짜를 count개 반환한다.
 *
 * 기존 OFFSET(.range) 방식은 버리는 행까지 스캔해 깊은 페이지일수록 느려졌다.
 * keyset(date < cursor)은 (user_id, date DESC) 인덱스를 그대로 타 페이지 깊이와
 * 무관하게 일정 속도를 유지한다 — 수년치 "더 보기"에도 동일.
 */
export async function getDailyLogsBefore(cursorDate: string, count: number): Promise<DailyLog[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const [{ data, error }, settings] = await Promise.all([
    supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", user.id)
      .lt("date", cursorDate)
      .order("date", { ascending: false })
      .limit(count),
    getSettings(),
  ]);

  if (error || !data) return [];

  const logs = data.map((row) => rowToDailyLog(row as Record<string, unknown>));
  if (!settings.intensiveDayOn) return logs;

  // prefix-min 방식: 페이지 범위 안에서 '그 전까지'의 최저 대비 판정한다.
  // 더 오래된 페이지는 범위 밖 이전 최저를 모르므로 경계 날짜에서 약간 보수적으로
  // 판정될 수 있으나, 미래 체중이 과거를 소급 변경하던 버그는 없다. 전체 정확값은 graph가 보장.
  return enrichIntensiveDay(logs, settings.intensiveDayCriteria);
}

/**
 * 'Hard Reset Mode(intensive)' 날짜 목록을 그래프와 동일한 prefix-min 기준으로
 * 정확히 계산한다 (date DESC). 무거운 컬럼 없이 date+weight 경량 시리즈만 읽어
 * enrichIntensiveDay 로 재계산하므로 빠르다. intensive 끄면 빈 배열.
 */
async function getIntensiveDateList(): Promise<string[]> {
  const settings = await getSettings();
  if (!settings.intensiveDayOn) return [];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("daily_logs")
    .select("date, weight")
    .eq("user_id", user.id)
    .order("date", { ascending: false });

  if (error || !data) return [];

  // enrichIntensiveDay 는 date/weight 만 읽으므로 경량 행을 그대로 넘겨도 정확하다.
  const logs = data.map((r) => ({
    date: r.date as string,
    weight: (r.weight as number | null) ?? null,
  })) as unknown as DailyLog[];

  return enrichIntensiveDay(logs, settings.intensiveDayCriteria)
    .filter((l) => l.intensiveDay)
    .map((l) => l.date);
}

/**
 * 로그 탭 서버 검색/필터 — 전체 기록을 대상으로 조회한다 (커서 페이지네이션).
 *
 * 기존엔 클라이언트가 이미 불러온 페이지(최근 30개씩)만 필터링해, 오래된 기록은
 * "검색 결과 없음"으로 보였다. 여기서는 DB에서 직접 ilike/조건 필터를 걸어
 * 수년 전 기록도 찾는다. cursorDate 로 "더 보기"를 이어간다.
 *
 * intensive 필터는 그래프와 동일한 prefix-min 으로 정확히 판정한다(경량 시리즈 재계산).
 */
export async function getDailyLogsFiltered(opts: {
  query?: string;
  filter?: string | null;
  cursorDate?: string | null;
  rangeStart?: string | null;
  rangeEnd?: string | null;
  limit: number;
}): Promise<DailyLog[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  // 검색어: PostgREST or-필터 구문을 깨뜨리는 문자(`,()*%`)는 제거 후 사용.
  const term = (opts.query ?? "").trim().replace(/[,()*%]/g, " ").trim();
  const like = `%${term}%`;
  const { rangeStart, rangeEnd } = opts;

  // intensive 필터: prefix-min 으로 정확한 날짜 집합을 구해 페이지 단위 .in 으로 조회.
  // 페이지당 날짜 수가 limit 이하라 .in 비용이 작고, 그래프 판정과 정확히 일치한다.
  if (opts.filter === "intensive") {
    let dates = await getIntensiveDateList();
    if (rangeStart) dates = dates.filter((d) => d >= rangeStart);
    if (rangeEnd) dates = dates.filter((d) => d <= rangeEnd);
    if (opts.cursorDate) dates = dates.filter((d) => d < opts.cursorDate!);
    const pageDates = dates.slice(0, opts.limit);
    if (pageDates.length === 0) return [];

    let iq = supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", user.id)
      .in("date", pageDates);
    if (term) {
      iq = iq.or(`breakfast.ilike.${like},lunch.ilike.${like},dinner.ilike.${like}`);
    }
    const { data, error } = await iq.order("date", { ascending: false }).limit(opts.limit);
    if (error || !data) return [];
    return data.map((row) => rowToDailyLog(row as Record<string, unknown>));
  }

  let q = supabase.from("daily_logs").select("*").eq("user_id", user.id);

  if (term) {
    q = q.or(`breakfast.ilike.${like},lunch.ilike.${like},dinner.ilike.${like}`);
  }

  switch (opts.filter) {
    case "unclosed":
      // 마감하지 않은 날 = 아직 열려 있거나(closed=false), 건너뛴 날(closed 이면서 하루평가 없음)
      q = q.or("closed.eq.false,daily_summary.is.null");
      break;
    case "exercise":
      q = q.not("exercise", "is", null).neq("exercise", "N").neq("exercise", "SKIP");
      break;
    case "lateSnack":
      q = q.not("late_snack", "is", null).neq("late_snack", "N").neq("late_snack", "SKIP");
      break;
    case "alcohol":
      q = q.or("dinner_alcohol.eq.true,late_snack_alcohol.eq.true");
      break;
  }

  // 스코프(챕터) 범위 — inclusive. 커서는 그 안에서 더 과거로 이어간다.
  if (rangeStart) q = q.gte("date", rangeStart);
  if (rangeEnd) q = q.lte("date", rangeEnd);
  if (opts.cursorDate) q = q.lt("date", opts.cursorDate);

  const { data, error } = await q
    .order("date", { ascending: false })
    .limit(opts.limit);

  if (error || !data) return [];
  return data.map((row) => rowToDailyLog(row as Record<string, unknown>));
}

/**
 * 누적평균 미니차트(운동/야식/술)용 경량 이벤트 시리즈 — 스코프 범위 내 전체.
 * 발생 판정에 필요한 컬럼만(date/exercise/late_snack/술 플래그) 날짜 오름차순으로.
 * 무거운 텍스트·체중 등은 제외해 페이로드가 작다. 이벤트 필터 활성 시에만 lazy 호출.
 */
export async function getEventSeries(
  rangeStart: string | null,
  rangeEnd: string | null
): Promise<DailyEventPoint[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  let q = supabase
    .from("daily_logs")
    .select("date, exercise, dinner, late_snack, dinner_alcohol, late_snack_alcohol")
    .eq("user_id", user.id);

  if (rangeStart) q = q.gte("date", rangeStart);
  if (rangeEnd) q = q.lte("date", rangeEnd);

  const { data, error } = await q.order("date", { ascending: true });
  if (error || !data) return [];

  return data.map((r) => ({
    date: r.date as string,
    exercise: (r.exercise as string | null) ?? null,
    // 저녁 본문은 싣지 않고 '기록 여부'만 — 술 기록일 판정에 필요한 최소 정보.
    hasDinner: ((r.dinner as string | null) ?? null) != null,
    lateSnack: (r.late_snack as string | null) ?? null,
    dinnerAlcohol: (r.dinner_alcohol as boolean | null) ?? null,
    lateSnackAlcohol: (r.late_snack_alcohol as boolean | null) ?? null,
  }));
}

export async function getDailyLogsTotalCount(): Promise<number> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return 0;

  const { count, error } = await supabase
    .from("daily_logs")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  if (error) return 0;
  return count ?? 0;
}

/**
 * 그래프 전용 경량 시리즈 — date + weight 만 조회한다.
 *
 * 기존 getAllDailyLogs 는 select("*") 로 AI 총평·식단·메모 등 무거운 컬럼까지
 * 전부 내려받아, 수년치가 쌓이면 그래프 진입마다 수 MB 를 전송·파싱했다.
 * 그래프는 실제로 날짜·체중만 쓰므로(별표/급증은 클라이언트 계산, intensiveDay 미사용)
 * 두 컬럼만 가져와 페이로드를 20~50배 줄인다. 정렬은 기존과 동일하게 date DESC.
 */
export async function getWeightSeries(): Promise<WeightPoint[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("daily_logs")
    .select("date, weight")
    .eq("user_id", user.id)
    .order("date", { ascending: false });

  if (error || !data) return [];

  return data.map((r) => ({
    date: r.date as string,
    weight: (r.weight as number | null) ?? null,
  }));
}

/**
 * 전 기간 통틀어 최저 체중 1건을 인덱스 1행 조회로 반환한다.
 *
 * 기존 stats-service.getLowestWeight 는 최근 365일만 훑어, 1년 넘게 쓰면
 * 진짜 역대 최저(365일보다 과거)를 놓치는 정확성 버그가 있었다. 여기서는
 * weight 오름차순 + date 오름차순(동률이면 더 이른 날) 으로 1행만 가져온다.
 */
export async function getLowestWeightEntry(): Promise<{
  weight: number;
  date: string;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { weight: Infinity, date: "" };

  const { data, error } = await supabase
    .from("daily_logs")
    .select("date, weight")
    .eq("user_id", user.id)
    .not("weight", "is", null)
    .order("weight", { ascending: true })
    .order("date", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data || data.weight === null) return { weight: Infinity, date: "" };
  return { weight: data.weight as number, date: data.date as string };
}

/**
 * 여정 회고(getJourneyReport) 전용 경량 조회.
 *
 * 리포트 집계에 필요한 컬럼만 가져온다 — AI 총평/한줄/메모(feedback·daily_summary·
 * one_liner·note) 같은 무거운 텍스트와 intensiveDay 재계산은 제외. 세리머니 진입 시
 * 지연 로드라 탭 속도엔 무관하지만, 페이로드를 줄여 그래프 외 경로도 일관되게 가볍게.
 */
export async function getLogsForJourney(): Promise<DailyLog[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from("daily_logs")
    .select(
      "date, weight, exercise, water, water_goal, late_snack, dinner_alcohol, late_snack_alcohol, breakfast, lunch, dinner"
    )
    .eq("user_id", user.id)
    .order("date", { ascending: false });

  if (error || !data) return [];

  return data.map((r) => rowToDailyLog(r as Record<string, unknown>));
}

/**
 * 모든 daily_logs의 custom_field_value를 null로 초기화.
 * 맞춤 입력 필드 삭제 시 호출.
 */
export async function clearAllCustomFieldValues(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  await supabase
    .from("daily_logs")
    .update({ custom_field_value: null })
    .eq("user_id", user.id);
}
