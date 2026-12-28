// Giant letters: Antonio Bold outlines turned into solid, bevelled geometry. 1 unit = the height of a capital.
import { ShapePath, ExtrudeGeometry, BufferGeometry, BufferAttribute } from 'three';
import font from './antonio.json' with { type: 'json' };

function shapes(char) {
  const path = new ShapePath();
  for (const [t, ...a] of font.glyphs[char].d) {
    if (t === 'M') path.moveTo(a[0], a[1]);
    else if (t === 'L') path.lineTo(a[0], a[1]);
    else if (t === 'Q') path.quadraticCurveTo(a[0], a[1], a[2], a[3]);
    else if (t === 'C') path.bezierCurveTo(a[0], a[1], a[2], a[3], a[4], a[5]);
  }
  return path.toShapes(false);
}

export function measure(text, track = 0.02) {
  let x = 0;
  [...text].forEach((c, i) => { x += font.glyphs[c].w + track + (font.kern[c + text[i + 1]] ?? 0); });
  return x - track;
}

// One word as one geometry. align: 0 left, 0.5 centre, 1 right.
export function word(text, { cap = 1, depth = 0.2, bevel = 0.012, track = 0.02, align = 0, curve = 3, at = [0, 0, 0] } = {}) {
  const pos = [], nor = []; let x = -measure(text, track) * align;
  [...text].forEach((c, i) => {
    const s = c === ' ' ? [] : shapes(c);
    if (s.length) {
      const g = new ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: curve });
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let k = 0; k < p.length; k += 3) { pos.push((p[k] + x) * cap + at[0], p[k + 1] * cap + at[1], (p[k + 2] - depth / 2) * cap + at[2]); nor.push(n[k], n[k + 1], n[k + 2]); }
    }
    x += font.glyphs[c].w + track + (font.kern[c + text[i + 1]] ?? 0);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  return g;
}

// Flat outlines of a line of text: [{ outer: [points], inner: [[points], ...] }]
export function outlines(text, track = 0.02, curve = 4) {
  const out = []; let x = 0;
  [...text].forEach((c, i) => {
    if (c !== ' ') for (const s of shapes(c)) { const { shape, holes } = s.extractPoints(curve), move = (p) => p.map((q) => ({ x: q.x + x, y: q.y })); out.push({ outer: move(shape), inner: holes.map(move) }); }
    x += font.glyphs[c].w + track + (font.kern[c + text[i + 1]] ?? 0);
  });
  return out;
}
