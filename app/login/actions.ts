"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { describeAuthError, logAuthError } from "@/lib/utils/auth-error";

export async function login(formData: FormData) {
  const supabase = await createClient();

  const data = {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };

  const { error } = await supabase.auth.signInWithPassword(data);

  if (error) {
    if (error.code !== "invalid_credentials") logAuthError("login", error);
    const params = new URLSearchParams({
      error: describeAuthError(error, "login"),
      email: data.email,
    });
    // 인증 전 로그인 — 화면에서 인증 메일을 다시 받을 수 있게
    if (error.code === "email_not_confirmed") params.set("unconfirmed", "1");
    redirect("/login?" + params.toString());
  }

  // 온보딩 완료 여부 확인 → 미완료 시 온보딩으로 이동
  const { data: settingsRow } = await supabase
    .from("settings")
    .select("onboarding_complete")
    .single();

  revalidatePath("/", "layout");

  if (!settingsRow?.onboarding_complete) {
    redirect("/onboarding");
  }

  redirect("/home");
}
