import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as basemaps from '@protomaps/basemaps';
import { alongRoute, buildStyle, dateTexts, isAppleDevice, openDays, routeBounds, routeLink, stopStates, timeText } from '../site/lichterfahrt-petershagen-2026/lib.js';
import { DATE, STOPS } from '../site/lichterfahrt-petershagen-2026/stops.js';

const ROUTE = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[8.9, 52.4], [8.95, 52.37]] } }] };

test('routeBounds: south-west and north-east corner of the line', () => {
  const geojson = { features: [{ geometry: { type: 'LineString', coordinates: [[8.9, 52.4], [8.95, 52.37], [8.91, 52.38]] } }] };
  assert.deepEqual(routeBounds(geojson), [[8.9, 52.37], [8.95, 52.4]]);
});

test('buildStyle: self-hosted tiles, glyphs and sprites relative to the app', () => {
  const style = buildStyle('dark', 'https://x/apps/l/', basemaps, ROUTE);
  assert.equal(style.version, 8);
  assert.equal(style.glyphs, 'https://x/apps/assets/fonts/{fontstack}/{range}.pbf');
  assert.equal(style.sprite, 'https://x/apps/assets/sprites/v4/dark');
  assert.equal(style.sources.protomaps.url, 'pmtiles://https://x/apps/l/map.pmtiles');
  assert.equal(style.sources.route.data, ROUTE, 'the route already loaded, not fetched again');
  assert.match(style.sources.protomaps.attribution, /OpenStreetMap/);
});

test('buildStyle: route drawn on top of the map, theme changes the map colours', () => {
  const dark = buildStyle('dark', 'https://x/apps/l/', basemaps, ROUTE);
  const light = buildStyle('light', 'https://x/apps/l/', basemaps, ROUTE);
  assert.deepEqual(dark.layers.slice(-2).map((l) => l.id), ['route-casing', 'route-line']);
  const bg = (s) => s.layers.find((l) => l.type === 'background').paint['background-color'];
  assert.notEqual(bg(dark), bg(light));
  assert.equal(light.sprite, 'https://x/apps/assets/sprites/v4/light');
});

test('buildStyle: route in blue with a casing, as in the WhatsApp status images', () => {
  const paint = (theme, id) => buildStyle(theme, 'https://x/apps/l/', basemaps, ROUTE).layers.find((l) => l.id === id).paint['line-color'];
  assert.equal(paint('light', 'route-line'), '#2f5bd3');
  assert.equal(paint('light', 'route-casing'), '#ffffff');
  assert.equal(paint('dark', 'route-line'), '#8ea9ff');
  assert.equal(paint('dark', 'route-casing'), '#121215');
});

test('routeLink: Google Maps route to the station, to the address for start/finish', () => {
  assert.equal(routeLink({ id: '1', lat: 52.378452, lon: 8.895583 }), 'https://www.google.com/maps/dir/?api=1&destination=52.378452,8.895583');
  assert.equal(
    routeLink({ id: 'S', address: 'Wiese Fahrzeugbau, Auf der Tappenau 15, 32469 Petershagen', lat: 52.37333, lon: 8.90496 }),
    'https://www.google.com/maps/dir/?api=1&destination=Wiese+Fahrzeugbau%2C+Auf+der+Tappenau+15%2C+32469+Petershagen',
  );
});

test('timeText: times as "17:06 Uhr" (DIN 5008), both passes in one', () => {
  assert.equal(timeText(['17:06']), '17:06 Uhr');
  assert.equal(timeText(['18:46', '18:58']), '18:46 / 18:58 Uhr');
});

test('routeLink: on Apple devices Apple Maps with the route to the station or address', () => {
  assert.equal(routeLink({ id: '1', lat: 52.378452, lon: 8.895583 }, 'apple'), 'https://maps.apple.com/?daddr=52.378452,8.895583');
  assert.equal(
    routeLink({ id: 'S', address: 'Wiese GmbH & Co. KG Fahrzeugbau u. Nutzfahrzeuge, Auf der Tappenau 15, 32469 Petershagen', lat: 52.37333, lon: 8.90496 }, 'apple'),
    'https://maps.apple.com/?daddr=Wiese+GmbH+%26+Co.+KG+Fahrzeugbau+u.+Nutzfahrzeuge%2C+Auf+der+Tappenau+15%2C+32469+Petershagen',
  );
});

test('isAppleDevice: iPhone and iPad (also in desktop mode), not Android or a Mac', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
  assert.equal(isAppleDevice({ userAgent: iphone, maxTouchPoints: 5 }), true);
  assert.equal(isAppleDevice({ userAgent: mac, maxTouchPoints: 5 }), true, 'iPad asking for the desktop site');
  assert.equal(isAppleDevice({ userAgent: mac, maxTouchPoints: 0 }), false);
  assert.equal(isAppleDevice({ userAgent: android, maxTouchPoints: 5 }), false);
});

test('stopStates: before the start only the start is next, nothing passed', () => {
  const states = stopStates(STOPS, DATE, Date.parse(`${DATE}T15:00:00+01:00`));
  assert.deepEqual(states, ['next', '', '', '', '', '', '', '', '', '', '']);
});

test('stopStates: on the way, stations passed more than 10 minutes ago are passed; the roundabout waits for its second pass', () => {
  const at = (t) => stopStates(STOPS, DATE, Date.parse(`${DATE}T${t}:00+01:00`));
  // 18:50: 1 to 6 passed, 7 comes again at 18:58, 8 (18:52) is next
  assert.deepEqual(at('18:50'), ['', 'passed', 'passed', 'passed', 'passed', 'passed', 'passed', '', 'next', '', '']);
  // 17:10: start left at 17:00 but returns at 19:32; station 1 (17:06) is behind, not yet passed; 2 is next
  assert.deepEqual(at('17:10'), ['', '', 'next', '', '', '', '', '', '', '', '']);
  // 19:30: only the finish is left
  assert.equal(at('19:30')[0], 'next');
});

test('stopStates: after the end everything is passed', () => {
  assert.ok(stopStates(STOPS, DATE, Date.parse(`${DATE}T20:00:00+01:00`)).every((s) => s === 'passed'));
});

test('alongRoute: point and driving direction part of the way along the line', () => {
  const north = alongRoute([[9, 52], [9, 52.1]], 5, 10);
  assert.deepEqual(north.lngLat.map((v) => +v.toFixed(6)), [9, 52.05]);
  assert.ok(north.bearing < 1 || north.bearing > 359);
  // east, then south: halfway lies on the corner's far side, heading south
  const turn = alongRoute([[9, 52], [9.1, 52], [9.1, 51.9]], 7.5, 10);
  assert.ok(Math.abs(turn.bearing - 180) < 1, String(turn.bearing));
  assert.ok(Math.abs(alongRoute([[9, 52], [9.1, 52]], 5, 10).bearing - 90) < 1);
});

test('dateTexts: texts of the day for the pages, with the Advent Sunday', () => {
  assert.deepEqual(dateTexts('2026-12-13'), { DATE: '2026-12-13', DATE_DE: '13.12.2026', DAY: '13', MONTH_YEAR: 'Dezember 2026', WEEKDAY: 'Sonntag', WEEKDAY_SHORT: 'So', ADVENT: ' · 3. Advent' });
  assert.equal(dateTexts('2023-12-24').ADVENT, ' · 4. Advent');
  assert.equal(dateTexts('2023-12-03').ADVENT, ' · 1. Advent');
  assert.equal(dateTexts('2023-11-26').ADVENT, '', 'Sunday before Advent');
  assert.equal(dateTexts('2026-12-12').ADVENT, '', 'Saturday');
  assert.equal(dateTexts('2026-12-31').ADVENT, '', 'after Christmas');
});

test('openDays: the day of the drive and the two days before, also across a month and year', () => {
  assert.deepEqual(openDays('2026-12-13'), ['2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(openDays('2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01']);
});
