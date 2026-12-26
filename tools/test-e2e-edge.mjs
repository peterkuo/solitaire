// Gate 6: Real Headless Microsoft Edge CDP Dual-Viewport E2E Verification
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, join } from 'node:path';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAllowedPreviewFile } from './preview.mjs';

const EDGE_PATHS = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
const BROWSER = EDGE_PATHS.find(p => existsSync(p));
if (!BROWSER) throw new Error('No Chromium/Edge binary found for E2E.');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml'
};

function startStaticServer(rootDir) {
  const server = createServer(async (req, res) => {
    const p = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = p === '/' ? 'index.html' : p.slice(1);
    if (isAllowedPreviewFile(file)) {
      try {
        const data = await readFile(join(rootDir, file));
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(data);
        return;
      } catch { /* fallthrough */ }
    }
    res.writeHead(404).end();
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('Eval error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result?.value;
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const rootDir = resolve('.');
const { server, url } = await startStaticServer(rootDir);
const userData = mkdtempSync(join(tmpdir(), 'solitaire-edge-'));
const debugPort = 9322 + Math.floor(Math.random() * 400);
const proc = spawn(BROWSER, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${userData}`,
  'about:blank'
], { stdio: 'ignore' });

async function getJSON(u) {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(u); if (r.ok) return r.json(); } catch { /* retry */ }
    await wait(150);
  }
  throw new Error('CDP endpoint timeout: ' + u);
}

async function openTab(targetUrl) {
  const res = await fetch(`http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(targetUrl)}`, { method: 'PUT' });
  const info = await res.json();
  const c = new CDPClient(info.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Runtime.enable');
  await c.send('Page.enable');
  await c.send('Network.enable');
  return { client: c, id: info.id };
}

try {
  await getJSON(`http://127.0.0.1:${debugPort}/json/version`);
  const errors = [];

  function watchErrors(client, label) {
    client.ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') {
        errors.push(`[${label}] exception: ${m.params?.exceptionDetails?.text}`);
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') {
        errors.push(`[${label}] console.error: ${JSON.stringify(m.params.args)}`);
      }
    });
  }

  // ---- 1. Desktop 1280x800 dual-pane ----
  const desk = await openTab(url + '?lang=zh-TW');
  watchErrors(desk.client, 'desktop');
  await desk.client.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await wait(800);

  const dInfo = await desk.client.eval(`({
    lang: document.documentElement.lang,
    version: document.getElementById('version')?.textContent,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    hasSide: getComputedStyle(document.querySelector('.pane-side')).display !== 'none',
    mobileTabsHidden: getComputedStyle(document.querySelector('.mobile-tabs')).display === 'none',
    cardSvgs: document.querySelectorAll('#tableauGrid svg.pcard-svg').length,
    undoText: document.getElementById('undoBtn')?.textContent,
    fwdText: document.getElementById('redoBtn')?.textContent,
    moreAppsHref: document.getElementById('moreAppsLink')?.getAttribute('href'),
    state: window.SolitaireApp?.getState()
  })`);
  assert.equal(dInfo.lang, 'zh-TW');
  assert.match(dInfo.version, /^v\d{3,} by TaiOne$/);
  assert.equal(dInfo.overflow, false, 'Desktop horizontal overflow!');
  assert.equal(dInfo.hasSide, true, 'Desktop dual-pane missing!');
  assert.equal(dInfo.mobileTabsHidden, true, 'Mobile tabs must be hidden on desktop!');
  assert.equal(dInfo.cardSvgs, 28, 'Initial Klondike tableau must render 28 cards');
  assert.match(dInfo.undoText, /悔棋/);
  assert.match(dInfo.fwdText, /前進/);
  assert.doesNotMatch(dInfo.fwdText, /重做/);
  assert.equal(dInfo.moreAppsHref, 'https://peterkuo.github.io/webApps/');

  // Stock draw via click, undo -> forward symmetry
  await desk.client.eval(`document.getElementById('stockPile').click()`);
  await wait(150);
  assert.equal(await desk.client.eval(`window.SolitaireApp.getState().moves`), 1);
  await desk.client.eval(`document.getElementById('undoBtn').click()`);
  await wait(100);
  assert.equal(await desk.client.eval(`window.SolitaireApp.getState().moves`), 0);
  await desk.client.eval(`document.getElementById('redoBtn').click()`);
  await wait(100);
  assert.equal(await desk.client.eval(`window.SolitaireApp.getState().moves`), 1);

  // New Deal Undo Protection (R099): clicking New with active progress shows restore action toast
  const prevSeed = await desk.client.eval(`window.SolitaireApp.getState().seed`);
  await desk.client.eval(`document.getElementById('newRoundBtn').click()`);
  await wait(150);
  assert.equal(await desk.client.eval(`document.querySelector('#appToast .toast-action-btn') !== null`), true, 'New deal must offer restore toast button');
  await desk.client.eval(`document.querySelector('#appToast .toast-action-btn').click()`);
  await wait(150);
  assert.equal(await desk.client.eval(`window.SolitaireApp.getState().moves`), 1, 'Restore previous deal must recover moves');
  assert.equal(await desk.client.eval(`window.SolitaireApp.getState().seed`), prevSeed, 'Restore previous deal must recover seed');

  // Enable Eval ("◎ 評估") and verify top-3 recommendations + solver toggle
  await desk.client.eval(`document.getElementById('evalToggleBtn').click()`);
  await wait(250);
  const evalTxt = await desk.client.eval(`document.getElementById('evalBody').textContent`);
  assert.ok(evalTxt.length > 12, 'Eval panel should populate');
  assert.ok(await desk.client.eval(`document.querySelectorAll('#evalBody .eval-move-item').length >= 1`), 'Eval must show recommendation buttons');

  // Share Dialog QR <svg> check
  await desk.client.eval(`document.getElementById('shareBtn').click()`);
  await wait(250);
  const qrCheck = await desk.client.eval(`(() => {
    const svg = document.querySelector('#shareQrBox svg');
    if (!svg) return { ok: false };
    const r = svg.getBoundingClientRect();
    return { ok: r.width >= 100 && r.height >= 100 && !!svg.querySelector('path'), w: r.width, h: r.height };
  })()`);
  assert.equal(qrCheck.ok, true, 'QR <svg> must render visibly in Share dialog');
  await desk.client.eval(`document.getElementById('shareDialog').close()`);

  // Load pz10-grand-finale, verify Auto Complete button appears and wins all 52 cards!
  await desk.client.eval(`window.SolitaireApp.loadPuzzle('pz10-grand-finale')`);
  await wait(250);
  const canAuto = await desk.client.eval(`!document.getElementById('autoCompleteBtn').hidden`);
  assert.equal(canAuto, true, 'Auto Complete button must appear when all hidden cards are cleared');
  await desk.client.eval(`document.getElementById('autoCompleteBtn').click()`);
  await wait(1500);
  const wonState = await desk.client.eval(`window.SolitaireApp.getState()`);
  assert.equal(wonState.won, true, 'Auto Complete must finish pz10-grand-finale');
  assert.equal(wonState.foundationCount, 52);
  assert.equal(await desk.client.eval(`!document.getElementById('roundResult').hidden`), true);

  // Test Record Export -> Paste Import roundtrip via #ioDialog
  await desk.client.eval(`document.getElementById('ioBtn').click()`);
  await wait(150);
  const recTxt = await desk.client.eval(`document.getElementById('ioTextarea').value`);
  assert.match(recTxt, /^SOLITAIRE-RECORD v1/);
  await desk.client.eval(`document.getElementById('ioImportBtn').click()`);
  await wait(200);
  assert.equal(await desk.client.eval(`window.SolitaireApp.getState().won`), true);

  // Test deep-link #daily=20261225
  const dl = await openTab(url + '?lang=zh-TW#daily=20261225&r=d3.w.s.u');
  watchErrors(dl.client, 'deeplink');
  await wait(450);
  const dlState = await dl.client.eval(`window.SolitaireApp.getState()`);
  assert.equal(dlState.dailyKey, '20261225');
  assert.equal(dlState.rules.drawCount, 3);

  // ---- 2. Mobile 390x844 full-viewport 7 columns + 3 tabs + 0px horizontal overflow ----
  const mob = await openTab(url + '?lang=zh-TW');
  watchErrors(mob.client, 'mobile');
  await mob.client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await wait(700);

  const mInfo = await mob.client.eval(`({
    overflowTable: document.documentElement.scrollWidth - window.innerWidth,
    topbarHeight: Math.round(document.querySelector('.topbar').getBoundingClientRect().height),
    colCount: document.querySelectorAll('#tableauGrid .tableau-col').length,
    colWidths: [...document.querySelectorAll('#tableauGrid .tableau-col')].map(el => Math.round(el.getBoundingClientRect().width)),
    tabCount: document.querySelectorAll('.mobile-tabs .tab-btn').length,
    hasMobileRedo: getComputedStyle(document.getElementById('tableRedoBtn')).display !== 'none'
  })`);
  assert.equal(mInfo.colCount, 7);
  assert.equal(mInfo.tabCount, 3);
  assert.equal(mInfo.hasMobileRedo, true, 'Mobile table bar must show Forward button');
  assert.ok(mInfo.topbarHeight <= 58, `Mobile topbar must stay single-row (got ${mInfo.topbarHeight}px)`);
  assert.ok(mInfo.overflowTable <= 0, `Mobile table overflow: ${mInfo.overflowTable}px`);
  assert.ok(mInfo.colWidths.every(w => w >= 42), `Mobile columns too narrow: ${mInfo.colWidths.join(',')}`);

  // Switch Record -> Eval -> Table preserving moves
  await mob.client.eval(`document.getElementById('stockPile').click()`);
  await wait(120);
  await mob.client.eval(`document.getElementById('tabRecord').click()`);
  await wait(150);
  assert.ok((await mob.client.eval(`document.documentElement.scrollWidth - window.innerWidth`)) <= 0, 'Mobile record tab overflow');
  await mob.client.eval(`document.getElementById('tabEval').click()`);
  await wait(150);
  assert.ok((await mob.client.eval(`document.documentElement.scrollWidth - window.innerWidth`)) <= 0, 'Mobile eval tab overflow');
  await mob.client.eval(`document.getElementById('tabTable').click()`);
  await wait(150);
  assert.equal(await mob.client.eval(`window.SolitaireApp.getState().moves`), 1, 'Tab switch must preserve game state');

  // Verify standalone offline.html via file://
  const offUrl = 'file:///' + join(rootDir, 'offline.html').replaceAll('\\', '/');
  const off = await openTab(offUrl);
  watchErrors(off.client, 'offline');
  await wait(500);
  assert.equal(await off.client.eval(`document.querySelectorAll('#tableauGrid svg.pcard-svg').length`), 28);
  assert.equal(await off.client.eval(`document.getElementById('moreAppsLink')?.getAttribute('href')`), 'https://peterkuo.github.io/webApps/');

  assert.equal(errors.length, 0, 'Browser errors:\n' + errors.join('\n'));
  console.log(`PASS e2e-edge: desktop(1280x800)=0px, mobile(390x844)=${mInfo.overflowTable}px (7cols=${mInfo.colWidths[0]}px, 3tabs), auto-complete=52/52, qr-svg=${qrCheck.w}x${qrCheck.h}, undo/fwd/io/deeplink=OK, offline-file=OK, errors=0`);
  desk.client.close(); dl.client.close(); mob.client.close(); off.client.close();
} finally {
  try { proc.kill('SIGKILL'); } catch { /* ignore */ }
  server.close();
  await wait(250);
  try { rmSync(userData, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exit(process.exitCode || 0);
}
