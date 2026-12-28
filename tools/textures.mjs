// Paints the seamless surface textures: cast concrete (tone + relief) and large weather stains.
import sharp from 'sharp';
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n, fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
// Gradient noise that repeats every `per` cells
function noise(x, y, per, s) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y;
  const g = (i, j) => { const a = hash(mod(X + i, per), mod(Y + j, per), s) * 6.2831853; return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j); };
  const u = fade(fx), v = fade(fy), a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
const fbm = (x, y, per, oct, s) => { let v = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { v += a * noise(x * per * f, y * per * f, per * f, s + i); a *= 0.5; f *= 2; } return v; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

async function concrete(S = 1024, metres = 4.8) {
  const px = S / metres, h = new Float32Array(S * S), tone = new Float32Array(S * S), pw = 2.4 * px, ph = 1.2 * px;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = y * S + x;
    const grain = fbm(u, v, 48, 4, 11), soft = fbm(u, v, 5, 4, 31), cloud = fbm(u, v, 3, 3, 51);
    const cx = Math.floor(x / pw), cy = Math.floor(y / ph), dx = Math.min(mod(x, pw), pw - mod(x, pw)), dy = Math.min(mod(y, ph), ph - mod(y, ph));
    const seam = 1 - smooth(0.6, 2.4, Math.min(dx, dy)), lip = (1 - smooth(2, 26, Math.min(dx, dy))) * (0.5 + 0.5 * fbm(u, v, 24, 2, 71));
    h[i] = grain * 0.35 + soft * 0.9 - seam * 1.7 - lip * 0.12;
    tone[i] = 0.56 + (hash(cx, cy, 5) - 0.5) * 0.16 + cloud * 0.26 + soft * 0.12 + grain * 0.07 - seam * 0.3 - lip * 0.05;
  }
  const dot = (cx, cy, r, d, dark) => { for (let y = -r - 3; y <= r + 3; y++) for (let x = -r - 3; x <= r + 3; x++) { const q = Math.hypot(x, y), k = 1 - smooth(r - 1.2, r + 1.2, q), i = mod(Math.round(cy + y), S) * S + mod(Math.round(cx + x), S); h[i] -= k * d; tone[i] -= k * dark; } };
  for (let py = 0; py < 4; py++) for (let qx = 0; qx < 2; qx++) for (const a of [0.17, 0.5, 0.83]) for (const b of [0.25, 0.75]) dot((qx + a) * pw, (py + b) * ph, 5, 3.2, 0.4);
  for (let k = 0; k < 900; k++) dot(hash(k, 1, 9) * S, hash(k, 2, 9) * S, 0.8 + hash(k, 3, 9) ** 3 * 3.4, 0.9, 0.12);
  const out = Buffer.alloc(S * S * 3), at = (x, y) => h[mod(y, S) * S + mod(x, S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * 0.5, ny = (at(x, y - 1) - at(x, y + 1)) * 0.5, i = (y * S + x) * 3;
    out[i] = Math.max(0, Math.min(255, tone[y * S + x] * 255)); out[i + 1] = Math.max(0, Math.min(255, 128 + nx * 110)); out[i + 2] = Math.max(0, Math.min(255, 128 + ny * 110));
  }
  await sharp(out, { raw: { width: S, height: S, channels: 3 } }).avif({ quality: 62, effort: 4, chromaSubsampling: '4:4:4' }).toFile('public/set/concrete.avif');
}

async function stains(S = 1024) {
  // R: water running down, G: broad clouding, B: fine speckle
  const out = Buffer.alloc(S * S * 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 3, wob = noise(u * 6, v * 6, 6, 3) * 0.012;
    const run = Math.pow(Math.max(0, noise((u + wob) * 46, v * 2, 46, 7) * 0.7 + noise((u + wob) * 110, v * 4, 110, 8) * 0.45 + 0.1), 1.2) * (0.55 + 0.6 * noise(u * 7, v * 3, 21, 9));
    out[i] = Math.max(0, Math.min(255, run * 300)); out[i + 1] = Math.max(0, Math.min(255, 128 + fbm(u, v, 4, 5, 17) * 190)); out[i + 2] = Math.max(0, Math.min(255, 128 + fbm(u, v, 40, 3, 27) * 150));
  }
  await sharp(out, { raw: { width: S, height: S, channels: 3 } }).avif({ quality: 50, effort: 4, chromaSubsampling: '4:4:4' }).toFile('public/set/stains.avif');
}
await Promise.all([concrete(), stains()]);
const a = await sharp('public/set/concrete.avif').resize(640).png().toBuffer(), b = await sharp('public/set/stains.avif').resize(640).png().toBuffer();
await sharp({ create: { width: 1288, height: 640, channels: 3, background: '#f0f' } }).composite([{ input: a, left: 0, top: 0 }, { input: b, left: 648, top: 0 }]).png().toFile('tools/.work/tex.png');
