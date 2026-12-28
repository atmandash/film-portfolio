// Set builder. Rooms are made of flat faces; every face gets its own patch of the lightmap.
// The site and the light baker both run this file, so the geometry and the baked light always agree.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);

const at = (f, a, b) => (f.corners ? f.o.map((_, q) => (f.corners[0][q] * (1 - a) + f.corners[1][q] * a) * (1 - b) + (f.corners[3][q] * (1 - a) + f.corners[2][q] * a) * b) : f.o.map((x, q) => x + f.u[q] * a + f.v[q] * b));

export class Build {
  constructor() { this.faces = []; this.lamps = []; this.suns = []; this.sky = [0, 0, 0]; this.blockers = []; this.albedo = 0.42; }

  // A flat face from corner o along u and v; it faces u × v. k = lightmap detail, m = material number.
  face(o, u, v, { k = 1, m = 0, albedo = this.albedo, hidden = false, ghost = false } = {}) {
    const c = cross(u, v), l = len(c);
    this.faces.push({ o, u, v, n: c.map((x) => x / l), U: len(u), V: len(v), k, m, albedo, hidden, ghost });
    return this;
  }

  // Any four-cornered patch, corners given anticlockwise as seen from the side it faces.
  patch(p0, p1, p2, p3, { k = 1, m = 0, albedo = this.albedo } = {}) {
    const c = cross(sub(p2, p0), sub(p3, p1)), l = len(c);
    this.faces.push({ o: p0, corners: [p0, p1, p2, p3], n: c.map((x) => x / l), U: (len(sub(p1, p0)) + len(sub(p2, p3))) / 2, V: (len(sub(p3, p0)) + len(sub(p2, p1))) / 2, k, m, albedo, hidden: false, ghost: false });
    return this;
  }

  // An upright block between two corners. skip lists faces to leave out: x X y Y z Z (capital = the positive side).
  box([x0, y0, z0], [x1, y1, z1], { skip = '', ...o } = {}) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, on = (f) => !skip.includes(f);
    if (on('X')) this.face([x1, y0, z1], [0, 0, -dz], [0, dy, 0], o);
    if (on('x')) this.face([x0, y0, z0], [0, 0, dz], [0, dy, 0], o);
    if (on('Z')) this.face([x0, y0, z1], [dx, 0, 0], [0, dy, 0], o);
    if (on('z')) this.face([x1, y0, z0], [-dx, 0, 0], [0, dy, 0], o);
    if (on('Y')) this.face([x0, y1, z1], [dx, 0, 0], [0, 0, -dz], o);
    if (on('y')) this.face([x0, y0, z0], [dx, 0, 0], [0, 0, dz], o);
    return this;
  }

  // A glowing rectangle. g = light group (0, 1 or 2). It shines towards u × v.
  lamp(p, u, v, e, g) { this.lamps.push({ p, u, v, e, g }); return this; }
  sun(dir, degrees, e, g) { const l = len(dir); this.suns.push({ dir: dir.map((x) => x / l), cos: Math.cos((degrees * Math.PI) / 180), e, g }); return this; }
  // Loose triangles that only cast shadows (letters, figures).
  block(positions, albedo = 0.2) { this.blockers.push({ positions, albedo }); return this; }

  // Lay every face out in a square lightmap, as finely as will fit.
  pack(size, most = 40) {
    const pad = 2, F = this.faces.map((f, i) => ({ f, i }));
    const place = (d) => {
      const R = F.map(({ f, i }) => ({ i, w: Math.max(3, Math.min(size - pad * 2, Math.round(f.U * d * f.k) + 1)), h: Math.max(3, Math.min(size - pad * 2, Math.round(f.V * d * f.k) + 1)) }));
      R.forEach((r) => { r.turn = r.h > r.w; if (r.turn) [r.w, r.h] = [r.h, r.w]; });
      R.sort((a, b) => b.h - a.h || b.w - a.w || a.i - b.i);
      let x = pad, y = pad, row = 0; const spots = [];
      for (const r of R) {
        if (x + r.w + pad > size) { x = pad; y += row + pad; row = 0; }
        if (y + r.h + pad > size) return null;
        spots[r.i] = { x, y, w: r.w, h: r.h, turn: r.turn }; x += r.w + pad; row = Math.max(row, r.h);
      }
      return spots;
    };
    let lo = 0.05, hi = most;
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (place(mid)) lo = mid; else hi = mid; }
    this.size = size; this.detail = lo; this.at = place(lo);
    return this;
  }

  // Geometry for the site.
  geometry() {
    const n = this.faces.length, position = new Float32Array(n * 12), normal = new Float32Array(n * 12), uv = new Float32Array(n * 8), uv1 = new Float32Array(n * 8), mat = new Float32Array(n * 4), index = [];
    this.faces.forEach((f, i) => {
      if (f.hidden) return;
      const c = this.at[i], S = this.size;
      [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b], k) => {
        const v = i * 4 + k, p = at(f, a, b), s = c.turn ? b : a, t = c.turn ? a : b;
        position.set(p, v * 3); normal.set(f.n, v * 3); mat[v] = f.m;
        const A = f.n.map(Math.abs);
        uv.set(f.corners ? [a * f.U + (i % 7) * 0.61, b * f.V + (i % 5) * 0.83] : A[0] > 0.7 ? [p[2], p[1]] : A[2] > 0.7 ? [p[0], p[1]] : [p[0], p[2]], v * 2);
        uv1.set([(c.x + 0.5 + s * (c.w - 1)) / S, (c.y + 0.5 + t * (c.h - 1)) / S], v * 2);
      });
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    return { position, normal, uv, uv1, mat, index };
  }

  // Lightmap position of a point on face i, given 0..1 along u and v.
  spot(i, a, b) { const c = this.at[i], s = c.turn ? b : a, t = c.turn ? a : b; return [(c.x + 0.5 + s * (c.w - 1)) / this.size, (c.y + 0.5 + t * (c.h - 1)) / this.size]; }

  // For the baker: solid triangles, and one point per lightmap texel.
  triangles() {
    const out = [];
    for (const f of this.faces) {
      if (f.ghost) continue; // only a patch of lightmap; its real shape arrives as a blocker
      const p = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => at(f, a, b));
      out.push(...p[0], ...p[1], ...p[2], f.albedo, 0, ...p[0], ...p[2], ...p[3], f.albedo, 0);
    }
    for (const { positions: P, albedo } of this.blockers) for (let i = 0; i < P.length; i += 9) out.push(...P.slice(i, i + 9), albedo, 1);
    return new Float32Array(out);
  }

  texels() {
    let count = 0; this.faces.forEach((f, i) => { count += this.at[i].w * this.at[i].h; });
    const points = new Float32Array(count * 6), where = new Uint32Array(count); let k = 0;
    this.faces.forEach((f, i) => {
      const c = this.at[i], inset = 0.015;
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
        const s = x / (c.w - 1), t = y / (c.h - 1), a0 = c.turn ? t : s, b0 = c.turn ? s : t;
        const a = Math.min(1 - inset / f.U, Math.max(inset / f.U, a0)), b = Math.min(1 - inset / f.V, Math.max(inset / f.V, b0));
        const p = at(f, a, b); for (let q = 0; q < 3; q++) { points[k * 6 + q] = p[q] + f.n[q] * 0.002; points[k * 6 + 3 + q] = f.n[q]; }
        where[k++] = (c.y + y) * this.size + c.x + x;
      }
    });
    return { points, where };
  }
}
export { sub, cross, len };
