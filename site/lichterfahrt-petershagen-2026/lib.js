// Pure helpers of the map app, without DOM access, so they run in Node tests too.

/** Bounding box of the route's LineString: [[west, south], [east, north]] */
export function routeBounds(geojson) {
  const coords = geojson.features[0].geometry.coordinates;
  const lons = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  return [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
}

/** Times as "17:06 Uhr" (DIN 5008); where the convoy passes twice, both in one: "18:46 / 18:58 Uhr" */
export const timeText = (times) => `${times.join(' / ')} Uhr`;

/** Route to the station: Apple Maps on Apple devices (`maps = 'apple'`), Google Maps elsewhere; to the address where there is one (start/finish), else to its coordinates */
export function routeLink(stop, maps = 'google') {
  const destination = stop.address ? new URLSearchParams({ d: stop.address }).toString().slice(2) : `${stop.lat},${stop.lon}`;
  return maps === 'apple' ? `https://maps.apple.com/?daddr=${destination}` : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

/**
 * Point `km` along the route and the driving direction there, in degrees clockwise from north.
 * `totalKm` is the length the station data gives the route; `km` is scaled to the line's own length.
 */
export function alongRoute(coords, km, totalKm) {
  // degrees of longitude shrink towards the poles: scaled at the route's latitude, which barely changes over a few km
  const k = Math.cos((coords[0][1] * Math.PI) / 180);
  const flat = (c) => [c[0] * k, c[1]];
  const seg = coords.slice(1).map((c, i) => Math.hypot(flat(c)[0] - flat(coords[i])[0], c[1] - coords[i][1]));
  const length = seg.reduce((a, b) => a + b, 0);
  const at = (k) => {
    let left = Math.min(Math.max(k / totalKm, 0), 1) * length;
    let i = 0;
    while (i < seg.length - 1 && left > seg[i]) left -= seg[i++];
    const f = seg[i] ? left / seg[i] : 0;
    return [0, 1].map((d) => coords[i][d] + (coords[i + 1][d] - coords[i][d]) * f);
  };
  // direction over 80 m around the point, so a tiny kink in the line doesn't turn the arrow
  const [a, b] = [at(km - 0.04), at(km + 0.04)].map(flat);
  const bearing = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  return { lngLat: at(km), bearing: (bearing + 360) % 360 };
}

/** Minutes after its estimated time a station counts as passed: the times are estimates for the head of the convoy */
const PASSED_AFTER_MIN = 10;

/**
 * State of each station at `now` (ms since 1970), in the order of `stops`: 'passed' once its last time lies more than
 * PASSED_AFTER_MIN behind, 'next' for the station with the earliest time still ahead, else ''. `date` is YYYY-MM-DD.
 */
export function stopStates(stops, date, now) {
  // shortcut: fixed CET (+01:00), right for winter dates only; a summer drive needs +02:00
  const at = (time) => Date.parse(`${date}T${time}:00+01:00`);
  const ahead = stops.map((s) => s.times.map(at).filter((t) => t >= now));
  const soonest = Math.min(...ahead.flat());
  return stops.map((s, i) => {
    if (s.times.every((t) => at(t) + PASSED_AFTER_MIN * 60000 < now)) return 'passed';
    return ahead[i].includes(soonest) ? 'next' : '';
  });
}

/**
 * Texts of the drive's day `date` (YYYY-MM-DD) for the placeholders {{NAME}} the build fills into the pages,
 * e.g. DATE_DE "13.12.2026", MONTH_YEAR "Dezember 2026", ADVENT " · 3. Advent" (empty on any other day).
 */
export function dateTexts(date) {
  const day = new Date(`${date}T12:00:00Z`);
  const de = (options) => day.toLocaleDateString('de-DE', { timeZone: 'UTC', ...options });
  // the 4th Advent is the last Sunday before 25 December, the others a week apart each
  const toXmasEve = (Date.UTC(day.getUTCFullYear(), 11, 24, 12) - day) / 86400000;
  const advent = day.getUTCDay() === 0 && toXmasEve >= 0 && toXmasEve < 28 ? 4 - Math.floor(toXmasEve / 7) : 0;
  return {
    DATE: date,
    DATE_DE: de({ day: '2-digit', month: '2-digit', year: 'numeric' }),
    DAY: de({ day: 'numeric' }),
    MONTH_YEAR: de({ month: 'long', year: 'numeric' }),
    WEEKDAY: de({ weekday: 'long' }),
    WEEKDAY_SHORT: de({ weekday: 'long' }).slice(0, 2),
    ADVENT: advent ? ` · ${advent}. Advent` : '',
  };
}

/** Days the map is open, YYYY-MM-DD: the day of the drive `date` and the two days before */
export const openDays = (date) => [2, 1, 0].map((before) => new Date(Date.parse(date) - before * 86400000).toISOString().slice(0, 10));

/** iPhone or iPad; an iPad asking for the desktop site reports itself as a Mac, but with a touch screen */
export const isAppleDevice = ({ userAgent, maxTouchPoints }) => /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

/** Route colours per theme: blue with a casing against the map */
const ROUTE = {
  light: { line: '#2f5bd3', casing: '#ffffff' },
  dark: { line: '#8ea9ff', casing: '#121215' },
};

/**
 * Complete MapLibre style: Protomaps basemap (tiles, glyphs and sprites from this site) plus the route on top.
 * `baseUrl` is the app's own folder (absolute, ending in /); `basemaps` is the @protomaps/basemaps module;
 * `route` is the route GeoJSON already loaded, so switching the theme does not fetch it again.
 */
export function buildStyle(theme, baseUrl, basemaps, route) {
  const assets = new URL('../assets/', baseUrl).href;
  return {
    version: 8,
    glyphs: `${assets}fonts/{fontstack}/{range}.pbf`,
    sprite: `${assets}sprites/v4/${theme}`,
    sources: {
      protomaps: {
        type: 'vector',
        url: `pmtiles://${baseUrl}map.pmtiles`,
        attribution: '<a href="https://protomaps.com">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
      route: { type: 'geojson', data: route },
    },
    layers: [
      ...basemaps.layers('protomaps', basemaps.namedFlavor(theme), { lang: 'de' }),
      { id: 'route-casing', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ROUTE[theme].casing, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 6.5, 16, 13] } },
      { id: 'route-line', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ROUTE[theme].line, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 16, 7] } },
    ],
  };
}
