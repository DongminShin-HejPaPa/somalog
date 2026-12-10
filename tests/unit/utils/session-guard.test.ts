import { describe, it, expect, vi } from "vitest";
import { SESSION_GUARD_BODY, sessionGuardScript } from "@/lib/utils/session-guard";

const REF = "jmbkgbftyxknirrusewk";
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

/** @supabase/ssr 형식의 인증 쿠키 값: "base64-" + base64url(JSON 세션) */
function sessionCookieValue(userId: string, name = "홍길동"): string {
  const json = JSON.stringify({ access_token: "x.y.z", user: { id: userId, user_metadata: { full_name: name } } });
  return "base64-" + Buffer.from(json, "utf8").toString("base64url");
}

function run(htmlUserId: string, cookie: string, store: Record<string, string> = {}) {
  const reload = vi.fn();
  const del = vi.fn(() => Promise.resolve(true));
  const stop = vi.fn();
  const style: Record<string, string> = {};
  const sessionStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
  };
  const env = {
    document: { cookie, documentElement: { style } },
    location: { reload },
    caches: { delete: del },
    sessionStorage,
    atob: (s: string) => Buffer.from(s, "base64").toString("binary"),
  };
  const window = { stop, caches: env.caches };
  // 전역 대신 넘긴 환경으로 같은 본문을 실행
  const fn = new Function("u", "document", "location", "caches", "sessionStorage", "atob", "window", SESSION_GUARD_BODY);
  fn(htmlUserId, env.document, env.location, env.caches, env.sessionStorage, env.atob, window);
  return { reload, del, stop, style, store };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("세션 가드 — 캐시된 탭 화면이 지금 로그인한 사람 것인지", () => {
  it("같은 사람이면 아무것도 하지 않는다 (평소 경로)", async () => {
    const r = run(A, `foo=1; sb-${REF}-auth-token=${sessionCookieValue(A)}`);
    await flush();
    expect(r.reload).not.toHaveBeenCalled();
    expect(r.del).not.toHaveBeenCalled();
    expect(r.style.visibility).toBeUndefined();
  });

  it("다른 사람의 캐시 화면이면 숨기고·로딩을 멈추고·화면 캐시를 지운 뒤 새로고침", async () => {
    const r = run(A, `sb-${REF}-auth-token=${sessionCookieValue(B)}`);
    await flush();
    expect(r.style.visibility).toBe("hidden");
    expect(r.stop).toHaveBeenCalled();
    expect(r.del).toHaveBeenCalledWith("somalog-html");
    expect(r.reload).toHaveBeenCalledTimes(1);
  });

  it("로그인 쿠키가 없으면(로그아웃 뒤 다른 사람이 연 경우) 같은 처리", async () => {
    const r = run(A, "foo=1; bar=2");
    await flush();
    expect(r.reload).toHaveBeenCalledTimes(1);
  });

  it("조각난 쿠키(.0 .1 …)를 이어 붙여 읽는다", async () => {
    const v = sessionCookieValue(A, "가".repeat(400));
    const mid = Math.floor(v.length / 2);
    const cookie = `sb-${REF}-auth-token.1=${v.slice(mid)}; sb-${REF}-auth-token.0=${v.slice(0, mid)}`;
    const r = run(A, cookie);
    await flush();
    expect(r.reload).not.toHaveBeenCalled();
  });

  it("PKCE code-verifier 쿠키는 세션으로 착각하지 않는다", async () => {
    const r = run(A, `sb-${REF}-auth-token-code-verifier=abc; sb-${REF}-auth-token=${sessionCookieValue(A)}`);
    await flush();
    expect(r.reload).not.toHaveBeenCalled();
  });

  it("쿠키 형식을 못 읽으면 손대지 않는다 (형식이 바뀌어도 앱이 멈추거나 새로고침이 반복되지 않게)", async () => {
    const r = run(A, `sb-${REF}-auth-token=base64-@@@not-json`);
    await flush();
    expect(r.reload).not.toHaveBeenCalled();
  });

  it("15초 안에는 두 번 새로고침하지 않는다 (반복 방지)", async () => {
    const store: Record<string, string> = {};
    run(A, "x=1", store);
    await flush();
    const second = run(A, "x=1", store);
    await flush();
    expect(second.reload).not.toHaveBeenCalled();
  });

  it("심는 스크립트는 userId 를 안전하게 넣는다", () => {
    const js = sessionGuardScript('</script><script>alert(1)</script>');
    expect(js).not.toContain("</script>");
    expect(() => new Function(js)).not.toThrow();
  });
});
