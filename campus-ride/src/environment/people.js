// People: seven real bodies (tools/bake_people.py), moved by recorded movements. The graphics card bends the bodies, so a crowd costs little.
import * as THREE from 'three';
import { uni, patch, V, F, tex, behind, thrifty } from '../rendering/library.js';

const MEN = ['m1', 'm2', 'm3', 'm4'], WOMEN = ['w1', 'w2', 'w3'], FAR = [9, 30], CAP = 130; // metres up to which each level of detail is used
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), RM = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), S = new THREE.Vector3();
// bone = the three bones that move a point, hold = their shares. act = [row of movement A, row of movement B, share of B, own number + 2 * (1 guard, 2 bag, 4 phone)]
const VERT = `attribute vec3 bone, hold; attribute float part; attribute vec4 act; uniform sampler2D turns; uniform float plain; varying vec4 cloth; varying float pick; mat4 bend;
float own(float n){ return fract(sin(mod(act.w, 2.) * 91.7 + n * 37.3) * 4375.85); } bool flag(float k){ return mod(floor(floor(act.w / 2.) / k), 2.) > .5; }
mat4 turnOf(float b, float row){ vec2 s = vec2(textureSize(turns, 0)); float y = (row + .5) / s.y, x = b * 3. + .5; vec4 a = textureLod(turns, vec2(x / s.x, y), 0.), c = textureLod(turns, vec2((x + 1.) / s.x, y), 0.), d = textureLod(turns, vec2((x + 2.) / s.x, y), 0.); return mat4(a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1.); }
mat4 pose(float row){ mat4 m = turnOf(bone.x, row) * hold.x; if (hold.y > .01) m += turnOf(bone.y, row) * hold.y; if (hold.z > .01) m += turnOf(bone.z, row) * hold.z; return m; }
vec3 top(float r){ if (flag(1.)) return vec3(.3, .25, .14); /* guards wear khaki */ int i = int(r * 9.99); return i == 0 ? vec3(.68, .66, .6) : i == 1 ? vec3(.3, .05, .06) : i == 2 ? vec3(.06, .13, .33) : i == 3 ? vec3(.05, .05, .06) : i == 4 ? vec3(.08, .2, .13) : i == 5 ? vec3(.55, .3, .06) : i == 6 ? vec3(.16, .11, .26) : i == 7 ? vec3(.3, .42, .55) : i == 8 ? vec3(.5, .14, .07) : vec3(.5, .2, .27); }
vec3 dress(float k){ return k < .5 ? vec3(1.) : k < 1.5 ? top(own(1.)) * 1.6 : k < 2.5 ? (flag(1.) ? vec3(.3, .25, .14) : mix(vec3(.03, .04, .075), own(2.) < .55 ? vec3(.07, .11, .2) : vec3(.24, .2, .14), own(3.))) * 1.6 : k < 3.5 ? vec3(.72 + .45 * own(4.)) : k < 4.5 ? mix(vec3(.012, .01, .009), vec3(.05, .03, .02), own(5.)) * 1.6 : k < 5.5 ? mix(vec3(.03, .035, .045), top(own(6.)), .6) * 1.3 : vec3(1.); }
`, BEND = `bend = act.z < .99 ? pose(act.x) * (1. - act.z) : mat4(0.); if (act.z > .01) bend += pose(act.y) * act.z;`, MOVE = `transformed = (part > 4.5 && part < 5.5 && !flag(2.)) || (part > 5.5 && !flag(4.)) ? vec3(0., -9., 0.) : (bend * vec4(transformed, 1.)).xyz;`; // things not carried go below the ground

export async function loadPeople() {
  const [j, b] = await Promise.all([fetch('assets/people/people.json').then(r => r.json()), fetch('assets/people/people.mesh').then(r => r.arrayBuffer())]), n = j.bones.length, T = new Int16Array(b, j.turns, j.rows * n * 4), H = new Int16Array(b, j.hips, j.rows * 3);
  const up = j.bones.map((k, i) => { const s = k.slice(-2), side = s === '_l' || s === '_r', c = side ? k.slice(0, -2) : k, above = { pelvis: '', spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01', clavicle: 'spine_03', upperarm: 'clavicle' + s, lowerarm: 'upperarm' + s, hand: 'lowerarm' + s, thigh: 'pelvis', calf: 'thigh' + s, foot: 'calf' + s, ball: 'foot' + s }[c] ?? (c.endsWith('01') ? 'hand' + s : c.slice(0, -1) + (c.at(-1) - 1) + s); return j.bones.indexOf(above); });
  const bodies = {}; await Promise.all(Object.entries(j.bodies).map(async ([name, B]) => {
    const px = new Uint16Array(j.rows * n * 12), at = new Float32Array(n * 3), m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = k => v.fromArray(B.rest, k * 3), h = B.rest[1], half = THREE.DataUtils.toHalfFloat, grow = j.bodies.m1.rest[1] / h, rides = Object.values(j.clips).filter(c => c.seat), sits = Object.entries(j.clips).filter(([k]) => k.startsWith('sit')).map(([, c]) => c);
    for (let y = 0; y < j.rows; y++) { const sit = sits.find(c => y >= c.at && y <= c.at + c.n), ride = rides.some(c => y >= c.at && y <= c.at + c.n); for (let k = 0; k < n; k++) { const o = (y * n + k) * 4; if (k) { const p = up[k], u = (y * n + p) * 4; q.set(T[u] / 32767, T[u + 1] / 32767, T[u + 2] / 32767, T[u + 3] / 32767).normalize(); const a = r(k).clone().sub(r(p)).applyQuaternion(q); at[k * 3] = at[p * 3] + a.x; at[k * 3 + 1] = at[p * 3 + 1] + a.y; at[k * 3 + 2] = at[p * 3 + 2] + a.z; } else if (ride) { for (let i = 0; i < 3; i++) at[i] = H[y * 3 + i] / 1e4 / grow; } else { at[0] = B.rest[0] + H[y * 3] / 1e4 * h; at[1] = sit ? 0.55 + (H[y * 3 + 1] - H[sit.at * 3 + 1]) / 1e4 * h : B.rest[1] + H[y * 3 + 1] / 1e4 * h; at[2] = sit ? -0.06 : B.rest[2] + H[y * 3 + 2] / 1e4 * h; } // benches are 0.45 m high
      m.makeRotationFromQuaternion(q.set(T[o] / 32767, T[o + 1] / 32767, T[o + 2] / 32767, T[o + 3] / 32767).normalize()); const e = m.elements, R = r(k), d = (y * n + k) * 12; for (let i = 0; i < 3; i++) { px[d + i * 4] = half(e[i]); px[d + i * 4 + 1] = half(e[i + 4]); px[d + i * 4 + 2] = half(e[i + 8]); px[d + i * 4 + 3] = half(at[k * 3 + i] - e[i] * R.x - e[i + 4] * R.y - e[i + 8] * R.z); } } }
    B.grow = grow; const turns = new THREE.DataTexture(px, n * 3, j.rows, THREE.RGBAFormat, THREE.HalfFloatType); turns.minFilter = turns.magFilter = THREE.LinearFilter; turns.needsUpdate = true;
    const lod = B.lod.map(L => { const g = new THREE.BufferGeometry(), A = (k, a, s, c) => g.setAttribute(k, new THREE.BufferAttribute(a, s, c)); A('position', Float32Array.from(new Int16Array(b, L.p, L.v * 3), q => q / 1e4), 3); A('normal', Float32Array.from(new Int8Array(b, L.n, L.v * 3), q => q / 127), 3); A('uv', new Uint16Array(b, L.uv, L.v * 2), 2, true); A('bone', Float32Array.from(new Uint8Array(b, L.b, L.v * 3)), 3); A('hold', Float32Array.from(new Uint8Array(b, L.w, L.v * 3), q => q / 255), 3); A('part', Float32Array.from(new Uint8Array(b, L.k, L.v)), 1); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, L.f, L.i), 1)); return g; });
    const [map, normalMap] = await Promise.all([tex(`people/${name}.webp`, { srgb: true, wrap: false, fall: '#998877' }), tex(`people/${name}_n.webp`, { wrap: false, fall: '#8080ff' })]); bodies[name] = { lod, map, normalMap, turns };
  })); for (const k in bodies) bodies[k].grow = j.bodies[k].grow; return { clips: j.clips, bodies };
}

export class People {
  constructor(scene, set, shade) {
    this.clips = set.clips; this.grow = {}; this.mesh = {}; const bendIt = (m, u) => patch(m, u, s => { V(s, '#include <common>', '#include <common>\n' + VERT); V(s, '#include <uv_vertex>', '#include <uv_vertex>\n' + BEND); V(s, '#include <begin_vertex>', '#include <begin_vertex>\n' + MOVE); });
    for (const [name, B] of Object.entries(set.bodies)) {
      this.grow[name] = B.grow; const u = { turns: { value: B.turns }, plain: { value: /m1|m3|w1/.test(name) ? 1 : 0 } }, mat = bendIt(new THREE.MeshStandardMaterial({ map: B.map, normalMap: B.normalMap, roughness: 0.82, alphaTest: 0.4, side: THREE.DoubleSide }), u), deep = bendIt(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: B.map, alphaTest: 0.4 }), u);
      patch(mat, {}, s => { F(s, '#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          if (cloth.w > 2.5 && cloth.w < 3.5) { float nl = dot(normal, directionalLights[0].direction), soft = max((nl + .45) / 1.45, 0.), thin = pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.), 4.) * (1. - abs(dot(normal, geometryViewDir))); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .32, .18) * directionalLights[0].color * sunSeen * (max(soft - max(nl, 0.), 0.) + thin * .7) * .34; } // light spreads under the skin: the edge of the shade turns warm and thin parts glow
        #endif`); V(s, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(bend) * objectNormal; vColor = dress(part); cloth = vec4(position, part); pick = plain * (1. - own(8.)) * (flag(1.) ? 0. : 1.);'); V(s, '#include <common>', '#include <common>\nvarying vec3 vColor;'); F(s, '#include <common>', '#include <common>\nvarying vec3 vColor; varying vec4 cloth; varying float pick;');
        F(s, '#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= vColor; { float near = smoothstep(.5, .15, fwidth(cloth.y) * 22.), y = fract(cloth.y * 22.), x = fract(cloth.x * 22.); if (abs(cloth.w - 1.) < .1 && pick > .55) { float pat = pick > .78 ? smoothstep(.55, .6, y) : max(step(.82, y), step(.82, x)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.5, .48, .44), diffuseColor.rgb * .3, step(.3, dot(diffuseColor.rgb, vec3(.33)))), pat * .75 * near); } } // some tops are striped or checked`);
        F(s, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cloth.w > 3.5 && cloth.w < 4.5 ? .62 : cloth.w > 2.5 && cloth.w < 3.5 ? .58 : cloth.w > 5.5 ? .2 : roughnessFactor;'); });
      this.mesh[name] = B.lod.map((g, L) => { const m = new THREE.InstancedMesh(g, mat, CAP); m.act = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); g.setAttribute('act', m.act); m.customDepthMaterial = deep; m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return thrifty(m, L, shade); });
    }
  }
  begin() { for (const k in this.mesh) for (const m of this.mesh[k]) m.count = 0; }
  // o = { x, y, z, h: direction, who: own number, now: 1 walks, 0 stands, way: metres walked, kind, guard }
  draw(o, y, dist) {
    if (behind(o.x, o.z)) return;
    if (!uni.relief.value) dist = Math.max(FAR[0], dist * 2); // Low uses simpler bodies
    const r = o.who % 1, body = o.body ||= o.who > 2 ? 'm4' : o.kind === 'woman' || (o.kind !== 'man' && r * 7 % 1 > 0.55) ? WOMEN[r * 31 % 1 * 3 | 0] : MEN[r * 31 % 1 * 4 | 0], m = this.mesh[body][dist < FAR[0] ? 0 : dist < FAR[1] ? 1 : 2], i = m.count; if (i >= CAP) return; m.count++;
    const phone = o.kind === 'phoner', C = this.clips, a = C[phone ? 'walkPhone' : 'walk'], b = C[o.sit ? r * 13 % 1 < 0.45 ? 'sitTalk' : 'sit' : phone ? 'phone' : o.still && o.who < 2 ? 'talk' : 'idle'], s = 0.96 + r * 0.08, t = uni.time.value, on = o.still ? 1 : 1 - Math.min(1, Math.max(0, o.now));
    Q.setFromAxisAngle(UP, o.h); m.setMatrixAt(i, M.compose(v.set(o.x, y, o.z), Q, S.setScalar(s))); m.act.setXYZW(i, a.at + (((o.way || 0) / (a.step * 1.72) + r * 5) % 1) * a.n, b.at + ((t / b.s + r * 9) % 1) * b.n, on, r * 0.999 + 2 * ((o.who > 2 ? 1 : 0) + (o.who < 2 && !o.sit && r * 17 % 1 < 0.55 ? 2 : 0) + (phone ? 4 : 0)));
  }
  // somebody on a scooter or bicycle or driving an auto: clip = 'scoot', 'pedal' or 'auto', M = place of the vehicle, turn = pedals, 0 to 1
  ride(clip, M, who, turn, dist) {
    if (behind(M.elements[12], M.elements[14])) return;
    const r = who * 0.618 % 1, body = clip === 'scoot' && r > 0.68 ? WOMEN[r * 31 % 1 * 3 | 0] : ['m1', 'm2', 'm4'][r * 31 % 1 * 3 | 0]; if (!uni.relief.value) dist = Math.max(FAR[0], dist * 2); const m = this.mesh[body][dist < FAR[0] ? 0 : dist < FAR[1] ? 1 : 2], i = m.count; if (i >= CAP) return; m.count++;
    m.setMatrixAt(i, RM.copy(M).scale(S.setScalar(this.grow[body]))); const c = this.clips[clip], a = c.at + turn * c.n; m.act.setXYZW(i, a, a, 1, r * 0.999 + 2 * (clip !== 'auto' && r * 17 % 1 < 0.5 ? 2 : 0));
  }
  end() { this.runs = (this.runs || 0) + 1; for (const k in this.mesh) for (const m of this.mesh[k]) if (m.visible = m.count > 0 || this.runs < 4) m.instanceMatrix.needsUpdate = m.act.needsUpdate = true; }
}
