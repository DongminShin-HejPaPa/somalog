import type { NextRequest } from "next/server";
import { runApi, badRequest } from "@/lib/agent-api/run";
import { apiJson, readJsonObject } from "@/lib/agent-api/http";
import { resolveDate } from "@/lib/agent-api/daily-log-input";
import {
  pathDate,
  getDailyLogApi,
  writeDailyLog,
  deleteDailyLog,
} from "@/lib/agent-api/daily-log-api.service";
import { formatDate } from "@/lib/utils/date-utils";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Ctx = { params: Promise<{ date: string }> };

/** GET /api/v1/daily-logs/{date} — 그날 기록 */
export async function GET(req: NextRequest, { params }: Ctx) {
  return runApi(req, async (who) => {
    const date = pathDate((await params).date);
    return apiJson(await getDailyLogApi(who, date));
  });
}

/** PATCH /api/v1/daily-logs/{date} — 보낸 칸만 채우거나 고친다. 그날 기록이 없으면 만든다(201) */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  return runApi(req, async (who) => {
    const date = pathDate((await params).date);
    const body = await readJsonObject(req);
    if (!body) throw badRequest("본문은 JSON 객체여야 해요. (Content-Type: application/json)");

    // GET 결과를 그대로 보내도 되도록 같은 날짜면 무시, 다른 날짜면 막는다 (날짜 옮기기는 없음)
    if (body.date !== undefined && body.date !== null) {
      const bodyDate = resolveDate(body.date, formatDate(new Date()));
      if (bodyDate !== date) throw badRequest("본문의 date 가 경로의 날짜와 달라요. 기록을 다른 날로 옮길 수는 없어요.");
    }

    const { log, created } = await writeDailyLog(who, date, body);
    return apiJson(log, created ? 201 : 200);
  });
}

/** DELETE /api/v1/daily-logs/{date} — 그날 기록을 지운다 (마감·건너뛴 날은 reopen 먼저) */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  return runApi(req, async (who) => {
    const date = pathDate((await params).date);
    await deleteDailyLog(who, date);
    return apiJson({ date, deleted: true });
  });
}
