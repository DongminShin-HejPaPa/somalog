import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const kstDate = new Date(new Date().getTime() + 9 * 60 * 60 * 1000);
const buildTime = `${String(kstDate.getUTCHours()).padStart(2, "0")}:${String(kstDate.getUTCMinutes()).padStart(2, "0")}`;

/**
 * 빌드 ID 를 CDN 정적 파일(/build-id.json)로 노출한다.
 *
 * 배포 직후 SW 캐시로 뜬 화면은 지난 빌드다. 페이지가 "서버가 이미 새 빌드" 임을 알아야
 * 탭 이동을 Next 의 느린 경로(RSC 왕복 → 빌드 불일치 → 문서 통째로 교체) 대신 바로 문서
 * 이동으로 돌릴 수 있다 (app/layout.tsx 의 build-skew, public/sw.js 상단 "빌드 불일치").
 * 예전엔 그걸 동적 HTML 응답(콜드 함수 + Supabase 인증)으로만 알 수 있어 수백 ms~수 초가 걸렸다.
 * 정적 파일은 함수 없이 엣지에서 바로 온다.
 *
 * Next 의 기본 빌드 ID 는 빌드 중에만 정해지는 난수라, 빌드 시작 시점에 우리가 정하고
 * 같은 값을 generateBuildId 와 public/build-id.json 에 쓴다.
 * - 환경 변수에 고정: 빌드 중 설정이 여러 번(워커 프로세스 포함) 평가돼도 같은 값.
 * - "ad" 를 피한다: 광고 차단기가 /_next/static/<buildId>/ 경로를 막을 수 있다 (Next 기본값도 피함).
 * - 프로덕션 빌드 단계에서만 쓴다 — next start/dev 가 설정을 읽을 때 파일을 바꾸면 안 된다.
 */
export const BUILD_ID_FILE = "build-id.json";

export function makeBuildId(sha: string | undefined, now: number): string {
  const base = `${sha ? sha.slice(0, 7) : "local"}-${now.toString(36)}`;
  return base.replace(/a(?=d)/gi, "a-");
}

function resolveBuildId(): string {
  const fixed = process.env.SOMALOG_BUILD_ID;
  if (fixed) return fixed;
  const id = makeBuildId(process.env.VERCEL_GIT_COMMIT_SHA, Date.now());
  process.env.SOMALOG_BUILD_ID = id;
  return id;
}

function writeBuildIdFile(buildId: string): void {
  const dir = join(process.cwd(), "public");
  const file = join(dir, BUILD_ID_FILE);
  const body = JSON.stringify({ buildId }) + "\n";
  try {
    if (readFileSync(file, "utf8") === body) return;
  } catch {
    // 없음 — 새로 쓴다
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, body);
}

/**
 * 모든 응답에 붙는 보안 헤더 (응답 크기·속도 영향 없음).
 * - 다른 사이트가 앱을 iframe 으로 감싸 클릭을 가로채지 못하게 (X-Frame-Options + frame-ancestors)
 * - MIME 추측 금지, 바깥으로 나가는 Referer 는 출처만
 * - 쓰지 않는 브라우저 권한은 끈다
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
];

const baseConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_BUILD_TIME: buildTime,
    NEXT_PUBLIC_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA?.substring(0, 7) || "dev",
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default function nextConfig(phase: string): NextConfig {
  if (phase !== PHASE_PRODUCTION_BUILD) return baseConfig;
  const buildId = resolveBuildId();
  writeBuildIdFile(buildId);
  return { ...baseConfig, generateBuildId: async () => buildId };
}
