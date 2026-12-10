import { requireAdmin } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { UsersTable } from "./users-table";
import { toUserRole, type UserRole } from "@/lib/auth/plan";

export const dynamic = "force-dynamic";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  lastSignInAt: string | null;
  lastSeenAt: string | null;
  role: UserRole;
  isActive: boolean;
  logCount: number;
}

export default async function AdminUsersPage() {
  await requireAdmin();
  const client = createAdminClient();

  // 병렬 fetch
  const [authRes, profilesRes] = await Promise.all([
    client.auth.admin.listUsers({ perPage: 1000 }),
    client.from("user_profiles").select("user_id, role, is_active, last_seen_at"),
  ]);

  // 로그 수: 사람마다 정확한 개수를 나란히 센다 (행을 받지 않음).
  // 예전엔 daily_logs 의 user_id 를 전부 받아 셌는데, PostgREST 가 1,000행에서 잘라 숫자가 틀렸다.
  const authUsers = authRes.data?.users ?? [];
  const counts = await Promise.all(
    authUsers.map((u) =>
      client.from("daily_logs").select("*", { count: "exact", head: true }).eq("user_id", u.id)
    )
  );
  const logCountMap: Record<string, number> = {};
  authUsers.forEach((u, i) => {
    logCountMap[u.id] = counts[i].count ?? 0;
  });

  // 프로필 맵
  const profileMap: Record<string, { role: UserRole; is_active: boolean; last_seen_at: string | null }> = {};
  for (const p of (profilesRes.data ?? []) as any[]) {
    profileMap[p.user_id] = {
      role: toUserRole(p.role),
      is_active: p.is_active ?? true,
      last_seen_at: p.last_seen_at ?? null,
    };
  }

  const users: UserRow[] = authUsers.map((u) => ({
    id: u.id,
    email: u.email ?? "",
    name: (u.user_metadata?.full_name as string) ?? "",
    createdAt: u.created_at,
    lastSignInAt: u.last_sign_in_at ?? null,
    lastSeenAt: profileMap[u.id]?.last_seen_at ?? null,
    role: profileMap[u.id]?.role ?? "user",
    isActive: profileMap[u.id]?.is_active ?? true,
    logCount: logCountMap[u.id] ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">유저 관리</h1>
        <p className="text-sm text-muted-foreground mt-1">
          총 {users.length}명
        </p>
      </div>
      <UsersTable users={users} />
    </div>
  );
}
