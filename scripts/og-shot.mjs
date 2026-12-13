// Preview image for link previews (WhatsApp & co.): screenshot of the app at 1200×630 in the light theme, once the map has drawn.
// Needs the dev server (npm run dev) and Chrome (see scripts/chrome.mjs).
// Usage: node scripts/og-shot.mjs [url] [out.png]
import { writeFileSync } from 'node:fs';
import { openChrome } from './chrome.mjs';

const [url = 'http://localhost:4322/apps/lichterfahrt-petershagen-2026/', out = 'site/lichterfahrt-petershagen-2026/og.png'] = process.argv.slice(2);

const chrome = await openChrome();
try {
  const page = await chrome.page(url, { width: 1200, height: 630 });
  // the stations are there quickly, the map tiles take a few seconds more
  await page.eval(`new Promise((r) => { (function poll() { document.querySelectorAll('.stop').length === 11 ? setTimeout(r, 6000) : setTimeout(poll, 100); })(); })`);
  writeFileSync(out, await page.screenshot());
  await page.close();
  console.log(`${out} written`);
} finally {
  await chrome.close();
}
