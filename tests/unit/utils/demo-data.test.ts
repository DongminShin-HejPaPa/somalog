import { describe, it, expect } from "vitest";
import { buildDemoData, mockDailyLogs } from "@/lib/mock-data-new";
import { getDayNumber } from "@/lib/utils/date-utils";

const weekday = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();

describe("buildDemoData — 데모를 불러오는 날에 맞추기", () => {
  // 목요일 · 화요일(원래 마지막 날과 같은 요일) · 월요일 · 일요일
  for (const today of ["2026-12-10", "2026-12-15", "2026-12-14", "2027-03-07"]) {
    describe(`오늘 = ${today}`, () => {
      const demo = buildDemoData(today, new Date("2026-12-10T00:00:00Z"));
      const dates = demo.dailyLogs.map((l) => l.date);

      it("마지막 기록이 오늘이고, 미래 기록은 없다", () => {
        expect(dates[0]).toBe(today);
        expect(dates.every((d) => d <= today)).toBe(true);
      });

      it("요일이 원래 기록과 같다 (7일 단위 이동) — 기록 속 '주말·월요일' 이야기가 맞도록", () => {
        const byDay = new Map(mockDailyLogs.map((l) => [l.day, l.date]));
        for (const l of demo.dailyLogs) {
          expect(weekday(l.date)).toBe(weekday(byDay.get(l.day)!));
        }
      });

      it("빈 날 없이 이어진다 (밀린 날·건너뛰기 안내가 생기지 않게)", () => {
        for (let i = 1; i < dates.length; i++) {
          const gap = (Date.parse(dates[i - 1]) - Date.parse(dates[i])) / 86_400_000;
          expect(gap).toBe(1);
        }
      });

      it("오늘만 마감 전이고, 지난 날은 모두 하루평가가 있는 마감", () => {
        const [todayLog, ...past] = demo.dailyLogs;
        expect(todayLog.closed).toBe(false);
        expect(todayLog.dailySummary).toBeNull();
        expect(past.every((l) => l.closed && !!l.dailySummary)).toBe(true);
      });

      it("D+N 이 옮긴 시작일과 맞는다", () => {
        for (const l of demo.dailyLogs) {
          expect(getDayNumber(l.date, demo.settings.dietStartDate)).toBe(l.day);
        }
      });

      it("주간 기록은 이미 끝난 주만 넣는다", () => {
        expect(demo.weeklyLogs.every((w) => w.weekEnd < today)).toBe(true);
      });

      it("현재 체중은 남은 기록의 가장 최근 체중", () => {
        expect(demo.settings.currentWeight).toBe(demo.dailyLogs.find((l) => l.weight !== null)!.weight);
      });
    });
  }

  it("공지 팝업 기준 시각을 지금으로 둔다 (지난 공지가 한꺼번에 뜨지 않게)", () => {
    const now = new Date("2026-12-10T03:00:00Z");
    expect(buildDemoData("2026-12-10", now).settings.lastNoticeSeenAt).toBe(now.toISOString());
  });

  it("원본 데모 기록은 바꾸지 않는다", () => {
    const before = mockDailyLogs[0].date;
    buildDemoData("2026-12-10");
    expect(mockDailyLogs[0].date).toBe(before);
  });
});
