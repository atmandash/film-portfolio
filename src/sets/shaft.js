// Scene 2. The stack: a deep square shaft. Every skill is cut through the far wall, with daylight behind it.
import { Shape, Path, ExtrudeGeometry } from 'three';
import { Build } from '../film/build.js';
import { measure, outlines } from '../film/letters.js';

export const MAP = 2048;
export const SHAFT = { half: 7, wall: -7, thick: 0.3, lines: 11.4, gap: 0.5, top: 0, deep: 5 };

// Top floor first. Each line is set to the same width, so the block reads like a poster.
export const FLOORS = [
  ['REACT NEXT.JS', 'TYPESCRIPT', 'JAVASCRIPT', 'HTML CSS', 'TAILWIND CSS'],
  ['NODE.JS EXPRESS', 'REST APIS', 'PYTHON JAVA', 'AUTHENTICATION'],
  ['MONGODB', 'POSTGRESQL', 'MYSQL FIREBASE', 'SUPABASE'],
  ['GITHUB VITE', 'VERCEL RENDER', 'WRANGLER', 'DOCKER VS CODE'],
];
const BETWEEN = 3.4, BOTTOM = 3.2;

// Where every line sits, from the water up.
export function layout() {
  const S = SHAFT, rows = []; let y = BOTTOM;
  for (let f = FLOORS.length - 1; f >= 0; f--) {
    for (let i = FLOORS[f].length - 1; i >= 0; i--) { const text = FLOORS[f][i], cap = S.lines / measure(text, 0.035); rows.push({ text, cap, y, floor: f }); y += cap + S.gap; }
    y += BETWEEN;
  }
  const height = y + 3.5; // clear wall above the first word
  const floors = FLOORS.map((_, f) => { const r = rows.filter((q) => q.floor === f); return { lo: Math.min(...r.map((q) => q.y)), hi: Math.max(...r.map((q) => q.y + q.cap)) }; });
  return { rows, height, floors };
}

export function shaft() {
  const S = SHAFT, b = new Build(), { rows, height: H, floors } = layout(), h = S.half; b.albedo = 0.44; b.solids = [];
  const T = S.thick;
  // The pool at the bottom
  b.face([-h, -0.12, h], [h * 2, 0, 0], [0, 0, -h * 2], { k: 0.8, albedo: 0.07, m: 1 });
  // Word wall: one strip of concrete per line, with the letters missing
  let y = -0.12; const cuts = [...rows.map((r) => ({ lo: r.y - S.gap / 2, hi: r.y + r.cap + S.gap / 2, r }))];
  const plain = (lo, hi) => { if (hi - lo > 0.01) b.face([-h, lo, S.wall], [h * 2, 0, 0], [0, hi - lo, 0], { k: 1.1 }); };
  for (const c of cuts) {
    plain(y, c.lo); y = c.hi;
    const i = b.faces.length; b.face([-h, c.lo, S.wall], [h * 2, 0, 0], [0, c.hi - c.lo, 0], { k: 1.1, hidden: true, ghost: true });
    b.solids.push({ face: i, geometry: strip(c, h, T, S.wall) });
  }
  plain(y, H);
  // Outer skin behind the plain parts, so no light leaks round the strips
  b.face([h, -0.12, h], [-h * 2, 0, 0], [0, H + 0.12, 0], { k: 0.6 });                        // the wall behind the camera
  // Side walls: galleries, one deep opening per floor
  for (const s of [-1, 1]) {
    const x = s * h, out = s * (h + S.deep), wallFace = (lo, hi, k = 0.7) => (s < 0 ? b.face([x, lo, h], [0, 0, -h * 2], [0, hi - lo, 0], { k }) : b.face([x, lo, -h], [0, 0, h * 2], [0, hi - lo, 0], { k }));
    let from = -0.12;
    floors.slice().reverse().forEach((f) => {
      const lo = f.lo - 0.3, hi = Math.min(f.lo + 5.6, f.hi - 1.2);
      wallFace(from, lo); from = hi;
      // floor, ceiling and back of the gallery
      const a = Math.min(x, out), c = Math.max(x, out);
      b.face([a, lo, h], [c - a, 0, 0], [0, 0, -h * 2], { k: 0.6 }); b.face([a, hi, -h], [c - a, 0, 0], [0, 0, h * 2], { k: 0.6 });
      if (s < 0) b.face([out, lo, h], [0, 0, -h * 2], [0, hi - lo, 0], { k: 0.7 }); else b.face([out, lo, -h], [0, 0, h * 2], [0, hi - lo, 0], { k: 0.7 });
      b.face([a, lo, -h], [c - a, 0, 0], [0, hi - lo, 0], { k: 0.6 }); b.face([c, lo, h], [a - c, 0, 0], [0, hi - lo, 0], { k: 0.6 });
      // slim posts along the edge
      for (const z of [-3.6, 0, 3.6]) b.box([s < 0 ? x - 0.75 : x + 0.1, lo, z - 0.32], [s < 0 ? x - 0.1 : x + 0.75, hi, z + 0.32], { skip: 'yY', k: 0.9 });
      // parapet
      b.box([s < 0 ? x - 0.3 : x + 0.0, lo, -h], [s < 0 ? x - 0.0 : x + 0.3, lo + 1.0, h], { skip: 'yzZ' + (s < 0 ? '' : ''), k: 0.7 });
      // Group 1: a warm line of light tucked under each gallery ceiling
      const lx = s < 0 ? x - 1.5 : x + 1.4; b.lamp([lx, hi - 0.03, -h + 0.4], [0.1, 0, 0], [0, 0, h * 2 - 0.8], 20, 1);
    });
    wallFace(from, H);
  }
  // Group 2: the open top of the shaft
  b.lamp([-h, H, -h], [h * 2, 0, 0], [0, 0, h * 2], 1, 2);
  // Group 0: daylight behind the words. A white sky, and a sun that drives beams through the letters.
  b.lamp([-h, 0, S.wall - T - 1.6], [h * 2, 0, 0], [0, H, 0], 0.55, 0);
  b.sun(SUN, 0.32, 5.4, 0);
  return b;
}
export const SUN = [0.16, 0.4, -1];

// A strip of wall with a line of text cut out of it. Counters (the insides of O, A, D...) hang on slim bridges, like a stencil.
function strip({ lo, hi, r }, h, T, z) {
  const s = new Shape([[-h, lo], [h, lo], [h, hi], [-h, hi]].map(([x, y]) => ({ x, y }))), islands = [];
  const x0 = -SHAFT.lines / 2, put = (p) => p.map(({ x, y }) => ({ x: x0 + x * r.cap, y: r.y + y * r.cap }));
  for (const g of outlines(r.text, 0.035)) {
    s.holes.push(new Path(put(g.outer)));
    for (const c of g.inner) {
      islands.push(new Shape(put(c))); const xs = c.map((p) => p.x), ys = c.map((p) => p.y), m = (Math.min(...xs) + Math.max(...xs)) / 2, w = 0.03;
      const top = Math.max(...g.outer.map((p) => p.y)), bot = Math.min(...g.outer.map((p) => p.y)), a = Math.min(...ys), b = Math.max(...ys);
      // bridge up if the counter is in the upper half, otherwise down
      const span = (a + b) / 2 > (top + bot) / 2 ? [b - 0.04, top + 0.02] : [bot - 0.02, a + 0.04];
      islands.push(new Shape(put([{ x: m - w, y: span[0] }, { x: m + w, y: span[0] }, { x: m + w, y: span[1] }, { x: m - w, y: span[1] }])));
    }
  }
  return new ExtrudeGeometry([s, ...islands], { depth: T, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, z - T);
}

const L = layout();
// Baked air, slanted along the beams so every letter keeps its edge from wall to wall.
export const SHAFT_AIR = { min: [-7, -0.5, -7], max: [9.4, L.height + 5.6, 7], cells: [156, 440, 22], slant: [SUN[0], SUN[1]], room: { min: [-12, 0, -7], max: [12, L.height, 7] } };
