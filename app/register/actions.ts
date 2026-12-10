"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { describeAuthError, logAuthError } from "@/lib/utils/auth-error";
import { POLICY_VERSION, siteOrigin } from "@/lib/site";

const NAME_MAX = 20;

export type RegisterState = {
  error: string | null;
  fields?: {
    name: string;
    email: string;
  };
};

export async function signup(
  prevState: RegisterState,
  formData: FormData
): Promise<RegisterState> {
  const name = ((formData.get("name") as string) ?? "").trim().slice(0, NAME_MAX);
  const email = ((formData.get("email") as string) ?? "").trim();
  const password = (formData.get("password") as string) ?? "";
  const passwordConfirm = (formData.get("passwordConfirm") as string) ?? "";
  const agreed = ["agreeAge", "agreeTerms", "agreePrivacy", "agreeHealth"].every(
    (k) => formData.get(k) === "on"
  );

  const savedFields = { name, email };

  if (!name) return { error: "앱에서 부를 이름을 입력해주세요.", fields: savedFields };
  if (!agreed) {
    return { error: "필수 항목에 모두 동의해야 가입할 수 있어요.", fields: savedFields };
  }
  if (password.length < 8) {
    return { error: "비밀번호는 8자 이상이어야 합니다.", fields: savedFields };
  }
  if (password !== passwordConfirm) {
    return { error: "비밀번호가 일치하지 않습니다.", fields: savedFields };
  }

  const agreedAt = new Date().toISOString();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // 기본 메일 템플릿({{ .ConfirmationURL }})일 때 인증 후 돌아올 곳. token_hash 템플릿이면 /auth/confirm.
      emailRedirectTo: `${siteOrigin()}/auth/callback?next=/onboarding`,
      data: {
        full_name: name,
        // 동의 기록 (필수 4종 — 만 14세 이상, 이용약관, 개인정보 수집·이용, 건강정보 처리)
        consents: { version: POLICY_VERSION, agreed_at: agreedAt, age14: true, terms: true, privacy: true, health: true },
      },
    },
  });

  if (error) {
    logAuthError("signup", error);
    return { error: describeAuthError(error, "signup"), fields: savedFields };
  }

  // 이메일 인증을 끈 프로젝트면 가입과 동시에 세션이 생긴다 — 바로 첫 설정으로
  if (data.session) redirect("/onboarding");

  redirect("/register/check-email?email=" + encodeURIComponent(email));
}

export type ResendState = { ok?: boolean; error?: string };

/** 인증 메일 다시 보내기 (가입 후 메일이 안 왔을 때, 인증 전 로그인 시도 때) */
export async function resendSignupEmail(_prev: ResendState, formData: FormData): Promise<ResendState> {
  const email = ((formData.get("email") as string) ?? "").trim();
  if (!email) return { error: "이메일 주소가 없어요. 가입 화면에서 다시 시작해주세요." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${siteOrigin()}/auth/callback?next=/onboarding` },
  });
  if (error) {
    logAuthError("signup", error);
    // 같은 주소로 1분 안에 다시 요청하면 Supabase 가 막는다
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      return { error: "방금 보냈어요. 1분쯤 뒤에 다시 시도해주세요." };
    }
    return { error: describeAuthError(error, "signup") };
  }
  return { ok: true };
}
