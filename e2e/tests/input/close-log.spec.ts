import { test, expect } from "../../fixtures";
import { InputPage } from "../../pages/input.page";
import { TEST_IDS } from "../../helpers/test-ids";

test.use({ storageState: "e2e/.auth/user.json" });

test.describe("Input: 마감 플로우", () => {
  let inputPage: InputPage;

  test.beforeEach(async ({ page, withSeededData }) => {
    void withSeededData;
    inputPage = new InputPage(page);
    await inputPage.goto();
  });

  /** modal-save를 JS클릭 후 모달이 사라질 때까지 대기 */
  async function saveModal(page: import("@playwright/test").Page) {
    await page.evaluate(() => {
      (document.querySelector('[data-testid="modal-save"]') as HTMLElement)?.click();
    });
    // 모달이 DOM에서 사라질 때까지 대기
    await expect(page.getByTestId("modal-save")).not.toBeVisible({ timeout: 10_000 });
  }

  /** 기본 7개 항목을 모두 채우는 헬퍼 */
  async function fillAllFields(page: import("@playwright/test").Page) {
    // 1. 체중
    await inputPage.chip("weight").click();
    await inputPage.modalWeightInput.fill("82.3");
    await saveModal(page);

    // 2. 수분
    await inputPage.chip("water").click();
    await inputPage.modalWaterPreset(2.5).click();
    await saveModal(page);

    // 3. 운동
    await inputPage.chip("exercise").click();
    await page.getByTestId(TEST_IDS.MODAL_EXERCISE_SKIP).click();
    // '안 했음'은 누르는 즉시 저장 + 모달 닫힘 → chip 업데이트 대기
    await expect(inputPage.chip("exercise")).toContainText("안 했음", { timeout: 10_000 });

    // 4. 아침
    await inputPage.chip("breakfast").click();
    await inputPage.modalMealInput.fill("오트밀");
    await saveModal(page);

    // 5. 점심
    await inputPage.chip("lunch").click();
    await inputPage.modalMealInput.fill("샐러드");
    await saveModal(page);

    // 6. 저녁
    await inputPage.chip("dinner").click();
    await inputPage.modalMealInput.fill("닭가슴살");
    await saveModal(page);

    // 7. 야식
    await inputPage.chip("lateSnack").click();
    await page.getByTestId(TEST_IDS.MODAL_LATE_SNACK_SKIP).click();
    await expect(inputPage.chip("lateSnack")).toContainText("안 먹음", { timeout: 10_000 });

  }

  test("7개 항목 모두 입력 후 마감 → 마감 완료 상태", async ({ page }) => {
    await fillAllFields(page);

    // 마감 버튼 클릭
    await inputPage.closeButton.click();

    // 마감 완료 → 마감 버튼이 '수정하기'(다시 열기) 버튼으로 바뀐다
    await expect(page.getByTestId(TEST_IDS.REOPEN_BUTTON)).toBeVisible({ timeout: 20_000 });
  });

  test("마감 완료 후 칩이 disabled 상태", async ({ page }) => {
    await fillAllFields(page);
    await inputPage.closeButton.click();
    await expect(page.getByTestId(TEST_IDS.REOPEN_BUTTON)).toBeVisible({ timeout: 20_000 });

    // 칩들이 비활성화(disabled)됨
    await expect(inputPage.chip("weight")).toBeDisabled();
    await expect(inputPage.chip("exercise")).toBeDisabled();
    await expect(inputPage.chip("breakfast")).toBeDisabled();
  });

  test("마감 완료 후에는 마감 버튼이 없어 다시 마감할 수 없다", async ({ page }) => {
    await fillAllFields(page);
    await inputPage.closeButton.click();
    await expect(page.getByTestId(TEST_IDS.REOPEN_BUTTON)).toBeVisible({ timeout: 20_000 });
    await expect(inputPage.closeButton).toHaveCount(0);
  });
});
