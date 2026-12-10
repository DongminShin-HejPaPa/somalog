/**
 * E2E 테스트에서 사용하는 data-testid 상수 모음.
 * 컴포넌트에 data-testid를 추가할 때 이 파일의 값과 일치시킬 것.
 */
export const TEST_IDS = {
  // ── Auth: Login ──────────────────────────────────────
  LOGIN_EMAIL: "login-email",
  LOGIN_PASSWORD: "login-password",
  LOGIN_SUBMIT: "login-submit",
  LOGIN_ERROR: "login-error",

  // ── Auth: Register ───────────────────────────────────
  REGISTER_NAME: "register-name",
  REGISTER_EMAIL: "register-email",
  REGISTER_PASSWORD: "register-password",
  REGISTER_PASSWORD_CONFIRM: "register-password-confirm",
  REGISTER_SUBMIT: "register-submit",
  REGISTER_ERROR: "register-error",

  // ── Onboarding ───────────────────────────────────────
  ONBOARDING_PROGRESS: "onboarding-progress",
  ONBOARDING_STEP_INDICATOR: "onboarding-step-indicator",
  ONBOARDING_NEXT: "onboarding-next",
  ONBOARDING_COMPLETE: "onboarding-complete",

  // ── Navigation (BottomNav) ────────────────────────────
  NAV_HOME: "nav-home",
  NAV_INPUT: "nav-input",
  NAV_LOG: "nav-log",
  NAV_GRAPH: "nav-graph",
  NAV_SETTINGS: "nav-settings",

  // ── Input Page: DateHeader ────────────────────────────
  DATE_PREV: "date-prev",
  DATE_NEXT: "date-next",
  DATE_DISPLAY: "date-display",
  CALENDAR_INPUT_DOT: "calendar-input-dot",
  DATE_TODAY: "date-today",
  DATE_STATUS_SKIPPED: "date-status-skipped",
  PENDING_BANNER: "pending-banner",

  // ── Input Page: Chips ─────────────────────────────────
  CHIP_WEIGHT: "chip-weight",
  CHIP_WATER: "chip-water",
  CHIP_EXERCISE: "chip-exercise",
  CHIP_BREAKFAST: "chip-breakfast",
  CHIP_LUNCH: "chip-lunch",
  CHIP_DINNER: "chip-dinner",
  CHIP_LATE_SNACK: "chip-lateSnack",
  CHIP_ENERGY: "chip-energy",
  PROGRESS_BAR: "progress-bar",

  // ── Input Page: Buttons ───────────────────────────────
  CLOSE_BUTTON: "close-button",
  REOPEN_BUTTON: "reopen-button",
  SKIP_DAY_BUTTON: "skip-day-button",

  // ── Input Page: 밀린 날 건너뛰기 ─────────────────────────
  SKIP_PENDING_OPEN: "skip-pending-open",
  SKIP_PENDING_SHEET: "skip-pending-sheet",
  SKIP_PENDING_CONFIRM: "skip-pending-confirm",
  SKIP_PENDING_CANCEL: "skip-pending-cancel",
  SKIP_PENDING_EARLIER: "skip-pending-earlier",
  FREE_TEXT_INPUT: "free-text-input",
  FREE_TEXT_SUBMIT: "free-text-submit",

  // ── Input Modal ───────────────────────────────────────
  MODAL_CLOSE: "modal-close",
  MODAL_WEIGHT_INPUT: "modal-weight-input",
  MODAL_WATER_PRESET: (v: number) => `modal-water-${v}`,
  MODAL_SAVE: "modal-save",
  MODAL_EXERCISE_INPUT: "modal-exercise-input",
  MODAL_EXERCISE_SKIP: "modal-exercise-skip",
  MODAL_MEAL_INPUT: "modal-meal-input",
  MODAL_LATE_SNACK_INPUT: "modal-late-snack-input",
  MODAL_LATE_SNACK_SKIP: "modal-late-snack-skip",
  MODAL_ENERGY: (e: string) => `modal-energy-${e}`,

  // ── Input Modal: 자주 쓰는 메뉴 프리셋 ──────────────────
  PRESET_REGISTER_CHECK: "preset-register-check",
  PRESET_CHIPS: "preset-chips",
  PRESET_CHIP: (v: string) => `preset-chip-${v}`,
  PRESET_CHIP_DELETE: (v: string) => `preset-chip-delete-${v}`,

  // ── Home Page ─────────────────────────────────────────
  HOME_COACH_ONELINER: "home-coach-oneliner",
  HOME_WEIGHT_DISPLAY: "home-weight-display",
  HOME_PROGRESS_BANNER: "home-progress-banner",

  // ── Celebration ───────────────────────────────────────
  GOAL_CEREMONY: "goal-ceremony",

  // ── Log Page ──────────────────────────────────────────
  LOG_LIST: "log-list",
  LOG_ITEM: (date: string) => `log-item-${date}`,
  LOG_ITEM_SKIPPED: "log-item-skipped",

  // ── Graph Page ────────────────────────────────────────
  GRAPH_WEIGHT_CHART: "graph-weight-chart",

  // ── Settings Page ─────────────────────────────────────
  SETTINGS_TARGET_WEIGHT: "settings-target-weight",
  SETTINGS_SAVE: "settings-save",
  SETTINGS_RESET: "settings-reset",
  SETTINGS_DEMO: "settings-demo",
  SETTINGS_LOGOUT: "settings-logout",

  // ── AI 비서 연결 (설정 > AI 비서 연결) ──
  AGENT_API_NAME: "agent-api-name",
  AGENT_API_CREATE: "agent-api-create",
  AGENT_API_PLAN_DIALOG: "agent-api-plan-dialog",

  // ── 진입 팝업 (e2e/fixtures/popup.fixture.ts 가 자동으로 닫는다) ──
  BRAG_CLOSE: "brag-close",
  NOTICE_POPUP_CLOSE: "notice-popup-close",
} as const;
