import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 서비스 함수가 받는 DB 클라이언트.
 * 앱은 쿠키 세션 클라이언트(RLS 적용), 에이전트 API 는 서비스 롤 클라이언트(쿼리마다 user_id 를 직접 건다)를 넘긴다.
 */
export type DbClient = SupabaseClient;
