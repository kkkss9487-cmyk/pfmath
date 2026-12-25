// PF 학생 마을 — 데이터 연결부 (화면 없음)
//
// 학생 자료는 아래 순서로 찾는다.
//   1) 빌리지 상태 JSON(PF.state())의 students 배열  ← 서버가 보내기 시작하면 자동 연결
//   2) 이 기기에 붙여넣어 둔 명부 (localStorage)
//
// 상태 JSON 약속 (id·name 외에는 모두 선택, 없는 값은 화면에 '—'로 표시)
//   students: [{ id, name, grade:'중2', dayGroup:'월수금', time:'17:00', teacher, enrolledDate:'YYYY-MM-DD', note,
//                missingOmr:0, missingClinicOmr:0 (missingOmr 가 없을 때 대신 씀), missingHw:0, rewardPending:0, streak:0, requestCount:0, memo:'', isNew:false,
//                attendance:{ date:'YYYY-MM-DD', status:'출석|지각|결석|보강', memo:'' } }]
//   scores: { at, partial, map: { 'ID:<학생ID>' 또는 'NM:<이름>': [['YYYY-MM-DD', 시험명, 점수], …오래된 것부터 최대 8개] } }
//   attRecords: { 'ID:<학생ID>@YYYY-MM-DD': { status, memo } }   ← 출석부 getAttendanceBundle() 과 같은 모양
window.PF_STUDENT_DATA = (function () {
  'use strict';
  const ROSTER_KEY = 'pfV4.students.roster';
  const GENDER_KEY = 'pfV4.students.gender';
  const NEW_DAYS = 30;
  const GRADES = ['중1', '중2', '중3', '고1', '고2', '고3'];

  const readJson = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) || fb; } catch (e) { return fb; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const str = v => (v == null ? '' : String(v).trim());

  // ---------- 날짜 (한국 시간) ----------
  const kstNow = () => new Date(Date.now() + 9 * 3600000);
  const todayYmd = () => kstNow().toISOString().slice(0, 10);
  const todayDow = () => '일월화수목금토'[kstNow().getUTCDay()];
  function ymd(v) {
    const m = str(v).match(/^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})/);
    return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
  }
  function daysSince(v) {
    const d = ymd(v);
    return d ? Math.round((Date.parse(todayYmd()) - Date.parse(d)) / 86400000) : null;
  }

  // 오늘 다음으로 그 반 수업이 있는 날
  function nextClassDate(days) {
    for (let i = 1; i <= 7; i++) {
      const d = new Date(kstNow().getTime() + i * 86400000);
      if (days.includes('일월화수목금토'[d.getUTCDay()])) return d.toISOString().slice(0, 10);
    }
    return todayYmd();
  }

  // ---------- 이름 → 성별 추정 ----------
  // 자주 쓰는 이름을 먼저 보고, 없으면 글자별 경향 점수로 판단한다. 틀리면 팝업에서 바꾸면 영구 저장된다.
  const words = s => new Set(s.split(' '));
  const BOYS = words('민준 서준 도윤 예준 시우 하준 주원 지호 지후 준서 준우 현우 도현 지훈 건우 우진 선우 서진 민재 현준 연우 유준 정우 승우 승현 시윤 준혁 은우 지환 승민 유찬 윤우 민성 준영 시후 진우 지원 수호 재윤 시현 동현 수현 재원 민규 재민 태윤 한결 이준 은찬 윤호 민찬 시온 성민 준호 승준 성현 재현 현서 이안 태민 민혁 하람 하율 태현 도훈 주환 상민 정민 정현 지안 종현 영민 태양 도하 이든 로운 강민 경민 주호 동하 태희');
  const GIRLS = words('서연 서윤 지우 서현 민서 하은 하윤 윤서 지유 지민 채원 수아 지아 지윤 다은 은서 예은 수빈 소율 예린 예원 지원 소윤 유진 채은 윤아 유나 가은 시은 서영 연서 민지 예나 수민 수연 연우 예서 주아 시아 아인 다인 연주 서우 다연 아윤 서아 나은 유주 아린 채윤 하린 서하 나연 지현 소연 지은 혜원 수진 은지 현지 유빈 소은 민주 예지 다현 은채 세아 나윤 채아 이서 하나 보민 가영 다혜 혜인 하늘 가현 세은 소민 태희 하영 규리 유림 도연 채린 효주 서희 선영 은빈');
  const LAST = { 준: 3, 훈: 3, 혁: 3, 석: 3, 철: 3, 호: 2.5, 욱: 3, 환: 2.5, 섭: 3, 범: 3, 규: 2, 찬: 2.5, 겸: 2, 건: 3, 률: 2, 성: 2, 식: 3, 우: 1.5, 재: 2, 태: 2, 민: .5, 진: .3, 원: .2, 현: .4, 한: 1.5, 빈: -.4, 율: -.3, 윤: -.8, 서: -1.5, 연: -2.5, 은: -2, 아: -3, 희: -2.5, 린: -3, 나: -3, 경: -1.5, 미: -3, 영: -1.2, 주: -2, 지: -2, 정: -1.5, 이: -1.5, 애: -3, 숙: -3, 혜: -3, 인: -1, 라: -3, 리: -3, 별: -2, 슬: -3, 솔: -1.5, 림: -2.5, 선: -2, 유: -1.5, 채: -2.5, 하: -.6, 비: -2.5, 람: .3, 결: 1 };
  const FIRST = { 동: 2, 태: 2, 건: 2, 승: 1.8, 재: 1.6, 준: 1.8, 성: 1.5, 상: 1.8, 병: 2.5, 영: 0, 도: 1, 우: 1.2, 정: .4, 현: .6, 민: .2, 시: .2, 종: 2, 진: .8, 강: 2, 윤: -.2, 지: -.4, 서: -.5, 주: .1, 하: -.6, 예: -1.8, 채: -2.2, 나: -2, 다: -2, 소: -2.2, 수: -.9, 아: -2.2, 가: -1.8, 유: -.9, 은: -1.2, 혜: -2.5, 미: -2.5, 보: -1.5, 연: -1.2, 세: -.5, 효: -.6, 희: -1.5, 슬: -2, 규: .8, 한: 1, 찬: 2, 경: .5, 창: 2.5, 기: 1.8, 용: 2.5 };
  const LONG_SURNAMES = /^(남궁|황보|제갈|선우|독고|사공|서문)(?=..)/;
  function guessGender(fullName) {
    const n = str(fullName).replace(/\(.*?\)/g, '').replace(/[^가-힣]/g, '');
    const given = n.length <= 2 ? n.slice(1) : n.replace(LONG_SURNAMES, '') !== n ? n.replace(LONG_SURNAMES, '') : n.slice(1);
    if (!given) return { gender: 'm', sure: false };
    const b = BOYS.has(given), g = GIRLS.has(given);
    if (b !== g) return { gender: b ? 'm' : 'f', sure: true };
    const score = (LAST[given[given.length - 1]] || 0) + (given.length > 1 ? FIRST[given[0]] || 0 : 0);
    return { gender: score >= 0 ? 'm' : 'f', sure: !b && Math.abs(score) >= 1.5 };
  }
  // 학생 수만큼 불리므로 저장값이 바뀐 때만 다시 푼다
  let gRaw = null, gMap = {};
  function savedGenders() {
    let raw = '';
    try { raw = localStorage.getItem(GENDER_KEY) || ''; } catch (e) {}
    if (raw !== gRaw) { gRaw = raw; gMap = readJson(GENDER_KEY, {}); }
    return gMap;
  }
  function genderOf(s) {
    const saved = savedGenders()[s.key];
    if (saved === 'm' || saved === 'f') return { gender: saved, source: 'manual' };
    const g = guessGender(s.name);
    return { gender: g.gender, source: g.sure ? 'name' : 'unsure' };
  }
  function toggleGender(s) {
    const all = readJson(GENDER_KEY, {});
    all[s.key] = genderOf(s).gender === 'm' ? 'f' : 'm';
    return { gender: all[s.key], saved: writeJson(GENDER_KEY, all) };
  }

  // ---------- 정리 ----------
  function normGrade(v, div) {
    const s = (str(div) + str(v)).replace(/\s/g, '');
    const lv = /초/.test(s) ? '초' : /중/.test(s) ? '중' : /고/.test(s) ? '고' : '';
    const n = (s.match(/\d/) || [''])[0];
    return lv && n ? lv + n : '기타';
  }
  const normDays = v => [...'월화수목금토일'].filter(d => str(v).replace(/요일/g, '').includes(d)).join('');
  function normTime(v) {
    const m = str(v).match(/(오전|오후)?\s*(\d{1,2}):(\d{2})/);
    if (!m) return '';
    let h = +m[2];
    if (m[1] === '오후' && h < 12) h += 12;
    return `${String(h).padStart(2, '0')}:${m[3]}`;
  }
  // 값이 아예 안 오면 null(연동 전), 오면 0 이상의 숫자
  const count = v => (v == null || v === '' ? null : v === true ? 1 : Math.max(0, Number(v) || 0));

  function normalize(list, attRecords) {
    const today = todayYmd(), byKey = new Map();
    for (const r of Array.isArray(list) ? list : []) {
      const name = str(r && r.name);
      if (!name || /^#/.test(name) || str(r.status) === '퇴원') continue;
      const id = str(r.id || r.studentId), grade = normGrade(r.grade);
      const teacher = str(r.teacher).replace(/T$/i, '');
      // 'SH-행번호' 는 명부 줄이 바뀌면 달라지는 임시 ID 라 이름·학년으로 대신한다
      const key = id && !/^SH-\d+$/.test(id) ? 'ID:' + id : `NM:${name}|${grade}`;
      const days = normDays(r.dayGroup), time = normTime(r.time);
      const cls = { days, dayGroup: str(r.dayGroup), time, teacher, label: [str(r.dayGroup) || '요일 미정', time].filter(Boolean).join(' ') };
      const old = byKey.get(key);
      if (old) {   // 같은 학생이 여러 반에 있으면 한 명으로 합친다
        if (!old.classes.some(c => c.label === cls.label && c.teacher === teacher)) old.classes.push(cls);
        continue;
      }
      const recs = attRecords && typeof attRecords === 'object' ? attRecords : null;
      const rec = recs && (recs[`ID:${id}@${today}`] || recs[`NM:${name}|${teacher}@${today}`]);
      const own = r.attendance && typeof r.attendance === 'object' ? r.attendance : null;
      const ownToday = own && (!own.date || ymd(own.date) === today) ? own : null;
      const att = rec || ownToday;
      const since = daysSince(r.enrolledDate);
      byKey.set(key, {
        key, id, name, grade, classes: [cls],
        attLinked: !!(recs || own),
        att: att ? { status: str(att.status), memo: str(att.memo) } : null,
        missingOmr: count(r.missingOmr ?? r.missingClinicOmr), clinicOnly: r.missingOmr == null, missingHw: count(r.missingHw),
        reward: count(r.rewardPending), streak: count(r.streak), requests: count(r.requestCount),
        memo: [str(r.memo), str(r.note)].filter(Boolean).join('\n'),
        enrolled: ymd(r.enrolledDate),
        isNew: r.isNew === true || (since !== null && since >= 0 && since <= NEW_DAYS),
        newLinked: r.isNew != null || since !== null
      });
    }
    return [...byKey.values()];
  }

  // ---------- 상태 ----------
  const isAbsent = s => !!(s.att && s.att.status.includes('결석'));
  const missing = s => (s.missingOmr || 0) + (s.missingHw || 0);
  const isAlert = s => isAbsent(s) || missing(s) > 0;
  const isToday = s => s.classes.some(c => c.days.includes(todayDow())) || !!(s.att && /출석|지각|보강/.test(s.att.status));
  const inDays = (s, set) => s.classes.some(c => c.days && [...c.days].every(d => set.includes(d)));

  // ---------- 명부 붙여넣기 ----------
  // 필요한 칸만 골라 읽는다. 연락처·학교 칸은 읽지도 저장하지도 않는다.
  const COLS = {
    dayGroup: ['요일', '요일구분'], time: ['시간', '수업시간'], name: ['이름', '성명', '학생명'], div: ['구분', '학교급'],
    grade: ['학년'], teacher: ['담당강사', '담당선생님', '강사'], enrolledDate: ['등록일', '최초등록일'], id: ['학생ID', '학생번호', 'ID']
  };
  function parseRoster(text) {
    const rows = str(text).split(/\r?\n/).map(l => l.split('\t').map(c => c.trim().replace(/^"|"$/g, ''))).filter(r => r.some(Boolean));
    const hi = rows.findIndex(r => r.some(c => COLS.name.includes(c.replace(/\s/g, ''))));
    if (hi < 0) throw new Error('첫 줄 제목(이름·학년·요일 …)까지 함께 복사해 주세요');
    const head = rows[hi].map(c => c.replace(/\s/g, ''));
    const at = {};
    for (const k in COLS) at[k] = head.findIndex(h => COLS[k].includes(h));
    if (at.grade < 0) throw new Error("'학년' 칸을 찾지 못했어요. 제목 줄을 확인해 주세요");
    const pick = (r, k) => (at[k] >= 0 ? r[at[k]] || '' : '');
    const out = rows.slice(hi + 1).filter(r => pick(r, 'name')).map(r => ({
      id: pick(r, 'id'), name: pick(r, 'name'), grade: normGrade(pick(r, 'grade'), pick(r, 'div')),
      dayGroup: pick(r, 'dayGroup'), time: normTime(pick(r, 'time')), teacher: pick(r, 'teacher'), enrolledDate: ymd(pick(r, 'enrolledDate'))
    }));
    if (!out.length) throw new Error('학생 줄을 찾지 못했어요');
    return out;
  }
  function saveRoster(text) {
    const list = parseRoster(text);
    if (!writeJson(ROSTER_KEY, { at: Date.now(), list })) throw new Error('브라우저 저장 공간이 부족해요');
    return normalize(list).length;
  }
  const clearRoster = () => { try { localStorage.removeItem(ROSTER_KEY); } catch (e) {} };

  // 지금 쓸 수 있는 자료 한 벌
  function load() {
    const st = (window.PF && window.PF.state && window.PF.state()) || {};
    if (Array.isArray(st.students) && st.students.length) {
      return { source: window.PF.DEMO ? 'demo' : 'live', students: normalize(st.students, st.attRecords) };
    }
    const local = readJson(ROSTER_KEY, null);
    if (local && Array.isArray(local.list) && local.list.length) {
      return { source: 'local', at: local.at, students: normalize(local.list, st.attRecords) };
    }
    return { source: 'none', students: [] };
  }

  return { GRADES, load, normalize, guessGender, genderOf, toggleGender, parseRoster, saveRoster, clearRoster, isAbsent, missing, isAlert, isToday, inDays, todayDow, todayYmd, nextClassDate };
})();
