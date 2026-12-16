import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATE } from '../site/lichterfahrt-petershagen-2026/stops.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const build = (env) => {
  const out = mkdtempSync(join(tmpdir(), 'apps-build-'));
  const { LEGAL_EMAIL, ...rest } = process.env;
  // on the day of the drive, so the CI build contains the map
  const res = spawnSync('node', ['scripts/build.mjs', '--out', out], { cwd: root, env: { ...rest, TODAY: DATE, ...env }, encoding: 'utf8' });
  return { out, res };
};

test('build: CI build without LEGAL_EMAIL fails and names the variable', () => {
  const { res } = build({ CI: 'true' });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /LEGAL_EMAIL/);
});

test('build: e-mail address appears only reversed and Base64-encoded', () => {
  const { out, res } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  assert.equal(res.status, 0, res.stderr);
  const html = readFileSync(join(out, 'privacy/index.html'), 'utf8');
  assert.ok(!html.includes('test@example.org'));
  assert.ok(!html.includes('{{EMAIL}}'));
  assert.ok(html.includes(`data-m="${Buffer.from('gro.elpmaxe@tset').toString('base64')}"`));
  assert.ok(html.includes('test [at] example [dot] org'));
});

test('build: map libraries are copied next to the apps', () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  for (const f of ['maplibre-gl/maplibre-gl.mjs', 'maplibre-gl/maplibre-gl-worker.mjs', 'maplibre-gl/maplibre-gl.css', 'maplibre-gl/LICENSE.txt', 'pmtiles/pmtiles.js', 'pmtiles/LICENSE.txt', 'basemaps/index.js', 'basemaps/LICENSE.md']) {
    assert.ok(existsSync(join(out, 'vendor', f)), f);
  }
  assert.ok(existsSync(join(out, 'lichterfahrt-petershagen-2026/map.pmtiles')));
});

test('serve: answers byte ranges under /apps/ (PMTiles needs them)', async () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const port = 43000 + Math.floor(Math.random() * 1000);
  const server = spawn('node', ['scripts/serve.mjs', '--root', out, '--port', String(port)], { cwd: root });
  try {
    await new Promise((resolve) => server.stdout.once('data', resolve));
    const res = await fetch(`http://localhost:${port}/apps/lichterfahrt-petershagen-2026/map.pmtiles`, { headers: { Range: 'bytes=0-6' } });
    assert.equal(res.status, 206);
    assert.equal(await res.text(), 'PMTiles');
    const dir = await fetch(`http://localhost:${port}/apps/lfp26`, { redirect: 'manual' });
    assert.equal(dir.status, 301);
    assert.equal(dir.headers.get('location'), '/apps/lfp26/');
    // a malformed address is refused, and the server keeps running
    assert.equal((await fetch(`http://localhost:${port}/apps/%E0`)).status, 400);
    assert.equal((await fetch(`http://localhost:${port}/apps/lfp26/`)).status, 200);
  } finally {
    server.kill();
  }
});

const pages = (out) => readdirSync(out, { recursive: true }).filter((f) => f.endsWith('index.html'));

test('pages: every page stays out of search engines', () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const files = pages(out);
  assert.ok(files.length >= 3);
  for (const f of files) assert.match(readFileSync(join(out, f), 'utf8'), /<meta name="robots" content="noindex">/, f);
});

test('short link lfp26: forwards to the map and carries the preview for WhatsApp', () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const html = readFileSync(join(out, 'lfp26/index.html'), 'utf8');
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\.\.\/lichterfahrt-petershagen-2026\/">/);
  assert.match(html, /location\.replace\('\.\.\/lichterfahrt-petershagen-2026\/'\)/);
  assert.match(html, /<meta property="og:image" content="https:\/\/seicke\.github\.io\/apps\/lichterfahrt-petershagen-2026\/og\.png">/);
  assert.ok(existsSync(join(out, 'lichterfahrt-petershagen-2026/og.png')));
});

test('privacy: names the controller, explains the location and turns the address into a mailto link', () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const html = readFileSync(join(out, 'privacy/index.html'), 'utf8');
  for (const text of ['Sebastian Eicke', 'Standort', 'GitHub Pages', 'Google Maps', 'Art. 6 Abs. 1 lit. f DSGVO', 'ldi.nrw.de']) assert.ok(html.includes(text), text);
  assert.match(html, /'mailto:' \+/);
});

test('serve --watch: a change in the sources is rebuilt, served and announced to open pages', async () => {
  const src = mkdtempSync(join(tmpdir(), 'apps-src-'));
  cpSync(join(root, 'site'), src, { recursive: true });
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const port = 44000 + Math.floor(Math.random() * 1000);
  const server = spawn('node', ['scripts/serve.mjs', '--root', out, '--port', String(port), '--watch', src], { cwd: root, env: { ...process.env, LEGAL_EMAIL: 'test@example.org' } });
  try {
    await new Promise((resolve) => server.stdout.once('data', resolve));
    const page = await (await fetch(`http://localhost:${port}/apps/privacy/`)).text();
    assert.match(page, /new EventSource\('\/apps\/__reload'\)/, 'pages get the reload script');
    const events = await fetch(`http://localhost:${port}/apps/__reload`);
    const reader = events.body.getReader();
    writeFileSync(join(src, 'privacy/index.html'), readFileSync(join(src, 'privacy/index.html'), 'utf8').replace('</main>', '<p>watch-marker</p></main>'));
    // Read the event stream until the reload event arrives (it starts with a ": connected" comment)
    const reloaded = (async () => {
      let text = '';
      while (!text.includes('data: reload')) text += new TextDecoder().decode((await reader.read()).value);
    })();
    await Promise.race([reloaded, new Promise((_, no) => setTimeout(() => no(new Error('no reload event')), 8000))]);
    reader.cancel();
    assert.match(await (await fetch(`http://localhost:${port}/apps/privacy/`)).text(), /watch-marker/);
    assert.ok(!readFileSync(join(out, 'privacy/index.html'), 'utf8').includes('{{EMAIL}}'), 'rebuild still inserts the e-mail');
  } finally {
    server.kill();
  }
});

test('pages: every page shows the favicon', () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  assert.match(readFileSync(join(out, 'favicon.svg'), 'utf8'), /^<svg /);
  for (const f of pages(out)) assert.match(readFileSync(join(out, f), 'utf8'), /<link rel="icon" href="\.\.\/favicon\.svg" type="image\/svg\+xml">/, f);
});

/** The day `offset` days from the day of the drive, YYYY-MM-DD */
const day = (offset) => new Date(Date.parse(DATE) + offset * 86400000).toISOString().slice(0, 10);

test('lichterfahrt: the CI build publishes the map only from 2 days before the drive to its day, else a forwarding page', () => {
  const app = (env) => {
    const { out, res } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org', ...env });
    assert.equal(res.status, 0, res.stderr);
    return join(out, 'lichterfahrt-petershagen-2026');
  };
  for (const today of [day(-2), day(0)]) assert.ok(existsSync(join(app({ TODAY: today }), 'map.pmtiles')), today);
  for (const today of [day(-3), day(1)]) {
    const dir = app({ TODAY: today });
    assert.deepEqual(readdirSync(dir).sort(), ['index.html', 'og.png'], today);
    assert.match(readFileSync(join(dir, 'index.html'), 'utf8'), /<meta http-equiv="refresh" content="0; url=https:\/\/seicke\.github\.io\/">/);
  }
  // locally always in full, so the dev server works on every day
  assert.ok(existsSync(join(app({ CI: '', TODAY: day(-3) }), 'map.pmtiles')));
});

test('lichterfahrt: on the live site open only on the day of the drive and the two days before, else off to the blog', () => {
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const html = readFileSync(join(out, 'lichterfahrt-petershagen-2026/index.html'), 'utf8');
  const gate = html.match(/<script>([^<]*seicke\.github\.io[^<]*)<\/script>/)[1];
  // runs the page's script with a faked host and clock; returns where it sends the visitor, if anywhere
  const visit = (hostname, days, time) => {
    const now = Date.parse(`${day(days)}T${time}:00+01:00`);
    class FakeDate extends Date { static now() { return now; } }
    let target;
    new Function('location', 'Date', gate)({ hostname, replace: (url) => { target = url; } }, FakeDate);
    return target;
  };
  assert.equal(visit('seicke.github.io', -3, '23:59'), 'https://seicke.github.io/');
  assert.equal(visit('seicke.github.io', -2, '00:00'), undefined);
  assert.equal(visit('seicke.github.io', -1, '12:00'), undefined);
  assert.equal(visit('seicke.github.io', 0, '23:59'), undefined);
  assert.equal(visit('seicke.github.io', 1, '00:00'), 'https://seicke.github.io/');
  assert.equal(visit('localhost', 5, '12:00'), undefined, 'dev server stays open');
});

test('calendar sheet: the place links to the Google Maps route to the start, the same target as the start marker', async () => {
  const { STOPS } = await import('../site/lichterfahrt-petershagen-2026/stops.js');
  const { routeLink } = await import('../site/lichterfahrt-petershagen-2026/lib.js');
  const { out } = build({ CI: 'true', LEGAL_EMAIL: 'test@example.org' });
  const html = readFileSync(join(out, 'lichterfahrt-petershagen-2026/index.html'), 'utf8');
  const href = routeLink(STOPS.find((s) => s.id === 'S')).replaceAll('&', '&amp;');
  assert.ok(html.includes(`<a class="cal-place" href="${href}" target="_blank" rel="noopener noreferrer">`), href);
});
