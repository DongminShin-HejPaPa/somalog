// CI 일회용 테스트 계정(e2e-ci-…@example.com) 정리.
// 테스트가 시간 초과·취소로 끊기면 global-teardown 이 돌지 않아 계정이 남는다. 이 스크립트는 그런 계정을 모두 지운다.
// 실제 사용자는 이 형식의 주소를 쓸 수 없다(example.com 은 메일을 받을 수 없는 예약 도메인).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log("Supabase 설정이 없어 정리를 건너뜀");
  process.exit(0);
}

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const PATTERN = /^e2e-ci-[\w-]+@example\.com$/;

let removed = 0;
for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) {
    console.error("사용자 목록 실패:", error.message);
    process.exit(0);
  }
  for (const u of data.users) {
    if (u.email && PATTERN.test(u.email)) {
      const { error: delError } = await admin.auth.admin.deleteUser(u.id);
      if (delError) console.error("삭제 실패:", u.email, delError.message);
      else removed++;
    }
  }
  if (data.users.length < 1000) break;
}
console.log(`일회용 테스트 계정 ${removed}개 정리`);
