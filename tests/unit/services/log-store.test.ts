import { describe, it, expect, beforeEach, vi } from "vitest";

// vitest 환경이 node이므로 localStorage / window 를 모듈 import 전에 polyfill.
class MemoryStorage {
  private store = new Map<string, string>();
  get length() { return this.store.size; }
  key(i: number) { return Array.from(this.store.keys())[i] ?? null; }
  getItem(k: string) { return this.store.has(k) ? this.store.get(k)! : null; }
  setItem(k: string, v: string) { this.store.set(k, String(v)); }
  removeItem(k: string) { this.store.delete(k); }
  clear() { this.store.clear(); }
}
const memStorage = new MemoryStorage();
vi.stubGlobal("localStorage", memStorage as unknown as Storage);
vi.stubGlobal("window", { localStorage: memStorage } as unknown as Window);

// LRU의 setTimeout(0)을 동기 실행으로 만든다.
const realSetTimeout = globalThis.setTimeout;
vi.stubGlobal("setTimeout", ((cb: () => void, ms?: number) => {
  if (ms === 0 || ms === undefined) {
    cb();
    return 0 as unknown as ReturnType<typeof globalThis.setTimeout>;
  }
  return realSetTimeout(cb, ms);
}) as typeof globalThis.setTimeout);

import { logStore } from "@/lib/stores/log-store";
import { mockDailyLog } from "@/tests/fixtures/mock-data";
import type { DailyLog } from "@/lib/types";
import { formatDate } from "@/lib/utils/date-utils";
import { ENTRY_DATE_KEY, INPUT_DONE_KEY } from "@/lib/utils/entry-route";

beforeEach(() => {
  memStorage.clear();
  (logStore as unknown as { __resetForTest: () => void }).__resetForTest();
});

function makeLog(date: string, overrides: Partial<DailyLog> = {}): DailyLog {
  return { ...mockDailyLog, date, ...overrides };
}

function readCacheKey(userId: string): { cachedAt: number; schemaVersion: number; recentLogs: DailyLog[] } | null {
  const raw = localStorage.getItem(`somalog_home_v1:${userId}`);
  return raw ? JSON.parse(raw) : null;
}

describe("LogStore - invalidateIfUserChanged 분기", () => {
  it("cold start (prev=null, next=userA): 인메모리/영구 캐시 모두 보존 — baseline만 설정", () => {
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));
    (logStore as unknown as { __resetForTest: () => void }).__resetForTest(); // cold start 시뮬: currentUserId=null
    expect(readCacheKey("userA")).not.toBeNull();

    logStore.invalidateIfUserChanged("userA");

    expect(readCacheKey("userA")).not.toBeNull(); // localStorage 보존
    expect(logStore.getRecentLogs()).toBeNull(); // 인메모리는 비어있는 상태 유지 (baseline은 reset 안 부름)
  });

  it("로그아웃 (prev=userA, next=null): 인메모리는 reset, 영구 캐시는 보존", () => {
    logStore.invalidateIfUserChanged("userA");
    logStore.setRecentLogs([makeLog("2024-01-15")]);
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));

    logStore.invalidateIfUserChanged(null);

    expect(logStore.getRecentLogs()).toBeNull();
    expect(readCacheKey("userA")).not.toBeNull();
  });

  it("사용자 교체 (prev=A, next=B): 인메모리 reset, A/B 양쪽 영구 캐시 모두 보존", () => {
    logStore.invalidateIfUserChanged("userA");
    logStore.setRecentLogs([makeLog("2024-01-15")]);
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));
    logStore.saveHomeCache("userB", [makeLog("2024-01-16")], makeLog("2024-01-16"));

    logStore.invalidateIfUserChanged("userB");

    expect(logStore.getRecentLogs()).toBeNull();
    expect(readCacheKey("userA")).not.toBeNull();
    expect(readCacheKey("userB")).not.toBeNull();
  });

  it("동일 유저 재진입 (prev=A, next=A): no-op", () => {
    logStore.invalidateIfUserChanged("userA");
    logStore.setRecentLogs([makeLog("2024-01-15")]);
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));

    logStore.invalidateIfUserChanged("userA");

    expect(logStore.getRecentLogs()).not.toBeNull();
    expect(readCacheKey("userA")).not.toBeNull();
  });
});

describe("LogStore - 영구 캐시 명시 삭제", () => {
  it("clearHomeCacheForUser(A) → A키만 삭제, B키 보존", () => {
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));
    logStore.saveHomeCache("userB", [makeLog("2024-01-16")], makeLog("2024-01-16"));

    logStore.clearHomeCacheForUser("userA");

    expect(readCacheKey("userA")).toBeNull();
    expect(readCacheKey("userB")).not.toBeNull();
  });

  it("clearAllHomeCaches() → 모든 prefix 키 + legacy 키 삭제", () => {
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));
    logStore.saveHomeCache("userB", [makeLog("2024-01-16")], makeLog("2024-01-16"));
    localStorage.setItem("somalog_home_v1", JSON.stringify({ legacy: true }));

    logStore.clearAllHomeCaches();

    expect(readCacheKey("userA")).toBeNull();
    expect(readCacheKey("userB")).toBeNull();
    expect(localStorage.getItem("somalog_home_v1")).toBeNull();
  });
});

describe("LogStore - LRU (N=3)", () => {
  it("4명째 저장 시 가장 오래된 1명 키가 삭제됨", () => {
    const baseTime = 1_700_000_000_000;
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValueOnce(baseTime);
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], null);
    nowSpy.mockReturnValueOnce(baseTime + 1000);
    logStore.saveHomeCache("userB", [makeLog("2024-01-15")], null);
    nowSpy.mockReturnValueOnce(baseTime + 2000);
    logStore.saveHomeCache("userC", [makeLog("2024-01-15")], null);
    nowSpy.mockReturnValueOnce(baseTime + 3000);
    logStore.saveHomeCache("userD", [makeLog("2024-01-15")], null);

    expect(readCacheKey("userA")).toBeNull();
    expect(readCacheKey("userB")).not.toBeNull();
    expect(readCacheKey("userC")).not.toBeNull();
    expect(readCacheKey("userD")).not.toBeNull();

    nowSpy.mockRestore();
  });
});

describe("LogStore - 마이그레이션 & schemaVersion", () => {
  it("legacy 단일 키(somalog_home_v1)가 있으면 loadHomeCache 호출 시 1회 삭제 + 미스 처리", () => {
    localStorage.setItem("somalog_home_v1", JSON.stringify({ userId: "userA", recentLogs: [] }));

    const result = logStore.loadHomeCache("userA");

    expect(result).toBeNull();
    expect(localStorage.getItem("somalog_home_v1")).toBeNull();
  });

  it("schemaVersion 불일치 시 해당 키 삭제 + null 반환", () => {
    const stale = {
      userId: "userA",
      recentLogs: [makeLog("2024-01-15")],
      activeLog: null,
      cachedAt: Date.now(),
      schemaVersion: 999,
    };
    localStorage.setItem("somalog_home_v1:userA", JSON.stringify(stale));

    const result = logStore.loadHomeCache("userA");

    expect(result).toBeNull();
    expect(readCacheKey("userA")).toBeNull();
  });

  it("정상 캐시 (current schemaVersion) → 데이터 반환 + cachedAt 메타데이터 보존", () => {
    const log = makeLog("2024-01-15");
    logStore.saveHomeCache("userA", [log], log);

    const result = logStore.loadHomeCache("userA");

    expect(result).not.toBeNull();
    expect(result?.recentLogs).toHaveLength(1);
    expect(result?.activeLog?.date).toBe("2024-01-15");

    const record = readCacheKey("userA");
    expect(record?.schemaVersion).toBe(1);
    expect(typeof record?.cachedAt).toBe("number");
  });
});

describe("LogStore - resetInMemory 부수효과 없음", () => {
  it("resetInMemory()는 인메모리만 비우고 localStorage는 건드리지 않는다", () => {
    logStore.invalidateIfUserChanged("userA");
    logStore.setRecentLogs([makeLog("2024-01-15")]);
    logStore.saveHomeCache("userA", [makeLog("2024-01-15")], makeLog("2024-01-15"));

    logStore.resetInMemory();

    expect(logStore.getRecentLogs()).toBeNull();
    expect(readCacheKey("userA")).not.toBeNull();
  });
});

describe("LogStore - 진입 탭 라우팅 연동 (입력 완료 플래그)", () => {
  const today = formatDate(new Date());

  it("오늘 로그 마감 시 입력 완료 플래그를 세운다", () => {
    logStore.setLog(makeLog(today, { closed: true }));
    expect(localStorage.getItem(INPUT_DONE_KEY)).toBe(today);
  });

  it("마감 취소(reopen) 시 플래그를 해제한다", () => {
    logStore.setLog(makeLog(today, { closed: true }));
    logStore.setLog(makeLog(today, { closed: false }));
    expect(localStorage.getItem(INPUT_DONE_KEY)).toBeNull();
  });

  it("과거 날짜 로그 마감은 오늘 플래그에 영향을 주지 않는다", () => {
    logStore.setLog(makeLog("2024-01-15", { closed: true }));
    expect(localStorage.getItem(INPUT_DONE_KEY)).toBeNull();
  });

  it("setRecentLogs 로 오늘 로그가 들어와도 플래그가 반영된다", () => {
    logStore.setRecentLogs([
      makeLog("2024-01-15", { closed: true }),
      makeLog(today, { closed: true }),
    ]);
    expect(localStorage.getItem(INPUT_DONE_KEY)).toBe(today);
  });

  it("로그아웃(next=null) 시 진입 판정 상태를 비운다", () => {
    logStore.invalidateIfUserChanged("userA");
    localStorage.setItem(ENTRY_DATE_KEY, today);
    localStorage.setItem(INPUT_DONE_KEY, today);

    logStore.invalidateIfUserChanged(null);

    expect(localStorage.getItem(ENTRY_DATE_KEY)).toBeNull();
    expect(localStorage.getItem(INPUT_DONE_KEY)).toBeNull();
  });

  it("cold start (prev=null) 에서는 진입 판정 상태를 건드리지 않는다", () => {
    localStorage.setItem(ENTRY_DATE_KEY, today);

    logStore.invalidateIfUserChanged("userA");

    expect(localStorage.getItem(ENTRY_DATE_KEY)).toBe(today);
  });
});

describe("LogStore - hydrateFromHomeCache (콜드 문서 진입 부팅)", () => {
  const today = formatDate(new Date());

  beforeEach(() => {
    logStore.saveHomeCache("userA", [makeLog(today)], makeLog(today));
    logStore.resetInMemory(); // 인메모리만 비움 = 콜드 문서 진입 재현
  });

  it("영속 캐시로 인메모리를 채운다", () => {
    expect(logStore.getRecentLogs()).toBeNull();

    expect(logStore.hydrateFromHomeCache("userA")).toBe(true);

    expect(logStore.getRecentLogs()).toHaveLength(1);
    expect(logStore.getLog(today)).not.toBeUndefined();
  });

  it("캐시 부팅은 stale 을 유지한다 — 소비자의 백그라운드 갱신이 반드시 돌아야 하므로", () => {
    logStore.hydrateFromHomeCache("userA");
    expect(logStore.isStale()).toBe(true);
  });

  it("대조군: 네트워크 fetch 경로(setRecentLogs)는 fresh 로 표시한다", () => {
    logStore.setRecentLogs([makeLog(today)]);
    expect(logStore.isStale()).toBe(false);
  });

  it("인메모리가 이미 차 있으면 no-op (탭 이동 경로)", () => {
    logStore.setRecentLogs([makeLog(today)]);
    expect(logStore.hydrateFromHomeCache("userA")).toBe(false);
  });

  it("캐시가 없으면 false", () => {
    expect(logStore.hydrateFromHomeCache("userB")).toBe(false);
  });
});

describe("LogStore - 밀린 날 건너뛰기 (낙관적 갱신)", () => {
  const today = formatDate(new Date());
  const daysAgo = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return formatDate(d);
  };

  it("오늘 이전 미마감만 건너뜀으로 바꾸고, 바뀌기 전 로그를 돌려준다", () => {
    logStore.setRecentLogs([
      makeLog(today, { closed: false }),
      makeLog(daysAgo(1), { closed: false, weight: 70 }),
      makeLog(daysAgo(2), { closed: true, dailySummary: "평가" }),
      makeLog(daysAgo(3), { closed: false }),
    ]);

    const originals = logStore.skipPendingBefore(today);

    expect(originals.map((l) => l.date).sort()).toEqual([daysAgo(3), daysAgo(1)]);
    expect(originals.every((l) => !l.closed)).toBe(true);
    expect(logStore.getLog(daysAgo(1))).toMatchObject({ closed: true, dailySummary: null, weight: 70 });
    expect(logStore.getLog(daysAgo(2))?.dailySummary).toBe("평가"); // 마감한 날은 그대로
    expect(logStore.getLog(today)?.closed).toBe(false); // 오늘은 그대로
    // 첫 미마감 = 오늘 → 홈/입력 탭이 더는 지난날로 끌고 가지 않는다
    expect(logStore.getFirstUnclosedLog()?.date).toBe(today);
  });

  it("putLogs 로 되돌리면 다시 밀린 날이 된다", () => {
    logStore.setRecentLogs([makeLog(today), makeLog(daysAgo(1), { closed: false })]);
    const originals = logStore.skipPendingBefore(today);
    logStore.putLogs(originals);
    expect(logStore.getLog(daysAgo(1))?.closed).toBe(false);
    expect(logStore.getFirstUnclosedLog()?.date).toBe(daysAgo(1));
  });

  it("건너뛰면 skipVersion 이 올라간다 (늦게 도착한 조회를 버리는 기준)", () => {
    const v = logStore.getSkipVersion();
    logStore.skipPendingBefore(today);
    expect(logStore.getSkipVersion()).toBe(v + 1);
  });

  it("건너뛴 결과가 홈 영속 캐시에도 반영된다 (다음 콜드 진입에 지난날이 안 뜸)", () => {
    logStore.invalidateIfUserChanged("userA");
    logStore.setRecentLogs([makeLog(today), makeLog(daysAgo(1), { closed: false })]);
    logStore.skipPendingBefore(today);
    const raw = JSON.parse(localStorage.getItem("somalog_home_v1:userA")!);
    expect(raw.activeLog.date).toBe(today);
  });
});

describe("LogStore - 건너뛰기 제안은 세션당 한 번", () => {
  it("claimWelcomePrompt 는 처음 한 번만 true", () => {
    expect(logStore.claimWelcomePrompt()).toBe(true);
    expect(logStore.claimWelcomePrompt()).toBe(false);
  });

  it("정리 결과 promise 를 다른 화면도 받아 본다", async () => {
    const p = logStore.runAutoCloseOnce(async () => ({ hadOldUnclosed: true }));
    expect(p).not.toBeNull();
    expect(logStore.runAutoCloseOnce(async () => ({ hadOldUnclosed: false }))).toBeNull();
    await expect(logStore.getAutoClosePromise<{ hadOldUnclosed: boolean }>()).resolves.toEqual({
      hadOldUnclosed: true,
    });
  });
});
