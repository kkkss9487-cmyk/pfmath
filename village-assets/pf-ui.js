// PF 에이전트 마을 v4.4 + v2.0 실무 관제탑 UI
// 4계절 배경·밝기 테마·GPT 9번째 주민·강아지 부스 7마리 유지 + 알림함·원클릭 지시·8단계 PC 자동검수 통합
(function () {
  'use strict';
  const $ = id => document.getElementById(id);

  const EXAM_FILTERS = {
    all: '전체',
    done: '완전마감',
    in_progress: '진행중',
    waiting: '대기',
    need_exam: '① 제작대기',
    need_student_ok: '② 최종OK대기',
    need_teacher: '③~⑥ 교사용대기',
    need_gemini_qa: '⑦ 제미나이검수',
    need_claude_qa: '⑧ 클로드검수',
    hold: '보류'
  };

  const REQ_FILTERS = {
    all: '전체',
    alert: '확인필요',
    대기: '대기',
    완료: '완료',
    보류: '보류'
  };

  const QUICK_TEMPLATES = [
    { label: '검수 요청', title: '데이터·결과 검수 요청', body: '대상 항목의 링크·정합성·오류 여부를 검수해 주세요.' },
    { label: '수정 요청', title: '화면·시트 수정 요청', body: '아래 항목을 수정하고 반영 결과를 짧게 알려 주세요.\n- 수정 위치:\n- 변경 내용:' },
    { label: '확인 부탁', title: '진행 상태 확인 요청', body: '현재 진행 현황과 선생님 확인이 필요한 사항이 있는지 알려 주세요.' },
    { label: '후속 인계', title: '후속 작업 인계', body: '앞 단계 작업이 끝났습니다. 이어서 다음 단계 작업을 진행해 주세요.' }
  ];

  const QUICK_LINKS = [
    { label: '🏠 마이페이지', href: 'index.html?t=1', desc: 'PF math 통합 마이페이지' },
    { label: '✅ 출석부', href: 'att/', desc: '월별 클립보드 출석부' },
    { label: '📅 달력', href: 'cal.html', desc: '통합 학사일정 스마트 달력' }
  ];

  // 방별 RPG 말 걸기 프로필 (자동 실행·쇼핑 연동 안내 및 예시 칩)
  const ROOM_TALK_PROFILES = {
    mypage: {
      icon: '💻',
      autoMode: 'code',
      badge: '⚡ 집 PC 자동 수정 → 문법 검증 → GitHub 자동 배포 (pfmath 진입/CSS 영역)',
      placeholder: '예: 마이페이지 시작 화면 버튼 크기 키워줘 / 카드 테두리·여백 다듬어 줘 (※ 숙제·성적 내부 탭은 Apps Script 별도 반영)',
      chips: [
        '마이페이지 시작 화면 버튼 크기·가독성 개선해 줘',
        '마이페이지 공용 CSS 카드 테두리·여백 다듬어 줘',
        '마이페이지 진입 화면 오류 점검하고 고쳐 줘'
      ]
    },
    attendance: {
      icon: '📅',
      autoMode: 'code',
      badge: '⚡ 집 PC 자동 수정 → 문법 검증 → GitHub 자동 배포 (pfmath 출석·달력 래퍼)',
      placeholder: '예: 출석부 화면 버튼 간격 넓혀줘 / 달력 로딩 안내 문구 다듬어 줘',
      chips: [
        '출석부 버튼 배치·가독성을 개선해 줘',
        '달력 진입 화면 안내·여백을 깔끔하게 다듬어 줘'
      ]
    },
    designer: {
      icon: '🎨',
      autoMode: 'code',
      badge: '⚡ 집 PC 자동 디자인 수정 → 검증 → GitHub 자동 배포',
      placeholder: '예: 빌리지 알림 배지를 더 깔끔하게 다듬어 줘 / 마이페이지 카드 여백을 조정해 줘',
      chips: [
        '빌리지 화면 배지·말풍선 스타일 다듬어 줘',
        '마이페이지 카드 색상·여백을 깔끔하게 정리해 줘'
      ]
    },
    daily: {
      icon: '🛒',
      autoMode: 'shop',
      badge: '🛒 지피티(GPT) TOP 3 추천 + 쿠팡 검색링크 전달 (장바구니 자동 담기 불가·링크 눌러 직접 담기)',
      placeholder: '예: 27인치 QHD 모니터 30만원대 가성비 TOP 3 추천 + 쿠팡 링크 보내줘',
      chips: [
        '27인치 모니터 가성비 TOP 3 추천 + 쿠팡 링크 보내줘',
        '학원용 무선 마우스·키보드 세트 추천 + 쿠팡 링크 보내줘',
        '복사용지 A4 대용량 로켓배송 추천 + 쿠팡 링크 보내줘'
      ]
    },
    claude: {
      icon: '🤖',
      autoMode: 'code',
      badge: '⚡ 집 PC 무인 자동 실행 (지피티 우선 · 클로드 자동 보완 → 검증 → 배포)',
      placeholder: '예: pfmath 코드 전체 점검해 줘 / 자동화 워커 기능 추가해 줘',
      chips: [
        '최근 커밋 문법·오류 점검해 줘',
        '마이페이지와 빌리지 연동 상태 확인해 줘'
      ]
    },
    exam: {
      icon: '📝',
      autoMode: 'sheet',
      badge: '🧪 시트 등록 + 집 PC 지피티(읽기 전용) 자동 분석·회신',
      placeholder: '예: 중2-1 기출 시험지 제작 우선순위 올려줘',
      chips: ['시험지 제작 우선순위 조정 요청', '오타·수식 수정 확인 요청']
    },
    bank: {
      icon: '📚',
      autoMode: 'sheet',
      badge: '🧪 시트 등록 + 집 PC 지피티(읽기 전용) 자동 점검·회신',
      placeholder: '예: 7단계 완료된 시험지 8단계 검수 올려줘',
      chips: ['8단계 검수 대상 목록 확인 요청', '시험지 PDF 파일명 정리 확인']
    },
    qa: {
      icon: '🔍',
      autoMode: 'sheet',
      badge: '🧪 시트 등록 + 집 PC 지피티(읽기 전용) 자동 검수·회신',
      placeholder: '예: 실시간 현황판 수식·링크 깨진 곳 없는지 검수해 줘',
      chips: ['시트 수식·링크 정합성 검수 요청']
    },
    gpt: {
      icon: '🧪',
      autoMode: 'gpt',
      badge: '🧪 집 PC 지피티(Codex) 자동 실행 → 결과 회신',
      placeholder: '예: 지피티 할 일 브리핑해 줘 / 이 사진 보고 개선점 알려 줘 (Ctrl+V 사진 첨부 가능)',
      chips: ['할 일·진행 상태 브리핑해 줘', '해설지 교차검수 요청', '설계·구조 개선안 제안해 줘']
    }
  };

  function parseBodyAndImage(body) {
    const raw = String(body || '');
    const m = raw.match(/\[PF_IMAGE_B64\](data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)\[\/PF_IMAGE_B64\]/);
    if (!m) return { text: raw, imgDataUrl: '' };
    const text = raw.replace(m[0], '').trim();
    return { text, imgDataUrl: m[1] };
  }

  function compressImageForSheet(fileOrBlob) {
    return new Promise((resolve, reject) => {
      if (fileOrBlob && fileOrBlob.size > 15 * 1024 * 1024) {
        reject(new Error('15MB 이하의 사진만 첨부할 수 있어요'));
        return;
      }
      const objUrl = URL.createObjectURL(fileOrBlob);
      const cleanup = () => { try { URL.revokeObjectURL(objUrl); } catch (e) {} };
      const img = new Image();
      img.onerror = () => { cleanup(); reject(new Error('올바른 이미지 파일이 아니에요')); };
      img.onload = () => {
        try {
          const nw = img.naturalWidth || 0, nh = img.naturalHeight || 0;
          if (!nw || !nh || nw * nh > 40000000) {
            cleanup();
            reject(new Error('해상도가 너무 큰 사진이에요 (4,000만 화소 이하만 가능)'));
            return;
          }
          const tiers = [
            { maxSide: 640, q: 0.68 },
            { maxSide: 480, q: 0.56 },
            { maxSide: 360, q: 0.46 }
          ];
          let out = '';
          for (const t of tiers) {
            const sc = Math.min(1, t.maxSide / Math.max(nw, nh));
            const w = Math.max(1, Math.round(nw * sc));
            const h = Math.max(1, Math.round(nh * sc));
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const g = c.getContext('2d');
            if (!g) throw new Error('이미지 캔버스를 열지 못했어요');
            g.fillStyle = '#ffffff';
            g.fillRect(0, 0, w, h);
            g.drawImage(img, 0, 0, w, h);
            out = c.toDataURL('image/jpeg', t.q);
            if (out.length <= 22000) break;
          }
          cleanup();
          if (!out || out.length > 32000) {
            reject(new Error('사진 용량이 너무 커서 압축에 실패했어요'));
            return;
          }
          resolve(out);
        } catch (err) {
          cleanup();
          reject(err instanceof Error ? err : new Error('사진 압축 중 오류가 났어요'));
        }
      };
      img.src = objUrl;
    });
  }

  function buildCoupangSearchUrl(rawText) {
    const cleaned = String(rawText || '')
      .replace(/\[(?:쇼핑자동|자동실행)\]/g, '')
      .replace(/(쿠팡|에서|장바구니|에|담아줘|담기|사줘|구매해줘|구매|주문해줘|추천해서|추천해줘|추천|열어줘|찾아서|찾아줘|해줘|좀|알아서|가능하게)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const q = cleaned || '모니터';
    return 'https://www.coupang.com/np/search?q=' + encodeURIComponent(q) + '&sorter=saleCountDesc&rocketAll=true';
  }

  function extractCoupangUrl(text) {
    const m = String(text || '').match(/https:\/\/www\.coupang\.com\/[^\s)\]"'<>]+/i);
    return m ? m[0] : '';
  }

  const LIGHT_ORDER = ['day', 'sunset', 'night', 'auto'];
  const LIGHT_LABEL = { day: '☀️ 낮', sunset: '🌅 노을', night: '🌙 밤', auto: '🕒 자동' };

  let modalView = '';
  let examFilter = 'all';
  let reqFilter = 'all';
  let roomTab = 'pending';
  let composerRoomId = '';
  let composerBusy = false;
  let lastCreatedHandoff = null;
  let pendingModalRefresh = false;

  // ---------- 안전 DOM 헬퍼 (XSS 방지) ----------
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k === 'dataset' && typeof v === 'object') Object.assign(node.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'disabled' || k === 'selected' || k === 'checked') node[k] = !!v;
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(item => { if (item != null && item !== false) node.append(typeof item === 'string' ? document.createTextNode(item) : item); });
      else node.append(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  async function copyText(text) {
    const str = String(text || '');
    if (!str) return false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  function notify(msg) {
    if (typeof toast === 'function') toast(msg);
  }

  // village.js 최상위 let/const 전역 안전 접근자
  const getOpenId = () => (typeof openId !== 'undefined' ? openId : null);
  const getPeople = () => (typeof people !== 'undefined' ? people : null);
  const getHist = () => (typeof HIST !== 'undefined' ? HIST : null);
  const callPoll = now => { if (typeof poll === 'function') poll(now); };
  const callOpenPanel = id => { if (typeof openPanel === 'function') openPanel(id); };
  const getLightMode = () => { try { return localStorage.getItem('pfV4.lightMode') || 'day'; } catch (e) { return 'day'; } };

  function formatClock(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }

  function isValidSheetUrl(url) {
    return /^https:\/\/docs\.google\.com\/spreadsheets\/.+/.test(String(url || '').trim());
  }

  function openSheetLink() {
    const url = PF.sheetUrl();
    if (isValidSheetUrl(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    openModal('settings');
    notify('현황판 구글 시트 주소를 한 번 저장하면 1초 만에 열 수 있어요');
    setTimeout(() => { const inp = $('pfSheetUrl'); if (inp) inp.focus(); }, 60);
  }

  function isTypingInside(container) {
    if (!container) return false;
    const ae = document.activeElement;
    if (ae && container.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return true;
    const inputs = container.querySelectorAll('input, textarea');
    for (const inp of inputs) {
      if (inp.type !== 'hidden' && inp.type !== 'checkbox' && String(inp.value || '').trim()) return true;
    }
    return false;
  }

  // ---------- 1. 상단 실무 관제 바 (4계절 배경·밝기 테마 포함) ----------
  function renderTopBar() {
    const bar = $('pfTopBar');
    if (!bar) return;
    const sum = PF.summary();
    const alerts = sum.alerts.total;
    const ex = sum.exam;
    const connected = sum.ready && !PF.error();
    const syncing = PF.syncing();
    const sp = PF.speed();
    const speedTip = sp.ms ? ` · 마지막 응답 ${(sp.ms / 1000).toFixed(1)}초${sp.cached === undefined ? '' : ` (서버 처리 ${(sp.serverMs / 1000).toFixed(2)}초${sp.cached ? ', 서버 저장본' : ''})`}` : '';
    const curLight = getLightMode();

    clear(bar);

    // 좌측: 메뉴 · 방목록 · 연결상태 · 빨간 알림함
    const left = el('div', { class: 'pft-group pft-left' },
      el('button', { class: 'pft-btn', title: '마을 메뉴', onclick: () => { const h = $('hud'); if (h) h.classList.toggle('open'); } }, '🏡 메뉴'),
      el('button', { class: 'pft-btn', title: '9개 방 + 강아지 부스 목록', onclick: () => { const o = $('org'); if (o) o.classList.toggle('open'); } }, '📋 방 목록'),
      el('button', {
        class: 'pft-status ' + (PF.DEMO ? 'demo' : syncing ? 'sync' : connected ? 'live' : 'off'),
        title: syncing ? '최신 자료를 받는 중이에요' : PF.error() ? '연결 오류: ' + PF.error() : '클릭해 새로고침' + speedTip,
        onclick: () => doRefresh()
      },
        el('i', { class: 'pft-dot' }),
        el('span', { text: PF.DEMO ? '체험모드' : syncing ? '동기화 중…' : connected ? `실시간 ${formatClock(PF.dataAt())}` : PF.state() ? `이전 자료 ${formatClock(PF.dataAt())}` : '연결 필요' }),
        el('span', { class: 'pft-ref', text: '🔄' })
      ),
      el('button', {
        class: 'pft-btn pft-alert-btn' + (alerts > 0 ? ' hot' : ''),
        title: '선생님 확인 필요 (승인대기·실행오류·방 오류)',
        onclick: () => openModal('alerts')
      },
        el('span', { text: '🔔 확인 필요' }),
        el('b', { class: 'pft-badge' + (alerts > 0 ? ' red' : ''), text: alerts > 99 ? '99+' : String(alerts) })
      )
    );

    // 중앙: 시험지 8단계 요약 칩 + 밝기/4계절 배경 전환
    const center = el('div', { class: 'pft-group pft-exam' },
      el('span', { class: 'pft-label', text: '🏭 8단계' }),
      el('button', { class: 'pft-chip done', title: '완전마감 목록 보기', onclick: () => { examFilter = 'done'; openModal('factory'); } }, `마감 ${ex.done}`),
      el('button', { class: 'pft-chip prog', title: '진행중 목록 보기', onclick: () => { examFilter = 'in_progress'; openModal('factory'); } }, `진행 ${ex.inProgress}`),
      el('button', { class: 'pft-chip wait', title: '제작 대기 목록 보기', onclick: () => { examFilter = 'waiting'; openModal('factory'); } }, `대기 ${ex.waiting}`),
      ex.hold > 0 ? el('button', { class: 'pft-chip hold', title: '보류 목록 보기', onclick: () => { examFilter = 'hold'; openModal('factory'); } }, `보류 ${ex.hold}`) : null,
      el('button', {
        class: 'pft-btn pft-theme-btn',
        title: '클릭해 낮 → 노을 → 밤 → 자동 밝기 전환',
        onclick: () => {
          const idx = LIGHT_ORDER.indexOf(getLightMode());
          const next = LIGHT_ORDER[(idx + 1) % LIGHT_ORDER.length];
          if (typeof window.setLightMode === 'function') window.setLightMode(next);
          renderTopBar();
        }
      }, LIGHT_LABEL[curLight] || '☀️ 낮'),
      el('button', {
        id: 'pfSeasonBtn',
        class: 'pft-btn pft-theme-btn',
        title: '4계절 배경 설정',
        onclick: () => { if (typeof window.openBackground === 'function') window.openBackground(); }
      }, '🗓️ 계절'),
      el('button', {
        id: 'pfZoneBtn',
        class: 'pft-btn pft-zone-btn' + (window.PF_ZONE && window.PF_ZONE.current === 'home' ? ' in-home' : ''),
        title: '마을 오른쪽 길로 걸어가도 내 집(개인일상 하우스)으로 넘어갈 수 있어요',
        onclick: () => { if (window.PF_ZONE) window.PF_ZONE.set(window.PF_ZONE.current === 'home' ? 'village' : 'home'); renderTopBar(); }
      }, window.PF_ZONE && window.PF_ZONE.current === 'home' ? '🌳 마을로' : '🏡 내 집'),
      el('button', {
        id: 'pfStudentZoneBtn',
        class: 'pft-btn pft-zone-btn' + (window.PF_ZONE && window.PF_ZONE.current === 'students' ? ' in-home' : ''),
        title: '분수대 위쪽(북쪽) 돌길로 걸어가도 학생 마을로 넘어갈 수 있어요',
        onclick: () => { if (window.PF_ZONE) window.PF_ZONE.set(window.PF_ZONE.current === 'students' ? 'village' : 'students'); renderTopBar(); }
      }, window.PF_ZONE && window.PF_ZONE.current === 'students' ? '🌳 마을로' : '🎓 학생 마을')
    );

    // 우측: 1초 바로가기 바
    const right = el('div', { class: 'pft-group pft-links' },
      ...QUICK_LINKS.map(item =>
        el('a', { class: 'pft-link', href: item.href, target: '_blank', rel: 'noopener noreferrer', title: item.desc }, item.label)
      ),
      el('button', {
        class: 'pft-link' + (isValidSheetUrl(PF.sheetUrl()) ? '' : ' unset'),
        title: isValidSheetUrl(PF.sheetUrl()) ? '현황판 구글 시트 새 탭으로 열기' : '현황판 시트 주소 설정하기',
        onclick: openSheetLink
      }, '📊 현황판 시트'),
      el('button', { class: 'pft-btn', title: '전체 방간 요청함', onclick: () => { reqFilter = 'all'; openModal('requests'); } }, `📨 요청함 ${sum.totalPending ? '(' + sum.totalPending + ')' : ''}`),
      el('button', { class: 'pft-btn', title: 'PF 연결 및 시트 주소 설정', onclick: () => openModal('settings') }, '🔑 설정')
    );

    bar.append(left, center, right);

    const mbarAlert = $('mbarAlert');
    if (mbarAlert) mbarAlert.textContent = alerts > 99 ? '99+' : (alerts > 0 ? String(alerts) : '');
  }

  function doRefresh() {
    notify('최신 현황을 불러오는 중…');
    PF.load(true).then(() => {
      callPoll(true);
      notify(PF.error() ? '불러오지 못했어요: ' + PF.error() : '✔ 최신 현황으로 갱신했어요');
    });
  }

  // ---------- 2. 요청 카드 빌더 ----------
  function buildRequestCard(q, opts) {
    const meta = q.meta;
    const showRoomLink = !!(opts && opts.showRoomLink);
    const memoInput = el('input', {
      class: 'pf-memo-in',
      type: 'text',
      maxlength: '500',
      placeholder: meta.isLocked ? '안전 잠금 건 (직접 확인 필요)' : '처리 회신/메모 (비워도 됨)',
      disabled: PF.DEMO || meta.isLocked
    });

    const card = el('div', { class: 'pfreq ' + (meta.isAlert ? 'is-alert' : 'is-' + meta.kind) });

    const head = el('div', { class: 'pfreq-h' },
      el('b', { text: q.reqId || '(번호없음)' }),
      el('span', { class: 'pf-pill st-' + (meta.isAlert ? 'alert' : q.status === '완료' ? 'done' : q.status === '보류' ? 'hold' : meta.isAutoRunning ? 'run' : 'wait'), text: meta.badge }),
      meta.isLocked ? el('span', { class: 'pf-pill st-lock', title: meta.lockReason, text: '🔒 안전잠금' }) : null,
      el('span', { class: 'pfreq-time', text: q.createdAt || '' })
    );

    const titleEl = el('div', { class: 'pfreq-t', text: q.title || '(제목 없음)' });
    const routeEl = el('small', { class: 'pfreq-sub', text: `${q.from || '미상'} → ${q.to || '미상'}` });
    card.append(head, titleEl, routeEl);

    if (q.body && q.body !== q.title) {
      const parsedBody = parseBodyAndImage(q.body);
      if (parsedBody.text) {
        card.append(el('div', { class: 'pfreq-body', text: parsedBody.text }));
      }
      if (parsedBody.imgDataUrl) {
        card.append(el('img', { class: 'pfreq-img', src: parsedBody.imgDataUrl, alt: '첨부 사진' }));
      }
    }
    if (q.reply || meta.reason) {
      card.append(el('div', { class: 'pfreq-reply' + (meta.isAlert ? ' warn' : ''), text: '↳ ' + (q.reply || meta.reason) }));
    }
    if (meta.isLocked) {
      card.append(el('div', { class: 'pfreq-lock', text: `⚠ ${meta.lockReason} — 안전을 위해 원클릭 재시도·완료 버튼이 잠겨 있습니다.` }));
    } else if (meta.isAutoRetryable) {
      card.append(el('div', { class: 'pfreq-autoretry', text: '🤖 집 PC 워커가 자동으로 판단해 재시도합니다 (직접 재시도를 누를 필요 없어요)' }));
    }

    const actions = el('div', { class: 'pfreq-acts' });

    if (meta.isWait) {
      card.append(memoInput);
      actions.append(
        el('button', {
          class: 'mini pf-act-done',
          disabled: !meta.canComplete,
          title: meta.isLocked ? meta.lockReason : PF.DEMO ? '체험 모드에서는 비활성화됨' : '확인 완료 처리',
          onclick: () => handleStatusUpdate(q, '완료', memoInput, card, 'complete')
        }, meta.isQaResult ? '✔ 검수결과 확인 완료' : '✔ 완료'),
        el('button', {
          class: 'mini',
          disabled: !meta.canHold,
          title: PF.DEMO ? '체험 모드에서는 비활성화됨' : '보류 처리',
          onclick: () => handleStatusUpdate(q, '보류', memoInput, card, 'hold')
        }, '⏸ 보류')
      );

      // 검수 완료 결과나 워커 자동 재시도 대상은 선생님께 수동 재시도 버튼을 강요하지 않음
      if (meta.isAlert && !meta.isQaResult && !meta.isAutoRetryable) {
        actions.append(el('button', {
          class: 'mini pf-act-retry',
          disabled: !meta.canRetry,
          title: meta.isLocked
            ? '안전 잠금 요청은 재시도할 수 없습니다'
            : (meta.isAutoRunning && !meta.isStaleAuto)
              ? '워커가 현재 처리 중입니다'
              : '회신을 비우고 대기 상태로 되돌려 다시 처리할 수 있게 합니다',
          onclick: () => handleRetry(q, memoInput, card)
        }, '🔄 재시도'));
      }
    }

    const coupangUrl = extractCoupangUrl((q.reply || '') + ' ' + (meta.reason || ''));
    if (coupangUrl) {
      actions.append(el('a', {
        class: 'mini pf-btn-coupang',
        href: coupangUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        title: '추천 상품 쿠팡 검색 페이지를 새 탭에서 엽니다 (장바구니 담기·결제는 직접 확인)'
      }, '🛒 쿠팡 검색 열어 직접 담기'));
    }

    actions.append(el('button', {
      class: 'mini',
      title: '다른 AI 방에 붙여넣을 전달 문구 복사',
      onclick: async () => {
        const txt = PF.buildHandoffText({ reqId: q.reqId, from: q.from, to: q.to, title: q.title, body: q.body });
        const ok = await copyText(txt);
        notify(ok ? `📋 ${q.reqId} 전달 문구를 복사했어요` : '복사하지 못했어요');
      }
    }, '📋 문구 복사'));

    if (showRoomLink && q.toId) {
      actions.append(el('button', {
        class: 'mini',
        onclick: () => {
          closeModal();
          callOpenPanel(q.toId);
        }
      }, '🚪 방 열기'));
    }

    card.append(actions);
    return card;
  }

  async function handleStatusUpdate(q, status, memoInput, card, mode) {
    if (!confirm(`${q.reqId} 요청을 「${status}」(으)로 변경할까요?`)) return;
    const memo = memoInput ? memoInput.value.trim() : '';
    const btns = card.querySelectorAll('button');
    btns.forEach(b => { b.disabled = true; });
    try {
      const reply = memo || q.reply || (status === '완료' ? `${q.reqId} 완료 — 선생님 확인` : `${q.reqId} 보류 — 선생님 확인`);
      await PF.updateRequest({ reqId: q.reqId, status, reply, mode });
      if (memoInput) { memoInput.value = ''; memoInput.blur(); }
      const ppl = getPeople();
      if (status === '완료' && ppl && q.toId) {
        const p = ppl.get(q.toId);
        if (p) p.cheer = performance.now() + 2800;
      }
      drawRoomBox(true);
      if (modalView) renderModal(true);
      notify(`✔ ${q.reqId} ${status} 처리했어요`);
    } catch (e) {
      notify('처리하지 못했어요: ' + e.message);
      btns.forEach(b => { b.disabled = false; });
    }
  }

  async function handleRetry(q, memoInput, card) {
    if (!confirm(`${q.reqId} 요청의 오류/승인대기 표시를 지우고 「대기」 상태로 되돌려 재시도할까요?`)) return;
    const btns = card.querySelectorAll('button');
    btns.forEach(b => { b.disabled = true; });
    try {
      await PF.updateRequest({ reqId: q.reqId, status: '대기', reply: '', mode: 'retry' });
      if (memoInput) { memoInput.value = ''; memoInput.blur(); }
      drawRoomBox(true);
      if (modalView) renderModal(true);
      notify(`🔄 ${q.reqId} 대기 상태로 되돌렸어요`);
    } catch (e) {
      notify('재시도하지 못했어요: ' + e.message);
      btns.forEach(b => { b.disabled = false; });
    }
  }

  // ---------- 3. 캐릭터 클릭 우측 패널 (#pfBox + #pfComposer) ----------
  function drawRoomBox(force) {
    const box = $('pfBox');
    const id = getOpenId();
    if (!box || !id) return;

    // 7개 시험지 공장 강아지 부스 카드
    const bd = PF.boothDataOf && PF.boothDataOf(id);
    if (bd) {
      const sig = `booth|${id}|${bd.status}|${bd.queueCount}|${bd.currentExam}|${bd.lastMemo}`;
      if (!force && box._sig === sig) return;
      box._sig = sig;
      box._id = id;
      clear(box);
      const badgeCls = bd.status === 'working' ? 'st-run' : bd.status === 'waiting' ? 'st-alert' : 'st-hold';
      const badgeTxt = bd.status === 'working' ? '가동 중' : bd.status === 'waiting' ? '대기열 있음' : '대기 중';
      box.append(el('div', { class: 'pfbooth-card' },
        el('div', null, el('span', { class: 'pf-pill ' + badgeCls, text: badgeTxt }), ' ', el('b', { text: `🐶 ${bd.name}` }), ` · ${bd.lineLabel}`),
        el('div', { text: `⏰ 스케줄: ${bd.schedule}` }),
        el('div', { text: `📦 라인 대기열: ${bd.queueCount}건` }),
        bd.currentExam ? el('div', { text: `🔨 현재 시험지: ${bd.currentExam}` }) : null,
        bd.lastMemo ? el('div', { text: `📝 최근 메모: ${bd.lastMemo}` }) : null,
        el('div', { style: { marginTop: '6px' } },
          el('button', { class: 'mini', onclick: () => { examFilter = 'all'; openModal('factory'); } }, '🏭 시험지 공장 8단계 전체 보기')
        )
      ));
      return;
    }

    const sum = PF.summary();
    const rm = sum.byRoom[id];
    if (!rm) return;

    const sig = `${id}|${roomTab}|${rm.status}|${rm.pendingCount}|${rm.alertCount}|${rm.all.length}|${rm.all.map(q => q.reqId + q.status + (q.reply || '')).join(',')}`;
    if (!force && box._sig === sig) return;
    if (!force && box._id === id && isTypingInside(box)) return;

    box._sig = sig;
    box._id = id;
    clear(box);

    // 마이페이지 / 출석·달력 방 빠른 출입구
    if (id === 'mypage' || id === 'attendance') {
      box.append(el('div', { class: 'pfquick' },
        el('div', { class: 'th', text: '🚀 빠른 출입구 (새 탭)' }),
        el('div', { class: 'pflink-grid' },
          el('a', { class: 'pflink green', href: 'att/', target: '_blank', rel: 'noopener noreferrer' }, '📋 출석부'),
          el('a', { class: 'pflink', href: 'cal.html', target: '_blank', rel: 'noopener noreferrer' }, '📅 달력'),
          el('a', { class: 'pflink', href: 'index.html?t=1', target: '_blank', rel: 'noopener noreferrer' }, '🏠 마이페이지'),
          el('button', { type: 'button', class: 'pflink', onclick: openSheetLink }, '📊 현황판 시트')
        )
      ));
    }

    // 시험지 공장 산하 7개 강아지 부스 빠른 이동
    if (id === 'exam' && PF.BOOTH_DEFS) {
      box.append(el('div', { class: 'pfquick' },
        el('div', { class: 'th', text: '🐶 산하 세부 부스 (클릭해 이동)' }),
        el('div', { class: 'pfbooth', style: { margin: '4px 0' } },
          ...PF.BOOTH_DEFS.map(b => {
            const lv = PF.boothDataOf(b.id) || b;
            const col = lv.status === 'working' ? 'work' : lv.status === 'waiting' ? 'alert' : 'idle';
            return el('span', { title: b.schedule, onclick: () => callOpenPanel(b.id) },
              el('i', { style: { background: `var(--${col})` } }),
              el('b', { text: b.name }),
              el('small', { text: lv.currentExam || b.lineLabel })
            );
          })
        )
      ));
    }

    const stLabel = { working: '작업 중', alert: '확인 필요', error: '방 오류', waiting: '대기 요청 있음', idle: '대기/여유' }[rm.status] || '대기';
    box.append(el('div', { class: 'pf-room-card st-' + rm.status },
      el('div', { class: 'pf-room-top' },
        el('span', { class: 'pf-pill st-' + (rm.status === 'error' || rm.status === 'alert' ? 'alert' : rm.status === 'working' ? 'run' : 'wait'), text: stLabel }),
        el('span', { class: 'pf-room-counts', text: `대기 ${rm.pendingCount} · 확인필요 ${rm.alertCount}` })
      ),
      rm.statusText ? el('div', { class: 'pf-room-msg', text: rm.statusText }) : null,
      rm.lastUpdate ? el('small', { class: 'pf-room-meta', text: `최근 갱신: ${rm.lastUpdate}` }) : null
    ));

    box.append(el('div', { class: 'pf-tabs' },
      el('button', { class: 'mini' + (roomTab === 'pending' ? ' on' : ''), onclick: () => { roomTab = 'pending'; drawRoomBox(true); } }, `대기 (${rm.pending.length})`),
      el('button', { class: 'mini' + (roomTab === 'done' ? ' on' : ''), onclick: () => { roomTab = 'done'; drawRoomBox(true); } }, `완료·보류 (${rm.completed.length})`),
      el('button', { class: 'mini' + (roomTab === 'all' ? ' on' : ''), onclick: () => { roomTab = 'all'; drawRoomBox(true); } }, `전체 (${rm.all.length})`)
    ));

    const list = roomTab === 'pending'
      ? rm.pending
      : roomTab === 'done'
        ? rm.completed.slice().reverse().slice(0, 10)
        : rm.all.slice().reverse().slice(0, 15);

    if (!list.length) {
      box.append(el('div', { class: 'pf-empty', text: roomTab === 'pending' ? '현재 대기 중인 요청이 없어요.' : '표시할 내역이 없어요.' }));
    } else {
      list.forEach(q => box.append(buildRequestCard(q, { showRoomLink: false })));
    }

    if (id === 'exam' || id === 'bank' || id === 'gpt') {
      box.append(el('button', {
        class: 'mini pf-full-btn',
        onclick: () => { examFilter = 'all'; openModal('factory'); }
      }, '🏭 시험지 8단계 검수판 열기'));
    }
  }

  function renderComposer() {
    const wrap = $('pfComposer');
    const id = getOpenId();
    if (!wrap || !id) return;
    if (composerRoomId === id && wrap.childElementCount > 0) {
      updateComposerBanner();
      return;
    }

    composerRoomId = id;
    const bd = PF.boothDataOf && PF.boothDataOf(id);
    const toRoom = bd ? PF.roomOf('exam') : PF.roomOf(id);
    const targetLabel = bd ? `시험지 공장 (${bd.name})` : (toRoom ? toRoom.building : id);
    const defaultFrom = PF.get('pfVillage.lastFrom') || 'mypage';
    const isClaudeRoom = id === 'claude';
    const profile = ROOM_TALK_PROFILES[id] || { autoMode: 'sheet' };
    const supportsAuto = profile.autoMode === 'code' || profile.autoMode === 'shop' || profile.autoMode === 'gpt';
    const autoChk = el('input', { type: 'checkbox', id: 'pfCompAuto', checked: supportsAuto });
    const autoLabel = supportsAuto
      ? el('label', { class: 'pf-auto-chk' },
        autoChk,
        el('span', { text: profile.autoMode === 'shop' ? '🛒 집 PC(지피티) 추천표 + 쿠팡 검색링크 생성 (직접 담기)' : '⚡ 집 PC 자동 수정·검증·GitHub 배포 (지피티 우선·클로드 보완)' })
      )
      : null;

    clear(wrap);

    const fromSelect = el('select', { id: 'pfCompFrom', title: '요청을 보내는 방 선택' },
      ...PF.ROOMS.map(r => el('option', { value: r.id, selected: r.id === defaultFrom, text: `${r.building} (${r.name})` }))
    );

    const titleInput = el('input', {
      id: 'pfCompTitle',
      type: 'text',
      maxlength: '80',
      placeholder: '요청 제목 (비워두면 본문 첫 줄을 자동으로 써요)'
    });

    const bodyInput = el('textarea', {
      id: 'pfCompBody',
      rows: '3',
      placeholder: isClaudeRoom
        ? `${targetLabel}에 시킬 작업을 쓰세요. 시트 등록 시 집 PC 워커가 대기열을 확인해 자동 처리합니다. (Ctrl+Enter 등록)`
        : `${targetLabel}에 보낼 요청을 쓰세요. 시트 등록 후 복사 버튼으로 해당 AI 방에 바로 붙여넣을 수 있어요. (Ctrl+Enter 등록)`
    });

    const warnBox = el('div', { id: 'pfCompWarn', class: 'pf-warn-box', style: { display: 'none' } });
    const bannerBox = el('div', { id: 'pfCompBanner', class: 'pf-banner-box', style: { display: 'none' } });

    function refreshWarn() {
      const warnings = PF.detectSensitiveText(titleInput.value + '\n' + bodyInput.value);
      clear(warnBox);
      if (!warnings.length) {
        warnBox.style.display = 'none';
        return;
      }
      warnBox.style.display = 'block';
      warnings.forEach(w => warnBox.append(el('div', { text: '⚠ ' + w })));
    }

    titleInput.addEventListener('input', refreshWarn);
    bodyInput.addEventListener('input', refreshWarn);

    const tplRow = el('div', { class: 'pf-tpl-row' },
      el('span', { class: 'pf-tpl-lbl', text: '빠른 양식:' }),
      ...QUICK_TEMPLATES.map(tpl =>
        el('button', {
          type: 'button',
          class: 'mini',
          onclick: () => {
            if (!titleInput.value.trim()) titleInput.value = tpl.title;
            bodyInput.value = bodyInput.value.trim() ? bodyInput.value + '\n' + tpl.body : tpl.body;
            refreshWarn();
            bodyInput.focus();
          }
        }, tpl.label)
      )
    );

    const copyOnlyBtn = el('button', {
      type: 'button',
      class: 'pf-btn-sec',
      onclick: async () => {
        const text = PF.buildHandoffText({
          fromId: fromSelect.value,
          toId: toRoom ? toRoom.id : id,
          title: (bd ? `[${bd.name}] ` : '') + (titleInput.value.trim() || bodyInput.value.trim().split('\n')[0] || '작업 요청'),
          body: bodyInput.value.trim() || titleInput.value.trim()
        });
        const ok = await copyText(text);
        notify(ok ? '📋 전달 문구를 복사했어요! 해당 AI 방에 바로 붙여넣으세요.' : '복사하지 못했어요');
      }
    }, '📋 전달 문구만 복사');

    const submitBtn = el('button', {
      type: 'button',
      id: 'pfCompSubmit',
      class: 'pf-btn-pri',
      disabled: PF.DEMO,
      title: PF.DEMO ? '체험 모드에서는 시트에 등록할 수 없어요 (전달 문구 복사는 가능)' : '방간_요청함 시트에 새 요청을 바로 등록합니다',
      onclick: () => submitComposer(id, fromSelect, titleInput, bodyInput, submitBtn, supportsAuto ? autoChk : null)
    }, PF.DEMO ? '📤 시트 등록 (체험모드 불가)' : (isClaudeRoom || supportsAuto) ? '⚡ 등록 및 PC 자동 실행' : '📤 시트에 바로 등록');

    bodyInput.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !PF.DEMO && !composerBusy) {
        e.preventDefault();
        submitComposer(id, fromSelect, titleInput, bodyInput, submitBtn, supportsAuto ? autoChk : null);
      }
    });

    wrap.append(
      bannerBox,
      el('div', { class: 'pf-comp-head' },
        el('label', { class: 'pf-comp-from' }, el('span', { text: '보낸 방' }), fromSelect),
        el('span', { class: 'pf-comp-to', text: `→ 받는 방: ${targetLabel}` })
      ),
      autoLabel,
      tplRow,
      titleInput,
      bodyInput,
      warnBox,
      el('div', { class: 'pf-comp-acts' }, copyOnlyBtn, submitBtn)
    );
    updateComposerBanner();
  }

  function updateComposerBanner() {
    const bannerBox = $('pfCompBanner');
    if (!bannerBox) return;
    const id = getOpenId();
    if (!lastCreatedHandoff || lastCreatedHandoff.roomId !== id) {
      bannerBox.style.display = 'none';
      return;
    }
    clear(bannerBox);
    bannerBox.style.display = 'flex';
    bannerBox.append(
      el('span', { text: `✔ ${lastCreatedHandoff.reqId || '요청'} 시트 등록 완료!` }),
      el('button', {
        type: 'button',
        class: 'mini on',
        onclick: async () => {
          const ok = await copyText(lastCreatedHandoff.text);
          notify(ok ? '📋 방금 등록한 전달 문구를 복사했어요!' : '복사하지 못했어요');
        }
      }, '📋 전달 문구 바로 복사'),
      el('button', {
        type: 'button',
        class: 'mini',
        onclick: () => { lastCreatedHandoff = null; updateComposerBanner(); }
      }, '닫기')
    );
  }

  async function submitComposer(toId, fromSelect, titleInput, bodyInput, submitBtn, autoChk) {
    if (composerBusy || PF.DEMO) return;
    let title = titleInput.value.trim();
    const body = bodyInput.value.trim();
    if (!title && !body) {
      notify('요청 제목이나 내용을 입력해 주세요');
      bodyInput.focus();
      return;
    }
    const profile = ROOM_TALK_PROFILES[toId] || { autoMode: 'sheet' };
    if (autoChk && autoChk.checked) {
      const baseTitle = title || body.split('\n')[0].trim();
      if (profile.autoMode === 'shop' && !baseTitle.includes('[쇼핑자동]')) {
        title = '[쇼핑자동] ' + baseTitle;
      } else if ((profile.autoMode === 'code' || profile.autoMode === 'gpt') && !baseTitle.includes('[자동실행]')) {
        title = '[자동실행] ' + baseTitle;
      }
    }
    const warnings = PF.detectSensitiveText(title + '\n' + body);
    if (warnings.length && !confirm(`주의 사항이 감지되었습니다:\n- ${warnings.join('\n- ')}\n\n그래도 시트에 등록할까요?`)) {
      return;
    }
    composerBusy = true;
    const origText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = '등록 중…';
    try {
      const res = await PF.createRequest({ fromId: fromSelect.value, toId, title, body });
      titleInput.value = '';
      bodyInput.value = '';
      const warnBox = $('pfCompWarn');
      if (warnBox) warnBox.style.display = 'none';
      lastCreatedHandoff = { roomId: toId, reqId: res.reqId, text: res.handoffText };
      updateComposerBanner();
      const ppl = getPeople();
      if (ppl) {
        const p = ppl.get(toId);
        if (p) p.wave = performance.now() + 2600;
      }
      if (window.TEACHER) {
        const kind = profile.autoMode === 'shop' ? 'shop' : 'order';
        window.TEACHER.visit(toId, kind === 'shop' ? '🛒 쇼핑 지시 전달!' : '📜 요청 전달!', kind);
      }
      notify(`✔ ${res.reqId || '요청'} 시트에 등록했어요!`);
    } catch (e) {
      notify('등록하지 못했어요: ' + e.message);
    } finally {
      composerBusy = false;
      submitBtn.disabled = PF.DEMO;
      submitBtn.textContent = origText;
    }
  }

  // ---------- 3.5. RPG 말 걸기 대화창 (#pfTalkDlg) ----------
  let talkRoomId = '';
  let talkBusy = false;

  function ensureTalkModal() {
    let dlg = $('pfTalkDlg');
    if (!dlg) {
      dlg = document.createElement('div');
      dlg.id = 'pfTalkDlg';
      dlg.className = 'pf-talk-overlay';
      dlg.style.display = 'none';
      dlg.addEventListener('click', e => { if (e.target === dlg) closeTalk(); });
      document.body.appendChild(dlg);
    }
    return dlg;
  }

  function closeTalk() {
    talkRoomId = '';
    const dlg = $('pfTalkDlg');
    if (dlg) dlg.style.display = 'none';
  }

  function openTalk(roomId) {
    const room = PF.roomOf(roomId);
    if (!room) return;
    talkRoomId = room.id;
    const prof = ROOM_TALK_PROFILES[room.id] || {
      icon: '💬',
      autoMode: 'sheet',
      badge: '📨 시트 등록 + AI 전달 문구 생성',
      placeholder: `${room.building}에 전달할 지시를 입력하세요`,
      chips: []
    };
    const isAuto = prof.autoMode === 'code' || prof.autoMode === 'shop' || prof.autoMode === 'gpt';
    const dlg = ensureTalkModal();
    clear(dlg);

    let attachedImg = '';
    let imgBusy = false;
    const ta = el('textarea', {
      id: 'pfTalkInput',
      rows: '3',
      placeholder: prof.placeholder + ' (↑ 추천문구 선택 · Ctrl+V 사진 첨부)'
    });
    const warnEl = el('div', { class: 'pf-warn-box', style: { display: 'none' } });
    const autoChk = el('input', { type: 'checkbox', checked: isAuto });
    const statusNote = el('div', { class: 'pf-talk-note' });
    const imgPreviewBar = el('div', { class: 'pf-talk-imgbar', style: { display: 'none' } });

    function renderImgPreview() {
      clear(imgPreviewBar);
      if (!attachedImg) {
        imgPreviewBar.style.display = 'none';
        return;
      }
      imgPreviewBar.style.display = 'flex';
      imgPreviewBar.append(
        el('img', { class: 'pf-talk-thumb', src: attachedImg, alt: '첨부 미리보기' }),
        el('span', { class: 'pf-talk-imgmeta', text: `사진 첨부됨 (${Math.round(attachedImg.length / 1024)}KB)` }),
        el('button', {
          type: 'button',
          class: 'mini',
          onclick: () => { attachedImg = ''; renderImgPreview(); ta.focus(); }
        }, '× 제거')
      );
    }

    async function handleAttachFile(file) {
      if (!file || !String(file.type || '').startsWith('image/')) {
        notify('이미지 파일만 첨부할 수 있어요');
        return;
      }
      imgBusy = true;
      sendBtn.disabled = true;
      statusNote.textContent = '사진 압축 중…';
      try {
        attachedImg = await compressImageForSheet(file);
        statusNote.textContent = '';
        renderImgPreview();
        notify('🖼️ 사진을 첨부했어요! 전달 시 AI가 직접 확인합니다.');
      } catch (err) {
        statusNote.textContent = err.message;
      } finally {
        imgBusy = false;
        sendBtn.disabled = PF.DEMO || talkBusy;
      }
    }

    function refreshWarn() {
      const ws = PF.detectSensitiveText(ta.value);
      clear(warnEl);
      if (!ws.length) { warnEl.style.display = 'none'; return; }
      warnEl.style.display = 'block';
      ws.forEach(w => warnEl.append(el('div', { text: '⚠ ' + w })));
    }
    ta.addEventListener('input', refreshWarn);
    ta.addEventListener('paste', e => {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const blob = it.getAsFile();
          if (blob) {
            e.preventDefault();
            handleAttachFile(blob);
            return;
          }
        }
      }
    });

    const imgFileInput = el('input', { type: 'file', accept: 'image/*', hidden: true });
    imgFileInput.addEventListener('change', () => {
      const f = imgFileInput.files && imgFileInput.files[0];
      imgFileInput.value = '';
      if (f) handleAttachFile(f);
    });
    const imgBtn = el('button', {
      type: 'button',
      class: 'pf-btn-sec pf-btn-img',
      title: '스크린샷·사진 첨부 (입력창에 Ctrl+V 붙여넣기도 가능)',
      onclick: () => imgFileInput.click()
    }, '🖼️ 사진 첨부');

    const sendBtn = el('button', {
      type: 'button',
      class: 'pf-btn-pri',
      disabled: PF.DEMO,
      onclick: () => submitTalk()
    }, PF.DEMO ? '체험모드 등록 불가' : prof.autoMode === 'shop' ? '🛒 AI 추천표·쿠팡 링크 받기' : prof.autoMode === 'gpt' ? '🧪 지피티 자동 실행 지시' : prof.autoMode === 'code' ? '⚡ 자동 수정·배포 지시' : '📜 지시 전달');

    async function submitTalk() {
      if (talkBusy || imgBusy || PF.DEMO) return;
      const raw = ta.value.trim();
      if (!raw && !attachedImg) {
        notify('전달할 말이나 사진을 먼저 입력해 주세요');
        ta.focus();
        return;
      }
      const textOnly = (raw || '첨부한 사진을 확인해 주세요.').slice(0, 12000);
      const ws = PF.detectSensitiveText(textOnly);
      if (ws.length && !confirm(`주의 사항이 감지되었습니다:\n- ${ws.join('\n- ')}\n\n그래도 전달할까요?`)) return;

      const firstLine = textOnly.split('\n')[0].trim();
      let title = firstLine;
      if (isAuto && autoChk.checked) {
        if (prof.autoMode === 'shop' && !title.includes('[쇼핑자동]')) title = '[쇼핑자동] ' + title;
        else if ((prof.autoMode === 'code' || prof.autoMode === 'gpt') && !title.includes('[자동실행]')) title = '[자동실행] ' + title;
      }
      const fullBody = attachedImg ? `${textOnly}\n\n[PF_IMAGE_B64]${attachedImg}[/PF_IMAGE_B64]` : textOnly;

      talkBusy = true;
      const orig = sendBtn.textContent;
      sendBtn.disabled = true;
      sendBtn.textContent = '전달 중…';
      try {
        const sender = (window.TEACHER && window.TEACHER.getName) ? window.TEACHER.getName() : '선생님';
        const res = await PF.createRequest({ fromName: sender, toId: room.id, title, body: fullBody });
        closeTalk();
        if (window.TEACHER) {
          const kind = prof.autoMode === 'shop' ? 'shop' : 'order';
          const lbl = prof.autoMode === 'shop' ? '🛒 쇼핑 지시 전달!' : prof.autoMode === 'gpt' ? '🧪 지피티 지시 전달!' : prof.autoMode === 'code' ? '⚡ 수정 지시 전달!' : '📜 말 전달 완료!';
          window.TEACHER.visit(room.id, lbl, kind, { stayHere: true });
        }
        const ppl = getPeople();
        if (ppl && ppl.get(room.id)) ppl.get(room.id).wave = performance.now() + 2600;
        notify(isAuto && autoChk.checked
          ? `✔ ${res.reqId || '지시'} 전달 완료! 집 PC 워커가 순차적으로 바로 자동 실행합니다.`
          : `✔ ${res.reqId || '지시'} 전달 완료!`);
      } catch (err) {
        statusNote.textContent = '전달 실패: ' + err.message;
      } finally {
        talkBusy = false;
        sendBtn.disabled = PF.DEMO;
        sendBtn.textContent = orig;
      }
    }

    // 추천 문구 칩 (↑ 키로 올라가서 ←→ 이동 · Enter 선택 · ↓ 입력창 복귀)
    const chipBtns = (prof.chips || []).map((ch, idx, arr) => {
      const b = el('button', {
        type: 'button',
        class: 'mini',
        title: 'Enter/클릭으로 선택 · ←/→ 이동 · ↓ 입력창으로',
        onclick: () => {
          ta.value = ch;
          refreshWarn();
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }
      }, ch);
      b.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { closeTalk(); return; }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          chipBtns[(idx + 1) % arr.length].focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          chipBtns[(idx - 1 + arr.length) % arr.length].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          chipBtns[idx > 0 ? idx - 1 : arr.length - 1].focus();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (idx < arr.length - 1) chipBtns[idx + 1].focus();
          else ta.focus();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          ta.value = ch;
          refreshWarn();
          setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
          }, 0);
        }
      });
      return b;
    });

    ta.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { closeTalk(); return; }
      if (e.key === 'ArrowUp' && chipBtns.length > 0) {
        const beforeCursor = ta.value.slice(0, ta.selectionStart || 0);
        if (beforeCursor.indexOf('\n') === -1) {
          e.preventDefault();
          chipBtns[chipBtns.length - 1].focus();
          return;
        }
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitTalk();
      }
    });

    const acts = el('div', { class: 'pf-talk-acts' });
    acts.append(imgFileInput, imgBtn);
    if (prof.autoMode === 'shop') {
      acts.append(el('button', {
        type: 'button',
        class: 'pf-btn-coupang',
        onclick: () => {
          const url = buildCoupangSearchUrl(ta.value.trim() || '모니터');
          window.open(url, '_blank', 'noopener,noreferrer');
          notify('🛒 쿠팡 검색 페이지를 새 탭으로 열었어요');
        }
      }, '🛒 쿠팡 바로 검색'));
    }
    acts.append(
      el('button', {
        type: 'button',
        class: 'pf-btn-sec',
        onclick: () => { closeTalk(); callOpenPanel(room.id); }
      }, '📋 방 상세 보기'),
      sendBtn
    );

    const card = el('div', { class: 'pf-talk-box' },
      el('div', { class: 'pf-talk-head' },
        el('div', { class: 'pf-talk-title' },
          el('span', { class: 'pf-talk-ico', text: prof.icon }),
          el('div', null,
            el('h3', { text: `${room.building}에게 말 걸기` }),
            el('small', { text: room.name })
          )
        ),
        el('button', { type: 'button', class: 'pf-talk-close', title: '닫기 (Esc)', onclick: closeTalk }, '×')
      ),
      el('div', { class: 'pf-talk-badge mode-' + prof.autoMode, text: prof.badge }),
      chipBtns.length ? el('div', { class: 'pf-talk-chips', 'aria-label': '추천 문구 (↑ 키로 선택)' }, ...chipBtns) : null,
      ta,
      imgPreviewBar,
      isAuto ? el('label', { class: 'pf-auto-chk' },
        autoChk,
        el('span', {
          text: prof.autoMode === 'shop'
            ? '집 PC(지피티)가 추천표 + 쿠팡 검색링크 생성 (장바구니 자동 담기 불가·링크 눌러 직접 담기)'
            : prof.autoMode === 'gpt'
              ? '집 PC 지피티(Codex)가 자동 실행해 결과 회신'
              : '집 PC가 코드 수정 → 문법 검증 → GitHub 자동 배포 실행 (지피티 우선·클로드 보완)'
        })
      ) : null,
      warnEl,
      statusNote,
      acts
    );

    // 드래그 앤 드롭 사진 첨부 지원
    card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', e => {
      e.preventDefault();
      card.classList.remove('drag-over');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleAttachFile(f);
    });

    dlg.appendChild(card);
    dlg.style.display = 'flex';
    setTimeout(() => ta.focus(), 30);
  }

  // ---------- 4. 모달 (알림함 · 시험지 8단계 · 방간 요청함 · 바로가기 · 설정) ----------
  function openModal(v) {
    modalView = v;
    pendingModalRefresh = false;
    const m = $('pfModal');
    if (m) m.classList.add('open');
    renderModal(true);
  }

  function closeModal() {
    modalView = '';
    pendingModalRefresh = false;
    const m = $('pfModal');
    if (m) m.classList.remove('open');
  }

  function renderModal(force) {
    if (!modalView) return;
    const body = $('pfModalBody');
    if (!body) return;
    if (!force && (modalView === 'settings' || isTypingInside(body))) {
      pendingModalRefresh = true;
      return;
    }
    pendingModalRefresh = false;
    clear(body);

    if (modalView === 'alerts') renderAlertsModal(body);
    else if (modalView === 'factory') renderFactoryModal(body);
    else if (modalView === 'requests') renderRequestsModal(body);
    else if (modalView === 'links') renderLinksModal(body);
    else renderSettingsModal(body);
  }

  function renderAlertsModal(root) {
    const sum = PF.summary();
    const { total, reqAlerts, roomErrors } = sum.alerts;

    root.append(
      el('h2', { text: `🔔 선생님 확인 필요 알림함 (${total}건)` }),
      el('p', { class: 'pf-desc', text: '방간_요청함의 [승인대기]·실행 오류·30분 이상 멈춘 자동처리 건과 오류가 난 방을 한곳에 모아 보여줍니다.' })
    );

    if (total === 0) {
      root.append(el('div', { class: 'pf-empty-ok', text: '✔ 지금 선생님 확인이 필요한 승인대기나 오류 건이 없습니다!' }));
      return;
    }

    if (reqAlerts.length) {
      root.append(el('h3', { class: 'pf-sec-h', text: `📌 요청함 확인 필요 (${reqAlerts.length}건)` }));
      reqAlerts.forEach(q => root.append(buildRequestCard(q, { showRoomLink: true })));
    }

    if (roomErrors.length) {
      root.append(el('h3', { class: 'pf-sec-h', text: `🚨 방 상태 오류 (${roomErrors.length}건)` }));
      roomErrors.forEach(rm => {
        root.append(el('div', { class: 'pfreq is-alert' },
          el('div', { class: 'pfreq-h' },
            el('b', { text: `${rm.building} (${rm.name})` }),
            el('span', { class: 'pf-pill st-alert', text: '방 오류' }),
            el('span', { class: 'pfreq-time', text: rm.lastUpdate || '' })
          ),
          el('div', { class: 'pfreq-reply warn', text: rm.statusText || '오류 상태가 보고되었습니다.' }),
          el('div', { class: 'pfreq-acts' },
            el('button', { class: 'mini', onclick: () => { closeModal(); callOpenPanel(rm.id); } }, '🚪 해당 방 열기'),
            el('button', {
              class: 'mini',
              onclick: async () => {
                const txt = PF.buildHandoffText({
                  from: '선생님',
                  to: rm.name,
                  title: `${rm.building} 오류 상태 확인 요청`,
                  body: `현황판에 '${rm.statusText || '오류'}'가 표시되어 있습니다. 원인과 조치 방법을 확인해 주세요.`
                });
                const ok = await copyText(txt);
                notify(ok ? '📋 오류 확인 요청 문구를 복사했어요' : '복사하지 못했어요');
              }
            }, '📋 확인 문구 복사')
          )
        ));
      });
    }
  }

  function renderFactoryModal(root) {
    const ex = PF.summary().exam;
    const all = ex.items;
    const match = (item, f) => {
      if (f === 'all') return true;
      if (f === 'done' || f === 'in_progress' || f === 'waiting' || f === 'hold') return item.bucket === f;
      return !item.hold && item.key === f;
    };
    const list = all.filter(i => match(i, examFilter));

    root.append(
      el('h2', { text: '🏭 시험지 8단계 검수 현황' }),
      el('div', { class: 'pf-auto8-banner' },
        el('b', { text: '🤖 선생님 담당 = ②번(시험지 최종OK)만 확인하세요!' }),
        el('div', { text: '⑦단계가 끝난 시험지는 집 PC(클로드+지피티 자동 전환)가 하루 최대 30건까지 순차 무인 자동검수합니다. 아래 버튼을 일일이 누르지 않으셔도 됩니다.' })
      ),
      el('div', { class: 'pf-kpi-row' },
        el('div', { class: 'pf-kpi done', onclick: () => { examFilter = 'done'; renderModal(true); } }, el('small', { text: '완전마감' }), el('b', { text: `${ex.done}건` })),
        el('div', { class: 'pf-kpi prog', onclick: () => { examFilter = 'in_progress'; renderModal(true); } }, el('small', { text: '진행중' }), el('b', { text: `${ex.inProgress}건` })),
        el('div', { class: 'pf-kpi wait', onclick: () => { examFilter = 'waiting'; renderModal(true); } }, el('small', { text: '대기' }), el('b', { text: `${ex.waiting}건` })),
        el('div', { class: 'pf-kpi hold', onclick: () => { examFilter = 'hold'; renderModal(true); } }, el('small', { text: '보류' }), el('b', { text: `${ex.hold}건` }))
      )
    );

    root.append(el('div', { class: 'pfst' },
      ...ex.stages.map((label, n) =>
        el('span', null, label, el('b', { text: `${all.filter(i => i.st[n]).length}/${all.length}` }))
      )
    ));

    if (ex.booths.length) {
      root.append(el('div', { class: 'pfbooth' },
        ...ex.booths.map(b =>
          el('span', {
            title: [b.schedule, b.lastMemo].filter(Boolean).join(' · '),
            onclick: () => { closeModal(); callOpenPanel('booth_' + b.id); }
          },
            el('i', { style: { background: `var(--${b.status === 'working' ? 'work' : b.status === 'waiting' ? 'alert' : 'idle'})` } }),
            `🐶 ${b.name || ''}`,
            el('small', { text: b.currentExam || b.lineLabel || '' })
          )
        )
      ));
    }

    root.append(el('div', { class: 'pff' },
      ...Object.entries(EXAM_FILTERS).map(([key, label]) =>
        el('button', {
          class: 'mini' + (key === examFilter ? ' on' : ''),
          onclick: () => { examFilter = key; renderModal(true); }
        }, `${label} ${all.filter(i => match(i, key)).length}`)
      )
    ));

    if (!list.length) {
      root.append(el('p', { class: 'pf-empty', text: '해당 조건의 시험지가 없어요.' }));
      return;
    }

    list.forEach(item => {
      const dots = el('span', { class: 'dots' },
        ...item.st.map((on, n) => el('i', { class: on ? 'on' : '', title: ex.stages[n], text: String(n + 1) }))
      );
      const pendingAuto = PF.findPendingStage8Request(item);
      const showAutoBtn = item.bucket !== 'done' && !item.hold && (item.key === 'need_claude_qa' || !!item.claudePrompt);
      const actGroup = el('span', { class: 'pfitem-acts' });

      if (item.claudePrompt) {
        actGroup.append(el('button', {
          class: 'mini',
          onclick: async () => {
            const ok = await copyText(item.claudePrompt);
            notify(ok ? '📋 검수 지시문을 복사했어요' : '복사하지 못했어요');
          }
        }, '📋 지시문 복사'));
      }

      if (showAutoBtn) {
        if (pendingAuto) {
          actGroup.append(el('button', {
            class: 'mini pf-btn-autoqa queued',
            disabled: true,
            title: `${pendingAuto.reqId} 자동검수 요청이 방간_요청함에 대기 중입니다`
          }, `⏳ 자동검수 대기 (${pendingAuto.reqId})`));
        } else {
          const autoBtn = el('button', {
            class: 'mini pf-btn-autoqa' + (item.key === 'need_claude_qa' ? ' ready' : ''),
            disabled: PF.DEMO,
            title: PF.DEMO
              ? '체험 모드에서는 PC 자동검수를 등록할 수 없어요'
              : '가만히 두셔도 집 PC가 순차 자동검수합니다. 이 시험지만 맨 앞으로 당겨 먼저 돌리고 싶을 때만 클릭하세요.',
            onclick: async () => {
              const label = `${item.course || ''} ${item.title || ''}`.trim();
              if (!confirm(`「${label}」 시험지를 대기열 맨 앞으로 당겨 먼저 8단계 자동검수를 돌릴까요?`)) return;
              autoBtn.disabled = true;
              const orig = autoBtn.textContent;
              autoBtn.textContent = '등록 중…';
              try {
                const res = await PF.queueStage8AutoQa(item);
                if (window.TEACHER) window.TEACHER.visit('claude', '🤖 자동검수 전달!', 'autoqa');
                notify(`🤖 ${res.reqId || '요청'} 우선 자동검수로 등록했어요!`);
                renderModal(true);
              } catch (e) {
                notify('자동검수 등록 실패: ' + e.message);
                autoBtn.disabled = PF.DEMO;
                autoBtn.textContent = orig;
              }
            }
          }, '⚡ 먼저 검수');
          actGroup.append(autoBtn);
        }
      }

      root.append(el('div', { class: 'pfitem' },
        el('div', null,
          el('b', { text: `${item.course || ''} ${item.title || ''}`.trim() }),
          ' ',
          el('small', { text: `${item.difficulty || ''} · ${item.finalStatus || (item.bucket === 'done' ? '완전마감' : '진행중')}` }),
          item.memo ? el('small', { class: 'm', text: item.memo }) : null
        ),
        dots,
        actGroup.childElementCount ? actGroup : null
      ));
    });
  }

  function renderRequestsModal(root) {
    const all = PF.summary().requests.slice().sort((a, b) =>
      (b.meta.isAlert - a.meta.isAlert) ||
      (b.meta.isWait - a.meta.isWait) ||
      (PF.ms(b.createdAt) - PF.ms(a.createdAt))
    );
    const match = (r, f) => f === 'all' ? true : f === 'alert' ? r.meta.isAlert : r.status === f;
    const list = all.filter(r => match(r, reqFilter));

    root.append(
      el('h2', { text: '📋 방간 요청함' }),
      el('div', { class: 'pff' },
        ...Object.entries(REQ_FILTERS).map(([key, label]) =>
          el('button', {
            class: 'mini' + (key === reqFilter ? ' on' : ''),
            onclick: () => { reqFilter = key; renderModal(true); }
          }, `${label} ${all.filter(r => match(r, key)).length}`)
        )
      )
    );

    if (!list.length) {
      root.append(el('p', { class: 'pf-empty', text: '해당 조건의 요청이 없어요.' }));
      return;
    }
    list.forEach(r => root.append(buildRequestCard(r, { showRoomLink: true })));
  }

  function renderLinksModal(root) {
    root.append(
      el('h2', { text: '🚀 원클릭 바로가기 & 테마' }),
      el('div', { class: 'pf-quick-grid' },
        ...QUICK_LINKS.map(item =>
          el('a', { class: 'pf-quick-card', href: item.href, target: '_blank', rel: 'noopener noreferrer' },
            el('b', { text: item.label }),
            el('small', { text: item.desc })
          )
        ),
        el('button', { class: 'pf-quick-card', onclick: openSheetLink },
          el('b', { text: '📊 현황판 구글 시트' }),
          el('small', { text: isValidSheetUrl(PF.sheetUrl()) ? '저장된 시트 열기' : '주소 한 번 저장해 두기' })
        ),
        el('button', { class: 'pf-quick-card', onclick: () => { closeModal(); if (typeof window.openBackground === 'function') window.openBackground(); } },
          el('b', { text: '🗓️ 4계절 배경 설정' }),
          el('small', { text: '봄·여름·가을·겨울·내 그림' })
        ),
        el('button', { class: 'pf-quick-card', onclick: () => openModal('settings') },
          el('b', { text: '🔑 PF 연결 설정' }),
          el('small', { text: '토큰 · API · 시트 주소 관리' })
        ),
        el('button', { class: 'pf-quick-card', onclick: () => { closeModal(); doRefresh(); } },
          el('b', { text: '🔄 지금 새로고침' }),
          el('small', { text: '최신 현황판 다시 불러오기' })
        )
      )
    );
  }

  function renderSettingsModal(root) {
    const from = PF.get('pfVillage.lastFrom') || 'mypage';
    const statusMsg = PF.DEMO
      ? '체험 화면(샘플 자료)으로 실행 중입니다.'
      : PF.syncing()
        ? '최신 자료를 받는 중…'
      : PF.error()
        ? '연결 안 됨: ' + PF.error()
        : PF.state()
          ? '연결됨 · ' + formatClock(PF.dataAt()) + ' 갱신'
          : '연결하는 중…';

    const tokIn = el('input', { id: 'pfTok', type: 'password', autocomplete: 'off', placeholder: PF.token() ? '저장됨 — 바꿀 때만 입력' : '토큰을 붙여넣으세요' });
    const urlIn = el('input', { id: 'pfUrl', type: 'url', value: PF.get('pfVillage.apiUrl'), placeholder: '비우면 기본 웹앱 주소 사용' });
    const sheetIn = el('input', { id: 'pfSheetUrl', type: 'url', value: PF.sheetUrl(), placeholder: 'https://docs.google.com/spreadsheets/d/...' });
    const fromSel = el('select', { id: 'pfFrom' },
      ...PF.ROOMS.map(r => el('option', { value: r.id, selected: r.id === from, text: `${r.building} (${r.name})` }))
    );

    root.append(
      el('h2', { text: '🔑 PF 연결 및 바로가기 설정' }),
      el('p', { class: PF.error() ? 'bad' : 'ok', text: statusMsg }),
      el('label', null, '마을 토큰 ', el('small', { text: '이 브라우저에만 저장되며 코드에 기록되지 않아요' }), tokIn),
      el('label', null, '현황판 구글 시트 주소 ', el('small', { text: '상단 [📊 현황판 시트] 1초 이동 버튼에 연결돼요 (로컬 저장)' }), sheetIn),
      el('label', null, 'API 웹앱 주소 ', el('small', { text: '비우면 기본 주소 사용 (/exec)' }), urlIn),
      el('label', null, '요청을 보낼 때 기본 「보낸 방」', fromSel),
      el('div', { class: 'pff' },
        el('button', {
          class: 'mini on',
          onclick: async () => {
            const url = urlIn.value.trim();
            const sUrl = sheetIn.value.trim();
            if (url && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
              notify('API 주소는 구글 웹앱 주소(/exec)만 쓸 수 있어요');
              return;
            }
            if (sUrl && !isValidSheetUrl(sUrl)) {
              notify('시트 주소는 https://docs.google.com/spreadsheets/... 형식이어야 해요');
              return;
            }
            if (tokIn.value.trim()) PF.put('pfVillage.token', tokIn.value.trim());
            PF.put('pfVillage.apiUrl', url);
            PF.put('pfVillage.sheetUrl', sUrl);
            PF.put('pfVillage.lastFrom', fromSel.value);
            renderTopBar();
            notify('저장 후 연결하는 중…');
            await PF.load(true);
            callPoll(true);
            if (PF.error() && !PF.DEMO) {
              renderModal(true);
              notify('연결하지 못했어요: ' + PF.error());
            } else {
              closeModal();
              notify('✔ 설정을 저장하고 연결했어요');
            }
          }
        }, '저장하고 연결'),
        el('button', {
          class: 'mini',
          onclick: () => {
            if (!confirm('이 브라우저에 저장된 토큰을 지울까요?')) return;
            PF.put('pfVillage.token', '');
            PF.load(true).then(() => renderModal(true));
          }
        }, '이 기기에서 토큰 지우기')
      )
    );
  }

  // ---------- 이벤트 연결 ----------
  document.addEventListener('click', e => {
    const t = e.target;
    if (t === $('pfModal')) { closeModal(); return; }
    const lightBtn = t.closest('button[data-light]');
    if (lightBtn && typeof window.setLightMode === 'function') {
      window.setLightMode(lightBtn.dataset.light);
      renderTopBar();
      return;
    }
    const b = t.closest('button[data-pf]');
    if (!b) return;
    const act = b.dataset.pf;
    if (act === 'close') closeModal();
    else if (act === 'refresh') doRefresh();
    else if (act === 'students') { const h = $('hud'); if (h) h.classList.remove('open'); if (window.PF_ZONE) window.PF_ZONE.set('students'); }
    else if (act === 'sheet') { const h = $('hud'); if (h) h.classList.remove('open'); openSheetLink(); }
    else if (act === 'teacher') { const h = $('hud'); if (h) h.classList.remove('open'); if (window.TEACHER) window.TEACHER.openAvatarPicker(); }
    else {
      const h = $('hud');
      if (h) h.classList.remove('open');
      openModal(act);
    }
  });

  for (const id of ['pfModal', 'pfBox', 'pfComposer']) {
    const node = $(id);
    if (!node) continue;
    node.addEventListener('keydown', e => {
      if (e.key === 'Escape' && id === 'pfModal') closeModal();
      e.stopPropagation();
    });
  }

  window.renderUsage = function () {
    renderTopBar();
  };

  window.addEventListener('pf-sync', renderTopBar);

  let asked = false;
  window.addEventListener('pf-state', () => {
    const h = getHist();
    if (h) {
      for (const k in h) delete h[k];
    }
    renderTopBar();
    drawRoomBox(false);
    if (modalView) renderModal(false);
    if (PF.error() && !PF.state() && !PF.DEMO && !asked) {
      asked = true;
      openModal('settings');
    }
    callPoll(true);
  });

  let lastOpenId = null;
  setInterval(() => {
    const curId = getOpenId();
    if (curId !== lastOpenId) {
      lastOpenId = curId;
      roomTab = 'pending';
      if (curId) {
        drawRoomBox(true);
        renderComposer();
      }
    } else if (curId) {
      drawRoomBox(false);
    }
    if (pendingModalRefresh && modalView && !isTypingInside($('pfModalBody'))) {
      renderModal(true);
    }
  }, 350);

  window.addEventListener('pf-zone-change', () => {
    renderTopBar();
  });

  window.PF_UI = { openTalk, closeTalk, openModal, closeModal };
  renderTopBar();
})();
