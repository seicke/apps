import * as maplibregl from '../vendor/maplibre-gl/maplibre-gl.mjs';
import * as basemaps from '../vendor/basemaps/index.js';
import { alongRoute, buildStyle, isAppleDevice, routeBounds, routeLink, stopStates, timeText } from './lib.js';
import { DATE, STOPS } from './stops.js';

/** Draws the map into `mapEl`; throws if MapLibre cannot start, so the caller can show the station list instead */
export async function start(mapEl) {
  const root = document.documentElement;
  const header = document.querySelector('.top');
  const footer = document.querySelector('.bottom');
  const themeBtn = document.querySelector('.theme');
  const baseUrl = new URL('./', import.meta.url).href;

  // Theme: system setting until the button is used; the choice is not stored
  const system = matchMedia('(prefers-color-scheme: dark)');
  let chosen = null;
  let theme = root.dataset.theme; // set by the inline script in index.html

  const protocol = new globalThis.pmtiles.Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);

  const route = await fetch(new URL('route.geojson', baseUrl)).then((r) => r.json());
  const bounds = routeBounds(route);
  const map = new maplibregl.Map({
    container: mapEl,
    style: buildStyle(theme, baseUrl, basemaps, route),
    bounds,
    attributionControl: { compact: false },
    maxZoom: 17,
    minZoom: 9,
  });
  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();

  // Whole route as large as possible, clear of the calendar sheet (top left) and the footer.
  // Landscape: the route beside the sheet. Portrait: the route across the full width, moved down only as far as needed
  // for no route point and no station to lie under the sheet (the route rises high only in the east, at stations 5 and 6).
  const points = [...route.features[0].geometry.coordinates, ...STOPS.map((s) => [s.lon, s.lat])];
  // Portrait: the full width; the labels of the eastern stations sit left of their circles, so a circle's radius plus a little is enough
  const SIDE = 16;
  const fit = () => {
    const sheet = header.getBoundingClientRect();
    const bottom = footer.offsetHeight + 34;
    if (innerWidth > innerHeight) return map.fitBounds(bounds, { padding: { top: 30, left: sheet.right + 20, bottom, right: 30 }, animate: false });
    const clear = () => points.every((c) => { const p = map.project(c); return p.x > sheet.right + 12 || p.y > sheet.bottom + 12; });
    for (let top = 30; top <= sheet.bottom + 20; top += 15) {
      map.fitBounds(bounds, { padding: { top, left: SIDE, bottom, right: SIDE }, animate: false });
      if (!clear()) continue;
      // centre the route in the free space below it (the width sets the size, so this only moves it down)
      const low = Math.max(...points.map((c) => map.project(c).y));
      const extra = Math.max(0, (innerHeight - bottom - low) / 2);
      if (extra > 1) map.fitBounds(bounds, { padding: { top: top + extra, left: SIDE, bottom, right: SIDE }, animate: false });
      return;
    }
  };
  let touched = false;
  fit();

  // Button "Ansicht zurücksetzen": back to the view at the start, gliding there unless reduced motion is asked for
  document.querySelector('.reset').addEventListener('click', () => {
    const from = { center: map.getCenter(), zoom: map.getZoom() };
    fit();
    const to = { center: map.getCenter(), zoom: map.getZoom() };
    map.jumpTo(from);
    map.easeTo({ ...to, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600 });
    touched = false;
  });

  // Turning the phone changes the space: fit the whole route again, until the viewer moves the map themselves
  map.on('movestart', (e) => { if (e.originalEvent) touched = true; });
  map.on('resize', () => { if (!touched) fit(); });

  const setLabel = () => {
    const label = theme === 'dark' ? 'Helles Design' : 'Dunkles Design';
    themeBtn.setAttribute('aria-label', label);
    themeBtn.title = label;
  };
  const applyTheme = (next) => {
    theme = next;
    root.dataset.theme = theme;
    setLabel();
    // Browser bar follows the theme, not only the system setting
    document.querySelectorAll('meta[data-scheme]').forEach((m) => { m.media = m.dataset.scheme === theme ? 'all' : 'not all'; });
    map.setStyle(buildStyle(theme, baseUrl, basemaps, route), { diff: false });
  };
  setLabel();
  themeBtn.addEventListener('click', () => { chosen = theme === 'dark' ? 'light' : 'dark'; applyTheme(chosen); });
  system.addEventListener('change', (e) => { if (!chosen) applyTheme(e.matches ? 'dark' : 'light'); });

  // Stations: numbered circles with the time beside them, styled like the WhatsApp status images.
  // A tap opens Apple or Google Maps with the route to the station. HTML markers survive style changes.
  // Icon: Bootstrap Icons 1.13.2 (geo-alt), MIT License
  const PIN = '<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12.166 8.94c-.524 1.062-1.234 2.12-1.96 3.07A32 32 0 0 1 8 14.58a32 32 0 0 1-2.206-2.57c-.726-.95-1.436-2.008-1.96-3.07C3.304 7.867 3 6.862 3 6a5 5 0 0 1 10 0c0 .862-.305 1.867-.834 2.94M8 16s6-5.686 6-10A6 6 0 0 0 2 6c0 4.314 6 10 6 10"/><path d="M8 8a2 2 0 1 1 0-4 2 2 0 0 1 0 4m0 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6"/></svg>';
  // Route links open Apple Maps on iPhone and iPad, Google Maps elsewhere; the calendar sheet's place too (Google Maps in the HTML)
  const maps = isAppleDevice(navigator) ? 'apple' : 'google';
  document.querySelector('.cal-place').href = routeLink(STOPS.find((s) => s.id === 'S'), maps);
  // Direction arrows halfway between 7 and 8 and back, where the route runs a loop; added first, so the stations lie above them
  const byId = (id) => STOPS.find((s) => s.id === id);
  const [s7, s8] = [byId('7'), byId('8')];
  const totalKm = byId('S').km.at(-1);
  for (const km of [(s7.km[0] + s8.km[0]) / 2, (s8.km[0] + s7.km[1]) / 2]) {
    const { lngLat, bearing } = alongRoute(route.features[0].geometry.coordinates, km, totalKm);
    const el = document.createElement('div');
    el.className = 'arrow';
    new maplibregl.Marker({ element: el, rotation: bearing, rotationAlignment: 'map' }).setLngLat(lngLat).addTo(map);
  }

  const markers = [];
  for (const s of STOPS) {
    const start = s.id === 'S';
    const el = document.createElement('a');
    el.className = ['stop', start && 'start', s.side === 'left' && 'left'].filter(Boolean).join(' ');
    el.href = routeLink(s, maps);
    el.target = '_blank';
    el.rel = 'noopener noreferrer';
    el.dataset.label = `${start ? 'Start und Ziel' : s.id} ${s.name}, ca. ${s.times.join(' und ')} Uhr: Route in ${maps === 'apple' ? 'Apple Karten' : 'Google Maps'}`;
    el.setAttribute('aria-label', el.dataset.label);
    const num = el.appendChild(document.createElement('span'));
    num.className = 'num';
    if (start) num.innerHTML = PIN;
    else num.textContent = s.id;
    // Beside the circle: name of the place, below it the time(s), e.g. "18:46 / 18:58 Uhr"
    const label = el.appendChild(document.createElement('span'));
    label.className = 'label';
    label.appendChild(document.createElement('span')).className = 'name';
    label.lastChild.textContent = s.name;
    label.appendChild(document.createElement('span')).className = 'time';
    label.lastChild.textContent = timeText(s.times);
    // The circle sits on the point, the label beside it (left where the data says so)
    const size = start ? 32 : 26;
    const left = s.side === 'left';
    new maplibregl.Marker({ element: el, anchor: left ? 'right' : 'left', offset: [left ? size / 2 : -size / 2, 0] }).setLngLat([s.lon, s.lat]).addTo(map);
    markers.push(el);
  }

  // Time of day: stations passed are greyed out, the next one is filled in; checked every 30 seconds
  const SAY = { passed: 'Vorbei: ', next: 'Als Nächstes: ' };
  const showTime = () => stopStates(STOPS, DATE, Date.now()).forEach((state, i) => {
    const el = markers[i];
    el.classList.toggle('passed', state === 'passed');
    el.classList.toggle('next', state === 'next');
    el.setAttribute('aria-label', (SAY[state] ?? '') + el.dataset.label);
  });

  // Not every name fits at every zoom: where two markers overlap, the later one shows only its time (the next station keeps its name longest),
  // and if they still overlap, the earlier one too. Recomputed after every move, so zooming in brings the names back.
  const overlap = (a, b) => { const r = a.getBoundingClientRect(), p = b.getBoundingClientRect(); return r.left < p.right && p.left < r.right && r.top < p.bottom && p.top < r.bottom; };
  const declutter = () => {
    for (const el of markers) el.classList.remove('short');
    // a name that would run off the screen is left out too
    for (const el of markers) { const r = el.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth) el.classList.add('short'); }
    for (let changed = true; changed;) {
      changed = false;
      markers.forEach((a, i) => markers.slice(i + 1).forEach((b) => {
        if (!overlap(a, b)) return;
        const el = (b.classList.contains('next') ? [a, b] : [b, a]).find((x) => !x.classList.contains('short'));
        if (el) { el.classList.add('short'); changed = true; }
      }));
    }
  };
  // right away, before the first frame (the markers already stand at their places), so no name flashes up on loading
  showTime();
  declutter();
  setInterval(() => { showTime(); declutter(); }, 30000);
  map.on('load', declutter);
  map.on('moveend', declutter);

  // Own position: asked for only on a tap on the button, so the browser doesn't ask on opening; shown here only, never sent anywhere.
  // The first tap starts following the position and glides there, every later tap glides back to it.
  const locateBtn = document.querySelector('.locate');
  if (!('geolocation' in navigator)) locateBtn.hidden = true;
  else {
    const dot = document.createElement('div');
    dot.className = 'me';
    const me = new maplibregl.Marker({ element: dot });
    const label = (text) => { locateBtn.setAttribute('aria-label', text); locateBtn.title = text; };
    let watch = null;
    let here = null;
    const glide = () => {
      touched = true;
      map.easeTo({ center: here, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600 });
    };
    locateBtn.addEventListener('click', () => {
      if (here) return glide();
      if (watch !== null) return; // still waiting for the first position
      label('Standort wird gesucht …');
      watch = navigator.geolocation.watchPosition(
        (pos) => {
          const first = !here;
          here = [pos.coords.longitude, pos.coords.latitude];
          me.setLngLat(here);
          if (first) { me.addTo(map); label('Zu meinem Standort'); glide(); }
        },
        () => {
          if (here) return; // a later failure keeps the last position on the map
          // refused or unavailable: say so on the button; another tap asks again
          navigator.geolocation.clearWatch(watch);
          watch = null;
          label('Standort nicht verfügbar, erneut versuchen');
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
      );
    });
  }
}
