// Ground and road surfaces. Slope, road distance, leaf litter and noise decide where grass, dry soil and gravel appear.
import * as THREE from 'three';
import { LIB, GLSL, POOL, RELIEF, uni, patch, V, F } from '../rendering/library.js';
import { FIELD_GLSL } from './field.js';

// Ground is drawn after buildings and trees, top layer first. The stencil mark lets only the first layer colour a pixel,
// so nothing hidden is coloured and overlapping layers never flicker. A higher order still wins.
export const layer = (mesh, order) => { mesh.renderOrder = -order; Object.assign(mesh.material, { depthTest: true, depthWrite: true, depthFunc: THREE.LessDepth, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }); mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh; };
const world = s => { V(s, '#include <common>', '#include <common>\nvarying vec3 wP;'); V(s, '#include <fog_vertex>', '#include <fog_vertex>\n wP = (modelMatrix * vec4(transformed, 1.)).xyz;'); };

export function groundMaterial(areaMap, raised) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, color: '#fff' });
  return patch(m, { field: uni.field, roof: uni.roof, fbox: uni.fbox, area: { value: areaMap }, gc: { value: LIB.grass.c }, gn: { value: LIB.grass.n }, dc: { value: LIB.dirt.c }, dn: { value: LIB.dirt.n }, sc: { value: LIB.soil.c }, vc: { value: LIB.gravel.c }, vn_: { value: LIB.gravel.n }, vh: { value: LIB.gravel.h }, treeEdge: uni.treeEdge, relief: uni.relief, wetAll: uni.wet, cam: uni.cam }, s => {
    world(s);
    if (raised) { V(s, '#include <common>', '#include <common>\n' + FIELD_GLSL + 'uniform vec3 cam;'); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n { vec2 q = (modelMatrix * vec4(position, 1.)).xz; float e = max(abs(q.x - cam.x), abs(q.y - cam.z)); transformed.y += fld(q).r * HMAX * smoothstep(78., 60., e); }'); }
    F(s, '#include <common>', '#include <common>\nvarying vec3 wP; uniform sampler2D area, gc, gn, dc, dn, sc, vc, vn_, vh; uniform float wetAll, treeEdge, relief;\n' + FIELD_GLSL + GLSL);
    F(s, '#include <map_fragment>', `
${raised ? '' : 'if (max(abs(wP.x - cameraPosition.x), abs(wP.z - cameraPosition.z)) < 76.) discard; // the raised ground near the camera covers this'}
      float wet = wetAll * open(wP.xz);
      vec2 p = wP.xz; vec4 f = fld(p); float far = length(vViewPosition), rd = (f.g * 255. - 128.) / 8.; if (rd < -1.3) discard; // the road covers this
      float n1 = fbm(p * .035), n2 = fbm(p * .31 + 5.), n3 = vn(p * 2.3);
      vec3 A = texture2D(area, vec2((p.x - fbox.x) / fbox.z, 1. - (p.y - fbox.y) / fbox.w)).rgb; float isG = smoothstep(.002, .02, f.a);
      vec2 r2 = mat2(.8, .6, -.6, .8) * p;
      vec3 G = mix(texture2D(gc, p * .42).rgb, texture2D(gc, r2 * .19).rgb, smoothstep(.35, .65, n2)); G *= mix(vec3(1.12, 1.02, .8), vec3(.86, 1.0, .82), n1) * mix(1., .78 + n3 * .3, .7); G = mix(G, G * vec3(1.5, 1.22, .85), smoothstep(.46, .76, fbm(p * .11 + 2.)) * .75); G = mix(vec3(dot(G, vec3(.35, .5, .15))) * vec3(1.06, 1., .72), G, .72); // Delhi lawns are dusty, not neon
      vec3 S = mix(texture2D(dc, p * .33).rgb * vec3(1.12, 1., .84), texture2D(sc, r2 * .3).rgb * .82, smoothstep(.3, .7, fbm(p * .16)) * .75);
      vec2 e = vec2(1.2, 0.); vec2 tilt = far < 90. ? vec2(fld(p + e.xy).r - fld(p - e.xy).r, fld(p + e.yx).r - fld(p - e.yx).r) * HMAX / 2.4 : vec2(0.); float slope = length(tilt);
      float gw = f.a + (n2 - .5) * .75 + (dot(G, vec3(.4)) - .12) * .9; gw -= smoothstep(1.7, .1, rd) * .8; gw -= smoothstep(.05, .13, slope) * .35; gw = smoothstep(.24, .5, gw);
      vec3 L = mix(S, vec3(.23, .14, .07) * (.6 + n3), smoothstep(.45, .95, f.b * (.6 + n2 * .8)) * .55);
      vec3 C = mix(L, G, gw); vec3 H = A * (.72 + .56 * n2) * mix(1., dot(texture2D(dc, p * .6).rgb, vec3(1.3)), .5);
      C = mix(H, C, isG);
      // loose stones on the road shoulder and on bare soil. Height decides who wins: tall stones stand out first, soil fills the gaps
      vec2 su = r2 * 1.35; float stone = 0.; if (relief > 0.) { // left out on Low
      float sh = texture2D(vh, su).r, want = smoothstep(2.4, .1, rd) * (.22 + .62 * smoothstep(.3, .75, vn(p * .8 + 11.) * .65 + n3 * .35)) + smoothstep(.62, .85, vn(p * .11 + 17.)) * (1. - gw) * .5;
      want *= max(isG, smoothstep(.9, .3, rd)) * (1. - gw * .75); stone = smoothstep(.0, .16, want * 1.25 + sh * .6 - .85);
      C *= 1. - .4 * smoothstep(-.22, .0, want * 1.25 + sh * .6 - .85) * (1. - stone); C = mix(C, texture2D(vc, su).rgb * vec3(1.02, .94, .82) * mix(.8, 1.1, n3), stone); }
      C *= 1. - .38 * f.b * smoothstep(treeEdge * .85, treeEdge * 1.2, far); // canopy shade beyond the live shadows
      diffuseColor.rgb = C * mix(1., .62, wet);`);
    F(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.96, .5, wet * (1. - gw * .6) * smoothstep(.35, .7, n1 + .2));');
    F(s, '#include <normal_fragment_maps>', `
      { vec3 a = texture2D(gn, p * .42).xyz * 2. - 1., b = texture2D(dn, p * .33).xyz * 2. - 1.; vec2 k = mix(b.xy * .9, a.xy * 1.1, gw); vec2 q = relief > 0. ? texture2D(vn_, su).xy * 2. - 1. : vec2(0.); k = mix(k, vec2(.8 * q.x + .6 * q.y, -.6 * q.x + .8 * q.y) * 1.3, stone) * smoothstep(90., 20., far) * mix(.35, 1., max(isG, stone));
        vec2 g = tilt; normal = normalize((viewMatrix * vec4(normalize(vec3(k.x - g.x * 1.5, 1., k.y - g.y * 1.5)), 0.)).xyz); }`);
  });
}

export function roadMaterial(kind) { // 'road' | 'foot' | 'kerb' | 'paint' | 'sand'
  const L = kind === 'foot' ? LIB.pavers : kind === 'kerb' ? LIB.concrete : LIB.asphalt, m = new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: kind === 'paint' || kind === 'sand' });
  return patch(m, { field: uni.field, roof: uni.roof, fbox: uni.fbox, rc: { value: L.c }, rn: { value: L.n }, rm: { value: L.m }, dc: { value: LIB.dirt.c }, wetAll: uni.wet, treeEdge: uni.treeEdge, relief: uni.relief, sunDir: uni.sunDir, level: uni.pool, rain: uni.rain, time: uni.time, ...(L.h && { rh: { value: L.h } }) }, s => {
    world(s); F(s, '#include <common>', '#include <common>\nvarying vec3 wP; uniform sampler2D rc, rn, rm, dc, rh; \n#define SUN_DIR\nuniform vec3 sunDir; uniform float wetAll, treeEdge; float pud; uniform float level, rain, time;\n' + FIELD_GLSL + GLSL + POOL + RELIEF);
    F(s, '#include <map_fragment>', 'float wet = wetAll * open(wP.xz);\n' + {
      road: `vec2 p = wP.xz; vec4 f = fld(p); float e = -(f.g * 255. - 128.) / 8.; float far = length(vViewPosition), n = fbm(p * .5), big = fbm(p * .045 + 3.), fine = vn(p * 9.);
        vec3 C = mix(texture2D(rc, p * .28).rgb, texture2D(rc, p.yx * .113).rgb, .4) * mix(.62, 1.06, big);
        vec2 q = floor(p / vec2(5.3, 3.1) + n * .12); float pt = step(.93, h21(q)); vec2 pf = abs(fract(p / vec2(5.3, 3.1) + n * .12) - .5); C *= 1. - pt * .38 * smoothstep(.5, .47, max(pf.x, pf.y)); // repair patches
        float cr = abs(vn(p * .55) - vn(p * .55 + 11.)) ; float ck = smoothstep(.012, .0, abs(cr - .05 - (fine - .5) * .05)) * smoothstep(.5, .72, vn(p * .31 + 40.)) * smoothstep(.35, .6, vn(p * 1.7 + 9.)) * smoothstep(30., 8., far); C *= 1. - ck * .5; // cracks
        float wear = smoothstep(.9, 1.6, e) * smoothstep(2.9, 2.0, e); C *= 1. + wear * .10; C *= 1. - smoothstep(.62, .8, fbm(p * .9 + 20.)) * .16; // tyre polish, oil
        { vec2 hc = floor(p / 4.3), hr = vec2(h21(hc + 3.1), h21(hc + 8.7)); float hk = h21(hc + 17.3), hd = length((fract(p / 4.3) - .25 - hr * .5) * 4.3) + (fine - .5) * .22; if (hk > .8 && far < 45.) { float in1 = smoothstep(.0, .5, e - .5); if (hk > .93) { C = mix(C, texture2D(dc, p * .6).rgb * .42, smoothstep(.42, .30, hd) * in1); C *= 1. + .25 * smoothstep(.1, .0, abs(hd - .44)) * in1; } else C *= 1. - .5 * smoothstep(.34, .05, hd) * in1; } } // small shallow potholes and oil drips, painted on: the bike does not feel them
        float dst = smoothstep(1.15, .0, e + (n - .5) * 1.5); C = mix(C, texture2D(dc, p * .33).rgb * vec3(1.05, .95, .8), dst * .85); C = mix(C, C * vec3(1.12, 1.02, .88), .35); C *= 1. - .3 * f.b * smoothstep(treeEdge * .85, treeEdge * 1.2, far);
        pud = pool(p, e, level) * step(.6, open(p)); float damp = clamp(wet * (.65 + .7 * vn(p * .6 + 3.)), 0., 1.); diffuseColor.rgb = C * mix(1., .46, damp) * (1. - pud * .45);`,
      foot: `vec2 p = wP.xz; float far = length(vViewPosition), n = fbm(p * .4), dst = smoothstep(.5, .85, n), cav = 1.;
        vec2 u = p * .42, dx = dFdx(u), dy = dFdy(u); vec3 E = normalize(cameraPosition - wP); float deep = .03 * .42 * smoothstep(17., 9., far); // 3 cm deep joints and holes near the camera
        if (relief > 0. && deep > 0.) { u = sink(rh, u, dx, dy, -E.xz / max(E.y, .25) * deep); cav = hollow(rh, u, dx, dy, sunDir.xz / max(sunDir.y, .2) * deep); }
        float ht = textureGrad(rh, u, dx, dy).r, pit = smoothstep(.42, .12, ht); vec3 C = textureGrad(rc, u, dx, dy).rgb * vec3(2.2, 1.78, 1.5) * mix(.75, 1.12, fbm(p * .13));
        C = mix(C, mix(vec3(.16, .115, .07), vec3(.10, .135, .05), smoothstep(.45, .7, fbm(p * .7 + 3.))) * (.7 + vn(p * 23.) * .7), pit * .8); C *= cav; // soil and moss collect in the holes
        C = mix(C, vec3(.36, .29, .2), dst * .4 * (.4 + .6 * (1. - pit))); pud = 0.; diffuseColor.rgb = C * mix(1., .6, wet);`,
      kerb: `vec2 p = wP.xz; vec3 C = texture2D(rc, p * .5).rgb * 1.1; float n = fbm(p * .7); C = mix(C, texture2D(dc, p * .33).rgb * vec3(1.1, 1., .84), smoothstep(.3, .6, n)); pud = 0.; diffuseColor.rgb = C * mix(1., .6, wet);`,
      sand: `vec2 p = wP.xz; float n = fbm(p * 1.7) * .6 + vn(p * 11.) * .25 + vn(p * 37.) * .15, lot = vColor.r * mix(.45, 1.15, smoothstep(.25, .7, fbm(p * .21 + 7.))); if (n > lot) discard; // sand and leaves that wind and wheels push against the kerb, more in some places
        vec3 C = texture2D(dc, p * .45).rgb * vec3(1.02, .93, .78) * mix(.72, 1., smoothstep(.0, .25, lot - n)); C = mix(C, vec3(.25, .15, .06), smoothstep(.7, .85, vn(p * 19.)) * smoothstep(.1, .5, fld(p).b) * .8); pud = 0.; diffuseColor.rgb = C * mix(1., .5, wet);`,
      paint: `vec2 p = wP.xz; float w = fbm(p * 1.6) * .6 + vn(p * 13.) * .4; if (w > .66) discard; pud = 0.; diffuseColor.rgb *= vColor.rgb * mix(.55, .9, vn(p * 3.)) * mix(1., .75, wet);`,
    }[kind]);
    if (kind === 'paint' || kind === 'sand') F(s, '#include <color_fragment>', '');
    F(s, '#include <roughnessmap_fragment>', `float roughnessFactor = mix(texture2D(rm, p * .28).g * .25 + .7, .36, wet * .8); roughnessFactor = mix(roughnessFactor, .03, pud);`);
    F(s, '#include <normal_fragment_maps>', `{ vec2 k = (${kind === 'foot' ? 'textureGrad(rn, u, dx, dy)' : 'texture2D(rn, p * .28)'}.xy * 2. - 1.) * ${kind === 'foot' ? '1.' : '.75'} * smoothstep(70., 15., length(vViewPosition)) * (1. - pud); if (rain > .01 && pud > .01) k += drops(p, time) * rain * pud * .16 * smoothstep(24., 6., length(vViewPosition)); normal = normalize((viewMatrix * vec4(normalize(vec3(k.x, 1., k.y)), 0.)).xyz); }`);
  });
}
