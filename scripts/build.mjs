// Builds the site: copies site/ and the map libraries into dist/ and inserts the contact e-mail.
// The e-mail is never in the repository: it comes from LEGAL_EMAIL (environment, locally also .env).
// In CI (CI=true) a missing LEGAL_EMAIL fails the build; locally a placeholder is used.
// Usage: node scripts/build.mjs [--src site] [--out dist]
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const src = opt('--src', 'site');
const out = opt('--out', 'dist');
const ci = process.env.CI === 'true';

// CI reads the environment only, so a local .env can never leak into a deploy
const env = !ci && existsSync('.env') ? { ...parseEnv(readFileSync('.env', 'utf8')), ...process.env } : process.env;
const email = env.LEGAL_EMAIL;
if (!email && ci) {
  console.error('LEGAL_EMAIL fehlt: als GitHub-Secret setzen (Settings → Secrets and variables → Actions).');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
cpSync(src, out, { recursive: true });

const vendor = {
  'maplibre-gl/maplibre-gl.mjs': 'node_modules/maplibre-gl/dist/maplibre-gl.mjs',
  'maplibre-gl/maplibre-gl-worker.mjs': 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs',
  'maplibre-gl/maplibre-gl.css': 'node_modules/maplibre-gl/dist/maplibre-gl.css',
  'maplibre-gl/LICENSE.txt': 'node_modules/maplibre-gl/LICENSE.txt',
  'pmtiles/pmtiles.js': 'node_modules/pmtiles/dist/pmtiles.js',
  'basemaps/index.js': 'node_modules/@protomaps/basemaps/dist/esm/index.js',
};
for (const [to, from] of Object.entries(vendor)) cpSync(from, join(out, 'vendor', to));

// Reversed and Base64-encoded, so simple harvesting bots don't find it; a script in the page turns it into a mailto link
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const emailHtml = () => {
  if (!email) return '<span class="email">[E-Mail]</span>';
  const [user, domain = ''] = email.split('@');
  const fallback = `${user} [at] ${domain.replaceAll('.', ' [dot] ')}`;
  const code = Buffer.from([...email].reverse().join('')).toString('base64');
  return `<span class="email" data-m="${code}">${escape(fallback)}</span>`;
};

for (const file of readdirSync(out, { recursive: true }).filter((f) => f.endsWith('.html'))) {
  const path = join(out, file);
  const html = readFileSync(path, 'utf8');
  if (html.includes('{{EMAIL}}')) writeFileSync(path, html.replaceAll('{{EMAIL}}', emailHtml()));
}
console.log(`built ${out}/`);
