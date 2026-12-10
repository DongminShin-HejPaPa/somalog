import { test as base } from "@playwright/test";

/**
 * 앱 진입 때 뜨는 안내 팝업(월간 자랑 · 공지)을 테스트 중에는 나타나는 즉시 닫는다.
 *
 * 테스트 계정의 다이어트 시작일이 한 달보다 이전이라 화면을 열 때마다 "한 달 차, 자랑해볼까요?" 가 떠서
 * 칩·마감 버튼 클릭을 가로막았다. 앱 동작은 정상이므로 앱이 아니라 테스트 브라우저에서 닫는다.
 * (팝업 자체를 확인하는 테스트가 생기면 그 테스트에서는 이 fixture 를 끄면 된다: test.use({ dismissPopups: false }))
 */
export const test = base.extend<{ dismissPopups: boolean }>({
  dismissPopups: [true, { option: true }],
  page: async ({ page, dismissPopups }, use) => {
    if (dismissPopups) {
      await page.addInitScript(() => {
        const SELECTORS = ['[data-testid="brag-close"]', '[data-testid="notice-popup-close"]'];
        const dismiss = () => {
          for (const s of SELECTORS) (document.querySelector(s) as HTMLElement | null)?.click();
        };
        new MutationObserver(dismiss).observe(document, { childList: true, subtree: true });
      });
    }
    await use(page);
  },
});
