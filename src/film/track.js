// Camera and lighting cues. Each key lists only what changes; everything glides smoothly between keys and never overshoots.
export function track(keys) {
  const names = new Map(); keys.forEach((k) => Object.entries(k).forEach(([n, v]) => { if (n !== 'at') names.set(n, Array.isArray(v) ? v.length : 0); }));
  const P = keys.map((k) => k.at), lanes = [];
  for (const [n, size] of names) for (let c = 0; c < Math.max(1, size); c++) {
    const at = [], v = []; keys.forEach((k, i) => { if (n in k) { at.push(P[i]); v.push(size ? k[n][c] : k[n]); } });
    // Monotone cubic tangents (Fritsch and Carlson)
    const d = v.slice(1).map((x, i) => (x - v[i]) / Math.max(1e-6, at[i + 1] - at[i])), m = v.map((_, i) => (i === 0 || i === v.length - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
    d.forEach((s, i) => { if (s === 0) { m[i] = m[i + 1] = 0; return; } const a = m[i] / s, b = m[i + 1] / s, q = a * a + b * b; if (q > 9) { const t = 3 / Math.sqrt(q); m[i] = t * a * s; m[i + 1] = t * b * s; } });
    lanes.push({ n, c, size, at, v, m });
  }
  const out = {}; for (const [n, size] of names) out[n] = size ? new Array(size).fill(0) : 0;
  return (p) => {
    for (const { n, c, size, at, v, m } of lanes) {
      let i = 0; while (i < at.length - 1 && p >= at[i + 1]) i++;
      let x; if (p <= at[0]) x = v[0]; else if (i >= at.length - 1) x = v[v.length - 1];
      else { const h = at[i + 1] - at[i], t = (p - at[i]) / h, t2 = t * t, t3 = t2 * t; x = (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1]; }
      if (size) out[n][c] = x; else out[n] = x;
    }
    return out;
  };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
