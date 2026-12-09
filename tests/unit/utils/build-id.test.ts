import { describe, it, expect, afterEach, vi } from "vitest";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

vi.mock("node:fs", () => ({
  mkdirSync: vi.fn(),
  readFileSync: vi.fn(() => {
    throw new Error("ENOENT");
  }),
  writeFileSync: vi.fn(),
}));

import { mkdirSync, writeFileSync } from "node:fs";
import nextConfig, { makeBuildId } from "@/next.config";

afterEach(() => {
  delete process.env.SOMALOG_BUILD_ID;
  vi.mocked(writeFileSync).mockClear();
  vi.mocked(mkdirSync).mockClear();
});

describe("makeBuildId", () => {
  it("커밋 앞 7자 + 시각(36진수) — 경로에 그대로 쓸 수 있는 문자만", () => {
    const id = makeBuildId("0123456789abcdef", 1_765_000_000_000);
    expect(id).toBe(`0123456-${(1_765_000_000_000).toString(36)}`);
    expect(id).toMatch(/^[\w-]+$/);
  });

  it("커밋이 없으면 local", () => {
    expect(makeBuildId(undefined, 1)).toBe("local-1");
  });

  it('"ad" 를 만들지 않는다 (광고 차단기가 /_next/static/<buildId>/ 를 막을 수 있음)', () => {
    const id = makeBuildId("3adbeef", 0);
    expect(id).not.toMatch(/ad/i);
    expect(id).toMatch(/^[\w-]+$/);
  });
});

describe("next.config — 빌드 ID 정적 노출", () => {
  it("프로덕션 빌드: generateBuildId 와 public/build-id.json 이 같은 값", async () => {
    const config = nextConfig(PHASE_PRODUCTION_BUILD);
    const id = await config.generateBuildId!();
    expect(id).toBe(process.env.SOMALOG_BUILD_ID);
    const [file, body] = vi.mocked(writeFileSync).mock.calls[0];
    expect(String(file)).toMatch(/public[\\/]build-id\.json$/);
    expect(JSON.parse(String(body))).toEqual({ buildId: id });
  });

  it("빌드 중 설정을 다시 읽어도(워커 등) 같은 ID", async () => {
    const a = await nextConfig(PHASE_PRODUCTION_BUILD).generateBuildId!();
    const b = await nextConfig(PHASE_PRODUCTION_BUILD).generateBuildId!();
    expect(a).toBe(b);
  });

  it("next start / dev 는 파일을 건드리지 않고 빌드 ID 도 정하지 않는다", () => {
    for (const phase of [PHASE_PRODUCTION_SERVER, PHASE_DEVELOPMENT_SERVER]) {
      const config = nextConfig(phase);
      expect(config.generateBuildId).toBeUndefined();
    }
    expect(writeFileSync).not.toHaveBeenCalled();
  });
});
