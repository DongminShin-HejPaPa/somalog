import type { NextRequest } from "next/server";
import { runApi } from "@/lib/agent-api/run";
import { apiJson } from "@/lib/agent-api/http";
import { getMe } from "@/lib/agent-api/daily-log-api.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/me — 이 키가 누구의 기록에 닿는지, 오늘(한국 날짜), 목표, 맞춤 입력 항목.
 * 에이전트가 대화를 시작할 때 한 번 부르면 된다.
 */
export async function GET(req: NextRequest) {
  return runApi(req, async (who) => apiJson(await getMe(who)));
}
