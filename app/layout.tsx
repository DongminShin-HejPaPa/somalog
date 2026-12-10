import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { siteOrigin } from "@/lib/site";

export const metadata: Metadata = {
  // 공유 미리보기(og:image 등)의 상대 경로를 실제 도메인으로 풀기 위해
  metadataBase: new URL(siteOrigin()),
  title: "Soma Log",
  description: "AI 코치와 함께하는 다이어트 기록 앱",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Soma Log",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#1e3a5f",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className="bg-[#f8fafc] min-h-dvh">
        {/*
          진입 탭 라우팅 (홈 vs 입력). 규칙·근거는 lib/utils/entry-route.ts 참고.
          - KST 당일 첫 접속이거나 오늘 입력이 완료됐으면 → 홈 (아무것도 안 함)
          - 그 외에는 → /input

          **next/script 를 쓰지 않고 raw <script> 를 body 최상단에 둔다.**
          next/script 의 beforeInteractive 는 인라인 코드를 self.__next_s 큐에 넣어
          Next 런타임(main-app 청크)이 로드된 뒤에야 실행한다 — 프레임워크 번들을
          다 받고 나서 리다이렉트하면 이 기능의 존재 이유(속도)가 사라진다.
          raw 인라인 스크립트는 HTML 파싱 시점에 동기 실행돼, body 콘텐츠·RSC 플라이트
          스트림·하이드레이션 그 무엇보다 먼저 판정이 끝난다.

          판정 비용은 localStorage 읽기 2회 — 네트워크 0회, Intl 0회.
          "홈으로 간다" 경로는 조기 return 이라 기존 진입 속도와 완전히 동일하고,
          "입력으로 간다" 경로만 location.replace 로 문서를 바꾸는데 그 /input HTML 은
          sw.js 의 warmHtmlCache 가 미리 캐시에 채워둬 네트워크 없이 즉시 나온다.

          ⚠️ 로직 변경 시 lib/utils/entry-route.ts 의 decideEntryRoute 도 같이 고칠 것.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
            (function () {
              try {
                /* '/' 는 비로그인 소개 페이지다 (로그인 상태면 미들웨어가 /home 으로 보낸다) */
                if (location.pathname !== '/home') return;

                /* 새로고침은 '접속'이 아니다 — 홈에서 당겨서 새로고침 시 입력 탭으로 튕기지 않도록. */
                var isReload = false;
                try {
                  var e = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
                  isReload = e ? e.type === 'reload'
                    : !!(performance.navigation && performance.navigation.type === 1);
                } catch (_) {}
                if (isReload) return;

                /* 앱 안에서 일어난 문서 이동(같은 출처 referrer)도 '접속'이 아니다 —
                   배포 직후 탭 이동이 문서 교체로 바뀐 상태에서 홈 탭을 누르면 여기로 온다. */
                try {
                  if (document.referrer && new URL(document.referrer).origin === location.origin) return;
                } catch (_) {}

                /* KST(UTC+9) 오늘 — Intl 초기화 비용을 피하려고 산술로 계산 */
                var k = new Date(Date.now() + 32400000);
                var mo = k.getUTCMonth() + 1, dy = k.getUTCDate();
                var today = k.getUTCFullYear() + '-' + (mo < 10 ? '0' : '') + mo + '-' + (dy < 10 ? '0' : '') + dy;

                /* entry date 는 '인증된 홈 마운트'에서만 기록된다 → 값이 오늘이 아니면 당일 첫 접속 */
                if (localStorage.getItem('somalog_entry_date') !== today) return;
                if (localStorage.getItem('somalog_input_done_date') === today) return;

                location.replace('/input');
              } catch (_) {}
            })();
          `,
          }}
        />
        {/*
          빌드 불일치 가드 (배포 직후 첫 실행). 근거는 public/sw.js 상단 "빌드 불일치" 참고.

          SW 가 캐시로 내준 문서는 지난 배포의 빌드라, 탭을 누르면 Next 가 서버 왕복으로
          빌드가 다른 걸 확인한 **뒤에야** 문서를 통째로 다시 받는다. 그동안 화면은 아무 반응이
          없어 여러 번 누르게 되고, 누를 때마다 이동이 처음부터 다시 시작됐다.

          서버의 현재 빌드는 두 곳에서 안다:
          - CDN 정적 파일 /build-id.json (next.config.ts 가 빌드 때 생성) — 함수 없이 엣지에서 바로 온다.
            백그라운드에서 돌아올 때(문서 이동이 없어 SW 가 모르는 경우) 페이지가 직접 확인한다.
          - SW 알림 (postMessage {type:'somalog:build'}) — SW 는 문서 이동 때마다 같은 파일로 확인한다.
            켤 때는 페이지가 'somalog:hello' 로 그 결과를 받아 온다 (시작 요청 추가 없음).
          지난 빌드로 확인되면 링크를 누르는 즉시 문서 이동으로 보낸다 — 서버 왕복 없이, SW 가 미리
          데워 둔 새 빌드 HTML·청크가 캐시에서 바로 나온다. 한 번 넘어가면 새 빌드라 다시 SPA 이동이다.
          페이지가 먼저 알게 되면 SW 에 확인을 부탁해(somalog:check-build) 데우기를 시작시킨다.

          빌드가 같으면(평소) 클릭 핸들러는 첫 줄에서 바로 빠진다 — 평소 탭 이동엔 영향 없음.
          하이드레이션 전에도 동작해야 해서 entry-route 와 같은 raw 인라인 스크립트로 둔다.
          ⚠️ 메시지 형식 'somalog:build' / 'somalog:hello' / 'somalog:check-build' 는 public/sw.js 와 짝이다.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
            (function () {
              try {
                var sw = navigator.serviceWorker || null;
                var latest = null;
                var going = null;
                var lastCheck = 0;
                var checking = false;

                /* 이 문서의 Next 빌드 ID — 초기 RSC 페이로드 루트 행 0:{"P":…,"b":"<id>"}.
                   루트 행에 고정한다: 이 스크립트 본문도 페이로드에 실려 있어 "b" 만 찾으면 자기 자신이 걸린다. */
                function ownBuild() {
                  var q = self.__next_f;
                  if (!q) return null;
                  for (var i = 0; i < q.length; i++) {
                    var s = q[i] && q[i][1];
                    if (typeof s !== 'string') continue;
                    var m = s.match(/0:[{][^{}]{0,80}?"b":"([A-Za-z0-9_-]+)"/);
                    if (m) return m[1];
                  }
                  return null;
                }
                function isStale() {
                  if (!latest) return false;
                  var own = ownBuild();
                  return !!own && own !== latest;
                }

                /* 서버의 현재 빌드를 CDN 정적 파일로 확인 (백그라운드 복귀 때). 지난 빌드면 SW 에
                   데우기를 부탁한다. 복귀가 잦아도 30초에 한 번만. (평소엔 빌드가 같아 아무 일도 없다) */
                function check() {
                  var now = Date.now();
                  if (checking || now - lastCheck < 30000) return;
                  checking = true;
                  lastCheck = now;
                  fetch('/build-id.json', { cache: 'no-store', credentials: 'omit' })
                    .then(function (r) { return r.ok ? r.json() : null; })
                    .then(function (j) {
                      if (!j || typeof j.buildId !== 'string') return;
                      latest = j.buildId;
                      if (isStale() && sw && sw.controller) sw.controller.postMessage({ type: 'somalog:check-build', buildId: j.buildId });
                    })
                    .catch(function () {})
                    .then(function () { checking = false; });
                }

                if (sw) {
                  sw.addEventListener('message', function (e) {
                    var d = e.data;
                    if (d && d.type === 'somalog:build' && d.buildId) latest = d.buildId;
                  });
                  /* 리스너를 문서 파싱 중에 붙이고 큐를 바로 연다 — 그 전에 온 메시지도 여기로 전달된다 */
                  try { sw.startMessages(); } catch (_) {}
                }

                /* 켤 때는 직접 확인하지 않는다 — 앱 시작 요청을 하나도 늘리지 않으려고.
                   SW 가 있으면 이 문서를 내주면서 이미 확인했다: 그 결과만 받아 온다(네트워크 없음).
                   SW 가 없으면 이 문서는 방금 서버에서 온 것이라 최신이다. */
                if (sw && sw.controller) {
                  lastCheck = Date.now();
                  try { sw.controller.postMessage({ type: 'somalog:hello' }); } catch (_) {}
                }
                /* PWA 를 앱 전환기로 다시 열면 문서 이동이 없다 — 그 사이 배포됐는지 여기서 확인 */
                document.addEventListener('visibilitychange', function () {
                  if (document.visibilityState === 'visible') check();
                });

                /* 뒤로 가기로 이 문서가 bfcache 에서 되살아나면 진행 중 표시를 비운다
                   (안 비우면 방금 간 탭을 다시 눌러도 '이미 가는 중'으로 무시된다) */
                window.addEventListener('pageshow', function (e) {
                  if (!e.persisted) return;
                  going = null;
                  var p = document.querySelector('a[data-nav-pending]');
                  if (p) p.removeAttribute('data-nav-pending');
                  check();
                });

                window.addEventListener('click', function (e) {
                  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  if (!isStale()) return;
                  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
                  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
                  var u = new URL(a.href, location.href);
                  if (u.origin !== location.origin) return;
                  var samePage = u.pathname === location.pathname && u.search === location.search;
                  if (samePage && u.hash) return;
                  e.preventDefault();
                  e.stopPropagation();
                  /* 같은 화면이거나 이미 그리로 가는 중이면 다시 시작하지 않는다 (연타로 이동이 리셋되던 문제) */
                  if (samePage || u.href === going) return;
                  going = u.href;
                  /* 누른 탭을 즉시 활성으로 보여 준다 (globals.css 의 data-nav-pending) */
                  var prev = document.querySelector('a[data-nav-pending]');
                  if (prev) prev.removeAttribute('data-nav-pending');
                  a.setAttribute('data-nav-pending', '');
                  location.assign(u.href);
                }, true);
              } catch (_) {}
            })();
          `,
          }}
        />
        <div className="mx-auto max-w-[480px] min-h-dvh bg-white relative shadow-sm">
          {children}
        </div>
        {/*
          SW 등록 + 영속 스토리지 요청을 inline script 로 처리 (familyTime sw-register 동일 패턴).
          이전엔 React useEffect 안에서 등록했는데, 그 경우 하이드레이션 끝나야 SW 가
          업데이트 감지·활성화돼 새 SW 로의 전환이 늦었음. inline + window.load 로 옮겨
          페이지 로드 직후 즉시 동작.
          storage.persist() 는 familyTime 이 push/IDB 로 암묵적으로 받는 iOS persistence
          를 우리는 표준 API 로 명시 요청. PWA-installed 사이트는 iOS Safari 16+ 에서
          프롬프트 없이 승인되는 것이 일반적.
        */}
        <Script
          id="sw-register"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js')
                    .then(function(reg) { console.log('[SW] 등록 완료:', reg.scope); })
                    .catch(function(err) { console.warn('[SW] 등록 실패:', err); });
                });
              }
              if (navigator.storage && typeof navigator.storage.persist === 'function') {
                navigator.storage.persist().then(function(granted) {
                  console.log('[storage] persist:', granted);
                }).catch(function() {});
              }
              /* IDB keep-alive 시그널 — 가설: iOS 가 IDB 사용 origin 을 stateful
                 한 앱으로 분류해 SW/Cache evict 우선순위에서 후순위로 둘 가능성.
                 familyTime 은 push state/messages 로 IDB 를 무겁게 쓰지만 우리는
                 push 가 없어 같은 시그널 없음. 최소 IDB 쓰기 한 번이라도 우대
                 받는지 시험. 효과 보장 안 됨. 실패 시 silent. */
              try {
                var req = indexedDB.open('somalog_keepalive', 1);
                req.onupgradeneeded = function(e) {
                  var db = e.target.result;
                  if (!db.objectStoreNames.contains('signals')) {
                    db.createObjectStore('signals');
                  }
                };
                req.onsuccess = function(e) {
                  try {
                    var db = e.target.result;
                    var tx = db.transaction('signals', 'readwrite');
                    tx.objectStore('signals').put(Date.now(), 'lastOpen');
                  } catch (_) {}
                };
              } catch (_) {}
            `,
          }}
        />
      </body>
    </html>
  );
}
