// Maps a GPX track onto OpenStreetMap roads with the OSRM map-matching service and writes it as GeoJSON.
// The resulting line follows OSM geometry, so it is OSM data (ODbL).
// Usage: node scripts/make-route.mjs <track.gpx> [out.geojson]
import { readFileSync, writeFileSync } from 'node:fs';

const [gpxPath, out = 'site/lichterfahrt-petershagen-2026/route.geojson'] = process.argv.slice(2);
if (!gpxPath) {
  console.error('Usage: node scripts/make-route.mjs <track.gpx> [out.geojson]');
  process.exit(1);
}

const OSRM = 'https://router.project-osrm.org/match/v1/driving/';
const CHUNK = 10; // the public OSRM server refuses longer traces (TooBig from about 20 points, tested 2026-12-13)
const RADIUS = 25; // metres a GPX point may lie off the road

const points = [...readFileSync(gpxPath, 'utf8').matchAll(/<trkpt lat="([\d.]+)" lon="([\d.]+)"/g)]
  .map((m) => [Number(m[2]), Number(m[1])])
  .filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);

// Neighbouring chunks share their boundary point, so their matched lines meet without overlap
const chunks = [];
for (let i = 0; i < points.length - 1; i += CHUNK - 1) chunks.push(points.slice(i, i + CHUNK));

const line = [];
for (const [n, chunk] of chunks.entries()) {
  const url = `${OSRM}${chunk.map((p) => p.join(',')).join(';')}?overview=full&geometries=geojson&tidy=true&gaps=ignore&radiuses=${chunk.map(() => RADIUS).join(';')}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'lichterfahrt-map-build' } });
  const data = await res.json();
  if (data.code !== 'Ok') throw new Error(`OSRM chunk ${n + 1}/${chunks.length}: ${data.code} ${data.message ?? ''}`);
  const coords = data.matchings.flatMap((m) => m.geometry.coordinates);
  line.push(...(line.length ? coords.slice(1) : coords));
  console.log(`chunk ${n + 1}/${chunks.length}: ${chunk.length} points, ${data.matchings.length} matching(s)`);
  await new Promise((r) => setTimeout(r, 1100)); // public server: at most one request per second
}

const rounded = line
  .map(([lon, lat]) => [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5])
  .filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);

const geojson = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature',
    properties: { source: 'OpenStreetMap (ODbL), map-matched with OSRM' },
    geometry: { type: 'LineString', coordinates: rounded },
  }],
};
writeFileSync(out, JSON.stringify(geojson) + '\n');
console.log(`${out}: ${rounded.length} points`);
