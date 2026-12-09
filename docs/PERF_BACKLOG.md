# 성능 백로그

미해결 / 보류 중인 성능 항목. 호출 시 다시 검토 후 실행.

**호출 방법:** "perf backlog 봐줘" 또는 항목 이름으로 직접 호출

---

## [DEPLOY-SKEW-NAV] ✅ 해결 — 오랜만에 켜면 홈에서 탭을 아무리 눌러도 안 넘어감

### 증상
한동안 안 쓰다 켜면 홈은 바로 뜨는데, 다른 탭을 눌러도 반응이 없다가 한참 뒤에야 넘어감.

### 원인 (재현으로 확정)
조건은 "오랜만"이 아니라 **마지막 사용 이후 배포가 있었는지**다 (마지막 프로덕션 배포 9/28).
1. SW 가 HTML 을 SWR 로 즉시 내준다 → 화면은 **지난 배포의 빌드**로 뜬다.
2. 탭을 누르면 Next 라우터가 RSC 를 받아 보고 빌드 ID 가 다르면 SPA 이동을 포기하고 문서를 통째로
   다시 받는다 (`fetch-server-response.js`: `getAppBuildId() !== response.b` → MPA).
3. 그래서 탭 하나 = [콜드 서버 RSC 왕복 → 문서 교체 → 새 빌드 JS 다운로드·파싱]. 그동안 화면은 아무 반응이
   없어 여러 번 누르게 되고, 누를 때마다 문서 이동이 처음부터 다시 시작됐다.
4. 이 문서 교체로 /home 이 열리면 진입 탭 스크립트가 "오늘 재접속"으로 보고 /input 으로 보냈다 —
   홈을 눌렀는데 입력 탭으로 가는 경우.

재현: 빌드 두 개(A·B)로 `next start` + 가짜 Supabase + 지연 프록시 + Playwright(CPU 4x).
A 로 SW 캐시를 채운 뒤 서버를 B 로 바꾸고 앱을 열면 탭마다 full document reload 발생.
서버 RSC 가 느리면(무응답으로 극단화) **탭이 아예 넘어가지 않음** — 증상과 동일.

### 해결
- `public/sw.js`
  - 서버에서 받은 HTML 로 최신 빌드를 기록. 새 빌드를 처음 보면 **페이지에 알리고**, 지난 빌드 HTML 을
    지운 뒤 탭 화면 HTML 5개 + 그 청크(HTTP 캐시)를 미리 받아 둔다 (배포당 1회, 백그라운드).
  - 서빙 경로는 예전과 동일(캐시 열기 → match → 반환). 빌드 판정은 응답을 준 뒤에만 한다.
  - RSC 요청(`RSC: 1`/`_rsc`)은 SW 를 거치지 않게 — 예전엔 탭 이동마다 SW 경유 + 쓰지도 않는 캐시 저장.
  - `_next/static` 은 SW 가 손대지 않는다 (아래 실측).
- `app/layout.tsx` 인라인 스크립트
  - build-skew 가드: 페이지 빌드 ≠ 서버 빌드로 알림을 받으면 링크 클릭을 **즉시 문서 이동**으로 —
    서버 왕복 없이 SW 가 데워 둔 캐시에서 열린다. 한 번 넘어가면 새 빌드라 다시 SPA. 연타 시 재시작 안 함.
  - entry-route: 같은 출처 referrer(앱 안 문서 이동)는 '접속'이 아니다 → 홈 탭이 입력으로 튕기지 않음.
    `lib/utils/entry-route.ts` 에 `isInAppNavigation` / `isInAppReferrer` 로 미러 + 테스트.
- `BottomNav`: 누른 탭을 이동 완료 전에 즉시 활성으로 표시 (가드 경로는 `data-nav-pending` + CSS).

### 실측 (지연 프록시 RTT 120ms · 600KB/s · 동적 요청 +400ms, CPU 4x)
| 상황 | 수정 전 | 수정 후 |
|---|---|---|
| 배포 후 첫 실행, 탭 → 입력 UI | 0.43–1.8초 (서버가 느릴수록 길어짐) | 0.45–0.66초 |
| 〃 서버 RSC 무응답 | **이동 안 됨** (30초 타임아웃) | 0.1–0.3초 |
| 평소 탭 이동 (빌드 같음) | 0.14–0.18초 | 0.15–0.20초 (동일) |
| 콜드 홈 진입 (load) | 중앙값 272–330ms | 274–298ms (동일) |

### 실측으로 버린 것 — 정적 청크 Cache Storage
예전 `staticCacheFirst` 는 `caches.open().then` 안에서 `response.clone()` 해, 그 시점엔 본문이 이미
페이지로 흘러가 복제가 실패 → `somalog-static` 은 **한 번도 채워진 적이 없다**. 복제를 고쳐 실제로
Cache Storage 에서 내주면 콜드 진입이 **+110ms** 느려졌다 (컴파일된 코드 캐시가 HTTP 캐시 쪽에만
붙는 것으로 보임). SW 를 아예 안 거치게 하는 쪽이 가장 빨라(중앙값 ~260ms) 그쪽으로 정리.
`somalog-static` 은 activate 에서 삭제된다.

### 후속 ✅ — 빌드 ID 를 CDN 정적 파일로 (`/build-id.json`)
위 해결은 새 빌드를 **서버의 HTML 응답**(콜드 함수 + 인증)으로 알아서, 그 전에 탭을 누르면 Next 기본
경로를 탔고, 앱을 켜 둔 채 백그라운드에서 돌아오면(문서 이동이 없음) 아예 몰랐다.
- `next.config.ts`: 프로덕션 빌드 때 빌드 ID 를 정해(`<커밋 7자>-<시각>`, "ad" 회피) `generateBuildId`
  로 고정하고 `public/build-id.json` 으로 쓴다 → 함수 없이 CDN 에서 바로 온다. 파일은 빌드 산출물이라
  `.gitignore`. `middleware.ts` matcher 에서 제외(엣지 함수·로그인 리다이렉트 안 거침).
- `public/sw.js`
  - 문서 이동마다 HTML 응답을 기다리지 않고 정적 파일로 먼저 확인 (10초 안의 중복 확인은 한 요청 공유).
  - SW 가 새 빌드를 알고 있으면 지난 빌드 캐시 HTML 을 내주지 않는다 — 메모리 값(`serverBuild`)·헤더만
    비교해 서빙 경로 I/O 추가 없음. (빠른 알림을 받은 페이지의 문서 이동이 정리보다 먼저 오면 지난
    빌드에 다시 떨어지던 경쟁을 막는다 — 실측에서 3번 중 2번 발생했었다)
  - `somalog:hello`: 정적 파일 확인이 빨라 캐시로 내준 문서가 아직 client 로 잡히기 전에 알림이 나갈 수
    있다 → 페이지 스크립트가 처음 돌 때 물어보면 직접 답한다 (네트워크 없음).
  - `somalog:check-build {buildId}`: 복귀한 페이지가 지난 빌드면 보낸다. SW 는 받은 값을 **동기로** 먼저
    기록(오래 백그라운드면 SW 가 꺼져 있다가 이 메시지로 깨어남 — 뒤따르는 문서 이동보다 먼저) 후 데우기.
  - 데우기는 이미 새 빌드로 담긴 화면은 건너뛴다.
- `app/layout.tsx` build-skew 스크립트: **켤 때는 요청을 추가하지 않는다**(SW 가 이미 확인 → hello 로 결과만).
  `visibilitychange`(복귀)·bfcache 복원 때만 정적 파일을 직접 확인(30초에 한 번).

실측 (RTT 150ms · 1.2MB/s · 동적 요청 +600ms, CPU 4x. 이전 = 직전 커밋 빌드 두 개, 이후 = 이 변경 빌드 두 개)
| 상황 | 이전 | 이후 |
|---|---|---|
| 배포 후 첫 실행, 로드 0.2초 뒤 탭 → 입력 UI | 0.97–1.18초 (Next 기본 경로) | 0.62–0.70초 |
| 〃 0.6초 뒤 탭 | 0.44–0.47초 | 0.45–0.53초 (동일) |
| 켜 둔 채 배포 → 복귀 0.4초 뒤 탭 | 0.46–0.57초지만 **지난 빌드에 착지** → 다음 탭도 문서 교체(0.2–0.95초), 서버 응답 오류 | 1.0–1.1초 한 번(새 빌드 HTML 왕복) → 다음 탭부터 SPA 0.09–0.11초 |
| 〃 복귀 1.5초 뒤 탭 | 0.43–0.47초, 지난 빌드 착지 → 다음 탭 0.9초 문서 교체 | 0.40–0.42초 새 빌드 → 다음 탭 SPA |
| 평소 콜드 진입 load / 탭 (6회 중앙값) | 210 / 267ms | 204 / 263ms (동일) |
| 평소 진입 0.3초 뒤 탭 — 같은 빌드에 SW 만 바꿔 블록 교차 20회씩 | 중앙값 1408ms, >1.8초 1회 | 1406ms, >1.8초 0회 (동일) |

마지막 줄의 긴 꼬리(가끔 2.1초)는 하네스 프록시가 HTTP/1.1 이라 호스트당 6연결 큐 순서에 따라 생긴다 —
SW 만 바꾼 교차 측정에서 양쪽 모두 나왔다. `/build-id.json` 은 그 경합 시점보다 ~450ms 먼저 끝난다.

### 남은 것
- 이번 배포 직후 첫 실행 1회는 아직 옛 SW·옛 페이지라 예전 동작이 한 번 더 나올 수 있다 (매 SW 변경 공통).
- 앱을 켠 지 30초 안에 백그라운드 → 복귀하면 확인을 건너뛴다(켤 때 SW 가 방금 확인). 그 사이 배포되면 Next
  기본 경로로 넘어간다.
- 복귀 후 탭을 누르기 전에 바로 저장(서버 액션)하면 지난 빌드 페이지라 액션 ID 가 안 맞아 실패할 수 있다
  (이전 실측의 "An unexpected response was received from the server"). 복귀 때 지난 빌드로 확인되면
  입력 중이 아닐 때 데워진 캐시로 조용히 문서를 바꾸는 방안이 있다 — 미적용.
- 지난 빌드 문서가 필요로 하는 청크가 HTTP 캐시에서 지워졌다면(새 배포엔 없음) 그 문서는 하이드레이션에
  실패할 수 있다. 수정 전에도 같은 위험(정적 캐시가 비어 있었음)이며 이번 변경으로 늘지 않았다.

---

## [SWR-HYDRATION] 🔍 조사 필요 — SW 캐시 HTML 로 연 홈에서 하이드레이션 불일치 (React #418)
SW 가 캐시 HTML(이전 방문 때 저장)로 `/home` 을 열면 `Minified React error #418 (HTML)` 이 난다.
캐시를 방금 갱신한 다음 진입과 SW 없는 진입에선 안 난다 → 저장 시점과 지금의 렌더 결과가 다른 텍스트가
있다(날짜·"오랜만" 상태처럼 시간·localStorage 에 따라 바뀌는 값이 서버 렌더 트리에 있는 것으로 추정).
불일치가 나면 React 가 그 범위를 클라이언트에서 다시 그려 콜드 진입 비용이 붙는다. 빌드 ID 작업과 무관
(이전·이후 동일). 재현: 위 하네스로 탭들을 한 번씩 연 뒤(캐시 저장) 새 브라우저 세션에서 `/home` 첫 진입.

---

## [CLOSE-SLOW] ✅ 해결 — 마감하기가 갈수록 느려짐 (1~2초 → ~10초 체감)

### 원인 (코드 이력 + 실측)
- 6월 전 마감 = `closeDailyLog` 하나. 이후 마감 뒤 판정기가 늘었다:
  6/16 목표 달성 → 6/17 감량 마일스톤 → 6/18 연속 기록 → 7/02 D-day·최저·주간감량·주년·생일 (총 8개).
  **모두 순차 실행**이고 각자 `auth.getUser()`(인증 서버 왕복) + `getSettings()` + 쿼리를 했다.
- `React.cache` 는 Server Action / Route Handler 안에서 **동작하지 않는다** (React 요청 스코프 밖 →
  매 호출 새 Map). 임시 액션·라우트로 실측: cache 로 감싼 함수 3회 호출 → 3회 모두 실행.
  그래서 getSettings/getAuthUser 중복 제거가 전혀 안 됐다.
- 호출당 지연을 주입한 가짜 Supabase 로 실제 `actionCloseDailyLog` 를 돌려 측정
  (`tests/unit/services/close-latency.test.ts`): 이벤트 없는 평일 마감 = **순차 20단계, 인증 10회** (+AI).
  마감 후 클라이언트가 최근 30일을 다시 받을 때까지(큐 + 순차 3단계) 다음 날로 안 넘어갔다.

### 해결
- `closeDailyLog`: 인증 1회 → 로그·설정·이전 체중 병렬 1회. 설정은 `getSettingsForUser(userId)`.
- 판정기 8개 → `evaluateCloseEvents(ctx)` 하나: 읽기 5개 병렬 1단계, **AI 총평 생성과 동시에** 실행.
  우선순위·"하나만 축하" 규칙 유지 — 이긴 이벤트 1건만 마감 성공 후 `commitCloseEvent` 로 기록.
- 결과: 순차 **20 → 3단계, 인증 10 → 1회** (테스트로 고정).
- 클라이언트: 마감 후 다음 날짜를 가진 목록으로 즉시 결정, 최근 30일 재조회는 백그라운드.

### 남은 미확인 요인 — AI 응답 시간
AI 총평 타임아웃이 10초라, OpenRouter 가 느리면 그것만으로 ~10초가 될 수 있다. 실측 데이터가 없어
손대지 않았다. 대신 계측을 추가했다:
- `ai_usage_logs.latency_ms` 를 이제 채운다 (예전엔 항상 null). 실패(타임아웃) 행도 소요 시간이 남는다.
- Vercel 함수 로그 `[close-timing] total/ctx/ai+upsert/events` 한 줄.
다음에 느리면 이 두 값으로 AI 쪽인지 바로 판별할 것.

---

## [INPUT-LOADING-1-2S] ✅ 해결 — 입력 탭 "로딩 중..." 수초 노출

### 진짜 원인 (2026-09 재조사)
아래 "발생 조건"은 맞았지만 **왜 1왕복이 수초가 되는지**가 빠져 있었다.
Next 라우터는 Server Action 을 **직렬로 하나씩** 처리한다
(`next/dist/client/components/app-router-instance.js` 의 action queue).
앱을 켜면 홈이 `actionGetHomeInitialData` · `actionGetPrefetchData`(전체 체중 시리즈) ·
`actionAutoCloseOldLogs`(1년 스캔) 를, 설정·공지·챕터가 각자 로드 액션을 쏴서 큐가 6~7개로 찬다.
이때 입력 탭으로 가서 오늘 로그 캐시가 비어 있으면 `actionGetDailyLog` 가 그 맨 뒤에 줄을 서고,
null 이면 `actionUpsertDailyLog` 가 또 줄을 선다 → "로딩 중..." 수초.
진입 탭 자동 분기(42ae68b) 이후로 "당일 첫 접속 = 홈 → 바로 입력 탭" 흐름이 매일 첫 진입마다 반복돼
체감 빈도가 크게 늘었다.

### 해결
- 입력 탭 읽기(날짜 로드, 최근 로그)를 Route Handler(`/api/daily-log`, `/api/daily-log/recent`)
  + plain fetch 로 옮겨 Server Action 큐를 타지 않게 했다. get→upsert 2왕복도 1왕복(`ensure`)으로.
  실패 시 기존 액션 경로로 폴백 (`lib/api/input-api.ts`).
- 오늘 로그가 캐시에 없으면 **빈 로그로 즉시 그리고** 서버 로그는 뒤에서 교체 (backlog 옵션 2).
  저장은 upsert 라 행이 없어도 동작, 마감은 자리표시자를 넘기지 않고 서버가 직접 읽는다.

### 후속 — 앱 시작 요청 전체를 큐 밖으로
마운트 시점에 나가는 요청(홈 초기 데이터·프리페치·자동 마감, 설정·챕터·공지 로드)도 전부
Route Handler 로 옮겼다 (`lib/api/boot-api.ts`, 공용 `lib/api/fetch-json.ts`). 효과:
- 앱 시작 직후 Server Action 큐가 비어 있어, 첫 저장이 앞 요청을 기다리지 않는다.
- 큐에 처리 중인 액션이 있을 때 탭을 옮기면 라우터가 이동 후 현재 페이지 전체를
  한 번 더 받던 동작(needsRefresh)이 더 이상 걸리지 않는다.
- Server Action 으로 남은 건 사용자 동작으로 일어나는 쓰기(저장·마감·설정 변경)뿐.
새 마운트 시점 읽기를 추가할 때는 Server Action 대신 이 경로를 쓸 것.

### (이하 최초 조사 기록)

### 증상
강제종료 후 빠른 재진입 시, 홈 탭에서 짧게 머문 뒤 입력 탭으로 이동하면 "로딩 중..." 텍스트가 1-2초 노출되는 경우가 가끔 발생.

### "로딩 중..." 출처
`components/input/input-container.tsx:386-392`
```tsx
if (isLoading) {
  return <div ...>로딩 중...</div>;
}
```
`isLoading`은 `useState(true)` 초기값 (line 44). `loadLog` 가 `setIsLoading(false)` 부를 때까지 노출.

### 정확한 발생 조건 (세 조건 동시 성립 필요)
1. **오늘 로그가 `logStore.cache`에 없음** — 오늘 처음 input 진입이고, recentLogs에도 오늘이 없음 (오늘 입력 0회 + 홈의 fetchFresh가 today를 채우기 전).
2. **미마감 로그도 없음** — `getFirstUnclosedLog()` 결과 null → `targetDate = today`.
3. **`loadLog(today)` 실행 → `logStore.getLog(today)` 미스 → `actionGetDailyLog(today)` null 반환 → `actionUpsertDailyLog(today, {})` 호출** → **서버 왕복 2회**, 모바일에서 1-2초.

### 왜 가끔만 발생하는가
- 홈 탭에 600~800ms 머물면 `fetchFresh`가 today를 `logStore`에 채워줌 → 적중 → 즉시
- 한 번 input에서 today를 로드한 후로는 `logStore.cache`에 영구 적중
- 미마감 로그 있는 사용자는 `targetDate`가 캐시에 있는 과거 일자 → 항상 즉시
- 즉 "오늘 캐시 미스 + 미마감 없음 + 홈에서 빨리 떠남" 교집합에서만 발생

### 해법 옵션

**옵션 1 (간단):** `isLoading` 초기값을 localStorage의 home cache에 today가 있는지로 결정. 있으면 false로 시작.

**옵션 2 (충실):** `useState(true)` 패턴 자체 제거. 항상 UI 구조는 그리고, currentLog가 null일 때만 chip이 빈 상태로 보임. familyTime ChatRoom 동일 패턴.

옵션 2가 더 깔끔. 빈 chip이 잠깐 보였다가 채워지는 깜빡임 트레이드오프 (familyTime 채팅도 동일).

### 보류 사유
사용자가 추가 테스트 10회에서 재현 안 됨. 발생 빈도 낮고 해법 단순. 다른 우선순위 작업 후 처리.

---

## [PRESET-REVALIDATE] ✅ 해결 — 프리셋 등록이 탭 전환 prefetch 를 통째로 버리던 문제

### 증상
"자주 쓰는 메뉴" 칩을 등록·삭제한 직후 홈/기록/그래프 탭으로 이동하면 첫 전환이 느려짐.

### 원인
입력 탭의 프리셋 등록이 `updateSettings()` → `actionUpdateSettings()` 를 타고 있었다.
이 액션은 끝에서 `revalidatePath("/graph")` + `revalidatePath("/home")` 을 부른다.
서버 액션 안의 `revalidatePath` 는 **클라이언트 라우터 캐시 전체를 무효화**하므로,
`BottomNav` 의 `<Link prefetch>` 가 미리 받아둔 4개 탭 RSC 페이로드가 전부 버려지고
다음 탭 이동이 서버 왕복이 된다.

프리셋 하나 등록할 때 실제로 발생하던 비용:
- settings 전체 read + 전체 컬럼 upsert (문자열 하나 저장하려고)
- `revalidatePath` ×2 → 라우터 캐시 전체 무효화 + 현재 라우트 RSC 리프레시
- 그 리프레시로 `(tabs)/layout` 재실행 → `getAuthUser()` + `after()` 의 `user_profiles` UPDATE

이 기능 전에는 `actionUpdateSettings` 를 설정 화면에서만 불렀기 때문에 문제가 드러나지 않았다.
입력 탭(최다 사용 화면)이 같은 경로를 타면서 영향 범위가 일상 흐름으로 넓어진 것.

### 해결
프리셋 전용 경량 경로를 분리했다.
- `updateInputPresets()` (settings-service) — `input_presets` 컬럼만 UPDATE, revalidate 없음
- `actionUpdateInputPresets()` — `revalidatePath` 호출 안 함
- context 의 `updateInputPresets()` — 로컬 state 먼저 반영(낙관적), 서버 응답 대기 안 함

프리셋을 읽는 서버 컴포넌트가 없어서 무효화할 캐시가 애초에 없다.
회귀 방지 테스트: `settings-service.test.ts` TC-13 (`revalidateTag` 미호출 단언).

### 남은 관련 사항
`revalidateTag(\`settings-${userId}\`)` 는 소비자가 없다 (unstable_cache → React.cache 전환 이후 유실).
지금은 라우터 캐시만 비우는 순수 비용. 제거 후보지만 `settings/chapters` 가
서버에서 `getSettings()` 를 읽으므로 설정 변경 후 stale 가능성 검토가 먼저 필요.
