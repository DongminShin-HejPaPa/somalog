import Link from "next/link";
import { SITE_NAME } from "@/lib/site";

/**
 * 이용약관·개인정보처리방침 공용 틀. 로그인 전(가입 화면의 '보기')에도 열리므로
 * 뒤로 가기 대신 소개 페이지(/)로 가는 워드마크를 둔다 — 로그인 상태면 / 가 앱으로 보낸다.
 */
export function LegalPage({
  title,
  effectiveDate,
  intro,
  children,
}: {
  title: string;
  effectiveDate: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background break-keep">
      <header className="sticky top-0 bg-background/95 backdrop-blur border-b border-border z-10">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="text-[15px] font-bold tracking-tight text-navy">
            {SITE_NAME}
          </Link>
          <nav className="flex gap-3 text-xs text-muted-foreground">
            <Link href="/terms" className="hover:text-navy">
              이용약관
            </Link>
            <Link href="/privacy" className="hover:text-navy">
              개인정보처리방침
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-xs text-muted-foreground mt-1.5 mb-6">시행일: {effectiveDate}</p>
        {intro && <div className="text-sm text-muted-foreground leading-relaxed mb-8">{intro}</div>}
        <div className="space-y-8">{children}</div>
      </main>
    </div>
  );
}

export function LegalSection({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="text-sm font-bold mb-2.5">{title}</h2>
      <div className="text-sm text-muted-foreground leading-relaxed space-y-2.5">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5 marker:text-border">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

export function LegalTable({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="w-full min-w-[520px] text-xs border border-border">
        <thead className="bg-secondary text-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} className="text-left align-top px-3 py-2 font-semibold border-b border-border">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-border last:border-b-0 align-top">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
