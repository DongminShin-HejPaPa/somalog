/**
 * /api/v1 인증 — `Authorization: Bearer slk_...` 를 사람으로 바꾼다.
 *
 * 키 확인과 계정 상태(관리자 정지)를 **한 번의 왕복**으로 끝낸다
 * (api_tokens → user_profiles 를 한 쿼리에 묶어 읽는다).
 *
 * 쿠키 세션이 아니라 서비스 롤로 읽으므로 RLS 가 대신 걸러 주지 않는다.
 * 여기서 확정한 userId 로 이후의 모든 쿼리를 직접 좁혀야 한다.
 */

import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, unavailable } from "./http";
import { bearerTokenOf, hashApiToken, isWellFormedToken } from "./token";

export interface ApiPrincipal {
  tokenId: string;
  userId: string;
  displayName: string | null;
}

/** 마지막 사용 시각은 이 간격보다 자주 쓰지 않는다 — 에이전트가 연달아 부를 때 쓰기가 몰리지 않도록 */
const TOUCH_INTERVAL_MS = 60_000;

const WWW_AUTH = { "WWW-Authenticate": 'Bearer realm="somalog"' };

interface TokenRow {
  id: string;
  user_id: string;
  last_used_at: string | null;
  user_profiles: { is_active: boolean | null; display_name: string | null } | null;
}

/** 통과하면 ApiPrincipal, 막히면 그대로 돌려줄 Response */
export async function authenticate(req: Request): Promise<ApiPrincipal | Response> {
  const token = bearerTokenOf(req.headers.get("authorization"));
  if (!token) {
    return apiError(
      401,
      "unauthorized",
      "Authorization: Bearer <API 키> 헤더가 필요해요. 키는 앱 설정 > AI 비서 연결에서 만들 수 있어요.",
      WWW_AUTH
    );
  }
  if (!isWellFormedToken(token)) {
    return apiError(401, "unauthorized", "API 키 형식이 올바르지 않아요.", WWW_AUTH);
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (e) {
    console.error("[agent-api] 서비스 롤 키 없음", e);
    return unavailable();
  }

  const { data, error } = await admin
    .from("api_tokens")
    .select("id, user_id, last_used_at, user_profiles(is_active, display_name)")
    .eq("token_hash", hashApiToken(token))
    .maybeSingle();

  if (error) {
    console.error("[agent-api] 키 확인 실패", error);
    return unavailable();
  }
  const row = data as unknown as TokenRow | null;
  if (!row) {
    return apiError(401, "unauthorized", "사용할 수 없는 API 키예요. 지워졌거나 잘못 복사됐을 수 있어요.", WWW_AUTH);
  }
  if (row.user_profiles?.is_active === false) {
    return apiError(403, "forbidden", "이용이 중지된 계정이에요.");
  }

  touchLater(row.id, row.last_used_at);
  return { tokenId: row.id, userId: row.user_id, displayName: row.user_profiles?.display_name ?? null };
}

/** 응답을 먼저 보내고 마지막 사용 시각을 남긴다 (설정 화면에서 "언제 썼는지" 보여주는 용도) */
function touchLater(tokenId: string, lastUsedAt: string | null): void {
  const last = lastUsedAt ? Date.parse(lastUsedAt) : 0;
  if (Date.now() - last < TOUCH_INTERVAL_MS) return;

  const touch = async () => {
    const admin = createAdminClient();
    const { error } = await admin
      .from("api_tokens")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", tokenId);
    if (error) console.error("[agent-api] last_used_at 기록 실패", error);
  };
  try {
    after(touch);
  } catch {
    void touch();
  }
}
