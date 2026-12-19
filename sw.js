/* PF math 최소 서비스워커
 * - 목적: 홈 화면 "앱 설치" 조건만 충족 (설치된 앱은 새 탭 대신 같은 창을 다시 엶)
 * - 캐시 없음, 요청 가로채기 없음: fetch 에서 respondWith 를 부르지 않으므로 모든 요청은 브라우저가 평소처럼 처리
 * - 예전 캐시가 생겨도 activate 때 모두 지움 (화면 꼬임 방지)
 */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); })
      .catch(function () {})
      .then(function () { return self.clients.claim(); })
  );
});

// 패스스루: 아무것도 하지 않음 (일부 브라우저의 설치 조건용 fetch 핸들러)
self.addEventListener('fetch', function () {});
