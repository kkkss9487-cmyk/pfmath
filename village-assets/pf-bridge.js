// PF 에이전트 마을 v4.4 + v2.0 실무 관제탑 — 데이터 연결부 & 단일 집계 엔진
// 9개 방(GPT 포함) + 시험지 공장 강아지 부스 7마리 + 실시간 현황/알림함/8단계 자동검수 통합 지원
(function () {
  'use strict';
  const API = 'https://script.google.com/macros/s/AKfycbyXYXkjb9Jldc3N4wCqzNxvgRHTn23sjajKTCbzbQ4GTB-sArvtsp7-dZPudEqCBu1ybw/exec';
  const ART = window.PF_ART;
  const REFRESH_MS = 60000;
  const STALE_AUTO_MIN = 30;
  const DEMO = /(?:^|[?&])demo=1(?:&|$)/.test(location.search.slice(1));

  // 주소 #token=... 은 저장하고 주소창에서 즉시 제거
  {
    const q = new URLSearchParams(location.hash.slice(1)), t = q.get('token');
    if (t) {
      try { localStorage.setItem('pfVillage.token', t.trim()); } catch (e) {}
      q.delete('token');
      history.replaceState(null, '', location.pathname + location.search + (String(q) ? '#' + q : ''));
    }
  }

  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const SNAP = 'pfV4.snapshot';            // 마지막으로 성공한 마을·학생 자료 (다음에 열 때 먼저 보여 준다)
  const SNAP_MAX_MS = 7 * 86400000;
  const dropSnap = () => { try { localStorage.removeItem(SNAP); } catch (e) {} };
  const put = (k, v) => { if (k === 'pfVillage.token' && v !== get(k)) dropSnap(); try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
  const jget = k => { try { return JSON.parse(get(k)) || {}; } catch (e) { return {}; } };
  const jput = (k, v) => put(k, JSON.stringify(v));
  const edit = (k, fn) => { const o = jget(k); fn(o); jput(k, o); };
  const K = { cast: 'pfV4.cast', pos: 'pfV4.pos', out: 'pfV4.out', tree: 'pfV4.tree', alias: 'pfV4.alias', scale: 'pfV4.scale', set: 'pfV4.settings' };

  // 9개 메인 방 (v4.3 GPT 9번째 주민 '지피티 연구소' 유지)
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

  // 시험지 공장 산하 7개 세부 부스 (v4.2 리트리버 강아지 부하 7마리 유지)
  const BOOTH_DEFS = [
    { id: 'booth_exam01', boothId: 'exam01', name: '시험지01', line: 'exam', lineLabel: '시험지 제작', schedule: '새벽 00:45~05:45 (3호방)', x: 128, y: 266 },
    { id: 'booth_exam02', boothId: 'exam02', name: '시험지02', line: 'exam', lineLabel: '시험지 제작', schedule: '새벽 00:30~08:30 (2호방)', x: 150, y: 280 },
    { id: 'booth_exam03', boothId: 'exam03', name: '시험지03', line: 'exam', lineLabel: '시험지 제작', schedule: '새벽 01:00~09:00 (1호방)', x: 174, y: 288 },
    { id: 'booth_teacher01', boothId: 'teacher01', name: '교사용01', line: 'teacher', lineLabel: '교사용·해설지', schedule: '오후 15:00~21:00 (A방)', x: 200, y: 288 },
    { id: 'booth_teacher02', boothId: 'teacher02', name: '교사용02', line: 'teacher', lineLabel: '교사용·해설지', schedule: '오후 14:30~20:30 (B방)', x: 224, y: 280 },
    { id: 'booth_qa01', boothId: 'qa01', name: '검수01', line: 'qa', lineLabel: '교차 검수', schedule: '수시 · ⑦ 최종검수', x: 248, y: 266 },
    { id: 'booth_qa02', boothId: 'qa02', name: '검수02', line: 'qa', lineLabel: '교차 검수', schedule: '수시 · ⑦ 최종검수', x: 268, y: 250 }
  ];

  // CLAUDE.md 절대 안전 규칙 & pf_village_worker.py 위험 키워드 동기화
  const DANGEROUS_KEYWORDS = [
    'REQ-013',
    '영구 삭제',
    '완전 삭제',
    '시험지PDF 교체',
    '시험지 PDF 교체',
    '학생용 선교체',
    '원본 학생용',
    '학부모 발송',
    '문자 발송',
    '카톡 발송',
    '외부 발송',
    '비밀번호 변경',
    '토큰 변경'
  ];

  const EXAM_STAGES = [
    '① 시험지 제작',
    '② 시험지 최종OK',
    '③ 교사용·해설',
    '④ 교사용·해설',
    '⑤ 교사용·해설',
    '⑥ 교사용·해설',
    '⑦ 제미나이 검수',
    '⑧ 클로드 검수'
  ];
  const EXAM_STAGE_KEYS = [
    'need_exam', 'need_student_ok', 'need_teacher', 'need_teacher',
    'need_teacher', 'need_teacher', 'need_gemini_qa', 'need_claude_qa'
  ];

  const idOf = n => {
    if (!n) return '';
    const s = String(n).trim(), low = s.toLowerCase();
    if (low === 'gpt' || s.includes('지피티') || low.includes('codex')) return 'gpt';
    return (ROOMS.find(r => r.id === s || r.name === s || r.building === s) || {}).id || '';
  };
  const roomOf = n => {
    const id = idOf(n);
    return ROOMS.find(r => r.id === id) || null;
  };
  const ms = s => {
    if (!s) return 0;
    s = String(s).trim();
    const d = new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) && s.length > 10 ? s : s.replace(' ', 'T') + (s.length <= 10 ? 'T00:00' : '') + '+09:00');
    return isNaN(d) ? 0 : d.getTime();
  };

  const realFetch = window.fetch.bind(window);
  let state = null, at = 0, okAt = 0, error = '', busy = null, seen = null;
  let stale = false, manual = false, lastMs = 0;   // stale: 저장해 둔 자료를 보여 주는 중
  let cachedSummary = null, summaryVer = 0, stateVer = 0;
  const receipts = {}, fresh = {}, inFlight = new Set(), queuedStage8 = new Map();

  async function call(url, opt) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
    try {
      const r = await realFetch(url, Object.assign({ cache: 'no-store', signal: c.signal }, opt));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = JSON.parse(await r.text());
      if (!j || j.ok === false) throw new Error((j && (j.error || j.message)) || '응답 오류');
      return j;
    } catch (e) {
      throw e.name === 'AbortError'
        ? new Error('응답 시간 초과')
        : e instanceof SyntaxError
          ? new Error('연결 주소의 응답을 읽지 못했어요')
          : e;
    } finally { clearTimeout(t); }
  }

  const apiUrl = () => {
    const raw = get('pfVillage.apiUrl').trim();
    return /^https:\/\/script\.google\.com\//.test(raw) ? raw : API;
  };
  const token = () => get('pfVillage.token').trim();
  const sheetUrl = () => get('pfVillage.sheetUrl').trim();

  const normKey = s => String(s || '').replace(/\s+/g, '').toUpperCase();

  function isLockedRequest(q) {
    if (!q) return { locked: false, reason: '' };
    if (normKey(q.reqId) === 'REQ-013') return { locked: true, reason: 'REQ-013 영구 잠금' };
    const text = normKey(`${q.reqId || ''} ${q.title || ''} ${q.body || ''} ${q.reply || ''}`);
    for (const kw of DANGEROUS_KEYWORDS) {
      if (text.includes(normKey(kw))) {
        return { locked: true, reason: `안전 규칙 잠금 (${kw})` };
      }
    }
    return { locked: false, reason: '' };
  }

  function detectSensitiveText(text) {
    const s = String(text || '');
    const norm = normKey(s);
    const warnings = [];
    if (/01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/.test(s)) warnings.push('연락처(전화번호)로 보이는 숫자가 포함되어 있어요');
    if (/(?:token=|Bearer\s+|AIza[0-9A-Za-z_-]{10,}|sk-[A-Za-z0-9_-]{10,}|비밀번호\s*[:=])/i.test(s)) warnings.push('토큰·비밀번호 같은 민감정보가 포함되어 있어요');
    for (const kw of DANGEROUS_KEYWORDS) {
      if (norm.includes(normKey(kw))) {
        warnings.push(`안전 규칙 주의 항목('${kw}')이 포함되어 있어 자동 실행이 차단됩니다`);
        break;
      }
    }
    return warnings;
  }

  function buildHandoffText(opts) {
    const fromRoom = roomOf(opts.fromId || opts.from);
    const toRoom = roomOf(opts.toId || opts.to);
    const fromLabel = fromRoom ? fromRoom.name : (opts.from || '선생님');
    const toLabel = toRoom ? toRoom.name : (opts.to || '담당 방');
    const reqPart = opts.reqId ? ` ${opts.reqId}` : '';
    const title = String(opts.title || '').trim() || '작업 요청';
    const body = String(opts.body || '').trim() || title;
    return [
      `[${fromLabel} → ${toLabel}]${reqPart} ${title}`,
      '',
      '■ 요청 내용',
      body,
      '',
      '■ 완료 시 회신 형식',
      `${opts.reqId ? opts.reqId + ' ' : ''}완료 — 핵심 결과 1~2줄 요약 (현황판 방간_요청함 상태 반영)`
    ].join('\n');
  }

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

  function classifyRequest(q, serverNowMs) {
    const status = String(q.status || '대기').trim();
    const reply = String(q.reply || '').trim();
    const lock = isLockedRequest(q);
    const isWait = status === '대기';
    const isAutoRunning = isWait && /\[자동처리중\]/.test(reply);
    const isQaResult = isWait && /\[검수결과\]/.test(reply);
    const isApprovalWait = isWait && /\[(?:승인대기|자동보류|검수결과)\]/.test(reply);
    const isErrorReply = isWait && !isApprovalWait && !isAutoRunning && /(실행 오류|오류|실패|timeout|error)/i.test(reply);

    const autoTsMatch = reply.match(/\[자동처리중\]\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/);
    const autoRefMs = autoTsMatch ? ms(autoTsMatch[1]) : ms(q.updatedAt);
    const ageMin = (serverNowMs > 0 && autoRefMs > 0 && serverNowMs >= autoRefMs)
      ? Math.floor((serverNowMs - autoRefMs) / 60000)
      : null;
    const isStaleAuto = isAutoRunning && ageMin !== null && ageMin >= STALE_AUTO_MIN;
    const isAutoRetryable = !lock.locked && isWait && !isQaResult && (
      isStaleAuto ||
      isErrorReply ||
      (isApprovalWait && /(\[E:(?:CLI_ERR|TIMEOUT|NET_ERR|GIT_PUSH|EMPTY_OUT|QA_PARSE)\]|Reached max turns|시간 초과|네트워크 오류|워커 실행 오류|로컬 클로드 중단|로컬 클로드 실행 오류|응답이 비어|PDF 후보 겹침|git push 실패)/i.test(reply))
    );

    let kind = 'normal';
    let badge = status;
    let reason = '';
    if (isApprovalWait) {
      kind = 'approval';
      badge = /\[검수결과\]/.test(reply) ? '검수결과' : (/\[자동보류\]/.test(reply) ? '자동보류' : '승인대기');
      reason = reply;
    } else if (isErrorReply) {
      kind = 'error';
      badge = '실행오류';
      reason = reply;
    } else if (isStaleAuto) {
      kind = 'stale';
      badge = '처리멈춤';
      reason = `시트 기준 ${ageMin}분 이상 [자동처리중] 상태가 유지되고 있습니다.`;
    } else if (isAutoRunning) {
      kind = 'running';
      badge = '자동처리중';
      reason = reply;
    }

    const isAlert = isApprovalWait || isErrorReply || isStaleAuto;
    const canRetry = !DEMO && isWait && !lock.locked && isAlert && !isQaResult && (!isAutoRunning || isStaleAuto);
    const canComplete = !DEMO && isWait && !lock.locked;
    const canHold = !DEMO && isWait;

    return {
      kind, badge, reason, ageMin, isWait, isAlert, isAutoRunning, isStaleAuto, isQaResult, isAutoRetryable,
      isLocked: lock.locked, lockReason: lock.reason, canRetry, canComplete, canHold
    };
  }

  function summary() {
    if (cachedSummary && summaryVer === stateVer) return cachedSummary;
    const s = state || {};
    const serverNowMs = ms(s.generatedAt);
    const allReqs = (s.requests || []).map(q => ({
      ...q,
      meta: classifyRequest(q, serverNowMs)
    }));

    const byRoom = {};
    for (const m of ROOMS) {
      const r = (s.rooms || []).find(v => (v.id || idOf(v.name)) === m.id) || {};
      const list = allReqs
        .filter(q => q.toId === m.id)
        .sort((a, b) => ms(a.createdAt) - ms(b.createdAt) || String(a.reqId).localeCompare(String(b.reqId)));
      const pending = list.filter(q => q.meta.isWait);
      const completed = list.filter(q => !q.meta.isWait);
      const reqAlerts = pending.filter(q => q.meta.isAlert);
      const autoCount = pending.filter(q => q.meta.isAutoRunning && !q.meta.isStaleAuto).length;
      const roomError = r.status === 'error';
      const alertCount = reqAlerts.length + (roomError ? 1 : 0);
      const working = r.status === 'working' || autoCount > 0;
      const effStatus = roomError ? 'error'
        : alertCount > 0 ? 'alert'
        : working ? 'working'
        : pending.length > 0 || r.status === 'waiting' ? 'waiting'
        : 'idle';

      byRoom[m.id] = {
        ...m,
        room: r,
        status: effStatus,
        rawStatus: r.status || 'idle',
        statusText: r.statusText || '',
        role: r.role || (m.id === 'gpt' ? '시험지·코드 블라인드 교차검수 및 풀이 대조' : ''),
        decisions: r.decisions || '',
        lastUpdate: r.lastUpdate || '',
        roomError,
        pendingCount: pending.length,
        alertCount,
        autoCount,
        pending,
        completed,
        reqAlerts,
        all: list
      };
    }

    const reqAlerts = allReqs
      .filter(q => q.meta.isAlert)
      .sort((a, b) => {
        const ord = { error: 0, stale: 1, approval: 2 };
        return (ord[a.meta.kind] ?? 9) - (ord[b.meta.kind] ?? 9) || ms(b.createdAt) - ms(a.createdAt);
      });
    const roomErrors = ROOMS.map(m => byRoom[m.id]).filter(rm => rm.roomError);

    const rawExam = (s.examFactory || {});
    const examItems = (rawExam.items || []).map((i, idx) => {
      const st = EXAM_STAGES.map((_, n) => [true, 1, 'TRUE', 'O', 'o'].includes((i.stages || [])[n]));
      const firstFalse = st.indexOf(false);
      const key = i.stageKey || (firstFalse < 0 ? 'done' : EXAM_STAGE_KEYS[firstFalse]);
      const hold = i.isHold === true || i.isHold === 'TRUE';
      const bucket = key === 'done' ? 'done'
        : hold ? 'hold'
        : (firstFalse === 0 || key === 'need_exam') ? 'waiting'
        : 'in_progress';
      return { ...i, _idx: idx, st, key, hold, bucket };
    });

    const exam = {
      total: examItems.length,
      done: examItems.filter(i => i.bucket === 'done').length,
      inProgress: examItems.filter(i => i.bucket === 'in_progress').length,
      waiting: examItems.filter(i => i.bucket === 'waiting').length,
      hold: examItems.filter(i => i.bucket === 'hold').length,
      items: examItems,
      booths: rawExam.booths || [],
      stages: EXAM_STAGES
    };

    cachedSummary = {
      ready: !!state,
      demo: DEMO,
      serverNowMs,
      generatedAt: s.generatedAt || '',
      byRoom,
      requests: allReqs,
      totalPending: allReqs.filter(q => q.meta.isWait).length,
      alerts: { total: reqAlerts.length + roomErrors.length, reqAlerts, roomErrors },
      exam
    };
    summaryVer = stateVer;
    return cachedSummary;
  }

  // 저장본은 같은 토큰·주소로 받은 것만 쓴다. 토큰 자체는 저장본에 넣지 않는다
  const snapOwner = () => {
    let h = 2166136261;
    for (const c of token() + '|' + apiUrl()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h >>> 0).toString(36);
  };
  function saveSnap() {
    const box = { owner: snapOwner(), at: okAt, state };
    const write = () => {
      if (box.owner !== snapOwner() || !token()) return;   // 기다리는 사이 토큰을 바꾸거나 지웠다
      try { localStorage.setItem(SNAP, JSON.stringify(box)); } catch (e) { dropSnap(); }
    };
    window.requestIdleCallback ? requestIdleCallback(write, { timeout: 2000 }) : setTimeout(write, 200);
  }
  function restoreSnap() {
    const box = jget(SNAP);
    if (!token() || !box.state || box.owner !== snapOwner() || !(Date.now() - box.at < SNAP_MAX_MS)) { dropSnap(); return; }
    state = box.state; at = okAt = box.at; stale = true; stateVer++;
  }

  function load(now) {
    if (busy) return now ? busy.then(() => load(true)) : busy;
    manual = !!now;
    const run = async () => {
      await null;   // 토큰이 없어 곧바로 실패해도 busy 가 먼저 채워진 뒤에 비워지게
      const t0 = performance.now();
      try {
        if (!DEMO && !token()) throw new Error('토큰이 필요합니다');
        const u = DEMO
          ? 'village-state.sample.json'
          : apiUrl() + (apiUrl().includes('?') ? '&' : '?') + 'action=state&token=' + encodeURIComponent(token()) + (now ? '&nocache=1' : '');
        const j = await call(u);
        const reqs = (j.requests || []).map(q => ({
          ...q,
          fromId: q.fromId || idOf(q.from),
          toId: q.toId || idOf(q.to),
          status: q.status || '대기'
        }));
        if (seen) for (const q of reqs) if (!seen.has(q.reqId)) fresh[q.reqId] = Date.now();
        seen = new Set(reqs.map(q => q.reqId));
        // 서버 저장본이 비어 성적이 안 오면, 새로 받을 때까지 앞서 받은 성적을 쓴다
        state = { ...j, scores: j.scores || (state && state.scores), requests: reqs };
        stale = false;
        okAt = Date.now();
        lastMs = Math.round(performance.now() - t0);
        if (!DEMO) saveSnap();
        // 서버 현황 동기화 시 이미 완료·취소·사라진 8단계 로컬 예약 기록 자동 정리
        if (queuedStage8.size) {
          for (const [k, qId] of [...queuedStage8.entries()]) {
            const matchReq = reqs.find(r => r.reqId === qId);
            if ((matchReq && matchReq.status !== '대기') || (!matchReq && qId !== '등록중')) {
              queuedStage8.delete(k);
            }
          }
        }
        error = '';
        stateVer++;
      } catch (e) {
        error = e.message || String(e);
        // 토큰이 없거나 맞지 않으면 저장해 둔 학생 자료도 치운다
        if (/unauthorized|토큰이 필요/.test(error)) { dropSnap(); state = null; stale = false; stateVer++; }
      }
      at = Date.now();
      busy = null;
      window.dispatchEvent(new Event('pf-state'));
    };
    busy = run();
    if (syncing()) window.dispatchEvent(new Event('pf-sync'));
    return busy;
  }
  // 상단에 '동기화 중'을 보여 줄 때: 저장본을 보는 중이거나, 첫 연결이거나, 직접 새로고침했을 때 (1분마다 하는 조용한 갱신은 빼고)
  const syncing = () => !!busy && !DEMO && (stale || !state || manual);

  async function post(payload) {
    if (DEMO) throw new Error('체험 화면에서는 시트를 수정할 수 없어요');
    if (!token()) throw new Error('먼저 🔑 PF 연결 설정에서 토큰을 넣어 주세요');
    const j = await call(apiUrl(), { method: 'POST', body: JSON.stringify({ ...payload, token: token() }) });
    load(true);
    return j;
  }

  // 읽기 전용 질문. 답만 받고 마을 전체를 새로 불러오지 않는다 (학생 이름·ID 가 주소에 남지 않게 POST 로 보낸다)
  async function ask(payload) {
    if (DEMO) throw new Error('체험 화면에서는 시트를 읽지 않아요');
    if (!token()) throw new Error('먼저 🔑 PF 연결 설정에서 토큰을 넣어 주세요');
    return call(apiUrl(), { method: 'POST', body: JSON.stringify({ ...payload, token: token() }) });
  }

  // 최근 시험 성적. 서버가 과정별 창고를 모으는 데 오래 걸릴 수 있어 화면을 막지 않고 뒤에서 받는다
  // 시간 안에 답이 안 와도 서버는 끝까지 모아 저장하고, 다음 동기화 때 함께 온다
  let scoreAsk = 0;
  async function loadScores() {
    if (DEMO || !token() || !state || stale || Date.now() - scoreAsk < 120000) return;
    const have = state.scores;
    if (have && Date.now() - have.at < (have.partial ? 300000 : 1800000)) return;
    scoreAsk = Date.now();
    const owner = snapOwner();
    try {
      const r = await ask({ action: 'student_scores' });
      if (!r.scores || !state || owner !== snapOwner()) return;
      state.scores = r.scores;
      saveSnap();
      window.dispatchEvent(new Event('pf-scores'));
    } catch (e) {}
  }

  async function createRequest({ fromId, fromName, toId, title, body }) {
    if (DEMO) throw new Error('체험 화면에서는 시트에 등록할 수 없어요');
    const booth = BOOTH_DEFS.find(x => x.id === toId);
    const toRoom = booth ? roomOf('exam') : roomOf(toId);
    if (!toRoom) throw new Error('받는 방을 찾지 못했어요');
    const fromRoom = roomOf(fromId || get('pfVillage.lastFrom') || 'mypage') || ROOMS[0];
    const fromLabel = fromName ? String(fromName).trim() : fromRoom.name;
    const rawBody = String(body || '').trim();
    const cleanBody = booth ? `[${booth.name}] ${rawBody}` : rawBody;
    const rawTitle = String(title || '').trim() || rawBody.split('\n')[0] || '';
    const cleanTitle = booth && rawTitle && !rawTitle.startsWith(`[${booth.name}]`) ? `[${booth.name}] ${rawTitle}` : rawTitle;
    if (!cleanTitle && !cleanBody) throw new Error('요청 내용을 입력해 주세요');

    const dedupeKey = `create:${toRoom.id}:${cleanTitle.slice(0, 60)}`;
    if (inFlight.has(dedupeKey)) throw new Error('이미 같은 요청을 등록하는 중이에요');
    inFlight.add(dedupeKey);
    try {
      const shortTitle = cleanTitle.length > 60 ? cleanTitle.slice(0, 59) + '…' : cleanTitle;
      const clientNonce = 'pf-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
      const j = await post({
        action: 'create',
        from: fromLabel,
        to: toRoom.name,
        title: shortTitle,
        body: cleanBody || shortTitle,
        clientNonce,
        linkPcQueue: false
      });
      if (!fromName) put('pfVillage.lastFrom', fromRoom.id);
      const reqId = j.reqId || '';
      const handoffText = buildHandoffText({
        reqId,
        from: fromLabel,
        fromId: fromRoom.id,
        toId: toRoom.id,
        title: shortTitle,
        body: cleanBody || shortTitle
      });
      return { ok: true, reqId, fromRoom, toRoom, handoffText };
    } finally {
      inFlight.delete(dedupeKey);
    }
  }

  function findPendingStage8Request(item) {
    if (!item) return null;
    const s = summary();
    const targetNo = String(item.no || '').trim();
    const targetKey = normKey(`${item.course || ''}${item.title || ''}`);
    const localKey = `${targetNo}|${targetKey}`;
    if (queuedStage8.has(localKey)) {
      return { reqId: queuedStage8.get(localKey) || '등록됨', status: '대기', local: true };
    }
    return s.requests.find(q => {
      if (q.status !== '대기' || q.toId !== 'claude') return false;
      const t = String(q.title || '');
      const b = String(q.body || '');
      if (!t.includes('[8단계자동검수]') && !b.includes('EXAM_TITLE:')) return false;
      if (targetNo) {
        const escNo = targetNo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`^EXAM_NO\\s*:\\s*${escNo}$`, 'm').test(b)) return true;
      }
      return targetKey && normKey(`${t}${b}`).includes(targetKey);
    }) || null;
  }

  async function queueStage8AutoQa(item) {
    if (DEMO) throw new Error('체험 화면에서는 PC 자동검수를 등록할 수 없어요');
    if (!item) throw new Error('시험지 정보가 없어요');
    const lock = isLockedRequest({ reqId: '', title: item.title, body: item.memo || '' });
    if (lock.locked) throw new Error(`안전 규칙으로 잠긴 항목(${lock.reason})은 자동검수에 올릴 수 없어요`);
    const existing = findPendingStage8Request(item);
    if (existing) throw new Error(`이미 대기 중인 자동검수 요청(${existing.reqId})이 있어요`);

    const course = String(item.course || '').trim();
    const examTitle = String(item.title || '').trim();
    const localKey = `${String(item.no || '').trim()}|${normKey(`${course}${examTitle}`)}`;
    const reqTitle = `[우선][8단계자동검수] ${course} ${examTitle}`.trim();
    const bodyLines = [
      `EXAM_NO: ${item.no || ''}`,
      `COURSE: ${course}`,
      `EXAM_TITLE: ${examTitle}`,
      `DIFFICULTY: ${item.difficulty || ''}`,
      '',
      '집 PC 자동 워커가 G:\\내 드라이브 시험지 PDF를 읽기 전용으로 확인해 8단계 블라인드 교차검수(클로드+코덱스)를 실행합니다.'
    ];
    if (item.claudePrompt) {
      bodyLines.push('', '--- 참고 검수 지시 ---', String(item.claudePrompt).trim());
    }
    queuedStage8.set(localKey, '등록중');
    try {
      const res = await createRequest({
        fromId: 'bank',
        toId: 'claude',
        title: reqTitle,
        body: bodyLines.join('\n')
      });
      queuedStage8.set(localKey, res.reqId || '대기');
      await load(true);
      return res;
    } catch (e) {
      queuedStage8.delete(localKey);
      throw e;
    }
  }

  async function updateRequest({ reqId, status, reply, mode }) {
    if (DEMO) throw new Error('체험 화면에서는 상태를 바꿀 수 없어요');
    const s = summary();
    const item = s.requests.find(q => q.reqId === reqId);
    if (item) {
      if ((mode === 'retry' || status === '완료') && item.meta.isLocked) {
        throw new Error(`안전 규칙으로 잠긴 요청(${item.meta.lockReason})은 원클릭 처리할 수 없어요`);
      }
      if (mode === 'retry' && item.meta.isAutoRunning && !item.meta.isStaleAuto) {
        throw new Error('워커가 현재 처리 중인 요청은 중복 실행 방지를 위해 재시도할 수 없어요');
      }
    }
    const dedupeKey = `update:${reqId}`;
    if (inFlight.has(dedupeKey)) throw new Error('이미 처리 중인 요청이에요');
    inFlight.add(dedupeKey);
    try {
      return await post({ action: 'update', reqId, status, reply });
    } finally {
      inFlight.delete(dedupeKey);
    }
  }

  const reqsOf = id => {
    const s = summary();
    return (s.byRoom[id] && s.byRoom[id].all) || [];
  };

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
    const s = summary();
    const mainList = ROOMS.map(m => {
      const rm = s.byRoom[m.id];
      const r = rm.room || {};
      const last = rm.all.filter(q => q.reply).pop();
      const working = rm.status === 'working';
      const need = rm.roomError
        ? (rm.statusText || '방 상태 확인이 필요해요')
        : rm.reqAlerts.length
          ? `[${rm.reqAlerts[0].meta.badge}] ${rm.reqAlerts[0].title || rm.reqAlerts[0].reqId}`
          : rm.pendingCount
            ? `대기 요청 ${rm.pendingCount}건 — ${rm.pending[0].title || rm.pending[0].reqId}`
            : r.status === 'waiting'
              ? (rm.statusText || '요청을 기다려요')
              : '';
      const when = Math.max(ms(r.lastUpdate), ...rm.all.map(q => Math.max(ms(q.createdAt), ms(q.completedAt))), 0) || null;
      const eng = m.id === 'gpt' ? 'codex' : (m.id === 'claude' || cast[m.id] === 'none' ? 'claude' : 'gemini');
      return {
        id: m.id,
        title: alias[m.id] || r.building || m.building,
        inside: !out[m.id],
        visiting: false,
        engine: eng,
        native: false,
        link: '',
        working,
        needsAction: need,
        maybeApproval: false,
        pendingTool: '',
        stalled: false,
        statusCategory: '',
        queued: rm.pendingCount,
        pfPending: rm.pendingCount,
        pfAlerts: rm.alertCount,
        pfAuto: rm.autoCount,
        pfStatus: rm.status,
        speech: last ? last.reply : (rm.statusText || ''),
        speechAt: last && ms(last.completedAt) ? new Date(ms(last.completedAt)).toISOString() : '',
        doing: rm.statusText || '',
        summary: [rm.role, rm.decisions && '결정: ' + rm.decisions].filter(Boolean).join(' · '),
        lastActivityAt: when,
        recent: talkLog(m.id).slice(-16),
        parent: tree[m.id] || null,
        parentSet: !!tree[m.id],
        pos: pos[m.id] || { x: m.x, y: m.y },
        files: [],
        turns: 0,
        tokens: {},
        cwd: r.name || m.name,
        model: '',
        effort: ''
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
        id: bd.id,
        boothId: bd.boothId,
        isBooth: true,
        scale: 0.64,
        title: alias[bd.id] || `🐶 ${bd.name}`,
        inside: !out[bd.id],
        visiting: false,
        engine: 'gemini',
        native: false,
        link: '',
        working,
        needsAction: '',
        maybeApproval: false,
        pendingTool: '',
        stalled: false,
        statusCategory: '',
        speech: live.currentExam ? `${live.currentExam}${live.lastMemo ? ' — ' + live.lastMemo : ''}` : `${bd.schedule} · ${statusLine}`,
        speechAt: '',
        doing: statusLine,
        summary: `${bd.lineLabel} · ${bd.schedule} · 대기열 ${live.queueCount}건`,
        lastActivityAt: at || null,
        recent: talkLog(bd.id),
        parent: parentVal,
        parentSet: true,
        pos: pos[bd.id] || { x: bd.x, y: bd.y, free: true },
        files: [],
        turns: 0,
        tokens: {},
        cwd: `시험지 공장 > ${bd.name} (${bd.lineLabel})`,
        model: '',
        effort: ''
      };
    });

    return mainList.concat(boothList);
  }

  function artState() {
    const mine = jget(K.cast), cast = {};
    for (const r of ROOMS) if (mine[r.id] !== 'none') cast[r.id] = mine[r.id] || r.skin;
    for (const b of BOOTH_DEFS) if (mine[b.id] !== 'none') cast[b.id] = mine[b.id] || 's_19';
    return {
      cast,
      characters: ART.characters,
      jobs: {},
      scales: { ...ART.scales, ...jget(K.scale) },
      bgVersion: 0,
      artist: '',
      ownerName: jget(K.set).ownerName || '선생님',
      backgrounds: []
    };
  }

  function order(b) {
    const id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (b.kind === 'rename') { edit(K.alias, o => { o[b.to] = b.title; }); receipts[id] = { ok: true }; return { id, alias: true, mail: { alive: true } }; }
    if (b.kind && b.kind !== 'say') return { error: 'PF 마을 고정 주민이라 이 기능은 쓰지 않아요' };
    receipts[id] = { pending: true };
    createRequest({ fromId: get('pfVillage.lastFrom') || 'mypage', toId: b.to, title: '', body: String(b.text || '').trim() })
      .then(j => { receipts[id] = { ok: true, detail: j.reqId || '' }; }, e => { receipts[id] = { ok: false, error: e.message }; });
    return { id, mail: { alive: true } };
  }

  const NO = { error: '원본 데스크톱 앱 전용 기능이라 PF 웹 마을에서는 쓰지 않아요' };

  async function route(path, q, b) {
    switch (path) {
      case '/api/agents': {
        if (!at) await load();
        else if (Date.now() - at > REFRESH_MS && !document.hidden) load();
        return {
          agents: agents(),
          film: false,
          now: Date.now() / 1000,
          mail: { alive: !DEMO && !!(token() && !error), relayId: null },
          usage: { tokens: null, plan: null, settings: { hiddenIds: jget(K.set).hiddenIds || [] } }
        };
      }
      case '/api/art': return artState();
      case '/api/history': return { recent: talkLog(q.get('id')), more: false };
      case '/api/talks': {
        const since = +q.get('since') || 0;
        return {
          talks: ((state && state.requests) || [])
            .map(r => ({ at: fresh[r.reqId] || ms(r.createdAt), from: r.fromId, to: r.toId, text: r.title || r.reqId, kind: 'say' }))
            .filter(t => t.at > since && t.from && t.to && t.from !== t.to)
            .sort((x, y) => x.at - y.at)
        };
      }
      case '/api/order': return order(b);
      case '/api/member': edit(K.out, o => { b.inside ? delete o[b.id] : o[b.id] = 1; }); return { ok: true };
      case '/api/pos': edit(K.pos, o => { b.free === false ? delete o[b.id] : o[b.id] = { x: b.x, y: b.y, ...(b.free ? { free: true } : {}) }; }); return { ok: true };
      case '/api/tree': edit(K.tree, o => { b.parent ? o[b.child] = b.parent : (o[b.child] = null); }); return { ok: true };
      case '/api/settings': {
        const ok = ['ownerName', 'hiddenIds'].filter(k => k in b);
        if (!ok.length) return NO;
        edit(K.set, o => ok.forEach(k => { o[k] = b[k]; }));
        return { ok: true };
      }
      case '/api/art/assign': edit(K.cast, o => { o[b.id] = b.key || 'none'; }); return { ok: true };
      case '/api/art/scale': edit(K.scale, o => { o[b.key] = b.scale; }); return { ok: true };
      case '/api/dismiss': return { ok: true };
      case '/api/mailbox': return { enabled: false, letters: [], unread: 0 };
      case '/api/cs': return { enabled: false, items: [], unanswered: 0 };
      case '/api/neighbor': return { enabled: false, inbox: [], peers: [], unread: 0, share: [] };
      case '/api/ilchon': return { featureOn: false, featureAsked: true, incoming: [] };
      case '/api/phone': return { on: false, url: location.origin + location.pathname, tsUrl: null, tsInstalled: false };
    }
    if (path.startsWith('/api/receipt/')) return receipts[path.slice(13)] || { pending: true };
    return NO;
  }

  window.fetch = async function (input, opt) {
    const raw = typeof input === 'string' ? input : input.url;
    if (raw.startsWith('/api/')) {
      const u = new URL(raw, location.origin);
      let b = {};
      try { b = JSON.parse((opt && opt.body) || '{}'); } catch (e) {}
      const j = await route(u.pathname, u.searchParams, b);
      return new Response(JSON.stringify(j), { status: j.error ? 400 : 200, headers: { 'Content-Type': 'application/json' } });
    }
    const m = raw.match(/web\/art\/([^/]+)\/sheet\.json/);
    if (m && !ART.keys.includes(m[1])) return new Response('null', { status: 200 });
    return realFetch(input, opt);
  };

  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...d,
    set(v) {
      const m = String(v).match(/web\/art\/([^/]+)\/(\w+)\.png/);
      if (m && (ART.missing[m[1]] || []).includes(m[2])) return;
      d.set.call(this, v);
    }
  });

  window.PF = {
    ROOMS,
    BOOTH_DEFS,
    boothDataOf,
    DEMO,
    EXAM_STAGES,
    load,
    post,
    ask,
    loadScores,
    createRequest,
    findPendingStage8Request,
    queueStage8AutoQa,
    updateRequest,
    summary,
    reqsOf,
    roomOf,
    idOf,
    ms,
    get,
    put,
    apiUrl,
    token,
    sheetUrl,
    defaultApi: API,
    buildHandoffText,
    detectSensitiveText,
    isLockedRequest,
    state: () => state,
    error: () => error,
    at: () => at,
    syncing,
    stale: () => stale,
    dataAt: () => okAt,
    speed: () => ({ ms: lastMs, ...((state && state.perf) || {}) })
  };

  // 저장본으로 먼저 열고, 다른 스크립트를 읽는 동안 최신 자료를 미리 받아 둔다
  if (!DEMO && token()) { restoreSnap(); load(); }
  document.addEventListener('DOMContentLoaded', () => { if (state || error) window.dispatchEvent(new Event('pf-state')); });
})();
