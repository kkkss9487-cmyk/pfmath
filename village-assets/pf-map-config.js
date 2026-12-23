// PF 에이전트 마을 — 고해상도 4계절 배경 레이어 & 광장·돌길·방 좌표 설정표
// 새 고해상도 4계절 일러스트를 교체할 때 assets/village/bg_hd_<계절>.webp 파일만 갈아 끼우면 즉시 반영된다.
window.PF_MAP_CONFIG = (function () {
  'use strict';
  const W = 544;
  const H = 306;

  // 고해상도 파스텔 일러스트 4계절 경로 (1순위) + 기존 배경 폴백 (2순위)
  const HD_BACKGROUNDS = {
    spring: 'assets/village/bg_hd_spring.webp',
    summer: 'assets/village/bg_hd_summer.webp',
    autumn: 'assets/village/bg_hd_autumn.webp',
    winter: 'assets/village/bg_hd_winter.webp',
    default: 'assets/village/bg_hd_spring.webp'
  };

  const LEGACY_BACKGROUNDS = {
    spring: 'assets/village/bg_spring.jpg',
    summer: 'assets/village/bg_summer.jpg',
    autumn: 'assets/village/bg_autumn.jpg',
    winter: 'assets/village/bg_winter.jpg',
    default: 'village-assets/web/art/background.png'
  };

  // 주요 지형 좌표 (논리 좌표계 544×306 기준)
  const LANDMARKS = {
    fountain: { x: 274, y: 144 },
    plaza: { x: 274, y: 188 },      // 원장님 평소 대기 위치 (중앙 분수대 앞 돌광장)
    pond: { x: 267, y: 254 },
    roadY: 152,                     // 동↔서 가로 돌길 중심 Y
    roadX: 274                      // 남↔북 세로 돌길 중심 X
  };

  // 돌길 교차점 (분수대·연못을 가로지르지 않고 돌길을 따라 자연스럽게 우회)
  const HUBS = {
    north: { x: 274, y: 102 },
    south: { x: 274, y: 188 },
    west: { x: 214, y: 152 },
    east: { x: 334, y: 152 }
  };

  // 출발지 → 목표 방까지 마을 돌길을 따라가는 경유점 계산
  function buildStonePath(from, target) {
    const pts = [];
    const push = (x, y) => {
      const rx = Math.max(18, Math.min(W - 18, Math.round(x)));
      const ry = Math.max(30, Math.min(H - 12, Math.round(y)));
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last.x - rx, last.y - ry) > 6) pts.push({ x: rx, y: ry });
    };

    const fx = from.x, fy = from.y;
    const tx = target.x, ty = target.y;
    const nearLeft = tx < LANDMARKS.roadX - 24;
    const nearRight = tx > LANDMARKS.roadX + 24;

    // 1) 현재 위치가 중앙 광장/돌길 밖이면 가까운 가로 돌길로 복귀
    if (Math.hypot(fx - HUBS.south.x, fy - HUBS.south.y) > 26 && Math.abs(fy - LANDMARKS.roadY) > 18) {
      push(fx, LANDMARKS.roadY);
    }

    // 2) 분수대 중앙 충돌 방지: 동/서 광장 외곽 허브 경유
    const goWest = nearLeft || (fx < LANDMARKS.roadX - 18 && !nearRight);
    const goEast = nearRight || (fx > LANDMARKS.roadX + 18 && !nearLeft);

    if (Math.hypot(fx - HUBS.south.x, fy - HUBS.south.y) <= 28) {
      // 광장(남쪽)에서 출발 → 좌/우 광장 둘레 돌길로
      if (goWest) push(HUBS.west.x, HUBS.west.y);
      else if (goEast) push(HUBS.east.x, HUBS.east.y);
      else push(HUBS.east.x, HUBS.east.y);
    } else if ((fx < LANDMARKS.roadX - 20 && tx > LANDMARKS.roadX + 20) || (fx > LANDMARKS.roadX + 20 && tx < LANDMARKS.roadX - 20)) {
      // 서쪽 ↔ 동쪽 횡단 시 남쪽 광장 돌길 경유
      push(fx < LANDMARKS.roadX ? HUBS.west.x : HUBS.east.x, LANDMARKS.roadY);
      push(HUBS.south.x, HUBS.south.y);
      push(tx < LANDMARKS.roadX ? HUBS.west.x : HUBS.east.x, LANDMARKS.roadY);
    }

    // 3) 목표 방 앞 가로 돌길 지점 → 방 앞 최종 도착점
    if (Math.hypot(tx - HUBS.south.x, ty - HUBS.south.y) <= 20) {
      push(HUBS.south.x, HUBS.south.y);
    } else {
      if (nearLeft) push(Math.min(HUBS.west.x, tx), LANDMARKS.roadY);
      else if (nearRight) push(Math.max(HUBS.east.x, tx), LANDMARKS.roadY);
      else push(LANDMARKS.roadX, ty < LANDMARKS.roadY ? HUBS.north.y : HUBS.south.y);
      push(tx, ty);
    }

    return pts;
  }

  return {
    W,
    H,
    HD_BACKGROUNDS,
    LEGACY_BACKGROUNDS,
    LANDMARKS,
    HUBS,
    buildStonePath
  };
})();
