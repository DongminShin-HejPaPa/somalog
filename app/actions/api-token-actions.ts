"use server";

/**
 * 설정 > AI 비서 연결 — API 키 만들기·목록·지우기.
 *
 * api_tokens 에는 RLS 정책이 없다(서비스 롤 전용). 그래서 여기서 로그인한 사람을 먼저
 * 확인하고, 모든 쿼리를 그 사람의 user_id 로 좁힌다.
 */

import { getAuthUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateApiToken, hashApiToken, tokenHint } from "@/lib/agent-api/token";
import { canCreateApiKey, PLAN_REQUIRED_MESSAGE } from "@/lib/auth/plan";
import type { DbClient } from "@/lib/supabase/types";

export interface ApiTokenItem {
  id: string;
  name: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** 한 사람이 동시에 가질 수 있는 키 — 비서마다 하나씩 쓰기에 넉넉하고, 잊힌 키가 쌓이지 않을 만큼 */
const MAX_TOKENS = 10;
const NAME_MAX = 40;
const DEFAULT_NAME = "AI 비서";

const TRY_AGAIN = "잠시 연결이 고르지 않아요. 조금 뒤 다시 시도해 주세요.";
const NOT_READY = "API 키 기능이 아직 준비되지 않았어요. (DB 마이그레이션 적용 필요)";

type TokenRow = { id: string; name: string; token_hint: string; created_at: string; last_used_at: string | null };

function toItem(r: TokenRow): ApiTokenItem {
  return { id: r.id, name: r.name, hint: r.token_hint, createdAt: r.created_at, lastUsedAt: r.last_used_at };
}

/** 테이블이 아직 없을 때(마이그레이션 전) — 일시 오류와 구분해 알려 준다 */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

/** 요금제 확인 — 키 만들기는 Pro 이상(관리자 포함). 조회 실패는 막는 쪽으로 */
async function canCreateFor(admin: DbClient, userId: string): Promise<boolean> {
  const { data } = await admin.from("user_profiles").select("role").eq("user_id", userId).maybeSingle();
  return canCreateApiKey(data?.role);
}

/** 내 키 목록 (최근 것부터) + 새 키를 만들 수 있는 요금제인지. 원문은 어디에도 없다 — 끝 4글자만 */
export async function listApiTokensAction(): Promise<{ items: ApiTokenItem[]; canCreate: boolean; error?: string }> {
  const user = await getAuthUser();
  if (!user) return { items: [], canCreate: false, error: "로그인이 필요해요." };

  const admin = createAdminClient();
  const [{ data, error }, canCreate] = await Promise.all([
    admin
      .from("api_tokens")
      .select("id, name, token_hint, created_at, last_used_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    canCreateFor(admin, user.id),
  ]);

  if (error) {
    console.error("[api-token] 목록 실패", error);
    return { items: [], canCreate, error: isMissingTable(error) ? NOT_READY : TRY_AGAIN };
  }
  return { items: (data ?? []).map((r) => toItem(r as TokenRow)), canCreate };
}

/** 새 키. 원문(token)은 이 응답에서 한 번만 나간다 */
export async function createApiTokenAction(
  rawName: string
): Promise<{ token?: string; item?: ApiTokenItem; error?: string; planRequired?: boolean }> {
  const user = await getAuthUser();
  if (!user) return { error: "로그인이 필요해요." };

  const name = (rawName ?? "").trim().slice(0, NAME_MAX) || DEFAULT_NAME;

  const admin = createAdminClient();
  // 화면에서도 막지만, 서버 액션은 누구나 부를 수 있으므로 여기서 다시 확인한다
  if (!(await canCreateFor(admin, user.id))) {
    return { error: PLAN_REQUIRED_MESSAGE, planRequired: true };
  }
  const { count, error: countError } = await admin
    .from("api_tokens")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (countError) {
    console.error("[api-token] 개수 확인 실패", countError);
    return { error: isMissingTable(countError) ? NOT_READY : TRY_AGAIN };
  }
  if ((count ?? 0) >= MAX_TOKENS) {
    return { error: `키는 ${MAX_TOKENS}개까지 만들 수 있어요. 쓰지 않는 키를 먼저 지워 주세요.` };
  }

  const token = generateApiToken();
  const insert = () =>
    admin
      .from("api_tokens")
      .insert({ user_id: user.id, name, token_hash: hashApiToken(token), token_hint: tokenHint(token) })
      .select("id, name, token_hint, created_at, last_used_at")
      .single();

  let { data, error } = await insert();
  if (error?.code === "23503") {
    // 가입 트리거 이전에 만들어진 계정 등 user_profiles 행이 없는 경우 — 만들고 한 번 더
    await admin.from("user_profiles").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
    ({ data, error } = await insert());
  }

  if (error || !data) {
    console.error("[api-token] 만들기 실패", error);
    return { error: TRY_AGAIN };
  }
  return { token, item: toItem(data as TokenRow) };
}

/** 키 지우기 — 지운 순간부터 그 키로 오는 요청은 모두 401 */
export async function deleteApiTokenAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const user = await getAuthUser();
  if (!user) return { ok: false, error: "로그인이 필요해요." };

  const admin = createAdminClient();
  const { error } = await admin.from("api_tokens").delete().eq("id", id).eq("user_id", user.id);
  if (error) {
    console.error("[api-token] 지우기 실패", error);
    return { ok: false, error: TRY_AGAIN };
  }
  return { ok: true };
}
