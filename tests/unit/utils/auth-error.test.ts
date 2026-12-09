import { describe, it, expect } from "vitest";
import { describeAuthError } from "@/lib/utils/auth-error";

describe("describeAuthError", () => {
  it("메일 발송 한도", () => {
    expect(describeAuthError({ code: "over_email_send_rate_limit", status: 429, message: "email rate limit exceeded" }, "reset-request")).toMatch(/발송 한도/);
  });
  it("허용되지 않은 수신 주소(기본 메일 서버)", () => {
    expect(describeAuthError({ code: "email_address_not_authorized", status: 400, message: "Email address not authorized" }, "reset-request")).toMatch(/SMTP/);
  });
  it("메일 서버 발송 실패는 연결 실패와 구분", () => {
    expect(describeAuthError({ status: 500, message: "Error sending recovery email" }, "reset-request")).toMatch(/메일 서버가 발송에 실패/);
  });
  it("인증 서버 연결 실패", () => {
    const m = describeAuthError({ name: "AuthRetryableFetchError", status: 0, message: "fetch failed" }, "login");
    expect(m).toMatch(/인증 서버에 연결하지 못했어요/);
    expect(m).toMatch(/network/);
  });
  it("비밀번호 틀림", () => {
    expect(describeAuthError({ code: "invalid_credentials", status: 400, message: "Invalid login credentials" }, "login")).toBe("이메일 또는 비밀번호가 올바르지 않습니다.");
  });
  it("알 수 없는 오류는 코드를 붙인다", () => {
    expect(describeAuthError({ code: "unexpected_failure", status: 400, message: "x" }, "reset-request")).toBe("재설정 메일을 보내지 못했어요. 다시 시도해주세요. (unexpected_failure)");
  });
  it("오류 객체가 없어도 문구", () => {
    expect(describeAuthError(null, "login")).toBe("로그인 중 오류가 발생했습니다. 다시 시도해주세요.");
  });
});
