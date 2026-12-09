/**
 * "밀린 날 건너뛸까요?" 자동 제안의 거절 기억.
 *
 * 밀린 날을 직접 채우겠다고 한 사람에게 매번 다시 묻지 않도록, 거절하면
 * QUIET_DAYS 동안은 자동으로 띄우지 않는다. (입력 탭 배너의 "모두 건너뛰기"는 늘 그대로)
 */
const KEY_PREFIX = "somalog_skip_prompt_declined:";
const QUIET_DAYS = 3;

function key(userId: string | null): string {
  return KEY_PREFIX + (userId ?? "anon");
}

function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(to + "T00:00:00Z").getTime() - new Date(from + "T00:00:00Z").getTime()) / 86_400_000
  );
}

export function isSkipPromptQuiet(userId: string | null, today: string): boolean {
  try {
    const declinedOn = localStorage.getItem(key(userId));
    if (!declinedOn) return false;
    const d = daysBetween(declinedOn, today);
    return d >= 0 && d < QUIET_DAYS;
  } catch {
    return false;
  }
}

export function rememberSkipPromptDeclined(userId: string | null, today: string): void {
  try {
    localStorage.setItem(key(userId), today);
  } catch {
    // 저장 실패 — 다음에 다시 물어볼 뿐
  }
}
