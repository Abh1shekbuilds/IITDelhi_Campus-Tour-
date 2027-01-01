// Building walls. The wall shader draws real recessed windows: it traces the view line into a 25 cm deep opening,
// so reveals, frames, glass, curtains and the shadow of the opening are correct from every angle, with no extra triangles.
import * as THREE from 'three';
import { LIB, GLSL, RELIEF, uni, patch, V, F } from '../rendering/library.js';

export const FLOOR = 3.6, BAY = 3.4;
// win = window rectangle inside one bay (x0, y0, x1, y1, as fractions); panes; depth in metres
const STYLE = {
  academic: { set: 'concrete', scale: 0.32, tint: [1.55, 1.42, 1.2], win: [0.06, 0.27, 0.94, 0.8], panes: 4, depth: 0.32, frame: [0.55, 0.52, 0.47], span: [1.18, 1.08, 0.94], lit: 0.4 },
  hostel: { set: 'brick', scale: 0.42, tint: [1.22, 1.0, 0.98], win: [0.24, 0.3, 0.76, 0.76], panes: 2, depth: 0.34, frame: [0.3, 0.25, 0.2], span: [1, 1, 1], lit: 0.55 },
  stone: { set: 'plaster', scale: 0.3, tint: [1.1, 0.84, 0.62], win: [0.2, 0.27, 0.8, 0.78], panes: 3, depth: 0.3, frame: [0.3, 0.27, 0.24], span: [1, 1, 1], ashlar: 1, lit: 0.4 },
  glass: { set: 'plaster', scale: 0.3, tint: [1.12, 1.06, 0.98], win: [0.03, 0.14, 0.97, 0.9], panes: 3, depth: 0.16, frame: [0.62, 0.64, 0.66], span: [1, 1, 1], lit: 0.5 },
  modern: { set: 'plaster', scale: 0.3, tint: [1.18, 0.98, 0.86], win: [0.24, 0.36, 0.76, 0.74], panes: 2, depth: 0.3, frame: [0.16, 0.17, 0.18], span: [1, 1, 1], lit: 0.4 },
  house: { set: 'plaster', scale: 0.34, tint: [1.2, 1.12, 1.02], win: [0.28, 0.3, 0.72, 0.77], panes: 2, depth: 0.22, frame: [0.42, 0.29, 0.2], span: [1, 1, 1], lit: 0.45 },
  lab: { set: 'plaster', scale: 0.3, tint: [1.04, 1.1, 1.06], win: [0.04, 0.5, 0.96, 0.84], panes: 5, depth: 0.2, frame: [0.5, 0.54, 0.55], span: [0.74, 0.86, 0.88], lit: 0.6 },
  office: { set: 'plaster', scale: 0.3, tint: [1.2, 1.16, 1.08], win: [0.03, 0.26, 0.97, 0.86], panes: 2, depth: 0.22, frame: [0.13, 0.15, 0.17], span: [0.42, 0.5, 0.58], lit: 0.35 },
  canteen: { set: 'plaster', scale: 0.34, tint: [1.36, 1.02, 0.56], win: [0.08, 0.27, 0.92, 0.66], panes: 2, depth: 0.36, frame: [0.16, 0.3, 0.24], span: [0.62, 0.3, 0.24], lit: 0.85 },
};
export const TRIM = { hostel: '#a9603f', stone: '#d2b88f', lab: '#8fa3a3', office: '#4d5a66', canteen: '#8c3b2c' };
export const STYLES = Object.keys(STYLE);

export function wallMaterial(name) {
  const S = STYLE[name], T = LIB[S.set], v3 = a => `vec3(${a.map(x => x.toFixed(3)).join(',')})`, m = new THREE.MeshStandardMaterial({ vertexColors: true });
  return patch(m, { wc: { value: T.c }, wn: { value: T.n }, wm: { value: T.m }, night: uni.night, sunDir: uni.sunDir, wet: uni.wet, time: uni.time, relief: uni.relief, ...(T.h && { wh: { value: T.h } }) }, s => {
    V(s, '#include <common>', '#include <common>\nattribute vec2 wall; varying vec2 vB, vW; varying vec3 wP, wN;'); V(s, '#include <fog_vertex>', '#include <fog_vertex>\n vB = uv; vW = wall; wP = position; wN = normal;'); s.vertexShader = '#define USE_UV\n' + s.vertexShader;
    F(s, '#include <common>', `#include <common>
      varying vec2 vB, vW; varying vec3 wP, wN; uniform sampler2D wc, wn, wm, wh; uniform float night, wet, time; 
#define SUN_DIR
uniform vec3 sunDir; vec3 bN; float bR, bM; vec3 bE;\n` + GLSL + RELIEF);
    F(s, '#include <color_fragment>', `
      vec3 N = normalize(wN), T = vec3(-N.z, 0., N.x); float bw = vW.x, seed = floor(vW.y * 64. + .5) / 64.; vec2 tu = vec2(vB.x * bw, wP.y); float far = length(vViewPosition);
      vec2 wu = tu * ${S.scale}, dx = dFdx(wu), dy = dFdy(wu); float cav = 1.;
      ${T.h ? `{ float deep = .016 * ${S.scale} * smoothstep(15., 8., far); vec3 E = normalize(cameraPosition - wP); if (relief > 0. && deep > 0.) { // mortar joints set back 16 mm
        wu = sink(wh, wu, dx, dy, -vec2(dot(E, T), E.y) / max(dot(E, N), .3) * deep); float sn = dot(sunDir, N); if (sn > 0.) cav = hollow(wh, wu, dx, dy, vec2(dot(sunDir, T), sunDir.y) / max(sn, .25) * deep); } }` : ''}
      vec3 tone = vColor.rgb; vec3 C = textureGrad(wc, wu, dx, dy).rgb * ${v3(S.tint)} * cav; vec3 nm = textureGrad(wn, wu, dx, dy).xyz * 2. - 1.; bR = textureGrad(wm, wu, dx, dy).g; bM = 0.; bE = vec3(0.);
      ${S.ashlar ? `{ vec2 a = tu / vec2(1.25, .6); a.x += step(1., mod(a.y, 2.)) * .5; vec2 c = floor(a), g = abs(fract(a) - .5); C *= .84 + .3 * h21(c + 3.); float j = smoothstep(.475, .492, max(g.x, g.y * .985)); C *= 1. - j * .45 * smoothstep(80., 20., far); }` : ''}
      C *= tone; C *= 1. - .34 * smoothstep(.84, 1., fract(vB.y)) * smoothstep(60., 25., far); // soft shadow under each floor band
      vec2 cell = floor(vB), b = fract(vB); float rnd = h21(cell + seed * 17.3); vec4 win = vec4(${S.win.map(x => x.toFixed(3)).join(',')});
      float has = step(.5, bw) * step(0., wP.y); vec2 px = fwidth(vB) * .75;
      vec2 ins = smoothstep(win.xy - px, win.xy + px, b) * smoothstep(win.zw + px, win.zw - px, b); float W = ins.x * ins.y * has;
      float yf = b.y; if (yf < win.y && has > .5) C *= ${v3(S.span)};
      // weather: streaks under sills and roof edge, damp at the foot, soft large stains
      float st = vn(vec2(tu.x * 2.6, wP.y * .22)); C *= 1. - .3 * smoothstep(.52, .9, st) * smoothstep(win.y, 0., yf) ; C *= mix(1., .62 + .3 * vn(tu * vec2(1.7, .8)), smoothstep(1.3, .0, wP.y)); C *= .88 + .24 * fbm(tu * .17 + seed * 9.);
      vec3 wall = C; bN = normalize(T * nm.x * .9 + vec3(0., nm.y * .9, 0.) + N * max(nm.z, .3));
      if (W > .003) {
        vec3 V = normalize(wP - cameraPosition); float vn_ = max(dot(V, -N), .04); vec2 size = vec2(bw, ${FLOOR.toFixed(2)}), o = vec2(dot(V, T), V.y) / vn_ * ${S.depth.toFixed(2)};
        vec2 q = b + o / size; vec3 c; float shade = 1.; vec2 lo = win.xy, hi = win.zw;
        float ln = dot(sunDir, N); vec2 sh = vec2(dot(sunDir, T), sunDir.y) / max(ln, .08) * ${S.depth.toFixed(2)} / size;
        if (q.x > lo.x && q.x < hi.x && q.y > lo.y && q.y < hi.y) {
          vec2 u = (q - lo) / (hi - lo); float pn = ${S.panes.toFixed(1)}; vec2 pc = vec2(fract(u.x * pn), u.y), md = vec2(min(pc.x, 1. - pc.x) / pn, min(u.y, 1. - u.y)) * (hi - lo) * size; float tr = abs(u.y - .7) * (hi.y - lo.y) * size.y, aw = fwidth(b.x) * bw * .8;
          float fr = smoothstep(.055 + aw, .055 - aw * .5, min(md.x, min(md.y, tr))); float pr = h21(cell * 3.1 + floor(u.x * pn) + seed);
          // a room behind the glass: the view line goes on to the back wall, a side wall, the floor or the ceiling
          vec3 eye = vec3(dot(V, T), V.y, vn_), at = vec3(q * size, 0.), box = vec3(step(0., eye.xy) * size, 2.6 + 1.6 * rnd), to = (box - at) / (abs(eye) + 1e-3) * sign(eye + 1e-5); float hit = min(to.x, min(to.y, to.z)); vec3 h = at + eye * hit; h /= vec3(size, box.z);
          vec3 paint = mix(vec3(.62, .58, .48), mix(vec3(.45, .55, .56), vec3(.6, .46, .4), step(.5, fract(rnd * 5.3))), step(.45, fract(rnd * 9.1))); float floor_ = step(h.y, .01), ceil_ = step(.99, h.y), back = step(.985, h.z);
          vec3 room = paint * mix(1., .45, floor_) * (1. - .35 * abs(h.x - .5)) * mix(.55, 1., smoothstep(0., .9, h.y)); room *= 1. - .72 * back * step(h.y, .3 + .28 * h21(floor(vec2(h.x * 5., rnd * 31.)))) * step(.35, h21(vec2(floor(h.x * 5.), rnd * 17.))); // shelves, beds and desks along the back wall
          float tube = ceil_ * step(abs(h.x - .5), .22) * step(abs(h.z - .5), .035); vec3 inside = room * mix(.17, .03, h.z); float cur = step(.62, pr) * step(1. - .25 - pr * .6, u.y); inside = mix(inside, mix(vec3(.42, .38, .3), vec3(.3, .16, .12), step(.88, pr)) * (.6 + .4 * sin(u.x * 90.)), cur * .7);
          c = mix(inside, ${v3(S.frame)} * .75, fr); bR = mix(.06 + .1 * step(.8, pr), .55, fr); bM = mix(.5 * (1. - cur * .6), 0., fr); bN = normalize(N + T * (h21(cell + 5.) - .5) * .05 * (1. - fr));
          vec2 qs = q + sh; shade = (qs.x > lo.x && qs.x < hi.x && qs.y < hi.y && ln > 0.) ? 1. : .5; if (fr < .5) c = mix(c, c * 1.6 + vec3(.03, .045, .06), .6 * (1. - cur));
          float on = step(1. - ${S.lit}, fract(rnd * 7.7 + seed)) * step(.18, pr); vec3 lamp = mix(vec3(1., .72, .4), vec3(.82, .92, 1.), step(.72, fract(rnd * 13.1))); bE = lamp * on * night * (1. - fr) * mix(room * (.35 + .65 * fract(rnd * 23.)) * (1.15 - .4 * abs(h.z - .5)) + tube * 2.5, mix(vec3(.42, .36, .26), vec3(.32, .17, .1), step(.88, pr)) * (.7 + .3 * sin(u.x * 90.)), cur) * .95;
        } else { bool side = q.x <= lo.x || q.x >= hi.x; c = wall * (side ? .8 : q.y >= hi.y ? .5 : 1.12); bN = side ? (q.x <= lo.x ? T : -T) : vec3(0., q.y >= hi.y ? -1. : 1., 0.); shade = side ? .85 : 1.; bR = .85; }
        C = mix(wall, c * shade, W);
      }
      diffuseColor.rgb = C * mix(1., .72, wet);`);
    F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(bR, bR * .55, wet * (.35 + .65 * smoothstep(.35, .75, vn(vec2(vB.x * vW.x * 3.1, wP.y * .3 + time * .22)))));'); F(s, '#include <metalnessmap_fragment>', 'float metalnessFactor = bM;');
    F(s, '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(bN, 0.)).xyz);'); F(s, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += bE;');
  });
}

// Real geometry that breaks up the walls near the rider: sunshades, sills, balconies with railings, air conditioners, pipes, vents, plinth.
export function wallDetails(g, a, p, b, n, rand, parts) { // parts = lists of places for the Blender parts
  const l = Math.hypot(p[0] - a[0], p[1] - a[1]); if (l < 2.6) return; const ux = (p[0] - a[0]) / l, uz = (p[1] - a[1]) / l, nx = uz, nz = -ux, S = STYLE[b.s], bw = l / Math.max(1, n), H = b.lv * FLOOR + 0.5;
  const ang = Math.atan2(nx, nz), part = (k, s, y, o = 0) => parts[k].push({ x: a[0] + ux * s + nx * o, z: a[1] + uz * s + nz * o, y, a: ang });
  const at = (s, y, o, w, h, d, c) => g.box(a[0] + ux * s + nx * o, y, a[1] + uz * s + nz * o, w, h, d, c, ux, uz), CON = b.s === 'hostel' ? '#cfc4b0' : b.s === 'stone' ? '#dcc6a0' : '#c9c0b0';
  at(l / 2, 0, 0.1, l + 0.2, 0.42, 0.24, '#a39b8c');
  for (let i = 0; i < n; i++) for (let k = 0; k < b.lv; k++) {
    const x0 = (i + S.win[0]) * bw, x1 = (i + S.win[2]) * bw, m = (x0 + x1) / 2, w = x1 - x0, y = k * FLOOR, top = y + S.win[3] * FLOOR, sill = y + S.win[1] * FLOOR, q = rand();
    const home = b.s === 'house' && k && i % 3 === 1 && l > 7; // homes get a small balcony with a steel rail
    if (home) { const y0 = y - 0.06; at(m, y0, 0.55, bw * 0.9, 0.13, 1.1, CON); parts.rail.push({ x: a[0] + ux * m + nx * 1.04, z: a[1] + uz * m + nz * 1.04, y: y0 + 0.13, a: ang, s: bw * 0.44 }); for (const e of [-1, 1]) at(m + e * bw * 0.44, y0 + 0.13, 0.55, 0.05, 0.9, 1.02, '#d9d2c4'); }
    if (b.s === 'hostel' && k && i % 2 === 0) { // balcony
      const bwid = bw * 0.86; at(m, y - 0.08, 0.62, bwid, 0.14, 1.24, CON); at(m, y + 0.06, 1.17, bwid, 0.86, 0.14, '#a2583f'); at(m, y + 0.92, 1.17, bwid + 0.06, 0.08, 0.22, CON); for (const e of [-1, 1]) at(m + e * bwid / 2.07, y + 0.06, 0.6, 0.14, 0.86, 1.1, '#a2583f');
      if (q > 0.6) at(m + (q - 0.8) * 2, y + 0.45, 1.24, 0.55, 0.62, 0.03, ['#b5473f', '#3f6aa8', '#d9d4c6', '#c99a3a', '#4f7d58'][q * 50 % 5 | 0]);
    } else if (b.s === 'canteen' && !k) { // striped awning and a serving counter; it ends below the name board
      const P = (s, o, y) => [a[0] + ux * s + nx * o, y, a[1] + uz * s + nz * o], e = bw / 6; for (let j = 0; j < 6; j++) { const s = i * bw + j * e, c = j % 2 ? '#f3ead8' : '#b23a2c', A = P(s, 1.15, 1.98), B = P(s + e, 1.15, 1.98), C = P(s + e, 0, 2.28), D = P(s, 0, 2.28); g.quad(A, B, C, D, c); g.quad(D, C, B, A, c); g.quad(P(s, 1.15, 1.8), P(s + e, 1.15, 1.8), B, A, c); }
      at(m, sill - 0.02, 0.26, w, 0.06, 0.5, '#6b4a33');
    } else if (b.s !== 'glass' && b.s !== 'office' && b.s !== 'lab') at(m, top + 0.04, 0.3, w + 0.3, 0.09, 0.6, CON);
    at(m, sill - 0.07, 0.05, w + 0.12, 0.07, 0.14, CON);
    if (q < 0.16 && b.s !== 'glass') { if (!home) part('ac', x0 + 0.5, sill - 0.74, 0.02); }
    if (q > 0.95) at(x1 + 0.12, top - 0.3, 0.02, 0.24, 0.24, 0.05, '#77736a');
  }
  for (let i = 1; i < n; i += 5) { at(i * bw, 0, 0.11, 0.11, H, 0.11, b.s === 'house' ? '#8f8a80' : '#7f7b73'); for (let y = 1.6; y < H; y += 2.4) at(i * bw, y, 0.09, 0.19, 0.05, 0.15, '#6b675f'); }
  if (n > 3 && rand() < 0.5) { const s = (1.5 + (rand() * (n - 2) | 0)) * bw + bw * 0.42; part('meter', s, 0, 0); }
}

export function entrance(g, parts, x, z, nx, nz, w, flush) { // steps, pillars, canopy and glass doors under the main name board
  const ux = -nz, uz = nx, at = (s, y, o, a, h, d, c) => g.box(x + ux * s + nx * o, y, z + uz * s + nz * o, a, h, d, c, ux, uz);
  const doors = (y, wide) => { const n = Math.max(1, Math.round(wide / 1.98)); for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * 1.98; parts.door.push({ x: x + ux * s + nx * 0.02, z: z + uz * s + nz * 0.02, y, a: Math.atan2(nx, nz) }); } };
  if (flush) {
    doors(0, w * .62);
    at(0,2.72,.12,w*.62+.25,.16,.22,'#b09e86');
    return;
  }
  for (let k = 0; k < 3; k++) at(0, 0, 1.35 + (2 - k) * 0.32, w + 1.2, 0.14 * (k + 1), 0.34 + (k === 2 ? 1.6 : 0) * 1, '#b9ad98'); at(0, 0, 0.7, w + 1.2, 0.42, 1.5, '#b9ad98');
  parts.roof(x, z).box(x + nx * 1.3, 2.86, z + nz * 1.3, w + 1.4, 0.2, 2.9, '#cbc1ae', ux, uz); /* with the buildings, so rain stops there */ at(0, 2.8, 2.72, w + 1.4, 0.32, 0.1, '#a9553c'); for (const s of [-1, 1]) at(s * (w / 2 + 0.3), 0.4, 2.45, 0.32, 2.46, 0.32, '#c5bba8');
  doors(0.42, w * 0.62); for (const s of [-1, 1]) parts.rail.push({ x: x + ux * s * (w / 2 + 0.3) + nx * 1.35, z: z + uz * s * (w / 2 + 0.3) + nz * 1.35, y: 0.42, a: Math.atan2(nx, nz) + Math.PI / 2, s: 0.95 });
}

export function sideDoor(g, parts, x, z, nx, nz) { // a plain door with a step and a small roof, for buildings without a name board
  const ux = nz, uz = -nx; g.box(x + nx * 0.5, 0, z + nz * 0.5, 2.3, 0.16, 1, '#a89e8d', ux, uz); parts.roof(x, z).box(x + nx * 0.62, 2.78, z + nz * 0.62, 2.7, 0.14, 1.24, '#cbc1ae', ux, uz); parts.door.push({ x: x + nx * 0.02, z: z + nz * 0.02, y: 0.16, a: Math.atan2(nx, nz) });
}
