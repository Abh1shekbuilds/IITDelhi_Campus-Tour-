// All textures are drawn in code, so the game downloads no image files.
import * as THREE from 'three';
import { rng } from './geo.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function tex(c, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function speckle(g, w, h, n, a, r) { for (let i = 0; i < n; i++) { const v = r() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${a * r()})`; const s = 1 + r() * 3; g.fillRect(r() * w, r() * h, s, s); } }

const C = 128, N = 4; // one tile = 4 bays x 4 floors, 128 px each
export const TILE = N;

// Each style draws one bay. win() draws glass in the colour, shine and night-light layers together.
const STYLES = {
  academic: { base: '#c9bfac', bay(d, x, y) {
    d.fill('#b3a994', x, y + 100, C, 28); d.fill('#ddd5c4', x, y + 98, C, 5);
    d.win(x + 4, y + 18, C - 8, 66, 4); for (let i = 0; i < 4; i++) { d.fill('#d8cfbd', x + i * 32, y, 9, C); d.fill('rgba(0,0,0,.28)', x + i * 32 + 9, y + 16, 5, 70); }
    d.fill('rgba(0,0,0,.35)', x, y + 14, C, 7); } },
  hostel: { base: '#b5694d', bay(d, x, y, r) {
    d.brick(x, y); d.fill('#d9cdb8', x, y + 114, C, 14); d.fill('rgba(0,0,0,.3)', x, y, C, 5);
    d.fill('#cfc3ae', x + 14, y + 26, 44, 64); d.win(x + 18, y + 30, 36, 56, 2);
    d.fill('#7a4636', x + 74, y + 20, 42, 94); d.win(x + 79, y + 24, 32, 88, 1); d.fill('#e2d8c6', x + 68, y + 78, 54, 34);
    if (r() > 0.55) d.fill(['#c94f4f', '#4f7fc9', '#e0b04a', '#f1efe8'][r() * 4 | 0], x + 76 + r() * 16, y + 66, 16, 22); } },
  stone: { base: '#d6bf98', bay(d, x, y, r) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) d.fill(`rgba(${r() > .5 ? '255,240,215' : '110,75,40'},${.05 + r() * .09})`, x + i * 32 + (j % 2) * 16, y + j * 16, 31, 15);
    d.fill('#e9dcc3', x, y + 112, C, 9); d.fill('rgba(60,35,15,.35)', x, y + 121, C, 7); d.fill('#ead9bb', x + 20, y + 26, 88, 70); d.win(x + 25, y + 31, 78, 60, 3); } },
  glass: { base: '#dcd8ce', bay(d, x, y) {
    d.win(x, y + 2, C, 98, 4, '#3f6473'); d.fill('#e4dfd3', x, y + 100, C, 28); d.fill('rgba(0,0,0,.25)', x, y + 122, C, 6); d.fill('#c9c4b8', x, y, 7, C); } },
  house: { base: '#efe6d6', bay(d, x, y, r) {
    d.fill('rgba(0,0,0,.10)', x, y + 118, C, 10); d.fill('rgba(255,255,255,.5)', x, y + 114, C, 4);
    d.fill('#fbf6ec', x + 32, y + 32, 64, 58); d.win(x + 37, y + 37, 54, 48, 2); d.fill('#cfc5b4', x + 24, y + 20, 80, 8); d.fill('rgba(0,0,0,.3)', x + 30, y + 28, 68, 6);
    if (r() > 0.6) { d.fill('#e8e8e4', x + 100, y + 66, 24, 18); d.fill('#8d918f', x + 104, y + 69, 13, 12); } } },
};

export function facade(name) {
  const S = STYLES[name], r = rng(name.length * 77 + 5), W = C * N;
  const [ca, a] = canvas(W, W), [cs, s] = canvas(W, W), [ce, e] = canvas(W, W);
  a.fillStyle = S.base; a.fillRect(0, 0, W, W); s.fillStyle = 'rgb(0,225,0)'; s.fillRect(0, 0, W, W); e.fillStyle = '#000'; e.fillRect(0, 0, W, W);
  speckle(a, W, W, 5000, 0.07, r);
  const d = {
    fill(c, x, y, w, h) { a.fillStyle = c; a.fillRect(x, y, w, h); if (!c.startsWith('rgba')) { s.fillStyle = 'rgb(0,215,0)'; s.fillRect(x, y, w, h); e.fillStyle = '#000'; e.fillRect(x, y, w, h); } },
    brick(x, y) { for (let j = 0; j < 16; j++) for (let i = 0; i < 8; i++) { a.fillStyle = `rgba(${r() > .5 ? '235,160,125' : '90,35,22'},${.06 + r() * .16})`; a.fillRect(x + i * 16 + (j % 2) * 8, y + j * 8, 15, 7); } },
    win(x, y, w, h, n, col = '#2f3f47') {
      a.fillStyle = col; a.fillRect(x, y, w, h); s.fillStyle = 'rgb(0,40,170)'; s.fillRect(x, y, w, h);
      const lit = r() > 0.52, warm = ['#ffd08a', '#ffe3b0', '#dfeaff'][r() * 3 | 0];
      for (let i = 0; i < n; i++) { if (r() > 0.6) { a.fillStyle = 'rgba(235,225,205,.35)'; a.fillRect(x + i * w / n, y, w / n, h * (.2 + r() * .5)); } if (lit && r() > 0.2) { e.fillStyle = warm; e.fillRect(x + i * w / n, y, w / n, h); } }
      for (let i = 0; i <= n; i++) { a.fillStyle = '#d9d4c8'; a.fillRect(x + i * w / n - 1.5, y, 3, h); }
      a.fillRect(x, y + h * .3, w, 2.5);
    } };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) S.bay(d, i * C, j * C, r);
  return new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(ca, true), roughnessMap: tex(cs), metalnessMap: null, roughness: 1, metalness: 0, emissiveMap: tex(ce, true), emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1 });
}

export function asphalt() {
  const r = rng(3), [c, g] = canvas(512, 512); g.fillStyle = '#6f6d6b'; g.fillRect(0, 0, 512, 512); speckle(g, 512, 512, 26000, 0.07, r);
  for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(30,28,28,.35)'; g.lineWidth = 1.5; g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let k = 0; k < 9; k++) g.lineTo(x += r() * 40 - 20, y += r() * 40 - 8); g.stroke(); }
  return tex(c, true);
}
export function pavers() {
  const r = rng(9), [c, g] = canvas(256, 256); g.fillStyle = '#a58f7c'; g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { g.fillStyle = ['#c9ab90', '#c29f86', '#d1b79d', '#b98f78'][r() * 4 | 0]; g.fillRect(i * 64 + (j % 2) * 32 + 1.5, j * 32 + 1.5, 61, 29); if (j % 2) g.fillRect(i * 64 - 32 + 1.5, j * 32 + 1.5, 61, 29); }
  speckle(g, 256, 256, 3000, 0.1, r); return tex(c, true);
}
export function noise() { // soft tiling noise that breaks up the ground colour
  const r = rng(21), [c, g] = canvas(256, 256); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (const [n, s, al] of [[90, 46, .10], [500, 14, .13], [4200, 2.4, .3]]) for (let i = 0; i < n; i++) {
    const x = r() * 256, y = r() * 256, v = r() > .5 ? 255 : 0, q = s * (.5 + r()); g.fillStyle = `rgba(${v},${v},${v},${al * r()})`;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) if (x + ox > -q && x + ox < 256 + q && y + oy > -q && y + oy < 256 + q) { g.beginPath(); g.arc(x + ox, y + oy, q, 0, 7); g.fill(); }
  }
  return tex(c, false);
}
export function glow(back) { const [c, g] = canvas(128, 128); if (back) { g.fillStyle = back; g.fillRect(0, 0, 128, 128); } const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,214,150,.9)'); q.addColorStop(.35, 'rgba(255,190,110,.35)'); q.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return tex(c, true, false); }
export async function lettering([top, low]) { // wall lettering on a clear background: Devanagari line above, Latin line below
  try { const f = new FontFace('CampusDeva', 'url(fonts/noto-sans-devanagari-devanagari-700-normal.woff2)'); document.fonts.add(await f.load()); } catch { /* the system font is used */ }
  const [c, g] = canvas(2048, 400), fit = (t, font, y, w) => { let s = 190; do g.font = `${font.replace('$', s)}`; while (g.measureText(t).width > w && (s -= 2) > 20); g.fillStyle = 'rgba(90,55,30,.45)'; g.fillText(t, 1028, y + 5); g.fillStyle = '#3a2417'; g.fillText(t, 1024, y); };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; fit(top, '700 $px CampusDeva, "Nirmala UI", "Kohinoor Devanagari", sans-serif', 180, 1960); fit(low, '800 $px Overpass, "Arial Narrow", Arial, sans-serif', 345, 1990); return tex(c, true, false);
}
export async function banner(text, bg, fg) { // one-line name board, Hindi and English together
  try { if (!document.fonts.check('20px CampusDeva')) { const f = new FontFace('CampusDeva', 'url(fonts/noto-sans-devanagari-devanagari-700-normal.woff2)'); document.fonts.add(await f.load()); } } catch { /* the system font is used */ }
  const [c, g] = canvas(2048, 160); g.fillStyle = bg; g.fillRect(0, 0, 2048, 160); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 104; do g.font = `700 ${s}px Overpass, CampusDeva, "Nirmala UI", Arial, sans-serif`; while (g.measureText(text).width > 1960 && (s -= 3) > 20); g.fillText(text, 1024, 86); return tex(c, true, false);
}
export function plate(t) { const [c, g] = canvas(256, 256); g.fillStyle = '#1f4fa3'; g.fillRect(0, 0, 256, 256); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 6; g.strokeRect(12, 12, 232, 232); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 170px Overpass, Arial, sans-serif'; g.fillText(t, 128, 140); return tex(c, true, false); }
export function sign(text, bg = '#0b5d3a', fg = '#fff') {
  const [c, g] = canvas(1024, 160); g.fillStyle = bg; g.fillRect(0, 0, 1024, 160); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = 104; do g.font = `800 ${s}px Overpass, "Arial Narrow", Arial, sans-serif`; while (g.measureText(text).width > 960 && (s -= 4)); g.fillText(text, 512, 88); return tex(c, true, false);
}
