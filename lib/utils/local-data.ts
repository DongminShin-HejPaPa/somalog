/**
 * 이 기기에 남은 "내 기록 사본" 지우기 — 로그아웃·계정 삭제 때.
 *
 * 앱은 빠른 진입을 위해 기록·설정을 localStorage 에, 탭 화면 HTML 을 서비스 워커 캐시
 * (somalog-html)에 둔다. 로그아웃 뒤에도 남아 있으면 같은 기기를 쓰는 다른 사람이 앱을 열었을 때
 * 이전 사람의 캐시 화면과 기록이 뜰 수 있다. 로그아웃은 "이 기기에서 내 흔적을 지운다" 로 다룬다.
 *
 * 남기는 것: 사람과 무관한 기기 설정(키보드 높이 보정값).
 */

/** 서비스 워커의 탭 화면 HTML 캐시 — public/sw.js 의 HTML_CACHE 와 같은 이름 */
export const HTML_CACHE_NAME = "somalog-html";

const DEVICE_KEYS = new Set(["somalog:hwKeyboardInset"]);

/** localStorage 에서 사용자 데이터 키(somalog 로 시작)를 모두 지운다. 지운 개수 */
export function clearUserLocalStorage(storage: Storage | null = safeLocalStorage()): number {
  if (!storage) return 0;
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith("somalog") && !DEVICE_KEYS.has(k)) keys.push(k);
    }
    keys.forEach((k) => storage.removeItem(k));
  } catch {
    // 프라이빗 모드 등 — 지울 수 있는 만큼만
  }
  return keys.length;
}

/** 서비스 워커 HTML 캐시 삭제. 오래 걸려도 로그아웃을 붙잡지 않도록 짧게 기다린다 */
export async function clearHtmlCache(timeoutMs = 800): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    await Promise.race([
      caches.delete(HTML_CACHE_NAME),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // 무시
  }
}

export async function wipeLocalUserData(): Promise<void> {
  clearUserLocalStorage();
  await clearHtmlCache();
}

function safeLocalStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
