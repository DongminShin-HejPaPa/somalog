-- ════════════════════════════════════════════════════
-- AI 비서(에이전트)용 API 키 (개인 액세스 토큰)
-- ════════════════════════════════════════════════════
--
-- 왜 필요한가
--   앱 로그인은 쿠키 세션이라, 사람 없이 도는 AI 비서는 들어올 수 없다.
--   설정 > AI 비서 연결 에서 키를 만들어 비서에게 건네면,
--   비서는 `Authorization: Bearer slk_...` 한 줄로 /api/v1/* 를 부른다.
--
-- 지키는 것
--   · 원문 키는 저장하지 않는다 — sha256 해시만 남는다. 원문은 만든 순간 한 번만 보여준다.
--     (키 자체가 256비트 난수라 느린 해시가 필요 없다 — 해시로 바로 찾아 한 번에 확인)
--   · 키는 만든 사람 한 명의 기록에만 닿는다. 서버가 모든 쿼리를 그 사람의 user_id 로 좁힌다.
--   · user_profiles 를 참조한다 — 키 확인과 계정 정지(is_active) 확인을 한 쿼리로 묶기 위해.
--     회원 탈퇴(auth.users 삭제) → user_profiles → api_tokens 순으로 함께 지워진다.
--   · 정책을 하나도 두지 않는다 — anon/authenticated 로는 읽을 수도 쓸 수도 없고,
--     서버가 사용자를 먼저 확인한 뒤 서비스 롤로만 다룬다.

CREATE TABLE IF NOT EXISTS public.api_tokens (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES public.user_profiles(user_id) ON DELETE CASCADE,
  name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  token_hash   TEXT NOT NULL UNIQUE,          -- sha256(원문) hex
  token_hint   TEXT NOT NULL,                 -- 원문 끝 4글자 — 목록에서 어느 키인지 알아보는 용도
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS api_tokens_user_idx ON public.api_tokens (user_id, created_at DESC);

ALTER TABLE public.api_tokens ENABLE ROW LEVEL SECURITY;
-- (정책 없음: 서비스 롤 전용)
