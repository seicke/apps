// Headless Chrome over the DevTools protocol, without extra dependencies: for the layout test and the preview image.
// Chrome is looked for in CHROME, then in the usual places on macOS and Linux (GitHub Actions has it preinstalled).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
];
export const chromePath = CANDIDATES.find((p) => p && existsSync(p));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts Chrome; `page()` opens a tab with its own screen size, colour scheme, user agent and preload script */
export async function openChrome() {
  if (!chromePath) throw new Error('Chrome nicht gefunden: Pfad in der Umgebungsvariable CHROME setzen.');
  const profile = mkdtempSync(join(tmpdir(), 'apps-chrome-'));
  const proc = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
    '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });
  // With port 0 Chrome picks a free port and writes it into the profile
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !existsSync(portFile); i++) await sleep(100);
  if (!existsSync(portFile)) { proc.kill(); throw new Error('Chrome hat keinen DevTools-Port geöffnet.'); }
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const http = `http://127.0.0.1:${port}`;

  async function page(url, { width, height, dark = false, userAgent, touch = false, preload } = {}) {
    const target = await (await fetch(`${http}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); });
    const send = (method, params = {}) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); ws.send(JSON.stringify({ id: i, method, params })); });

    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] });
    if (userAgent) await send('Emulation.setUserAgentOverride', { userAgent });
    if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (preload) await send('Page.addScriptToEvaluateOnNewDocument', { source: preload });
    await send('Page.enable');
    await send('Page.navigate', { url });
    return {
      /** Evaluates an expression in the page (awaits promises) and returns its value */
      eval: async (expression) => {
        const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description ?? 'evaluation failed');
        return res.result?.result?.value;
      },
      screenshot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'),
      close: async () => { ws.close(); await fetch(`${http}/json/close/${target.id}`).catch(() => {}); },
    };
  }

  return {
    page,
    // Chrome still writes into its profile while quitting: remove it once the process has ended
    close: () => new Promise((resolve) => {
      proc.once('exit', () => { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); resolve(); });
      proc.kill();
    }),
  };
}
