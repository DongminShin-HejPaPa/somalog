import { test, expect } from "../../fixtures";
import { TEST_IDS } from "../../helpers/test-ids";

test.describe("설정 > AI 비서 연결", () => {
  // 테스트 계정은 일반 요금제 — 키를 만들 수 없고 안내 팝업이 뜬다
  test("일반 요금제는 만들기를 누르면 Pro 안내 팝업 + 키가 생기지 않음", async ({ page }) => {
    await page.goto("/settings/agent-api");
    await page.getByTestId(TEST_IDS.AGENT_API_NAME).fill("e2e 비서");
    await page.getByTestId(TEST_IDS.AGENT_API_CREATE).click();

    const dialog = page.getByTestId(TEST_IDS.AGENT_API_PLAN_DIALOG);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Pro 이상 요금제에서만 사용할 수 있습니다");
    await dialog.getByRole("button", { name: "확인" }).click();
    await expect(dialog).toBeHidden();

    // 새로 만든 키가 없다 (방금 만든 키 원문 영역이 나타나지 않음)
    await expect(page.getByText(/키를 만들었어요/)).toHaveCount(0);
  });

  test("설정 탭에서 AI 비서 연결로 들어갈 수 있다", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("link", { name: /AI 비서 연결/ }).click();
    await expect(page).toHaveURL("/settings/agent-api");
  });
});
