/**
 * 공개 페이지(소개·약관·개인정보처리방침·인증 메일)가 함께 쓰는 사이트 정보.
 * 문의처를 바꿀 땐 여기 한 곳만 고치면 된다.
 */

export const SITE_NAME = "Soma Log";

/** 약관·방침의 현재 판 — 가입 동의 기록에 함께 남겨, 판이 바뀌어도 무엇에 동의했는지 알 수 있게 */
export const POLICY_VERSION = "2026-12-10";

/** 개인정보·서비스 문의처 — 실제로 메일을 받는 주소여야 한다 (개인정보 보호법 제30조) */
export const CONTACT_EMAIL = "somalog.help@gmail.com";

/**
 * 인증·재설정 메일 링크가 돌아올 주소 (서버 전용).
 * 우선순위: 수동 설정 → Vercel 프로덕션 도메인(자동) → 이 배포의 주소(자동) → 로컬.
 * Supabase 대시보드 Auth > URL Configuration 의 Redirect URLs 에 이 주소가 있어야 한다.
 */
export function siteOrigin(): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
