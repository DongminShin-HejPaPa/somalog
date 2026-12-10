-- ════════════════════════════════════════════════════
-- 공개 전 보안 점검 (2026-12-10) — Supabase Security/Performance Advisor 경고 정리
-- ════════════════════════════════════════════════════
--
-- 1) RLS 정책: 동작(본인 행만)은 그대로 두고
--    · 로그인 사용자(authenticated)에게만 적용 — 비로그인(anon) 요청은 정책 평가 전에 막힌다
--    · auth.uid() → (select auth.uid()) — 행마다 다시 계산하지 않고 쿼리당 한 번 (auth_rls_initplan)
--    · UPDATE 에 WITH CHECK 를 명시 — 내 행의 user_id 를 남의 것으로 바꿀 수 없음을 분명히
--    ALTER POLICY 로 바꿔, 정책이 비는 순간이 없다(DROP/CREATE 아님).
-- 2) SECURITY DEFINER 함수를 비로그인/일반 사용자가 /rest/v1/rpc 로 부를 수 없게 (트리거 전용 함수)
-- 3) 함수 search_path 고정 (function_search_path_mutable)
-- 4) 모든 사용자에게 보이는 공지 댓글의 길이 제한 — 앱을 거치지 않고 REST 로 직접 넣어도 막히도록
--
-- 적용: Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 안전하다.

-- ── 1) RLS 정책 ─────────────────────────────────────
ALTER POLICY "settings: 본인만 조회" ON public.settings TO authenticated USING ((select auth.uid()) = user_id);
ALTER POLICY "settings: 본인만 삽입" ON public.settings TO authenticated WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "settings: 본인만 수정" ON public.settings TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "settings: 본인만 삭제" ON public.settings TO authenticated USING ((select auth.uid()) = user_id);

ALTER POLICY "daily_logs: 본인만 조회" ON public.daily_logs TO authenticated USING ((select auth.uid()) = user_id);
ALTER POLICY "daily_logs: 본인만 삽입" ON public.daily_logs TO authenticated WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "daily_logs: 본인만 수정" ON public.daily_logs TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "daily_logs: 본인만 삭제" ON public.daily_logs TO authenticated USING ((select auth.uid()) = user_id);

ALTER POLICY "weekly_logs: 본인만 조회" ON public.weekly_logs TO authenticated USING ((select auth.uid()) = user_id);
ALTER POLICY "weekly_logs: 본인만 삽입" ON public.weekly_logs TO authenticated WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "weekly_logs: 본인만 수정" ON public.weekly_logs TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "weekly_logs: 본인만 삭제" ON public.weekly_logs TO authenticated USING ((select auth.uid()) = user_id);

ALTER POLICY "achievements: 본인만 조회" ON public.achievements TO authenticated USING ((select auth.uid()) = user_id);
ALTER POLICY "achievements: 본인만 삽입" ON public.achievements TO authenticated WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "achievements: 본인만 수정" ON public.achievements TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "achievements: 본인만 삭제" ON public.achievements TO authenticated USING ((select auth.uid()) = user_id);

ALTER POLICY "diet_chapters: 본인만 조회" ON public.diet_chapters TO authenticated USING ((select auth.uid()) = user_id);
ALTER POLICY "diet_chapters: 본인만 삽입" ON public.diet_chapters TO authenticated WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "diet_chapters: 본인만 수정" ON public.diet_chapters TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "diet_chapters: 본인만 삭제" ON public.diet_chapters TO authenticated USING ((select auth.uid()) = user_id);

ALTER POLICY "notice_comments: 인증 사용자 조회" ON public.notice_comments TO authenticated USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "notice_comments: 본인만 삽입" ON public.notice_comments TO authenticated WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "notice_comments: 본인만 수정" ON public.notice_comments TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "notice_comments: 본인만 삭제" ON public.notice_comments TO authenticated USING ((select auth.uid()) = user_id);

ALTER POLICY "notices: 인증 사용자 조회" ON public.notices TO authenticated USING ((select auth.uid()) IS NOT NULL);

ALTER POLICY "user_profiles: 본인 조회" ON public.user_profiles TO authenticated USING ((select auth.uid()) = user_id);
ALTER POLICY "ai_usage_logs: 본인 조회" ON public.ai_usage_logs TO authenticated USING ((select auth.uid()) = user_id);

-- ── 2) SECURITY DEFINER 함수 실행 권한 ──────────────────
-- 가입 트리거 전용 — 트리거는 권한과 무관하게 돈다. RPC 로 직접 부를 이유가 없다.
REVOKE EXECUTE ON FUNCTION public.create_user_profile_on_signup() FROM PUBLIC, anon, authenticated;
-- 회원 탈퇴 — 로그인한 본인만 (함수 안에서도 auth.uid() 로 본인만 지운다)
REVOKE EXECUTE ON FUNCTION public.delete_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_user() TO authenticated;
-- Supabase 의 '새 테이블 RLS 자동 켜기' 이벤트 트리거 함수 — 직접 호출 불필요
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable'
  ) THEN
    REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- ── 3) 함수 search_path 고정 ───────────────────────────
-- 두 함수 모두 스키마를 명시하거나(pg_catalog 의 NOW() 등) 기본 제공 함수만 쓴다.
ALTER FUNCTION public.update_updated_at() SET search_path = '';
ALTER FUNCTION public.create_user_profile_on_signup() SET search_path = '';

-- ── 4) 공지 댓글 길이 (앱: lib/services/notice-service.ts 와 같은 값) ──
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notice_comments_name_len') THEN
    ALTER TABLE public.notice_comments
      ADD CONSTRAINT notice_comments_name_len CHECK (char_length(name) <= 20);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notice_comments_content_len') THEN
    ALTER TABLE public.notice_comments
      ADD CONSTRAINT notice_comments_content_len CHECK (char_length(content) BETWEEN 1 AND 1000);
  END IF;
END $$;

-- ── 5) AI 이용 기록 180일 보존 (개인정보처리방침 4번) ──────────
-- 20260623000000 이 프로덕션에 적용되지 않아 함수·스케줄이 없었다 — 여기서 다시 만든다.
CREATE OR REPLACE FUNCTION public.purge_old_ai_usage_logs(retention_days integer DEFAULT 180)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  deleted integer;
BEGIN
  DELETE FROM public.ai_usage_logs
  WHERE created_at < NOW() - make_interval(days => retention_days);
  GET DIAGNOSTICS deleted = ROW_COUNT;
  RETURN deleted;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.purge_old_ai_usage_logs(integer) FROM PUBLIC, anon, authenticated;

-- pg_cron 으로 매일 03:30(UTC) 정리. 켤 수 없는 환경이면 알림만 남기고 넘어간다
-- (그때는 대시보드 Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 다시 실행).
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron 을 켜지 못했습니다: %', SQLERRM;
  END;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-ai-usage-logs') THEN
      PERFORM cron.schedule(
        'purge-ai-usage-logs',
        '30 3 * * *',
        $cron$ SELECT public.purge_old_ai_usage_logs(180); $cron$
      );
    END IF;
  END IF;
END $$;

-- 지금 쌓여 있는 180일 초과분도 한 번 정리
SELECT public.purge_old_ai_usage_logs(180);
