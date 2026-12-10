"use server";

import {
  resetSettings,
  loadMockSettings,
} from "@/lib/services/settings-service";
import {
  resetDailyLogs,
  loadMockDailyLogs,
} from "@/lib/services/daily-log-service";
import {
  resetWeeklyLogs,
  loadMockWeeklyLogs,
} from "@/lib/services/weekly-log-service";
import { resetAchievements } from "@/lib/services/achievement-service";
import { resetChapters } from "@/lib/services/chapter-service";
import { buildDemoData } from "@/lib/mock-data-new";
import { formatDate } from "@/lib/utils/date-utils";
import type { Settings } from "@/lib/types";

/** 모든 Supabase 데이터를 초기화합니다 (업적·챕터 포함 — 정합성) */
export async function serverResetAllData(): Promise<void> {
  await Promise.all([
    resetSettings(),
    resetDailyLogs(),
    resetWeeklyLogs(),
    resetAchievements(),
    resetChapters(),
  ]);
}

/**
 * Supabase 데이터를 데모(mock) 데이터로 교체합니다 (기존 데이터 초기화 후 로드).
 * 데모 날짜는 오늘(한국 날짜)에 끝나도록 옮겨 넣는다 — lib/mock-data-new.ts buildDemoData.
 * 저장한 데모 설정을 돌려준다 (클라이언트 상태를 서버와 같은 값으로 맞추도록).
 */
export async function serverLoadDemoData(): Promise<Settings> {
  const demo = buildDemoData(formatDate(new Date()));
  await Promise.all([
    resetSettings(),
    resetDailyLogs(),
    resetWeeklyLogs(),
    resetAchievements(),
    resetChapters(),
  ]);
  await Promise.all([
    loadMockSettings(demo.settings),
    loadMockDailyLogs(demo.dailyLogs, demo.settings.waterGoal),
    loadMockWeeklyLogs(demo.weeklyLogs),
  ]);
  return demo.settings;
}
