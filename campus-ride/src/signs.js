// Name boards for every named building, cafe and shop. One picture sheet and one mesh, so all boards cost one draw call.
// The boards show plain names and simple symbols. Official logos are image files you add yourself (see README, "Add logos").
import * as THREE from 'three';
import { Geo, closest, cross, inPoly } from './geo.js';

const CW = 512, CH = 96, COLS = 4, ROWS = 32;
const KINDS = [ // first match wins: words in the name, board colour, text colour, symbol
  [/cafe|café|cafeteria|coffee|nescafe|tea |southy|amul|foods|mess\b|dairy/i, '#5a2e1c', '#fff3dc', 'cup'],
  [/bank/i, '#1d3557', '#ffffff', 'pillars'],
  [/library/i, '#6d2b22', '#fff3dc', 'book'],
  [/hostel|house|himadri|apartments|bhawan/i, '#1f4fa3', '#ffffff', 'bed'],
  [/repair|workshop/i, '#3a4046', '#ffd21f', 'gear'],
  [/store|safal|hpmc|fabindia|photocopy|baqsa/i, '#2d5b3b', '#ffffff', 'bag'],
  [/./, '#e9dfca', '#2a231a', 'hall'],
];
const kindOf = n => KINDS.find(k => k[0].test(n));

function symbol(g, k, x, y, c) { // simple original symbols, about 56 px
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = c; g.lineWidth = 6; g.lineJoin = g.lineCap = 'round'; g.beginPath();
  if (k === 'cup') { g.moveTo(-22, -10); g.lineTo(-17, 22); g.lineTo(11, 22); g.lineTo(16, -10); g.closePath(); g.moveTo(17, -2); g.quadraticCurveTo(32, 2, 13, 13); g.moveTo(-10, -20); g.lineTo(-10, -26); g.moveTo(4, -20); g.lineTo(4, -26); }
  if (k === 'pillars' || k === 'hall') { g.moveTo(-26, -8); g.lineTo(0, -26); g.lineTo(26, -8); g.closePath(); for (const i of [-17, 0, 17]) { g.moveTo(i, -2); g.lineTo(i, 16); } g.moveTo(-26, 24); g.lineTo(26, 24); }
  if (k === 'book') { g.moveTo(0, -14); g.quadraticCurveTo(-14, -24, -28, -18); g.lineTo(-28, 18); g.quadraticCurveTo(-14, 12, 0, 22); g.quadraticCurveTo(14, 12, 28, 18); g.lineTo(28, -18); g.quadraticCurveTo(14, -24, 0, -14); g.lineTo(0, 20); }
  if (k === 'bed') { g.moveTo(-28, -18); g.lineTo(-28, 20); g.moveTo(-28, 10); g.lineTo(28, 10); g.lineTo(28, 20); g.moveTo(28, 10); g.lineTo(28, -2); g.lineTo(-6, -2); g.lineTo(-6, 8); g.moveTo(-14, -4); g.arc(-17, -4, 4, 0, 7); }
  if (k === 'gear') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(Math.cos(a) * 17, Math.sin(a) * 17); g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); } g.moveTo(17, 0); g.arc(0, 0, 17, 0, 7); }
  if (k === 'bag') { g.rect(-20, -8, 40, 32); g.moveTo(-10, -8); g.quadraticCurveTo(0, -36, 10, -8); }
  g.stroke(); g.restore();
}

export function buildSigns(scene, D, W, solid, door) {
  const sheet = document.createElement('canvas'); sheet.width = CW * COLS; sheet.height = CH * ROWS; const g = sheet.getContext('2d'), faces = new Geo(), wood = new Geo(), cells = new Map(); g.textBaseline = 'middle';
  const cell = name => {
    if (cells.has(name)) return cells.get(name); const i = cells.size; if (i >= COLS * ROWS) return null; const x = i % COLS * CW, y = Math.floor(i / COLS) * CH, [, bg, fg, sym] = kindOf(name);
    g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.fillStyle = bg; g.fillRect(x, y, CW, CH); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 8, y + 8, CW - 16, CH - 16); symbol(g, sym, x + 54, y + CH / 2, fg);
    let s = 46; g.fillStyle = fg; do g.font = `800 ${s}px Overpass, Arial, sans-serif`; while (g.measureText(name).width > CW - 124 && --s > 25);
    const lines = []; if (g.measureText(name).width > CW - 124) { let l = ''; for (const w of name.split(' ')) { if (l && g.measureText(l + ' ' + w).width > CW - 124) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } lines.push(l); } else lines.push(name);
    if (lines.length > 1) g.font = `800 ${lines.length > 2 ? 21 : 25}px Overpass, Arial, sans-serif`; lines.slice(0, 3).forEach((l, k) => g.fillText(l, x + 98, y + CH / 2 + 3 + (k - (Math.min(3, lines.length) - 1) / 2) * 27)); g.restore();
    const u0 = x / sheet.width, u1 = (x + CW) / sheet.width, v0 = 1 - (y + CH) / sheet.height, v1 = 1 - y / sheet.height, uv = [u0, v0, u1, v0, u1, v1, u0, v1]; cells.set(name, uv); return uv;
  };
  // Board facing (nx,nz), bottom at y.
  const board = (name, x, y, z, nx, nz, w, back = true) => { const uv = cell(name); if (!uv) return; const h = w * CH / CW, ux = nz, uz = -nx, P = (a, b, o) => [x + ux * a * w / 2 + nx * o, y + b * h, z + uz * a * w / 2 + nz * o]; faces.quad(P(-1, 0, 0.09), P(1, 0, 0.09), P(1, 1, 0.09), P(-1, 1, 0.09), '#fff', uv); if (back) wood.box(x, y - 0.06, z, w + 0.12, h + 0.12, 0.14, '#4a4038', ux, uz); return h; };
  const logo = (file, x, y, z, nx, nz, size) => new THREE.TextureLoader().load(file, t => { // only appears when you add the file
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const k = t.image.width / t.image.height, m = new THREE.Mesh(new THREE.PlaneGeometry(size * Math.min(1, k), size / Math.max(1, k)), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.6 })); m.position.set(x + nx * 0.22, y + size / 2, z + nz * 0.22); m.rotation.y = Math.atan2(nx, nz); scene.add(m);
  }, undefined, () => console.warn('Logo file not found: ' + file));
  const stand = (name, x, z, nx, nz, w, file) => { // board on two posts
    const ux = nz, uz = -nx, h = board(name, x, 1.15, z, nx, nz, w); board(name, x, 1.15, z, -nx, -nz, w, false); for (const a of [-1, 1]) { const px = x + ux * a * w * 0.42, pz = z + uz * a * w * 0.42; wood.box(px, 0, pz, 0.16, 1.2 + h, 0.2, '#4a4038', ux, uz); }
    W.walls.seg({ ax: x - ux * w / 2, az: z - uz * w / 2, bx: x + ux * w / 2, bz: z + uz * w / 2, h: 2 }); if (file) logo(file, x, 1.3 + h, z, nx, nz, w * 0.4);
  };
  const clear = (x, z) => !W.polys.some(p => inPoly(x, z, p)) && !W.walls.near(x, z, 2.5, s => closest(x, z, s).d < 1.6) && !W.roads.near(x, z, 12, s => closest(x, z, s).d < s.r.w / 2 + 1.2) && !W.posts.near(x, z, 2, p => Math.hypot(p.x - x, p.z - z) < p.r + 1.4);
  // Test across the sign / portico, not just the entrance midpoint.
  const room = (x,z,nx,nz,w,depth) => {
    for(let t=-w/2;t<=w/2+0.001;t+=w/10) {
      for (const h of [0,depth*.5,depth]) {
        const a=x+t*nz+nx*h,b=z-t*nx+nz*h;
        if(W.roads.near(a,b,13,r=>closest(a,b,r).d<r.r.w/2+.47)) return false;
      }
    }
    return true;
  };
  const placed = [], indoor = []; let n = 0;

  for (const b of W.named) {
    const src = D.buildings.find(q => q.id === b.id), file = src.logo; if (src.nosign) continue;
    if (W.polys.some(p => p !== b.r && inPoly(b.x, b.z, p))) { indoor.push({ n: b.n, x: b.x, z: b.z, logo: file, far: 40 }); continue; } // a cafe inside a larger building: board goes outside
    if (b.model === 'main' && file && W.emblem) { const [x, z, nx, nz, y, s] = W.emblem; logo(file, x, y - s / 2, z, nx, nz, s); }
    if (b.boards) { for (const [x, y, z, nx, nz, w] of b.boards) { board(b.n, x, y, z, nx, nz, w); if (file && !W.emblem) logo(file, x, y + w * CH / CW + 0.4, z, nx, nz, w * 0.34); } const [bx, , bz, nx, nz] = b.boards[0]; placed.push({ n: b.n, x: bx, z: bz, nx, nz }); n++; continue; }
    // best wall: long enough, close to a road, with nothing in between
    let best = null; b.r.forEach((p, i) => {
      const a = b.r[(i || b.r.length) - 1], l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l < 2.2) return; const nx = (p[1] - a[1]) / l, nz = -(p[0] - a[0]) / l, mx = (a[0] + p[0]) / 2, mz = (a[1] + p[1]) / 2, q = W.nearestRoad(mx + nx * 2, mz + nz * 2, { r: 90, inside: false }); if (!q) return;
      const face = ((q.x - mx) * nx + (q.z - mz) * nz) / (Math.hypot(q.x - mx, q.z - mz) || 1), ray = { ax: mx + nx * 0.4, az: mz + nz * 0.4, bx: q.x, bz: q.z }, blocked = W.walls.near((mx + q.x) / 2, (mz + q.z) / 2, q.d / 2 + 2, s => cross(ray, s) >= 0), score = q.d + (1 - face) * 35 + (blocked ? 60 : 0) - Math.min(l, 22) * 0.9; if (!best || score < best.score) best = { score, l, nx, nz, mx, mz, q };
    });
    if (!best) continue; const { l, nx, nz, mx, mz } = best;
    if (b.model) { // hand-made fronts are not flat: use a board on posts in front
      if (b.model === 'library' || b.model === 'sports') { placed.push({ n: b.n, x: mx, z: mz }); n++; continue; } for (let o = 5; o < 26; o += 1.5) { const x = mx + nx * o, z = mz + nz * o; if (clear(x, z) && room(x,z,nx,nz,5,0)) { stand(b.n, x, z, nx, nz, 5, file); n++; placed.push({ n: b.n, x, z, nx, nz }); break; } } continue;
    }
    const w = Math.min(l * 0.8, src.lv === 1 ? 5 : 7.5), y = src.lv === 1 ? 2.35 : l > 9 ? 3.25 : 2.95; const hasDoor=src.lv>1 && l>9 && door;
    const width=Math.min(6,l*.5), deep=hasDoor && room(mx,mz,nx,nz,width+1.4,2.8);
    if (hasDoor) door(mx,mz,nx,nz,width,!deep);
    if (deep) { const ux = -nz, uz = nx, P = (s, o) => [mx + ux * s + nx * o, mz + uz * s + nz * o], e = Math.min(6, l * 0.5) / 2 + 0.3; for (const s of [-e, e]) { const [px, pz] = P(s, 2.45); W.posts.add({ x: px, z: pz, r: 0.24 }, px - 0.5, pz - 0.5, px + 0.5, pz + 0.5); } } const o = deep ? 2.62 : src.s === 'hostel' ? 1.34 : hasDoor ? 0.27 : 0.48; board(b.n, mx + nx * o, y, mz + nz * o, nx, nz, w); /* hostel boards hang on the balconies */ if (file) logo(file, mx + nx * 0.86, y + w * CH / CW + 0.2, mz + nz * 0.86, nx, nz, w * 0.34); placed.push({ n: b.n, x: mx, z: mz, nx, nz }); n++;
  }
  for (const p of [...indoor, ...(D.places || [])]) { // cafes and shops that the map shows as a point, with no building outline
    if (placed.some(q => q.n === p.n && Math.hypot(q.x - p.x, q.z - p.z) < 60)) continue; const q = W.nearestRoad(p.x, p.z, { r: 120, inside: false }); let done = false;
    for (let r = 0; r < (p.far || 14) && !done; r += 1) for (let a = 0; a < 12 && !done; a++) { const x = p.x + Math.cos(a / 6 * Math.PI) * r, z = p.z + Math.sin(a / 6 * Math.PI) * r; if (!clear(x, z)) continue; const l = q ? Math.hypot(q.x - x, q.z - z) || 1 : 1; if(!room(x,z,q?(q.x-x)/l:0,q?(q.z-z)/l:1,3.4,0)) continue; stand(p.n, x, z, q ? (q.x - x) / l : 0, q ? (q.z - z) / l : 1, 3.4, p.logo); const old = W.named.find(b => b.n === p.n && p.far); if (old) Object.assign(old, { x, z, h: 2, small: 1 }); else W.named.push({ n: p.n, x, z, h: 2, r: [], small: 1 }); placed.push({ n: p.n, x, z, nx: q ? (q.x - x) / l : 0, nz: q ? (q.z - z) / l : 1 }); n++; done = true; }
  }
  const t = new THREE.CanvasTexture(sheet); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(faces.build(), W.mats.sign = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0 })), f = new THREE.Mesh(wood.build(), solid); f.castShadow = f.receiveShadow = m.receiveShadow = true; scene.add(m, f); W.signs = placed; return n;
}
