import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STOPS } from '../site/lichterfahrt-petershagen-2026/stops.js';

const route = JSON.parse(readFileSync(new URL('../site/lichterfahrt-petershagen-2026/route.geojson', import.meta.url), 'utf8'));
const line = route.features?.[0]?.geometry;

// Distances in metres on a local flat projection: exact enough for 25 km around Petershagen
const R = 6371000;
const toXY = ([lon, lat]) => [(lon * Math.PI / 180) * R * Math.cos(52.38 * Math.PI / 180), (lat * Math.PI / 180) * R];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const segDist = (p, a, b) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
};

test('route: exactly one LineString', () => {
  assert.equal(route.features.length, 1);
  assert.equal(line.type, 'LineString');
});

test('route: about 25 km long and closed (start = finish)', () => {
  const pts = line.coordinates.map(toXY);
  const length = pts.slice(1).reduce((sum, p, i) => sum + dist(pts[i], p), 0);
  assert.ok(length > 24500 && length < 26500, `length ${Math.round(length)} m`);
  assert.ok(dist(pts[0], pts.at(-1)) < 150, 'start and finish apart');
});

test('route: every station lies on the line (< 80 m)', () => {
  const pts = line.coordinates.map(toXY);
  for (const s of STOPS) {
    const p = toXY([s.lon, s.lat]);
    const d = Math.min(...pts.slice(1).map((b, i) => segDist(p, pts[i], b)));
    assert.ok(d < 80, `station ${s.id} is ${Math.round(d)} m off the route`);
  }
});
