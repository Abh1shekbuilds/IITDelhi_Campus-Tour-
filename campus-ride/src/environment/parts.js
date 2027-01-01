// Small 3D parts made in Blender (tools/blender_parts.py): vehicles, people, doors, tanks, benches. Parts are modelled facing +z.
import * as THREE from 'three';
import { patch, V } from '../rendering/library.js';

export async function loadParts() {
  const [j, b] = await Promise.all([fetch('assets/parts.json').then(r => r.json()), fetch('assets/parts.mesh').then(r => r.arrayBuffer())]), out = {};
  for (const [name, { at, v, i, who }] of Object.entries(j)) {
    const g = new THREE.BufferGeometry(); let o = at; const raw = new Int16Array(b, o, v * 4), p = new Float32Array(v * 3), paint = new Float32Array(v); for (let k = 0; k < v; k++) { p[k * 3] = raw[k * 4] / 1000; p[k * 3 + 1] = raw[k * 4 + 1] / 1000; p[k * 3 + 2] = raw[k * 4 + 2] / 1000; paint[k] = raw[k * 4 + 3]; } o += v * 8; const n = new Int8Array(b, o, v * 3); o += v * 3; const c = Float32Array.from(new Uint8Array(b, o, v * 3), q => (q / 255) ** 2); o += v * 3;
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, q => q / 127), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('paint', new THREE.BufferAttribute(paint, 1));
    if (who) { g.setAttribute('limb', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(b, o, v * 2), (q, k) => k % 2 ? q / 100 : q - 1), 2)); o += v * 2; } o += o & 1; // what moves: a limb of a person or a wheel
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, i).slice(), 1)); out[name] = g;
  }
  return out;
}

// The colour of a copy goes only on painted surfaces, not on tyres, lamps or the driver.
export const painted = m => patch(m, {}, s => { V(s, '#include <common>', '#include <common>\nattribute float paint;'); V(s, '#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n vColor *= mix(vec3(1.), instanceColor, paint);\n#endif'); });

const CELL = 90, Q = new THREE.Quaternion(), M = new THREE.Matrix4(), P = new THREE.Vector3(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
// Places many copies. They are grouped in 90 m squares, so far squares can be skipped. o = { x, z, a: direction, y: height above 0, lean, s: size }
export function scatter(scene, W, geo, mat, list, { cols, r = 0.75, shadow = true, roof = false } = {}) {
  const cells = new Map(); list.forEach((o, i) => { o.i = i; const k = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); });
  for (const [k, all] of cells) { const m = new THREE.InstancedMesh(geo, mat, all.length), [cx, cz] = k.split(',').map(Number); all.forEach((o, i) => { Q.setFromEuler(E.set(0, o.a, o.lean || 0, 'YXZ')); M.compose(P.set(o.x, o.y ?? W.heightAt(o.x, o.z), o.z), Q, S.setScalar(o.s || 1)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(cols ? cols[o.i * 7 % cols.length] : '#fff')); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); if (roof) m.layers.enable(3); scene.add(m); W.near.push({ m, x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, r }); }
}
