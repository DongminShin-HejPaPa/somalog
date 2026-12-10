"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // 이 기기의 사본(localStorage·서비스 워커 화면 캐시)은 호출하는 쪽이 먼저 지운다
  // (settings-form → lib/utils/local-data.ts wipeLocalUserData). 서버 액션은 접근할 수 없다.
  redirect("/login");
}

/** 현재 로그인한 사용자의 계정을 완전히 삭제합니다 (복구 불가) */
export async function deleteAccount(): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "로그인이 필요합니다." };

  // service_role 클라이언트가 없으므로 RPC를 통해 삭제
  // Supabase auth.users 삭제 → ON DELETE CASCADE로 모든 테이블 데이터 자동 삭제
  const { error } = await supabase.rpc("delete_user");
  if (error) {
    console.error("계정 삭제 오류:", error);
    return { error: "계정 삭제 중 오류가 발생했습니다. 다시 시도해주세요." };
  }

  // 이 기기의 사본은 호출하는 클라이언트 컴포넌트가 wipeLocalUserData() 로 먼저 지운다.
  redirect("/login");
}
