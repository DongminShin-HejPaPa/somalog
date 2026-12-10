// 캐시 이름에는 절대 버전을 붙이지 않는다 — 영구 고정 (familyTime 검증 구조 이식).
// HTML SWR 캐시를 별도의 영구 캐시(HTML_CACHE)로 분리하는 것이 핵심:
// 과거엔 HTML 을 버전 박힌 CACHE_NAME 에 저장해, 배포로 버전이 바뀌면
// activate 가 0.1초 즉시표시의 원천인 warm HTML 캐시를 통째로 삭제 →
// 다음 진입이 콜드 네트워크 HTML 을 끝까지 기다리는 2초 흰화면이 됐다.
// 코드/HTML 변경은 SWR(stale 즉시 + 백그라운드 갱신)로 다음 부팅에
// 자연 전파되므로 버전 bump 는 불필요하며 오히려 해롭다.
//
// ## 빌드 불일치 (배포 직후 첫 실행)
// SWR 로 내준 캐시 HTML 은 **지난 배포의 빌드**다. Next 라우터는 탭 이동 때 받은 RSC 의
// 빌드 ID 가 페이지 빌드와 다르면 SPA 이동을 포기하고 문서 전체를 새로 받는다
// (next/dist/client/components/router-reducer/fetch-server-response.js — getAppBuildId() !== response.b).
// 그래서 배포 후 처음 앱을 켜면, 탭을 누를 때마다 [서버 왕복 → 문서 교체 → 새 빌드 JS 다운로드]
// 가 끝날 때까지 화면이 멈춘 듯 아무 반응이 없었다. 여기서는
//   1) 서버의 최신 빌드를 기록하고(BUILD_KEY) — CDN 정적 파일 /build-id.json(next.config.ts)로
//      바로 확인하고, 서버에서 받은 HTML 로도 확인한다,
//   2) 지난 빌드로 확인된 캐시 HTML 은 더 이상 내주지 않으며 (정리 전에 온 요청도 메모리 판정으로),
//   3) 새 빌드를 처음 본 순간 탭 HTML·청크를 미리 받아 두고 페이지에 알린다
//      (페이지는 app/layout.tsx 의 build-skew 스크립트가 받아 링크를 바로 문서 이동으로 돌린다).
const CACHE_NAME = "somalog-shell";
// HTML 네비게이션 SWR 전용 영구 캐시. 절대 rename 하지 않는다.
const HTML_CACHE = "somalog-html";

// 서버에서 마지막으로 받은 HTML 의 Next 빌드 ID. CACHE_NAME 안의 가짜 경로에 텍스트로 보관.
// ⚠️ 경로·캐시 이름은 app/layout.tsx 의 build-skew 스크립트도 읽는다 — 같이 바꿀 것.
const BUILD_KEY = "/__somalog/build";
// 캐시 HTML 에 저장 시점의 빌드 ID 를 붙여 두는 헤더 (본문을 읽지 않고 빌드 판정).
const BUILD_HEADER = "x-somalog-build";
// 서버 빌드 ID 정적 파일 (next.config.ts 가 빌드 때 생성). 함수 없이 CDN 에서 바로 온다.
const BUILD_FILE = "/build-id.json";
// 새 빌드를 처음 봤을 때 미리 받아 둘 탭 화면.
const TAB_PATHS = ["/input", "/home", "/log", "/graph", "/settings"];

// 앱 셸: 오프라인에서도 보여줄 핵심 정적 파일들.
// 인증이 필요한 HTML 라우트(/, /home)는 프리캐시하지 않는다 —
// install 시 addAll 은 원자적이라 인증 리다이렉트/실패가 전체 프리캐시를
// 깨뜨리고, 로그인 HTML 이 잘못 캐시될 수 있다. HTML 은 SWR 가 채운다.
const PRECACHE_URLS = [
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
];

// ── Install: 핵심 파일 프리캐시 ──────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

// ── Activate: 이전 버전 캐시 정리 ─────────────────────
// (예전 "somalog-static" 도 여기서 지워진다 — 아래 _next/static 설명 참고)
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== HTML_CACHE)
            .map((k) => caches.delete(k))
        )
      ),
      purgeCachedRsc(),
      purgeNonTabHtml(),
    ]).catch(() => {})
  );
  self.clients.claim();
});

// ── Fetch ─────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  // POST / non-GET 요청은 bypass
  if (event.request.method !== "GET") return;
  // chrome-extension 등 외부 스킴 bypass
  if (!event.request.url.startsWith(self.location.origin)) return;

  // _next/static/ 청크: SW 가 손대지 않는다 — 브라우저 HTTP 캐시(immutable, 1년)가 처리.
  // 예전엔 Cache Storage 에 담는 cache-first 였지만 복제 시점 버그로 실제로는 한 번도 담기지
  // 않았고(매번 SW 경유 + 캐시 미스 + fetch), 버그를 고쳐 Cache Storage 에서 내주면 오히려
  // 콜드 진입이 ~100ms 느려졌다(실측: 컴파일된 코드 캐시가 HTTP 캐시 쪽에만 붙는 것으로 보임).
  // 그냥 두는 쪽이 가장 빠르다(실측 중앙값 276–330ms → 260ms).
  // 배포 직후 새 빌드 청크는 onNewBuild 가 HTTP 캐시로 미리 받아 둔다.
  if (event.request.url.includes("/_next/static/")) return;

  // RSC payload / server actions / next-image / API: 항상 네트워크
  if (event.request.url.includes("/_next/") || event.request.url.includes("/api/")) return;

  // 빌드 ID 정적 파일: 항상 최신이어야 한다 — 캐시에 담지 않고 그대로 보낸다.
  if (new URL(event.request.url).pathname === BUILD_FILE) return;

  // 탭 이동·프리페치의 RSC 요청은 경로가 화면 URL 그대로(/input?_rsc=…)라 위 조건에 안 걸린다.
  // 예전엔 아래 범용 핸들러로 떨어져 매 탭 이동마다 SW 경유 + 응답 복제·저장(쓰이지도 않는
  // 캐시가 _rsc 해시마다 쌓임)이 붙었다. SW 가 손대지 않고 브라우저가 바로 보내게 둔다.
  if (event.request.headers.get("RSC") === "1" || new URL(event.request.url).searchParams.has("_rsc")) return;

  // 페이지(HTML) 네비게이션 → Stale-While-Revalidate.
  // 캐시된 셸을 즉시 반환해 cold start 흰 화면(서버 Supabase 체인 대기)을 제거하고,
  // 백그라운드로 최신 HTML 을 받아 캐시만 갱신한다. 최신 데이터는 클라이언트
  // (localStorage 캐시 + HomeContainer 패치)가 채운다.
  // 강제 reload 없음 — 활성 세션을 절대 끊지 않는다. (보내는 메시지는 새 빌드 알림 하나뿐이고,
  // 페이지는 그걸로 "다음 링크 클릭"만 문서 이동으로 돌린다 — app/layout.tsx 의 build-skew)
  //
  // iOS Safari PWA 콜드 진입에서 `request.mode === "navigate"` 가 항상 세팅되지
  // 않는 WebKit 동작이 있다 (홈 화면 아이콘 탭 직후 첫 요청). 이로 인해 SW 가
  // HTML 을 가로채지 못해 절대 캐시되지 않고 매번 네트워크로 가는 회귀가 있었음.
  // familyTime 의 sw.js 와 동일하게 `destination === "document"` 도 함께 확인해
  // PWA 콜드 진입에서도 HTML 이 SWR 경로로 들어가도록 보강.
  if (event.request.mode === "navigate" || event.request.destination === "document") {
    // 캐시로 즉시 띄우는 건 탭 화면뿐이다. 로그인·가입·인증 메일 링크(/auth/*)·소개(/)·약관·관리자 등은
    // 늘 네트워크로 — 인증 링크가 지난 응답으로 덮이거나, 로그인 전후 화면이 캐시에 섞이지 않도록.
    // (탭 화면 HTML 은 사람마다 다르다 — 다른 사람 캐시본 차단은 lib/utils/session-guard.ts)
    if (!TAB_PATHS.includes(new URL(event.request.url).pathname)) return;
    event.respondWith(staleWhileRevalidateHTML(event));

    // 진입 탭 라우팅(app/layout.tsx 의 entry-route 스크립트)이 /home → /input 으로
    // 문서를 바꿀 수 있다. /input 은 평소 바텀탭 <Link> 로만 가므로 RSC 로만 오가고
    // 문서 요청이 없어 HTML_CACHE 에 **한 번도 안 담긴다** → 리다이렉트가 네트워크
    // 왕복이 돼 진입이 느려진다. 홈 문서를 내줄 때마다 /input HTML 을 백그라운드로
    // 데워, 리다이렉트 대상이 항상 캐시에서 즉시 나오게 한다.
    // 응답을 이미 반환한 뒤 waitUntil 로 도는 작업이라 사용자 경로는 건드리지 않는다.
    const path = new URL(event.request.url).pathname;
    if (path === "/home") {
      event.waitUntil(warmHtmlCache("/input"));
    }
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // 성공 응답은 캐시에 저장
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => {
        // 네트워크 실패 → 캐시에서 반환
        return caches.match(event.request).then(
          (cached) => cached ?? new Response("오프라인 상태입니다.", { status: 503 })
        );
      })
  );
});

// ── 빌드 판정 ─────────────────────────────────────────

// CDN 정적 파일로 서버의 현재 빌드를 확인한다. 동적 HTML(콜드 함수 + 인증)보다 훨씬 빨리 온다.
// 짧은 시간 안의 중복 확인(문서 이동 + 페이지 요청이 겹칠 때)은 한 번의 요청을 공유한다.
const BUILD_FILE_TTL_MS = 10_000;
const BUILD_ID_RE = /^[\w-]{1,80}$/;
let buildFileCheck = null; // { at, promise }
function fetchServerBuild() {
  const now = Date.now();
  if (buildFileCheck && now - buildFileCheck.at < BUILD_FILE_TTL_MS) return buildFileCheck.promise;
  const promise = fetch(BUILD_FILE, { cache: "no-store", credentials: "omit" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && typeof j.buildId === "string" && BUILD_ID_RE.test(j.buildId) ? j.buildId : null))
    .catch(() => null);
  buildFileCheck = { at: now, promise };
  return promise;
}

// 문서 이동 때: 캐시로 내준 문서가 지난 빌드인지 정적 파일로 바로 확인.
// 새 빌드면 페이지에 알리고 탭 화면을 데운다 (HTML 응답을 기다리지 않고 먼저 시작).
async function checkBuildOnNavigation(servedBuild, path) {
  const build = await fetchServerBuild();
  if (!build) return;
  const changed = await noteBuild(build);
  const served = await servedBuild;
  if (changed || (served && served !== build)) await onNewBuild(build, path);
}

// 페이지 메시지 (app/layout.tsx 의 build-skew). ⚠️ 형식은 app/layout.tsx 와 짝이다.
//  - somalog:hello — 페이지 스크립트가 처음 돌 때. 위 확인은 정적 파일이라 빨리 끝나서, 캐시로 내준
//    문서가 아직 client 로 잡히기 전(matchAll 에 안 나옴)에 notifyBuild 가 돌 수 있다. 그 문서가
//    알림을 놓치지 않도록 여기서 직접 답한다. 네트워크 없음.
//  - somalog:check-build — 앱이 백그라운드에서 돌아왔는데 지난 빌드인 경우 등 문서 이동 없이
//    새 배포를 알게 된 페이지가 "확인해 달라" 고 보낸다. SW 가 직접 다시 확인하고 데운다.
self.addEventListener("message", (event) => {
  const d = event.data;
  if (!d) return;
  if (d.type === "somalog:hello") {
    event.waitUntil(
      (async () => {
        const recent = buildFileCheck && Date.now() - buildFileCheck.at < BUILD_FILE_TTL_MS;
        const build = (recent && (await buildFileCheck.promise)) || (await readLatestBuild());
        // 페이지가 알게 되기 전에 SW 도 기록해 둔다 — 그 페이지의 문서 이동에 지난 빌드를 내주지 않도록
        if (build) await noteBuild(build);
        if (build && event.source) event.source.postMessage({ type: "somalog:build", buildId: build });
      })().catch(() => {})
    );
    return;
  }
  if (d.type !== "somalog:check-build") return;
  // 페이지가 방금 정적 파일에서 읽은 빌드. 동기로 먼저 기록한다 — 백그라운드에서 오래 있다 돌아오면
  // SW 는 보통 꺼져 있다가 이 메시지로 깨어나는데, 바로 뒤따르는 문서 이동이 기록보다 먼저
  // 처리되면 지난 빌드 HTML 이 나간다. 같은 출처 페이지만 보낼 수 있다 (형식만 확인).
  const sent = typeof d.buildId === "string" && BUILD_ID_RE.test(d.buildId) ? d.buildId : null;
  if (sent) serverBuild = sent;
  event.waitUntil(
    (async () => {
      const build = sent || (await fetchServerBuild());
      if (!build) return;
      const changed = await noteBuild(build);
      // 이 SW 생애에서 아직 데우지 않은 빌드면 데운다(지난 빌드 페이지가 곧 문서 이동을 보낸다).
      if (changed || handledBuild !== build) await onNewBuild(build, null);
      else await notifyBuild(build);
    })().catch(() => {})
  );
});

// HTML 안 초기 RSC 페이로드 루트 행의 빌드 ID — `0:{\"P\":null,\"b\":\"<id>\"`.
// 루트 행에 고정한다: app/layout.tsx 의 인라인 스크립트 본문에도 "b" 패턴이 들어 있다.
// 형식을 못 찾으면 null → 빌드 판정 없이 예전 SWR 그대로 동작한다.
function extractBuildId(html) {
  const m = /0:[{][^{}]{0,80}?\\?"b\\?":\\?"([\w-]+)/.exec(html);
  return m ? m[1] : null;
}

// 문서가 처음 불러오는 _next/static 자산(JS·CSS).
function extractStaticAssets(html) {
  const out = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html))) out.add(m[1]);
  return [...out];
}

let latestBuild; // undefined = 아직 안 읽음
// 이 SW 생애에서 마지막으로 확인한 서버 빌드. 동기로 갱신해 서빙 판정이 await 없이 읽는다.
// (latestBuild 는 캐시에 남긴 기록이라 SW 가 깨어날 때마다 비동기로 읽어 와야 한다)
let serverBuild = null;
async function readLatestBuild() {
  if (latestBuild !== undefined) return latestBuild;
  try {
    const res = await (await caches.open(CACHE_NAME)).match(BUILD_KEY);
    latestBuild = res ? await res.text() : null;
  } catch {
    latestBuild = null;
  }
  return latestBuild;
}

// 서버에서 받은 빌드를 기록. 바뀌었으면 true.
async function noteBuild(build) {
  if (!build) return false;
  serverBuild = build;
  const prev = await readLatestBuild();
  if (prev === build) return false;
  latestBuild = build;
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(BUILD_KEY, new Response(build, { headers: { "content-type": "text/plain" } }));
  } catch {
    // 기록 실패 — 메모리 값으로만 판단
  }
  return true;
}

// 캐시 HTML 의 빌드. 헤더가 없는 옛 항목은 본문에서 찾는다.
async function buildOfCached(response) {
  const fromHeader = response.headers.get(BUILD_HEADER);
  if (fromHeader) return fromHeader;
  try {
    return extractBuildId(await response.clone().text());
  } catch {
    return null;
  }
}

// 페이지에 서버의 현재 빌드를 알린다. 페이지는 자기 빌드와 다르면 링크를 바로 문서 이동으로
// 돌린다(app/layout.tsx 의 build-skew 스크립트) — 같으면 무시하므로 전체에 보내도 된다.
async function notifyBuild(build) {
  try {
    const clients = await self.clients.matchAll({ type: "window" });
    for (const c of clients) c.postMessage({ type: "somalog:build", buildId: build });
  } catch {
    // 무시
  }
}

let handledBuild = null;
// 새 빌드를 처음 본 순간: 페이지에 알리고, 탭 HTML·청크를 미리 받아 둔다 — 페이지가 보낼
// 문서 이동이 여기서 데운 캐시에서 즉시 나오도록. 데우기는 배포당 한 번만 돈다.
async function onNewBuild(build, skipPath) {
  await notifyBuild(build);
  if (handledBuild === build) return;
  handledBuild = build;
  // 데우기 전에 지난 빌드 HTML 부터 지운다 — 그 사이 문서 요청이 와도 지난 빌드를 내주지 않고
  // (진행 중인 데우기나 네트워크를 기다림), 데우기가 넣은 새 항목을 실수로 지우지도 않는다.
  const fresh = await purgeStaleHtml(build);
  // 이미 새 빌드로 담긴 화면은 다시 받지 않는다 (SW 가 재시작돼 같은 빌드를 다시 처리할 때 등)
  await Promise.all(
    TAB_PATHS.filter((p) => p !== skipPath && !fresh.has(p)).map((p) => warmHtmlCache(p))
  );
  await warmStaticAssets(build);
}

// 새 빌드가 아닌 HTML 캐시 항목 삭제. 서빙 경로에서 빌드를 확인하지 않아도 되도록
// (콜드 진입마다 판정 비용을 내지 않도록) 판정은 새 빌드를 본 이 시점에 한 번만 한다.
// 지금 데우는 중인 경로는 곧 새 항목이 들어오므로 건드리지 않는다.
// 남은(이미 새 빌드인) 경로 목록을 돌려준다.
async function purgeStaleHtml(build) {
  const fresh = new Set();
  try {
    const cache = await caches.open(HTML_CACHE);
    for (const req of await cache.keys()) {
      const path = new URL(req.url).pathname;
      if (warming.has(path)) continue;
      const res = await cache.match(req);
      if (res && (await buildOfCached(res)) === build) fresh.add(path);
      else await cache.delete(req);
    }
  } catch {
    // 무시 — 다음 진입의 SWR 이 결국 새 빌드로 바꾼다
  }
  return fresh;
}

// 새 빌드 탭 화면들이 처음 불러올 청크(JS·CSS)를 브라우저 HTTP 캐시에 미리 받아 둔다.
// 문서 이동 때 네트워크 없이 뜨도록. 바뀌지 않은 청크는 HTTP 캐시에서 바로 끝난다.
async function warmStaticAssets(build) {
  try {
    const cache = await caches.open(HTML_CACHE);
    const urls = new Set();
    for (const p of TAB_PATHS) {
      const res = await cache.match(self.location.origin + p);
      if (res && res.headers.get(BUILD_HEADER) === build) {
        for (const u of extractStaticAssets(await res.text())) urls.add(u);
      }
    }
    await Promise.all(
      [...urls].map(async (u) => {
        try {
          const res = await fetch(u, { credentials: "same-origin" });
          // 본문을 끝까지 받아야 HTTP 캐시에 온전히 남는다
          if (res.ok) await res.arrayBuffer();
        } catch {
          // 페이지가 필요할 때 받는다
        }
      })
    );
  } catch {
    // 무시
  }
}

// 예전 SW 는 모든 문서 이동을 캐시했다 — 탭 화면이 아닌 항목(/, /login, /auth/callback 등) 정리.
async function purgeNonTabHtml() {
  try {
    const cache = await caches.open(HTML_CACHE);
    for (const req of await cache.keys()) {
      if (!TAB_PATHS.includes(new URL(req.url).pathname)) await cache.delete(req);
    }
  } catch {
    // 무시
  }
}

// 예전 SW 가 범용 핸들러로 쌓아 둔 RSC 응답(_rsc=…) 정리.
async function purgeCachedRsc() {
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const req of await cache.keys()) {
      if (new URL(req.url).searchParams.has("_rsc")) await cache.delete(req);
    }
  } catch {
    // 무시
  }
}

// Vercel/Next.js force-dynamic 응답에 박힌 vary / cache-control / set-cookie 가
// iOS Safari 의 Cache API match 또는 후속 응답 사용에 영향을 줘 캐시 미스를
// 일으키는 게 확정됨 (vary="rsc,next-router-..." 였음). 헤더를 strip 한 클린
// 응답으로 저장해 그 변수 제거. 빌드 ID 만 자체 헤더로 붙인다.
// response 는 이 함수가 본문을 다 읽는다 — 페이지에 줄 응답이면 호출 전에 clone() 해서 넘길 것.
async function makeCleanResponseForCache(response) {
  const body = await response.blob();
  const html = await body.text();
  const build = extractBuildId(html);
  const headers = { "content-type": response.headers.get("content-type") || "text/html; charset=utf-8" };
  if (build) headers[BUILD_HEADER] = build;
  return {
    clean: new Response(body, { status: response.status, statusText: response.statusText, headers }),
    build,
    html,
  };
}

// 받은 HTML 을 캐시에 넣고 빌드를 기록한다. 새 빌드면 changed: true.
async function storeHtml(cacheKey, response) {
  const { clean, build, html } = await makeCleanResponseForCache(response);
  const cache = await caches.open(HTML_CACHE);
  await cache.put(cacheKey, clean);
  const changed = await noteBuild(build);
  return { build, html, changed };
}

// 지정한 경로의 HTML 을 HTML_CACHE 에 채운다(백그라운드 전용).
// 로그아웃 상태에서는 미들웨어가 /login 으로 307 을 내므로 response.redirected 로
// 걸러, 로그인 HTML 이 /input 자리에 잘못 캐시되는 것을 막는다.
// 같은 경로를 동시에 두 번 받지 않도록 진행 중인 작업을 공유한다:
//   stored — HTML 이 캐시에 들어간 시점 (문서 요청이 기다리는 건 이것뿐)
//   all    — 새 빌드 후속 작업까지 (waitUntil 용)
const warming = new Map();
function warmHtmlCache(path) {
  const existing = warming.get(path);
  if (existing) return existing.all;
  let markStored;
  const stored = new Promise((resolve) => (markStored = resolve));
  const all = (async () => {
    try {
      const response = await fetch(path, { credentials: "same-origin" });
      if (!response || response.status !== 200 || response.redirected) return;
      const { build, changed } = await storeHtml(self.location.origin + path, response);
      markStored();
      if (changed) await onNewBuild(build, path);
    } catch {
      // 오프라인 등 — 다음 진입에서 다시 시도
    } finally {
      markStored();
      warming.delete(path);
    }
  })();
  warming.set(path, { stored, all });
  return all;
}

async function matchHtml(cache, cacheKey, request) {
  // ignoreVary + ignoreMethod: 응답 헤더의 vary 와 method 모두 무시하고 URL 로만 매치.
  // 저장 시 헤더 strip 까지 같이 적용하므로 사실상 vary 없어야 하나 방어적으로 둠.
  return (
    (await cache.match(cacheKey, { ignoreVary: true, ignoreMethod: true })) ||
    (await cache.match(request, { ignoreSearch: true, ignoreVary: true, ignoreMethod: true }))
  );
}

async function staleWhileRevalidateHTML(event) {
  const request = event.request;
  const cache = await caches.open(HTML_CACHE);
  // 쿼리스트링으로 인한 캐시 미스/비대를 막기 위해 pathname 으로 정규화
  const url = new URL(request.url);
  const cacheKey = url.origin + url.pathname;
  let cached = await matchHtml(cache, cacheKey, request);

  // SW 가 서버의 새 빌드를 이미 아는데 캐시본이 지난 빌드면 내주지 않는다. 새 빌드 알림을 받은
  // 페이지가 보낸 문서 이동이 지난 빌드 항목 정리(purgeStaleHtml)보다 먼저 올 수 있다 — 그때
  // 지난 빌드를 내주면 새 빌드로 넘어가려던 이동이 다시 지난 빌드에 떨어진다.
  // 메모리 값과 헤더만 본다 (서빙 경로에 I/O 추가 없음. 이번 생애에 확인한 게 없으면 판정 생략).
  if (cached && serverBuild) {
    const header = cached.headers.get(BUILD_HEADER);
    if (header && header !== serverBuild) cached = undefined;
  }

  // 캐시가 없는데(첫 방문, 또는 새 빌드를 봐서 지난 빌드 항목을 지운 직후) 이 경로를 데우는
  // 중이면 그 결과를 쓴다 — 같은 HTML 을 한 번 더 받으며 기다리지 않게.
  if (!cached) {
    const pending = warming.get(url.pathname);
    if (pending) {
      await pending.stored;
      cached = await matchHtml(cache, cacheKey, request);
    }
  }
  // 내준 캐시본의 빌드 — 백그라운드 판정용. 서빙 경로에서는 기다리지 않는다.
  // (헤더가 있으면 본문 복제 없이 바로, 헤더 없는 옛 항목만 복제본에서 찾는다)
  const servedHeader = cached ? cached.headers.get(BUILD_HEADER) : null;
  const servedBuild = servedHeader
    ? Promise.resolve(servedHeader)
    : cached
      ? buildOfCached(cached.clone())
      : Promise.resolve(null);

  // 서버 빌드를 정적 파일로 먼저 확인 (아래 HTML 응답보다 훨씬 빨리 온다)
  event.waitUntil(checkBuildOnNavigation(servedBuild, url.pathname).catch(() => {}));

  const networkFetch = fetch(request).catch(() => null);
  // 캐시 저장·빌드 판정은 응답 전달과 분리 — 캐시가 없어 네트워크를 기다리는 경우에도
  // 페이지는 응답을 바로 받고, 저장·새 빌드 후속 작업은 뒤에서 돈다.
  // event.waitUntil 로 백그라운드 fetch + cache.put 이 완료될 때까지 iOS 가 SW 살려둠.
  event.waitUntil(
    networkFetch.then(async (response) => {
      if (!response || response.status !== 200) return;
      try {
        // 헤더 strip 한 클린 응답을 저장 (vary, cache-control, set-cookie 제거)
        const { build, changed } = await storeHtml(cacheKey, response.clone());
        const served = await servedBuild;
        // 캐시로 내준 문서가 지난 빌드였거나, 새 배포를 처음 봤으면
        if (build && (changed || (served && served !== build))) {
          await onNewBuild(build, url.pathname);
        }
      } catch {
        // 무시
      }
    })
  );

  // 캐시가 있으면 즉시 반환 + 백그라운드 갱신.
  if (cached) return cached;

  // 첫 방문(캐시 없음) 또는 지난 빌드 항목이 지워진 경로: 네트워크 대기
  const fresh = await networkFetch;
  if (fresh) return fresh;
  return new Response("오프라인 상태입니다.", {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
