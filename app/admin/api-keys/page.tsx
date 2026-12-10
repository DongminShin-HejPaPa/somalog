import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { canCreateApiKey, ROLE_LABEL, toUserRole, type UserRole } from "@/lib/auth/plan";
import { DeleteKeyButton } from "./delete-key-button";

export const dynamic = "force-dynamic";

type TokenRow = {
  id: string;
  user_id: string;
  name: string;
  token_hint: string;
  created_at: string;
  last_used_at: string | null;
};

function fmt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const k = new Date(d.getTime() + 9 * 3600_000).toISOString();
  return `${k.slice(0, 10).replace(/-/g, ".")} ${k.slice(11, 16)}`;
}

const ROLE_STYLE: Record<UserRole, string> = {
  admin: "bg-rose-100 text-rose-700",
  premium: "bg-violet-100 text-violet-700",
  user: "bg-secondary text-muted-foreground",
};

/**
 * AI 비서 API 키 관리 — 누가 어떤 키를 만들었고 언제 마지막으로 썼는지, 지우기.
 * 키 원문은 어디에도 없다 (sha256 해시 + 끝 4글자만 저장).
 */
export default async function AdminApiKeysPage() {
  await requireAdmin();
  const client = createAdminClient();

  const [tokens, profilesRes, authRes] = await Promise.all([
    fetchAllRows<TokenRow>((from, to) =>
      client
        .from("api_tokens")
        .select("id, user_id, name, token_hint, created_at, last_used_at")
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    client.from("user_profiles").select("user_id, role, display_name"),
    client.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const profiles = new Map(
    ((profilesRes.data ?? []) as { user_id: string; role: string; display_name: string | null }[]).map((p) => [
      p.user_id,
      p,
    ])
  );
  const users = new Map((authRes.data?.users ?? []).map((u) => [u.id, u]));

  const rows = tokens.map((t) => {
    const p = profiles.get(t.user_id);
    const u = users.get(t.user_id);
    const role = toUserRole(p?.role);
    return {
      id: t.id,
      userId: t.user_id,
      keyName: t.name,
      hint: t.token_hint,
      createdAt: t.created_at,
      lastUsedAt: t.last_used_at,
      role,
      email: u?.email ?? "",
      ownerName: (u?.user_metadata?.full_name as string | undefined) ?? p?.display_name ?? "",
      // 키는 남아 있지만 지금 요금제로는 새로 만들 수 없는 계정 (예: Pro 해지)
      planMismatch: !canCreateApiKey(role),
    };
  });

  const owners = new Set(rows.map((r) => r.userId)).size;
  const usedIn7d = rows.filter((r) => r.lastUsedAt && Date.now() - Date.parse(r.lastUsedAt) < 7 * 86400_000).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">API 키 관리</h1>
        <p className="text-sm text-muted-foreground mt-1">
          AI 비서 연결 키 {rows.length}개 · 만든 사람 {owners}명 · 최근 7일 사용 {usedIn7d}개
        </p>
        <p className="text-xs text-muted-foreground mt-1.5">
          키 만들기는 Pro 이상(관리자 포함)만 할 수 있어요. 요금제는{" "}
          <Link href="/admin/users" className="underline underline-offset-2">
            유저 관리
          </Link>
          에서 바꿔요.
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center text-muted-foreground text-sm">
          아직 만들어진 키가 없어요.
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-x-auto shadow-sm">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="border-b border-border bg-secondary/30">
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">사용자</th>
                <th className="text-left px-3 py-3 font-semibold text-muted-foreground">키 이름</th>
                <th className="text-left px-3 py-3 font-semibold text-muted-foreground w-24">끝 4자리</th>
                <th className="text-left px-3 py-3 font-semibold text-muted-foreground w-36">만든 날</th>
                <th className="text-left px-3 py-3 font-semibold text-muted-foreground w-36">마지막 사용</th>
                <th className="w-20" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-b-0 align-middle">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Link href={`/admin/users/${r.userId}`} className="font-medium hover:underline">
                        {r.ownerName || r.email || r.userId.slice(0, 8)}
                      </Link>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${ROLE_STYLE[r.role]}`}>
                        {ROLE_LABEL[r.role]}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{r.email}</p>
                    {r.planMismatch && (
                      <p className="text-[11px] text-amber-700 mt-0.5">요금제가 일반 — 키는 계속 동작해요. 필요하면 지우세요.</p>
                    )}
                  </td>
                  <td className="px-3 py-3">{r.keyName}</td>
                  <td className="px-3 py-3 font-mono text-xs text-muted-foreground">…{r.hint}</td>
                  <td className="px-3 py-3 text-xs tabular-nums">{fmt(r.createdAt)}</td>
                  <td className="px-3 py-3 text-xs tabular-nums">
                    {r.lastUsedAt ? fmt(r.lastUsedAt) : <span className="text-muted-foreground">아직 안 씀</span>}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <DeleteKeyButton id={r.id} label={r.keyName} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
