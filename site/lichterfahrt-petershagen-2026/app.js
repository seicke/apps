// Entry point: loads the map only where it can run; otherwise, or if anything fails, lists the stations with their times.
// Kept free of the map libraries, so the list still appears when they cannot be loaded or parsed.
import { timeText } from './lib.js';
import { STOPS } from './stops.js';

const mapEl = document.getElementById('map');

function renderFallback() {
  const box = document.createElement('div');
  box.className = 'fallback';
  const note = box.appendChild(document.createElement('p'));
  note.textContent = 'Die Karte lässt sich auf diesem Gerät nicht anzeigen. Die Stationen:';
  const list = box.appendChild(document.createElement('ol'));
  for (const s of STOPS) list.appendChild(document.createElement('li')).textContent = `${s.id === 'S' ? 'Start/Ziel' : s.id} · ${timeText(s.times)} – ${s.name}`;
  mapEl.replaceChildren(box);
  // reset view and light/dark only work with the map; the theme still follows the system (inline script in index.html)
  document.querySelector('.controls').hidden = true;
}

// MapLibre 6 needs WebGL 2
const webgl2 = !!document.createElement('canvas').getContext('webgl2');

if (!webgl2) renderFallback();
else {
  import('./map.js')
    .then((m) => m.start(mapEl))
    .catch((err) => { console.error(err); renderFallback(); });
}
