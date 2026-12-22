/* PF 출석부 독립 PWA 최소 서비스워커
 * - 목적: /pfmath/att/ 단독 스코프 PWA 설치 조건 충족
 * - 캐시 없음, 요청 가로채기 없음
 */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function () {});
