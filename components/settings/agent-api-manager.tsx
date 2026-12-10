"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Copy, KeyRound, Plus, ShieldAlert, Trash2 } from "lucide-react";
import {
  createApiTokenAction,
  deleteApiTokenAction,
  type ApiTokenItem,
} from "@/app/actions/api-token-actions";
import { cn } from "@/lib/utils";
import { PLAN_REQUIRED_MESSAGE } from "@/lib/auth/plan";

function dateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const [y, m, day] = d
    .toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" })
    .split("-");
  return `${y}.${m}.${day}`;
}

function usedLabel(iso: string | null): string {
  if (!iso) return "아직 안 씀";
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return "";
  const min = Math.floor(diff / 60_000);
  if (min < 2) return "방금 씀";
  if (min < 60) return `${min}분 전 씀`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전 씀`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}일 전 씀`;
  return `${dateLabel(iso)} 마지막 사용`;
}

/** 비서 대화창에 그대로 붙여 넣으면 바로 쓸 수 있는 안내 */
function agentBrief(origin: string, token: string): string {
  return [
    "소마로그(다이어트 기록 앱) API를 연결해 줘.",
    `- API 명세(OpenAPI): ${origin}/api/v1/openapi.json`,
    `- 모든 요청 헤더: Authorization: Bearer ${token}`,
    `- 날짜는 한국 날짜 기준이야. 처음에 GET ${origin}/api/v1/me 로 오늘 날짜와 내 목표를 확인해 줘.`,
    "- 기록을 지우거나, 마감한 날을 다시 열기 전에는 나에게 먼저 물어봐 줘.",
  ].join("\n");
}

/** 복사 버튼 — 누른 버튼에만 잠깐 "복사했어요" 를 띄운다 */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = (key: string, text: string) => {
    const done = (ok: boolean) => {
      setFailed(!ok);
      setCopied(ok ? key : null);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { setCopied(null); setFailed(false); }, ok ? 1800 : 3000);
    };
    if (!navigator.clipboard) return done(false);
    navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
  };
  return { copied, failed, copy };
}

/** 요금제 안내 — Pro 미만 계정이 키를 만들려 할 때 */
function PlanRequiredDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 px-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="plan-required-title"
        aria-describedby="plan-required-desc"
        data-testid="agent-api-plan-dialog"
        className="w-full max-w-[320px] rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p id="plan-required-title" className="text-[15px] font-bold">
          Pro 요금제 기능이에요
        </p>
        <p id="plan-required-desc" className="mt-2 text-sm leading-relaxed text-muted-foreground break-keep">
          {PLAN_REQUIRED_MESSAGE}
        </p>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="mt-5 h-11 w-full rounded-xl bg-navy text-sm font-semibold text-white active:scale-[0.98] transition"
        >
          확인
        </button>
      </div>
    </div>
  );
}

export function AgentApiManager({
  initialItems,
  loadError,
  origin,
  canCreate,
}: {
  initialItems: ApiTokenItem[];
  loadError: string | null;
  origin: string;
  /** 키를 만들 수 있는 요금제(Pro 이상)인지 — 아니면 만들기를 누를 때 안내만 띄운다 */
  canCreate: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<{ id: string; name: string; token: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { copied, failed, copy } = useCopy();
  const [planDialog, setPlanDialog] = useState(false);

  const create = () => {
    if (pending) return;
    setError(null);
    if (!canCreate) {
      setPlanDialog(true);
      return;
    }
    startTransition(async () => {
      let res: Awaited<ReturnType<typeof createApiTokenAction>>;
      try {
        res = await createApiTokenAction(name);
      } catch {
        res = {};
      }
      if (res.planRequired) {
        setPlanDialog(true);
        return;
      }
      if (!res.token || !res.item) {
        setError(res.error ?? "키를 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }
      const item = res.item;
      setItems((list) => [item, ...list]);
      setFresh({ id: item.id, name: item.name, token: res.token });
      setName("");
    });
  };

  const remove = (item: ApiTokenItem) => {
    if (!confirm(`'${item.name}' 키를 지울까요?\n이 키를 쓰는 비서는 바로 기록에 접근할 수 없게 돼요.`)) return;
    const prev = items;
    setError(null);
    setItems((list) => list.filter((i) => i.id !== item.id));
    if (fresh?.id === item.id) setFresh(null);

    deleteApiTokenAction(item.id)
      .then((res) => {
        if (res.ok) return;
        setItems(prev);
        setError(res.error ?? "지우지 못했어요.");
      })
      .catch(() => {
        setItems(prev);
        setError("지우지 못했어요. 잠시 후 다시 시도해 주세요.");
      });
  };

  return (
    <div className="px-4 mt-1 space-y-5">
      {planDialog && <PlanRequiredDialog onClose={() => setPlanDialog(false)} />}
      <p className="text-[13px] text-muted-foreground leading-relaxed">
        ChatGPT·Claude 같은 내 AI 비서에게 키를 건네면, 대화로 하루 기록을 남기고 고칠 수 있어요.
        비서가 남긴 기록도 앱에서 입력한 것과 똑같이 코치 피드백과 그래프에 반영돼요.
      </p>
      <p className="text-xs text-muted-foreground leading-relaxed rounded-xl bg-secondary px-3 py-2.5">
        키를 받은 비서는 그 회사의 서버에서 내 기록을 읽고 고치고 지울 수 있어요. 직접 쓰는 비서에만 건네고,
        더 이상 쓰지 않으면 아래 목록에서 지워 주세요. 지운 키는 바로 막혀요.
      </p>

      {/* 방금 만든 키 — 원문은 지금 한 번만 */}
      {fresh && (
        <section className="rounded-2xl border border-navy/20 bg-navy/[0.04] p-4 space-y-3">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-navy shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-bold">‘{fresh.name}’ 키를 만들었어요</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                이 키는 지금만 볼 수 있어요. 화면을 벗어나기 전에 복사해 비서에게 건네 주세요.
              </p>
            </div>
          </div>

          <code className="block bg-white border border-border rounded-xl px-3 py-2.5 text-xs leading-snug font-mono break-all select-all">
            {fresh.token}
          </code>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => copy("brief", agentBrief(origin, fresh.token))}
              className="flex-1 h-11 rounded-xl bg-navy text-white text-sm font-semibold hover:bg-navy/90 active:scale-[0.98] transition flex items-center justify-center gap-1.5"
            >
              {copied === "brief" ? <><Check className="w-4 h-4" />복사했어요</> : "비서에게 줄 안내 복사"}
            </button>
            <button
              type="button"
              onClick={() => copy("token", fresh.token)}
              className="h-11 px-3.5 rounded-xl border border-border bg-white text-sm font-semibold text-foreground/80 flex items-center gap-1.5 active:bg-secondary transition-colors"
            >
              {copied === "token" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              키만
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            ‘비서에게 줄 안내’에는 키와 함께 API 주소, 쓰는 법이 들어 있어요. 비서 대화창에 그대로 붙여 넣으면 돼요.
          </p>
        </section>
      )}

      {failed && (
        <p role="alert" className="text-xs text-coral">
          복사하지 못했어요. 길게 눌러 직접 복사해 주세요.
        </p>
      )}

      {/* 새 키 */}
      <section>
        <label htmlFor="agent-key-name" className="block text-sm font-bold mb-2.5">
          새 키 만들기
        </label>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <input
            id="agent-key-name"
            data-testid="agent-api-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="어디에 쓸 키인가요? 예) 내 비서"
            enterKeyHint="done"
            autoComplete="off"
            className="flex-1 min-w-0 h-11 text-sm border border-border rounded-xl px-3 bg-white focus:outline-none focus:ring-2 focus:ring-navy/30 focus:border-navy/40"
          />
          <button
            type="submit"
            disabled={pending}
            data-testid="agent-api-create"
            className="shrink-0 h-11 px-4 rounded-xl bg-navy text-white text-sm font-semibold flex items-center gap-1 hover:bg-navy/90 active:scale-95 transition disabled:opacity-50"
          >
            {pending ? (
              <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            만들기
          </button>
        </form>
        <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed">
          비서마다 따로 만들어 두면 하나만 골라 끊을 수 있어요.
        </p>
        {error && (
          <p role="alert" className="text-xs text-coral mt-2">
            {error}
          </p>
        )}
      </section>

      {/* 내 키 */}
      <section>
        <div className="flex items-baseline justify-between mb-1">
          <h2 className="text-sm font-bold">내 키</h2>
          {items.length > 0 && <span className="text-xs text-muted-foreground">{items.length}개</span>}
        </div>

        {loadError && items.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">{loadError}</p>
        ) : items.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">아직 만든 키가 없어요.</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <KeyRound className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{item.name}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                    <span className="font-mono">slk_…{item.hint}</span>
                    {" · "}
                    {dateLabel(item.createdAt)} 만듦{" · "}
                    {usedLabel(item.lastUsedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  className="shrink-0 p-2 -mr-2 rounded-lg text-muted-foreground/60 hover:text-coral active:bg-secondary transition-colors"
                  aria-label={`${item.name} 키 지우기`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 개발자용 연결 정보 */}
      <section className="rounded-2xl bg-secondary/60 p-4 space-y-3">
        <h2 className="text-sm font-bold">연결 정보</h2>
        <div className="space-y-2">
          {[
            { key: "base", label: "API 주소", value: `${origin}/api/v1` },
            { key: "spec", label: "명세 (OpenAPI)", value: `${origin}/api/v1/openapi.json` },
          ].map((row) => (
            <div key={row.key} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-muted-foreground">{row.label}</p>
                <p className="text-xs font-mono truncate">{row.value}</p>
              </div>
              <button
                type="button"
                onClick={() => copy(row.key, row.value)}
                className={cn(
                  "shrink-0 p-2 -mr-2 rounded-lg active:bg-white transition-colors",
                  copied === row.key ? "text-success" : "text-muted-foreground"
                )}
                aria-label={`${row.label} 복사`}
              >
                {copied === row.key ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          ))}
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px] leading-relaxed border-t border-border pt-3">
          {[
            ["GET", "/me", "오늘 날짜·목표"],
            ["GET", "/daily-logs", "목록 (?from=&to=)"],
            ["GET", "/daily-logs/{날짜}", "하루 보기"],
            ["PATCH", "/daily-logs/{날짜}", "기록·고치기"],
            ["DELETE", "/daily-logs/{날짜}", "지우기"],
            ["POST", "/daily-logs/{날짜}/close", "마감"],
            ["POST", "/daily-logs/{날짜}/reopen", "다시 열기"],
          ].map(([method, path, desc]) => (
            <div key={method + path} className="contents">
              <dt className="font-mono font-semibold text-muted-foreground">{method}</dt>
              <dd className="text-foreground/80">
                <span className="font-mono">{path}</span>{" "}
                <span className="text-muted-foreground">— {desc}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="text-[11px] text-muted-foreground leading-relaxed">
        키가 다른 사람에게 보였거나 어디 두었는지 모르겠다면, 바로 지우고 새로 만들어 주세요. 지운 키는 그 즉시 막혀요.
      </p>
    </div>
  );
}
