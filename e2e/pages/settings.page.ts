import { type Page, type Locator } from "@playwright/test";
import { TEST_IDS } from "../helpers/test-ids";

export class SettingsPage {
  readonly page: Page;
  readonly saveButton: Locator;
  readonly resetButton: Locator;
  readonly demoButton: Locator;
  readonly logoutButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.saveButton = page.getByTestId(TEST_IDS.SETTINGS_SAVE);
    this.resetButton = page.getByTestId(TEST_IDS.SETTINGS_RESET);
    this.demoButton = page.getByTestId(TEST_IDS.SETTINGS_DEMO);
    this.logoutButton = page.getByTestId(TEST_IDS.SETTINGS_LOGOUT);
  }

  async goto() {
    await this.page.goto("/settings");
  }

  /** 카테고리는 기본으로 모두 접혀 있다 — 안의 항목을 쓰기 전에 펼친다 */
  async openCategory(name: "내 다이어트" | "AI 코치" | "입력 맞춤" | "데이터 관리" | "계정") {
    const header = this.page.getByRole("button", { name: new RegExp(name) });
    if ((await header.getAttribute("aria-expanded")) !== "true") await header.click();
  }
}
