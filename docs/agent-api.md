# AI 비서용 하루 기록 API

내가 쓰는 AI 비서(ChatGPT·Claude·자동화 도구 등)가 소마로그의 **하루 기록을 조회·생성·수정·삭제**하고, **마감·다시 열기**까지 할 수 있게 하는 API. 패밀리타임 `/api/v1` 과 같은 구조다.

- 주소: `https://<배포 주소>/api/v1`
- 명세(OpenAPI 3.1): `https://<배포 주소>/api/v1/openapi.json` — 인증 없이 열린다. 비서 도구에 이 URL 하나만 넣으면 된다.
- 인증: `Authorization: Bearer slk_...`

## 준비 (배포자, 한 번)

Supabase SQL 편집기에서 `supabase/migrations/20261209000000_create_api_tokens.sql` 을 실행한다.
새 환경변수는 없다 (기존 `SUPABASE_SERVICE_ROLE_KEY` 를 쓴다). 적용 전에는 API 가 401/503, 설정 화면은 "마이그레이션 적용 필요" 를 보여 주고, 앱의 다른 기능은 영향 없다.

## 키 만들기 (사용자)

앱 **설정 > AI 비서 연결** → 이름을 넣고 **만들기**.

- 키 원문은 만든 순간 **한 번만** 보인다. DB 에는 sha256 해시만 남는다.
- **비서에게 줄 안내 복사**를 누르면 키 + 명세 주소 + 쓰는 법이 한 덩어리로 복사된다. 비서 대화창에 그대로 붙여 넣으면 된다.
- 키는 사람당 10개까지. 지우면 그 즉시 막힌다(다음 요청부터 401). 관리자가 계정을 정지하면 키도 막힌다(403).

## 엔드포인트

| 메서드 | 경로 | |
| --- | --- | --- |
| GET | `/me` | 오늘(한국 날짜), 다이어트 목표·시작일·D+N, 최근 체중, 맞춤 입력 항목 |
| GET | `/daily-logs` | 목록. `?from=&to=&status=open\|closed\|skipped&has_input=true&order=desc\|asc&limit=&offset=` |
| POST | `/daily-logs` | 본문의 `date`(없으면 오늘)에 기록 → 새로 만들면 201, 있던 날에 채우면 200 |
| GET | `/daily-logs/{date}` | 그날 기록 |
| PATCH | `/daily-logs/{date}` | 보낸 칸만 기록·고치기 (없으면 만든다, 201) |
| DELETE | `/daily-logs/{date}` | 그날 기록 지우기 → `{ date, deleted: true }` |
| POST | `/daily-logs/{date}/close` | 마감 — 코치 하루평가·한 줄 생성 → `{ log, already_closed, celebration }` |
| POST | `/daily-logs/{date}/reopen` | 마감·건너뛴 날 다시 열기 (하루평가가 지워진다) |

`{date}` 는 `YYYY-MM-DD`(한국 날짜) 또는 `today` / `yesterday`. 하루 기록은 날짜마다 하나라 id 가 없다.

### 기록 필드

| 필드 | 형식 | 비고 |
| --- | --- | --- |
| `weight` | kg (20~300) | 소수 첫째 자리로 반올림. `"72.4kg"` 도 받는다 |
| `water` | L (0~10) | ml 가 아니다. 1500 을 보내면 "1500ml 는 1.5L 예요" 로 알려 준다 |
| `exercise` | 문자열 ≤300 | 안 했으면 `"SKIP"` (`"안 함"`, `"안함"` 도 SKIP 으로 받는다) |
| `breakfast` `lunch` `dinner` `late_snack` | 문자열 ≤300 | 안 먹었으면 `"SKIP"` (`"안 먹음"`, `"굶음"` 도) |
| `dinner_alcohol` `late_snack_alcohol` | boolean | 끼니를 null 로 지우면 술 표시도 함께 지워진다 |
| `custom_field_value` | 문자열 | 설정의 맞춤 입력 항목 값. 선택형이면 선택지 중 하나 |
| `note` | 문자열 ≤1000 | |

`null` 은 그 칸 비우기, 빈 문자열도 비우기. 모르는 필드는 400 (camelCase 로 보내면 맞는 이름을 알려 준다). 응답에만 있는 칸(`day`, `status`, `avg_weight_3d`, `weight_change`, `feedback`, `daily_summary` …)은 GET 결과를 그대로 PATCH 에 넣어도 무시된다.

응답의 `status`: `open`(마감 전) / `closed`(마감) / `skipped`(건너뜀). `has_input`: 무언가 입력한 날인지(앱이 빈 날을 채워 둔 행은 false).

## 앱과 똑같이 동작하는 것

저장·마감은 앱이 쓰는 서비스 함수(`upsertDailyLogWith` / `closeDailyLogWith`)를 그대로 거친다.

- D+N, 물 목표 스냅샷, 시작 대비 변화량, 3일 평균, Hard Reset 판정, **코치 피드백(AI)**
- 지난 날 체중을 고치거나 지우면 뒤 이틀의 3일 평균도 다시 계산
- 마감 시 AI 하루평가·한 줄, 일요일 주간 기록, 마일스톤(연속 기록·감량·역대 최저 등) → `celebration.message` 로 돌려준다
- AI 사용량(`ai_usage_logs`)도 키 주인 이름으로 남는다

## 앱과 같은 규칙 (서버가 막는 것)

| 상황 | 응답 |
| --- | --- |
| 미래 날짜, 지금 챕터 시작일보다 앞선 날짜에 쓰기 | 400 (앱 달력이 가는 범위와 같음) |
| 마감했거나 건너뛴 날을 고치기·지우기 | 409 `day_closed` — `reopen` 먼저 (앱의 "수정하기") |
| 앱 첫 설정 전 쓰기 | 409 `onboarding_required` |
| 이미 마감한 날을 다시 `close` | 200, `already_closed: true` (재시도 안전) |
| 건너뛴 날을 `close` | 마감된다 |

**목표 첫 달성**: 풀스크린 축하 화면은 앱에서만 열린다. 그래서 API 로 마감할 때는 `celebration.kind = "goal_reached"` 로 알려만 주고 달성 기록(`achievements.goal_reached`)은 남기지 않는다 — 다음에 앱에서 마감할 때(체중이 목표 이하라면) 축하 화면이 열린다.

## 오류

```json
{ "error": { "code": "day_closed", "message": "2026-12-06 은 이미 마감한 날이에요. 고치려면 먼저 …" } }
```

| HTTP | code | |
| --- | --- | --- |
| 400 | `invalid_request` | 입력값 문제. message 에 무엇이 틀렸는지 |
| 401 | `unauthorized` | 키가 없거나, 틀렸거나, 지워졌다 |
| 403 | `forbidden` | 정지된 계정 |
| 404 | `not_found` | 그날 기록이 없다 |
| 409 | `day_closed` / `onboarding_required` | 위 표 참고 |
| 503 | `unavailable` | DB 가 잠시 응답하지 않음 — `Retry-After` 초 뒤 다시 |

message 는 사용자에게 그대로 전해도 되는 한국어 문장이다.

## 예시

```bash
KEY=slk_...
BASE=https://<배포 주소>/api/v1

# 오늘 점심·운동 기록
curl -s -X PATCH "$BASE/daily-logs/today" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"lunch":"현미밥, 된장찌개","exercise":"걷기 40분"}'

# 어제 체중
curl -s -X PATCH "$BASE/daily-logs/yesterday" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"weight":72.4}'

# 이번 달 입력한 날만
curl -s "$BASE/daily-logs?from=2026-12-01&to=today&has_input=true" -H "Authorization: Bearer $KEY"

# 오늘 마감
curl -s -X POST "$BASE/daily-logs/today/close" -H "Authorization: Bearer $KEY"
```

## 구조 (개발자)

| 파일 | 하는 일 |
| --- | --- |
| `lib/agent-api/token.ts` | 키 생성·해시·헤더 파싱 (순수) |
| `lib/agent-api/auth.ts` | 키 → 사람. 키 확인·계정 정지 확인을 한 번의 왕복으로 |
| `lib/agent-api/daily-log-input.ts` | 입력 해석·검증, 응답 모양, 목록 조건 (순수, 테스트 있음) |
| `lib/agent-api/daily-log-api.service.ts` | 읽기·쓰기. 서비스 롤이라 **모든 쿼리에 `user_id` 를 직접** 건다 |
| `lib/agent-api/openapi.ts` | 명세 |
| `app/api/v1/**` | 라우트 (미들웨어는 `/api/v1/` 를 세션 처리 없이 그대로 통과시킨다) |
| `app/actions/api-token-actions.ts`, `app/(tabs)/settings/agent-api/*`, `components/settings/agent-api-manager.tsx` | 키 관리 화면 (설정 본 화면은 링크만 — 진입 속도에 영향 없음) |

함께 바뀐 앱 쪽:

- `upsertDailyLog` / `closeDailyLog` 의 본체를 클라이언트·userId 를 받는 `upsertDailyLogWith` / `closeDailyLogWith` 로 떼어 냈다. 앱 동작은 같다.
- 저장 시 기존 행 조회와 설정 조회를 나란히 보낸다 (왕복 1단계 감소). 기존 행 조회가 실패하면 저장하지 않는다 — 예전엔 "새 로그" 로 오인해 빈 칸으로 덮어쓸 수 있었다.
- 마감은 비어 있는 입력 칸을 보내지 않는다 — 앱이 들고 있던 로그가 오래됐을 때(그사이 비서가 채운 값) 빈 칸으로 덮어쓰지 않도록.
- `getDailyLog` 가 설정을 행 조회와 나란히 읽는다 (입력 탭 날짜 이동이 인증 왕복 1회만큼 빨라짐).
