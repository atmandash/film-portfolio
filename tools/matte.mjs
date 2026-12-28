// Cleans the cut-out edge of the two portraits. Inside the outline the photographs are not touched.
import sharp from 'sharp';
const PEOPLE = {
  atman: { erode: 2.6, feather: 1.5, smooth: 1.3, hairEnd: 235, curl: 1.5, size: 9, reach: 9 },
  suyash: { erode: 7, feather: 2.2, smooth: 6, hairEnd: 540, curl: 6.5, size: 19, reach: 20 },
};
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), l = (a, b, t) => a + (b - a) * t; return l(l(hash(X, Y), hash(X + 1, Y), u), l(hash(X, Y + 1), hash(X + 1, Y + 1), u), v) * 2 - 1; };

// Exact distance to the nearest "on" pixel (Felzenszwalb and Huttenlocher)
function distance(on, W, H) {
  const INF = 1e12, f = new Float64Array(W * H); for (let i = 0; i < f.length; i++) f[i] = on[i] ? 0 : INF;
  const line = (get, set, n) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); for (let i = 0; i < n; i++) g[i] = get(i); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const d = q - v[k]; set(q, d * d + g[v[k]]); } };
  for (let x = 0; x < W; x++) line((i) => f[i * W + x], (i, d) => { f[i * W + x] = d; }, H);
  for (let y = 0; y < H; y++) line((i) => f[y * W + i], (i, d) => { f[y * W + i] = d; }, W);
  return Float32Array.from(f, Math.sqrt);
}
function blur(src, W, H, S) {
  const R = Math.ceil(S * 2.6), g = Array.from({ length: R + 1 }, (_, i) => Math.exp((-i * i) / (2 * S * S))), sum = g.reduce((a, b, i) => a + (i ? 2 * b : b), 0), t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = src[y * W + x] * g[0]; for (let i = 1; i <= R; i++) v += (src[y * W + Math.max(0, x - i)] + src[y * W + Math.min(W - 1, x + i)]) * g[i]; t[y * W + x] = v / sum; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = t[y * W + x] * g[0]; for (let i = 1; i <= R; i++) v += (t[Math.max(0, y - i) * W + x] + t[Math.min(H - 1, y + i) * W + x]) * g[i]; o[y * W + x] = v / sum; }
  return o;
}
// Spread known colours outwards, coarse to fine.
function spread(rgb, w, W, H) {
  if (W < 3 || H < 3) return rgb;
  const w2 = (W + 1) >> 1, h2 = (H + 1) >> 1, c = new Float32Array(w2 * h2 * 3), n = new Float32Array(w2 * h2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = (y >> 1) * w2 + (x >> 1); n[j] += w[i]; for (let k = 0; k < 3; k++) c[j * 3 + k] += rgb[i * 3 + k] * w[i]; }
  for (let j = 0; j < n.length; j++) if (n[j] > 0) { for (let k = 0; k < 3; k++) c[j * 3 + k] /= n[j]; n[j] = Math.min(1, n[j]); }
  const lo = spread(c, n, w2, h2), out = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, fx = Math.max(0, Math.min(w2 - 1.001, x / 2 - 0.25)), fy = Math.max(0, Math.min(h2 - 1.001, y / 2 - 0.25)), X = Math.floor(fx), Y = Math.floor(fy), u = fx - X, v = fy - Y;
    for (let k = 0; k < 3; k++) { const s = (a, b) => lo[(Math.min(h2 - 1, b) * w2 + Math.min(w2 - 1, a)) * 3 + k], q = (s(X, Y) * (1 - u) + s(X + 1, Y) * u) * (1 - v) + (s(X, Y + 1) * (1 - u) + s(X + 1, Y + 1) * u) * v; out[i * 3 + k] = rgb[i * 3 + k] * w[i] + q * (1 - w[i]); } }
  return out;
}

for (const [who, c] of Object.entries(PEOPLE)) {
  const { data, info: { width: W, height: H } } = await sharp(`tools/source/${who}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), N = W * H, on = new Uint8Array(N), off = new Uint8Array(N);
  for (let i = 0; i < N; i++) { on[i] = data[i * 4 + 3] > 127 ? 1 : 0; off[i] = 1 - on[i]; }
  const din = distance(off, W, H), dout = distance(on, W, H); let sd = new Float32Array(N); for (let i = 0; i < N; i++) sd[i] = on[i] ? din[i] - 0.5 : 0.5 - dout[i];
  // The photo is cropped at the bottom and sides: those are not edges of the person.
  const inside = Float32Array.from(sd); sd = blur(sd, W, H, c.smooth);
  const alpha = new Float32Array(N), rgb = new Float32Array(N * 3), known = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, hair = 1 - step(c.hairEnd * 0.8, c.hairEnd, y); let d = sd[i];
    if (hair > 0) d += hair * c.curl * (noise(x / c.size + 0.6 * noise(x / 31, y / 27), y / c.size) * 0.65 + noise(x / (c.size * 0.42) + 9, y / (c.size * 0.42)) * 0.35 - 0.1);
    alpha[i] = step(c.erode - c.feather, c.erode + c.feather, d); known[i] = step(c.reach * 0.7, c.reach, inside[i]);
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = data[i * 4 + k];
  }
  const fill = spread(rgb, known, W, H), out = Buffer.alloc(N * 4), lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
  for (let i = 0; i < N; i++) {
    const t = 1 - step(c.reach * 0.35, c.reach, inside[i]), r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2], R = fill[i * 3], G = fill[i * 3 + 1], B = fill[i * 3 + 2], lf = lum(R, G, B) + 1, l = Math.min(lum(r, g, b) + 1, lf * 1.12), k = inside[i] < 0 ? 1 : l / lf;
    [[r, R], [g, G], [b, B]].forEach(([a, z], j) => { out[i * 4 + j] = Math.max(0, Math.min(255, Math.round(a + (z * k - a) * t))); }); out[i * 4 + 3] = Math.round(alpha[i] * 255);
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 91, alphaQuality: 100, effort: 5 }).toFile(`public/people/${who}.webp`);
  console.log(who, W, H);
}
