// Scene 1. A flooded concrete hall. x across, y up, camera looks towards -z. Metres.
import { Build } from '../film/build.js';

// Lightmap size
export const MAP = 2048;

export const HALL = {
  nave: 15, aisle: 24, top: 34, back: 26, end: -96, step: 9, pillar: 3.2,
  slit: 2.4,                 // half width of the blade of light at the far end
  figures: { z: -45, h: 16.5, x: 8.2 },
  names: { z: -37.5 },
};

export function hall() {
  const H = HALL, b = new Build(); b.albedo = 0.46;
  const L = H.back - H.end;
  // Shell: seen from inside. The floor lies under a hand of still water.
  b.face([-H.aisle, -0.12, H.back], [H.aisle * 2, 0, 0], [0, 0, -L], { k: 0.55, albedo: 0.07, m: 1 });
  b.face([-H.aisle, H.top, H.end], [H.aisle * 2, 0, 0], [0, 0, L], { k: 0.35 });
  b.face([-H.aisle, -0.12, H.back], [0, 0, -L], [0, H.top + 0.12, 0], { k: 1 });
  b.face([H.aisle, -0.12, H.end], [0, 0, L], [0, H.top + 0.12, 0], { k: 1 });
  b.face([H.aisle, -0.12, H.back], [-H.aisle * 2, 0, 0], [0, H.top + 0.12, 0], { k: 0.15 });
  // Far wall, split by the blade of light. It is thick, so the light has edges to catch.
  const T = 3.2, z = H.end + T;
  b.box([-H.aisle, -0.12, H.end], [-H.slit, H.top, z], { skip: 'xyYz' });
  b.box([H.slit, -0.12, H.end], [H.aisle, H.top, z], { skip: 'XyYz' });
  // Steps rising to it
  for (let i = 0; i < 6; i++) b.box([-13.5, -0.12, z - 0.02], [13.5, 0.3 + i * 0.34, z + 10.5 - i * 1.75], { skip: 'yz' });
  // Pillars and the beams they carry
  const p = H.pillar;
  for (let c = H.back - 5; c > z + 3; c -= H.step) {
    for (const s of [-1, 1]) { const a = s < 0 ? -H.nave - p : H.nave; b.box([a, -0.12, c - p / 2], [a + p, H.top - 3.4, c + p / 2], { skip: 'yY', k: 1.15 }); }
    b.box([-H.aisle, H.top - 3.4, c - 1], [H.aisle, H.top, c + 1], { skip: 'xXY', k: 0.5 });
    // Warm lamps sunk in the floor at the foot of each pillar (light group 2)
    for (const s of [-1, 1]) {
      const x = s * (H.nave - 0.42);
      b.lamp([x - 0.09, 0.02, c + 0.8], [0.18, 0, 0], [0, 0, -1.6], 46, 2);
      b.lamp([s * (H.nave + p + 0.42) - 0.09, 0.02, c + 0.8], [0.18, 0, 0], [0, 0, -1.6], 30, 2);
    }
  }
  // Light group 0: the blade. A bright sky beyond the opening, and a low sun straight down the hall.
  b.lamp([-H.slit, 0.4, H.end + 0.05], [H.slit * 2, 0, 0], [0, H.top - 0.4, 0], 1, 0);
  b.sun([0.0, 0.135, -1], 0.55, 5.2, 0);
  // Light group 1: long rooflights washing the outer walls.
  for (const s of [-1, 1]) b.lamp([s * (H.aisle - 0.75) - 0.55, H.top - 0.05, H.back - 1], [0, 0, -L + 2], [1.1, 0, 0].map((v) => v), 1, 1);
  return b;
}

// Boxes of air whose light is baked too, for real shafts in the haze.
export const HALL_AIR = { min: [-24, 0, -96], max: [24, 34, 14], cells: [96, 68, 220] };

// The names stand on the water, each under its own figure as seen from the opening camera.
export const HALL_NAMES = [
  { text: 'ATMAN', x: -6.7, y: 2.86, cap: 2.35 }, { text: 'DASH', x: -6.7, y: 0.12, cap: 2.35 },
  { text: 'SUYASH', x: 6.7, y: 2.86, cap: 2.35 }, { text: 'SRIVASTAVA', x: 6.7, y: 0.12, cap: 2.35 },
].map((n) => ({ ...n, z: HALL.names.z, depth: 0.32 }));

// Where the two photographs stand. x and y are the top-left corner.
const ASPECT = { atman: 930 / 1383, suyash: 1072 / 2224 }, HEAD = { atman: 0.357, suyash: 0.456 };
export function figures() {
  const { z, h, x } = HALL.figures;
  return ['atman', 'suyash'].map((who, i) => { const w = h * ASPECT[who]; return { who, w, h, z, x: (i ? x : -x) - w * HEAD[who], y: 17.6 }; });
}
