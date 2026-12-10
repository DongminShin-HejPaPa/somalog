import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";
import {
  CoachBubble,
  DailySummaryMock,
  ParseMock,
  ProgressCardMock,
  TrendChartMock,
} from "@/components/landing/landing-visuals";

/**
 * 처음 온 사람을 위한 소개 페이지. 로그인한 사람은 미들웨어가 /home 으로 보낸다.
 * 서버 데이터를 읽지 않는 정적 페이지라 CDN 에서 바로 나간다.
 * 루트 레이아웃의 480px 앱 셸 안에 그려지므로 데스크톱에서도 한 단으로 둔다 (뷰포트 기준 md: 2단 금지).
 */

const DESCRIPTION =
  "체중·식단·운동을 적으면 AI 코치가 바로 한마디, 하루를 마감하면 오늘을 평가해 주는 다이어트 기록 앱. 무료.";

export const metadata: Metadata = {
  title: `${SITE_NAME} — 기록하면 코치가 바로 답하는 다이어트 일지`,
  description: DESCRIPTION,
  openGraph: {
    title: `${SITE_NAME} — 기록하면 코치가 바로 답하는 다이어트 일지`,
    description: DESCRIPTION,
    type: "website",
    locale: "ko_KR",
    siteName: SITE_NAME,
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: SITE_NAME }],
  },
  twitter: { card: "summary", title: SITE_NAME, description: DESCRIPTION },
};

const STYLES: { name: string; line: string }[] = [
  { name: "팩트 위주", line: "어제 야식 먹고 오늘 체중 올랐잖아. 당연한 결과야. 오늘 저녁은 관리식단 필수." },
  { name: "균형 잡힌 조언", line: "체중이 좀 올랐지만 이번 주 운동 3일은 잘했어. 식단만 잡으면 금방 회복해." },
  { name: "위로와 공감", line: "주말에 힘들었구나. 그래도 월요일에 다시 기록하는 것 자체가 대단한 거야." },
  { name: "데이터 리포터", line: "주간 평균 64.6kg. 전주 대비 −0.4kg. 운동 4/7일. 야식 1회." },
];

const EXTRAS: { title: string; body: string }[] = [
  {
    title: "새 목표, 새출발",
    body: "목표를 바꾸거나 처음부터 다시 시작해도 지난 기록은 챕터로 남아요. 그래프에서 챕터별로 볼 수 있어요.",
  },
  {
    title: "목표에 닿은 날",
    body: "목표 체중에 도달하면 작은 세리머니가 열려요. 친구에게 보낼 성과 이미지도 한 번에 만들어져요.",
  },
  {
    title: "내 AI 비서로 기록",
    body: "설정에서 키를 만들어 ChatGPT·Claude 같은 AI 비서에 건네면, 대화로 그날 기록을 남기고 고칠 수 있어요.",
  },
  {
    title: "설치 없이 앱처럼",
    body: "브라우저에서 ‘홈 화면에 추가’를 누르면 아이콘이 생겨요. 아이폰은 Safari 공유 버튼에서 고를 수 있어요.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-white text-foreground break-keep">
      {/* 상단 */}
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-border/70">
        <div className="px-5 h-14 flex items-center justify-between">
          <span className="text-[17px] font-bold tracking-tight text-navy">{SITE_NAME}</span>
          <nav className="flex items-center gap-1">
            <Link href="/login" className="px-3 py-2 text-sm text-muted-foreground hover:text-navy transition-colors">
              로그인
            </Link>
            <Link
              href="/register"
              className="px-3.5 py-2 rounded-lg bg-navy text-white text-sm font-semibold hover:bg-navy/90 transition-colors"
            >
              시작하기
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* 첫 화면 */}
        <section className="px-5 pt-12 pb-16 grid gap-12">
          <div>
            <p className="text-xs font-semibold text-navy/70 mb-4">다이어트 기록 앱 · 무료 · 베타</p>
            <h1 className="text-[34px] leading-[1.2] font-bold tracking-tight">
              체중 한 줄 적으면,
              <br />
              코치가 바로 한마디.
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-muted-foreground max-w-md">
              {SITE_NAME}는 매일의 체중·식단·운동을 적는 기록장이에요. 적을 때마다 AI 코치 ‘쏘마’가 답하고, 밤에
              하루를 마감하면 오늘을 짧게 평가해 줘요.
            </p>
            <div className="mt-8 flex flex-col gap-2.5">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-1.5 h-12 px-6 rounded-xl bg-navy text-white text-[15px] font-semibold hover:bg-navy/90 active:scale-[0.99] transition"
              >
                무료로 시작하기 <ArrowRight className="w-4 h-4" aria-hidden />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center h-12 px-6 rounded-xl border border-border text-[15px] font-medium text-foreground hover:bg-secondary transition-colors"
              >
                이미 계정이 있어요
              </Link>
            </div>
            <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
              가입 후 첫 화면에서 ‘데모 체험’을 고르면 3개월치 샘플 기록으로 모든 화면을 먼저 둘러볼 수 있어요.
            </p>
          </div>

          <div className="relative">
            <div className="rounded-[28px] border border-border bg-[#f8fafc] p-4 space-y-4 shadow-[0_24px_60px_-28px_rgba(30,58,95,0.35)]">
              <ProgressCardMock />
              <div className="rounded-xl bg-white border border-border p-4">
                <p className="text-xs text-muted-foreground mb-3">07:42 · 체중 64.0 kg 기록</p>
                <CoachBubble>
                  어제 64.5에서 오늘 64.0. 주말에 오른 거 하루 만에 다시 내렸어. 오늘도 물 챙기고 저녁까지 관리하면 내일
                  최저 또 노릴 수 있어.
                </CoachBubble>
              </div>
            </div>
          </div>
        </section>

        {/* 하루의 흐름 */}
        <section className="bg-[#f8fafc] border-y border-border/70">
          <div className="px-5 py-16">
            <h2 className="text-2xl font-bold tracking-tight">하루는 이렇게 흘러가요</h2>
            <p className="mt-3 text-[15px] text-muted-foreground max-w-xl leading-relaxed">
              따로 시간을 내지 않아도 돼요. 생각날 때 한 줄씩, 잠들기 전에 마감 한 번.
            </p>

            <ol className="mt-10 grid gap-8">
              <li className="space-y-3">
                <p className="text-sm">
                  <span className="font-semibold tabular-nums text-navy">아침 7:40</span>
                  <span className="text-muted-foreground"> · 일어나서 체중</span>
                </p>
                <div className="rounded-xl bg-white border border-border p-4">
                  <CoachBubble>
                    어제보다 0.5kg 내려갔어. 3일 평균도 꾸준히 내려오는 중이야. 아침은 든든하게 먹고 시작하자.
                  </CoachBubble>
                </div>
              </li>
              <li className="space-y-3">
                <p className="text-sm">
                  <span className="font-semibold tabular-nums text-navy">점심 12:50</span>
                  <span className="text-muted-foreground"> · 말하듯 적어도 알아서 정리</span>
                </p>
                <div className="rounded-xl bg-white border border-border p-4">
                  <ParseMock />
                </div>
              </li>
              <li className="space-y-3">
                <p className="text-sm">
                  <span className="font-semibold tabular-nums text-navy">밤 10:10</span>
                  <span className="text-muted-foreground"> · 하루 마감</span>
                </p>
                <DailySummaryMock />
              </li>
            </ol>
          </div>
        </section>

        {/* 흐름 보기 */}
        <section className="px-5 py-16 grid gap-10">
          <div>
            <h2 className="text-2xl font-bold tracking-tight leading-snug">
              하루하루는 오르내려도,
              <br />
              흐름은 보이게
            </h2>
            <ul className="mt-6 space-y-4 text-[15px] leading-relaxed">
              <li>
                <span className="font-semibold">3일 평균 체중</span>
                <span className="text-muted-foreground"> — 물 한 잔, 짠 저녁 하나에 출렁이는 숫자를 걸러서 봐요.</span>
              </li>
              <li>
                <span className="font-semibold">역대 최저</span>
                <span className="text-muted-foreground"> — 최저 기록을 새로 쓰는 날엔 코치가 먼저 알아봐요.</span>
              </li>
              <li>
                <span className="font-semibold">Hard Reset Mode</span>
                <span className="text-muted-foreground">
                  {" "}
                  — 최저보다 정해 둔 만큼 올라가면 코치가 식단과 운동을 더 꼼꼼히 봐요. 기준은 직접 정해요.
                </span>
              </li>
            </ul>
          </div>
          <div className="rounded-2xl border border-border bg-white p-4">
            <div className="flex items-center gap-4 text-[11px] text-muted-foreground mb-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-300" /> 매일 체중
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 rounded bg-navy" /> 3일 평균
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-dashed border-amber-500" /> 추세
              </span>
            </div>
            <TrendChartMock />
          </div>
        </section>

        {/* 코치 말투 */}
        <section className="bg-navy text-white">
          <div className="px-5 py-16">
            <h2 className="text-2xl font-bold tracking-tight">코치 말투는 내가 고릅니다</h2>
            <p className="mt-3 text-[15px] text-white/70 max-w-xl leading-relaxed">
              같은 하루라도 듣고 싶은 말은 사람마다 달라요. 시작할 때 고르고, 설정에서 언제든 바꿀 수 있어요.
            </p>
            <dl className="mt-10 grid gap-x-8 gap-y-6">
              {STYLES.map((s) => (
                <div key={s.name} className="border-t border-white/15 pt-4">
                  <dt className="text-sm font-semibold text-white/90">{s.name}</dt>
                  <dd className="mt-1.5 text-[15px] leading-relaxed text-white/75">“{s.line}”</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* 그 밖에 */}
        <section className="px-5 py-16">
          <h2 className="text-2xl font-bold tracking-tight">그 밖에</h2>
          <div className="mt-8 grid gap-x-10 gap-y-7">
            {EXTRAS.map((e) => (
              <div key={e.title}>
                <h3 className="text-base font-semibold">{e.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{e.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 기록과 개인정보 */}
        <section className="bg-[#f8fafc] border-y border-border/70">
          <div className="px-5 py-16 grid gap-10">
            <h2 className="text-2xl font-bold tracking-tight leading-snug">
              체중은 예민한 기록이라
              <br />
              이렇게 다뤄요
            </h2>
            <ul className="space-y-5 text-[15px] leading-relaxed">
              <li>
                <p className="font-semibold">다른 이용자는 내 기록을 볼 수 없어요.</p>
                <p className="text-muted-foreground mt-1">
                  기록은 계정마다 데이터베이스 단에서 분리돼 있어요. 로그아웃하면 이 기기에 남겨 둔 사본도 지워요.
                </p>
              </li>
              <li>
                <p className="font-semibold">AI 에는 코치 답변을 만들 때만 보내요.</p>
                <p className="text-muted-foreground mt-1">
                  그날 기록과 목표 같은 코칭에 필요한 값만 전달하고, 이메일이나 이름은 보내지 않아요.
                </p>
              </li>
              <li>
                <p className="font-semibold">탈퇴하면 바로 지워져요.</p>
                <p className="text-muted-foreground mt-1">
                  설정 → 계정 삭제를 누르면 계정과 모든 기록이 즉시 삭제돼요. 자세한 내용은{" "}
                  <Link href="/privacy" className="underline underline-offset-2 hover:text-navy">
                    개인정보처리방침
                  </Link>
                  에 있어요.
                </p>
              </li>
            </ul>
          </div>
        </section>

        {/* 만든 사람 + 마지막 권유 */}
        <section className="px-5 py-16">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight">혼자 만들고, 직접 쓰면서 고칩니다</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
              {SITE_NAME}는 1인 개발 중인 서비스예요. 매일 쓰다가 불편한 곳이 보이면 그날 고치는 식으로 자라고 있어요.
              써 보시고 아쉬운 점이 있으면 앱 안 공지사항 댓글이나{" "}
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-2 hover:text-navy">
                메일
              </a>
              로 알려주세요. 하나씩 읽고 답합니다.
            </p>
            <div className="mt-8 flex flex-col gap-2.5">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-1.5 h-12 px-6 rounded-xl bg-navy text-white text-[15px] font-semibold hover:bg-navy/90 active:scale-[0.99] transition"
              >
                무료로 시작하기 <ArrowRight className="w-4 h-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="px-5 py-8 flex flex-col gap-3 text-xs text-muted-foreground">
          <span>© 2026 {SITE_NAME}</span>
          <nav className="flex gap-4">
            <Link href="/terms" className="hover:text-navy">
              이용약관
            </Link>
            <Link href="/privacy" className="hover:text-navy font-semibold">
              개인정보처리방침
            </Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-navy">
              문의
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
