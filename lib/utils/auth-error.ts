/**
 * Supabase 인증 오류 → 화면 문구.
 *
 * 예전엔 각 액션이 오류를 "다시 시도해주세요" 한 줄로 바꿔 버려, 실제 원인(메일 발송 한도, 인증 서버
 * 연결 실패, 메일 서버 거부 등)을 사용자도 운영자도 알 수 없었다. 원인별 문구를 주고, 원인을 특정할 수
 * 없는 경우엔 오류 코드를 끝에 붙여 서버 로그(logAuthError)와 맞춰 볼 수 있게 한다.
 */

export type AuthErrorLike = { message?: string; code?: string; status?: number; name?: string } | null | undefined;
export type AuthAction = "login" | "signup" | "reset-request" | "reset-update";

const FALLBACK: Record<AuthAction, string> = {
  login: "로그인 중 오류가 발생했습니다.",
  signup: "회원가입 중 오류가 발생했습니다.",
  "reset-request": "재설정 메일을 보내지 못했어요.",
  "reset-update": "비밀번호를 바꾸지 못했어요.",
};

function has(message: string, ...needles: string[]): boolean {
  const m = message.toLowerCase();
  return needles.some((n) => m.includes(n.toLowerCase()));
}

export function describeAuthError(err: AuthErrorLike, action: AuthAction): string {
  const message = err?.message ?? "";
  const code = err?.code ?? "";
  const status = err?.status ?? 0;

  // 발송 한도 — Supabase 기본 메일 서버는 시간당 몇 통만 보낸다
  if (code === "over_email_send_rate_limit" || has(message, "email rate limit")) {
    return "메일 발송 한도를 넘었어요. 1시간쯤 뒤에 다시 시도해주세요.";
  }
  if (code === "over_request_rate_limit" || status === 429 || has(message, "too many requests", "rate limit")) {
    return "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.";
  }
  if (code === "email_address_not_authorized") {
    return "이 주소로는 아직 메일을 보낼 수 없어요. 메일 발송(SMTP) 설정이 필요합니다. (email_address_not_authorized)";
  }
  if (code === "email_address_invalid") return "이메일 주소를 다시 확인해주세요.";

  if (code === "invalid_credentials" || has(message, "invalid login credentials")) {
    return "이메일 또는 비밀번호가 올바르지 않습니다.";
  }
  if (code === "email_not_confirmed" || has(message, "email not confirmed")) {
    return "이메일 인증이 완료되지 않았습니다. 가입 시 받은 인증 메일을 확인해주세요.";
  }
  if (code === "user_not_found" || has(message, "user not found")) return "등록되지 않은 이메일입니다.";
  if (code === "user_already_exists" || code === "email_exists" || has(message, "already registered")) {
    return "이미 가입된 이메일입니다.";
  }
  if (code === "same_password") return "지금 쓰는 비밀번호와 다른 비밀번호를 입력해주세요.";
  if (code === "weak_password" || has(message, "password should be")) {
    return "비밀번호는 8자 이상이어야 합니다.";
  }
  if (code === "session_not_found" || code === "flow_state_not_found" || code === "flow_state_expired") {
    return "재설정 링크가 만료됐어요. 비밀번호 찾기를 다시 해주세요.";
  }

  // 메일 서버가 발송을 거부 (SMTP 설정 오류 등) — GoTrue 가 500 + 이 문구로 돌려준다
  if (has(message, "error sending")) {
    return `메일 서버가 발송에 실패했어요. 잠시 후 다시 시도해주세요. (${code || "smtp"})`;
  }
  // 인증 서버에 못 닿음 — 네트워크, 프로젝트 일시 중지, 장애
  if (err?.name === "AuthRetryableFetchError" || err?.status === 0 || status >= 500 || has(message, "fetch failed")) {
    return `인증 서버에 연결하지 못했어요. 잠시 후 다시 시도해주세요. (${code || status || "network"})`;
  }
  return `${FALLBACK[action]} 다시 시도해주세요.${code || status ? ` (${code || status})` : ""}`;
}

/** 서버 로그용. 이메일 등 개인 정보는 남기지 않는다. */
export function logAuthError(action: AuthAction, err: AuthErrorLike): void {
  console.error(`[auth:${action}]`, { name: err?.name, status: err?.status, code: err?.code, message: err?.message });
}
