import type { NextRequest } from "next/server";
import { runApi } from "@/lib/agent-api/run";
import { apiJson } from "@/lib/agent-api/http";
import { pathDate, closeDailyLogApi } from "@/lib/agent-api/daily-log-api.service";

export const dynamic = "force-dynamic";
// 코치 하루평가(AI)를 만든다 — 하루평가 생성 타임아웃(10초)보다 넉넉하게
export const maxDuration = 30;

type Ctx = { params: Promise<{ date: string }> };

/** POST /api/v1/daily-logs/{date}/close — 하루 마감. 이미 마감한 날이면 그대로 돌려준다 */
export async function POST(req: NextRequest, { params }: Ctx) {
  return runApi(req, async (who) => {
    const date = pathDate((await params).date);
    return apiJson(await closeDailyLogApi(who, date));
  });
}
