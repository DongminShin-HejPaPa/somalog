"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  actionGetDailyLog,
  actionGetRecentDailyLogs,
  actionCloseDailyLog,
  actionSkipPendingBeforeToday,
} from "@/app/actions/log-actions";
import { fetchHomeInitialData, fetchPrefetchData, fetchAutoCloseOldLogs } from "@/lib/api/boot-api";
import { fetchRecentLogs } from "@/lib/api/input-api";
import { HomeContent } from "./home-content";
import { formatDate, getDayNumber } from "@/lib/utils/date-utils";
import { getGreetingMessage } from "@/lib/utils/greeting-messages";
import { milestoneToastMessage } from "@/lib/utils/milestone-toast";
import { useSettings } from "@/lib/contexts/settings-context";
import type { DailyLog, GoalEvent, WeightPoint } from "@/lib/types";
import { logStore } from "@/lib/stores/log-store";
import { markHomeEntry } from "@/lib/utils/entry-route";
import type { SkipPrompt } from "@/components/input/skip-pending-sheet";
import { isSkipPromptQuiet, rememberSkipPromptDeclined } from "@/lib/utils/skip-prompt";

const GoalCeremony = dynamic(
  () => import("@/components/celebration/goal-ceremony"),
  { ssr: false }
);

// 밀린 날 건너뛰기 시트 — 드물게 쓰여 지연 로드 (제안이 도착하면 받아서 띄운다)
const loadSkipSheet = () => import("@/components/input/skip-pending-sheet");
const SkipPendingSheet = dynamic(() => loadSkipSheet().then((m) => m.SkipPendingSheet), {
  ssr: false,
});

/** 첫 기록일부터의 누적 일수 — 이전 챕터 존재 시 보조 표시용 (추가 쿼리 없이 캐시된 전체 로그 사용) */
function computeCumulativeDay(logs: WeightPoint[] | null, today: string): number | null {
  if (!logs || logs.length === 0) return null;
  let earliest = logs[0].date;
  for (const l of logs) if (l.date < earliest) earliest = l.date;
  return Math.max(getDayNumber(today, earliest), 1);
}

interface HomeContainerProps {
  userId: string | null;
  /** 서버에서 계산된 표시 이름 — getSession() 브라우저 호출 없이 즉시 사용 */
  initialDisplayName: string | null;
}

export function HomeContainer({ userId, initialDisplayName }: HomeContainerProps) {
  // familyTime ChatRoom 패턴: useState 초기화에서 localStorage 동기 읽기.
  // SSR/캐시 미스/비로그인 시 빈 상태(null / [])로 시작 — 스켈레톤 없음.
  // HomeContent 는 빈 상태를 "오늘의 기록을 시작하세요" 안내로 처리.
  const [bootCache] = useState<{ recentLogs: DailyLog[]; activeLog: DailyLog | null } | null>(() => {
    if (typeof window === "undefined" || !userId) return null;
    try {
      return logStore.loadHomeCache(userId);
    } catch {
      return null;
    }
  });
  const [activeLog, setActiveLog] = useState<DailyLog | null>(bootCache?.activeLog ?? null);
  const [recentLogs, setRecentLogs] = useState<DailyLog[]>(bootCache?.recentLogs ?? []);
  const [greeting, setGreeting] = useState<string | null>(null);
  // 그리팅 선택 시드: 마운트당 1회 고정. 캐시→fresh 데이터 갱신으로 effect 가
  // 재실행돼도 같은 시드로 같은 메시지를 뽑아, 1초 뒤 메시지가 바뀌는 깜빡임을 막는다.
  // (탭을 다시 방문하면 새 마운트 → 새 시드 → 메시지 다양성은 유지)
  const [greetingSeed] = useState(() => Math.random());
  const [isClosingDay, setIsClosingDay] = useState(false);
  const [goalEvent, setGoalEvent] = useState<GoalEvent | null>(null);
  const [goalToast, setGoalToast] = useState<string | null>(null);
  const [cumulativeDay, setCumulativeDay] = useState<number | null>(null);
  // 전체 체중 시리즈(그래프용 경량 캐시) — 최근 2주에 체중이 없을 때(오랜만의 복귀) 진행률 폴백
  const [weightSeries, setWeightSeries] = useState<WeightPoint[] | null>(null);
  const [skipPrompt, setSkipPrompt] = useState<SkipPrompt | null>(null);
  const [skipToast, setSkipToast] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const { settings } = useSettings();

  useEffect(() => {
    const today = formatDate(new Date());

    // 진입 탭 라우팅용 "오늘 홈에 접속함" 마킹 (lib/utils/entry-route.ts).
    // 로그인 상태에서만 기록해, 비로그인 사용자가 다음 진입에 입력 탭으로
    // 튕기는 일이 없게 한다. 다음 콜드 진입부터 "당일 첫 접속"이 아니게 된다.
    if (userId) markHomeEntry();

    // 회귀 수정: bootCache 적중 시 logStore (메모리 싱글톤) 도 즉시 채운다.
    // 이게 없으면 사용자가 홈 마운트 직후 다른 탭으로 가면 logStore 캐시 미스 →
    // 각 탭이 자체 fetch → 2초 스켈레톤. 5741de9 에서 3-tier init 제거 시
    // 빠뜨린 행동을 복구.
    if (bootCache) {
      logStore.setRecentLogs(bootCache.recentLogs);
      if (bootCache.activeLog) logStore.setLog(bootCache.activeLog);
    }

    // 누적 일수: 이미 캐시된 전체 로그가 있으면 즉시 계산 (신규 쿼리 없음)
    setCumulativeDay(computeCumulativeDay(logStore.getAllLogs(), today));
    setWeightSeries(logStore.getAllLogs());

    // 마운트 시 무조건 최신 데이터 1회 fetch.
    // familyTime ChatRoom 과 동일: 캐시는 "즉시 표시", 네트워크는 "백그라운드 동기화".
    // 메모리/로컬/네트워크 3-tier 분기 없음 — 분기는 첫 페인트를 안 늦추기 위한 것이었지만
    // useState 초기화에서 동기로 캐시를 읽으면 이미 첫 페인트는 보장된다.
    const fetchFresh = async () => {
      try {
        const data = await fetchHomeInitialData();
        const newActive = data.firstUnclosed ?? data.todayLog ?? null;
        setRecentLogs(data.recentLogs);
        setActiveLog(newActive);
        logStore.setRecentLogs(data.recentLogs);
        if (data.todayLog) logStore.setLog(data.todayLog);
        if (userId) {
          logStore.saveHomeCache(userId, data.recentLogs, newActive);
        }
      } catch {
        // 네트워크 실패 — 캐시 데이터 유지
      }
    };
    fetchFresh();

    // 프리페치: 이전엔 2초 지연이 있었으나 — 사용자가 홈 진입 직후 바로 다른 탭으로
    // 이동하면 (그 2초 안에) 캐시 미스로 떨어져서 결과적으로 탭 이동 시 스켈레톤이
    // 보였다. fetchFresh 와 별도 엔드포인트이므로 즉시 병렬 발사해도 무방.
    const fetchRecords = !logStore.getWeeklyLogs() || logStore.getTotalCount() === null;
    const fetchGraph = !logStore.getAllLogs() || !logStore.hasLowestWeight();
    if (fetchRecords || fetchGraph) {
      fetchPrefetchData(fetchRecords, fetchGraph)
        .then((res) => {
          if (res.w) logStore.setWeeklyLogs(res.w);
          if (res.c !== undefined) logStore.setTotalCount(res.c);
          if (res.all) {
            logStore.setAllLogs(res.all);
            setCumulativeDay(computeCumulativeDay(res.all, today));
            setWeightSeries(res.all);
          }
          if (res.low) logStore.setLowestWeight(res.low);
        })
        .catch(() => {});
    }

    // 백그라운드 밀린 로그 일괄 마감
    // 마운트 시점 요청은 전부 Route Handler 로 — Server Action 큐를 비워 둬야
    // 곧바로 탭을 옮겨도 이동 후 전체 새로고침(needsRefresh)이 붙지 않는다 (lib/api/fetch-json.ts).
    logStore.runAutoCloseOnce(() => fetchAutoCloseOldLogs())
      ?.then(async (result) => {
        if (result.filledCount + result.closedCount > 0) {
          const skipVersion = logStore.getSkipVersion();
          const { logs: updatedLogs } = await fetchRecentLogs(30);
          // 그 사이 "모두 건너뛰기"를 했다면 건너뛰기 전 상태일 수 있다 → 버린다.
          if (skipVersion !== logStore.getSkipVersion()) return;
          logStore.setRecentLogs(updatedLogs);
          setRecentLogs(updatedLogs);
          const newFirstUnclosed = logStore.getFirstUnclosedLog();
          const newActiveLog = newFirstUnclosed ?? logStore.getLog(today) ?? null;
          setActiveLog(newActiveLog);
          if (userId) logStore.saveHomeCache(userId, updatedLogs, newActiveLog);
        }
      })
      .catch(() => {});

    // 오랜만에 들어왔으면 "밀린 기록부터 마감하세요" 대신 건너뛸지 먼저 묻는다.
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

    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 인사말: 필요한 데이터가 준비될 때마다 갱신
  useEffect(() => {
    if (initialDisplayName && settings.onboardingComplete) {
      setGreeting(getGreetingMessage(initialDisplayName, activeLog, recentLogs, settings, greetingSeed));
    }
  }, [initialDisplayName, activeLog, recentLogs, settings, greetingSeed]);

  /** 밀린 날 모두 건너뛰기 — 캐시·화면을 먼저 오늘 기준으로 바꾸고 서버에 반영 (입력 탭과 같은 규칙). */
  const handleSkipPending = async () => {
    setSkipPrompt(null);
    const today = formatDate(new Date());
    const before = activeLog;
    const originals = logStore.skipPendingBefore(today);
    const recent = logStore.getRecentLogs();
    if (recent) setRecentLogs([...recent]);
    const todayLog = logStore.getLog(today) ?? null;
    if (todayLog) setActiveLog(todayLog);
    // 일수는 시트에서 보여 준(서버가 센) 값 — 메모리엔 최근 30일만 있어 하루 모자랄 수 있다.
    const agreed = skipPrompt?.count ?? originals.length;
    if (agreed > 0) {
      setSkipToast(`밀린 ${agreed}일을 건너뛰었어요 · 오늘부터 기록해요`);
      setTimeout(() => setSkipToast(null), 3500);
    }

    const count = await actionSkipPendingBeforeToday().catch(() => null);
    if (count === null) {
      logStore.putLogs(originals);
      const restored = logStore.getRecentLogs();
      if (restored) setRecentLogs([...restored]);
      setActiveLog(before);
      setSkipToast("건너뛰지 못했어요. 잠시 후 다시 시도해주세요.");
      setTimeout(() => setSkipToast(null), 3500);
      return;
    }
    fetchHomeInitialData()
      .then((data) => {
        const newActive = data.firstUnclosed ?? data.todayLog ?? null;
        setRecentLogs(data.recentLogs);
        setActiveLog(newActive);
        logStore.setRecentLogs(data.recentLogs);
        if (data.todayLog) logStore.setLog(data.todayLog);
        if (userId) logStore.saveHomeCache(userId, data.recentLogs, newActive);
      })
      .catch(() => {});
  };

  const handleCloseDay = async () => {
    if (!activeLog || activeLog.closed || isClosingDay) return;
    setIsClosingDay(true);
    try {
      const today = formatDate(new Date());
      const closeResult = await actionCloseDailyLog(activeLog.date, activeLog);
      if (closeResult.goalEvent?.kind === "first") {
        setGoalEvent(closeResult.goalEvent);
      } else if (closeResult.goalEvent?.kind === "repeat") {
        setGoalToast("🎉 목표 체중 복귀! 다시 잘 버텼어요");
        setTimeout(() => setGoalToast(null), 4000);
      } else if (closeResult.milestoneEvent) {
        setGoalToast(milestoneToastMessage(closeResult.milestoneEvent));
        setTimeout(() => setGoalToast(null), 4000);
      }

      const [updatedLogs, todayLog] = await Promise.all([
        actionGetRecentDailyLogs(30),
        actionGetDailyLog(today),
      ]);
      logStore.setRecentLogs(updatedLogs);
      if (todayLog) logStore.setLog(todayLog);
      setRecentLogs(updatedLogs);

      const nextUnclosed = [...updatedLogs]
        .filter((l) => !l.closed && l.date <= today)
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
      const newActiveLog = nextUnclosed ?? todayLog ?? null;
      setActiveLog(newActiveLog);
      if (userId) logStore.saveHomeCache(userId, updatedLogs, newActiveLog);
    } finally {
      setIsClosingDay(false);
    }
  };

  return (
    <div className="pb-6">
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
      {skipToast && (
        <div className="fixed bottom-20 inset-x-0 flex justify-center z-50 pointer-events-none px-4">
          <div className="bg-navy text-white text-sm font-semibold px-5 py-2.5 rounded-full shadow-xl text-center">
            {skipToast}
          </div>
        </div>
      )}
      <header className="px-4 pt-4 pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-end gap-2">
            <h1 className="text-lg font-bold">Soma Log</h1>
            <span className="text-[10px] text-muted-foreground/40 font-mono mb-0.5">
              b.{process.env.NEXT_PUBLIC_BUILD_TIME}-{process.env.NEXT_PUBLIC_COMMIT_SHA}
            </span>
          </div>
          {/* 비로그인 상태일 때 즉시 표시 (getSession 대기 없음) */}
          {userId === null && (
            <Link
              href="/login"
              className="px-3 py-1.5 rounded-lg border border-navy text-navy text-xs font-semibold hover:bg-navy hover:text-white active:scale-[0.97] transition-all"
            >
              로그인
            </Link>
          )}
        </div>
        {greeting && (
          <p className="text-xs text-rose-500 mt-1 leading-relaxed">{greeting}</p>
        )}
        {!greeting && initialDisplayName && (
          <p className="text-xs text-muted-foreground mt-1">{initialDisplayName} 님</p>
        )}
      </header>

      <HomeContent
        todayLog={activeLog}
        recentLogs={recentLogs.slice(0, 14)}
        cumulativeDay={cumulativeDay ?? undefined}
        weightSeries={weightSeries}
        onCloseToday={handleCloseDay}
        isClosingToday={isClosingDay}
      />
    </div>
  );
}
