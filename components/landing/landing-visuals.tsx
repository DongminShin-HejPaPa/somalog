/**
 * 소개 페이지(/)의 화면 조각들 — 실제 앱 화면(홈 진행 카드·코치 피드백·하루평가·그래프)을
 * 같은 색과 모양으로 옮겨 그린 정적 마크업이다. 클라이언트 JS 없음.
 * 수치는 데모 데이터(lib/mock-data-new.ts)의 인물과 맞춘다: 시작 70.0kg → 목표 59.0kg, 지금 64.0kg.
 */

import { MessageCircle } from "lucide-react";

const START = 70.0;
const TARGET = 59.0;
const NOW = 64.0;

/** 홈 탭 진행 카드 (components/home/diet-progress-banner.tsx 와 같은 모양) */
export function ProgressCardMock() {
  const progress = ((START - NOW) / (START - TARGET)) * 100;
  return (
    <div className="p-4 rounded-xl bg-navy-light/50 border border-navy/10">
      <div className="flex items-baseline gap-1.5 mb-2">
        <span className="text-lg font-bold">오늘</span>
        <span className="text-sm text-muted-foreground">D+97</span>
      </div>
      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-2xl font-bold tabular-nums">{NOW.toFixed(1)} kg</span>
        <span className="text-sm font-medium text-success tabular-nums">−{(START - NOW).toFixed(1)} kg</span>
      </div>
      <p className="text-sm text-muted-foreground mb-3">목표까지 {(NOW - TARGET).toFixed(1)} kg</p>
      <div className="w-full h-2.5 bg-white/70 rounded-full overflow-hidden">
        <div className="h-full rounded-full bg-navy" style={{ width: `${progress.toFixed(1)}%` }} />
      </div>
      <p className="text-xs text-muted-foreground mt-1 text-right tabular-nums">{progress.toFixed(1)}% 달성</p>
    </div>
  );
}

/** 입력 직후 코치 한마디 (입력 탭 피드백 영역과 같은 모양) */
export function CoachBubble({ children, label = "Soma" }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="w-8 h-8 rounded-full bg-navy flex items-center justify-center shrink-0">
        <MessageCircle className="w-4 h-4 text-white" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-navy mb-1">{label}</p>
        <p className="bg-secondary rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground">
          {children}
        </p>
      </div>
    </div>
  );
}

/** 하루 마감 후 하루평가 카드 (components/home/coach-one-liner.tsx 와 같은 모양) */
export function DailySummaryMock() {
  return (
    <div className="p-4 bg-secondary/60 rounded-xl border border-border">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 rounded-full bg-navy flex items-center justify-center shrink-0">
          <MessageCircle className="w-4 h-4 text-white" aria-hidden />
        </div>
        <span className="text-sm font-semibold">Soma의 하루평가</span>
        <span className="text-xs text-muted-foreground bg-white px-1.5 py-0.5 rounded">역대 최저</span>
      </div>
      <p className="text-[13px] leading-relaxed text-foreground">
        64.0kg, 역대 최저 다시 썼어. 운동·식단·수분 셋 다 챙긴 날이야. 주말마다 오르던 패턴만 끊으면 63kg대
        진입은 시간문제야. 오늘 저녁처럼만 마무리하자.
      </p>
    </div>
  );
}

/** 자유 입력 → 항목별로 나눠 담기 */
export function ParseMock() {
  const chips: [string, string][] = [
    ["체중", "64.2 kg"],
    ["점심", "닭가슴살 샐러드"],
    ["수분", "1.0 L"],
    ["운동", "안 함"],
  ];
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-border bg-white px-3.5 py-3 text-[13px] text-foreground">
        체중 64.2 점심은 닭가슴살 샐러드 물 1리터 마심 운동은 못함 ㅠ
      </div>
      <div className="flex flex-wrap gap-1.5">
        {chips.map(([k, v]) => (
          <span key={k} className="inline-flex items-center gap-1 rounded-full bg-navy/[0.07] px-2.5 py-1 text-xs">
            <span className="text-muted-foreground">{k}</span>
            <span className="font-semibold text-navy">{v}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// 4주치 아침 체중 — 주말마다 살짝 오르고 평일에 내려오는, 실제 기록 같은 모양
const WEIGHTS = [
  66.8, 66.5, 66.6, 66.2, 66.0, 66.4, 66.9, 66.3, 65.9, 65.8, 65.6, 65.4, 65.9, 66.1, 65.5, 65.2, 65.1, 64.9,
  64.8, 65.3, 65.4, 64.9, 64.6, 64.5, 64.3, 64.2, 64.6, 64.0,
];

/** 그래프 탭 — 매일 체중(점) · 3일 평균(선) · 추세(점선) */
export function TrendChartMock() {
  const W = 320;
  const H = 150;
  const PAD = { l: 30, r: 12, t: 12, b: 20 };
  const min = 63.5;
  const max = 67.5;
  const x = (i: number) => PAD.l + (i / (WEIGHTS.length - 1)) * (W - PAD.l - PAD.r);
  const y = (w: number) => PAD.t + ((max - w) / (max - min)) * (H - PAD.t - PAD.b);

  const avg3 = WEIGHTS.map((_, i) => {
    const s = WEIGHTS.slice(Math.max(0, i - 2), i + 1);
    return s.reduce((a, b) => a + b, 0) / s.length;
  });
  const n = WEIGHTS.length;
  const mx = (n - 1) / 2;
  const my = WEIGHTS.reduce((a, b) => a + b, 0) / n;
  const slope =
    WEIGHTS.reduce((a, w, i) => a + (i - mx) * (w - my), 0) / WEIGHTS.reduce((a, _, i) => a + (i - mx) ** 2, 0);
  const trend = (i: number) => my + slope * (i - mx);

  const avgPath = avg3.map((w, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(w).toFixed(1)}`).join(" ");
  const last = n - 1;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="4주간 체중 그래프: 66.8kg에서 64.0kg으로 내려가는 추세">
      {[64, 65, 66, 67].map((g) => (
        <g key={g}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} stroke="#e2e8f0" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(g) + 3} textAnchor="end" fontSize="9" fill="#94a3b8">
            {g}
          </text>
        </g>
      ))}
      <line
        x1={x(0)}
        y1={y(trend(0))}
        x2={x(last)}
        y2={y(trend(last))}
        stroke="#f59e0b"
        strokeWidth="1.5"
        strokeDasharray="4 3"
      />
      {WEIGHTS.map((w, i) => (
        <circle key={i} cx={x(i)} cy={y(w)} r="2.2" fill="#cbd5e1" />
      ))}
      <path d={avgPath} fill="none" stroke="#1e3a5f" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(WEIGHTS[last])} r="4" fill="#22c55e" stroke="#fff" strokeWidth="1.5" />
      <text x={x(last) - 6} y={y(WEIGHTS[last]) + 15} textAnchor="end" fontSize="9.5" fontWeight="600" fill="#16a34a">
        역대 최저 64.0
      </text>
      <text x={PAD.l} y={H - 4} fontSize="9" fill="#94a3b8">4주 전</text>
      <text x={W - PAD.r} y={H - 4} textAnchor="end" fontSize="9" fill="#94a3b8">오늘</text>
    </svg>
  );
}
