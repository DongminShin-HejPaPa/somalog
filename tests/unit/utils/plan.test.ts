import { describe, it, expect } from "vitest";
import { canCreateApiKey, toUserRole, ROLE_LABEL } from "@/lib/auth/plan";

describe("요금제 — AI 비서 연결(API 키 만들기)은 Pro 이상", () => {
  it("관리자·Pro 는 만들 수 있다", () => {
    expect(canCreateApiKey("admin")).toBe(true);
    expect(canCreateApiKey("premium")).toBe(true);
  });
  it("일반·알 수 없는 값·없음은 만들 수 없다", () => {
    for (const r of ["user", "", "pro", null, undefined, 1]) expect(canCreateApiKey(r)).toBe(false);
  });
  it("DB 값 premium 을 화면에서는 Pro 로 부른다", () => {
    expect(ROLE_LABEL[toUserRole("premium")]).toBe("Pro");
    expect(toUserRole("weird")).toBe("user");
  });
});
