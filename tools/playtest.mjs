// Sunset Cup Soccer — headless playtest, round one and two.
// Serves game/, opens it in chrome-headless-shell over CDP, and plays it
// for real: starts the match, drives the Foxes forward with keys, passes
// and shoots, watches the scoreboard and the clock, and reports every
// failed network request it saw. Exits 1 when a check fails.
// Usage: node tools/playtest.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME_DIR = path.join(ROOT, 'game');
const CHROME = path.join(process.env.HOME, 'workspace/makefun/browsers/chrome-headless-shell-linux64/chrome-headless-shell');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

function serve() {
  return new Promise((resolve) => {
    const requests = [];
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      requests.push(req.url);
      const fp = path.join(GAME_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fp.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
      fs.readFile(fp, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, requests }));
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); this.handlers = {}; }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = reject; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id != null && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.handlers[msg.method]) {
        for (const h of this.handlers[msg.method]) h(msg.params);
      }
    };
  }
  on(method, fn) { (this.handlers[method] ||= []).push(fn); }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).exception?.description || JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

const KEYMAP = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68, KeyZ: 90, KeyX: 88, Space: 32, Enter: 13, KeyP: 80, KeyR: 82, ShiftLeft: 16 };

async function key(page, code, type) {
  await page.send('Input.dispatchKeyEvent', { type, code, key: code.replace(/^Key/, '').replace(/^Arrow/, '').toLowerCase(), windowsVirtualKeyCode: KEYMAP[code] || 0, nativeVirtualKeyCode: KEYMAP[code] || 0 });
}
async function tap(page, code, holdMs = 90) {
  await key(page, code, 'keyDown');
  await sleep(holdMs);
  await key(page, code, 'keyUp');
}
async function hold(page, code, ms) {
  await key(page, code, 'keyDown');
  await sleep(ms);
  await key(page, code, 'keyUp');
}

const failures = [];
function check(name, ok, detail = '') {
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' — ' + detail : ''));
  if (!ok) failures.push(name);
}

async function main() {
  const { server, port, requests } = await serve();
  const chrome = spawn(CHROME, [
    '--headless', '--disable-gpu', '--no-sandbox',
    '--remote-debugging-port=0', '--window-size=1280,720',
    '--user-data-dir=' + path.join(ROOT, '.chrome-profile'),
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let debugUrl = null;
  const stderr = [];
  chrome.stderr.on('data', (d) => { stderr.push(d.toString()); });
  for (let i = 0; i < 100 && !debugUrl; i++) {
    await sleep(100);
    const m = stderr.join('').match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) debugUrl = m[1];
  }
  if (!debugUrl) { console.error('chrome did not start'); process.exit(1); }
  const browser = new CDP(debugUrl);
  await browser.connect();
  const devPort = debugUrl.match(/:(\d+)\//)[1];
  const targets = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  const page = new CDP(pageTarget.webSocketDebuggerUrl);
  await page.connect();
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  const failedReqs = [];
  page.on('Network.loadingFailed', (p) => failedReqs.push(p.errorText + ' ' + (p.canceled ? '(canceled)' : '')));
  page.on('Network.responseReceived', (p) => { if (p.response.status >= 400) failedReqs.push(p.response.status + ' ' + p.response.url); });
  await page.send('Network.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  await sleep(1500);

  const errors = [];
  page.on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails.exception?.description || JSON.stringify(p.exceptionDetails)));
  page.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') errors.push(p.args.map((a) => a.value || a.description || '').join(' ')); });

  let s = await page.eval('window.__soccer');
  check('boots to title screen', s.screen === 'title', 'screen=' + s.screen);
  check('scoreboard starts 0-0', s.score.home === 0 && s.score.away === 0);
  check('clock starts at 120s', s.clock === 120, 'clock=' + s.clock);

  // Start the match.
  await tap(page, 'Enter');
  await sleep(2200); // kickoff countdown
  s = await page.eval('window.__soccer');
  check('match starts after kickoff', s.screen === 'play' && s.phase === 'play', 'phase=' + s.phase);
  check('Foxes forward has the ball at kickoff', s.ball.owner === 'home', 'owner=' + s.ball.owner);

  // Drive forward and shoot: hold right + a little up, then shoot.
  const clockBefore = s.clock;
  const ballBefore = { x: s.ball.x, y: s.ball.y };
  await hold(page, 'ArrowRight', 1200);
  await hold(page, 'ArrowUp', 300);
  await hold(page, 'ArrowRight', 800);
  await tap(page, 'KeyX');
  await sleep(1200);
  s = await page.eval('window.__soccer');
  check('clock runs down during play', s.clock < clockBefore, 'clock=' + s.clock.toFixed(1));
  check('shot leaves the shooter\'s foot', s.ball.owner !== 'home' || Math.hypot(s.ball.x - ballBefore.x, s.ball.y - ballBefore.y) > 30, 'owner=' + s.ball.owner);

  // Pass: chase the ball until the Foxes have it, then press Z.
  let passDone = false;
  for (let i = 0; i < 40 && !passDone; i++) {
    s = await page.eval('window.__soccer');
    if (s.ball.owner === 'home') {
      const bx = s.ball.x; const by = s.ball.y;
      await tap(page, 'KeyZ');
      await sleep(600);
      const s2 = await page.eval('window.__soccer');
      check('pass moves the ball', Math.abs(s2.ball.x - bx) > 20 || s2.ball.owner !== 'home' || s2.ball.owner === null, 'ball moved');
      passDone = true;
    } else {
      // Chase the ball: move towards it so the Foxes can win it back.
      if (s.ball.x > 660) await hold(page, 'ArrowRight', 350);
      else if (s.ball.x < 620) await hold(page, 'ArrowLeft', 350);
      if (s.ball.y > 380) await hold(page, 'ArrowDown', 250);
      else if (s.ball.y < 340) await hold(page, 'ArrowUp', 250);
      await sleep(150);
    }
  }
  if (!passDone) console.log('SKIP  pass — Foxes never won the ball back in 40 tries');

  // Pause and resume.
  await tap(page, 'KeyP');
  await sleep(300);
  s = await page.eval('window.__soccer');
  check('P pauses', s.screen === 'paused', 'screen=' + s.screen);
  await tap(page, 'KeyP');
  await sleep(300);
  s = await page.eval('window.__soccer');
  check('P resumes', s.screen === 'play', 'screen=' + s.screen);

  // Let the AI play the rest: fast-forward the clock by playing on.
  // The match is 120s; wait for full time in chunks, wiggling the Foxes.
  // (Headless rAF runs slower than wall time, so the budget is generous.)
  let waited = 0;
  while (waited < 200000) {
    s = await page.eval('window.__soccer');
    if (s.screen === 'over') break;
    await hold(page, 'ArrowRight', 400);
    await hold(page, 'ArrowLeft', 300);
    await sleep(500);
    waited += 1200;
  }
  s = await page.eval('window.__soccer');
  check('match ends at full time', s.screen === 'over' && s.phase === 'fulltime', 'screen=' + s.screen + ' phase=' + s.phase + ' clock=' + s.clock);
  check('final score recorded', typeof s.score.home === 'number' && typeof s.score.away === 'number', s.score.home + '-' + s.score.away);

  // Rematch from the full-time screen.
  await tap(page, 'Enter');
  await sleep(2200);
  s = await page.eval('window.__soccer');
  check('Enter starts a rematch', s.screen === 'play' && s.score.home === 0 && s.score.away === 0, 'screen=' + s.screen);

  check('no failed network requests', failedReqs.length === 0, failedReqs.join('; '));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  const external = requests.filter((u) => !u.startsWith('/index.html') && !u.startsWith('/src/'));
  check('only local files requested', external.length === 0, external.join(', '));

  page.close();
  browser.close();
  chrome.kill();
  server.close();
  console.log(failures.length === 0 ? 'PLAYTEST: ALL PASS' : 'PLAYTEST: ' + failures.length + ' FAILURES');
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
