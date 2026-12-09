import { describe, it, expect } from "vitest";
import {
  generateApiToken,
  hashApiToken,
  isWellFormedToken,
  bearerTokenOf,
  tokenHint,
} from "@/lib/agent-api/token";

describe("API 키", () => {
  it("slk_ 로 시작하는 47자, 매번 다르다", () => {
    const a = generateApiToken();
    const b = generateApiToken();
    expect(a).toMatch(/^slk_[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(isWellFormedToken(a)).toBe(true);
  });

  it("해시는 고정 길이 hex 이고 같은 키는 같은 해시", () => {
    const t = generateApiToken();
    expect(hashApiToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashApiToken(t)).toBe(hashApiToken(t));
    expect(hashApiToken(t)).not.toBe(hashApiToken(generateApiToken()));
  });

  it("힌트는 끝 4글자", () => {
    expect(tokenHint("slk_abcdWXYZ")).toBe("WXYZ");
  });

  it("형식이 틀린 값은 DB 까지 가지 않는다 (패밀리타임 키 포함)", () => {
    expect(isWellFormedToken("slk_short")).toBe(false);
    expect(isWellFormedToken("ftk_" + "a".repeat(43))).toBe(false);
    expect(isWellFormedToken("")).toBe(false);
  });

  it("Authorization 헤더에서 Bearer 키만 꺼낸다", () => {
    expect(bearerTokenOf("Bearer slk_x")).toBe("slk_x");
    expect(bearerTokenOf("bearer   slk_x ")).toBe("slk_x");
    expect(bearerTokenOf("Basic abc")).toBeNull();
    expect(bearerTokenOf("Bearer")).toBeNull();
    expect(bearerTokenOf(null)).toBeNull();
  });
});
