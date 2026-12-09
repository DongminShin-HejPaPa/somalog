import type { NextRequest } from "next/server";
import { runApi } from "@/lib/agent-api/run";
import { apiJson } from "@/lib/agent-api/http";
import { pathDate, reopenDailyLogApi } from "@/lib/agent-api/daily-log-api.service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ date: string }> };

/** POST /api/v1/daily-logs/{date}/reopen — 마감·건너뛴 날을 다시 연다 (하루평가가 지워진다) */
export async function POST(req: NextRequest, { params }: Ctx) {
  return runApi(req, async (who) => {
    const date = pathDate((await params).date);
    return apiJson(await reopenDailyLogApi(who, date));
  });
}
