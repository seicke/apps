// The map in a real browser (headless Chrome): placement on phone and laptop screens, theme, links, fallback.
// Skipped when no Chrome is found (set CHROME to its path).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromePath, openChrome } from '../scripts/chrome.mjs';
import { DATE } from '../site/lichterfahrt-petershagen-2026/stops.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const skip = chromePath ? false : 'kein Chrome gefunden (CHROME setzen)';
let server, chrome, base;

before(async () => {
  if (skip) return;
  const out = mkdtempSync(join(tmpdir(), 'apps-layout-'));
  const res = spawnSync('node', ['scripts/build.mjs', '--out', out], { cwd: root, env: { ...process.env, CI: 'true', LEGAL_EMAIL: 'test@example.org', TODAY: DATE }, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const port = 45000 + Math.floor(Math.random() * 1000);
  server = spawn('node', ['scripts/serve.mjs', '--root', out, '--port', String(port)], { cwd: root });
  await new Promise((resolve) => server.stdout.once('data', resolve));
  base = `http://localhost:${port}/apps/lichterfahrt-petershagen-2026/`;
  chrome = await openChrome();
});
after(async () => { await chrome?.close(); server?.kill(); });

// Waits until the stations (or the fallback list) are there, then a little longer for the layout to settle
const READY = `new Promise((r) => { const t0 = Date.now(); (function poll() {
  if (document.querySelectorAll('.stop').length === 11 || document.querySelector('.fallback') || Date.now() - t0 > 20000) setTimeout(r, 1000, true);
  else setTimeout(poll, 100); })(); })`;

// Records, in the first frame after the markers appear, how many names are shown, and the theme set before any module ran
const PROBE = `window.__first = null;
addEventListener('DOMContentLoaded', () => { window.__themeAtDom = document.documentElement.dataset.theme; });
new MutationObserver((m, o) => { if (document.querySelector('.stop')) { o.disconnect(); requestAnimationFrame(() => { window.__first = document.querySelectorAll('.stop:not(.short)').length; }); } })
  .observe(document, { childList: true, subtree: true });`;

const LAYOUT = `(() => {
  const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const blocks = ['.cal-sheet', '.controls', '.bottom'].map((s) => document.querySelector(s).getBoundingClientRect());
  const stops = [...document.querySelectorAll('.stop')];
  const id = (s) => s.querySelector('.num').textContent || 'S';
  return {
    covered: stops.filter((s) => blocks.some((b) => hit(s.querySelector('.num').getBoundingClientRect(), b))).map(id),
    offscreen: stops.filter((s) => { const r = s.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight; }).map(id),
    first: window.__first,
    names: document.querySelectorAll('.stop:not(.short)').length,
  };
})()`;

for (const [width, height] of [[390, 844], [375, 667], [844, 390], [1440, 900]]) {
  test(`layout ${width}×${height}: every station visible, none under the calendar sheet, buttons or footer, no name flashing up`, { skip }, async () => {
    const page = await chrome.page(base, { width, height, preload: PROBE });
    try {
      await page.eval(READY);
      const r = await page.eval(LAYOUT);
      assert.deepEqual(r.covered, [], 'covered');
      assert.deepEqual(r.offscreen, [], 'off screen');
      assert.equal(r.first, r.names, 'names in the first frame');
    } finally { await page.close(); }
  });
}

test('dark system setting: dark from the first frame, before the map code has loaded', { skip }, async () => {
  const page = await chrome.page(base, { width: 390, height: 844, dark: true, preload: PROBE });
  try {
    await page.eval(READY);
    assert.equal(await page.eval('window.__themeAtDom'), 'dark');
  } finally { await page.close(); }
});

test('iPhone: stations open Apple Maps, and the screen reader says so', { skip }, async () => {
  const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const page = await chrome.page(base, { width: 390, height: 844, userAgent, touch: true });
  try {
    await page.eval(READY);
    const s3 = await page.eval(`(() => { const a = [...document.querySelectorAll('.stop')].find((s) => s.querySelector('.num').textContent === '3'); return { host: new URL(a.href).host, label: a.getAttribute('aria-label') }; })()`);
    assert.equal(s3.host, 'maps.apple.com');
    assert.match(s3.label, /Route in Apple Karten$/);
  } finally { await page.close(); }
});

test('no WebGL: station list with "Uhr" and the finish time, no dead buttons, dark when the system is dark', { skip }, async () => {
  const preload = `const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : get.call(this, t, ...a); };`;
  const page = await chrome.page(base, { width: 390, height: 844, dark: true, preload });
  try {
    await page.eval(READY);
    const r = await page.eval(`({ text: document.querySelector('.fallback')?.innerText ?? '', controlsHidden: getComputedStyle(document.querySelector('.controls')).display === 'none', theme: document.documentElement.dataset.theme })`);
    assert.match(r.text, /17:00 \/ 19:32 Uhr/);
    assert.match(r.text, /17:37 Uhr/);
    assert.equal(r.controlsHidden, true);
    assert.equal(r.theme, 'dark');
  } finally { await page.close(); }
});

test('own position: not asked for on opening, only after a tap on the button, then shown', { skip }, async () => {
  const preload = `window.__asked = 0;
navigator.geolocation.watchPosition = (ok) => { window.__asked++; setTimeout(() => ok({ coords: { longitude: 8.93, latitude: 52.389 } }), 50); return 1; };`;
  const page = await chrome.page(base, { width: 390, height: 844, preload });
  try {
    await page.eval(READY);
    assert.equal(await page.eval('window.__asked'), 0, 'asked on opening');
    await page.eval(`document.querySelector('.locate').click()`);
    await page.eval('new Promise((r) => setTimeout(r, 1000))');
    const r = await page.eval(`({ asked: window.__asked, dot: !!document.querySelector('.me'), label: document.querySelector('.locate').getAttribute('aria-label') })`);
    assert.deepEqual(r, { asked: 1, dot: true, label: 'Zu meinem Standort' });
  } finally { await page.close(); }
});

test('time of day 18:50: stations 1 to 6 greyed out, 8 next, two direction arrows', { skip }, async () => {
  const preload = `Date.now = () => Date.parse('${DATE}T18:50:00+01:00');`;
  const page = await chrome.page(base, { width: 390, height: 844, preload });
  try {
    await page.eval(READY);
    const r = await page.eval(`(() => {
      const id = (s) => s.querySelector('.num').textContent || 'S';
      return {
        passed: [...document.querySelectorAll('.stop.passed')].map(id),
        next: [...document.querySelectorAll('.stop.next')].map(id),
        label: document.querySelector('.stop.next').getAttribute('aria-label'),
        arrows: document.querySelectorAll('.arrow').length,
      };
    })()`);
    assert.deepEqual(r.passed, ['1', '2', '3', '4', '5', '6']);
    assert.deepEqual(r.next, ['8']);
    assert.match(r.label, /^Als Nächstes: 8 Altstadt Petershagen/);
    assert.equal(r.arrows, 2);
  } finally { await page.close(); }
});
