import { describe, it, expect } from "vitest";
import { safeNextPath } from "@/lib/utils/safe-redirect";
import { authLinkFailureUrl } from "@/lib/utils/auth-link";

describe("safeNextPath — 인증 뒤 돌아갈 경로는 사이트 안으로만", () => {
  it("앱 내부 경로는 그대로", () => {
    expect(safeNextPath("/home", "/x")).toBe("/home");
    expect(safeNextPath("/reset-password", "/x")).toBe("/reset-password");
    expect(safeNextPath("/settings?tab=1", "/x")).toBe("/settings?tab=1");
  });

  it("바깥으로 튕길 수 있는 값은 기본값으로", () => {
    for (const bad of ["@evil.com", "//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/\tevil", ""]) {
      expect(safeNextPath(bad, "/home")).toBe("/home");
    }
    expect(safeNextPath(null, "/home")).toBe("/home");
  });

  it("origin 과 이어 붙여도 호스트가 바뀌지 않는다", () => {
    const origin = "https://somalog.vercel.app";
    for (const raw of ["@evil.com", "//evil.com", "/home"]) {
      expect(new URL(`${origin}${safeNextPath(raw, "/home")}`).host).toBe("somalog.vercel.app");
    }
  });
});

describe("authLinkFailureUrl — 메일 링크를 열었지만 세션을 못 만든 경우", () => {
  const o = "https://somalog.vercel.app";

  it("가입 인증: 코드는 왔는데 교환 실패(다른 브라우저) → 인증 완료 안내와 함께 로그인으로", () => {
    const url = new URL(authLinkFailureUrl(o, { kind: "signup", hadCode: true, errorCode: null }));
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("message")).toContain("인증이 끝났어요");
  });

  it("가입 인증: 만료 → 로그인 화면에 오류", () => {
    const url = new URL(authLinkFailureUrl(o, { kind: "signup", hadCode: false, errorCode: "otp_expired" }));
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("error")).toContain("만료");
  });

  it("비밀번호 재설정 실패 → 다시 요청할 수 있는 비밀번호 찾기로", () => {
    const url = new URL(authLinkFailureUrl(o, { kind: "recovery", hadCode: true, errorCode: null }));
    expect(url.pathname).toBe("/forgot-password");
    expect(url.searchParams.get("error")).toBeTruthy();
  });
});
