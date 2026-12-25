// PF 에이전트 마을 — '선생님' 이동형 아바타 (pf-teacher.js)
// - 방향키(↑↓←→) / WASD 로 마을을 자유롭게 걸어 다닐 수 있다.
// - 주민 가까이 다가가면 '💬 [Space] ○○에게 말 걸기' 안내가 뜨고, Space/Enter/E 로 바로 대화·지시 전달!
// - 방 클릭·새 요청·8단계 자동검수 배정 시에도 돌길을 따라 걸어가 두루마리·반짝임 전달 연출을 수행한다.
(function () {
  'use strict';

  const DEFAULT_IMG = 'assets/village/teacher_avatar.png';
  const STORAGE_KEY = 'pfV4.teacherAvatar';
  const NAME_KEY = 'pfV4.teacherName';
  const HIDE_TAG_KEY = 'pfV4.teacherHideTag';
  const SPEED = 82;           // 자동 이동 속도 (세계 좌표/초)
  const MANUAL_SPEED = 100;   // 키보드 직접 이동 속도 (세계 좌표/초)
  const DELIVER_MS = 2200;    // 전달 연출 유지 시간
  const SPRITE_H = 38;        // 마을 주민들과 조화로운 아바타 키
  const TALK_RADIUS = 50;     // 말 걸기 감지 거리 (세계 좌표)

  const CFG = window.PF_MAP_CONFIG || {
    W: 544,
    H: 306,
    LANDMARKS: { plaza: { x: 274, y: 188 }, fountain: { x: 274, y: 144 }, pond: { x: 267, y: 254 }, roadX: 274, roadY: 152 },
    buildStonePath: (a, b) => [{ x: b.x, y: b.y }]
  };

  const HOME = { x: CFG.LANDMARKS.plaza.x, y: CFG.LANDMARKS.plaza.y };
  const OBSTACLES = [
    { x: (CFG.LANDMARKS.fountain && CFG.LANDMARKS.fountain.x) || 274, y: (CFG.LANDMARKS.fountain && CFG.LANDMARKS.fountain.y) || 144, r: 22 },
    { x: (CFG.LANDMARKS.pond && CFG.LANDMARKS.pond.x) || 267, y: (CFG.LANDMARKS.pond && CFG.LANDMARKS.pond.y) || 254, r: 20 }
  ];

  const avatarImg = new Image();
  let avatarReady = false;
  avatarImg.onload = () => { avatarReady = avatarImg.naturalWidth > 0; };
  avatarImg.onerror = () => { avatarReady = false; };

  function getTeacherName() {
    try {
      const v = (localStorage.getItem(NAME_KEY) || '').trim();
      return v || '선생님';
    } catch (e) { return '선생님'; }
  }

  function isTagHidden() {
    try { return localStorage.getItem(HIDE_TAG_KEY) === '1'; } catch (e) { return false; }
  }

  function loadAvatarSource() {
    let custom = '';
    try { custom = localStorage.getItem(STORAGE_KEY) || ''; } catch (e) {}
    avatarReady = false;
    avatarImg.src = custom || (DEFAULT_IMG + '?v=2');
  }
  loadAvatarSource();

  // 아바타 상태
  const T = {
    x: HOME.x,
    y: HOME.y,
    flip: false,
    state: 'idle',        // idle | manual | walking_to | delivering | walking_back
    returnAfterDeliver: true,
    waypoints: [],
    gait: 0,
    targetId: '',
    targetX: HOME.x,
    targetY: HOME.y,
    deliverUntil: 0,
    deliverStarted: 0,
    bubbleText: '',
    kind: 'order',        // order | check | autoqa | shop
    queue: [],
    lastIdleLook: 0,
    nearRoom: null,       // { id, building, x, y, dist }
    hasMovedManually: false,
    tagEl: null,
    bubEl: null,
    promptEl: null,
    hintEl: null,
    portalEl: null,
    northEl: null
  };

  // 키보드 입력 상태
  const keysDown = new Set();

  function keyToDir(e) {
    const k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') return 'up';
    if (k === 'ArrowDown' || k === 's' || k === 'S') return 'down';
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') return 'left';
    if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
    return '';
  }

  function isUiBlocked() {
    const ae = document.activeElement;
    if (ae && (ae.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) return true;
    const checks = ['pfModal', 'panel', 'outside', 'org'];
    for (const id of checks) {
      const node = document.getElementById(id);
      if (node && node.classList.contains('open')) return true;
    }
    const visChecks = ['pfTalkDlg', 'pfTeacherDlg', 'pfStudentDlg', 'confirm', 'ilchon', 'mailbox', 'csbox'];
    for (const id of visChecks) {
      const node = document.getElementById(id);
      if (node && node.style.display && node.style.display !== 'none') return true;
    }
    return false;
  }

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape') {
      const td = document.getElementById('pfTeacherDlg');
      if (td && td.style.display !== 'none') { td.style.display = 'none'; return; }
      if (window.STUDENTS && window.STUDENTS.close()) return;
      if (window.PF_UI && typeof window.PF_UI.closeTalk === 'function') window.PF_UI.closeTalk();
      return;
    }

    if (isUiBlocked()) return;

    const dir = keyToDir(e);
    if (dir) {
      e.preventDefault();
      keysDown.add(dir);
      T.hasMovedManually = true;
      T.waypoints = [];
      T.queue = [];
      if (T.state !== 'manual') {
        T.state = 'manual';
        T.bubbleText = '';
      }
      return;
    }

    if ((e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') && T.nearRoom) {
      e.preventDefault();
      keysDown.clear();
      if (T.state === 'manual') T.state = 'idle';
      T.flip = T.nearRoom.x < T.x;
      talkToNear();
    }
  });

  window.addEventListener('keyup', e => {
    const dir = keyToDir(e);
    if (dir) keysDown.delete(dir);
  });

  function clearKeys() { keysDown.clear(); }
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', clearKeys);

  const zone = () => (window.PF_ZONE ? window.PF_ZONE.current : 'village');

  // 가까운 상대에게 말 걸기: 학생이면 관리 팝업, 방이면 대화창
  function talkToNear() {
    const near = T.nearRoom;
    if (!near) return;
    if (near.student) window.STUDENTS.open(near.id);
    else if (window.PF_UI && typeof window.PF_UI.openTalk === 'function') window.PF_UI.openTalk(near.id);
    else if (typeof openPanel === 'function') openPanel(near.id);
  }

  function getPeopleMap() {
    return typeof people !== 'undefined' ? people : null;
  }

  function refreshTagAppearance() {
    if (!T.tagEl) return;
    const hide = isTagHidden();
    T.tagEl.style.display = hide ? 'none' : 'flex';
    const sp = T.tagEl.querySelector('span');
    if (sp) sp.textContent = getTeacherName();
  }

  function ensureOverlayEls() {
    const ov = document.getElementById('overlay');
    if (!ov) return;
    if (!T.tagEl) {
      const tag = document.createElement('div');
      tag.className = 'tag pf-teacher-tag';
      tag.title = '내 아바타 (클릭해 이름·이미지 변경)';
      const ico = document.createElement('i');
      ico.textContent = '✨';
      const sp = document.createElement('span');
      sp.textContent = getTeacherName();
      tag.append(ico, sp);
      tag.onclick = e => {
        e.stopPropagation();
        openAvatarPicker();
      };
      ov.appendChild(tag);
      T.tagEl = tag;
      refreshTagAppearance();
    }
    if (!T.bubEl) {
      const bub = document.createElement('div');
      bub.className = 'bubble pf-teacher-bub';
      bub.style.display = 'none';
      ov.appendChild(bub);
      T.bubEl = bub;
    }
    if (!T.promptEl) {
      const pr = document.createElement('button');
      pr.type = 'button';
      pr.id = 'pfTalkPrompt';
      pr.className = 'pf-talk-prompt';
      pr.style.display = 'none';
      pr.onclick = e => {
        e.stopPropagation();
        talkToNear();
      };
      ov.appendChild(pr);
      T.promptEl = pr;
    }
    if (!T.hintEl) {
      const hint = document.createElement('div');
      hint.id = 'pfKeyHint';
      hint.className = 'pf-key-hint';
      hint.textContent = '⌨️ 방향키 / WASD 이동 · Space 말 걸기 · 오른쪽 길 → 내 집';
      ov.appendChild(hint);
      T.hintEl = hint;
    }
    if (!T.portalEl) {
      const po = document.createElement('button');
      po.type = 'button';
      po.id = 'pfPortalBtn';
      po.className = 'pf-portal-sign';
      po.onclick = e => {
        e.stopPropagation();
        if (window.PF_ZONE) window.PF_ZONE.toggle();
      };
      ov.appendChild(po);
      T.portalEl = po;
    }
    if (!T.northEl) {
      const no = document.createElement('button');
      no.type = 'button';
      no.id = 'pfNorthBtn';
      no.className = 'pf-portal-sign to-students';
      no.textContent = '🎓 학생 마을로 ↑';
      no.onclick = e => {
        e.stopPropagation();
        if (window.PF_ZONE) window.PF_ZONE.set('students');
      };
      ov.appendChild(no);
      T.northEl = no;
    }
  }

  function targetCoords(roomId) {
    const ppl = getPeopleMap();
    const p = ppl && ppl.get(roomId);
    if (p) return { x: p.x, y: p.y, person: p };
    const r = window.PF && window.PF.roomOf && window.PF.roomOf(roomId);
    if (r) return { x: r.x, y: r.y, person: null };
    return null;
  }

  function findNearestRoom() {
    if (zone() === 'students') return window.STUDENTS ? window.STUDENTS.nearest(T.x, T.y) : null;
    const rooms = (window.PF && window.PF.ROOMS) || [];
    let best = null;
    for (const r of rooms) {
      if (window.PF_ZONE && !window.PF_ZONE.isVisible(r.id)) continue;
      const tc = targetCoords(r.id);
      if (!tc) continue;
      const dist = Math.hypot(tc.x - T.x, tc.y - T.y);
      if (dist <= TALK_RADIUS && (!best || dist < best.dist)) {
        best = { id: r.id, building: r.building, name: r.name, x: tc.x, y: tc.y, dist };
      }
    }
    return best;
  }

  function clampAndSlide(nx, ny) {
    const inHome = !!(window.PF_ZONE && window.PF_ZONE.current === 'home');
    if (inHome) {
      // 내 집(개인일상 하우스) 실내 이동 영역 (왼쪽 출입문 y=112~194 열림)
      const inDoorBand = ny >= 112 && ny <= 194;
      const minX = inDoorBand ? 18 : 66;
      const x = Math.max(minX, Math.min(498, nx));
      const y = Math.max(88, Math.min(280, ny));
      return { x, y };
    }
    if (zone() === 'students') return { x: Math.max(14, Math.min(CFG.W - 14, nx)), y: Math.max(44, Math.min(CFG.H - 4, ny)) };
    let x = Math.max(16, Math.min(CFG.W - 14, nx));
    let y = Math.max(28, Math.min(CFG.H - 10, ny));
    for (const ob of OBSTACLES) {
      // 정면으로 부딪히면 제자리에 걸리므로 옆으로 살짝 밀어 돌아가게 한다 (분수대 → 북쪽 길)
      const dx = Math.abs(x - ob.x) < 4 ? (x < ob.x ? -4 : 4) : x - ob.x;
      const dy = y - ob.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < ob.r) {
        x = ob.x + (dx / d) * ob.r;
        y = ob.y + (dy / d) * ob.r;
      }
    }
    return { x, y };
  }

  // 존 전환 시 출입문 좌표로 자연스럽게 배치 & 이전 구역 잔상 제거
  window.addEventListener('pf-zone-change', e => {
    const z = e.detail && e.detail.zone;
    const p = CFG.PORTAL || {
      villageToHome: { returnX: 486, returnY: 152 },
      homeToVillage: { enterX: 88, enterY: 154 }
    };
    T.waypoints = [];
    T.queue = [];
    T.state = 'idle';
    T.bubbleText = '';
    T.nearRoom = null;
    T.targetId = '';
    if (T.promptEl) T.promptEl.style.display = 'none';
    if (T.bubEl) T.bubEl.style.display = 'none';
    if (z === 'home') {
      T.x = p.homeToVillage.enterX;
      T.y = p.homeToVillage.enterY;
      T.flip = false;
    } else if (z === 'students') {
      T.x = p.studentsToVillage.enterX;
      T.y = p.studentsToVillage.enterY;
      T.flip = false;
    } else if (e.detail.prev === 'students') {
      T.x = p.villageToStudents.returnX;
      T.y = p.villageToStudents.returnY;
      T.flip = false;
    } else {
      T.x = p.villageToHome.returnX;
      T.y = p.villageToHome.returnY;
      T.flip = true;
    }
  });

  function startMission(mission) {
    const tc = targetCoords(mission.roomId);
    if (!tc) return;
    const distNow = Math.hypot(tc.x - T.x, tc.y - T.y);
    T.targetId = mission.roomId;
    T.targetX = tc.x;
    T.targetY = tc.y;
    T.bubbleText = mission.label || '📜 요청 전달!';
    T.kind = mission.kind || 'order';
    T.returnAfterDeliver = mission.returnHome !== false;

    // 이미 바로 옆에 서 있으면 제자리에서 바로 전달 연출!
    if (distNow <= TALK_RADIUS + 14) {
      T.flip = tc.x < T.x;
      if (tc.person) tc.person.wave = performance.now() + 2400;
      T.state = 'delivering';
      T.deliverStarted = performance.now();
      T.deliverUntil = T.deliverStarted + DELIVER_MS;
      T.waypoints = [];
      return;
    }

    const inHome = !!(window.PF_ZONE && window.PF_ZONE.current === 'home');
    const offsetX = tc.x < CFG.LANDMARKS.roadX ? 24 : -24;
    const dest = clampAndSlide(tc.x + offsetX, tc.y + 3);
    T.waypoints = inHome ? [dest] : CFG.buildStonePath({ x: T.x, y: T.y }, dest);
    T.state = 'walking_to';
    T.gait = 0;
  }

  function startReturnHome() {
    T.targetId = '';
    T.bubbleText = '';
    const inHome = !!(window.PF_ZONE && window.PF_ZONE.current === 'home');
    T.waypoints = inHome ? [{ x: 252, y: 170 }] : zone() === 'students' ? [{ x: 274, y: 288 }] : CFG.buildStonePath({ x: T.x, y: T.y }, HOME);
    T.state = 'walking_back';
  }

  // 외부 호출 API: 방 클릭·새 요청·자동검수·말 걸기 지시 전달
  function visit(roomId, label, kind, opts) {
    if (!roomId) return;
    if (window.PF_ZONE && !window.PF_ZONE.isVisible(roomId)) {
      const rm = window.PF && window.PF.roomOf && window.PF.roomOf(roomId);
      if (typeof toast === 'function' && rm) toast(`📨 ${rm.building}에 전달 완료! (${label || '접수됨'})`);
      return;
    }
    const stayHere = !!(opts && opts.stayHere);
    const mission = {
      roomId,
      label: label || (kind === 'autoqa' ? '🤖 자동검수 전달!' : kind === 'shop' ? '🛒 쇼핑 지시 전달!' : kind === 'check' ? '👋 지시 확인!' : '📜 요청 전달!'),
      kind: kind || 'order',
      returnHome: !stayHere
    };
    if (T.state === 'idle' || T.state === 'walking_back' || T.state === 'manual') {
      startMission(mission);
    } else {
      if (T.targetId === roomId && (T.state === 'walking_to' || T.state === 'delivering')) {
        T.bubbleText = mission.label;
        T.kind = mission.kind;
        if (stayHere) T.returnAfterDeliver = false;
        return;
      }
      if (T.queue.length < 4 && !T.queue.some(q => q.roomId === roomId)) {
        T.queue.push(mission);
      }
    }
  }

  function followWaypoints(dt) {
    if (!T.waypoints.length) return true;
    const wp = T.waypoints[0];
    const dx = wp.x - T.x;
    const dy = wp.y - T.y;
    const dist = Math.hypot(dx, dy);
    const step = SPEED * dt;
    if (Math.abs(dx) > 0.6) T.flip = dx < 0;
    T.gait += dt;

    if (dist <= step + 0.5) {
      T.x = wp.x;
      T.y = wp.y;
      T.waypoints.shift();
      return T.waypoints.length === 0;
    }
    T.x += (dx / dist) * step;
    T.y += (dy / dist) * step;
    return false;
  }

  function drawNearbyRing(ctx, now) {
    if (!T.nearRoom || isUiBlocked()) return;
    const pulse = 0.5 + 0.5 * Math.sin(now / 220);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 211, 90, ${0.55 + pulse * 0.4})`;
    ctx.fillStyle = `rgba(255, 232, 130, ${0.12 + pulse * 0.08})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(T.nearRoom.x, T.nearRoom.y + 1, 14 + pulse * 2.5, 5.2 + pulse * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTeacherSprite(ctx, now) {
    const moving = T.state === 'walking_to' || T.state === 'walking_back' || (T.state === 'manual' && keysDown.size > 0);
    const delivering = T.state === 'delivering';

    const hop = moving ? Math.abs(Math.sin(T.gait * 11)) * 4.2 : delivering ? Math.abs(Math.sin(now / 220)) * 1.8 : 0;
    const tilt = moving ? Math.sin(T.gait * 11) * 0.065 : 0;
    const breathY = moving ? 1 : 1 + Math.sin(now / 520) * 0.025;
    const breathX = moving ? 1 : 1 - Math.sin(now / 520) * 0.015;

    ctx.save();
    const shScale = Math.max(0.68, 1 - hop * 0.055);
    ctx.fillStyle = 'rgba(42, 28, 18, 0.28)';
    ctx.beginPath();
    ctx.ellipse(T.x, T.y + 1, 10.5 * shScale, 3.6 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (delivering) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 150);
      ctx.strokeStyle = `rgba(255, 211, 90, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(T.x, T.y + 1, 12 + pulse * 3, 4.5 + pulse * 1.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(T.x, T.y - hop);
    if (tilt) ctx.rotate(tilt);
    ctx.scale((T.flip ? -1 : 1) * breathX, breathY);

    if (avatarReady && avatarImg.naturalWidth > 0 && avatarImg.naturalHeight > 0) {
      const ratio = avatarImg.naturalWidth / avatarImg.naturalHeight;
      const h = SPRITE_H;
      const w = h * ratio;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(avatarImg, -w / 2, -h, w, h);
    } else {
      ctx.fillStyle = '#2d4b8e';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(-7, -19, 14, 15, 4);
      else ctx.rect(-7, -19, 14, 15);
      ctx.fill();
      ctx.fillStyle = '#ffe2c8';
      ctx.beginPath();
      ctx.arc(0, -24, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2a1f';
      ctx.beginPath();
      ctx.arc(0, -27, 8, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDeliveryFX(ctx, now) {
    if (T.state !== 'delivering') return;
    const p = Math.min(1, (now - T.deliverStarted) / 1400);
    const tc = targetCoords(T.targetId);
    const tx = tc ? tc.x : T.targetX;
    const ty = (tc ? tc.y : T.targetY) - 18;
    const sx = T.x;
    const sy = T.y - 22;

    const ease = 1 - Math.pow(1 - p, 2);
    const mx = sx + (tx - sx) * ease;
    const my = sy + (ty - sy) * ease - Math.sin(ease * Math.PI) * 18;

    ctx.save();
    for (let i = 0; i < 6; i++) {
      const ang = (now / 260) + (i * Math.PI) / 3;
      const rad = 7 + Math.sin(now / 160 + i) * 3.5;
      const px = mx + Math.cos(ang) * rad;
      const py = my + Math.sin(ang) * rad * 0.7;
      const alpha = Math.max(0.2, 1 - p * 0.55);
      ctx.fillStyle = i % 2 === 0 ? `rgba(255, 224, 102, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.8 - (i % 2) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(mx, my);
    ctx.rotate(Math.sin(now / 120) * 0.18);
    ctx.fillStyle = '#fff5d6';
    ctx.strokeStyle = '#8a5a2c';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(-5.5, -4, 11, 8, 2);
    else ctx.rect(-5.5, -4, 11, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8574a';
    ctx.fillRect(-1.2, -4, 2.4, 8);
    ctx.restore();
  }

  function updateOverlay() {
    ensureOverlayEls();
    if (!T.tagEl || typeof SCALE === 'undefined') return;
    const sx = T.x * SCALE;
    const sy = T.y * SCALE;
    T.tagEl.style.left = sx + 'px';
    T.tagEl.style.top = (sy + 5) + 'px';
    T.tagEl.style.zIndex = String(Math.round(T.y) + 2);

    if (T.bubEl) {
      const showBub = T.state === 'delivering' || (T.state === 'walking_to' && T.kind !== 'check');
      if (showBub && T.bubbleText) {
        T.bubEl.textContent = T.state === 'walking_to' ? '🚶 이동 중…' : T.bubbleText;
        T.bubEl.style.display = 'block';
        T.bubEl.style.left = sx + 'px';
        T.bubEl.style.top = (sy - (SPRITE_H + 8) * SCALE) + 'px';
        T.bubEl.style.zIndex = '5050';
      } else {
        T.bubEl.style.display = 'none';
      }
    }

    if (T.promptEl) {
      if (T.nearRoom && !isUiBlocked() && T.state !== 'walking_to' && T.state !== 'delivering') {
        T.promptEl.textContent = T.nearRoom.student ? `🎓 [Space] ${T.nearRoom.name} 관리` : `💬 [Space] ${T.nearRoom.building}에게 말 걸기`;
        T.promptEl.style.display = 'block';
        T.promptEl.style.left = (T.nearRoom.x * SCALE) + 'px';
        T.promptEl.style.top = (T.nearRoom.y * SCALE - 44 * SCALE) + 'px';
        T.promptEl.style.zIndex = '5080';
      } else {
        T.promptEl.style.display = 'none';
      }
    }

    if (T.hintEl) {
      const inHome = !!(window.PF_ZONE && window.PF_ZONE.current === 'home');
      T.hintEl.textContent = inHome
        ? '🏡 내 집 (개인일상 하우스) · ← 왼쪽 문으로 마을 복귀 · Space 말 걸기'
        : zone() === 'students'
          ? '🎓 학생 마을 · 방향키 이동 · Space 학생 관리 · ↓ 아래 길로 마을 복귀'
          : '⌨️ 방향키 / WASD 이동 · Space 말 걸기 · → 내 집 · ↑ 학생 마을';
      T.hintEl.classList.toggle('dim', T.hasMovedManually);
    }

    if (T.portalEl) {
      const inHome = !!(window.PF_ZONE && window.PF_ZONE.current === 'home');
      const portal = CFG.PORTAL || {
        villageToHome: { signX: 516, signY: 148 },
        homeToVillage: { signX: 56, signY: 148 }
      };
      if (inHome) {
        T.portalEl.textContent = '← 🌳 마을로';
        T.portalEl.className = 'pf-portal-sign to-village';
        T.portalEl.style.left = (portal.homeToVillage.signX * SCALE) + 'px';
        T.portalEl.style.top = (portal.homeToVillage.signY * SCALE) + 'px';
      } else if (zone() === 'students') {
        T.portalEl.textContent = '↓ 🌳 마을로';
        T.portalEl.className = 'pf-portal-sign to-village';
        T.portalEl.style.left = (portal.studentsToVillage.signX * SCALE) + 'px';
        T.portalEl.style.top = (portal.studentsToVillage.signY * SCALE) + 'px';
      } else {
        T.portalEl.textContent = '🏡 내 집으로 →';
        T.portalEl.className = 'pf-portal-sign to-home';
        T.portalEl.style.left = (portal.villageToHome.signX * SCALE) + 'px';
        T.portalEl.style.top = (portal.villageToHome.signY * SCALE) + 'px';
      }
      T.portalEl.style.zIndex = '5040';
    }

    if (T.northEl) {
      const n = CFG.PORTAL && CFG.PORTAL.villageToStudents;
      T.northEl.style.display = n && zone() === 'village' ? '' : 'none';
      if (n) {
        // 상단 바가 두 줄로 접혀도 표지판이 가려지지 않게 그 아래로 내린다
        const bar = document.getElementById('pfTopBar'), wrap = document.getElementById('wrap');
        const minTop = bar && wrap ? bar.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top + 20 : 0;
        T.northEl.style.left = (n.signX * SCALE) + 'px';
        T.northEl.style.top = Math.max(n.signY * SCALE, minTop) + 'px';
        T.northEl.style.zIndex = '5040';
      }
    }
  }

  function tick(dt, now, drawables) {
    // 1) 키보드 직접 이동 처리 + 동쪽 포털 존 전환 감지
    if (keysDown.size > 0 && !isUiBlocked()) {
      let vx = 0, vy = 0;
      if (keysDown.has('left')) vx -= 1;
      if (keysDown.has('right')) vx += 1;
      if (keysDown.has('up')) vy -= 1;
      if (keysDown.has('down')) vy += 1;
      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        vx /= len;
        vy /= len;
        const next = clampAndSlide(T.x + vx * MANUAL_SPEED * dt, T.y + vy * MANUAL_SPEED * dt);
        T.x = next.x;
        T.y = next.y;
        if (Math.abs(vx) > 0.05) T.flip = vx < 0;
        T.gait += dt;
        T.state = 'manual';

        // 마을 오른쪽 길 끝 → 내 집(개인일상 하우스) 자동 전환 / 내 집 왼쪽 문 → 마을 자동 복귀
        if (window.PF_ZONE && CFG.PORTAL) {
          if (window.PF_ZONE.current === 'village') {
            const p = CFG.PORTAL.villageToHome;
            if (T.x >= p.triggerX && T.y >= p.yMin && T.y <= p.yMax && vx > 0) {
              window.PF_ZONE.set('home');
            }
            const n = CFG.PORTAL.villageToStudents;
            if (n && T.y <= n.triggerY && T.x >= n.xMin && T.x <= n.xMax && vy < 0) window.PF_ZONE.set('students');
          } else if (window.PF_ZONE.current === 'students') {
            const p = CFG.PORTAL.studentsToVillage;
            if (T.y >= p.triggerY && T.x >= p.xMin && T.x <= p.xMax && vy > 0) window.PF_ZONE.set('village');
          } else {
            const p = CFG.PORTAL.homeToVillage;
            if (T.x <= p.triggerX && T.y >= p.yMin && T.y <= p.yMax && vx < 0) {
              window.PF_ZONE.set('village');
            }
          }
        }
      }
    } else if (T.state === 'manual') {
      T.state = 'idle';
    } else if (T.state === 'walking_to') {
      if (followWaypoints(dt)) {
        const tc = targetCoords(T.targetId);
        if (tc) {
          T.targetX = tc.x;
          T.targetY = tc.y;
          T.flip = tc.x < T.x;
          if (tc.person) tc.person.wave = now + 2200;
        }
        T.state = 'delivering';
        T.deliverStarted = now;
        T.deliverUntil = now + DELIVER_MS;
      }
    } else if (T.state === 'delivering') {
      if (now >= T.deliverUntil) {
        if (T.queue.length) startMission(T.queue.shift());
        else if (T.returnAfterDeliver) startReturnHome();
        else { T.state = 'idle'; T.bubbleText = ''; }
      }
    } else if (T.state === 'walking_back') {
      if (followWaypoints(dt)) {
        T.state = 'idle';
        T.flip = false;
        if (T.queue.length) startMission(T.queue.shift());
      }
    } else {
      if (now - T.lastIdleLook > 6000) {
        T.lastIdleLook = now;
        if (!T.nearRoom) T.flip = !T.flip;
      }
    }

    // 2) 주변 주민 근접 감지
    T.nearRoom = findNearestRoom();

    drawables.push({
      y: T.y + 0.5,
      f: () => {
        if (typeof ctx !== 'undefined') {
          drawNearbyRing(ctx, now);
          drawTeacherSprite(ctx, now);
        }
      }
    });
  }

  function over(now) {
    if (typeof ctx !== 'undefined') drawDeliveryFX(ctx, now);
    updateOverlay();
  }

  // 흰 배경 자동 투명화(코너 BFS) + 리사이즈 후 localStorage 저장
  function processUploadedImage(file, removeWhiteBg) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('파일을 읽지 못했어요'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('이미지 형식이 올바르지 않아요'));
        img.onload = () => {
          const maxH = 384, maxW = 512;
          const scale = Math.min(1, maxH / img.naturalHeight, maxW / img.naturalWidth);
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d');
          g.drawImage(img, 0, 0, w, h);

          if (removeWhiteBg) {
            const idata = g.getImageData(0, 0, w, h);
            const d = idata.data;
            const visited = new Uint8Array(w * h);
            const isBg = idx => {
              const r = d[idx], gr = d[idx + 1], b = d[idx + 2], a = d[idx + 3];
              return a < 20 || (r > 232 && gr > 232 && b > 232 && Math.max(r, gr, b) - Math.min(r, gr, b) < 22);
            };
            const q = [];
            const push = (x, y) => {
              const p = y * w + x;
              if (visited[p]) return;
              if (isBg(p * 4)) { visited[p] = 1; q.push(p); }
            };
            for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
            for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
            let head = 0;
            while (head < q.length) {
              const cur = q[head++];
              const cx = cur % w, cy = (cur - cx) / w;
              d[cur * 4 + 3] = 0;
              if (cx > 0) push(cx - 1, cy);
              if (cx < w - 1) push(cx + 1, cy);
              if (cy > 0) push(cx, cy - 1);
              if (cy < h - 1) push(cx, cy + 1);
            }
            g.putImageData(idata, 0, 0);
          }

          const idata2 = g.getImageData(0, 0, w, h);
          const d2 = idata2.data;
          let minX = w, minY = h, maxX = 0, maxY = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (d2[(y * w + x) * 4 + 3] > 20) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          let outCanvas = c;
          if (maxX > minX && maxY > minY) {
            const cw = maxX - minX + 1, ch = maxY - minY + 1;
            outCanvas = document.createElement('canvas');
            outCanvas.width = cw;
            outCanvas.height = ch;
            outCanvas.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
          }
          resolve(outCanvas.toDataURL('image/png'));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function ensureTeacherModal() {
    let dlg = document.getElementById('pfTeacherDlg');
    if (!dlg) {
      dlg = document.createElement('div');
      dlg.id = 'pfTeacherDlg';
      dlg.style.cssText = 'display:none;position:fixed;inset:0;z-index:9100;background:rgba(20,14,30,.52);align-items:center;justify-content:center;padding:14px';
      document.body.appendChild(dlg);
    }
    return dlg;
  }

  function openAvatarPicker() {
    const dlg = ensureTeacherModal();
    const hud = document.getElementById('hud');
    if (hud) hud.classList.remove('open');

    while (dlg.firstChild) dlg.removeChild(dlg.firstChild);
    const box = document.createElement('div');
    box.className = 'cbox';
    box.style.width = 'min(420px, 92vw)';

    const h3 = document.createElement('h3');
    h3.textContent = '👤 내 아바타 설정';

    const previewWrap = document.createElement('div');
    previewWrap.style.cssText = 'display:flex;justify-content:center;align-items:center;padding:12px;background:#f7efe0;border:2px solid var(--line);border-radius:10px;margin:8px 0;min-height:120px';
    const pv = document.createElement('img');
    pv.src = avatarImg.src;
    pv.style.cssText = 'max-height:110px;max-width:150px;object-fit:contain';
    previewWrap.appendChild(pv);

    // 이름표 입력 + 숨기기 옵션
    const nameRow = document.createElement('div');
    nameRow.style.cssText = 'display:flex;gap:6px;align-items:center;margin:6px 0';
    const nameInp = document.createElement('input');
    nameInp.type = 'text';
    nameInp.maxLength = 16;
    nameInp.value = getTeacherName();
    nameInp.placeholder = '표시 이름 (예: 선생님)';
    nameInp.style.cssText = 'flex:1;padding:6px 8px;border:2px solid var(--line);border-radius:8px;font:inherit;font-size:13px';
    const saveNameBtn = document.createElement('button');
    saveNameBtn.textContent = '이름 저장';
    saveNameBtn.style.cssText = 'padding:6px 10px;border:2px solid var(--line);border-radius:8px;background:#ffcf5a;font:inherit;font-size:12.5px;cursor:pointer;font-weight:bold';
    saveNameBtn.onclick = () => {
      try { localStorage.setItem(NAME_KEY, nameInp.value.trim() || '선생님'); } catch (e) {}
      refreshTagAppearance();
      if (typeof toast === 'function') toast('✔ 아바타 이름을 저장했어요');
    };
    nameRow.append(nameInp, saveNameBtn);

    const hideLabel = document.createElement('label');
    hideLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12.5px;margin:4px 0 8px;cursor:pointer';
    const hideChk = document.createElement('input');
    hideChk.type = 'checkbox';
    hideChk.checked = isTagHidden();
    hideChk.onchange = () => {
      try { localStorage.setItem(HIDE_TAG_KEY, hideChk.checked ? '1' : '0'); } catch (e) {}
      refreshTagAppearance();
    };
    hideLabel.append(hideChk, document.createTextNode('아바타 아래 이름표 숨기기'));

    const desc = document.createElement('p');
    desc.style.fontSize = '12px';
    desc.textContent = '방향키(↑↓←→) / WASD로 마을을 걸어 다니고, 주민 앞에서 Space 또는 E를 눌러 바로 지시를 전달할 수 있어요.';

    const chkLabel = document.createElement('label');
    chkLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12.5px;margin:6px 0;cursor:pointer';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = true;
    chkLabel.append(chk, document.createTextNode('이미지 선택 시 흰 배경 자동 투명화 (누끼)'));

    const fileLabel = document.createElement('label');
    fileLabel.className = 'clip';
    fileLabel.style.cssText = 'display:block;text-align:center;padding:8px;font-weight:bold;background:#ffcf5a';
    fileLabel.textContent = '🖼️ 내 캐릭터 이미지 선택하기';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.hidden = true;
    fileLabel.appendChild(fileInput);

    const note = document.createElement('div');
    note.className = 'cnote';

    const btnRow = document.createElement('div');
    btnRow.className = 'cbtn';
    const homeBtn = document.createElement('button');
    homeBtn.textContent = '⛲ 광장으로 복귀';
    homeBtn.onclick = () => {
      dlg.style.display = 'none';
      startReturnHome();
    };
    const resetBtn = document.createElement('button');
    resetBtn.textContent = '기본 아바타로';
    resetBtn.onclick = () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      loadAvatarSource();
      pv.src = avatarImg.src;
      if (typeof toast === 'function') toast('👤 기본 아바타로 되돌렸어요');
    };
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '닫기';
    closeBtn.onclick = () => { dlg.style.display = 'none'; };
    btnRow.append(homeBtn, resetBtn, closeBtn);

    fileInput.onchange = async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      note.textContent = '이미지 처리 중…';
      try {
        const dataUrl = await processUploadedImage(f, chk.checked);
        let saved = true;
        try { localStorage.setItem(STORAGE_KEY, dataUrl); } catch (e) { saved = false; }
        avatarReady = false;
        avatarImg.src = dataUrl;
        pv.src = dataUrl;
        note.textContent = saved
          ? '✔ 아바타가 저장·교체되었어요!'
          : '⚠ 브라우저 저장 공간이 부족해 이번 접속에서만 적용돼요.';
        if (typeof toast === 'function') toast(saved ? '👤 아바타를 바꿨어요!' : '👤 아바타 적용됨 (이번 접속 한정)');
      } catch (err) {
        note.textContent = '오류: ' + err.message;
      }
    };

    box.append(h3, previewWrap, nameRow, hideLabel, desc, chkLabel, fileLabel, note, btnRow);
    dlg.appendChild(box);
    dlg.style.display = 'flex';
    dlg.onclick = e => { if (e.target === dlg) dlg.style.display = 'none'; };
  }

  // 새 요청/자동검수 도착 시 자동 출동 감지 (단, 사용자가 직접 걸어가서 방금 보낸 경우는 제외)
  let knownReqIds = null;
  window.addEventListener('pf-state', () => {
    const s = window.PF && window.PF.summary ? window.PF.summary() : null;
    if (!s || !s.ready || window.PF.stale()) return;   // 저장본과 비교해 옛 요청에 출동하지 않게
    const ids = new Set(s.requests.map(r => r.reqId));
    if (knownReqIds && T.state === 'idle' && !T.hasMovedManually) {
      for (const q of s.requests) {
        if (!knownReqIds.has(q.reqId) && q.status === '대기' && q.toId) {
          const isAuto = String(q.title || '').includes('[8단계자동검수]');
          visit(q.toId, isAuto ? '🤖 자동검수 배정!' : '📜 새 요청 전달!', isAuto ? 'autoqa' : 'order');
          break;
        }
      }
    }
    knownReqIds = ids;
  });

  window.TEACHER = {
    tick,
    over,
    visit,
    openAvatarPicker,
    returnHome: startReturnHome,
    getName: getTeacherName,
    nearby: () => T.nearRoom,
    state: () => ({ x: T.x, y: T.y, state: T.state, targetId: T.targetId, nearRoomId: T.nearRoom ? T.nearRoom.id : '' })
  };
})();
