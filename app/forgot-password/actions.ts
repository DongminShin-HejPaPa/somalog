"use server";

import { createClient } from "@/lib/supabase/server";
import { describeAuthError, logAuthError } from "@/lib/utils/auth-error";
import { siteOrigin } from "@/lib/site";

export type ForgotState = { error?: string; success?: boolean };

export async function requestPasswordReset(
  _prev: ForgotState,
  formData: FormData
): Promise<ForgotState> {
  const email = (formData.get("email") as string)?.trim();
  if (!email) return { error: "이메일을 입력해주세요." };

  const supabase = await createClient();
  // 메일 템플릿이 기본({{ .ConfirmationURL }})일 때 쓰이는 복귀 주소. token_hash 템플릿이면 /auth/confirm 으로 온다.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteOrigin()}/auth/callback?next=/reset-password`,
  });

  if (error) {
    logAuthError("reset-request", error);
    return { error: describeAuthError(error, "reset-request") };
  }
  return { success: true };
}
