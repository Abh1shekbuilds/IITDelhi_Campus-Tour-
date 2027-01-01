// Quality levels, automatic resolution, and the performance panel (key P). h = lines on screen, up = share of them that the scene is drawn with.
export const LEVELS = {
  Low: { h: 720, post: false, shadow: 1024, spans: [55], relief: 0, up: 1, steps: 0, ao: false, glow: false, grass: 5000, gs: 30, litter: 1200, near: 0, mid: 38, fx: 0.4, detail: 70, life: 0.5, sky: 1024, mirror: 0, plane: 0, motion: 0 },
  Medium: { h: 1080, post: true, shadow: 1536, spans: [22, 75], relief: 8, up: 0.75, steps: 8, ao: true, glow: true, grass: 16000, gs: 40, litter: 4500, near: 22, mid: 70, fx: 0.7, detail: 110, life: 0.8, sky: 2048, mirror: 16, plane: 0, motion: 0 },
  High: { h: 1080, post: true, shadow: 2048, spans: [16, 48, 130], relief: 14, up: 1, steps: 14, ao: true, glow: true, grass: 34000, gs: 50, litter: 9000, near: 38, mid: 95, fx: 1, detail: 160, life: 1, sky: 4096, mirror: 28, plane: 0.5, motion: 8 },
  Ultra: { h: 1440, post: true, shadow: 3072, spans: [16, 50, 160], relief: 24, up: 1, steps: 28, ao: true, glow: true, grass: 60000, gs: 60, litter: 16000, near: 60, mid: 150, fx: 1, detail: 240, life: 1, div: 2, sky: 4096, mirror: 44, plane: 0.75, planeRoads: true, motion: 14 },
};
export function guess(renderer) { // first choice from the graphics chip name; the player can change it
  try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); if (matchMedia('(pointer:coarse)').matches) return 'Low'; if (/RTX|RX [67-9]\d{3}|Apple M[2-9]/i.test(n)) return 'High'; if (/SwiftShader|llvmpipe|UHD|HD Graphics|Mali|Adreno/i.test(n)) return 'Low'; } catch { /* unknown chip */ } return 'Medium';
}
export class Governor { // keeps the frame rate up: first resolution, then light shafts and occlusion, then grass
  constructor(apply) { this.apply = apply; this.scale = 1; this.step = 0; this.avg = 0; this.wait = 4; this.good = 0; this.hist = []; }
  reset() { this.scale = 1; this.step = 0; this.wait = 4; this.avg = 0; }
  tick(dt) {
    this.hist.push(dt); if (this.hist.length > 60) this.hist.shift(); if (dt > 0.5) return; this.avg = this.avg ? this.avg * 0.95 + dt * 0.05 : dt; if ((this.wait -= dt) > 0) return;
    if (this.avg > 1 / 33) { this.wait = 2; this.good = 0; if (this.scale > 0.62) this.scale *= this.avg > 1 / 22 ? 0.78 : 0.88; else if (this.step < 3) this.step++; else return; this.apply(); }
    else if (this.avg < 1 / 55 && this.scale < 1) { if ((this.good += dt) > 6) { this.good = 0; this.wait = 2; this.scale = Math.min(1, this.scale * 1.08); this.apply(); } } else this.good = 0;
  }
  get fps() { const h = this.hist; return h.length ? h.length / h.reduce((a, b) => a + b, 0) : 0; }
}
