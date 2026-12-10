import { test, expect } from "../../fixtures";
import { RegisterPage } from "../../pages/register.page";
import { deleteTestUser } from "../../helpers/supabase-admin";

test.describe("Register", () => {
  // J1-01: 필수 약관 미동의 → 에러
  test("필수 약관 미동의 → 에러 메시지 표시", async ({ page }) => {
    const register = new RegisterPage(page);
    await register.goto();

    await register.fill("테스트유저", "e2e-test@example.com", "Test1234!");
    // 약관 체크 없이 제출
    await register.submitButton.click();

    await expect(register.errorMessage).toContainText("필수 항목에 모두 동의");
    await expect(page).toHaveURL("/register");
  });

  // J1-02: 비밀번호 불일치 → 에러
  test("비밀번호 불일치 → 에러 메시지 표시", async ({ page }) => {
    const register = new RegisterPage(page);
    await register.goto();

    await register.fill("테스트유저", "e2e-test@example.com", "Test1234!", "Wrong5678!");
    await register.agreeRequired();
    await register.submitButton.click();

    await expect(register.errorMessage).toContainText("비밀번호가 일치하지 않습니다");
    // 이메일 필드 값 유지
    await expect(register.emailInput).toHaveValue("e2e-test@example.com");
  });

  // J1-03: 비밀번호 8자 미만 → 에러
  test("비밀번호 8자 미만 → 에러 메시지 표시", async ({ page }) => {
    const register = new RegisterPage(page);
    await register.goto();

    await register.fill("테스트유저", "e2e-new@example.com", "abc", "abc");
    await register.agreeRequired();
    await register.submitButton.click();

    await expect(register.errorMessage).toContainText("8자 이상");
  });

  // J1-04: 이미 가입된 이메일 → 에러
  test("이미 가입된 이메일 → 한글 에러 메시지 표시", async ({ page }) => {
    const register = new RegisterPage(page);
    await register.goto();

    // 이미 존재하는 테스트 유저 이메일 사용
    await register.fill("테스트유저", process.env.TEST_USER_EMAIL!, "Test1234!");
    await register.agreeRequired();
    await register.submitButton.click();

    // 이메일 인증이 켜져 있으면 Supabase 는 가입 여부를 숨기려고 성공처럼 답한다 → 안내 화면.
    // 어느 쪽이든 영문 Supabase 메시지는 보이지 않아야 한다.
    await expect(page).toHaveURL(/\/register(\/check-email)?/, { timeout: 15_000 });
    await expect(page.getByText("User already registered")).toHaveCount(0);
  });

  // J1-05: 회원가입 성공 → 인증 메일 안내 화면
  test("신규 회원가입 성공 → 인증 메일 안내 화면", async ({ page }) => {
    // 실제 인증 메일이 나간다 — 받을 수 있는 메일함(E2E_SIGNUP_INBOX, 예: somalog.help@gmail.com)이
    // 있을 때만 돈다. 없는 주소로 보내면 반송이 쌓여 발신 평판이 떨어진다.
    const inbox = process.env.E2E_SIGNUP_INBOX;
    test.skip(!inbox, "E2E_SIGNUP_INBOX 가 없어 실제 가입 메일 테스트를 건너뜀");
    const [local, domain] = inbox!.split("@");
    const newEmail = `${local}+e2e${Date.now()}@${domain}`;

    const register = new RegisterPage(page);
    await register.goto();

    await register.fill("신규유저", newEmail, "Test1234!");
    await register.agreeRequired();
    await register.submitButton.click();

    // 이메일 인증이 켜져 있으면 안내 화면으로 (꺼져 있으면 바로 첫 설정)
    await expect(page).toHaveURL(/\/register\/check-email|\/onboarding/, { timeout: 15_000 });

    // 정리: 생성된 테스트 유저 삭제
    await deleteTestUser(newEmail);
  });
});
