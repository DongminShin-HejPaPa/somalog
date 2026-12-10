# 공개 전 체크리스트 (검은망고 소개 대비, 2026-12-10)

코드로 고칠 수 있는 것은 모두 `main` 에 반영했다. 이 문서는 **대시보드·외부 서비스에서 사람이 해야 하는 것**과
남은 할 일을 모은다. 맨 위 "현황과 남은 할 일" 만 보면 된다. 그 아래 1~6 은 설정 방법 참고용.

---

## 현황과 남은 할 일 (2026-12-10 14:44 실서비스 재테스트 기준)

### 실서비스 테스트 결과

| 항목 | 결과 |
|---|---|
| 소개 페이지(/) → 시작하기 → 가입 화면 | ✅ |
| 가입 입력 검증 (동의 누락, 비밀번호 불일치) | ✅ |
| 약관·방침 로그인 없이 열림, 가입 화면 '보기' 링크, 문의처 표시 | ✅ |
| 만료·잘못된 인증 링크 / 재설정 링크 / 다른 브라우저에서 연 링크 안내 | ✅ |
| 외부 주소로 튕기기(오픈 리다이렉트) 차단, 비로그인 /home → /login | ✅ |
| 가입 → 인증 메일 발송 | ✅ (12:20 엔 SMTP 실패 — 앱 비밀번호를 발송 계정에서 다시 만들어 해결) |
| 인증 전 로그인 → 안내 + "인증 메일 다시 받기" 링크 | ✅ |
| 인증 메일 다시 받기 (1분 대기 표시) · 비밀번호 재설정 메일 요청 | ✅ |
| 메일 내용(한국어 템플릿) · 링크 → 첫 설정 / 새 비밀번호 화면 | 👀 받은편지함에서 직접 확인 |

### 1) ✅ 해결됨 — 메일 발송 실패 (다시 생기면 아래로 진단)

정확한 원인은 **Supabase 대시보드 → Logs → Auth** 에서 12:20(한국 시간) 무렵 `error` 줄에 나온다.

| 로그에 보이는 말 | 원인 | 고치는 법 |
|---|---|---|
| `535 5.7.8 Username and Password not accepted` | 앱 비밀번호가 틀림 | 앱 비밀번호를 새로 만들어 **공백 없이 16자** 로 다시 붙여 넣기 |
| `534 5.7.9 Application-specific password required` | 일반 Gmail 비밀번호를 넣음 | 2단계 인증 켠 뒤 **앱 비밀번호**로 교체 |
| `timeout` / `tls` / `EOF` | 포트·암호화 방식 | Port 를 `465` ↔ `587` 로 바꿔 보기 |
| `template:` 로 시작 | 메일 템플릿 붙여 넣기 오류 | 아래 3번 템플릿을 다시 통째로 붙여 넣기 |

함께 볼 곳:
- `somalog.help@gmail.com` 받은편지함에 Google **"보안 알림 / 로그인 시도 차단"** 메일이 왔는지 — 새로 만든 계정은 처음 SMTP 접속을
  막는 경우가 있다. 알림에서 "본인 맞음"을 누르고 다시 시도.
- SMTP Settings 의 **Username 과 Sender email 이 둘 다 `somalog.help@gmail.com`** 인지.

고친 뒤 Claude 에게 "다시 테스트"라고 하면 가입 → 재발송 → 재설정 메일까지 다시 돌린다.
(테스트 주소는 `somalog.help+qa…@gmail.com` — 같은 받은편지함으로 온다)

### 2) OpenRouter — 비용 상한 (천천히, 하지만 공개 전에)

- OpenRouter → Keys → 이 앱의 키 → **Credit limit** (예: 월 $10) — 누가 반복 호출해도 비용이 여기서 멈춘다
- OpenRouter → Settings → Privacy → 프롬프트 **로깅 끄기**, **학습에 쓰는 제공사 허용 끄기** — 개인정보처리방침 5번과 맞춤

### 3) 오픈 직전 직접 확인 (10분, 메일이 고쳐진 뒤)

본인 계정이 아닌 주소로 (예: `somalog.help+test@gmail.com`):

1. 시크릿 창에서 `https://somalog.vercel.app` → 소개 페이지
2. 시작하기 → 가입 → 인증 메일 도착(한국어 템플릿인지) → 링크 → 첫 설정 화면
3. 첫 설정에서 "데모 체험" → 홈에 오늘 날짜까지 이어진 기록, 오늘은 마감 전 → 마감 → 하루평가
4. 설정 → 데이터 초기화 → 내 정보로 다시 시작
5. 로그아웃 → **같은 브라우저**에서 원래 계정으로 로그인 → 앞 계정의 기록이 한순간도 안 보이는지
   (폰이면 홈 화면 앱 아이콘으로 다시 열어서도 확인)
6. 로그아웃 → 비밀번호 찾기 → 메일 링크 → 새 비밀번호 → 로그인
7. 설정 → 계정 삭제 → 관리자 페이지 사용자 목록에서 사라졌는지

### 4) 추가로 발견된 일 (급하지 않음 — 공개 후 여유 있을 때)

| 일 | 왜 | 크기 |
|---|---|---|
| 마이그레이션 적용 확인 | Advisors → Security Advisor 에서 `anon_security_definer_function_executable` 경고가 사라졌으면 적용된 것 | 1분 |
| 미적용 마이그레이션 2개 | `20260623010000`(식단 검색 인덱스 — 기록이 쌓이면 검색 속도), `20260624000000`(안 쓰는 `coach_name` 컬럼 삭제 — 무해) | SQL Editor 붙여 넣기 |
| 관리자 사용자 목록의 기록 수 | `daily_logs` 를 행 단위로 읽어 세서, 전체 기록이 1,000행을 넘으면 숫자가 잘린다 (사용자 20명 × 50일 ≈ 1,000) | 코드 수정 (요청 시) |
| 관리자 상세 화면의 기록 열람 범위 | 지금은 사용자의 체중·하루평가까지 보인다. 방침에 "운영에 필요한 범위"로 고지했지만, 체중·요약을 빼고 기록 일수만 보게 줄이는 편이 더 안전 | 코드 수정 (결정 필요) |
| 기록 백업 | Supabase 무료 플랜은 백업 복원이 없다. 이용자가 늘면 Pro 전환 또는 주기적 내보내기 | 운영 결정 |
| 공개 저장소 정리 | 저장소가 public — `SomaLog_PRD_v2.4_FINAL.docx`, ` debug.md`, `scratch/` 가 누구나 보인다. 비밀값은 없음(전체 이력 확인). 원치 않으면 private 전환 | 1분 |
| 유출 비밀번호 차단 | Supabase Pro 이상에서 **Leaked password protection** 켜기 | Pro 전환 시 |
| 소개 페이지 "혼자 만들고…" 문단 | Claude 가 쓴 문장 — 본인 말투로 다듬기 | 5분 |
| E2E 테스트 환경 | `.env.test.local` 이 없어 Playwright E2E 를 못 돌린다. 테스트 전용 계정·키를 넣어 두면 배포 전 자동 확인 가능 | 10분 |

---

# 참고: 설정 방법

## 1. Supabase — 메일 발송 (★ 가장 중요)

(점검 당시: 커스텀 SMTP 없음 + 이메일 인증 필수 → 설정 완료, 발송 실패 원인 확인 중)
Supabase 기본 메일 서버는 **조직(팀) 멤버 주소로만** 메일을 보내고, 시간당 2통 한도다.
→ 검은망고로 온 사람은 **인증 메일을 못 받아 가입을 끝낼 수 없다.** 비밀번호 재설정 메일도 마찬가지.

### 가장 빠른 방법: 문의용 Gmail 을 하나 만들어 SMTP 로 같이 쓰기 (도메인 불필요)

1. 문의용 Gmail `somalog.help@gmail.com` 을 SMTP 발송 주소로도 쓴다
2. 그 계정에서 **2단계 인증** 켜기 → https://myaccount.google.com/apppasswords 에서 **앱 비밀번호** 만들기 (16자리)
3. Supabase 대시보드 → **Authentication → Emails → SMTP Settings** → Enable custom SMTP
   | 항목 | 값 |
   |---|---|
   | Sender email | 새 Gmail 주소 |
   | Sender name | `Soma Log` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | 새 Gmail 주소 |
   | Password | 2에서 만든 앱 비밀번호 |
4. **Authentication → Rate Limits** → "Rate limit for sending emails" 를 `30` (시간당) 정도로
5. 문의 주소는 코드에 반영 완료 — `lib/site.ts` 의 `CONTACT_EMAIL` = `somalog.help@gmail.com` (소개·약관·방침에 표시)

> 도메인이 있다면 Resend(무료 월 3,000통)도 좋다. 이때 개인정보처리방침 5번 표에 Resend 를 한 줄 추가할 것.

## 2. Supabase — 주소 설정 (★)

(점검 당시: Site URL 이 `http://localhost:3000`, Redirect URLs 가 비어 있었음 → 설정 완료)
→ 메일 속 링크가 localhost 로 가거나, 비밀번호 재설정의 복귀 주소가 무시된다.

**Authentication → URL Configuration**
- Site URL: `https://somalog.vercel.app`
- Redirect URLs 추가:
  - `https://somalog.vercel.app/**`
  - `http://localhost:3000/**` (로컬 개발용)

## 3. Supabase — 메일 템플릿 (한국어 + 어느 기기에서 열어도 되는 링크)

기본 템플릿(영어, `{{ .ConfirmationURL }}`)은 **링크를 요청한 브라우저에서만** 로그인까지 이어진다
(폰으로 가입하고 PC 메일함에서 열면 "인증만 완료" 상태가 됨 — 이 경우에도 이제 앱이 "로그인해 주세요"로 안내한다).
아래 템플릿으로 바꾸면 어느 기기에서 열어도 바로 첫 설정 화면으로 이어진다 (`app/auth/confirm/route.ts`).
SMTP 를 켜야 템플릿을 고칠 수 있다.

**Authentication → Emails → Templates**

### Confirm signup
- Subject: `[Soma Log] 이메일 인증을 완료해 주세요`
- Body:
```html
<div style="font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#0a0a0a">
  <p style="font-size:18px;font-weight:700;color:#1e3a5f;margin:0 0 24px">Soma Log</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 8px">가입해 주셔서 고마워요.</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 24px">아래 버튼을 누르면 인증이 끝나고 바로 첫 설정 화면으로 이어져요.</p>
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/onboarding"
     style="display:inline-block;background:#1e3a5f;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 24px;border-radius:12px">이메일 인증하기</a>
  <p style="font-size:12px;line-height:1.6;color:#64748b;margin:28px 0 0">링크는 24시간 동안, 한 번만 쓸 수 있어요.<br>직접 가입하지 않았다면 이 메일은 무시해 주세요.</p>
</div>
```

### Reset password
- Subject: `[Soma Log] 비밀번호 재설정 링크`
- Body:
```html
<div style="font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#0a0a0a">
  <p style="font-size:18px;font-weight:700;color:#1e3a5f;margin:0 0 24px">Soma Log</p>
  <p style="font-size:15px;line-height:1.6;margin:0 0 24px">비밀번호 재설정을 요청하셨어요. 아래 버튼을 눌러 새 비밀번호를 정해 주세요.</p>
  <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password"
     style="display:inline-block;background:#1e3a5f;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 24px;border-radius:12px">새 비밀번호 정하기</a>
  <p style="font-size:12px;line-height:1.6;color:#64748b;margin:28px 0 0">링크는 1시간 동안, 한 번만 쓸 수 있어요.<br>요청하지 않았다면 이 메일은 무시해 주세요. 비밀번호는 바뀌지 않아요.</p>
</div>
```

## 4. Supabase — DB 마이그레이션 적용

**SQL Editor** 에 `supabase/migrations/20261210000000_prelaunch_security_hardening.sql` 전체를 붙여 넣고 Run.
여러 번 실행해도 안전하다. 하는 일:
- RLS 정책을 로그인 사용자 전용 + `(select auth.uid())` 로 (동작 동일, 보안 경고·성능 경고 정리)
- 비로그인 사용자가 SECURITY DEFINER 함수를 부를 수 없게
- 공지 댓글 길이 제한 (모든 사용자에게 보이므로)
- AI 이용 기록 180일 자동 삭제 (함수 + pg_cron 스케줄) — 프로덕션에 `20260623000000` 이 적용돼 있지 않았다

적용 뒤 **Advisors → Security Advisor** 에서 경고가 줄었는지 확인.

> 참고: 프로덕션에 적용되지 않은 마이그레이션이 더 있다 — `20260623010000`(식단 검색 인덱스, 성능만),
> `20260624000000`(`coach_name` 컬럼 삭제, 남아 있어도 무해). 급하지 않다.
