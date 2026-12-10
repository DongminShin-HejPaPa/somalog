/**
 * 캐시된 탭 화면이 "지금 로그인한 사람" 것인지 문서 파싱 시점에 확인하는 인라인 스크립트.
 *
 * ## 왜 필요한가
 * 서비스 워커는 탭 화면 HTML 을 캐시해 두고 콜드 진입 때 네트워크 없이 바로 내준다(public/sw.js).
 * 그 HTML 에는 렌더링한 사람의 userId 가 박혀 있고, 앱은 그 userId 로 localStorage 의 기록 캐시를 읽는다.
 * 그래서 같은 기기에서 A 가 로그아웃하고 B 가 로그인했거나(또는 아무도 로그인하지 않은 채) 앱을 열면,
 * A 의 캐시 HTML → A 의 기록이 화면에 뜰 수 있었다.
 *
 * ## 무엇을 하나
 * HTML 의 userId 와 Supabase 인증 쿠키(sb-<ref>-auth-token, 필요하면 .0 .1 … 조각)의 user.id 를 비교한다.
 *  - 같다 → 아무것도 안 함 (평소 경로 — localStorage·쿠키 읽기뿐, 네트워크 0)
 *  - 다른 사람이거나 로그인 쿠키가 없다 → 화면을 숨기고 문서 로딩을 멈춰(하이드레이션 차단 — 남의 캐시를
 *    읽거나 덮어쓰지 않게) HTML 캐시를 지운 뒤 새로고침 → 서버가 올바른 화면(또는 로그인)을 준다
 *  - 쿠키 형식을 못 읽겠다 → 아무것도 안 함 (형식이 바뀌어도 앱이 멈추거나 새로고침이 반복되지 않게)
 * 15초 안에 두 번 새로고침하지 않는다 (만일의 반복 방지).
 *
 * 번들을 기다리지 않고 HTML 파싱 중에 돌아야 하므로 ES5 문자열로 둔다 (app/layout.tsx 의 진입 스크립트와 같은 이유).
 * ⚠️ "somalog-html" 은 public/sw.js 의 HTML_CACHE, lib/utils/local-data.ts 의 HTML_CACHE_NAME 과 같아야 한다.
 */

const GUARD_BODY = `
try {
  if (!u) return;
  var parts = {}, whole = null, found = false;
  var all = (document.cookie || "").split(";");
  for (var i = 0; i < all.length; i++) {
    var kv = all[i].replace(/^\\s+/, ""), eq = kv.indexOf("=");
    if (eq < 1) continue;
    var m = /^sb-[A-Za-z0-9]+-auth-token(?:\\.(\\d+))?$/.exec(kv.slice(0, eq));
    if (!m) continue;
    found = true;
    if (m[1] == null) whole = kv.slice(eq + 1); else parts[m[1]] = kv.slice(eq + 1);
  }
  if (found) {
    var s = whole;
    if (s == null) { s = ""; for (var n = 0; parts[n] != null; n++) s += parts[n]; }
    try { s = decodeURIComponent(s); } catch (e) {}
    if (s.indexOf("base64-") === 0) {
      s = s.slice(7).replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      s = atob(s);
    }
    var j = JSON.parse(s), cur = j && j.user && j.user.id;
    if (!cur || cur === u) return;
  }
  var K = "somalog_session_guard", now = Date.now();
  if (now - Number(sessionStorage.getItem(K) || 0) < 15000) return;
  sessionStorage.setItem(K, String(now));
  document.documentElement.style.visibility = "hidden";
  try { window.stop(); } catch (e) {}
  var done = false, go = function () { if (!done) { done = true; location.reload(); } };
  if (window.caches) { caches.delete("somalog-html").then(go, go); setTimeout(go, 1500); } else { go(); }
} catch (e) {}
`;

/** 테스트용: 전역 대신 넘겨받은 환경으로 가드를 실행할 수 있는 함수 본문 */
export const SESSION_GUARD_BODY = GUARD_BODY;

/** TabsLayout 이 <script> 로 심는 코드. userId 는 JSON 으로 넣고 "<" 를 이스케이프한다. */
export function sessionGuardScript(userId: string): string {
  const literal = JSON.stringify(userId).replace(/</g, "\\u003c");
  return `(function(u){${GUARD_BODY}})(${literal});`;
}
