/**
 * 요금제(역할) — user_profiles.role.
 * DB 값 premium 을 화면에서는 "Pro" 로 부른다. 관리자는 Pro 기능을 모두 쓴다.
 */
export type UserRole = "admin" | "premium" | "user";

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "관리자",
  premium: "Pro",
  user: "일반",
};

export function toUserRole(role: unknown): UserRole {
  return role === "admin" || role === "premium" ? role : "user";
}

/** AI 비서 연결(API 키 만들기)은 Pro 이상 */
export function canCreateApiKey(role: unknown): boolean {
  const r = toUserRole(role);
  return r === "admin" || r === "premium";
}

export const PLAN_REQUIRED_MESSAGE =
  "Pro 이상 요금제에서만 사용할 수 있습니다. 자세한 내용은 관리자에게 문의해 주세요.";
