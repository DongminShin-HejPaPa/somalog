import { describe, it, expect } from "vitest";
import { clearUserLocalStorage } from "@/lib/utils/local-data";

function memoryStorage(init: Record<string, string>): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe("clearUserLocalStorage — 로그아웃 때 이 기기의 기록 사본 지우기", () => {
  it("사용자 데이터 키는 모두 지우고, 기기 설정과 다른 앱의 키는 남긴다", () => {
    const s = memoryStorage({
      "somalog_home_v1:u1": "{}",
      "somalog_log_v1:u1": "{}",
      "somalog_graph_v1:u1": "{}",
      "somalog-settings-u1": "{}",
      "somalog-settings": "{}",
      "somalog_chapter_sel_v1:u1": "current",
      "somalog_brag_v1:u1": "{}",
      somalog_entry_date: "2026-12-10",
      somalog_input_done_date: "2026-12-10",
      "somalog:hwKeyboardInset": "12",
      "other-app": "keep",
    });
    expect(clearUserLocalStorage(s)).toBe(9);
    expect(s.getItem("somalog:hwKeyboardInset")).toBe("12");
    expect(s.getItem("other-app")).toBe("keep");
    expect(s.length).toBe(2);
  });

  it("저장소를 못 쓰면 0", () => {
    expect(clearUserLocalStorage(null)).toBe(0);
  });
});
