// PF 에이전트 마을 — 원본 화면에 덧붙이는 PF 전용 창 (완료 처리·시험지 공장 8단계·연결 설정)
// 원본 엔진의 전역(openId, esc, toast, poll, openPanel, HIST)을 그대로 쓴다.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const STAGES = ['① 시험지 제작', '② 시험지 최종OK', '③ 교사용·해설', '④ 교사용·해설', '⑤ 교사용·해설', '⑥ 교사용·해설', '⑦ 제미나이 검수', '⑧ 클로드 검수'];
  const KEYS = ['need_exam', 'need_student_ok', 'need_teacher', 'need_teacher', 'need_teacher', 'need_teacher', 'need_gemini_qa', 'need_claude_qa'];
  const FILTERS = { all: '전체', need_exam: '제작 대기', need_student_ok: '최종OK 대기', need_teacher: '교사용 대기', need_gemini_qa: '검수 대기', need_claude_qa: '클로드⑧ 대기', hold: '보류', done: '완전마감' };
  let view = '', filter = 'all';

  // ---------- 주민 대화창: 대기 요청 완료·보류 ----------
  function drawBox() {
    const box = $('pfBox'), id = openId; if (!box || !id) return;
    const wait = PF.reqsOf(id).filter(q => q.status === '대기');
    const key = id + JSON.stringify(wait);
    if (box._k === key) return;
    if (box._id === id && box.contains(document.activeElement) && document.activeElement.value) return;   // 회신을 쓰는 중이면 그대로 둔다
    box._k = key; box._id = id;
    box.innerHTML = `<div class="th">📋 대기 요청 ${wait.length}건</div>` + wait.map(q => `<div class="pfreq" data-req="${esc(q.reqId)}"><b>${esc(q.reqId)}</b> ${esc(q.title || '')}<small>보낸 방: ${esc(q.from || '')} · ${esc(q.createdAt || '')}</small>` +
      (q.reply ? `<small>${esc(q.reply)}</small>` : '') +
      `<input placeholder="회신 (비워도 됨)" maxlength="500"><span><button class="mini" data-st="완료">✔ 완료 처리</button><button class="mini" data-st="보류">⏸ 보류</button></span></div>`).join('') +
      (id === 'exam' || id === 'bank' ? '<button class="mini" data-pf="factory">🏭 시험지 공장 8단계 보기</button>' : '');
  }
  async function finish(btn) {
    const row = btn.closest('[data-req]'), reqId = row.dataset.req, status = btn.dataset.st, text = row.querySelector('input').value.trim();
    const old = PF.reqsOf(openId).find(q => q.reqId === reqId) || {};
    if (!confirm(`${reqId} 요청을 「${status}」(으)로 바꿀까요?`)) return;
    row.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      await PF.post({ action: 'update', reqId, status, reply: text || old.reply || (status === '완료' ? `${reqId} 완료 — 선생님 확인` : '') });
      row.querySelector('input').value = '';
      const p = people.get(openId); if (p && status === '완료') p.cheer = performance.now() + 2800;   // 원본의 만세 동작
      toast(`✔ ${reqId} ${status} 처리했어요`);
    } catch (e) { toast('처리하지 못했어요: ' + e.message); row.querySelectorAll('button').forEach(b => { b.disabled = false; }); }
  }

  // ---------- 창 ----------
  function show(v) { view = v; $('pfModal').classList.add('open'); draw(); }
  function close() { view = ''; $('pfModal').classList.remove('open'); }
  function draw() {
    if (!view) return;
    $('pfModalBody').innerHTML = view === 'factory' ? factory() : view === 'requests' ? requests() : settings();
  }
  function items() {
    const f = (PF.state() || {}).examFactory || {};
    return (f.items || []).map(i => {
      const st = STAGES.map((_, n) => [true, 1, 'TRUE', 'O', 'o'].includes((i.stages || [])[n])), n = st.indexOf(false);
      return { ...i, st, key: i.stageKey || (n < 0 ? 'done' : KEYS[n]), hold: i.isHold === true || i.isHold === 'TRUE' };
    });
  }
  function factory() {
    const all = items(), booths = ((PF.state() || {}).examFactory || {}).booths || [];
    const hit = (i, f) => f === 'all' || (f === 'hold' ? i.hold : i.key === f), list = all.filter(i => hit(i, filter));
    return `<h2>🏭 시험지 공장 · 8단계</h2>
      <div class="pfst">${STAGES.map((s, n) => `<span>${s}<b>${all.filter(i => i.st[n]).length}/${all.length}</b></span>`).join('')}</div>
      <div class="pfbooth">${booths.map(b => `<span title="${esc([b.schedule, b.lastMemo].filter(Boolean).join(' · '))}"><i style="background:var(--${b.status === 'working' ? 'work' : b.status === 'waiting' ? 'alert' : 'idle'})"></i>${esc(b.name || '')}<small>${esc(b.currentExam || b.lineLabel || '')}</small></span>`).join('')}</div>
      <div class="pff">${Object.keys(FILTERS).map(f => `<button class="mini${f === filter ? ' on' : ''}" data-f8="${f}">${FILTERS[f]} ${all.filter(i => hit(i, f)).length}</button>`).join('')}</div>
      ${list.map(i => `<div class="pfitem"><div><b>${esc(i.course || '')} ${esc(i.title || '')}</b> <small>${esc(i.difficulty || '')} · ${esc(i.finalStatus || (i.key === 'done' ? '완전마감' : '진행중'))}</small>${i.memo ? `<small class="m">${esc(i.memo)}</small>` : ''}</div>
        <span class="dots">${i.st.map((on, n) => `<i class="${on ? 'on' : ''}" title="${STAGES[n]}">${n + 1}</i>`).join('')}</span>${i.claudePrompt ? `<button class="mini" data-copy="${all.indexOf(i)}">📋 지시문 복사</button>` : ''}</div>`).join('') || '<p>해당하는 시험지가 없어요</p>'}`;
  }
  function requests() {
    const q = ((PF.state() || {}).requests || []).slice().sort((a, b) => (b.status === '대기') - (a.status === '대기') || PF.ms(b.createdAt) - PF.ms(a.createdAt));
    return `<h2>📋 방간 요청함</h2>${q.map(r => `<div class="pfitem" data-go="${esc(r.toId)}"><div><b>${esc(r.reqId)}</b> ${esc(r.title || '')}<small class="m">${esc(r.from || '')} → ${esc(r.to || '')} · ${esc(r.createdAt || '')}</small>${r.reply ? `<small class="m">↳ ${esc(r.reply)}</small>` : ''}</div><span class="pill" style="background:var(--${r.status === '대기' ? 'alert' : r.status === '완료' ? 'work' : 'idle'})">${esc(r.status)}</span></div>`).join('') || '<p>요청이 없어요</p>'}`;
  }
  function settings() {
    const from = PF.get('pfVillage.lastFrom') || 'mypage';
    return `<h2>🔑 PF 연결 설정</h2><p class="${PF.error() ? 'bad' : ''}">${PF.DEMO ? '체험 화면(예시 자료)입니다.' : PF.error() ? '연결 안 됨: ' + esc(PF.error()) : PF.state() ? '연결됨 · ' + new Date(PF.at()).toLocaleTimeString('ko-KR') + ' 갱신' : '연결하는 중…'}</p>
      <label>마을 토큰 <small>이 기기에만 저장돼요</small><input id="pfTok" type="password" autocomplete="off" placeholder="${PF.token() ? '저장됨 — 바꿀 때만 입력' : '토큰을 붙여넣으세요'}"></label>
      <label>API 주소 <small>비우면 기본 주소</small><input id="pfUrl" value="${esc(PF.get('pfVillage.apiUrl'))}" placeholder="기본 주소 사용 중"></label>
      <label>지시를 보낼 때 「보낸 방」<select id="pfFrom">${PF.ROOMS.map(r => `<option value="${r.id}"${r.id === from ? ' selected' : ''}>${esc(r.building)} (${esc(r.name)})</option>`).join('')}</select></label>
      <div class="pff"><button class="mini on" data-save="1">저장하고 연결</button><button class="mini" data-clear="1">이 기기에서 토큰 지우기</button></div>`;
  }
  async function save() {
    const url = $('pfUrl').value.trim();
    if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { toast('구글 웹앱 주소(/exec)만 쓸 수 있어요'); return; }
    if ($('pfTok').value.trim()) PF.put('pfVillage.token', $('pfTok').value.trim());
    PF.put('pfVillage.apiUrl', url); PF.put('pfVillage.lastFrom', $('pfFrom').value);
    toast('연결하는 중…'); await PF.load(true); poll(true);
    if (PF.error()) { draw(); toast('연결하지 못했어요: ' + PF.error()); } else { close(); toast('✔ PF 마을에 연결했어요'); }
  }

  document.addEventListener('click', e => {
    const t = e.target, b = t.closest('button,[data-go]');
    if (t === $('pfModal')) return close();
    if (!b) return;
    const d = b.dataset;
    if (d.pf === 'close') close();
    else if (d.pf === 'refresh') { toast('새로 불러오는 중…'); PF.load(true).then(() => { poll(true); toast(PF.error() ? '못 불러왔어요: ' + PF.error() : '✔ 최신 상태예요'); }); }
    else if (d.pf) { $('hud').classList.remove('open'); show(d.pf); }
    else if (d.st && b.closest('#pfBox')) finish(b);
    else if (d.f8) { filter = d.f8; draw(); }
    else if (d.go !== undefined) { if (d.go) { close(); openPanel(d.go); } }
    else if (d.save) save();
    else if (d.clear) { PF.put('pfVillage.token', ''); PF.load(true).then(draw); }
    else if (d.copy) navigator.clipboard.writeText(items()[+d.copy].claudePrompt).then(() => toast('📋 복사했어요'), () => toast('복사하지 못했어요'));
  });
  // 원본 단축키(Esc 등)가 입력칸 글자를 가로채지 않게
  for (const id of ['pfModal', 'pfBox']) $(id).addEventListener('keydown', e => { if (e.key === 'Escape') close(); e.stopPropagation(); });

  // 오른쪽 위 사용량 판: 원본 모양 그대로, 내용만 PF 현황으로 (토큰 사용량은 PF API 에 없는 값)
  window.renderUsage = function () {
    const box = $('usage'), s = PF.state(); if (!box) return;
    const all = items(), done = all.filter(i => i.key === 'done').length, pct = all.length ? Math.round(done / all.length * 100) : 0;
    const wait = ((s || {}).requests || []).filter(q => q.status === '대기').length;
    const html = s ? `<div class="umini" title="시험지 공장 8단계 보기">🏭<span class="ub"><i style="width:${pct}%;background:var(--work)"></i></span><b>${done}/${all.length}</b><small>대기 요청 ${wait}건</small></div>` : '<div class="umini">🔑 <small>PF 연결 설정이 필요해요</small></div>';
    box.classList.add('mini');
    if (box._h !== html) { box.innerHTML = html; box._h = html; box.firstChild.onclick = () => show(s ? 'factory' : 'settings'); }
  };
  let asked = false;
  window.addEventListener('pf-state', () => {
    for (const k in HIST) delete HIST[k];
    if (view && view !== 'settings') draw();
    if (PF.error() && !PF.state() && !asked) { asked = true; show('settings'); }
    poll(true);
  });
  setInterval(drawBox, 400);
})();
