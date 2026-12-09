/**
 * /api/v1 공통 응답 모양.
 *
 * 성공: 데이터 그대로 (목록은 { data, has_more }).
 * 실패: { error: { code, message } } — 에이전트는 code 로 분기하고, message 는 사람에게 그대로 전해도 되는 한국어.
 */

export type ApiErrorCode =
  | "unauthorized"          // 키가 없거나 틀림
  | "forbidden"             // 키는 맞지만 이 일을 할 수 없음 (정지된 계정)
  | "onboarding_required"   // 앱에서 첫 설정을 아직 마치지 않음
  | "not_found"
  | "invalid_request"       // 입력값 문제 — message 에 무엇이 틀렸는지
  | "day_closed"            // 마감·건너뛴 날이라 먼저 다시 열어야 함
  | "unavailable";          // DB 가 잠시 대답하지 않음 — 잠시 후 다시

const NO_STORE = { "Cache-Control": "no-store" };

export const TRY_AGAIN_MESSAGE = "잠시 연결이 고르지 않아요. 조금 뒤 다시 시도해 주세요.";

export function apiJson(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  headers: Record<string, string> = {}
): Response {
  return Response.json({ error: { code, message } }, { status, headers: { ...NO_STORE, ...headers } });
}

export const unavailable = () =>
  apiError(503, "unavailable", TRY_AGAIN_MESSAGE, { "Retry-After": "3" });

/** JSON 본문 읽기. 비었거나 객체가 아니면 null */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
