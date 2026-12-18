#!/usr/bin/env node
// PF통합 실행코드 경량화 도구 (Node 18 이상, 설치할 것 없음)
//
// 하는 일
//  1) APP_HTML 안에 글자(base64)로 박힌 그림을 파일로 꺼내 pfmath/assets/seasons/ 에 저장하고, 그 자리를 주소로 바꿈
//  2) (--css / --js) 큰 <style>·<script> 덩어리를 pfmath/assets/app/ 파일로 꺼내 <link>/<script src>로 바꿈
//  3) (--bridge 파일) 즉시 로그인 연결부를 </body> 바로 앞에 넣음
//  4) 바뀐 뒤 APP_HTML 을 실제로 실행해 보고, "바꾼 곳 말고는 한 글자도 다르지 않은지" 검사
//
// 원본은 절대 건드리지 않고 결과 파일을 따로 만듭니다.
//
// 사용법
//   node pf_slim.mjs <원본.js> <결과.js> --repo <pfmath 폴더> [--css] [--js] [--bridge pf_bridge_snippet.html]
//                    [--var APP_HTML] [--min-kb 20] [--base https://kkkss9487-cmyk.github.io/pfmath/] [--force]

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

// ───────────── 인자 ─────────────
const argv = process.argv.slice(2);
const opt = { css: false, js: false, force: false, allowPublic: false, vars: [], minKb: 20, base: 'https://kkkss9487-cmyk.github.io/pfmath/', repo: '', bridge: '' };
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--css') opt.css = true;
  else if (a === '--js') opt.js = true;
  else if (a === '--force') opt.force = true;
  else if (a === '--allow-public') opt.allowPublic = true;
  else if (a === '--repo') opt.repo = argv[++i];
  else if (a === '--bridge') opt.bridge = argv[++i];
  else if (a === '--var') opt.vars.push(argv[++i]);
  else if (a === '--min-kb') opt.minKb = Number(argv[++i]);
  else if (a === '--base') opt.base = argv[++i].replace(/\/?$/, '/');
  else pos.push(a);
}
if (pos.length !== 2 || !opt.repo) {
  console.error('사용법: node pf_slim.mjs <원본.js> <결과.js> --repo <pfmath 폴더> [--css] [--js] [--bridge 파일]');
  process.exit(2);
}
if (!opt.vars.length) opt.vars = ['APP_HTML'];
const [SRC_PATH, OUT_PATH] = pos;
if (path.resolve(SRC_PATH) === path.resolve(OUT_PATH)) die('결과 파일 이름을 원본과 다르게 해 주세요 (원본 보존).');
if (fs.existsSync(OUT_PATH) && !opt.force) die('결과 파일이 이미 있습니다: ' + OUT_PATH + ' (덮어쓰려면 --force)');
if (!fs.existsSync(path.join(opt.repo, 'index.html'))) die('--repo 에 pfmath 폴더(index.html 이 있는 곳)를 지정해 주세요.');

function die(m) { console.error('중단: ' + m); process.exit(1); }
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const log = [];
const say = (m) => { console.log(m); log.push(m); };

const SRC = fs.readFileSync(SRC_PATH, 'utf8');

// ───────────── 1. APP_HTML 식(=오른쪽) 범위 찾기 ─────────────
// 문자열('…', "…", `…`)과 + 연결, 그리고 다른 이름 참조까지 읽어서 식이 끝나는 위치와 글자 덩어리 위치를 기록
function scanExpr(s, i) {
  const lits = [];
  let dynamic = false, depth = 0, expectOperand = true;
  const n = s.length;
  const skipWs = (j, stopAtNewline) => {
    for (;;) {
      if (j >= n) return j;
      const c = s[j];
      if (c === '\n' && stopAtNewline) return j;
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { j++; continue; }
      if (s.startsWith('//', j)) { const k = s.indexOf('\n', j); j = k < 0 ? n : k; continue; }
      if (s.startsWith('/*', j)) { const k = s.indexOf('*/', j + 2); j = k < 0 ? n : k + 2; continue; }
      return j;
    }
  };
  const scanString = (j) => {          // j: 따옴표 위치 → 끝 따옴표 다음 위치
    const q = s[j]; j++;
    while (j < n) {
      const c = s[j];
      if (c === '\\') { j += 2; continue; }
      if (c === q) return j + 1;
      if (c === '\n') throw new Error('문자열이 줄바꿈 전에 닫히지 않음 (위치 ' + j + ')');
      j++;
    }
    throw new Error('문자열 끝을 찾지 못함');
  };
  const scanTemplate = (j) => {        // j: ` 위치
    const start = j; let hasExpr = false; j++;
    while (j < n) {
      const c = s[j];
      if (c === '\\') { j += 2; continue; }
      if (c === '`') return { end: j + 1, hasExpr, start };
      if (c === '$' && s[j + 1] === '{') { hasExpr = true; j = scanBalanced(j + 1); continue; }
      j++;
    }
    throw new Error('템플릿 문자열 끝을 찾지 못함');
  };
  const scanBalanced = (j) => {        // j: 여는 괄호 위치 → 짝 괄호 다음 위치
    const open = s[j], close = { '(': ')', '[': ']', '{': '}' }[open];
    let d = 0;
    while (j < n) {
      const c = s[j];
      if (c === "'" || c === '"') { j = scanString(j); continue; }
      if (c === '`') { j = scanTemplate(j).end; continue; }
      if (s.startsWith('//', j)) { const k = s.indexOf('\n', j); j = k < 0 ? n : k; continue; }
      if (s.startsWith('/*', j)) { const k = s.indexOf('*/', j + 2); j = k < 0 ? n : k + 2; continue; }
      if (c === open) d++;
      else if (c === close) { d--; if (d === 0) return j + 1; }
      j++;
    }
    throw new Error('괄호 짝을 찾지 못함');
  };
  let j = i;
  for (;;) {
    j = skipWs(j, !expectOperand && depth === 0);
    if (j >= n) return { end: j, lits, dynamic };
    const c = s[j];
    if (!expectOperand && depth === 0) {
      if (c === '\n') {                // 줄바꿈 다음이 + 로 이어지지 않으면 식 끝
        const k = skipWs(j, false);
        if (s[k] === '+' && s[k + 1] !== '+') { j = k; continue; }
        if (s[k] === '.') { dynamic = true; j = k; continue; }
        return { end: j, lits, dynamic };
      }
      if (c === ';' || c === ',' || c === '}' || c === ')') return { end: j, lits, dynamic };
    }
    if (c === "'" || c === '"') {
      const e = scanString(j); lits.push({ kind: c, start: j, end: e }); j = e; expectOperand = false; continue;
    }
    if (c === '`') {
      const t = scanTemplate(j); lits.push({ kind: '`', start: j, end: t.end, hasExpr: t.hasExpr });
      if (t.hasExpr) dynamic = true;
      j = t.end; expectOperand = false; continue;
    }
    if (c === '+') { j++; expectOperand = true; continue; }
    if (c === '(' || c === '[') { dynamic = true; j = scanBalanced(j); expectOperand = false; continue; }
    if (c === '.') { dynamic = true; j++; expectOperand = true; continue; }
    if (/[A-Za-z_$\d]/.test(c)) {
      dynamic = true; while (j < n && /[\w$]/.test(s[j])) j++; expectOperand = false; continue;
    }
    if (depth === 0 && c === ';') return { end: j, lits, dynamic };
    dynamic = true; j++;               // 그 밖의 연산자
  }
}

function findDecl(s, name) {
  const re = new RegExp('\\b(?:const|let|var)\\s+' + name.replace(/\$/g, '\\$') + '\\s*=\\s*', 'g');
  const hits = [...s.matchAll(re)];
  if (hits.length !== 1) return { error: name + ' 선언이 ' + hits.length + '곳에서 발견됨 (1곳이어야 함)' };
  const start = hits[0].index + hits[0][0].length;
  const r = scanExpr(s, start);
  return { start, end: r.end, lits: r.lits, dynamic: r.dynamic };
}

// ───────────── 2. 실행해서 실제 글자(값) 얻기 ─────────────
// Apps Script 서비스(SpreadsheetApp 등)는 가짜로 채워서 파일 전체를 실행. 가짜 값이 섞이면 '동적'으로 표시
const DYN = '\u0000PF_DYNAMIC\u0000';
function fakeService() {
  const f = function () { return fakeService(); };
  return new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => DYN;
      return fakeService();
    },
    apply() { return fakeService(); },
    construct() { return fakeService(); }
  });
}
const GAS_GLOBALS = ['SpreadsheetApp', 'HtmlService', 'PropertiesService', 'CacheService', 'LockService', 'Utilities', 'Session',
  'ScriptApp', 'DriveApp', 'UrlFetchApp', 'ContentService', 'Logger', 'MailApp', 'GmailApp', 'CalendarApp', 'DocumentApp',
  'SlidesApp', 'FormApp', 'Charts', 'Browser', 'XmlService', 'Maps', 'LanguageApp', 'Jdbc', 'Drive', 'Sheets'];

function evalVars(code, names) {
  const ctx = { console: { log() {}, warn() {}, error() {}, info() {} } };
  for (const g of GAS_GLOBALS) ctx[g] = fakeService();
  vm.createContext(ctx);
  const tail = '\n;globalThis.__pf_out = {' + names.map((n) => JSON.stringify(n) + ': (typeof ' + n + ' === "undefined" ? undefined : ' + n + ')').join(',') + '};';
  vm.runInContext(code + tail, ctx, { timeout: 10000, filename: 'gas.js' });
  return ctx.__pf_out;
}

// ───────────── 준비: 저장소 안 그림 지문 목록 (같은 그림이면 새 파일 대신 기존 주소 재사용) ─────────────
function repoImages(root) {
  const map = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'web') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(webp|png|jpe?g|gif)$/i.test(e.name)) map.set(sha(fs.readFileSync(p)), path.relative(root, p).split(path.sep).join('/'));
    }
  };
  walk(path.join(root, 'assets'));
  return map;
}

const SIG = {
  webp: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  png: (b) => b.length > 8 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG',
  jpeg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8,
  gif: (b) => b.length > 6 && b.toString('ascii', 0, 3) === 'GIF'
};
const SEASON = { '봄': 'spring', '여름': 'summer', '가을': 'autumn', '겨울': 'winter', 'fall': 'autumn' };
function guessName(ctx) {
  // 그림 바로 앞의 키·변수·클래스 이름 (예: spring:, "winterNight":, .bg-autumn{ … url( )
  const m = ctx.match(/([A-Za-z가-힣_][\w가-힣-]{0,40})\\?["']?\s*(?:[:=]|\{[^{}]*?url\()\s*\\?["'`]?\s*(?:url\(\s*\\?["']?)?$/);
  let key = m ? m[1] : '';
  if (!key) { const all = [...ctx.matchAll(/(spring|summer|autumn|fall|winter|봄|여름|가을|겨울)/gi)]; key = all.length ? all[all.length - 1][1] : ''; }
  for (const [ko, en] of Object.entries(SEASON)) key = key.replace(new RegExp(ko, 'gi'), en);
  key = key.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
  return key || 'img';
}

// ───────────── 공개 저장소에 올리기 전 비밀정보 검사 (CLAUDE.md 절대 안전 규칙 4) ─────────────
const STOP = [
  [/\b\d{8,10}:[A-Za-z0-9_-]{35}\b/, '텔레그램 토큰 모양'],
  [/AIza[0-9A-Za-z_-]{35}/, 'Google API 키 모양'],
  [/ya29\.[0-9A-Za-z_-]{20,}/, 'OAuth 토큰 모양'],
  [/\b(?:api[_-]?key|secret|token|passwd|password|pwd)\s*[:=]\s*['"][^'"\s]{6,}['"]/i, '비밀번호/키를 직접 적은 줄'],
  [/[가-힣]{2,10}(?:고등학교|중학교|초등학교|여자고등학교|여자중학교|여고|여중|고교)/, '학교 이름'],
  [/\b01[016789]-?\d{3,4}-?\d{4}\b/, '전화번호'],
  [/chat_?id\s*[:=]\s*['"]?-?\d{6,}/i, '텔레그램 채팅 ID']
];
const WARN = [
  [/[\w.+-]+@[\w-]+\.[\w.]+/, '이메일 주소'],
  [/\/d\/[A-Za-z0-9_-]{25,}|\b1[A-Za-z0-9_-]{40,}\b/, '드라이브/시트 ID 모양']
];
function scanSecrets(text) {
  const stop = [], warn = [];
  const lines = text.split('\n');
  lines.forEach((ln, i) => {
    for (const [re, label] of STOP) if (re.test(ln)) stop.push(label + ' (' + (i + 1) + '번째 줄)');
    for (const [re, label] of WARN) if (re.test(ln)) warn.push(label + ' (' + (i + 1) + '번째 줄)');
  });
  return { stop, warn };
}

// 서버 코드가 APP_HTML 에서 바꿔 끼우는 자리표시(예: '__INIT_MODE__') 모으기 → 그런 덩어리는 밖으로 빼지 않음
// APP_HTML 과, APP_HTML 에서 만들어진 변수(var finalHtml = APP_HTML.replace(…))에 붙은 .replace() 만 봄
function serverPlaceholders(code, names, ranges) {
  let body = code;
  for (const r of [...ranges].sort((x, y) => y.start - x.start)) body = body.slice(0, r.start) + body.slice(r.end);
  const vars = new Set(names);
  for (let round = 0; round < 3; round++) {
    for (const m of body.matchAll(/(?:\b(?:var|let|const)\s+)?([A-Za-z_$][\w$]*)\s*=\s*([^;\n]*)/g)) {
      if ([...vars].some((v) => new RegExp('\\b' + v.replace(/\$/g, '\\$') + '\\b').test(m[2]))) vars.add(m[1]);
    }
  }
  const out = new Set();
  for (const line of body.split('\n')) {
    if (![...vars].some((v) => new RegExp('\\b' + v.replace(/\$/g, '\\$') + '\\b').test(line))) continue;
    for (const m of line.matchAll(/\.replace(?:All)?\(\s*(['"`])((?:(?!\1)[^\\\n]){2,80})\1/g)) out.add(m[2]);
    for (const m of line.matchAll(/\.replace(?:All)?\(\s*\/((?:[^/\\\n]|\\.){2,80})\/[gimsuy]*\s*,/g)) { try { out.add(new RegExp(m[1])); } catch (e) {} }
  }
  return [...out];
}

// 글자 덩어리 종류에 맞게 넣을 글자 처리
function escapeFor(kind, text) {
  if (kind === '`') return text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\r/g, '\\r');
  if (kind === '"') return JSON.stringify(text).slice(1, -1);   // 실행코드가 JSON.stringify 로 만든 한 줄 문자열이면 그대로 같은 모양
  const q = kind;
  return text.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), '\\' + q).replace(/\r/g, '\\r').replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
const litAt = (lits, p) => lits.find((l) => p > l.start && p < l.end);

// ───────────── 본 작업 ─────────────
say('원본: ' + SRC_PATH + ' (' + kb(Buffer.byteLength(SRC)) + ')');
let before;
try { before = evalVars(SRC, opt.vars); } catch (e) { die('원본 실행 확인 실패: ' + e.message); }
for (const name of opt.vars) if (typeof before[name] !== 'string') die(name + ' 값을 문자열로 읽지 못했습니다.');

const knownImgs = repoImages(opt.repo);
const placeholders = serverPlaceholders(SRC, opt.vars, opt.vars.map((n) => findDecl(SRC, n)));
say('서버가 바꿔 끼우는 자리표시: ' + (placeholders.length ? placeholders.map(String).join(', ') : '없음'));
const newFiles = [];                 // 저장소에 새로 생기는 파일
const reps = Object.fromEntries(opt.vars.map((n) => [n, []]));   // 실제 값 기준 치환 [전, 후] (검증용)
let blockedByPolicy = false;

function applyEdits(code, edits) {
  edits.sort((a, b) => b.start - a.start);
  for (let i = 1; i < edits.length; i++) if (edits[i].end > edits[i - 1].start) die('바꿀 위치가 겹칩니다 (도구 오류)');
  for (const e of edits) code = code.slice(0, e.start) + e.text + code.slice(e.end);
  return code;
}
function inQuasi(code, lit, p) {      // 템플릿 문자열에서 p 가 ${ } 바깥(글자 부분)인지
  if (lit.kind !== '`') return true;
  let depth = 0;
  for (let j = lit.start + 1; j < p; j++) {
    const c = code[j];
    if (c === '\\') { j++; continue; }
    if (depth === 0 && c === '$' && code[j + 1] === '{') { depth = 1; j++; continue; }
    if (depth > 0) { if (c === '{') depth++; else if (c === '}') depth--; }
  }
  return depth === 0;
}

// ── 1단계: 그림 ──
const IMG = /data:image\/(webp|png|jpeg|gif);base64,([A-Za-z0-9+/]+={0,2})/g;
const imgEdits = [];
for (const name of opt.vars) {
  const cooked0 = before[name];
  const d = findDecl(SRC, name);
  if (d.error) die(d.error);
  say('\n■ ' + name + ': ' + kb(Buffer.byteLength(cooked0)) + (d.dynamic ? ' · 다른 값이 섞인 식' : ' · 고정 글자') + (cooked0.includes(DYN) ? ' · 실행할 때 정해지는 값 포함' : ''));
  const seen = new Map();
  let imgChars = 0, imgCount = 0;
  for (const m of SRC.slice(d.start, d.end).matchAll(IMG)) {
    const at = d.start + m.index, uri = m[0], ext = m[1], b64 = m[2];
    const ci = cooked0.indexOf(uri);   // 문자열이 + 로 끊긴 그림은 실제 값에서 바로 뒤가 base64 글자로 이어짐
    if (ci < 0 || /[A-Za-z0-9+/=]/.test(cooked0[ci + uri.length] || '')) { say('  ! 그림이 문자열 연결로 끊겨 있어 건너뜀 (위치 ' + at + ')'); continue; }
    const buf = Buffer.from(b64, 'base64');
    if (!SIG[ext](buf)) { say('  ! 그림 형식이 ' + ext + '가 아니라서 건너뜀 (위치 ' + at + ')'); continue; }
    const h = sha(buf);
    let rel = seen.get(h);
    if (!rel) {
      rel = knownImgs.get(h);
      if (!rel) {
        rel = 'assets/seasons/' + guessName(SRC.slice(Math.max(d.start, at - 240), at)) + '-' + h.slice(0, 8) + '.' + (ext === 'jpeg' ? 'jpg' : ext);
        newFiles.push({ rel, buf, note: '그림 ' + kb(buf.length) });
        knownImgs.set(h, rel);
      }
      seen.set(h, rel);
    }
    imgEdits.push({ start: at, end: at + uri.length, text: opt.base + rel });
    reps[name].push([uri, opt.base + rel]);
    imgChars += uri.length; imgCount++;
  }
  say('  그림 ' + imgCount + '곳 (' + seen.size + '종) → 주소로 교체, 줄어드는 글자 ' + kb(imgChars));
  for (const rel of seen.values()) say('    - ' + rel + (newFiles.some((f) => f.rel === rel) ? ' (새 파일)' : ' (저장소에 이미 있음)'));
  const otherImgs = [...SRC.slice(0, d.start).matchAll(IMG), ...SRC.slice(d.end).matchAll(IMG)].length;
  if (otherImgs) say('  참고: ' + name + ' 밖(서버 코드 등)에도 그림 ' + otherImgs + '곳이 있으나 건드리지 않음');
  if (/getImageData|toDataURL|toBlob/.test(cooked0)) say('  ! 화면 코드에 캔버스 그림 읽기(getImageData/toDataURL)가 있음 → 배경 그림을 캔버스에 쓰면 crossOrigin="anonymous" 확인 필요');
}
const SRC1 = applyEdits(SRC, imgEdits);
let mid;
try { mid = evalVars(SRC1, opt.vars); } catch (e) { die('그림 교체 후 실행 확인 실패: ' + e.message); }

// ── 2단계: CSS / JS 덩어리, 연결부 ──
// 덩어리를 원본 코드에서 찾는 법: 실제 글자 그대로, 또는 그 문자열 종류의 표준 이스케이프(\\, \`, \${ 등)를 한 모양으로
function locate(code, d, raw) {
  for (const kind of new Set(d.lits.map((l) => l.kind))) {
    const esc = escapeFor(kind, raw);
    const at = code.indexOf(esc, d.start);
    if (at < 0 || at + esc.length > d.end || code.indexOf(esc, at + 1) >= 0 && code.indexOf(esc, at + 1) < d.end) continue;
    const lit = litAt(d.lits, at);
    if (lit && lit.kind === kind && at + esc.length < lit.end && inQuasi(code, lit, at) && inQuasi(code, lit, at + esc.length)) return { at, len: esc.length, kind };
  }
  return null;
}
const edits2 = [];
const rewrites = [];
for (const name of opt.vars) {
  const cooked1 = mid[name];
  const d = findDecl(SRC1, name);
  const mine = [], myReps = [];
  let unlocated = 0;
  const plan = (raw, tag, what) => {
    const hit = locate(SRC1, d, raw);
    if (hit) mine.push({ start: hit.at, end: hit.at + hit.len, text: escapeFor(hit.kind, tag) });
    else unlocated++;
    myReps.push([raw, tag]);
    say('  ✓ ' + what + (hit ? '' : ' (원본 문자열이 여러 조각이라 ' + name + ' 전체를 다시 씀)'));
  };
  if (opt.css || opt.js) {
    const minLen = opt.minKb * 1024;
    const blocks = [];
    if (opt.css) for (const m of cooked1.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi)) blocks.push({ type: 'css', whole: m[0], body: m[2] });
    if (opt.js) for (const m of cooked1.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
      const attrs = m[1] || '';
      if (/\bsrc\s*=/i.test(attrs)) continue;
      const t = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
      if (t && !/^(text\/javascript|module|application\/javascript)$/i.test(t)) continue;
      blocks.push({ type: 'js', whole: m[0], body: m[2], module: /^module$/i.test(t || '') });
    }
    for (const b of blocks) {
      const size = Buffer.byteLength(b.body);
      if (size < minLen) continue;
      const label = (b.type === 'css' ? '<style>' : '<script>') + ' ' + kb(size);
      const hard = [];
      if (b.body.includes('<?')) hard.push('서버 템플릿 표시(<? ?>) 포함');
      if (b.body.includes(DYN)) hard.push('실행할 때 정해지는 값 포함');
      for (const ph of placeholders) if (typeof ph === 'string' ? b.body.includes(ph) : ph.test(b.body)) hard.push('서버가 바꿔 끼우는 자리표시 포함: ' + String(ph));
      const sec = scanSecrets(b.body);
      if (hard.length || (sec.stop.length && !opt.allowPublic)) {
        say('  × ' + label + ' 그대로 둠 — ' + hard.concat(sec.stop.length ? ['공개 저장소에 올리면 안 되는 값: ' + sec.stop.slice(0, 5).join(', ')] : []).join(' / '));
        if (sec.stop.length) blockedByPolicy = true;
        continue;
      }
      if (sec.warn.length) say('  ! ' + label + ' 확인 권장: ' + sec.warn.slice(0, 5).join(', '));
      if (!locate(SRC1, d, b.whole) && d.dynamic) { say('  × ' + label + ' 그대로 둠 — 이 덩어리 안에 실행할 때 끼워 넣는 값(${…} 등)이 있어 그대로 빼면 안 됨'); continue; }
      const rel = 'assets/app/pf-' + (b.type === 'css' ? 'style' : 'app') + '-' + sha(Buffer.from(b.body)).slice(0, 10) + '.' + b.type;
      const url = opt.base + rel;
      const tag = b.type === 'css' ? '<link rel="stylesheet" href="' + url + '">' : '<script' + (b.module ? ' type="module"' : '') + ' src="' + url + '"></script>';
      newFiles.push({ rel, buf: Buffer.from(b.body), note: label });
      plan(b.whole, tag, label + ' → ' + rel);
    }
  }
  if (opt.bridge) {
    const snip = fs.readFileSync(opt.bridge, 'utf8').trim() + '\n';
    // 문서 맨 끝의 </body></html> 앞 (화면 코드 문자열 속 '</body>' 는 건드리지 않음)
    const tail = cooked1.slice(cooked1.lastIndexOf('</body>'));
    if (cooked1.includes('pf-bridge-')) say('  연결부가 이미 들어 있어 건너뜀');
    else if (!/^<\/body>\s*<\/html>\s*$/.test(tail) || cooked1.indexOf(tail) !== cooked1.length - tail.length) say('  ! 문서 끝 </body></html> 을 찾지 못해 연결부를 넣지 않음');
    else if (!locate(SRC1, d, tail) && d.dynamic) say('  ! </body> 위치를 원본 코드에서 찾지 못해 연결부를 넣지 않음');
    else plan(tail, snip + tail, '즉시 로그인 연결부를 문서 끝 </body> 앞에 넣음');
  }
  reps[name].push(...myReps);
  if (unlocated) {
    // 고정 글자일 때만: 새 값 전체를 백틱 문자열 하나로 다시 씀 (검증으로 같은지 확인)
    const fresh = myReps.reduce((s, [a, b]) => s.split(a).join(b), cooked1);
    const onlyDq = d.lits.length === 1 && d.lits[0].kind === '"';
    rewrites.push({ start: d.start, end: d.end, text: onlyDq ? JSON.stringify(fresh) : '`' + escapeFor('`', fresh) + '`' });
  } else edits2.push(...mine);
}
const allEdits2 = rewrites.length ? (() => {
  // 다시 쓰는 변수 범위와 겹치는 개별 수정은 버림
  const keep = edits2.filter((e) => !rewrites.some((r) => e.start < r.end && e.end > r.start));
  return keep.concat(rewrites);
})() : edits2;
const OUT = applyEdits(SRC1, allEdits2);
const expect = Object.fromEntries(opt.vars.map((n) => [n, reps[n].reduce((s, [a, b]) => s.split(a).join(b), before[n])]));

// ───────────── 검증 ─────────────
let after;
try { after = evalVars(OUT, opt.vars); } catch (e) { die('결과 파일 실행 확인 실패: ' + e.message); }
for (const name of opt.vars) {
  if (after[name] !== expect[name]) {
    const a = after[name] || '', b = expect[name];
    let k = 0; while (k < a.length && a[k] === b[k]) k++;
    die(name + ' 검증 실패: ' + k + '번째 글자부터 다름 → 결과 파일을 만들지 않았습니다.');
  }
}
// APP_HTML 바깥(서버 코드)은 한 글자도 바뀌지 않았는지
const outside = (code) => {
  const rs = opt.vars.map((n) => findDecl(code, n)).sort((x, y) => x.start - y.start);
  const seg = []; let k = 0;
  for (const r of rs) { seg.push(code.slice(k, r.start)); k = r.end; }
  seg.push(code.slice(k));
  return seg;
};
if (JSON.stringify(outside(SRC)) !== JSON.stringify(outside(OUT))) die('APP_HTML 바깥 코드가 달라졌습니다 (도구 오류) → 결과 파일을 만들지 않았습니다.');
fs.writeFileSync(OUT_PATH, OUT, 'utf8');
try { execFileSync(process.execPath, ['--check', OUT_PATH], { stdio: 'pipe' }); }
catch (e) { fs.renameSync(OUT_PATH, OUT_PATH + '.문법오류'); die('node --check 문법 검사 실패: ' + String(e.stderr || e.message).slice(0, 400)); }

for (const f of newFiles) {
  const p = path.join(opt.repo, f.rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  if (fs.existsSync(p) && sha(fs.readFileSync(p)) !== sha(f.buf)) die('저장소에 같은 이름의 다른 파일이 있습니다: ' + f.rel);
  fs.writeFileSync(p, f.buf);
}

say('\n■ 결과');
say('  ' + OUT_PATH + ' : ' + kb(Buffer.byteLength(SRC)) + ' → ' + kb(Buffer.byteLength(OUT)) + ' (−' + (100 * (1 - Buffer.byteLength(OUT) / Buffer.byteLength(SRC))).toFixed(0) + '%)');
for (const name of opt.vars) say('  ' + name + ' : ' + kb(Buffer.byteLength(before[name])) + ' → ' + kb(Buffer.byteLength(after[name])));
say('  검증: 바꾼 곳 말고는 화면 글자가 한 글자도 다르지 않음 ✓ · 서버 코드 부분 그대로 ✓ · node --check 통과 ✓');
say('  pfmath 저장소에 올릴 새 파일 ' + newFiles.length + '개:');
for (const f of newFiles) say('    ' + f.rel + '  (' + f.note + ')');
if (blockedByPolicy) say('\n  ※ 비밀정보 모양이 보여서 그대로 둔 덩어리가 있습니다. 내용을 확인한 뒤 결정해 주세요.');
fs.writeFileSync(OUT_PATH + '.report.txt', log.join('\n') + '\n', 'utf8');
