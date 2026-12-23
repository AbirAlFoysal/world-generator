// Headless Chrome over its debugging port, and a small local server for the repository: pages, pictures and PDFs, no dependencies.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './world.mjs';

const BIN = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg' };

export const serve = () => new Promise(ok => {
  const s = http.createServer((q, r) => {
    const f = path.join(ROOT, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(e ? 'Not found' : d); });
  }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }));
});

export async function launch() {
  if (!BIN) throw new Error('No Chrome found: set CHROME to its path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tenant-docs-'));
  const p = spawn(BIN, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=3500', 'about:blank'], { stdio: 'ignore' });
  const port = path.join(dir, 'DevToolsActivePort'); for (let k = 0; k < 200 && !fs.existsSync(port); k++) await new Promise(r => setTimeout(r, 50));
  await new Promise(r => setTimeout(r, 100));
  const base = `http://127.0.0.1:${fs.readFileSync(port, 'utf8').split('\n')[0]}`;
  return {
    pid: p.pid,
    async page(url) {
      const t = await (await fetch(`${base}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), wait = new Map(), on = new Map(); let id = 0;
      await new Promise(r => ws.addEventListener('open', r));
      ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); } else if (on.has(m.method)) on.get(m.method)(m.params); });
      const send = (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
      await send('Page.enable'); await send('Runtime.enable'); on.set('Runtime.exceptionThrown', q => console.error('page error:', q.exceptionDetails.exception?.description || q.exceptionDetails.text));
      const loaded = new Promise(r => on.set('Page.loadEventFired', r)); await send('Page.navigate', { url }); await loaded;
      return {
        async eval(x) { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
        async pdf(o) { const r = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, transferMode: 'ReturnAsStream', ...o }), L = []; for (;;) { const c = await send('IO.read', { handle: r.stream, size: 1 << 20 }); L.push(Buffer.from(c.data, c.base64Encoded ? 'base64' : 'utf8')); if (c.eof) break; } await send('IO.close', { handle: r.stream }); return Buffer.concat(L); },
        async close() { await send('Page.close').catch(() => {}); ws.close(); },
      };
    },
    async close() { p.kill(); await new Promise(r => p.exitCode !== null || p.signalCode ? r() : p.on('exit', r)); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }); } catch { /* a helper of Chrome is still writing: the system clears /tmp */ } },
  };
}
