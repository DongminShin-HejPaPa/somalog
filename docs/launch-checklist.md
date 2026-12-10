# 공개 전 체크리스트 (검은망고 소개 대비, 2026-12-10)

코드로 고칠 수 있는 것은 모두 `main` 에 반영했다. 아래는 **대시보드에서 사람이 눌러야 하는 것**만 모았다.
위에서부터 순서대로. ★ 는 하지 않으면 외부 사용자가 가입·로그인을 못 하는 항목.

---

## 1. Supabase — 메일 발송 (★ 가장 중요)

지금 상태: 커스텀 SMTP 없음 + 이메일 인증 필수.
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

지금 상태: Site URL 이 `http://localhost:3000`, Redirect URLs 가 비어 있음.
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

## 5. OpenRouter — 비용 상한 (공개 전 꼭)

AI 호출 비용은 이용자 수에 비례한다(입력·마감마다 호출). 누군가 반복 호출해도 비용이 무한정 늘지 않도록:
- OpenRouter → Keys → 이 앱의 키 → **Credit limit** 설정 (예: 월 $10)
- OpenRouter → Settings → Privacy → 프롬프트 **로깅 끄기**, **학습에 쓰는 제공사 허용 끄기**
  (개인정보처리방침 5번과 맞추기 위해)

## 6. 마무리

- 이번 점검에 쓴 Supabase 개인 액세스 토큰(sbp_…)을 **Account → Access Tokens 에서 삭제** (채팅에 노출됨)
- (선택) Supabase Pro 를 쓰게 되면 **Leaked password protection** 켜기 (유출된 비밀번호 가입 차단)

---

## 공개 직전 직접 확인 (10분)

본인 계정이 아닌 **다른 이메일**(팀 멤버가 아닌 주소)로:

1. 시크릿 창에서 `https://somalog.vercel.app` → 소개 페이지가 보인다
2. 시작하기 → 가입 → 인증 메일 도착 (스팸함 포함) → 링크 → 첫 설정 화면
3. 첫 설정에서 "데모 체험" → 홈에 오늘 날짜 기준 데이터, 오늘은 마감 전 → 마감 눌러 하루평가 확인
4. 설정 → 데이터 초기화 → 내 정보로 다시 시작
5. 로그아웃 → 같은 브라우저에서 원래 계정으로 로그인 → **앞 계정의 기록이 한순간도 보이지 않는지**
6. 로그인 화면 → 비밀번호 찾기 → 메일 링크 → 새 비밀번호 → 로그인
7. 설정 → 계정 삭제 → 같은 이메일로 다시 가입 가능
