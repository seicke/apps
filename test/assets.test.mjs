import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, openSync, readSync, statSync } from 'node:fs';

const site = new URL('../site/', import.meta.url);
const path = (p) => new URL(p, site);

test('assets: map extract is a PMTiles file of sensible size', () => {
  const file = path('lichterfahrt-petershagen-2026/map.pmtiles');
  const head = Buffer.alloc(7);
  readSync(openSync(file, 'r'), head, 0, 7, 0);
  assert.equal(head.toString(), 'PMTiles');
  const mb = statSync(file).size / 1e6;
  assert.ok(mb > 0.5 && mb < 15, `${mb.toFixed(1)} MB`);
});

test('assets: glyphs for German labels in all three font stacks', () => {
  for (const stack of ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic']) {
    for (const range of ['0-255', '256-511', '8192-8447']) {
      assert.ok(existsSync(path(`assets/fonts/${stack}/${range}.pbf`)), `${stack} ${range}`);
    }
  }
});

test('assets: light and dark sprites, also for high-density screens', () => {
  for (const flavor of ['light', 'dark']) {
    for (const file of [`${flavor}.json`, `${flavor}.png`, `${flavor}@2x.json`, `${flavor}@2x.png`]) {
      assert.ok(existsSync(path(`assets/sprites/v4/${file}`)), file);
    }
  }
});

test('assets: licence notes ship with the assets', () => {
  assert.ok(existsSync(path('assets/LICENSES.md')));
});

test('assets: map extract covers what a phone shows around the route (no grey edges on an iPhone in portrait or a laptop)', () => {
  // PMTiles v3 header: min/max zoom at bytes 100/101, then min lon, min lat, max lon, max lat as int32 × 1e7
  const head = Buffer.alloc(118);
  readSync(openSync(path('lichterfahrt-petershagen-2026/map.pmtiles'), 'r'), head, 0, 118, 0);
  const [w, s, e, n] = [102, 106, 110, 114].map((o) => head.readInt32LE(o) / 1e7);
  assert.ok(w <= 8.72 && e >= 9.16, `lon ${w}–${e}`);
  assert.ok(s <= 52.28 && n >= 52.52, `lat ${s}–${n}`);
});
