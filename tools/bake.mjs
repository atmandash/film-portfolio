// Bakes one set:  node tools/bake.mjs hall [surface samples] [air samples] [bounces]
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import { word } from '../src/film/letters.js';

const [name, spp = 64, air = 64, bounces = 4] = process.argv.slice(2);
const mod = await import(`../src/sets/${name}.js`), work = `tools/.work/${name}`, outDir = 'public/set';
await mkdir(work, { recursive: true });
const SIZE = mod.MAP ?? 2048;
const b = mod[name]().pack(SIZE);
console.log(name, b.faces.length, 'faces', b.lamps.length, 'lamps', b.detail.toFixed(1), 'texels a metre');

/* things that only cast shadows */
if (mod.HALL_NAMES && name === 'hall') for (const n of mod.HALL_NAMES) b.block(word(n.text, { cap: n.cap, depth: n.depth, align: 0.5, at: [n.x, n.y, n.z] }).attributes.position.array, 0.25);
if (mod.figures) for (const f of mod.figures()) b.block(await silhouette(f), 0.1);

for (const s of b.solids ?? []) b.block((s.geometry.index ? s.geometry.toNonIndexed() : s.geometry).attributes.position.array, b.albedo);

async function silhouette({ who, x, y, z, w, h }) {
  const W = 72, H = Math.round((W * h) / w), a = await sharp(`public/people/${who}.webp`).extractChannel(3).resize(W, H, { fit: 'fill' }).raw().toBuffer(), out = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (a[j * W + i] > 127) {
    let e = i; while (e < W && a[j * W + e] > 127) e++;
    const x0 = x + (i / W) * w, x1 = x + (e / W) * w, y1 = y - (j / H) * h, y0 = y - ((j + 1) / H) * h;
    out.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z); i = e;
  }
  return out;
}

const scene = { quads: b.lamps, suns: b.suns, sky: b.sky, cell: [0, 0, 0] };
await writeFile(`${work}/tris.bin`, Buffer.from(b.triangles().buffer));

async function run(points, samples, cell) {
  await writeFile(`${work}/points.bin`, Buffer.from(points.buffer, points.byteOffset, points.byteLength));
  await writeFile(`${work}/scene.json`, JSON.stringify({ ...scene, cell }));
  await new Promise((ok, no) => spawn('tools/.work/bake', [work, String(samples), String(bounces)], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error('bake failed')) : ok())));
  const f = await readFile(`${work}/out.bin`); return new Float32Array(f.buffer, f.byteOffset, f.byteLength / 4);
}

// Square-root coding with a touch of noise: smooth darks from 8 bits.
const scaleOf = (v, q) => { const s = Float32Array.from(v.filter((x) => x > 0)).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 1; };
const code = (v, s) => Math.max(0, Math.min(255, Math.sqrt(Math.max(0, v) / s) * 255 + Math.random() - 0.0));

const meta = JSON.parse(await readFile('src/sets/baked.json', 'utf8').catch(() => '{}')); meta[name] ??= {};

/* surfaces */
if (+spp) {
  const { points, where } = b.texels(), r = await run(points, spp, [0, 0, 0]);
  const N = SIZE * SIZE, map = [0, 1, 2].map(() => new Float32Array(N)), dir = [0, 1, 2].map(() => new Float32Array(N)), ok = new Uint8Array(N), own = new Int32Array(N).fill(-1);
  for (let i = 0; i < where.length; i++) { const w = where[i]; own[w] = i; if (mod.KEEP && !mod.KEEP(points[i * 6], points[i * 6 + 1], points[i * 6 + 2])) { for (let c = 0; c < 12; c++) r[i * 12 + c] = 0; continue; } if (r[i * 12 + 3] > 0.7) ok[w] = 1; }
  // Bounced light is soft by nature: smooth it inside each face, and leave direct light and its shadows crisp.
  let k = 0;
  b.faces.forEach((f, q) => {
    const c = b.at[q], M = c.w * c.h, from = k; k += M; let total;
    for (let ch = 0; ch < 3; ch++) {
      let a = new Float32Array(M), wgt = new Float32Array(M); for (let i = 0; i < M; i++) if (r[(from + i) * 12 + 3] > 0.7) { a[i] = r[(from + i) * 12 + 4 + ch]; wgt[i] = 1; }
      const soft = (src, S) => { const R = Math.ceil(S * 2.2), g = Array.from({ length: R + 1 }, (_, i) => Math.exp((-i * i) / (2 * S * S))), t = new Float32Array(M), o = new Float32Array(M);
        for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { let v = 0; for (let i = -R; i <= R; i++) { const X = Math.min(c.w - 1, Math.max(0, x + i)); v += src[y * c.w + X] * g[Math.abs(i)]; } t[y * c.w + x] = v; }
        for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { let v = 0; for (let i = -R; i <= R; i++) { const Y = Math.min(c.h - 1, Math.max(0, y + i)); v += t[Y * c.w + x] * g[Math.abs(i)]; } o[y * c.w + x] = v; } return o; };
      const S = Math.min(4.5, Math.min(c.w, c.h) / 5), n = soft(a, S), d = soft(wgt, S);
      // Direction of the light, smoothed the same way. Its length says how much to trust it: 1 = one clear source, 0 = from everywhere.
      const v = new Float32Array(M); for (let i = 0; i < M; i++) if (r[(from + i) * 12 + 3] > 0.7) v[i] = r[(from + i) * 12 + 8 + ch]; const nd = soft(v, S);
      if (!ch) { const all = new Float32Array(M); for (let i = 0; i < M; i++) if (r[(from + i) * 12 + 3] > 0.7) for (const j of [0, 1, 2, 4, 5, 6]) all[i] += r[(from + i) * 12 + j]; total = soft(all, S); }
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const i = y * c.w + x, w = (c.y + y) * SIZE + c.x + x; map[ch][w] = (ok[w] && !(mod.BOUNCE_ONLY ?? []).includes(ch) ? r[(from + i) * 12 + ch] : 0) + (d[i] > 1e-4 ? n[i] / d[i] : 0); dir[ch][w] = total[i] > 1e-7 ? nd[i] / total[i] : 0; }
    }
  });
  // Texels buried inside other blocks, and the gutters, borrow from their neighbours.
  for (let pass = 0; pass < 24; pass++) {
    const add = [];
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const w = y * SIZE + x; if (ok[w]) continue;
      let n = 0; const s = [0, 0, 0, 0, 0, 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + dx, Y = y + dy, q = Y * SIZE + X; if (X < 0 || Y < 0 || X >= SIZE || Y >= SIZE || !ok[q]) continue; n++; for (let c = 0; c < 3; c++) { s[c] += map[c][q]; s[3 + c] += dir[c][q]; } }
      if (n && (own[w] >= 0 || pass < 3)) add.push([w, s.map((v) => v / n)]);
    }
    if (!add.length) break;
    for (const [w, s] of add) { ok[w] = 1; for (let c = 0; c < 3; c++) { map[c][w] = s[c]; dir[c][w] = s[3 + c]; } }
  }
  const scale = map.map((m) => scaleOf(m, 0.9985)), px = Buffer.alloc(N * 3), half = SIZE / 2, dx = Buffer.alloc(half * half * 3);
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = code(map[c][i], scale[c]);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    const v = [0, 0, 0]; for (const [a, d] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let c = 0; c < 3; c++) v[c] += dir[c][(y * 2 + d) * SIZE + x * 2 + a];
    const l = Math.max(4, Math.hypot(...v)); for (let c = 0; c < 3; c++) dx[(y * half + x) * 3 + c] = Math.round((v[c] / l) * 127 + 128);
  }
  const raw = { raw: { width: SIZE, height: SIZE, channels: 3 } }, rawD = { raw: { width: half, height: half, channels: 3 } };
  await Promise.all([
    sharp(px, raw).avif({ quality: 72, effort: 4, chromaSubsampling: '4:4:4' }).toFile(`${outDir}/${name}-light.avif`),
    sharp(dx, rawD).avif({ quality: 60, effort: 4, chromaSubsampling: '4:4:4' }).toFile(`${outDir}/${name}-from.avif`),
    sharp(px, raw).resize(1024).png().toFile(`${work}/light.png`),
  ]);
  meta[name].light = scale.map((s) => +s.toPrecision(5)); meta[name].size = SIZE;
  console.log('  light scale', meta[name].light);
}

/* air */
const A = mod[`${name.toUpperCase()}_AIR`];
if (+air && A) {
  const [nx, ny, nz] = A.cells, d = [0, 1, 2].map((i) => (A.max[i] - A.min[i]) / A.cells[i]), pts = new Float32Array(nx * ny * nz * 6); let k = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const Z = (z + 0.5) * d[2], [sx, sy] = A.slant ?? [0, 0]; pts[k++] = A.min[0] + (x + 0.5) * d[0] - Z * sx; pts[k++] = A.min[1] + (y + 0.5) * d[1] - Z * sy; pts[k++] = A.min[2] + Z; k += 3; }
  const r = await run(pts, air, d.map((v) => v * 0.5)), N = nx * ny * nz, sx = nx, sxy = nx * ny, vol = [0, 1, 2].map((c) => {
    // Same idea in the air: beams stay sharp, the glow between them is smoothed.
    let a = new Float32Array(N), w = new Float32Array(N); for (let i = 0; i < N; i++) if (r[i * 12 + 3] > 0.5) { a[i] = r[i * 12 + 4 + c]; w[i] = 1; }
    for (let pass = 0; pass < 2; pass++) for (const o of [1, sx, sxy]) { const A2 = new Float32Array(N), W2 = new Float32Array(N); for (let i = 0; i < N; i++) { const p = i - o, q = i + o; A2[i] = a[i] * 2 + (p >= 0 ? a[p] : 0) + (q < N ? a[q] : 0); W2[i] = w[i] * 2 + (p >= 0 ? w[p] : 0) + (q < N ? w[q] : 0); } a = A2; w = W2; }
    const v = new Float32Array(N); for (let i = 0; i < N; i++) v[i] = r[i * 12 + 3] > 0.5 ? r[i * 12 + c] + a[i] / w[i] : -1; return v; });
  // Cells inside walls take their neighbours' light, so nothing dark leaks out of the concrete.
  for (let pass = 0; pass < 3; pass++) for (const v of vol) { const src = v.slice(); for (let i = 0; i < N; i++) if (src[i] < 0) { let s = 0, n = 0; for (const o of [1, -1, nx, -nx, nx * ny, -nx * ny]) { const q = i + o; if (q >= 0 && q < N && src[q] >= 0) { s += src[q]; n++; } } if (n) v[i] = s / n; } }
  const scale = vol.map((v) => scaleOf(v, 0.9995)), cols = Math.ceil(Math.sqrt((nz * ny) / nx)), rows = Math.ceil(nz / cols), W = cols * nx, H = rows * ny, px = Buffer.alloc(W * H * 3);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = (z * ny + y) * nx + x, o = ((Math.floor(z / cols) * ny + y) * W + (z % cols) * nx + x) * 3; for (let c = 0; c < 3; c++) px[o + c] = code(vol[c][i], scale[c]); }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).avif({ quality: 74, effort: 4, chromaSubsampling: '4:4:4' }).toFile(`${outDir}/${name}-air.avif`);
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toFile(`${work}/air.png`);
  meta[name].air = { scale: scale.map((s) => +s.toPrecision(5)), cells: A.cells, min: A.min, max: A.max, cols, slant: A.slant ?? [0, 0], room: A.room ?? { min: A.min, max: A.max } };
  console.log('  air scale', meta[name].air.scale, `${W}x${H}`);
}
await writeFile('src/sets/baked.json', JSON.stringify(meta, null, 1));
