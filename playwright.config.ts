import { defineConfig, devices } from "@playwright/test";
import * as dotenv from "dotenv";
import path from "path";

// .env.local → .env.test.local 순서로 로드 (뒤에 오는 파일이 우선)
dotenv.config({ path: path.resolve(__dirname, ".env.local") });
dotenv.config({ path: path.resolve(__dirname, ".env.test.local"), override: true });

export default defineConfig({
  testDir: "./e2e/tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // CI: 다시 돌리지 않는다 — 실패가 쌓이면 재시도만으로 30분 제한을 넘겼다.
  // 실패가 많으면 일찍 멈추고(maxFailures), 전체 상한(globalTimeout)으로 끝을 보장한다.
  retries: 0,
  maxFailures: process.env.CI ? 15 : undefined,
  globalTimeout: process.env.CI ? 20 * 60_000 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  workers: 1,
  // CI: 실패한 테스트 이름이 실행 화면 Annotations 에 바로 뜨도록 github 리포터를 더한다
  reporter: process.env.CI
    ? [["html", { open: "never" }], ["list"], ["github"]]
    : [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  projects: [
    // 브라우저 인증 상태 저장 (globalSetup에서 만든 유저로 로그인)
    {
      name: "setup",
      testDir: "./e2e",
      testMatch: /auth\.setup\.ts/,
    },
    // 비인증 테스트 (로그인, 회원가입, 리다이렉트)
    {
      name: "unauthenticated",
      testMatch: /tests\/auth\/.+\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    // 인증이 필요한 테스트 (그 외 모든 spec)
    {
      name: "authenticated",
      testIgnore: /tests\/auth\/.+\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        storageState: "e2e/.auth/user.json",
      },
      dependencies: ["setup"],
    },
  ],
  // CI(GitHub Actions)는 미리 빌드한 프로덕션 서버로 — 실제 배포와 같은 코드 경로, 화면 컴파일 대기 없음
  webServer: {
    command: process.env.CI ? "pnpm start" : "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
