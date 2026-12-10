# E2E 테스트 (Playwright) 실행

## GitHub Actions — 권장

`.github/workflows/e2e.yml`. 프로덕션 빌드를 띄워 실제 Supabase 에 붙여 돌린다.

1. 처음 한 번: 저장소 **Settings → Secrets and variables → Actions → New repository secret** 에 두 개 추가
   | 이름 | 값 (Supabase → Project Settings → API Keys) |
   |---|---|
   | `SUPABASE_SERVICE_ROLE_KEY` | secret 키 (`sb_secret_…`) 또는 legacy `service_role` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` | publishable 키 (`sb_publishable_…`) 또는 legacy `anon` |
2. **Actions → E2E → Run workflow**. 실패하면 실행 화면 아래 `playwright-report` 를 내려받아 스크린샷·영상 확인.

매 실행마다 일회용 계정(`e2e-ci-<run>@example.com`, 무작위 비밀번호)을 만들고 끝나면 지운다.
인증 메일을 보내지 않고, OpenRouter 키를 넣지 않아 AI 비용도 들지 않는다(코치 피드백은 규칙 기반 문구).

## 로컬

```bash
cp e2e/.env.test.local.example .env.test.local   # 값 채우기 (.env.local 에 Supabase URL·publishable 키가 있어야 함)
pnpm exec playwright install chromium            # 처음 한 번
pnpm test:e2e                                    # dev 서버를 띄워 실행
```

## 테스트 계정이 남았을 때

실행이 중간에 끊기면 `e2e-ci-…@example.com` 계정이 남을 수 있다. 관리자 → 유저 관리에서 검색해 지우면 된다.
