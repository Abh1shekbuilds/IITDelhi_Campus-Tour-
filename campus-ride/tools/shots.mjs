// Takes the same pictures every time, so two versions can be compared.
// node tools/shots.mjs <folder> [address] [--level High] [--only text] [--part 1/2] [--size 1600x900] [--js file that returns a value]
// Views are in shots.json: p = camera, l = point it looks at, f = field of view, at = bike [x, z, direction], time 0-3 (morning, afternoon, evening, night), wet 0 or 1, weather 0-3 (clear, cloudy, light rain, heavy rain).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { chrome, options } from './chrome.mjs';
const o = options(['level', 'only', 'part', 'size', 'js']), [out, url = 'http://localhost:8137'] = o.rest; if (!out) { console.error('Give a folder for the pictures.'); process.exit(1); } mkdirSync(out, { recursive: true });
const C = await chrome(); let code = 0;
try {
  const G = await C.game(url, o.level, o.size?.split('x').map(Number));
  if (o.js) console.log(JSON.stringify(await G.run(readFileSync(o.js, 'utf8')), null, 1));
  else {
    let all = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8')).filter(v => !o.only || new RegExp(o.only, 'i').test(v.n)); all.sort((a, b) => (a.time ?? 1) - (b.time ?? 1) || (a.wet || 0) - (b.wet || 0)); const [i, n] = (o.part || '1/1').split('/').map(Number); all = all.slice(Math.round((i - 1) * all.length / n), Math.round(i * all.length / n)); let sky = '';
    for (const v of all) {
      if (v.at && !v.p) { const [x, z, h] = v.at, s = Math.sin(h), c = Math.cos(h); v.p = [x - 4.6 * s, 2, z - 4.6 * c]; v.l = [x + 4.5 * s, 1.2, z + 4.5 * c]; v.bike = 1; }
      const now = `${v.time ?? 1}/${v.wet || 0}/${v.weather || 0}`; if (now !== sky) await G.run(`game.setTime(${v.time ?? 1}); game.setWet(${v.wet || 0}); ${v.weather ? `game.setWeather?.(${v.weather});` : ''} 0`); sky = now; // the sky is the slow part
      await G.run(`(async () => { const v = ${JSON.stringify(v)}; document.getElementById('hud').style.visibility = v.hud ? '' : 'hidden'; game.P.place(...(v.at || [v.p[0], v.p[2], 0])); game.shot(v.p, v.l, v.f || 57, !v.bike); for (let i = 0; i < 28; i++) { game.frame(0.016); if (i % 14 === 13) await new Promise(r => setTimeout(r)); } })()`);
      writeFileSync(join(out, v.n + '.jpg'), Buffer.from((await G.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 })).result.data, 'base64'));
    }
    console.log(all.length, 'pictures');
  }
  console.log(G.bad.length ? `${G.bad.length} console problems:\n` + [...new Set(G.bad)].slice(0, 12).join('\n') : 'Console: empty'); if (G.bad.length) code = 1;
} catch (e) { code = 1; console.error(e.message); }
await C.close(); process.exit(code);
