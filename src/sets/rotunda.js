// Scene 3. A domed rotunda with one round opening at the top, like the Pantheon. A sunbeam is its only clock.
import { Build } from '../film/build.js';

export const MAP = 1024;
export const ROT = { r: 18, drum: 10.5, hole: 3.7, seg: 28, rings: 5 };
export const KEEP = (x, y, z) => Math.hypot(x, z) < ROT.r + 1.7; // forget texels outside the building
export const BOUNCE_ONLY = [1, 2]; // the sun itself is drawn live; only its bounce is baked

const P = (r, th, y) => [Math.sin(th) * r, y, Math.cos(th) * r];
export const top = () => ROT.drum + Math.sqrt(ROT.r ** 2 - ROT.hole ** 2);

export function rotunda() {
  const { r, drum, hole, seg, rings } = ROT, b = new Build(), step = (Math.PI * 2) / seg; b.albedo = 0.5;
  b.face([-r - 1, -0.12, r + 1], [(r + 1) * 2, 0, 0], [0, 0, -(r + 1) * 2], { k: 1, albedo: 0.16, m: 1 });
  // Seen from inside: corners run anticlockwise for someone standing at the centre
  const wall = (t0, t1, y0, y1, r0, r1 = r0, o) => b.patch(P(r0, t1, y0), P(r0, t0, y0), P(r1, t0, y1), P(r1, t1, y1), o);
  for (let i = 0; i < seg; i++) {
    const t0 = i * step, t1 = t0 + step, m = (t0 + t1) / 2, w = step * 0.5 * 0.56, a = m - w, c = m + w, deep = r + 1.5, lo = 0.9, hi = 7.6;
    // drum: a tall recess in every bay
    wall(t0, a, -0.12, drum, r); wall(c, t1, -0.12, drum, r); wall(a, c, -0.12, lo, r); wall(a, c, hi, drum, r);
    wall(a, c, lo, hi, deep);
    b.patch(P(r, a, hi), P(deep, a, hi), P(deep, a, lo), P(r, a, lo)); b.patch(P(deep, c, hi), P(r, c, hi), P(r, c, lo), P(deep, c, lo));
    b.patch(P(r, c, hi), P(deep, c, hi), P(deep, a, hi), P(r, a, hi)); b.patch(P(r, a, lo), P(deep, a, lo), P(deep, c, lo), P(r, c, lo));
    // cornice
    const e = r - 0.55; wall(t0, t1, drum - 0.5, drum, e); b.patch(P(e, t1, drum), P(e, t0, drum), P(r, t0, drum), P(r, t1, drum)); b.patch(P(e, t0, drum - 0.5), P(e, t1, drum - 0.5), P(r, t1, drum - 0.5), P(r, t0, drum - 0.5));
    // dome: rings of coffers that shrink towards the opening
    const end = Math.acos(hole / r), D = (f, q, R = r) => P(R * Math.cos(f), q, drum + R * Math.sin(f)), cell = (f0, f1, q0, q1, R0 = r, R1 = R0) => b.patch(D(f0, q1, R0), D(f0, q0, R0), D(f1, q0, R1), D(f1, q1, R1));
    const edges = Array.from({ length: rings + 1 }, (_, k) => 0.05 + (end - 0.24 - 0.05) * (1 - (1 - k / rings) ** 1.18)); cell(0, edges[0], t0, t1); cell(edges[rings], end, t0, t1);
    for (let k = 0; k < rings; k++) {
      const f0 = edges[k], f1 = edges[k + 1], pad = 0.17, fa = f0 + (f1 - f0) * pad, fb = f1 - (f1 - f0) * pad, qa = t0 + step * pad, qb = t1 - step * pad, R = r + 0.85, s = 0.1, fc = fa + (fb - fa) * s, fd = fb - (fb - fa) * s, qc = qa + (qb - qa) * s, qd = qb - (qb - qa) * s;
      cell(f0, fa, t0, t1); cell(fb, f1, t0, t1); cell(fa, fb, t0, qa); cell(fa, fb, qb, t1);
      cell(fc, fd, qc, qd, R);
      b.patch(D(fa, qb), D(fa, qa), D(fc, qc, R), D(fc, qd, R)); b.patch(D(fd, qd, R), D(fd, qc, R), D(fb, qa), D(fb, qb));
      b.patch(D(fa, qa), D(fb, qa), D(fd, qc, R), D(fc, qc, R)); b.patch(D(fc, qd, R), D(fd, qd, R), D(fb, qb), D(fa, qb));
    }
    // rim of the opening
    const y = top(); b.patch(P(hole, t1, y), P(hole, t0, y), P(hole, t0, y + 0.9), P(hole, t1, y + 0.9));
  }
  // Group 0: open sky through the hole. Groups 1 and 2: bounce from a low sun on the wall, and a high sun on the floor.
  const s = hole * 0.886; b.lamp([-s, top() + 0.9, -s], [s * 2, 0, 0], [0, 0, s * 2], 1, 0);
  b.sun([0.95, 0.72, -0.35], 0.27, 1, 1); b.sun([-0.3, 1, -0.28], 0.27, 1, 2);
  return b;
}
