import type { NextRequest } from "next/server";
import { buildOpenApiSpec } from "@/lib/agent-api/openapi";

/**
 * GET /api/v1/openapi.json — 에이전트 도구가 읽어 갈 명세 (인증 없음, 사용자 데이터 없음).
 * 서버 주소는 요청이 들어온 주소를 그대로 쓴다 — 배포 주소가 바뀌어도 손댈 곳이 없다.
 */
export function GET(req: NextRequest) {
  return Response.json(buildOpenApiSpec(req.nextUrl.origin), {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
