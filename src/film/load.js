// Loads everything the film needs and reports real progress in bytes.
import * as THREE from 'three';

export class Loader {
  constructor(base) { this.base = base; this.total = 0; this.got = 0; this.onProgress = () => {}; }
  async bytes(path, size) {
    this.total += size; const res = await fetch(this.base + path); if (!res.ok) throw new Error(`${path}: ${res.status}`);
    const parts = [], reader = res.body.getReader(); let mine = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); mine += value.length; this.got += value.length; this.onProgress(Math.min(1, this.got / this.total)); }
    this.got += size - mine; return new Blob(parts, { type: res.headers.get('content-type') ?? 'image/avif' });
  }
  async bitmap(path, size, premultiply = false) { return createImageBitmap(await this.bytes(path, size), { colorSpaceConversion: 'none', premultiplyAlpha: premultiply ? 'premultiply' : 'none' }); }
  async texture(path, size, { repeat = false, mips = true, aniso = 8, premultiply = false } = {}) {
    const t = new THREE.Texture(await this.bitmap(path, size, premultiply)); t.flipY = false; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
  }
  // Baked air arrives as a sheet of slices and becomes a solid 3D texture.
  async air(path, size, info) {
    const b = await this.bitmap(path, size), [nx, ny, nz] = info.cells, c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(b, 0, 0); const px = g.getImageData(0, 0, b.width, b.height).data, out = new Uint8Array(nx * ny * nz * 4);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { const from = ((Math.floor(z / info.cols) * ny + y) * b.width + (z % info.cols) * nx) * 4; out.set(px.subarray(from, from + nx * 4), (z * ny + y) * nx * 4); }
    const t = new THREE.Data3DTexture(out, nx, ny, nz); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    return { tex: t, min: new THREE.Vector3(...info.min), max: new THREE.Vector3(...info.max), lo: new THREE.Vector3(...info.room.min), hi: new THREE.Vector3(...info.room.max), slant: new THREE.Vector2(...info.slant), scale: info.scale };
  }
}
