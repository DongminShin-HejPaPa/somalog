import { type Page, type Locator } from "@playwright/test";
import { TEST_IDS } from "../helpers/test-ids";

export class OnboardingPage {
  readonly page: Page;
  readonly stepIndicator: Locator;
  readonly progressBar: Locator;
  readonly nextButton: Locator;
  readonly completeButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.stepIndicator = page.getByTestId(TEST_IDS.ONBOARDING_STEP_INDICATOR);
    this.progressBar = page.getByTestId(TEST_IDS.ONBOARDING_PROGRESS);
    this.nextButton = page.getByTestId(TEST_IDS.ONBOARDING_NEXT);
    this.completeButton = page.getByTestId(TEST_IDS.ONBOARDING_COMPLETE);
  }

  /** 온보딩 첫 화면은 "데모로 먼저 둘러볼래?" 질문 — 기본은 '직접 설정'을 골라 단계로 들어간다 */
  async goto(options: { skipDemoIntro?: boolean } = {}) {
    await this.page.goto("/onboarding");
    if (options.skipDemoIntro !== false) {
      await this.page.getByRole("button", { name: "아니오, 직접 설정할게요" }).click();
    }
  }

  /** 모든 스텝을 기본값으로 빠르게 완료 (코치 이름 단계 제거 후 7단계) */
  async completeWithDefaults() {
    await this.goto();
    // Step 1: 신체 정보
    await this.nextButton.click();
    // Step 2: 다이어트 목표 (목표 체중 필수 입력)
    await this.page.getByPlaceholder("목표 체중").fill("80");
    await this.nextButton.click();
    // Step 3: 수분 목표 → 권장량 버튼 클릭으로 바로 다음 스텝
    await this.page.getByText(/으로 할게/).click();
    // Step 4: 루틴 → 이대로 할게
    await this.page.getByText("응, 이대로 할게").click();
    // Step 5: Hard Reset Mode → 응 켜줘
    await this.page.getByText("응, 켜줘").click();
    // Step 6: 코치 스타일
    await this.nextButton.click();
    // Step 7: 완료
    await this.completeButton.click();
  }
}
