// PF 에이전트 마을 — 데이터 연결부 (원본 에이전트빌리지 server.py 자리를 대신한다)
// 원본 엔진(web/village.js)이 부르는 /api/* 를 가로채 PF 마을 API 응답으로 바꿔 준다. 그림·움직임은 건드리지 않는다.
(function () {
  'use strict';
  const API = 'https://script.google.com/macros/s/AKfycbyXYXkjb9Jldc3N4wCqzNxvgRHTn23sjajKTCbzbQ4GTB-sArvtsp7-dZPudEqCBu1ybw/exec';
  const ART = window.PF_ART;                    // art-manifest.js (스킨 목록·없는 포즈)
  const REFRESH_MS = 60000;
  const DEMO = /(?:^|[?&])demo=1(?:&|$)/.test(location.search.slice(1));

  // 주소 #token=… 은 저장하고 주소창에서 바로 지운다
  {
    const q = new URLSearchParams(location.hash.slice(1)), t = q.get('token');
    if (t) {
      try { localStorage.setItem('pfVillage.token', t.trim()); } catch (e) {}
      q.delete('token');
      history.replaceState(null, '', location.pathname + location.search + (String(q) ? '#' + q : ''));
    }
  }
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
  const jget = k => { try { return JSON.parse(get(k)) || {}; } catch (e) { return {}; } };
  const jput = (k, v) => put(k, JSON.stringify(v));
  const edit = (k, fn) => { const o = jget(k); fn(o); jput(k, o); };
  const K = { cast: 'pfV4.cast', pos: 'pfV4.pos', out: 'pfV4.out', tree: 'pfV4.tree', alias: 'pfV4.alias', scale: 'pfV4.scale', set: 'pfV4.settings' };

  const ROOMS = [
    { id: 'mypage', name: '시트+마이페이지 만들기', building: '마이페이지 연구소', skin: 's_07', x: 95, y: 105 },
    { id: 'attendance', name: '출석부, 달력', building: '출석·달력 관제탑', skin: 's_01', x: 205, y: 88 },
    { id: 'designer', name: '디자이너', building: '디자인 아틀리에', skin: 's_15', x: 340, y: 88 },
    { id: 'daily', name: '개인일상 DB', building: '개인일상 하우스', skin: 's_19', x: 450, y: 105 },
    { id: 'qa', name: '시트 검수', building: '시트 검수소', skin: 's_21', x: 95, y: 215 },
    { id: 'exam', name: '수학 문제 분석 + 시험지만들기', building: '시험지 공장', skin: 's_23', x: 190, y: 238 },
    { id: 'bank', name: '시험지 데이터화', building: '문제은행 창고', skin: 's_20', x: 355, y: 238 },
    { id: 'claude', name: '클로드 (PC 로컬)', building: '클로드 공방', skin: 's_08', x: 450, y: 215 },
    { id: 'gpt', name: 'GPT (Codex 교차검수)', building: '지피티 연구소', skin: 'codex', x: 396, y: 162 }
  ];

  // 시험지 공장 산하 7개 세부 부스 (귀여운 리트리버 강아지 부하 7마리 — examFactory.booths 실시간 연동)
  const BOOTH_DEFS = [
    { id: 'booth_exam01', boothId: 'exam01', name: '시험지01', line: 'exam', lineLabel: '시험지 제작', schedule: '새벽 00:45~05:45 (3호방)', x: 128, y: 266 },
    { id: 'booth_exam02', boothId: 'exam02', name: '시험지02', line: 'exam', lineLabel: '시험지 제작', schedule: '새벽 00:30~08:30 (2호방)', x: 150, y: 280 },
    { id: 'booth_exam03', boothId: 'exam03', name: '시험지03', line: 'exam', lineLabel: '시험지 제작', schedule: '새벽 01:00~09:00 (1호방)', x: 174, y: 288 },
    { id: 'booth_teacher01', boothId: 'teacher01', name: '교사용01', line: 'teacher', lineLabel: '교사용·해설지', schedule: '오후 15:00~21:00 (A방)', x: 200, y: 288 },
    { id: 'booth_teacher02', boothId: 'teacher02', name: '교사용02', line: 'teacher', lineLabel: '교사용·해설지', schedule: '오후 14:30~20:30 (B방)', x: 224, y: 280 },
    { id: 'booth_qa01', boothId: 'qa01', name: '검수01', line: 'qa', lineLabel: '교차 검수', schedule: '수시 · ⑦ 최종검수', x: 248, y: 266 },
    { id: 'booth_qa02', boothId: 'qa02', name: '검수02', line: 'qa', lineLabel: '교차 검수', schedule: '수시 · ⑦ 최종검수', x: 268, y: 250 }
  ];

  const idOf = n => {
    if (!n) return '';
    const s = String(n).trim(), low = s.toLowerCase();
    if (low === 'gpt' || s.includes('지피티') || low.includes('codex')) return 'gpt';
    return (ROOMS.find(r => r.id === s || r.name === s || r.building === s) || {}).id || '';
  };
  const ms = s => {
    if (!s) return 0;
    s = String(s).trim();
    const d = new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) && s.length > 10 ? s : s.replace(' ', 'T') + (s.length <= 10 ? 'T00:00' : '') + '+09:00');
    return isNaN(d) ? 0 : d.getTime();
  };

  const realFetch = window.fetch.bind(window);
  let state = null, at = 0, error = '', busy = null, seen = null;
  const receipts = {}, fresh = {};               // fresh: 새로 들어온 요청 → 주민끼리 걸어가 전하는 장면

  async function call(url, opt) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    try {
      const r = await realFetch(url, Object.assign({ cache: 'no-store', signal: c.signal }, opt));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = JSON.parse(await r.text());
      if (!j || j.ok === false) throw new Error((j && (j.error || j.message)) || '응답 오류');
      return j;
    } catch (e) {
      throw e.name === 'AbortError' ? new Error('응답 시간 초과') : e instanceof SyntaxError ? new Error('연결 주소의 응답을 읽지 못했어요') : e;
    } finally { clearTimeout(t); }
  }
  const apiUrl = () => get('pfVillage.apiUrl').trim() || API;
  const token = () => get('pfVillage.token').trim();

  function load(now) {
    if (busy) return now ? busy.then(() => load(true)) : busy;
    const run = async () => {
      try {
        if (!DEMO && !token()) throw new Error('토큰이 필요합니다');
        const u = DEMO ? 'village-state.sample.json'
          : apiUrl() + (apiUrl().includes('?') ? '&' : '?') + 'action=state&token=' + encodeURIComponent(token()) + (now ? '&nocache=1' : '');
        const j = await call(u);
        const reqs = (j.requests || []).map(q => ({ ...q, fromId: q.fromId || idOf(q.from), toId: q.toId || idOf(q.to), status: q.status || '대기' }));
        if (seen) for (const q of reqs) if (!seen.has(q.reqId)) fresh[q.reqId] = Date.now();
        seen = new Set(reqs.map(q => q.reqId));
        state = { ...j, requests: reqs }; error = '';
      } catch (e) { error = e.message || String(e); }
      at = Date.now(); busy = null;
      window.dispatchEvent(new Event('pf-state'));
    };
    return busy = run();
  }
  async function post(payload) {
    if (DEMO) throw new Error('체험 화면에서는 보낼 수 없어요');
    if (!token()) throw new Error('먼저 🔑 PF 연결 설정에서 토큰을 넣어 주세요');
    // Content-Type 을 지정하지 않아야 사전 요청(CORS) 없이 간다
    const j = await call(apiUrl(), { method: 'POST', body: JSON.stringify({ ...payload, token: token() }) });
    load(true);
    return j;
  }
  const reqsOf = id => ((state && state.requests) || []).filter(q => q.toId === id).sort((a, b) => ms(a.createdAt) - ms(b.createdAt) || String(a.reqId).localeCompare(String(b.reqId)));
  function boothDataOf(boothId) {
    const booths = (((state || {}).examFactory || {}).booths) || [];
    const bd = BOOTH_DEFS.find(b => b.id === boothId || b.boothId === boothId);
    if (!bd) return null;
    const live = booths.find(x => x.id === bd.boothId) || {};
    return {
      ...bd,
      status: live.status || 'idle',
      currentExam: live.currentExam || '',
      lastMemo: live.lastMemo || '',
      queueCount: typeof live.queueCount === 'number' ? live.queueCount : 0
    };
  }
  function talkLog(id) {
    const bd = boothDataOf(id);
    if (bd) {
      const logs = [
        { who: 'agent', at: '', text: `🐶 ${bd.name} (${bd.lineLabel})\n⏰ 가동 시간: ${bd.schedule}\n📦 라인 대기열: ${bd.queueCount}건` }
      ];
      if (bd.currentExam) logs.push({ who: 'agent', at: '', text: `🔨 현재 시험지: ${bd.currentExam}${bd.lastMemo ? '\n📝 메모: ' + bd.lastMemo : ''}` });
      else logs.push({ who: 'agent', at: '', text: bd.status === 'waiting' ? `⏳ 대기열 ${bd.queueCount}건 준비 중이에요! 시험지 공장에 지시를 보내면 함께 처리해요.` : '💤 지금은 배정된 시험지를 기다리며 쉬고 있어요.' });
      return logs;
    }
    const out = [];
    for (const q of reqsOf(id)) {
      out.push({ who: 'boss', at: q.createdAt || '', text: `[${q.reqId} · ${q.status}] ${q.title || ''}\n${q.body || ''}`.trim() });
      if (q.reply) out.push({ who: 'agent', at: q.completedAt || q.createdAt || '', text: `${q.reqId} 회신: ${q.reply}` });
    }
    return out;
  }

  function agents() {
    const pos = jget(K.pos), out = jget(K.out), tree = jget(K.tree), alias = jget(K.alias), cast = jget(K.cast);
    const mainList = ROOMS.map(m => {
      const r = ((state && state.rooms) || []).find(v => (v.id || idOf(v.name)) === m.id) || {};
      const wait = reqsOf(m.id).filter(q => q.status === '대기'), last = reqsOf(m.id).filter(q => q.reply).pop();
      const working = r.status === 'working' || wait.some(q => /\[자동처리중\]/.test(q.reply || ''));
      const need = r.status === 'error' ? (r.statusText || '확인이 필요해요')
        : wait.length ? `대기 요청 ${wait.length}건 — ${wait[0].title || wait[0].reqId}`
        : r.status === 'waiting' ? (r.statusText || '요청을 기다려요') : '';
      const when = Math.max(ms(r.lastUpdate), ...reqsOf(m.id).map(q => Math.max(ms(q.createdAt), ms(q.completedAt))), 0) || null;
      const eng = m.id === 'gpt' ? 'codex' : (m.id === 'claude' || cast[m.id] === 'none' ? 'claude' : 'gemini');
      return {
        id: m.id, title: alias[m.id] || r.building || m.building, inside: !out[m.id], visiting: false,
        engine: eng, native: false, link: '',
        working, needsAction: need, maybeApproval: false, pendingTool: '', stalled: false, statusCategory: '',
        speech: last ? last.reply : (r.statusText || ''), speechAt: last && ms(last.completedAt) ? new Date(ms(last.completedAt)).toISOString() : '',
        doing: r.statusText || '', summary: [r.role || (m.id === 'gpt' ? '시험지·코드 블라인드 교차검수 및 풀이 대조' : ''), r.decisions && '결정: ' + r.decisions].filter(Boolean).join(' · '),
        lastActivityAt: when, recent: talkLog(m.id).slice(-16), parent: tree[m.id] || null, parentSet: !!tree[m.id],
        pos: pos[m.id] || { x: m.x, y: m.y }, files: [], turns: 0, tokens: {}, cwd: r.name || m.name, model: '', effort: ''
      };
    });

    const boothList = BOOTH_DEFS.map(bd => {
      const live = boothDataOf(bd.id);
      const working = live.status === 'working';
      const statusLine = working
        ? `${live.currentExam || bd.lineLabel} 작업 중`
        : (live.queueCount > 0 ? `${bd.lineLabel} 대기 ${live.queueCount}건` : `${bd.lineLabel} 대기 중`);
      const parentVal = Object.prototype.hasOwnProperty.call(tree, bd.id) ? tree[bd.id] : 'exam';
      return {
        id: bd.id, boothId: bd.boothId, isBooth: true, scale: 0.64,
        title: alias[bd.id] || `🐶 ${bd.name}`, inside: !out[bd.id], visiting: false,
        engine: 'gemini', native: false, link: '',
        working, needsAction: '', maybeApproval: false, pendingTool: '', stalled: false, statusCategory: '',
        speech: live.currentExam ? `${live.currentExam}${live.lastMemo ? ' — ' + live.lastMemo : ''}` : `${bd.schedule} · ${statusLine}`,
        speechAt: '',
        doing: statusLine,
        summary: `${bd.lineLabel} · ${bd.schedule} · 대기열 ${live.queueCount}건`,
        lastActivityAt: at || null, recent: talkLog(bd.id),
        parent: parentVal, parentSet: true,
        pos: pos[bd.id] || { x: bd.x, y: bd.y, free: true },
        files: [], turns: 0, tokens: {}, cwd: `시험지 공장 > ${bd.name} (${bd.lineLabel})`, model: '', effort: ''
      };
    });

    return mainList.concat(boothList);
  }
  function artState() {
    const mine = jget(K.cast), cast = {};
    for (const r of ROOMS) if (mine[r.id] !== 'none') cast[r.id] = mine[r.id] || r.skin;
    for (const b of BOOTH_DEFS) if (mine[b.id] !== 'none') cast[b.id] = mine[b.id] || 's_19';
    return { cast, characters: ART.characters, jobs: {}, scales: { ...ART.scales, ...jget(K.scale) }, bgVersion: 0, artist: '', ownerName: jget(K.set).ownerName || '선생님', backgrounds: [] };
  }
  function order(b) {
    const id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const booth = BOOTH_DEFS.find(x => x.id === b.to);
    const room = ROOMS.find(r => r.id === (booth ? 'exam' : b.to));
    if (b.kind === 'rename') { edit(K.alias, o => { o[b.to] = b.title; }); receipts[id] = { ok: true }; return { id, alias: true, mail: { alive: true } }; }
    if (b.kind && b.kind !== 'say') return { error: 'PF 마을 고정 주민이라 이 기능은 쓰지 않아요' };
    if (!room) return { error: '받는 방을 찾지 못했어요' };
    const rawText = String(b.text || '').trim();
    const text = booth ? `[${booth.name}] ${rawText}` : rawText;
    const from = ROOMS.find(r => r.id === (get('pfVillage.lastFrom') || 'mypage')) || ROOMS[0];
    const first = text.split('\n')[0];
    receipts[id] = { pending: true };
    post({ action: 'create', from: from.name, to: room.name, title: first.length > 60 ? first.slice(0, 59) + '…' : first, body: text, linkPcQueue: false })
      .then(j => { receipts[id] = { ok: true, detail: j.reqId || '' }; }, e => { receipts[id] = { ok: false, error: e.message }; });
    return { id, mail: { alive: true } };
  }
  const NO = { error: '원본 데스크톱 앱 전용 기능이라 PF 웹 마을에서는 쓰지 않아요' };

  async function route(path, q, b) {
    switch (path) {
      case '/api/agents': {
        if (!at) await load(); else if (Date.now() - at > REFRESH_MS && !document.hidden) load();
        return { agents: agents(), film: false, now: Date.now() / 1000, mail: { alive: DEMO || !!(token() && !error), relayId: null },
          usage: { tokens: null, plan: null, settings: { hiddenIds: jget(K.set).hiddenIds || [] } } };
      }
      case '/api/art': return artState();
      case '/api/history': return { recent: talkLog(q.get('id')), more: false };
      case '/api/talks': {
        const since = +q.get('since') || 0;
        return { talks: ((state && state.requests) || []).map(r => ({ at: fresh[r.reqId] || ms(r.createdAt), from: r.fromId, to: r.toId, text: r.title || r.reqId, kind: 'say' }))
          .filter(t => t.at > since && t.from && t.to && t.from !== t.to).sort((x, y) => x.at - y.at) };
      }
      case '/api/order': return order(b);
      case '/api/member': edit(K.out, o => { b.inside ? delete o[b.id] : o[b.id] = 1; }); return { ok: true };
      case '/api/pos': edit(K.pos, o => { b.free === false ? delete o[b.id] : o[b.id] = { x: b.x, y: b.y, ...(b.free ? { free: true } : {}) }; }); return { ok: true };
      case '/api/tree': edit(K.tree, o => { b.parent ? o[b.child] = b.parent : (o[b.child] = null); }); return { ok: true };
      case '/api/settings': {
        const ok = ['ownerName', 'hiddenIds'].filter(k => k in b);
        if (!ok.length) return NO;
        edit(K.set, o => ok.forEach(k => { o[k] = b[k]; })); return { ok: true };
      }
      case '/api/art/assign': edit(K.cast, o => { o[b.id] = b.key || 'none'; }); return { ok: true };
      case '/api/art/scale': edit(K.scale, o => { o[b.key] = b.scale; }); return { ok: true };
      case '/api/dismiss': return { ok: true };
      case '/api/mailbox': return { enabled: false, letters: [], unread: 0 };
      case '/api/cs': return { enabled: false, items: [], unanswered: 0 };
      case '/api/neighbor': return { enabled: false, inbox: [], peers: [], unread: 0, share: [] };
      case '/api/ilchon': return { featureOn: false, featureAsked: true, incoming: [] };
      case '/api/phone': return { on: true, url: location.origin + location.pathname, tsUrl: null, tsInstalled: false };
    }
    if (path.startsWith('/api/receipt/')) return receipts[path.slice(13)] || { pending: true };
    return NO;
  }
  window.fetch = async function (input, opt) {
    const raw = typeof input === 'string' ? input : input.url;
    if (raw.startsWith('/api/')) {
      const u = new URL(raw, location.origin);
      let b = {}; try { b = JSON.parse((opt && opt.body) || '{}'); } catch (e) {}
      const j = await route(u.pathname, u.searchParams, b);
      return new Response(JSON.stringify(j), { status: j.error ? 400 : 200, headers: { 'Content-Type': 'application/json' } });
    }
    const m = raw.match(/web\/art\/([^/]+)\/sheet\.json/);
    if (m && !ART.keys.includes(m[1])) return new Response('null', { status: 200 });   // 원본 공개본에 없는 동물 그림
    return realFetch(input, opt);
  };
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...d, set(v) {
    const m = String(v).match(/web\/art\/([^/]+)\/(\w+)\.png/);
    if (m && (ART.missing[m[1]] || []).includes(m[2])) return;
    d.set.call(this, v);
  } });

  window.PF = { ROOMS, BOOTH_DEFS, boothDataOf, DEMO, load, post, reqsOf, ms, get, put, apiUrl, token, defaultApi: API, state: () => state, error: () => error, at: () => at };
})();
