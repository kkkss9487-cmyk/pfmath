// PF 에이전트 마을 — '선생님(원장님)' 이동형 아바타 (pf-teacher.js)
// 평소 중앙 분수대 광장에서 부드럽게 숨 쉬며 대기하다가,
// 방 클릭·새 요청 등록·8단계 자동검수 배정 시 마을 돌길을 따라 해당 방 앞으로 걸어가
// 말풍선("요청 전달!") + 두루마리·반짝임 전달 연출 후 광장으로 자연스럽게 돌아온다.
(function () {
  'use strict';

  const DEFAULT_IMG = 'assets/village/teacher_avatar.png';
  const STORAGE_KEY = 'pfV4.teacherAvatar';
  const SPEED = 78;           // 걷는 속도 (세계 좌표/초)
  const DELIVER_MS = 2300;    // 전달 연출 유지 시간
  const SPRITE_H = 38;        // 마을 주민들과 조화로운 원장님 키

  const CFG = window.PF_MAP_CONFIG || {
    W: 544,
    H: 306,
    LANDMARKS: { plaza: { x: 274, y: 188 }, fountain: { x: 274, y: 144 }, roadX: 274, roadY: 152 },
    buildStonePath: (a, b) => [{ x: b.x, y: b.y }]
  };

  const HOME = { x: CFG.LANDMARKS.plaza.x, y: CFG.LANDMARKS.plaza.y };

  const avatarImg = new Image();
  let avatarReady = false;
  avatarImg.onload = () => { avatarReady = avatarImg.naturalWidth > 0; };
  avatarImg.onerror = () => { avatarReady = false; };

  function loadAvatarSource() {
    let custom = '';
    try { custom = localStorage.getItem(STORAGE_KEY) || ''; } catch (e) {}
    avatarReady = false;
    avatarImg.src = custom || (DEFAULT_IMG + '?v=2');
  }
  loadAvatarSource();

  // 원장님 아바타 상태
  const T = {
    x: HOME.x,
    y: HOME.y,
    flip: false,
    state: 'idle',        // idle | walking_to | delivering | walking_back
    waypoints: [],
    gait: 0,
    targetId: '',
    targetX: HOME.x,
    targetY: HOME.y,
    deliverUntil: 0,
    deliverStarted: 0,
    bubbleText: '',
    kind: 'order',        // order | check | autoqa
    queue: [],
    lastIdleLook: 0,
    tagEl: null,
    bubEl: null
  };

  function getPeopleMap() {
    return typeof people !== 'undefined' ? people : null;
  }

  function ensureOverlayEls() {
    const ov = document.getElementById('overlay');
    if (!ov) return;
    if (!T.tagEl) {
      const tag = document.createElement('div');
      tag.className = 'tag pf-teacher-tag';
      tag.title = '원장님 아바타 (클릭해 이미지 변경 · 광장 복귀)';
      tag.innerHTML = '<i>👑</i><span>원장님</span>';
      tag.onclick = e => {
        e.stopPropagation();
        openAvatarPicker();
      };
      ov.appendChild(tag);
      T.tagEl = tag;
    }
    if (!T.bubEl) {
      const bub = document.createElement('div');
      bub.className = 'bubble pf-teacher-bub';
      bub.style.display = 'none';
      ov.appendChild(bub);
      T.bubEl = bub;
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

  function startMission(mission) {
    const tc = targetCoords(mission.roomId);
    if (!tc) return;
    // 대상 캐릭터 바로 옆(좌/우 22px)에 마주 서도록 도착점 계산
    const offsetX = tc.x < CFG.LANDMARKS.roadX ? 24 : -24;
    const dest = {
      x: Math.max(22, Math.min(CFG.W - 22, tc.x + offsetX)),
      y: Math.max(34, Math.min(CFG.H - 12, tc.y + 3))
    };
    T.targetId = mission.roomId;
    T.targetX = tc.x;
    T.targetY = tc.y;
    T.bubbleText = mission.label || '📜 요청 전달!';
    T.kind = mission.kind || 'order';
    T.waypoints = CFG.buildStonePath({ x: T.x, y: T.y }, dest);
    T.state = 'walking_to';
    T.gait = 0;
  }

  function startReturnHome() {
    T.targetId = '';
    T.bubbleText = '';
    T.waypoints = CFG.buildStonePath({ x: T.x, y: T.y }, HOME);
    T.state = 'walking_back';
  }

  // 외부 호출 API: 방 클릭·새 요청·자동검수 배정 시 원장님이 돌길을 따라 걸어가 전달
  function visit(roomId, label, kind) {
    if (!roomId) return;
    const mission = {
      roomId,
      label: label || (kind === 'autoqa' ? '🤖 자동검수 전달!' : kind === 'check' ? '👋 지시 확인!' : '📜 요청 전달!'),
      kind: kind || 'order'
    };
    if (T.state === 'idle' || T.state === 'walking_back') {
      startMission(mission);
    } else {
      // 현재 진행 중이거나 대기열에 이미 같은 방이 있으면 중복 출동 방지
      if (T.targetId === roomId && (T.state === 'walking_to' || T.state === 'delivering')) {
        T.bubbleText = mission.label;
        T.kind = mission.kind;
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

  function drawTeacherSprite(ctx, now) {
    const moving = T.state === 'walking_to' || T.state === 'walking_back';
    const delivering = T.state === 'delivering';

    // 걷는 통통(bounce) + 살짝 좌우 흔들림 / 대기 중 부드러운 숨쉬기(idle)
    const hop = moving ? Math.abs(Math.sin(T.gait * 10.5)) * 4.2 : delivering ? Math.abs(Math.sin(now / 220)) * 1.8 : 0;
    const tilt = moving ? Math.sin(T.gait * 10.5) * 0.065 : 0;
    const breathY = moving ? 1 : 1 + Math.sin(now / 520) * 0.025;
    const breathX = moving ? 1 : 1 - Math.sin(now / 520) * 0.015;

    ctx.save();
    // 발밑 부드러운 그림자 (점프 높이에 맞춰 크기 변화)
    const shScale = Math.max(0.68, 1 - hop * 0.055);
    ctx.fillStyle = 'rgba(42, 28, 18, 0.28)';
    ctx.beginPath();
    ctx.ellipse(T.x, T.y + 1, 10.5 * shScale, 3.6 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 원장님 광장 황금 링(대기/전달 시 은은한 존재감)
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
      // 이미지 로딩 전 임시 치비 폴백 (구형 브라우저 호환 roundRect 폴백)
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

  // 두루마리 + 반짝임 전달 연출 (캐릭터들 위에 그림)
  function drawDeliveryFX(ctx, now) {
    if (T.state !== 'delivering') return;
    const p = Math.min(1, (now - T.deliverStarted) / 1400);
    const tc = targetCoords(T.targetId);
    const tx = tc ? tc.x : T.targetX;
    const ty = (tc ? tc.y : T.targetY) - 18;
    const sx = T.x;
    const sy = T.y - 22;

    // 포물선 궤적으로 날아가는 황금 두루마리
    const ease = 1 - Math.pow(1 - p, 2);
    const mx = sx + (tx - sx) * ease;
    const my = sy + (ty - sy) * ease - Math.sin(ease * Math.PI) * 18;

    ctx.save();
    // 반짝이 6개 별 입자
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

    // 두루마리 본체 (작고 귀여운 황금 문서 — 구형 브라우저 호환)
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
    // 빨간 리본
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
  }

  function tick(dt, now, drawables) {
    if (T.state === 'walking_to') {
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
        else startReturnHome();
      }
    } else if (T.state === 'walking_back') {
      if (followWaypoints(dt)) {
        T.state = 'idle';
        T.flip = false;
        if (T.queue.length) startMission(T.queue.shift());
      }
    } else {
      // 광장 대기 중 가끔 자연스럽게 주위 둘러보기
      if (now - T.lastIdleLook > 5500) {
        T.lastIdleLook = now;
        T.flip = !T.flip;
      }
    }

    drawables.push({
      y: T.y + 0.5,
      f: () => {
        if (typeof ctx !== 'undefined') drawTeacherSprite(ctx, now);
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

          // 투명 여백 자동 크롭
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

  // 원장님 전용 아바타 교체 모달 (#confirm 을 건드리지 않고 전용 오버레이 사용)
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
    h3.textContent = '👑 원장님(선생님) 아바타 설정';

    const previewWrap = document.createElement('div');
    previewWrap.style.cssText = 'display:flex;justify-content:center;align-items:center;padding:12px;background:#f7efe0;border:2px solid var(--line);border-radius:10px;margin:8px 0;min-height:130px';
    const pv = document.createElement('img');
    pv.src = avatarImg.src;
    pv.style.cssText = 'max-height:120px;max-width:160px;object-fit:contain';
    previewWrap.appendChild(pv);

    const desc = document.createElement('p');
    desc.style.fontSize = '12.5px';
    desc.textContent = '선생님 캐릭터 이미지를 고르면 배경을 자동으로 투명 처리해 마을 광장의 원장님 아바타로 바로 교체됩니다.';

    const chkLabel = document.createElement('label');
    chkLabel.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:12.5px;margin:6px 0;cursor:pointer';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = true;
    chkLabel.append(chk, document.createTextNode('흰색 배경 자동 투명화 (누끼 처리)'));

    const fileLabel = document.createElement('label');
    fileLabel.className = 'clip';
    fileLabel.style.cssText = 'display:block;text-align:center;padding:8px;font-weight:bold;background:#ffcf5a';
    fileLabel.textContent = '🖼️ 선생님 캐릭터 이미지 선택하기';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.hidden = true;
    fileLabel.appendChild(fileInput);

    const note = document.createElement('div');
    note.className = 'cnote';

    const btnRow = document.createElement('div');
    btnRow.className = 'cbtn';
    const walkTestBtn = document.createElement('button');
    walkTestBtn.textContent = '🚶 전달 시범 보기';
    walkTestBtn.onclick = () => {
      dlg.style.display = 'none';
      visit('claude', '📜 요청 전달!', 'order');
    };
    const resetBtn = document.createElement('button');
    resetBtn.textContent = '기본 아바타로';
    resetBtn.onclick = () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      loadAvatarSource();
      pv.src = avatarImg.src;
      if (typeof toast === 'function') toast('👑 기본 원장님 아바타로 되돌렸어요');
    };
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '닫기';
    closeBtn.onclick = () => { dlg.style.display = 'none'; };
    btnRow.append(walkTestBtn, resetBtn, closeBtn);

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
          ? '✔ 원장님 아바타가 저장·교체되었어요!'
          : '⚠ 브라우저 저장 공간이 부족해 이번 접속에서만 적용돼요.';
        if (typeof toast === 'function') toast(saved ? '👑 원장님 아바타를 바꿨어요!' : '👑 아바타 적용됨 (이번 접속 한정)');
      } catch (err) {
        note.textContent = '오류: ' + err.message;
      }
    };

    box.append(h3, previewWrap, desc, chkLabel, fileLabel, note, btnRow);
    dlg.appendChild(box);
    dlg.style.display = 'flex';
    dlg.onclick = e => { if (e.target === dlg) dlg.style.display = 'none'; };
  }

  // 새 요청/자동검수 도착 시 자동 출동 감지
  let knownReqIds = null;
  window.addEventListener('pf-state', () => {
    const s = window.PF && window.PF.summary ? window.PF.summary() : null;
    if (!s || !s.ready) return;
    const ids = new Set(s.requests.map(r => r.reqId));
    if (knownReqIds) {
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
    state: () => ({ x: T.x, y: T.y, state: T.state, targetId: T.targetId })
  };
})();
