// Sunset Cup Soccer — headless screenshot capture.
// Serves game/ on localhost, drives chrome-headless-shell over CDP, waits
// for window.__shotReady, captures 1280x720 JPEG quality 85.
// Usage: node tools/shots.mjs [shot...]  (default: all four)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME_DIR = path.join(ROOT, 'game');
const SHOTS_DIR = path.join(ROOT, 'screenshots');
const CHROME = path.join(process.env.HOME, 'workspace/makefun/browsers/chrome-headless-shell-linux64/chrome-headless-shell');
const ALL = [
  ['start', '1-start.jpg'],
  ['play', '2-play.jpg'],
  ['goal', '3-goal.jpg'],
  ['end', '4-end.jpg'],
];
const WANTED = process.argv.slice(2);
const JOBS = ALL.filter(([name]) => WANTED.length === 0 || WANTED.includes(name));

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const fp = path.join(GAME_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!fp.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
      fs.readFile(fp, (err, data) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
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
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  close() { try { this.ws.close(); } catch { /* already closed */ } }
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const { server, port } = await serve();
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
  const portMatch = debugUrl.match(/:(\d+)\//);
  const devPort = portMatch ? portMatch[1] : '9222';
  const targets = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page');
  if (!pageTarget) { console.error('no page target'); process.exit(1); }
  const page = new CDP(pageTarget.webSocketDebuggerUrl);
  await page.connect();
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  for (const [shot, file] of JOBS) {
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html?shot=${shot}&seed=7` });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      await sleep(100);
      try { ready = await page.eval('window.__shotReady === true'); } catch { /* page still loading */ }
      if (ready) break;
    }
    if (!ready) { console.error(shot + ': NOT READY'); continue; }
    const shot2 = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    fs.writeFileSync(path.join(SHOTS_DIR, file), Buffer.from(shot2.data, 'base64'));
    console.log(file + ': ' + fs.statSync(path.join(SHOTS_DIR, file)).size + ' bytes');
  }
  page.close();
  browser.close();
  chrome.kill();
  server.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
