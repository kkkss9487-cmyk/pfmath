// PF 학생 마을 — 마을 북쪽 길 너머의 중등부·고등부 캠퍼스 (화면)
// 자료 읽기·성별 추정은 pf-students-data.js, 구역 전환은 pf-map-config.js(PF_ZONE), 걷기는 pf-teacher.js 가 맡는다.
window.STUDENTS = (function () {
  'use strict';
  const D = window.PF_STUDENT_DATA;
  const TEACHER_KEY = 'pfV4.students.teacher';
  const MYPAGE = 'index.html?t=1';
  const SMALL_W = 23;            // 학생 한 명이 차지하는 최소 너비 (세계 좌표)
  const BOTTOM = 289;            // 이 아래는 마을로 돌아가는 길
  const GAP = 12;                // 고등부와 중등부 사이 길
  const OTHER = '초등·기타';
  const PLOT = { 중1: '#d9f0cf', 중2: '#cfeaf2', 중3: '#fdeec4', [OTHER]: '#f1e6d6', 고1: '#e4dcf7', 고2: '#fbdce3', 고3: '#d5e3fa' };

  const $ = id => document.getElementById(id);
  const say = m => { if (typeof toast === 'function') toast(m); };
  const inZone = () => !!(window.PF_ZONE && window.PF_ZONE.current === 'students');
  const hash32 = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids.filter(c => c != null && c !== false));
    return n;
  }

  // ---------- 1. SD 학생 캐릭터 (디자이너 방 제작 남 10종·여 10종. 원본 512 PNG → 마을은 256, 팝업은 512 WebP) ----------
  const ART_SIZE = 512, ART_FOOT = 478, ART_BODY = 436;   // 그림 한 변 · 발바닥 위치 · 머리끝~발바닥 키 (전 그림 공통)
  const artUrl = (k, px) => `village-assets/students/${px || 256}/${k}.webp`;
  const ART_KINDS = 10;   // 성별마다 그림 수. 바꾸면 학생들의 캐릭터가 다시 나뉜다
  // 성별은 추정·직접 바꾼 값을 따르고, 그중 하나는 학생 고유 ID 로 고정한다
  const artOf = s => `stu_${D.genderOf(s).gender === 'm' ? 'boy' : 'girl'}_${(hash32(s.key) >>> 3) % ART_KINDS + 1}`;

  const SPRITES = {};
  // 화면에 나오는 캐릭터만 그때 내려받는다. 아직 안 왔으면 null
  function spriteOf(art) {
    if (art in SPRITES) return SPRITES[art];
    SPRITES[art] = null;
    const im = new Image();
    im.onload = () => {   // 매 프레임 그릴 때 다시 풀지 않게 캔버스에 담아 둔다
      const cv = document.createElement('canvas');
      cv.width = cv.height = ART_SIZE / 2;
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      SPRITES[art] = cv;
    };
    im.onerror = () => { im.onerror = null; im.src = `village-assets/students/${art}.png`; };
    im.decoding = 'async';
    im.src = artUrl(art);
    return null;
  }
  // 20장(약 270KB)을 미리 받아 두면 학생 마을에 들어가거나 필터를 바꿀 때 빈자리가 보이지 않는다
  for (let i = 1; i <= ART_KINDS; i++) for (const g of ['boy', 'girl']) spriteOf(`stu_${g}_${i}`);

  // ---------- 2. 자료·필터 ----------
  let data = { source: 'none', students: [] };
  // 고른 선생님(wanted)은 그대로 기억하고, 실제 적용값(teacher)은 명부에 있을 때만 쓴다
  const ALL_TEACHERS = '*';
  let wanted = '김태성', teacher = '';   // 아직 고른 적이 없으면 김태성 선생님 학생부터
  try { wanted = localStorage.getItem(TEACHER_KEY) || wanted; } catch (e) {}
  const F = { q: '', day: '', state: '' };
  const pages = {};
  let ver = 0;                        // 자료·필터가 바뀔 때마다 올려 배치를 다시 짠다
  const touch = () => { ver++; };
  const resetPages = () => { for (const k in pages) delete pages[k]; };

  const DAY = { mwf: ['월수금', s => D.inDays(s, '월수금')], tts: ['화목토', s => D.inDays(s, '화목토')] };
  const STATE = {
    today: { label: '📍 오늘 등원', test: D.isToday, linked: () => true },
    alert: { label: '🔴 미제출·결석', test: D.isAlert, linked: a => a.some(s => s.attLinked || s.missingOmr !== null || s.missingHw !== null) },
    reward: { label: '🎁 지급대기', test: s => s.reward > 0, linked: a => a.some(s => s.reward !== null) },
    fresh: { label: '🌱 신규', test: s => s.isNew, linked: a => a.some(s => s.newLinked) }
  };
  const byTeacher = () => data.students.filter(s => !teacher || s.classes.some(c => c.teacher === teacher));
  function visible() {
    const q = F.q.replace(/\s/g, '');
    return byTeacher().filter(s => (!q || s.name.replace(/\s/g, '').includes(q)) && (!F.day || DAY[F.day][1](s)) && (!F.state || STATE[F.state].test(s)));
  }
  // 요일 필터 중이거나 선생님을 골랐으면 그 조건에 맞는 반을 대표 반으로 쓴다
  function mainClass(s) {
    const set = F.day ? DAY[F.day][0] : '';
    return s.classes.find(c => (!teacher || c.teacher === teacher) && (!set || (c.days && [...c.days].every(d => set.includes(d))))) || s.classes[0];
  }

  let lastSig = '';
  function reload() {
    const next = D.load(), sig = JSON.stringify(next);
    if (sig === lastSig) { renderBar(); return; }   // 바뀐 것이 없으면 학생들을 다시 그리지 않는다
    lastSig = sig;
    data = next;
    teacher = data.students.some(s => s.classes.some(c => c.teacher === wanted)) ? wanted : '';
    touch();
    renderBar();
  }

  // ---------- 3. 상단 검색·필터 줄 ----------
  let bar = null, search = null;
  function buildBar() {
    if (bar) return;
    search = el('input', {
      type: 'search', placeholder: '🔍 이름 검색', autocomplete: 'off', 'aria-label': '학생 이름 검색',
      oninput: () => { F.q = search.value; resetPages(); touch(); renderBar(); },
      onkeydown: e => { if (e.key === 'Escape' || e.key === 'Enter') search.blur(); }
    });
    bar = el('div', { id: 'pfStuBar', role: 'toolbar', 'aria-label': '학생 마을 검색과 필터' }, search, el('div', { class: 'stu-chips' }));
    document.body.append(bar);
  }
  function renderBar() {
    if (!bar) return;
    const all = byTeacher(), box = bar.querySelector('.stu-chips');
    const chip = (label, on, n, act, off) => el('button', {
      type: 'button', class: 'stu-chip' + (on ? ' on' : '') + (off ? ' off' : ''), 'aria-pressed': String(on),
      title: off ? '아직 연동 전이에요' : '', onclick: e => { act(); e.currentTarget.blur(); }
    }, label, el('b', {}, off ? '—' : String(n)));
    const apply = fn => () => { fn(); resetPages(); touch(); renderBar(); };
    const kids = [chip('전체', !F.day && !F.state && !F.q, all.length, apply(() => { F.day = F.state = F.q = ''; search.value = ''; }))];
    for (const k in DAY) kids.push(chip(DAY[k][0], F.day === k, all.filter(DAY[k][1]).length, apply(() => { F.day = F.day === k ? '' : k; })));
    for (const k in STATE) {
      const f = STATE[k], off = all.length > 0 && !f.linked(all);
      kids.push(chip(f.label, F.state === k, all.filter(f.test).length,
        off ? () => say(`${f.label} 자료는 아직 연동 전이에요`) : apply(() => { F.state = F.state === k ? '' : k; }), off));
    }
    const names = [...new Set(data.students.flatMap(s => s.classes.map(c => c.teacher)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    if (names.length > 1) {
      const sel = el('select', { 'aria-label': '담당 선생님', onchange: () => {
        teacher = sel.value;
        wanted = teacher || ALL_TEACHERS;
        try { localStorage.setItem(TEACHER_KEY, wanted); } catch (e) {}
        sel.blur(); resetPages(); touch(); renderBar(); warmHistory();
      } }, el('option', { value: '' }, '모든 선생님'), ...names.map(n => el('option', { value: n }, n + ' 선생님')));
      sel.value = teacher;
      kids.push(sel);
    }
    const SRC = { demo: '체험 자료', live: '실시간 연동', local: '이 기기 명부', none: '명부 연결 필요' };
    if (data.source === 'live' && window.PF.stale()) SRC.live = window.PF.syncing() ? '동기화 중' : '이전 자료';
    kids.push(el('button', { type: 'button', class: 'stu-src ' + data.source, onclick: openRoster, title: '학생 명부 연결 상태' }, '📥 ' + SRC[data.source]));
    box.replaceChildren(...kids);
  }

  // ---------- 4. 배치 (위 고등부 · 아래 중등부) ----------
  let G = null, layer = null, measuredAt = 0, topY = 40;
  function measure(now) {
    if (now - measuredAt < 200 && G) return;
    measuredAt = now;
    const tb = $('pfTopBar'), wrap = $('wrap');
    const barTop = tb ? Math.round(tb.getBoundingClientRect().bottom) : 0;
    if (bar.style.top !== barTop + 'px') bar.style.top = barTop + 'px';
    const free = (bar.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top) / SCALE + 4;
    topY = Math.round(Math.max(12, Math.min(120, free)));
  }

  function layout() {
    const list = visible(), base = byTeacher();
    const countOf = (arr, g) => arr.filter(s => (g === OTHER ? !D.GRADES.includes(s.grade) : s.grade === g)).length;
    const mid = ['중1', '중2', '중3', OTHER].filter(g => countOf(base, g) > 0);
    const high = ['고1', '고2', '고3'].filter(g => countOf(base, g) > 0);
    const active = [];
    if (mid.length) active.push({ grades: mid, cnt: mid.reduce((a, g) => a + countOf(base, g), 0) });
    if (high.length) active.push({ grades: high, cnt: high.reduce((a, g) => a + countOf(base, g), 0) });
    if (!active.length) active.push({ grades: ['중1', '중2', '중3'], cnt: 0 }, { grades: ['고1', '고2', '고3'], cnt: 0 });
    const hasBoth = active.length === 2;
    const usableH = BOTTOM - topY - (hasBoth ? GAP : 0);
    let topRatio = 0.5;
    if (hasBoth) {
      if (active[1].cnt <= 12 && active[0].cnt >= 20) topRatio = 0.65;
      else if (active[0].cnt <= 12 && active[1].cnt >= 20) topRatio = 0.35;
    }
    const tiers = hasBoth
      ? [{ y: topY, h: usableH * topRatio, grades: active[0].grades }, { y: topY + usableH * topRatio + GAP, h: usableH * (1 - topRatio), grades: active[1].grades }]
      : [{ y: topY, h: usableH, grades: active[0].grades }];
    const zones = [], spots = [];
    for (const t of tiers) {
      const maxRows = Math.max(1, Math.min(hasBoth ? 4 : 6, Math.floor((t.h - 10) / 34)));
      const avail = W - 24 - (t.grades.length - 1) * 5;
      const minW = Math.min(avail / t.grades.length, 3 * SMALL_W + 8);
      const extra = Math.max(0, avail - minW * t.grades.length);
      const weights = t.grades.map(g => Math.max(1, countOf(base, g) - 4));
      const wSum = weights.reduce((a, b) => a + b, 0) || 1;
      let curX = 12, need = 1;
      const tZones = [];
      t.grades.forEach((g, i) => {
        const zw = t.grades.length === 1 ? avail : minW + extra * (weights[i] / wSum);
        const cols = Math.max(3, Math.floor((zw - 6) / SMALL_W)), cell = (zw - 6) / cols;
        const z = { grade: g, x: curX, y: t.y, w: zw, h: t.h };
        curX += zw + 5;
        const mine = list.filter(s => (g === OTHER ? !D.GRADES.includes(s.grade) : s.grade === g));
        z.total = mine.length;
        const cls = new Map();
        for (const s of mine) { const c = mainClass(s), k = c.label + '|' + c.teacher; if (!cls.has(k)) cls.set(k, { ...c, list: [] }); cls.get(k).list.push(s); }
        // 반마다 이어서 세우고, 한 줄에 통째로 못 들어가면 다음 줄에서 시작한다
        const cells = [];
        for (const c of [...cls.values()].sort((a, b) => a.label.localeCompare(b.label, 'ko'))) {
          const left = cols - (cells.length % cols);
          // 반 이름표가 옆 반과 겹치지 않게 새 반은 줄 처음이나 가운데에서만 시작한다
          const half = Math.ceil(cols / 2), used = cells.length % cols;
          if (used && (used > half || c.list.length > cols - half)) for (let k = 0; k < left; k++) cells.push(null);
          else if (used) while (cells.length % cols < half) cells.push(null);
          c.list.sort((a, b) => a.name.localeCompare(b.name, 'ko')).forEach((s, k) => cells.push({ s, label: k === 0 ? c : null, c }));
        }
        need = Math.max(need, Math.min(maxRows, Math.ceil(cells.length / cols)));
        tZones.push(Object.assign(z, { cells, cols, cell }));
      });
      const rows = Math.min(maxRows, Math.max(1, need));
      const rowH = Math.min(50, (t.h - 10) / rows), size = Math.min(34, rowH - 13);
      for (const z of tZones) {
        const per = z.cols * rows;
        z.pages = Math.max(1, Math.ceil(z.cells.length / per));
        z.page = Math.min(pages[z.grade] || 0, z.pages - 1);
        z.cells.slice(z.page * per, (z.page + 1) * per).forEach((c, k) => {
          if (!c) return;
          const col = k % z.cols, row = Math.floor(k / z.cols);
          spots.push({ s: c.s, art: artOf(c.s), x: z.x + 3 + (col + .5) * z.cell, y: z.y + 10 + (row + 1) * rowH - 6, cell: z.cell, size, tag: c.label || (k === 0 ? c.c : null), seed: hash32(c.s.key) % 4000 });
        });
        zones.push(z);
      }
    }
    const midY = hasBoth ? tiers[0].y + tiers[0].h : topY + usableH / 2;
    G = { zones, spots, tierH: tiers[0].h, hasBoth, midY, size: 30, shown: list.length };
    drawGround();
    renderLayer();
  }

  // 배경: 계절 그림 위에 운동장과 학년별 잔디를 얹어 한 장으로 만들어 둔다
  const ground = document.createElement('canvas');
  function drawGround() {
    ground.width = W * R; ground.height = H * R;
    const c = ground.getContext('2d');
    c.scale(R, R); c.imageSmoothingQuality = 'high';
    if (bgReady()) c.drawImage(BG, 0, 0, W, H); else { c.fillStyle = '#cfe8b8'; c.fillRect(0, 0, W, H); }
    const y0 = topY - 5;
    c.fillStyle = '#eedfc2'; c.strokeStyle = '#b89367'; c.lineWidth = 2;
    c.beginPath(); c.roundRect(5, y0, W - 10, BOTTOM + 3 - y0, 12); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(255,252,240,.85)'; c.lineWidth = 1;
    c.beginPath(); c.roundRect(7, y0 + 2, W - 14, BOTTOM - 1 - y0, 10); c.stroke();
    // 입구 길
    c.fillStyle = '#e6d1aa'; c.beginPath(); c.rect(244, BOTTOM - 3, 60, H - BOTTOM + 3); c.fill();
    c.strokeStyle = 'rgba(160,122,80,.45)'; c.lineWidth = .7;
    for (let y = BOTTOM + 1; y < H; y += 5) for (let x = 246 + ((y / 5) & 1) * 5; x < 300; x += 11) c.strokeRect(x, y, 10, 4.4);
    for (const z of G.zones) {
      c.fillStyle = PLOT[z.grade]; c.strokeStyle = 'rgba(122,82,51,.45)'; c.lineWidth = 1;
      c.beginPath(); c.roundRect(z.x, z.y, z.w, z.h, 8); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.35)';
      for (let i = 0; i < 16; i++) { const h = hash32(z.grade + i); c.beginPath(); c.ellipse(z.x + 6 + h % (z.w - 12), z.y + 14 + (h >>> 9) % (z.h - 20), 2.2, .9, 0, 0, 7); c.fill(); }
    }
    if (G.hasBoth && typeof propOk === 'function' && propOk('flowers')) for (const x of [150, 372]) c.drawImage(PROPS.flowers, x, G.midY + 1, 13, 10);
  }
  const bgReady = () => typeof BG !== 'undefined' && BG.complete && BG.naturalWidth > 0;

  // ---------- 5. 글자·배지 (HTML) ----------
  function badgesOf(s) {
    const b = [];
    if (D.isAbsent(s)) b.push(['🔴 결석', '오늘 결석', 'red']);
    if (D.missing(s) > 0) b.push([`🔴${D.missing(s)}`, `숙제·OMR 미제출 ${D.missing(s)}건`, 'red']);
    if (s.reward > 0) b.push(['🎁', `룰렛 지급대기 ${s.reward}건`]);
    if (s.streak >= 2) b.push([`🔥${s.streak}`, `${s.streak}일 연속`]);
    if (s.isNew) b.push(['🌱', '신규 학생']);
    if (s.requests > 0) b.push([`💬요청${s.requests}`, `수정요청 ${s.requests}건`]);
    return b;
  }
  function renderLayer() {
    const put = (n, x, y) => { n.style.left = x * SCALE + 'px'; n.style.top = y * SCALE + 'px'; return n; };
    layer.style.setProperty('--u', SCALE + 'px');
    const kids = G.hasBoth ? [
      put(el('div', { class: 'stu-tier' }, '▲ 중등부 · 고등부 ▼'), W / 2, G.midY + GAP / 2)
    ] : [];
    for (const z of G.zones) {
      const turn = d => e => { e.stopPropagation(); pages[z.grade] = z.page + d; touch(); };
      kids.push(put(el('div', { class: 'stu-sign' }, el('span', {}, `${z.grade} · ${z.total}명`),
        z.pages > 1 && el('button', { type: 'button', disabled: z.page === 0, onclick: turn(-1), 'aria-label': z.grade + ' 이전 학생들' }, '◀'),
        z.pages > 1 && el('small', {}, `${z.page + 1}/${z.pages}`),
        z.pages > 1 && el('button', { type: 'button', disabled: z.page === z.pages - 1, onclick: turn(1), 'aria-label': z.grade + ' 다음 학생들' }, '▶')
      ), z.x + z.w / 2, z.y + 4.5));
    }
    for (const p of G.spots) {
      const bs = badgesOf(p.s);
      if (p.tag) kids.push(put(el('div', { class: 'stu-class' }, p.tag.label), p.x - p.cell / 2 + 1, p.y - p.size - 7));
      const b = el('button', {
        type: 'button', class: 'stu', title: [p.s.name, ...bs.map(x => x[1])].join(' · '),
        onclick: e => { e.stopPropagation(); e.currentTarget.blur(); open(p.s.key); }
      }, bs.length > 0 && el('span', { class: 'stu-badge' + (bs[0][2] ? ' red' : '') }, bs.slice(0, 2).map(x => x[0]).join(' ') + (bs.length > 2 ? '⋯' : '')), el('span', { class: 'stu-name' }, p.s.name));
      b.style.width = p.cell * SCALE + 'px';
      b.style.height = (p.size + 5.5) * SCALE + 'px';
      b.style.zIndex = String(Math.round(p.y));
      kids.push(put(b, p.x, p.y - p.size));
    }
    if (!G.shown) {
      const none = data.source === 'none';
      kids.push(put(el('div', { class: 'stu-empty' },
        el('b', {}, none ? '🎓 아직 연결된 학생 명부가 없어요' : '조건에 맞는 학생이 없어요'),
        none && el('span', {}, '명부 시트를 복사해 붙여넣으면 바로 학생들이 나타나요'),
        el('button', { type: 'button', onclick: none ? openRoster : () => bar.querySelector('.stu-chip').click() }, none ? '📥 명부 붙여넣기' : '전체 보기')
      ), W / 2, G.midY + GAP / 2));
    }
    layer.replaceChildren(...kids);
  }

  // ---------- 6. 매 프레임 ----------
  let drawnKey = '';
  function tick(now, drawables) {
    const on = inZone();
    if (!layer) {
      if (!on) return;
      layer = el('div', { id: 'pfStuLayer' });
      $('overlay').append(layer);
      buildBar();
      renderBar();
    }
    if (layer.hidden === on) { layer.hidden = !on; bar.hidden = !on; measuredAt = 0; }
    if (!on) return;
    measure(now);
    const key = [SCALE, topY, ver, bgReady() ? BG.src : ''].join('|');
    if (key !== drawnKey) { drawnKey = key; layout(); }
    ctx.drawImage(ground, 0, 0, W, H);
    for (const p of G.spots) drawables.push({ y: p.y, f: () => {
      const t = now + p.seed, k = p.size / ART_BODY, breath = 1 + Math.sin(t / 560) * .014;
      ctx.fillStyle = 'rgba(70,45,25,.2)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size * .22, p.size * .05, 0, 0, 7); ctx.fill();
      const im = spriteOf(p.art);
      if (!im) return;   // 그림이 아직 안 왔어도 이름표와 배지는 그대로 쓸 수 있다
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im, p.x - ART_SIZE * k / 2, p.y - ART_FOOT * k * breath, ART_SIZE * k, ART_SIZE * k * breath);
    } });
  }

  function nearest(x, y) {
    let best = null;
    for (const p of G ? G.spots : []) {
      const dist = Math.hypot(p.x - x, p.y - y);
      if (dist <= 20 && (!best || dist < best.dist)) best = { id: p.s.key, name: p.s.name, student: true, x: p.x, y: p.y, dist };
    }
    return best;
  }

  // ---------- 7. 팝업 ----------
  function dialog(...kids) {
    let dlg = $('pfStudentDlg');
    if (!dlg) {
      dlg = el('div', { id: 'pfStudentDlg', onclick: e => { if (e.target === dlg) close(); } });
      document.body.append(dlg);
    }
    const box = el('div', { class: 'stu-pop', role: 'dialog', 'aria-modal': 'true', tabIndex: -1 }, el('button', { type: 'button', class: 'stu-x', 'aria-label': '닫기', onclick: close }, '×'), ...kids);
    dlg.replaceChildren(box);
    dlg.style.display = 'flex';
    box.focus();
    return box;
  }
  function close() {
    const dlg = $('pfStudentDlg');
    if (!dlg || dlg.style.display === 'none' || !dlg.style.display) return false;
    dlg.style.display = 'none';
    dlg.replaceChildren();
    return true;
  }

  async function goMypage(s) {
    // 마이페이지에는 학생별 바로가기 주소가 없어, 이름을 복사해 두고 선생님 화면을 연다 (이름은 주소에 넣지 않는다)
    const copied = navigator.clipboard ? navigator.clipboard.writeText(s.name).then(() => true, () => false) : Promise.resolve(false);
    window.open(MYPAGE, '_blank', 'noopener');
    say(await copied ? `📋 '${s.name}' 이름을 복사했어요. 선생님 화면에서 학생을 찾아 대리 접속해 주세요` : '선생님 화면에서 학생을 찾아 대리 접속해 주세요');
  }

  // 전화상담·이력은 기기에 저장하지 않고 화면이 열려 있는 동안만 들고 있는다
  const HIST_MS = 60000, histBox = new Map();
  const keepHistory = (key, got) => {
    const box = { calls: got.calls || [], issues: got.issues || [] };
    histBox.set(key, { at: Date.now(), data: box });
    return box;
  };
  // 학생 마을에 들어오면 지금 보는 선생님 학생들의 이력을 한 번에 받아 둬서 팝업이 바로 채워진다
  let warmTimer = 0;
  const warmed = {};
  function warmHistory() {
    clearTimeout(warmTimer);
    warmTimer = setTimeout(async () => {
      const list = byTeacher().filter(s => s.id), who = teacher || ALL_TEACHERS;
      if (!inZone() || data.source !== 'live' || window.PF.stale() || !list.length || Date.now() - (warmed[who] || 0) < 300000) return;
      warmed[who] = Date.now();
      const asked = Date.now();
      try {
        const r = await window.PF.ask({ action: 'student_history', studentIds: list.map(s => s.id) });
        if (r.histories) for (const s of list) if (!(histBox.get(s.key) || { at: 0 }).at || histBox.get(s.key).at < asked) keepHistory(s.key, r.histories[s.id] || {});
      } catch (e) { warmed[who] = 0; }   // 미리 받기는 실패해도 팝업을 열 때 다시 받는다
    }, 500);
  }
  async function historyOf(s) {
    let got;
    if (data.source === 'demo') got = (window.PF.state().studentHistory || {})[s.id] || {};
    else if (data.source === 'live') got = await window.PF.ask({ action: 'student_history', studentId: s.id });
    else throw new Error('실시간 연동 중일 때 볼 수 있어요');
    return keepHistory(s.key, got);
  }
  const ICON = { 전화상담: '📞', 반이동: '🔀', 신규등원: '🌱', 퇴원: '👋' };
  const dateLabel = d => (d ? d.slice(2).replace(/-/g, '.') : '날짜 없음') + (d > D.todayYmd() ? ' 예정' : '');
  function logItem(h) {
    const tags = h.tag.split(/[,·]/).map(t => t.trim()).filter(Boolean).slice(0, 4);
    const move = h.type === '반이동' && h.from && h.to;
    return el('li', { class: 'stu-log' },
      el('div', { class: 'stu-log-top' }, el('time', {}, dateLabel(h.date)), el('b', {}, `${ICON[h.type] || '📌'} ${h.type}`),
        h.locked && el('span', { class: 'stu-tag lock', title: '원장전용 기록이라 결론만 보여요' }, '🔒 원장전용'), ...tags.map(t => el('span', { class: 'stu-tag' }, t))),
      move && el('p', { class: 'stu-move-line' }, `${h.from} → ${h.to}`),
      !move && h.to && el('p', {}, h.to),
      h.text && el('p', {}, h.text));
  }
  async function showHistory(side, s) {
    const run = side.run = {}, hit = histBox.get(s.key);
    if (hit) fillHistory(side, hit.data);
    else side.replaceChildren(el('p', { class: 'stu-none', role: 'status' }, '이력을 불러오는 중…'));
    if (hit && Date.now() - hit.at < HIST_MS) return;
    let box;
    try { box = await historyOf(s); } catch (e) {
      if (side.run !== run || hit) return;   // 이미 보여 준 이력이 있으면 그대로 둔다
      const old = /지원하지 않는/.test(e.message);
      side.replaceChildren(el('p', { class: 'stu-none', role: 'alert' }, old ? '서버가 새 버전으로 바뀌는 중이에요. 1분 뒤 다시 열어 주세요' : `이력을 불러오지 못했어요. ${e.message}`),
        data.source === 'live' && el('button', { type: 'button', class: 'stu-retry', onclick: () => showHistory(side, s) }, '다시 불러오기'));
      return;
    }
    if (side.run !== run) return;   // 기다리는 사이 반 이동 화면으로 바뀌었다
    if (!hit || JSON.stringify(hit.data) !== JSON.stringify(box)) fillHistory(side, box);
  }
  function fillHistory(side, box) {
    const part = (title, list, none) => [el('h4', {}, title, el('small', {}, `${list.length}건`)),
      list.length ? el('ol', { class: 'stu-logs' }, ...list.map(logItem)) : el('p', { class: 'stu-none' }, none)];
    side.replaceChildren(
      ...part('📞 최근 전화상담 결론', box.calls, '전화상담 기록이 없어요'),
      ...part('🗂️ 반이동·신규·특이사항', box.issues, '남아 있는 이력이 없어요'));
    side.scrollTop = 0;
  }

  // 명부 탭은 다른 시트를 자동으로 불러오는 수식이라 고치지 않는다. 이력에 예약만 남긴다
  function showMove(side, s) {
    side.run = {};
    const now = mainClass(s), slots = new Map();
    for (const x of data.students) for (const c of x.classes) {
      if (!c.teacher || !c.dayGroup || !c.time) continue;
      const k = [c.teacher, c.dayGroup, c.time].join('|');
      if (!slots.has(k)) slots.set(k, { ...c, n: 0 });
      slots.get(k).n++;
    }
    const all = [...slots.values()], ko = (a, b) => a.localeCompare(b, 'ko');
    const names = [...new Set(all.map(c => c.teacher))].sort(ko);
    const tSel = el('select', {}, ...names.map(n => el('option', { value: n }, n + ' 선생님')));
    const cSel = el('select', {});
    const day = el('input', { type: 'date', min: D.todayYmd() });
    const memo = el('textarea', { rows: 2, maxLength: 300, placeholder: '예: 학원 시간이 겹쳐서 이동' });
    const err = el('p', { class: 'stu-err', role: 'alert' });
    const go = el('button', { type: 'button', class: 'go' }, '🔀 이동 예약 남기기');
    const mine = c => s.classes.some(m => m.teacher === c.teacher && m.dayGroup === c.dayGroup && m.time === c.time);
    let list = [];
    const pickClass = () => { const c = list[cSel.value]; if (c) day.value = D.nextClassDate(c.days); go.disabled = !c; };
    const pickTeacher = () => {
      list = all.filter(c => c.teacher === tSel.value && !mine(c)).sort((a, b) => ko(a.label, b.label));
      cSel.replaceChildren(...(list.length ? list.map((c, i) => el('option', { value: String(i) }, `${c.label} · 지금 ${c.n}명`)) : [el('option', { value: '' }, '옮길 수 있는 다른 반이 없어요')]));
      pickClass();
    };
    tSel.onchange = pickTeacher;
    cSel.onchange = pickClass;
    if (names.includes(now.teacher)) tSel.value = now.teacher;
    pickTeacher();
    go.onclick = async () => {
      const c = list[cSel.value];
      if (!c) return;
      if (!day.value) { err.textContent = '이동일을 골라 주세요'; return; }
      go.disabled = true; err.textContent = ''; go.textContent = '저장하는 중…';
      try {
        const r = await window.PF.post({ action: 'student_move', studentId: s.id, teacher: c.teacher, dayGroup: c.dayGroup, time: c.time, date: day.value, memo: memo.value });
        histBox.delete(s.key);
        say(r.duplicated ? '이미 남겨 둔 같은 예약이 있어요' : `🔀 ${s.name} 학생의 이동 예약을 이력에 남겼어요. 원본 명부도 고쳐 주세요`);
        if (side.isConnected) showHistory(side, s);
      } catch (e) {
        err.textContent = e.message; go.disabled = false; go.textContent = '🔀 이동 예약 남기기';
      }
    };
    const field = (label, input) => el('label', { class: 'stu-field' }, el('span', {}, label), input);
    side.replaceChildren(
      el('h4', {}, '🔀 반 이동 예약'),
      el('p', { class: 'stu-note' }, el('b', {}, '이력에 예약만 남고 반은 바로 바뀌지 않아요.'), el('br'),
        "실제 반은 원본 '재원생명부' 시트에서 바꿔 주세요. 그러면 캐릭터도 옮겨 가요."),
      el('p', {}, `지금 반: ${now.teacher ? now.teacher + ' 선생님 · ' : ''}${now.label}`),
      field('옮길 선생님', tSel), field('요일·시간 (반)', cSel), field('이동일', day), field('이동 메모 (선택)', memo), err,
      el('div', { class: 'stu-acts' }, go, el('button', { type: 'button', onclick: () => showHistory(side, s) }, '← 이력으로 돌아가기')));
    side.scrollTop = 0;
    if (matchMedia('(max-width: 760px)').matches) side.scrollIntoView({ block: 'start' });
    tSel.focus({ preventScroll: true });
  }

  // ---------- 최근 시험 성적 추이 (꺾은선) ----------
  function svg(tag, attrs, ...kids) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  }
  // null = 아직 못 받음, [] = 성적 없음
  function scoresOf(s) {
    const box = ((window.PF && window.PF.state && window.PF.state()) || {}).scores;
    if (!box || !box.map) return null;
    return box.map[s.id && !/^SH-\d+$/.test(s.id) ? 'ID:' + s.id : 'NM:' + s.name] || [];
  }
  function fillScores(card, s) {
    const list = scoresOf(s), sig = JSON.stringify(list);
    if (card.sig === sig) return;   // 같은 성적이면 보고 있던 툴팁을 지우지 않는다
    card.sig = sig;
    const head = (...more) => el('div', { class: 'stu-score-top' }, el('b', {}, '📈 최근 시험 성적 추이'), ...more);
    if (!list || !list.length) {
      const wait = !list && data.source === 'live';
      const twin = !wait && data.students.some(x => x !== s && x.name === s.name);
      card.replaceChildren(head(), el('p', { class: 'stu-score-none', role: 'status' }, wait ? '성적을 모으는 중이에요…' : '최근 시험 성적 없음',
        twin && el('small', {}, '이름이 같은 학생이 있어 학생ID가 적힌 성적만 보여요')));
      return;
    }
    const W = 360, H = 88, L = 28, R = 20, T = 20, B = 17, n = list.length;
    const top = 100, low = Math.max(0, Math.min(60, Math.floor(Math.min(...list.map(v => v[2])) / 20) * 20));
    const x = i => (n === 1 ? (L + W - R) / 2 : L + 14 + i * (W - L - R - 14) / (n - 1));
    const y = v => T + (top - Math.max(low, Math.min(top, v))) / (top - low) * (H - T - B);
    const day = (d, full) => (d ? (full ? d.replace(/-/g, '.') : d.slice(5).replace('-', '.')) : '날짜 없음');
    const tip = el('div', { class: 'stu-tip', hidden: true });
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': `최근 시험 ${n}회 점수` });
    for (const v of [top, (top + low) / 2, low]) g.append(
      svg('line', { x1: L, x2: W - 4, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: L - 5, y: y(v) + 3.5, class: 'ax', 'text-anchor': 'end' }, String(v)));
    if (n > 1) g.append(svg('polyline', { points: list.map((v, i) => `${x(i)},${y(v[2])}`).join(' '), class: 'line' }));
    const show = (i, dot) => {
      const [d, name, p] = list[i];
      tip.replaceChildren(el('b', {}, `${p}점`), el('span', {}, day(d, true)), el('p', {}, name));
      tip.hidden = false;
      const r = dot.getBoundingClientRect(), half = tip.offsetWidth / 2, at = r.left + r.width / 2 - card.getBoundingClientRect().left;
      tip.style.left = Math.max(half + 4, Math.min(card.clientWidth - half - 4, at)) + 'px';
      dot.classList.add('on');
    };
    const step = n > 1 ? x(1) - x(0) : W - L - R;
    list.forEach((v, i) => {
      const dot = svg('circle', { cx: x(i), cy: y(v[2]), r: 4, class: 'dot' });
      // 점이 작아 세로 띠 전체를 마우스·손가락·키보드로 고를 수 있게 한다
      const hit = svg('rect', { x: x(i) - step / 2, y: 0, width: step, height: H, class: 'hit', tabindex: 0, role: 'img', 'aria-label': `${v[1]}, ${day(v[0], true)}, ${v[2]}점` });
      const hide = () => { tip.hidden = true; dot.classList.remove('on'); };
      hit.addEventListener('pointerenter', () => show(i, dot));
      hit.addEventListener('pointerleave', hide);
      hit.addEventListener('focus', () => show(i, dot));
      hit.addEventListener('blur', hide);
      g.append(dot, hit);
    });
    const last = list[n - 1];
    g.append(svg('text', { x: x(n - 1), y: y(last[2]) - 8, class: 'now', 'text-anchor': 'middle' }, String(last[2])));
    if (n > 1) g.append(svg('text', { x: x(0), y: H - 3, class: 'ax', 'text-anchor': 'middle' }, day(list[0][0])));
    g.append(svg('text', { x: x(n - 1), y: H - 3, class: 'ax', 'text-anchor': 'middle' }, day(last[0])));
    card.replaceChildren(head(el('small', {}, n > 1 ? `최근 ${n}회 · 100점 환산` : '1회 기록 · 100점 환산')), g, tip);
  }
  // 팝업을 연 채로 새 성적이 오면 그래프만 바꾼다
  let scoreCard = null;
  function refreshScores() {
    if (!scoreCard || !scoreCard.node.isConnected) { scoreCard = null; return; }
    fillScores(scoreCard.node, data.students.find(x => x.key === scoreCard.key) || scoreCard.s);
  }
  // 화면을 연 뒤 한 번, 그다음은 학생 마을을 보는 동안에만 새로 받는다
  let scoresAsked = false;
  function warmScores() {
    if (data.source !== 'live' || window.PF.stale() || (scoresAsked && !inZone())) return;
    scoresAsked = true;
    window.PF.loadScores();
  }

  function open(key) {
    const s = data.students.find(x => x.key === key);
    if (!s) return;
    const g = D.genderOf(s);
    const face = el('img', { src: artUrl(artOf(s)), srcset: `${artUrl(artOf(s))} 256w, ${artUrl(artOf(s), 512)} 512w`, sizes: '140px', alt: '', class: 'stu-face' });
    const NONE = '—';   // 아직 자료가 없는 칸. 이유는 마우스를 올리면 나온다
    const num = (v, unit, zero) => (v === null ? NONE : v > 0 ? v + unit : zero);
    const row = (k, v, red, why) => el('div', { class: 'stu-row' + (v === NONE ? ' wait' : red ? ' red' : ''), title: v === NONE ? why || '아직 모아 둔 자료가 없어요' : '' }, el('span', {}, k), el('b', {}, v));
    const memo = el('div', { class: 'stu-memo' },
      el('b', {}, '💬 상태 메모'),
      el('p', {}, [s.requests > 0 && `수정요청 ${s.requests}건이 있어요.`, s.att && s.att.memo && `출결 메모: ${s.att.memo}`, s.memo].filter(Boolean).join('\n') || '등록된 메모가 없어요.'));
    const scores = el('section', { class: 'stu-score', 'aria-label': '최근 시험 성적 추이' });
    scoreCard = { node: scores, key, s };
    fillScores(scores, s);
    const side = el('section', { class: 'stu-side', 'aria-label': '상담과 이력' });
    const main = el('div', { class: 'stu-main' },
      el('div', { class: 'stu-head' }, face, el('div', {},
        el('h3', {}, s.name),
        el('p', {}, s.grade),
        ...s.classes.map(c => el('p', {}, c.label + (c.teacher ? ` · ${c.teacher} 선생님` : ''))),
        el('small', {}, `${g.gender === 'm' ? '👦 남학생' : '👧 여학생'} 아바타 · ${g.source === 'manual' ? '직접 바꿈' : g.source === 'name' ? '이름으로 추정' : '추정 (확인 필요)'}`)
      )),
      el('div', { class: 'stu-rows' },
        row('오늘 출결', s.att && s.att.status ? s.att.status : s.attLinked ? (D.isToday(s) ? '기록 전' : '오늘 수업 없음') : NONE, D.isAbsent(s)),
        row(s.clinicOnly ? '클리닉 OMR 미제출' : 'OMR 미제출', num(s.missingOmr, '건', '없음'), s.missingOmr > 0),
        row('숙제 미제출', num(s.missingHw, '건', '없음'), s.missingHw > 0, '학생별 숙제 제출을 적는 시트가 아직 없어요'),
        row('🎁 룰렛 지급대기', num(s.reward, '건', '없음')),
        row('🔥 연속 스트릭', num(s.streak, '일', '0일')),
        row('🌱 등록일', s.enrolled ? s.enrolled.slice(2).replace(/-/g, '.') + (s.isNew ? ' 신규' : '') : s.isNew ? '신규' : NONE)
      ),
      scores,
      memo,
      el('div', { class: 'stu-acts' },
        el('button', { type: 'button', class: 'go', onclick: () => goMypage(s) }, '🏠 마이페이지 대리 접속'),
        el('button', { type: 'button', onclick: () => {
          const r = D.toggleGender(s);
          touch();
          open(key);
          say(r.saved ? `${r.gender === 'm' ? '👦 남학생' : '👧 여학생'}으로 바꿔 저장했어요` : '브라우저 저장 공간이 부족해 바꾸지 못했어요');
        } }, '👦↔👧 성별 전환'),
        el('button', { type: 'button', onclick: () => showMove(side, s) }, '🔀 반 이동')
      )
    );
    dialog(el('div', { class: 'stu-cols' }, main, el('div', { class: 'stu-side-wrap' }, side))).classList.add('wide');
    showHistory(side, s);
  }

  function openRoster() {
    const ta = el('textarea', { rows: 6, placeholder: '요일\t시간\t이름\t구분\t학년 …', 'aria-label': '복사한 명부' });
    const note = el('p', { class: 'stu-err', role: 'alert' });
    const INFO = {
      live: '빌리지 서버에서 학생 자료를 실시간으로 받고 있어요. 붙여넣은 명부는 쓰지 않아요.',
      demo: '지금은 가상의 학생으로 만든 체험 자료예요.',
      local: `이 기기에 저장한 명부를 쓰고 있어요 (${new Date(data.at || 0).toLocaleDateString('ko-KR')} 저장).`,
      none: '빌리지 서버가 아직 학생 자료를 보내지 않아요. 연결되기 전까지 명부를 붙여넣어 쓸 수 있어요.'
    };
    dialog(
      el('h3', {}, '📥 학생 명부 연결'),
      el('p', {}, INFO[data.source]),
      el('p', {}, "본부 & 학생명부 시트의 '공유명부_실시간연동' 탭에서 제목 줄까지 전체를 복사해 붙여넣어 주세요."),
      ta,
      el('small', {}, '이 브라우저에만 저장돼요. 연락처와 학교 이름은 저장하지 않아요. 공용 PC에서는 쓰고 나서 지워 주세요.'),
      note,
      el('div', { class: 'stu-acts' },
        el('button', { type: 'button', class: 'go', onclick: () => {
          try { const n = D.saveRoster(ta.value); reload(); close(); say(`🎓 학생 ${n}명을 불러왔어요`); } catch (e) { note.textContent = e.message; }
        } }, '명부 저장'),
        el('button', { type: 'button', onclick: () => { D.clearRoster(); reload(); close(); say('이 기기의 명부를 지웠어요'); } }, '저장한 명부 지우기')
      )
    );
  }

  window.addEventListener('pf-state', () => { reload(); refreshScores(); warmHistory(); warmScores(); });
  window.addEventListener('pf-scores', refreshScores);
  window.addEventListener('pf-sync', renderBar);
  window.addEventListener('pf-zone-change', () => { close(); if (inZone()) { reload(); warmHistory(); warmScores(); } });

  return { tick, nearest, open, close };
})();
