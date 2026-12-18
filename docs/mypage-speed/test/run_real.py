"""실제 v5.5.9 화면 코드(APP_HTML)로 하는 검수: 서버 함수만 가짜로 바꾸고, 화면·로그인·자동기억 코드는 진짜 그대로.
사용: python3 run_real.py <원본.js> <결과.js> <pfmath 폴더> <index.html>
"""
import functools, http.server, json, pathlib, re, socketserver, subprocess, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

ORIG, SLIM, REPO, INDEX = map(pathlib.Path, sys.argv[1:5])
HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / 'shots'; OUT.mkdir(exist_ok=True)
DUMP = HERE / 'dump_var.mjs'
GH = 'https://kkkss9487-cmyk.github.io/pfmath/'
LOCAL_GH = 'http://localhost:8010/pfmath/'

def app_html(js):
    out = HERE / (js.stem + '.app.html')
    subprocess.run(['node', str(DUMP), str(js), 'APP_HTML', str(out)], check=True, capture_output=True)
    return out.read_text(encoding='utf-8')
PAGES = {'orig': app_html(ORIG), 'slim': app_html(SLIM)}
STUB = """<script>(function(){
  var API = {
    apiStudentLogin: function (nm, pin, sid) { return pin === '1234' ? { ok: true, student: { name: nm, studentId: 'S-TEST', activeExams: [], hasPin: true } } : { ok: false, msg: '비밀번호가 맞지 않습니다.' }; },
    apiTeacherLogin: function () { return { ok: false, msg: '(검수) 선생님 로그인 생략' }; }
  };
  window.__calls = [];
  function runner(ok, fail) {
    return new Proxy({}, { get: function (t, k) {
      if (k === 'withSuccessHandler') return function (f) { return runner(f, fail); };
      if (k === 'withFailureHandler') return function (f) { return runner(ok, f); };
      if (k === 'withUserObject') return function () { return runner(ok, fail); };
      return function () { var a = [].slice.call(arguments); window.__calls.push([k, a]);
        setTimeout(function () { var fn = API[k]; var r = fn ? fn.apply(null, a) : null; try { ok && ok(r); } catch (e) {} }, 600); };
    } });
  }
  window.google = { script: { run: runner(null, null) } };
})();</script>"""
STATE = {'variant': 'slim', 'delay': 3000}

def user_page(qs):
    q = urllib.parse.parse_qs(qs)
    teacher = q.get('t', [''])[0] == '1' or q.get('mode', [''])[0] == 'teacher'
    h = PAGES[STATE['variant']].replace('__INIT_MODE__', 'teacher' if teacher else 'student', 1)   # doGet 과 같은 치환
    h = h.replace('<head>', '<head>' + STUB, 1).replace(GH, LOCAL_GH)
    return h.replace("var TOP = 'https://kkkss9487-cmyk.github.io';", "var TOP = 'http://localhost:8001';")

def top_index():
    s = INDEX.read_text(encoding='utf-8')
    s = re.sub(r"var GAS_URL = '[^']+';", "var GAS_URL = 'http://127.0.0.1:8002/exec';", s)
    old = r"var FRAME_ORIGIN = /^https:\/\/[a-z0-9-]+[.-]script\.googleusercontent\.com$/;"
    assert old in s
    return s.replace(old, r"var FRAME_ORIGIN = /^http:\/\/127\.0\.0\.1:8003$/;")

class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, body, ct='text/html; charset=utf-8'):
        b = body.encode('utf-8'); self.send_response(200); self.send_header('Content-Type', ct); self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        port = self.server.server_address[1]; u = urllib.parse.urlparse(self.path); qs = ('?' + u.query) if u.query else ''
        if port == 8001 and u.path in ('/', '/index.html'): return self.send(top_index())
        if port == 8002 and u.path == '/exec':
            return self.send('<!DOCTYPE html><html><body style="margin:0"><table style="width:100%;height:100vh;border-collapse:collapse"><tr><td></td></tr>'
                             '<tr style="height:100%"><td style="padding:0"><iframe src="http://127.0.0.1:8003/sandbox' + qs + '" style="border:0;width:100%;height:100vh;display:block"></iframe></td></tr></table></body></html>')
        if port == 8003 and u.path == '/sandbox':
            return self.send('<!DOCTYPE html><html><body style="margin:0"><iframe src="/user' + qs + '" style="border:0;width:100%;height:100vh;display:block"></iframe></body></html>')
        if port == 8003 and u.path == '/user':
            time.sleep(STATE['delay'] / 1000); return self.send(user_page(u.query))
        if port == 8003 and u.path == '/direct':
            return self.send(user_page(u.query))
        self.send_error(404)
class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True
class Static(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):   # CSS 안 github.io 주소도 검수용 로컬 주소로
        if self.path.split('?')[0].endswith('.css'):
            f = REPO.parent / self.path.split('?')[0].lstrip('/')
            if f.is_file():
                b = f.read_text(encoding='utf-8').replace(GH, LOCAL_GH).encode('utf-8')
                self.send_response(200); self.send_header('Content-Type', 'text/css; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        return super().do_GET()
for host, port, h in (('localhost', 8001, H), ('127.0.0.1', 8002, H), ('127.0.0.1', 8003, H), ('localhost', 8010, functools.partial(Static, directory=str(REPO.parent)))):
    srv = TS((host, port), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
if REPO.name != 'pfmath': sys.exit('pfmath 폴더 이름이 pfmath 여야 /pfmath/ 주소로 열립니다')

results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond))); print(('  OK  ' if cond else '  FAIL') + ' ' + name + ('  · ' + str(detail) if detail else ''), flush=True)
def wait_for(fn, timeout=10, step=0.05):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = fn()
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
def top(page):
    return page.evaluate("""() => { const v = id => { const e = document.getElementById(id); return !e.hidden && !e.classList.contains('is-out'); };
      return { splash: v('pf-splash'), login: v('pf-login'), msg: document.getElementById('pf-msg').textContent, name: document.getElementById('pf-name').value,
               theme: document.documentElement.getAttribute('data-theme'),
               ls: { bridge: localStorage.getItem('pf.bridge'), remember: localStorage.getItem('pf.remember'), theme: localStorage.getItem('pf.theme'), lastName: localStorage.getItem('pf.lastName') } }; }""")
def uf(page, timeout=10):
    def f():
        for fr in page.frames:
            if ':8003/user' in fr.url and fr.evaluate('document.readyState') == 'complete' and fr.evaluate('!!document.getElementById("btnGo")'): return fr
    return wait_for(f, timeout)
def visit(page, qs=''):
    t0 = time.time(); page.goto('http://localhost:8001/' + qs, wait_until='commit'); page.wait_for_function("!!document.getElementById('pf-splash')"); return t0
SHOWN = "id => getComputedStyle(document.getElementById(id)).display !== 'none'"

with sync_playwright() as p:
    br = p.chromium.launch(channel='chrome', headless=True)
    mob = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=1, locale='ko-KR', reduced_motion='reduce')

    print('R1 원본 vs 결과: 같은 화면인지 (서버 화면 단독)')
    shots = {}
    for v in ('orig', 'slim'):
        STATE['variant'] = v
        ctx = br.new_context(**mob); pg = ctx.new_page()
        pg.clock.set_fixed_time('2026-12-19T09:00:00+09:00')
        pg.goto('http://127.0.0.1:8003/direct', wait_until='networkidle'); time.sleep(0.4)
        pg.screenshot(path=str(OUT / ('r1_%s_login.png' % v)), animations='disabled')
        pg.evaluate("document.getElementById('lgMode').click()"); time.sleep(1.0)
        pg.screenshot(path=str(OUT / ('r1_%s_dark.png' % v)), animations='disabled')
        pg.evaluate("""() => { document.documentElement.setAttribute('data-pf-season','winter'); const d = document.createElement('div'); d.className = 'hero'; d.id='__h';
                    d.style.cssText = 'height:180px;margin:0'; d.textContent = 'hero'; document.body.prepend(d); window.scrollTo(0,0); }""")
        pg.wait_for_load_state('networkidle'); time.sleep(0.5)
        pg.locator('#__h').screenshot(path=str(OUT / ('r1_%s_hero.png' % v)), animations='disabled')
        bg = pg.evaluate("getComputedStyle(document.getElementById('__h')).backgroundImage.slice(-60)")
        shots[v] = bg; ctx.close()
    for k in ('login', 'dark', 'hero'):
        a = Image.open(OUT / ('r1_orig_%s.png' % k)).convert('RGB'); b = Image.open(OUT / ('r1_slim_%s.png' % k)).convert('RGB')
        d = ImageChops.difference(a, b).getbbox() if a.size == b.size else 'size'
        check('R1 %s 화면 픽셀 동일' % k, d is None, d)
    check('R1 결과 화면 계절 배경이 github.io 파일에서 옴', 'hero/winter.webp' in shots['slim'], shots['slim'])

    print('R0 지금 배포된 실행코드(연결부 없음)에서 새 index.html')
    STATE['variant'] = 'orig'; STATE['delay'] = 3000
    ctx = br.new_context(**mob); page = ctx.new_page()
    t0 = visit(page); check('R0 첫 화면 브랜드 스플래시', top(page)['splash'], '%.2fs' % (time.time() - t0))
    ok = wait_for(lambda: not top(page)['splash'], 12)
    check('R0 로딩 끝나면 원래 로그인 화면 공개, 연결 표시 없음', ok and top(page)['ls']['bridge'] is None, '%.2fs' % (time.time() - t0))
    page.evaluate("""() => { const f = document.createElement('iframe'); f.src = 'http://127.0.0.1:8003/direct'; f.style.display = 'none'; document.body.appendChild(f);
      window.postMessage({pf:1,type:'hello',bridge:1,screen:'app',remembered:true,theme:'dark'}, '*'); }""")
    time.sleep(1.5)
    check('R0 바깥 창·같은 페이지의 가짜 신호 무시', top(page)['ls']['bridge'] is None and top(page)['ls']['theme'] is None)
    ctx.close()

    print('R2~ 실제 화면 코드 + 즉시 로그인')
    STATE['variant'] = 'slim'; STATE['delay'] = 3000
    ctx = br.new_context(**mob); page = ctx.new_page()
    visit(page); check('R2 첫 접속 스플래시', top(page)['splash'])
    ok = wait_for(lambda: not top(page)['splash'], 12)
    check('R2 서버 화면 신호 → 공개, 연결 표시 저장', ok and top(page)['ls']['bridge'] == '1')

    t0 = visit(page); st = top(page)
    check('R3 두 번째 접속 즉시 로그인 화면', st['login'] and not st['splash'], '%.2fs' % (time.time() - t0))
    page.fill('#pf-name', '박검수'); page.fill('#pf-pw', '1234'); page.click('#pf-go')
    ok = wait_for(lambda: not top(page)['login'], 12)
    f = uf(page)
    calls = f.evaluate("JSON.stringify(window.__calls.filter(c => c[0] === 'apiStudentLogin'))")
    check('R3 진짜 doLogin → apiStudentLogin(이름, 비밀번호)', ok and '박검수' in calls and '1234' in calls, calls)
    ok = wait_for(lambda: f.evaluate(SHOWN, 'appBox'), 5)
    check('R3 마이페이지 화면(appBox)으로 전환', ok)
    check('R3 마지막 이름 기억(pf.lastName)', wait_for(lambda: top(page)['ls']['lastName'] == '박검수', 3))
    check('R3 자동 기억 아님', top(page)['ls']['remember'] is None)

    f.evaluate('doLogout()')
    visit(page); check('R4 다음 접속 이름 미리 채움', top(page)['name'] == '박검수', top(page)['name'])
    wait_for(lambda: uf(page, 0.2), 8); time.sleep(0.6)
    page.fill('#pf-pw', '0000'); page.click('#pf-go')
    wait_for(lambda: not top(page)['login'], 5); f = uf(page)
    ok = wait_for(lambda: '맞지 않' in f.evaluate("document.getElementById('loginMsg').textContent"), 4)
    check('R4 틀린 비밀번호 안내는 원래 화면이 표시', ok)

    visit(page); page.fill('#pf-pw', '1234'); page.check('#pf-remember'); page.click('#pf-go')
    ok = wait_for(lambda: top(page)['ls']['remember'] == '1', 12); f = uf(page)
    saved = f.evaluate("localStorage.getItem('PF_AUTO_LOGIN_V3')") or ''
    check('R5 자동 기억 저장(원래 키 PF_AUTO_LOGIN_V3) → 첫 화면도 기억', ok and '박검수' in saved)
    seen = []
    t0 = visit(page); st = top(page)
    check('R5 다음 접속은 스플래시', st['splash'] and not st['login'])
    wait_for(lambda: seen.append(top(page)['msg']) or '자동 로그인' in top(page)['msg'], 8)
    check('R5 자동 로그인 중 안내', any('자동 로그인' in m for m in seen), seen[-1] if seen else '')
    ok = wait_for(lambda: not top(page)['splash'], 12); f = uf(page)
    check('R5 자동 로그인 끝나면 마이페이지로 공개', ok and f.evaluate(SHOWN, 'appBox'), '%.2fs' % (time.time() - t0))
    f.evaluate('doLogout()')
    check('R5 로그아웃 → 자동 기억 표시 해제', wait_for(lambda: top(page)['ls']['remember'] is None, 3))

    visit(page, '?t=1'); st = top(page)
    check('R6 ?t=1 은 즉시 로그인 화면 안 씀', st['splash'] and not st['login'])
    wait_for(lambda: not top(page)['splash'], 12); f = uf(page)
    check('R6 원래 화면 선생님 모드', f.evaluate("MODE") == 'teacher' and 'on' in f.evaluate("document.getElementById('tabModeTch').className"))

    visit(page); page.click('#pf-tab-teacher')
    check('R7 선생님 탭 → 안내 스플래시', '선생님' in top(page)['msg'])
    wait_for(lambda: not top(page)['splash'], 12); f = uf(page)
    check('R7 원래 화면이 선생님 로그인으로 바뀜', wait_for(lambda: f.evaluate('MODE') == 'teacher', 3))

    f.evaluate("setLoginMode('student')"); f.evaluate("document.getElementById('lgMode').click()")
    check('R8 원래 화면 밤 전환 → 첫 화면 기억', wait_for(lambda: top(page)['ls']['theme'] == 'dark', 3))
    visit(page); check('R8 다음 접속 첫 화면 밤 색', top(page)['theme'] == 'dark')
    page.screenshot(path=str(OUT / 'r8_instant_dark.png'))
    page.click('#pf-theme')
    wait_for(lambda: not top(page)['login'] or uf(page, 0.2), 8); f = uf(page)
    ok = wait_for(lambda: not f.evaluate("document.body.classList.contains('pf-dark')"), 6)
    check('R8 첫 화면에서 낮으로 바꾸면 원래 화면도 낮', ok)
    print('R9 비상: 연결부를 뺀 실행코드로 되돌린 경우')
    STATE['variant'] = 'orig'
    t0 = visit(page); check('R9 (기억된 표시로) 즉시 로그인 화면', top(page)['login'])
    ok = wait_for(lambda: not top(page)['login'], 14)
    check('R9 신호가 없으면 원래 화면으로 자동 복귀 + 표시 해제', ok and top(page)['ls']['bridge'] is None, '%.2fs' % (time.time() - t0))
    ctx.close(); br.close()

bad = [r for r in results if not r[1]]
print('\n합계: %d개 중 %d개 통과' % (len(results), len(results) - len(bad)))
sys.exit(1 if bad else 0)
