// Builds a soft 3D relief of each portrait (surface direction + depth), so moving film lights can play over it.
// The photograph itself is never changed.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
const H = 952, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function blur(src, W, H, s) {
  const r = Math.ceil(s * 2.6), k = Array.from({ length: r * 2 + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), n = k.reduce((a, b) => a + b), t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) v += src[y * W + clamp(x + i, 0, W - 1)] * k[i + r]; t[y * W + x] = v / n; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) v += t[clamp(y + i, 0, H - 1) * W + x] * k[i + r]; o[y * W + x] = v / n; }
  return o;
}
const poly = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

const sheets = [];
for (const who of ['atman', 'suyash']) {
  const img = sharp(`public/people/${who}.webp`), meta = await img.metadata(), W = Math.round((meta.width * H) / meta.height), N = W * H;
  const rgba = await img.resize(W, H).raw().toBuffer(), mark = JSON.parse(await readFile(`tools/.work/${who}.json`, 'utf8')), P = (k) => mark[k].map(([a, b]) => [a * W, b * H]);
  const mask = new Uint8Array(N), lum = new Float32Array(N);
  for (let i = 0; i < N; i++) { mask[i] = rgba[i * 4 + 3] > 120 ? 1 : 0; lum[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255; }
  const jaw = P('jaw'); if (jaw[0][0] > jaw.at(-1)[0]) jaw.reverse(); // always left to right
  const a = jaw[0], b = jaw.at(-1), fw = Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.06, mid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  // Inflate the outline like a membrane held at its edge (Poisson's equation): round, with no creases.
  const R = fw * 0.66, z = new Float32Array(N), q = 3, lw = Math.ceil(W / q), lh = Math.ceil(H / q), u = new Float32Array(lw * lh), in_ = new Uint8Array(lw * lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) in_[y * lw + x] = mask[Math.min(H - 1, y * q + 1) * W + Math.min(W - 1, x * q + 1)];
  for (let k = 0; k < 900; k++) for (let y = 0; y < lh; y++) for (let x = (y + k) & 1; x < lw; x += 2) { const i = y * lw + x; if (!in_[i]) continue; const l = x > 0 ? u[i - 1] : u[i], r = x < lw - 1 ? u[i + 1] : u[i], t = y > 0 ? u[i - lw] : 0, b = y < lh - 1 ? u[i + lw] : u[i]; u[i] += 1.92 * ((l + r + t + b + 1) / 4 - u[i]); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!mask[i]) continue; const fx = clamp((x - 1) / q, 0, lw - 1.001), fy = clamp((y - 1) / q, 0, lh - 1.001), X = Math.floor(fx), Y = Math.floor(fy), a = fx - X, b = fy - Y, v = (u[Y * lw + X] * (1 - a) + u[Y * lw + X + 1] * a) * (1 - b) + (u[(Y + 1) * lw + X] * (1 - a) + u[(Y + 1) * lw + X + 1] * a) * b; const h = Math.sqrt(Math.max(0, v)) * 2 * q; z[i] = h / (1 + (h / R) ** 2.6) ** (1 / 2.6); }
  { const soft = blur(z, W, H, 3.2); for (let i = 0; i < N; i++) if (mask[i]) z[i] = soft[i]; }

  // The head stands in front of the neck: everything above the jaw line comes forward.
  const top = Math.min(...jaw.map((p) => p[1])) - fw * 1.1, head = [[a[0] - fw * 0.42, a[1]], ...jaw, [b[0] + fw * 0.42, b[1]], [b[0] + fw * 0.7, top], [a[0] - fw * 0.7, top]];
  let lift = new Float32Array(N); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (poly(head, x, y)) lift[y * W + x] = 1; lift = blur(lift, W, H, fw * 0.055);
  for (let i = 0; i < N; i++) z[i] += lift[i] * fw * 0.2;

  const add = (cx, cy, sx, sy, k, ang = 0) => { const c = Math.cos(ang), s = Math.sin(ang), r = Math.max(sx, sy) * 3.2; for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x++) { const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c; z[y * W + x] += k * Math.exp(-(u * u) / (2 * sx * sx) - (v * v) / (2 * sy * sy)); } };
  const tilt = Math.atan2(b[1] - a[1], b[0] - a[0]), LE = mid(P('leftEye')), RE = mid(P('rightEye')), lips = P('lips'), M = mid(lips), crest = P('crest'), chin = jaw[8], nose = P('nose');
  // Nose: a ridge that grows from between the eyes to the tip, then falls away
  const br = crest[0], tip = [mid(nose)[0], mid(nose)[1] - fw * 0.035];
  let ridge = new Float32Array(N); for (let i = 0; i <= 26; i++) { const t = i / 26, cx = br[0] + (tip[0] - br[0]) * t, cy = br[1] + (tip[1] - br[1]) * t, w = fw * (0.034 + 0.03 * t), k = fw * (0.03 + 0.155 * t ** 1.25), r = Math.ceil(w * 3); for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const q = ((x - cx) ** 2 + ((y - cy) * 1.15) ** 2) / (2 * w * w), v = k * Math.exp(-q); if (v > ridge[y * W + x]) ridge[y * W + x] = v; } }
  ridge = blur(ridge, W, H, 2.2); for (let i = 0; i < N; i++) z[i] += ridge[i];
  for (const e of [LE, RE]) { add(e[0], e[1] - fw * 0.005, fw * 0.105, fw * 0.058, -fw * 0.062, tilt); add(e[0], e[1], fw * 0.05, fw * 0.032, fw * 0.024, tilt); }
  for (const k of ['leftBrow', 'rightBrow']) { const c = mid(P(k)); add(c[0], c[1] - fw * 0.01, fw * 0.12, fw * 0.04, fw * 0.03, tilt); }
  for (const [e, s] of [[LE, -1], [RE, 1]]) add(e[0] + s * fw * 0.05, e[1] + fw * 0.2, fw * 0.11, fw * 0.09, fw * 0.035, tilt);
  add(M[0], M[1], fw * 0.105, fw * 0.045, fw * 0.05, tilt); add(M[0], M[1] + fw * 0.105, fw * 0.09, fw * 0.03, -fw * 0.02, tilt); add(chin[0], chin[1] - fw * 0.09, fw * 0.1, fw * 0.075, fw * 0.055, tilt);

  // Fine relief from the photo: folds, seams, hair. Gentle on the face.
  const fine = blur(lum, W, H, 0.9), wide = blur(lum, W, H, 7), wider = blur(lum, W, H, 22);
  const face = blur(Float32Array.from({ length: N }, (_, i) => (poly([...jaw, [b[0], b[1] - fw * 0.5], [a[0], a[1] - fw * 0.5]], i % W, Math.floor(i / W)) ? 1 : 0)), W, H, fw * 0.04);
  for (let i = 0; i < N; i++) if (mask[i]) z[i] += (fine[i] - wide[i]) * R * (0.12 - face[i] * 0.07) + (wide[i] - wider[i]) * R * 0.2 * (1 - face[i]);

  const s = blur(z, W, H, 1.3), max = Math.max(...Array.from({ length: 4000 }, (_, i) => s[Math.floor((i / 4000) * N)])) * 1.04, out = Buffer.alloc(N * 3), n = new Float32Array(N * 3);
  const g = (x, y) => s[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const nx = (g(x - 1, y) - g(x + 1, y)) * 0.5, ny = (g(x, y + 1) - g(x, y - 1)) * 0.5, l = Math.hypot(nx, ny, 1), i = y * W + x; n.set([nx / l, ny / l, 1 / l], i * 3); out[i * 3] = clamp(nx / l * 0.5 + 0.5) * 255; out[i * 3 + 1] = clamp(ny / l * 0.5 + 0.5) * 255; out[i * 3 + 2] = clamp(s[i] / max) * 255; }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).avif({ quality: 78, effort: 4, chromaSubsampling: '4:4:4' }).toFile(`public/people/${who}-relief.avif`);
  console.log(who, W, H, 'face width', fw.toFixed(0), 'depth/height', (max / H).toFixed(3));

  // Test lighting: key from the right, from the left, from above
  for (const L of [[0.85, 0.25, 0.42], [-0.85, 0.25, 0.42], [0.1, 0.95, 0.35]]) {
    const l = Math.hypot(...L), px = Buffer.alloc(N * 3);
    for (let i = 0; i < N; i++) { const k = Math.max(0, (n[i * 3] * L[0] + n[i * 3 + 1] * L[1] + n[i * 3 + 2] * L[2]) / l), e = mask[i] * (0.02 + 1.7 * k ** 1.2); for (let c = 0; c < 3; c++) px[i * 3 + c] = clamp(((rgba[i * 4 + c] / 255) ** 2.2 * e) ** (1 / 2.2)) * 255; }
    sheets.push(await sharp(px, { raw: { width: W, height: H, channels: 3 } }).extract({ left: Math.max(0, Math.round(mid(jaw)[0] - 190)), top: 0, width: Math.min(380, W), height: 560 }).png().toBuffer());
  }
}
await sharp({ create: { width: 6 * 386, height: 560, channels: 3, background: '#f0f' } }).composite(sheets.map((input, i) => ({ input, left: i * 386, top: 0 }))).png().toFile('tools/.work/relief.png');
