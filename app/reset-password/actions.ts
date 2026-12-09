"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { describeAuthError, logAuthError } from "@/lib/utils/auth-error";

export type ResetState = { error?: string };

export async function resetPassword(
  _prev: ResetState,
  formData: FormData
): Promise<ResetState> {
  const password = formData.get("password") as string;
  const passwordConfirm = formData.get("passwordConfirm") as string;

  if (password !== passwordConfirm) {
    return { error: "비밀번호가 일치하지 않습니다." };
  }
  if (password.length < 8) {
    return { error: "비밀번호는 8자 이상이어야 합니다." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    logAuthError("reset-update", error);
    // 세션 없음 = 재설정 링크로 들어오지 않았거나 만료
    if (error.name === "AuthSessionMissingError") {
      return { error: "재설정 링크가 만료됐어요. 비밀번호 찾기를 다시 해주세요." };
    }
    return { error: describeAuthError(error, "reset-update") };
  }

  redirect("/login?message=" + encodeURIComponent("비밀번호가 변경되었습니다. 새 비밀번호로 로그인해주세요."));
}
