"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";
import { useSettings } from "@/lib/contexts/settings-context";
import { formatDate, getDayNumber } from "@/lib/utils/date-utils";
import {
  actionUpsertDailyLog,
  actionCloseDailyLog,
  actionReopenDailyLog,
  actionSkipPendingBeforeToday,
  actionSkipDailyLog,
  actionClearDailyLogField,
} from "@/app/actions/log-actions";
import { actionParseFreText } from "@/app/actions/parse-actions";
import { DateHeader, PENDING_BANNER_MIN } from "./date-header";
import { InputChipList } from "./input-chip-list";
import { InputModal, type ItemKey } from "./input-modal";
import { FeedbackArea } from "./feedback-area";
import { FreeTextInput } from "./free-text-input";
import type { SkipPrompt } from "./skip-pending-sheet";
import type { DailyLog, DailyLogUpdate, ClearableField, GoalEvent } from "@/lib/types";
import { milestoneToastMessage } from "@/lib/utils/milestone-toast";
import { asSkipped, isSkippedLog, pendingPastLogs } from "@/lib/utils/log-status";
import { isSkipPromptQuiet, rememberSkipPromptDeclined } from "@/lib/utils/skip-prompt";
import { logStore } from "@/lib/stores/log-store";
import { fetchDailyLog, fetchPreviousWeight, fetchRecentLogs } from "@/lib/api/input-api";
import { fetchAutoCloseOldLogs } from "@/lib/api/boot-api";
import {
  addPreset,
  emptyInputPresets,
  isPresetField,
  removePreset,
} from "@/lib/utils/input-presets";

// 세리머니는 지연 로드 — 입력 탭 초기 진입 번들에 포함되지 않음
const GoalCeremony = dynamic(
  () => import("@/components/celebration/goal-ceremony"),
  { ssr: false }
);

// 밀린 날 건너뛰기 시트도 드물게 쓰여 지연 로드 — 띄울 가능성이 생길 때(배너 노출·제안 도착) 미리 받는다.
const loadSkipSheet = () => import("./skip-pending-sheet");
const SkipPendingSheet = dynamic(() => loadSkipSheet().then((m) => m.SkipPendingSheet), {
  ssr: false,
});

function fmtShort(dateStr: string): string {
  const [, m, d] = dateStr.split("-");
  return `${parseInt(m)}/${parseInt(d)}`;
}

/**
 * 오늘 로그가 아직 캐시에 없을 때 **즉시** 그리는 빈 로그.
 * 오늘 로그가 캐시에 없다는 건 거의 항상 "오늘 아직 아무것도 안 적었다"는 뜻이라
 * 빈 칩이 실제 상태와 같다. 서버 로그가 도착하면 교체한다. logStore 에는 넣지 않는다.
 */
function blankLog(date: string, day: number): DailyLog {
  return {
    date,
    day,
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
  };
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + n);
  return formatDate(d);
}

export function InputContainer() {
  const { settings, userId, updateInputPresets } = useSettings();
  const searchParams = useSearchParams();

  // 진입 탭 라우팅(lib/utils/entry-route.ts) 때문에 입력 탭이 **콜드 문서 진입**의
  // 착지점이 됐다. 그 경로에선 logStore 인메모리가 비어 있어 아래 init 이
  // "No cache yet" 분기로 떨어지고 = 네트워크 왕복 + 스켈레톤. 홈 탭이 쓰는 것과
  // 같은 영속 캐시를 useState 초기화에서 **동기로** 끌어와 첫 페인트를 보장한다.
  // (탭 이동으로 들어온 경우엔 인메모리가 이미 차 있어 no-op)
  useState(() => {
    if (typeof window === "undefined" || !userId) return false;
    try {
      return logStore.hydrateFromHomeCache(userId);
    } catch {
      return false;
    }
  });
  const [currentDate, setCurrentDate] = useState<string>(formatDate(new Date()));
  const [currentLog, setCurrentLog] = useState<DailyLog | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // currentLog 가 blankLog() 자리표시자인 날짜. 서버 로그로 교체되면 null.
  const [placeholderDate, setPlaceholderDate] = useState<string | null>(null);
  const [modalField, setModalField] = useState<ItemKey | null>(null);
  const [allLogs, setAllLogs] = useState<DailyLog[]>([]);
  const [autoCloseToast, setAutoCloseToast] = useState<string | null>(null);
  const [skipPrompt, setSkipPrompt] = useState<SkipPrompt | null>(null);
  const [goalEvent, setGoalEvent] = useState<GoalEvent | null>(null);
  const [goalToast, setGoalToast] = useState<string | null>(null);

  // 직전 기록 체중 — 체중 입력의 기본값·변화량 기준. 가진 최근 30일 안에서 먼저 찾고,
  // 거기 없으면(한 달 넘게 지난 날짜를 열었을 때) 서버에서 받는다. 그냥 두면 설정의 시작 체중으로 떨어진다.
  const localPrevWeight = useMemo(() => {
    const before = allLogs
      .filter((l) => l.weight !== null && l.date < currentDate)
      .sort((a, b) => b.date.localeCompare(a.date));
    return before.length > 0 ? before[0].weight : null;
  }, [allLogs, currentDate]);
  const [remotePrev, setRemotePrev] = useState<{ date: string; weight: number | null } | null>(null);
  useEffect(() => {
    if (localPrevWeight !== null || allLogs.length === 0) return;
    let alive = true;
    fetchPreviousWeight(currentDate)
      .then((weight) => {
        if (alive) setRemotePrev({ date: currentDate, weight });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentDate, localPrevWeight, allLogs.length]);
  const prevWeight =
    localPrevWeight ?? (remotePrev && remotePrev.date === currentDate ? remotePrev.weight : null);

  const [isSaving, setIsSaving] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isFreeTextSaving, setIsFreeTextSaving] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [closeNavMessage, setCloseNavMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // loadLog 는 마운트 시점 클로저로 고정돼 있어 최신 settings 를 ref 로 읽는다.
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const currentDateRef = useRef(currentDate);
  useEffect(() => {
    currentDateRef.current = currentDate;
  }, [currentDate]);

  const hasSavedRef = useRef(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 저장 순번 — 연속으로 입력할 때 먼저 보낸 저장의 응답이 나중에 도착해
  // 그 사이에 반영된 최신 값을 되돌리는 것을 막는다. (뒤늦은 응답은 버린다)
  const saveSeqRef = useRef(0);

  const updateCache = useCallback((log: DailyLog) => {
    logStore.setLog(log);
  }, []);

  // 날짜 로드 순번 — 빠르게 날짜를 넘길 때 앞 날짜 응답이 늦게 와서 화면을 덮지 않게 한다.
  const loadSeqRef = useRef(0);

  const loadLog = useCallback(async (date: string) => {
    const seq = ++loadSeqRef.current;
    const cached = logStore.getLog(date);
    if (cached) {
      setPlaceholderDate(null);
      setCurrentLog(cached);
      setCurrentDate(date);
      setIsLoading(false);
      return;
    }

    const today = formatDate(new Date());

    // 오늘: 빈 로그로 바로 그리고 서버 로그는 뒤에서 받는다 — "로딩 중..." 없음.
    // 칩 저장은 upsert 라 서버에 행이 없어도 그대로 동작한다.
    if (date === today) {
      setPlaceholderDate(date);
      setCurrentLog(blankLog(date, getDayNumber(date, settingsRef.current.dietStartDate)));
      setCurrentDate(date);
      setIsLoading(false);
      const saveSeqAtStart = saveSeqRef.current;
      try {
        const log = await fetchDailyLog(date, true);
        if (log) logStore.setLog(log);
        // 그 사이 다른 날짜로 갔거나, 사용자가 이미 저장했으면(저장 응답이 더 최신) 덮지 않는다.
        if (!log || seq !== loadSeqRef.current || saveSeqAtStart !== saveSeqRef.current) return;
        setCurrentLog(log);
        setPlaceholderDate(null);
      } catch {
        // 자리표시자 유지 — 저장하면 서버가 행을 만든다
      }
      return;
    }

    setIsLoading(true);
    try {
      const log = await fetchDailyLog(date, date <= today);
      if (log) logStore.setLog(log);
      if (seq !== loadSeqRef.current) return;
      setPlaceholderDate(null);
      setCurrentLog(log);
      setCurrentDate(date);
    } catch {
      if (seq !== loadSeqRef.current) return;
      setPlaceholderDate(null);
      setCurrentLog(null);
      setCurrentDate(date);
    } finally {
      if (seq === loadSeqRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // user transition은 SettingsProvider의 useUserCacheLifecycle에서 중앙 처리

    const applyLogs = (logs: DailyLog[]) => {
      setAllLogs(logs);
    };

    const init = async () => {
      // Auto-close: deduplicated via logStore so only one container fires per session
      logStore.runAutoCloseOnce(() => fetchAutoCloseOldLogs())
        ?.then(async (result) => {
          const total = result.filledCount + result.closedCount;
          const skipVersion = logStore.getSkipVersion();
          if (total > 0) {
            if (result.closedCount > 0 && !result.hadOldUnclosed) {
              setAutoCloseToast(`한 달 넘게 지난 밀린 날 ${result.closedCount}일은 건너뛰었어요`);
              setTimeout(() => setAutoCloseToast(null), 5000);
            }
            const { logs: updatedLogs } = await fetchRecentLogs(30);
            // 그 사이 "모두 건너뛰기"를 했다면 이 조회는 건너뛰기 전 상태일 수 있다 → 버린다.
            if (skipVersion !== logStore.getSkipVersion()) return;
            logStore.setRecentLogs(updatedLogs);
            applyLogs(updatedLogs);
            const newFirstUnclosed = logStore.getFirstUnclosedLog();
            const newTargetDate = newFirstUnclosed?.date ?? formatDate(new Date());
            await loadLog(newTargetDate);
          }
        })
        .catch(() => {});

      // 오랜만에 들어왔으면 밀린 날을 건너뛸지 묻는다 — 정리를 어느 탭이 돌렸든 결과를 받아 본다.
      logStore
        .getAutoClosePromise<Awaited<ReturnType<typeof fetchAutoCloseOldLogs>>>()
        ?.then((result) => {
          if (!mountedRef.current || !result.hadOldUnclosed || !result.oldUnclosedRange) return;
          if (isSkipPromptQuiet(userId, formatDate(new Date()))) return;
          if (!logStore.claimWelcomePrompt()) return;
          const range = result.oldUnclosedRange;
          loadSkipSheet()
            .then(() => {
              if (mountedRef.current) setSkipPrompt({ ...range, reason: "welcome" });
            })
            .catch(() => {});
        })
        .catch(() => {});

      const cachedLogs = logStore.getRecentLogs();

      if (cachedLogs) {
        // Instant display from cache — no skeleton shown
        applyLogs(cachedLogs);
        const firstUnclosed = logStore.getFirstUnclosedLog();
        const targetDate = firstUnclosed?.date ?? today;
        await loadLog(targetDate); // per-date cache hit → instant; else single fetch

        // Stale: background refresh without blocking UI
        if (logStore.isStale()) {
          fetchRecentLogs(30)
            .then(({ logs: freshLogs }) => {
              logStore.setRecentLogs(freshLogs);
              applyLogs(freshLogs);
              // Update currentLog with fresh server data — but only if the user
              // hasn't saved anything yet in this session. If hasSavedRef is true,
              // handleModalSave already called setCurrentLog(updated) with the
              // server response (which is newer than what the background fetch returned),
              // so overwriting would revert the feedback to a stale value.
              if (!hasSavedRef.current) {
                const freshCurrentLog = freshLogs.find(
                  (l) => l.date === currentDateRef.current
                );
                if (freshCurrentLog) {
                  setCurrentLog(freshCurrentLog);
                  if (freshCurrentLog.date === currentDateRef.current) setPlaceholderDate(null);
                }
              }
            })
            .catch(() => {});
        }
      } else {
        // No cache yet: fetch (skeleton shows until complete)
        const { logs: fetchedLogs, firstUnclosed: fetchedFirstUnclosed } =
          await fetchRecentLogs(30, true);
        logStore.setRecentLogs(fetchedLogs);
        applyLogs(fetchedLogs);
        const targetDate = fetchedFirstUnclosed?.date ?? today;
        await loadLog(targetDate);
      }
    };

    init();
  }, [loadLog]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = formatDate(new Date());
  // 이동·달력의 가장 이른 날짜 = 다이어트 시작일. 설정이 아직 로드 전(빈 값)이면 가진 로그 중 가장 오래된 날.
  // 상태로 저장하지 않고 매번 계산한다 — 로그가 설정보다 먼저 도착해도(콜드 스타트) 최근 30일로
  // 굳어 버리지 않는다. (예전엔 이 때문에 한 달 이전 날짜로 못 갔다)
  const minDate = useMemo(() => {
    if (settings.dietStartDate) return settings.dietStartDate;
    if (allLogs.length === 0) return null;
    return allLogs.reduce((min, l) => (l.date < min ? l.date : min), allLogs[0].date);
  }, [settings.dietStartDate, allLogs]);
  const canGoPrev = !!minDate && currentDate > minDate;
  const canGoNext = currentDate < today;

  // 오늘 이전의 밀린(미마감) 날 — 배너 일수·"모두 건너뛰기" 범위
  const pendingPast = useMemo(() => pendingPastLogs(allLogs, today), [allLogs, today]);
  // 배너("모두 건너뛰기")가 보이면 시트 코드를 미리 받아 둔다 — 눌렀을 때 바로 뜨도록.
  const hasPendingBanner = pendingPast.length >= PENDING_BANNER_MIN;
  useEffect(() => {
    if (hasPendingBanner) void loadSkipSheet().catch(() => {});
  }, [hasPendingBanner]);

  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNavMessage = (text: string, ms = 3000) => {
    if (navTimerRef.current) clearTimeout(navTimerRef.current);
    setCloseNavMessage(text);
    navTimerRef.current = setTimeout(() => setCloseNavMessage(null), ms);
  };

  const flashSaveError = (text: string) => {
    setSaveError(text);
    setTimeout(() => setSaveError(null), 4000);
  };

  /** 다음에 채울 날 — 가장 오래된 밀린 날, 없으면 오늘 */
  const nextTargetDate = (logs: DailyLog[]) => pendingPastLogs(logs, today)[0]?.date ?? today;

  const openSkipPrompt = () => {
    if (pendingPast.length === 0) return;
    setSkipPrompt({
      from: pendingPast[0].date,
      to: pendingPast[pendingPast.length - 1].date,
      count: pendingPast.length,
      reason: "manual",
    });
  };

  /**
   * 밀린 날 모두 건너뛰기 — 화면·캐시를 먼저 바꾸고 오늘로 바로 이동한 뒤 서버에 반영한다.
   * (AI 호출 없는 단일 UPDATE 라 실패는 드물다. 실패하면 되돌리고 알린다)
   */
  const handleSkipPending = async () => {
    const agreed = skipPrompt?.count ?? 0;
    setSkipPrompt(null);
    saveSeqRef.current += 1; // 진행 중인 저장 응답이 건너뜀 상태를 덮지 않도록
    const originals = logStore.skipPendingBefore(today);
    // 시트에서 보여 준 일수가 기준 (환영 제안은 서버가 센 값이라 메모리 30일 창보다 정확)
    const skippedCount = Math.max(
      agreed,
      new Set([...originals.map((l) => l.date), ...pendingPast.map((l) => l.date)]).size
    );
    setAllLogs((prev) => prev.map((l) => (!l.closed && l.date < today ? asSkipped(l) : l)));
    if (currentLog && !currentLog.closed && currentLog.date < today) setCurrentLog(asSkipped(currentLog));
    showNavMessage(`밀린 ${skippedCount}일을 건너뛰었어요 · 오늘부터 기록해요`, 3500);
    void loadLog(today);

    const count = await actionSkipPendingBeforeToday().catch(() => null);
    if (count === null) {
      logStore.putLogs(originals);
      const restored = new Map(originals.map((l) => [l.date, l]));
      setAllLogs((prev) => prev.map((l) => restored.get(l.date) ?? l));
      flashSaveError("건너뛰지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    fetchRecentLogs(30)
      .then(({ logs }) => {
        logStore.setRecentLogs(logs);
        setAllLogs([...logs]);
      })
      .catch(() => {});
  };

  /** 지금 보는 지난 하루만 건너뛰고 다음 밀린 날(없으면 오늘)로 이동. AI 호출 없음. */
  const handleSkipDay = async () => {
    if (!currentLog || currentLog.closed || currentDate >= today || isClosing) return;
    const original = currentLog;
    const skipped = asSkipped(original);
    saveSeqRef.current += 1;
    setCurrentLog(skipped);
    updateCache(skipped);
    const nextLogs = allLogs.map((l) => (l.date === original.date ? skipped : l));
    setAllLogs(nextLogs);
    const target = nextTargetDate(nextLogs);
    showNavMessage(
      `${fmtShort(original.date)} 건너뜀 · ${target === today ? "오늘로 이동합니다" : `${fmtShort(target)} 로 이동합니다`}`
    );
    void loadLog(target);

    const saved = await actionSkipDailyLog(original.date).catch(() => null);
    if (!saved) {
      updateCache(original);
      setAllLogs((prev) => prev.map((l) => (l.date === original.date ? original : l)));
      if (currentDateRef.current === original.date) setCurrentLog(original);
      flashSaveError("건너뛰지 못했어요. 잠시 후 다시 시도해주세요.");
      return;
    }
    updateCache(saved);
  };

  const handlePrev = async () => {
    if (!canGoPrev) return;
    await loadLog(addDays(currentDate, -1));
  };

  const handleNext = async () => {
    if (!canGoNext) return;
    await loadLog(addDays(currentDate, 1));
  };

  const handleChipClick = (field: ItemKey) => {
    if (currentLog?.closed) return;
    setModalField(field);
  };

  // ── 자주 쓰는 메뉴(프리셋) — 항목별로 따로 관리 ──
  const allPresets = settings.inputPresets ?? emptyInputPresets();
  const modalPresets =
    modalField && isPresetField(modalField) ? allPresets[modalField] : [];

  const writePresets = (next: string[]) => {
    if (!modalField || !isPresetField(modalField)) return;
    updateInputPresets({ ...allPresets, [modalField]: next });
  };

  const handleRegisterPreset = (value: string) => {
    const next = addPreset(modalPresets, value);
    if (next === modalPresets) return; // 공백·중복·개수초과
    writePresets(next);
  };

  const handleDeletePreset = (value: string) => {
    writePresets(removePreset(modalPresets, value));
  };

  const handleModalSave = async (update: DailyLogUpdate) => {
    const previousLog = currentLog;

    setCurrentLog(currentLog ? { ...currentLog, ...update } as DailyLog : null);
    setModalField(null);

    hasSavedRef.current = true;
    const seq = ++saveSeqRef.current;
    try {
      const updated = await actionUpsertDailyLog(currentDate, update);
      // 이미 다음 저장이 진행 중이면 이 응답은 낡은 스냅샷 — 화면·캐시를 되돌리지 않는다.
      if (seq !== saveSeqRef.current) return;
      setCurrentLog(updated);
      updateCache(updated);
      setAllLogs((prev) => {
        const exists = prev.some((l) => l.date === currentDate);
        if (exists) return prev.map((l) => (l.date === currentDate ? updated : l));
        return [...prev, updated].sort((a, b) => b.date.localeCompare(a.date));
      });
    } catch {
      if (seq !== saveSeqRef.current) return;
      setCurrentLog(previousLog);
      autoCloseFiredRef.current = false;
      setSaveError("저장에 실패했습니다. 다시 시도해주세요.");
      setTimeout(() => setSaveError(null), 4000);
    }
  };

  const handleReopen = async () => {
    const updated = await actionReopenDailyLog(currentDate);
    if (updated) {
      setCurrentLog(updated);
      updateCache(updated);
      // 건너뛴 날을 다시 열면 밀린 날로 돌아간다 — 배너 일수도 맞춘다.
      setAllLogs((prev) => prev.map((l) => (l.date === updated.date ? updated : l)));
    }
  };

  const handleDelete = async (field: ClearableField) => {
    const previousLog = currentLog;
    setCurrentLog(currentLog ? { ...currentLog, [field]: null } as DailyLog : null);
    setModalField(null);
    hasSavedRef.current = true;
    const seq = ++saveSeqRef.current;
    try {
      const updated = await actionClearDailyLogField(currentDate, field);
      if (updated && seq === saveSeqRef.current) {
        setCurrentLog(updated);
        updateCache(updated);
      }
    } catch {
      if (seq !== saveSeqRef.current) return;
      setCurrentLog(previousLog);
      setSaveError("삭제에 실패했습니다. 다시 시도해주세요.");
      setTimeout(() => setSaveError(null), 4000);
    }
  };

  const handleClose = async () => {
    if (!currentLog || isClosing) return;
    setIsClosing(true);
    setCloseError(null);
    // 아직 도착하지 않은 저장 응답이 마감 결과를 덮어쓰지 않도록 순번을 올린다.
    saveSeqRef.current += 1;
    try {
      // 자리표시자는 서버 값이 아니므로 넘기지 않는다 — 서버가 직접 읽게 한다.
      const isPlaceholder = placeholderDate === currentLog.date;
      const result = await actionCloseDailyLog(currentDate, isPlaceholder ? undefined : currentLog);
      const updated = result.log;
      if (!updated) {
        setCloseError("마감에 실패했습니다. 잠시 후 다시 시도해주세요.");
        return;
      }
      setCurrentLog(updated);
      updateCache(updated);

      // 목표 달성 이벤트 처리 — 최초: 풀 세리머니 / 재달성: 미니 토스트 / 마일스톤: 작은 토스트
      if (result.goalEvent?.kind === "first") {
        setGoalEvent(result.goalEvent);
      } else if (result.goalEvent?.kind === "repeat") {
        setGoalToast("🎉 목표 체중 복귀! 다시 잘 버텼어요");
        setTimeout(() => setGoalToast(null), 4000);
      } else if (result.milestoneEvent) {
        setGoalToast(milestoneToastMessage(result.milestoneEvent));
        setTimeout(() => setGoalToast(null), 4000);
      }

      // 마감으로 바뀐 건 방금 받은 이 로그 하나뿐이고 updateCache 로 이미 반영됐다 →
      // 다음 날짜는 가진 목록으로 바로 정한다. 예전엔 여기서 최근 30일을 다시 받아올 때까지
      // (Server Action 큐 + 인증·조회 순차 3단계) 다음 날로 넘어가지 않았다.
      // 서버와의 정합은 뒤에서 조용히 맞춘다 (화면의 날짜는 건드리지 않음).
      const applyRecent = (logs: DailyLog[]) => {
        setAllLogs([...logs]); // logStore 내부 배열은 제자리 갱신되므로 복사해 넘긴다
      };
      let logs = logStore.getRecentLogs();
      if (!logs) {
        logs = (await fetchRecentLogs(30)).logs;
        logStore.setRecentLogs(logs);
      } else {
        fetchRecentLogs(30)
          .then(({ logs: fresh }) => {
            logStore.setRecentLogs(fresh);
            applyRecent(fresh);
          })
          .catch(() => {});
      }
      applyRecent(logs);
      const unclosed = logs.filter((l) => !l.closed);

      const sortedUnclosed = [...unclosed]
        .filter((l) => l.date <= today)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (sortedUnclosed.length > 0) {
        const nextTarget = sortedUnclosed[0].date;
        showNavMessage(`마감 완료 · ${fmtShort(nextTarget)} 로 이동합니다`);
        await loadLog(nextTarget);
      } else {
        showNavMessage("마감 완료 · 모든 날을 마감했습니다! 오늘 하루도 수고 많으셨어요 🎉", 4000);
        await loadLog(today);
      }
    } catch {
      setCloseError("마감에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setIsClosing(false);
    }
  };

  const handleFreeText = async (text: string) => {
    setIsFreeTextSaving(true);
    hasSavedRef.current = true;
    try {
      const update = await actionParseFreText(
        text,
        currentLog?.weight ?? null,
        prevWeight,
        {
          todayBreakfast: currentLog?.breakfast ?? null,
          todayLunch: currentLog?.lunch ?? null,
          todayDinner: currentLog?.dinner ?? null,
        }
      );
      if (Object.keys(update).length > 0) {
        const seq = ++saveSeqRef.current;
        const updated = await actionUpsertDailyLog(currentDate, update);
        if (seq !== saveSeqRef.current) return;
        setCurrentLog(updated);
        updateCache(updated);
      }
    } finally {
      setIsFreeTextSaving(false);
    }
  };

  const hasAutoOpened = useRef(false);
  useEffect(() => {
    const open = searchParams.get("open") as ItemKey | null;
    if (open && !isLoading && currentLog && !currentLog.closed && !hasAutoOpened.current) {
      setModalField(open);
      hasAutoOpened.current = true;
      window.history.replaceState(null, '', '/input');
    }
  }, [searchParams, isLoading, currentLog]);

  const BASE_FIELDS: ItemKey[] = ["weight", "water", "exercise", "breakfast", "lunch", "dinner", "lateSnack"];
  const allFields: ItemKey[] = settings.customField
    ? [...BASE_FIELDS, "customFieldValue"]
    : BASE_FIELDS;
  const totalCount = allFields.length;

  const completedCount = currentLog
    ? allFields.filter((k) => currentLog[k] != null).length
    : 0;

  const loadTimeCountRef = useRef<number>(0);
  const autoCloseFiredRef = useRef(false);
  useEffect(() => {
    if (isLoading || !currentLog) return;
    loadTimeCountRef.current = completedCount;
    autoCloseFiredRef.current = false;
    // placeholderDate: 빈 자리표시자 → 서버 로그 교체 시점도 "로드 시점"으로 본다.
    // (이미 다 채워진 날을 불러온 걸 "방금 다 채웠다"로 오인해 자동 마감하지 않도록)
  }, [currentLog?.date, currentLog?.closed, isLoading, placeholderDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCloseRef = useRef(handleClose);
  useEffect(() => {
    handleCloseRef.current = handleClose;
  }, [handleClose]);

  useEffect(() => {
    if (isLoading || completedCount < totalCount) return;
    if (completedCount === totalCount && !autoCloseFiredRef.current && loadTimeCountRef.current < totalCount) {
      autoCloseFiredRef.current = true;
      const timer = setTimeout(() => {
        handleCloseRef.current();
      }, 2000);
      return () => {
        clearTimeout(timer);
        autoCloseFiredRef.current = false;
      };
    }
  }, [completedCount, totalCount, isLoading]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
        로딩 중...
      </div>
    );
  }

  if (!currentLog) {
    return (
      <div className="pb-20">
        <DateHeader
          date={currentDate}
          day={getDayNumber(currentDate, settings.dietStartDate)}
          isClosed={false}
          pendingDays={pendingPast.length}
          onSkipPending={openSkipPrompt}
          onToday={() => loadLog(today)}
          canGoPrev={canGoPrev}
          canGoNext={canGoNext}
          onPrev={handlePrev}
          onNext={handleNext}
          minDate={minDate ?? undefined}
          onDateSelect={loadLog}
        />
        <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
          이 날짜의 기록이 없습니다
        </div>
      </div>
    );
  }

  const allCompleted = completedCount === totalCount;
  const day = getDayNumber(currentDate, settings.dietStartDate);

  return (
    <div className="pb-20">
      {goalEvent && (
        <GoalCeremony snapshot={goalEvent.snapshot} onClose={() => setGoalEvent(null)} />
      )}

      {goalToast && (
        <div className="fixed top-16 inset-x-0 flex justify-center z-[55] pointer-events-none px-4">
          <div className="bg-navy text-white text-sm font-semibold px-5 py-2.5 rounded-full shadow-xl text-center">
            {goalToast}
          </div>
        </div>
      )}

      {autoCloseToast && (
        <div className="fixed top-16 inset-x-0 flex justify-center z-50 pointer-events-none px-4">
          <div className="bg-foreground text-background text-sm font-medium px-4 py-2.5 rounded-full shadow-xl flex items-center gap-2 max-w-xs text-center">
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 5v3.5M8 11v.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span>{autoCloseToast}</span>
          </div>
        </div>
      )}

      {skipPrompt && (
        <SkipPendingSheet
          prompt={skipPrompt}
          onConfirm={handleSkipPending}
          onCancel={() => {
            if (skipPrompt.reason === "welcome") rememberSkipPromptDeclined(userId, formatDate(new Date()));
            setSkipPrompt(null);
          }}
        />
      )}

      <DateHeader
        date={currentDate}
        day={day}
        isClosed={currentLog.closed}
        isSkipped={isSkippedLog(currentLog)}
        pendingDays={pendingPast.length}
        onSkipPending={openSkipPrompt}
        onToday={() => loadLog(today)}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
        onPrev={handlePrev}
        onNext={handleNext}
        minDate={minDate ?? undefined}
        onDateSelect={loadLog}
      />

      {settings.intensiveDayOn && currentLog.intensiveDay && (
        <div className="mx-4 mt-2 px-3 py-2 bg-coral-light border border-coral/30 rounded-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-coral inline-block" />
          <span className="text-xs font-semibold text-coral">Hard Reset Mode</span>
        </div>
      )}

      <InputChipList
        log={currentLog}
        waterGoal={settings.waterGoal}
        customFieldDef={settings.customField}
        onChipClick={handleChipClick}
        isClosed={currentLog.closed}
      />

      <FeedbackArea
        feedback={currentLog.feedback}
      />

      {closeNavMessage && (
        <div className="fixed bottom-20 inset-x-0 flex justify-center z-50 pointer-events-none px-4">
          <div className="bg-navy text-white text-sm font-semibold px-5 py-2.5 rounded-full shadow-xl flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 16 16" fill="none">
              <path d="M3 8l3.5 3.5L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{closeNavMessage}</span>
          </div>
        </div>
      )}
      {closeError && (
        <div className="mx-4 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600 text-center">
          {closeError}
        </div>
      )}
      {saveError && (
        <div className="mx-4 mt-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-600 text-center">
          {saveError}
        </div>
      )}
      <div className="px-4 mt-4 flex gap-2">
        {currentLog.closed ? (
          <button
            onClick={handleReopen}
            data-testid="reopen-button"
            className="flex-1 py-3 rounded-xl font-semibold text-sm min-h-[48px] border border-border text-muted-foreground hover:bg-secondary transition-colors"
          >
            {isSkippedLog(currentLog) ? "이날 기록하기" : "수정하기"}
          </button>
        ) : (
          <>
            {currentDate < today && (
              <button
                onClick={handleSkipDay}
                disabled={isClosing}
                data-testid="skip-day-button"
                className="shrink-0 px-5 py-3 rounded-xl font-semibold text-sm min-h-[48px] border border-border text-muted-foreground hover:bg-secondary active:bg-secondary transition-colors disabled:opacity-50"
              >
                건너뛰기
              </button>
            )}
            <button
              onClick={handleClose}
              disabled={isClosing}
              data-testid="close-button"
              className={cn(
                "flex-1 py-3 rounded-xl font-semibold text-sm min-h-[48px] transition-colors flex items-center justify-center gap-2",
                allCompleted
                  ? "bg-navy text-white hover:bg-navy/90 ring-2 ring-navy/30"
                  : "bg-navy text-white hover:bg-navy/90",
                isClosing && "opacity-60"
              )}
            >
              {isClosing ? (
                <>
                  <span className="inline-block w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  마감 중...
                </>
              ) : "마감하기"}
            </button>
          </>
        )}
      </div>

      <FreeTextInput onSubmit={handleFreeText} isSaving={isFreeTextSaving} isClosed={currentLog.closed} />

      <InputModal
        field={modalField}
        log={currentLog}
        waterGoal={settings.waterGoal}
        prevWeight={prevWeight ?? (settings.currentWeight > 0 ? settings.currentWeight : null)}
        customFieldDef={settings.customField}
        presets={modalPresets}
        onRegisterPreset={handleRegisterPreset}
        onDeletePreset={handleDeletePreset}
        isSaving={isSaving}
        onSave={handleModalSave}
        onDelete={handleDelete}
        onClose={() => setModalField(null)}
      />
    </div>
  );
}
