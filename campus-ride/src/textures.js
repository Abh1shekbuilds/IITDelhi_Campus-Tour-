// All textures are drawn in code, so the game downloads no image files.
import * as THREE from 'three';
import { rng } from './geo.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function tex(c, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function speckle(g, w, h, n, a, r) { for (let i = 0; i < n; i++) { const v = r() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${a * r()})`; const s = 1 + r() * 3; g.fillRect(r() * w, r() * h, s, s); } }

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
