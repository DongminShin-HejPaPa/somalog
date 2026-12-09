import type { NextRequest } from "next/server";
import { runApi, badRequest } from "@/lib/agent-api/run";
import { apiJson, readJsonObject } from "@/lib/agent-api/http";
import { DATE_HINT, parseListQuery, resolveDate } from "@/lib/agent-api/daily-log-input";
import { listDailyLogs, writeDailyLog } from "@/lib/agent-api/daily-log-api.service";
import { formatDate } from "@/lib/utils/date-utils";

export const dynamic = "force-dynamic";
// 저장할 때 코치 피드백(AI)을 만든다 — 앱의 저장과 같은 시간이 든다
export const maxDuration = 30;

/**
 * GET /api/v1/daily-logs — 하루 기록 목록
 *   ?from=&to=&status=open|closed|skipped&has_input=true&order=desc|asc&limit=31&offset=0
 */
export async function GET(req: NextRequest) {
  return runApi(req, async (who) => {
    const q = parseListQuery(req.nextUrl.searchParams, formatDate(new Date()));
    if (!q.ok) throw badRequest(q.error);
    return apiJson(await listDailyLogs(who, q.value));
  });
}

/** POST /api/v1/daily-logs — 본문의 date(없으면 오늘)에 기록. 새로 만들면 201, 있던 날에 채우면 200 */
export async function POST(req: NextRequest) {
  return runApi(req, async (who) => {
    const body = await readJsonObject(req);
    if (!body) throw badRequest("본문은 JSON 객체여야 해요. (Content-Type: application/json)");

    const today = formatDate(new Date());
    const date = body.date === undefined || body.date === null ? today : resolveDate(body.date, today);
    if (!date) throw badRequest(`date 가 올바르지 않아요. ${DATE_HINT}`);

    const { log, created } = await writeDailyLog(who, date, body);
    return apiJson(log, created ? 201 : 200);
  });
}
