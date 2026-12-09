"use server";

import { createClient } from "@/lib/supabase/server";
import { describeAuthError, logAuthError } from "@/lib/utils/auth-error";

export type ForgotState = { error?: string; success?: boolean };

export async function requestPasswordReset(
  _prev: ForgotState,
  formData: FormData
): Promise<ForgotState> {
  const email = (formData.get("email") as string)?.trim();
  if (!email) return { error: "이메일을 입력해주세요." };

  const supabase = await createClient();
  // 우선순위: 수동 설정 URL → Vercel 프로덕션 URL (자동) → Vercel 배포 URL (자동) → localhost
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000");

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    logAuthError("reset-request", error);
    return { error: describeAuthError(error, "reset-request") };
  }
  return { success: true };
}
