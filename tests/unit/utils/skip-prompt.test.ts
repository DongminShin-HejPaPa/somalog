import { describe, it, expect, beforeEach, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
});

import { isSkipPromptQuiet, rememberSkipPromptDeclined } from "@/lib/utils/skip-prompt";

beforeEach(() => store.clear());

describe("skip-prompt 거절 기억", () => {
  it("거절한 적 없으면 묻는다", () => {
    expect(isSkipPromptQuiet("u1", "2026-12-09")).toBe(false);
  });

  it("거절 후 3일 동안은 자동으로 묻지 않는다", () => {
    rememberSkipPromptDeclined("u1", "2026-12-09");
    expect(isSkipPromptQuiet("u1", "2026-12-09")).toBe(true);
    expect(isSkipPromptQuiet("u1", "2026-12-11")).toBe(true);
    expect(isSkipPromptQuiet("u1", "2026-12-12")).toBe(false);
  });

  it("사용자별로 따로 기억한다", () => {
    rememberSkipPromptDeclined("u1", "2026-12-09");
    expect(isSkipPromptQuiet("u2", "2026-12-09")).toBe(false);
  });
});
