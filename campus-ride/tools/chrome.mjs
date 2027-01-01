// Opens the game in real Chrome without a window, for shots.mjs and speed.mjs. Needs Node 22+ and Chrome, nothing else.
import { spawn } from 'node:child_process'; import { existsSync, mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
export const wait = ms => new Promise(r => setTimeout(r, ms));
export function options(names) { const args = process.argv.slice(2), o = {}; for (const k of names) { const i = args.indexOf('--' + k); if (i >= 0) o[k] = args.splice(i, 2)[1]; } o.rest = args; return o; }
export async function chrome() {
  const exe = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync); if (!exe) throw new Error('Chrome not found. Set CHROME to its path.');
  const dir = mkdtempSync(join(tmpdir(), 'shots-')), port = 9300 + Math.floor(Math.random() * 600), flags = ['--headless=new', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--no-first-run', '--disable-frame-rate-limit', '--disable-gpu-vsync', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
  const proc = spawn(exe, [...flags, `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' }), http = `http://127.0.0.1:${port}/json`;
  for (let i = 0; ; i++) { await wait(200); try { await fetch(http); break; } catch { if (i > 75) { proc.kill(); throw new Error('Chrome did not start'); } } }
  return {
    async game(url, level = 'High', [width, height] = [1600, 900]) {
      const tab = await (await fetch(http + '/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(tab.webSocketDebuggerUrl), open = new Map(), bad = []; let n = 0; await new Promise(r => { ws.onopen = r; });
      ws.onmessage = e => { const m = JSON.parse(e.data), p = m.params; if (m.id) { open.get(m.id)?.(m); open.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') bad.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(p.type)) bad.push(p.args.map(a => a.value ?? a.description).join(' ').slice(0, 900)); else if (m.method === 'Log.entryAdded' && p.entry.level === 'error') bad.push(p.entry.text + ' ' + (p.entry.url || '')); };
      const send = (method, params = {}) => new Promise(r => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), run = async expression => { const r = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
      for (const d of ['Runtime', 'Log', 'Page']) await send(d + '.enable'); await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      // the same random numbers every time, so people and traffic stand in the same places
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ let s = 7; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; } try { if (!sessionStorage.seeded) localStorage.setItem('campus-ride-v1', JSON.stringify({ level: ${JSON.stringify(level)}, time: 1, opt: { auto: false, volume: 0 } })); sessionStorage.seeded = 1; } catch {}` });
      await send('Page.navigate', { url }); const t0 = Date.now(); let tries = 0; while (!await run(`!!window.game && !document.getElementById('go').disabled`)) { if (tries < 4 && bad.some(b => /REFUSED|TIMED_OUT/.test(b))) { tries++; bad.length = 0; await wait(4000); await send('Page.navigate', { url }); continue; } /* python's small server sometimes refuses; load again */ if (Date.now() - t0 > 60000 || bad.some(b => /REFUSED|Could not load/.test(b))) throw new Error('The game did not start: ' + await run(`document.getElementById('go')?.textContent`) + '\n' + bad.slice(0, 4).join('\n')); await wait(250); }
      console.log(url, level, '| start', ((Date.now() - t0) / 1000).toFixed(1), 's |', await run(`(() => { const g = game.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })()`)); await run(`game.auto = false; game.begin(); game.testing = true; 0`);
      return { send, run, bad };
    },
    async close() { proc.kill(); await wait(500); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome still holds a file; the system cleans its temp folder */ } },
  };
}
