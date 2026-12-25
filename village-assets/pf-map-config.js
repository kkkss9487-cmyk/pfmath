// PF 에이전트 마을 — 고해상도 4계절 배경 & 2존(마을 ↔ 내 집) 맵 전환 설정표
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

  // 동쪽 길 건너 '내 집(개인일상 하우스)' 전용 배경
  const HOME_BACKGROUND = 'assets/village/bg_hd_home.webp';

  // 주요 지형 좌표 (논리 좌표계 544×306 기준)
  const LANDMARKS = {
    fountain: { x: 274, y: 144 },
    plaza: { x: 274, y: 188 },      // 선생님 기본 대기 위치 (중앙 분수대 앞 돌광장)
    pond: { x: 267, y: 254 },
    roadY: 152,                     // 동↔서 가로 돌길 중심 Y
    roadX: 274                      // 남↔북 세로 돌길 중심 X
  };

  // 마을 ↔ 내 집(개인일상 하우스) 동쪽 포털 좌표
  const PORTAL = {
    villageToHome: { triggerX: 522, yMin: 104, yMax: 206, signX: 516, signY: 148, returnX: 486, returnY: 152 },
    homeToVillage: { triggerX: 44, yMin: 112, yMax: 194, signX: 56, signY: 148, enterX: 88, enterY: 154 },
    homeDailyPos: { x: 358, y: 172 },
    // 북쪽 돌길 ↔ 학생 마을 (학생 마을은 아래쪽 가운데로 들어온다)
    villageToStudents: { triggerY: 44, xMin: 246, xMax: 302, signX: 274, signY: 58, returnX: 274, returnY: 78 },
    studentsToVillage: { triggerY: 299, xMin: 234, xMax: 314, signX: 274, signY: 298, enterX: 274, enterY: 288 }
  };

  const HUBS = {
    north: { x: 274, y: 102 },
    south: { x: 274, y: 188 },
    west: { x: 214, y: 152 },
    east: { x: 334, y: 152 }
  };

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

    if (Math.hypot(fx - HUBS.south.x, fy - HUBS.south.y) > 26 && Math.abs(fy - LANDMARKS.roadY) > 18) {
      push(fx, LANDMARKS.roadY);
    }

    const goWest = nearLeft || (fx < LANDMARKS.roadX - 18 && !nearRight);
    const goEast = nearRight || (fx > LANDMARKS.roadX + 18 && !nearLeft);

    if (Math.hypot(fx - HUBS.south.x, fy - HUBS.south.y) <= 28) {
      if (goWest) push(HUBS.west.x, HUBS.west.y);
      else if (goEast) push(HUBS.east.x, HUBS.east.y);
      else push(HUBS.east.x, HUBS.east.y);
    } else if ((fx < LANDMARKS.roadX - 20 && tx > LANDMARKS.roadX + 20) || (fx > LANDMARKS.roadX + 20 && tx < LANDMARKS.roadX - 20)) {
      push(fx < LANDMARKS.roadX ? HUBS.west.x : HUBS.east.x, LANDMARKS.roadY);
      push(HUBS.south.x, HUBS.south.y);
      push(tx < LANDMARKS.roadX ? HUBS.west.x : HUBS.east.x, LANDMARKS.roadY);
    }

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
    HOME_BACKGROUND,
    LANDMARKS,
    PORTAL,
    HUBS,
    buildStonePath
  };
})();

// 3존 맵 관리자 (마을 'village' ↔ 동쪽 내 집 'home' · 북쪽 학생 마을 'students')
window.PF_ZONE = (function () {
  'use strict';
  let current = 'village';
  let lastSwitchAt = 0;

  function isVisible(agentId) {
    if (!agentId) return current === 'village';
    if (current === 'students') return false;   // 학생 마을에는 에이전트 주민이 없다
    if (current === 'home') return agentId === 'daily';
    return agentId !== 'daily';
  }

  function flashCurtain(direction) {
    let el = document.getElementById('pfZoneFade');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pfZoneFade';
      document.body.appendChild(el);
    }
    el.className = 'pf-zone-fade ' + direction;
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.remove('on'); }, 360);
  }

  function set(nextZone, opts) {
    const z = nextZone === 'home' || nextZone === 'students' ? nextZone : 'village';
    const now = performance.now();
    if (z === current) return false;
    if (!(opts && opts.force) && now - lastSwitchAt < 550) return false;
    lastSwitchAt = now;
    const prev = current;
    current = z;
    flashCurtain('to-' + z);
    window.dispatchEvent(new CustomEvent('pf-zone-change', { detail: { zone: z, prev } }));
    if (typeof toast === 'function' && !(opts && opts.silent)) {
      toast(z === 'home' ? '🏡 내 집 (개인일상 하우스)으로 들어왔어요!' : z === 'students' ? '🎓 PF 학생 마을에 도착했어요!' : '🌳 PF 에이전트 마을로 나왔어요!');
    }
    return true;
  }

  return {
    get current() { return current; },
    isVisible,
    set,
    toggle: () => set(current === 'village' ? 'home' : 'village')
  };
})();
