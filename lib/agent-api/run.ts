/**
 * /api/v1 라우트 공통 틀 — 인증 → 본 처리 → 오류를 일정한 모양으로.
 */

import { authenticate, type ApiPrincipal } from "./auth";
import { apiError, TRY_AGAIN_MESSAGE, type ApiErrorCode } from "./http";

/** 서비스 계층이 던지면 runApi 가 그대로 응답으로 바꾼다 */
export class ApiHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string
  ) {
    super(message);
    this.name = "ApiHttpError";
  }
}

export const badRequest = (message: string) => new ApiHttpError(400, "invalid_request", message);
export const serviceUnavailable = () => new ApiHttpError(503, "unavailable", TRY_AGAIN_MESSAGE);

export async function runApi(
  req: Request,
  handler: (who: ApiPrincipal) => Promise<Response>
): Promise<Response> {
  const who = await authenticate(req);
  if (who instanceof Response) return who;

  try {
    return await handler(who);
  } catch (e) {
    if (e instanceof ApiHttpError) {
      return apiError(e.status, e.code, e.message, e.status === 503 ? { "Retry-After": "3" } : {});
    }
    console.error("[agent-api] 처리 중 오류", e);
    return apiError(503, "unavailable", TRY_AGAIN_MESSAGE, { "Retry-After": "3" });
  }
}
