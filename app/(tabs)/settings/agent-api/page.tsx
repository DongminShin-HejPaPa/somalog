import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { ChevronLeft } from "lucide-react";
import { listApiTokensAction } from "@/app/actions/api-token-actions";
import { AgentApiManager } from "@/components/settings/agent-api-manager";

/**
 * AI 비서 연결 — 내 AI 비서가 하루 기록을 보고·남기고·고치고·지울 수 있게 API 키를 만들고 거둔다.
 *
 * 설정 본 화면에는 링크 한 줄만 둔다 — 키 목록은 이 화면에 들어왔을 때만 읽어
 * 설정 탭 진입 속도에 영향이 없다. 머리글은 바로 그리고 목록만 Suspense 로 기다린다.
 */
async function AgentApiView() {
  const [tokens, h] = await Promise.all([listApiTokensAction(), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");

  return (
    <AgentApiManager
      initialItems={tokens.items}
      loadError={tokens.error ?? null}
      origin={`${proto}://${host}`}
      canCreate={tokens.canCreate}
    />
  );
}

export default function AgentApiPage() {
  return (
    <div className="pb-10">
      <header className="px-4 pt-4 pb-2 flex items-center gap-2">
        <Link
          href="/settings"
          className="p-1 -ml-1 rounded-lg hover:bg-secondary active:bg-secondary/80 transition-colors"
          aria-label="설정으로"
        >
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-lg font-bold">AI 비서 연결</h1>
      </header>
      <Suspense
        fallback={
          <div className="px-4 mt-2 space-y-3 animate-pulse" aria-busy="true">
            <div className="h-4 w-4/5 bg-secondary rounded" />
            <div className="h-4 w-3/5 bg-secondary rounded mb-2" />
            <div className="h-28 bg-secondary rounded-2xl" />
            <div className="h-24 bg-secondary rounded-2xl" />
          </div>
        }
      >
        <AgentApiView />
      </Suspense>
    </div>
  );
}
