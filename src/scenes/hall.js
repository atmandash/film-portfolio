// Scene 1: the hall. Two figures in the mist, a blade of light between them.
import * as THREE from 'three';
import { hall, HALL, HALL_NAMES, figures } from '../sets/hall.js';
import { concrete, water, glow } from '../film/stuff.js';
import { figure } from '../film/figure.js';
import { word } from '../film/letters.js';
import { Ripples } from '../film/ripples.js';

export function split(built, wet = 1) {
  // Faces marked 1 are the pool floor: they become the water surface; the rest is solid.
  const g = built.geometry(), dry = [], pool = [];
  built.faces.forEach((f, i) => { (f.m === wet ? pool : dry).push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const make = (index, lift) => { const b = new THREE.BufferGeometry(); let p = g.position; if (lift) { p = p.slice(); index.forEach((v) => { p[v * 3 + 1] = 0; }); } b.setAttribute('position', new THREE.BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3)); b.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); b.setAttribute('uv1', new THREE.BufferAttribute(g.uv1, 2)); b.setAttribute('mat', new THREE.BufferAttribute(g.mat, 1)); b.setIndex(index); return b; };
  return { solid: make(dry, false), pool: make(pool, true) };
}

export function letters(list, material) {
  const group = new THREE.Group();
  for (const n of list) {
    const g = word(n.text, { cap: n.cap, depth: n.depth, align: n.align ?? 0.5, at: [n.x, n.y, n.z] }); g.computeBoundingBox();
    const p = g.attributes.position.array, a = new Float32Array(p.length / 3), x0 = g.boundingBox.min.x, w = g.boundingBox.max.x - x0; for (let i = 0; i < a.length; i++) a[i] = (p[i * 3] - x0) / w;
    g.setAttribute('along', new THREE.BufferAttribute(a, 1)); const m = new THREE.Mesh(g, material); m.frustumCulled = false; group.add(m);
  }
  return group;
}

export function buildHall(film, A) {
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = true;
  const built = hall().pack(2048), { solid, pool } = split(built), wall = concrete({ light: A.hallLight, from: A.hallFrom, detail: A.concrete, stains: A.stains, scale: A.sets.hall.light }), sea = water({ light: A.hallLight, scale: A.sets.hall.light });
  const room = new THREE.Mesh(solid, wall), surface = new THREE.Mesh(pool, sea); room.frustumCulled = surface.frustumCulled = false; scene.add(room, surface);
  const sign = glow(), names = letters(HALL_NAMES, sign); scene.add(names);
  const people = figures().map((f) => { const m = figure({ map: A[f.who], relief: A[`${f.who}Relief`], w: f.w, h: f.h }); m.home = f.x + f.w / 2; m.position.set(m.home, f.y - f.h / 2, f.z); m.who = f.who; scene.add(m); return m; });
  // The bright sky beyond the opening
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(HALL.slit * 2, HALL.top), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) })); sky.position.set(0, HALL.top / 2, HALL.end + 0.02); scene.add(sky);
  const ripples = new Ripples(256); sea.uniforms.uPool.value.set(-22, -46, 44, 44);
  const light = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)];

  const set = {
    scene, light, wave: 1e4, air: A.hallAir, toward: new THREE.Vector3(0, 0.134, -0.991), mirror: { hide: [surface] }, people, names, sign, sky, surface, ripples,
    // On a narrow screen everyone stands closer together, so they can fill the frame.
    huddle(k) { people.forEach((m, i) => { m.position.x = m.home + (i ? -1.6 : 1.6) * k; }); names.children.forEach((m, i) => { const n = HALL_NAMES[i], s = 1 - 0.2 * k, x = n.x - Math.sign(n.x) * 1.4 * k; m.scale.setScalar(s); m.position.set(x - n.x * s, 0, n.z * (1 - s)); }); },
    flip(s) { wall.uniforms.uFlip.value = s; sign.uniforms.uFlip.value = s; people.forEach((p) => { p.u.uFlip.value = s; }); },
    prepare(t, dt) {
      wall.lit(light); sea.lit(light); wall.uniforms.uWave.value = sea.uniforms.uWave.value = set.wave; sea.uniforms.uT.value = t; sea.uniforms.tMirror.value = film.reflection.texture; sea.uniforms.uRes.value.set(film.w, film.h);
      sea.uniforms.tRipple.value = ripples.update(film.renderer, dt); people.forEach((p) => { p.u.uT.value = t; });
      sky.material.color.setRGB(light[0].x * 2.4, light[0].y * 2.4, light[0].z * 2.4);
    },
  };
  return set;
}
