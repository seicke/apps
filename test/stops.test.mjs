import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STOPS } from '../site/lichterfahrt-petershagen-2026/stops.js';

const byId = (id) => STOPS.find((s) => s.id === id);

test('stops: start/finish plus stations 1 to 10, in driving order', () => {
  assert.deepEqual(STOPS.map((s) => s.id), ['S', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
});

test('stops: start/finish and roundabout 7 are passed twice', () => {
  assert.deepEqual(byId('S').times, ['17:00', '19:32']);
  assert.deepEqual(byId('S').km, [0, 25.3]);
  assert.deepEqual(byId('7').times, ['18:46', '18:58']);
  assert.deepEqual(byId('7').km, [17.6, 19.8]);
});

test('stops: times rise strictly along the route', () => {
  const passes = STOPS.flatMap((s) => s.km.map((km, i) => ({ km, time: s.times[i] }))).sort((a, b) => a.km - b.km);
  for (let i = 1; i < passes.length; i++) {
    assert.ok(passes[i].time > passes[i - 1].time, `${passes[i - 1].time} before ${passes[i].time}`);
  }
  for (const p of passes) assert.ok(p.km >= 0 && p.km <= 25.3);
});

test('stops: every station lies in the Petershagen area', () => {
  for (const s of STOPS) {
    assert.equal(s.times.length, s.km.length, s.id);
    assert.ok(s.lat > 52.35 && s.lat < 52.43, `${s.id} lat`);
    assert.ok(s.lon > 8.88 && s.lon < 8.99, `${s.id} lon`);
  }
});

test('stops: start/finish has the address for the route link', () => {
  assert.equal(byId('S').address, 'Wiese GmbH & Co. KG Fahrzeugbau u. Nutzfahrzeuge, Auf der Tappenau 15, 32469 Petershagen');
});

test('stops: labels of the eastern stations 6, 7 and 8 sit left of their circle, the others right', () => {
  assert.deepEqual(STOPS.filter((s) => s.side === 'left').map((s) => s.id), ['6', '7', '8']);
});
