// Scene 2: the stack. Down a shaft where daylight pours through the words.
import * as THREE from 'three';
import { shaft, layout, SHAFT, SUN } from '../sets/shaft.js';
import { concrete, water } from '../film/stuff.js';
import { split } from './hall.js';

export function buildShaft(film, A) {
  const scene = new THREE.Scene(), built = shaft().pack(2048), { solid, pool } = split(built), info = layout();
  const wall = concrete({ light: A.shaftLight, from: A.shaftFrom, detail: A.concrete, stains: A.stains, scale: A.sets.shaft.light }), sea = water({ light: A.shaftLight, scale: A.sets.shaft.light });
  const room = new THREE.Mesh(solid, wall), surface = new THREE.Mesh(pool, sea); room.frustumCulled = surface.frustumCulled = false; scene.add(room, surface);

  // The cut-out strips: fronts use their patch of baked light, the cut edges glow from the daylight behind them.
  for (const s of built.solids) {
    const g = s.geometry, f = built.faces[s.face], P = g.attributes.position, N = g.attributes.normal, n = P.count, uv = new Float32Array(n * 2), uv1 = new Float32Array(n * 2), mat = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), front = N.getZ(i) > 0.5; uv.set([x, y], i * 2); uv1.set(built.spot(s.face, Math.min(1, Math.max(0, (x - f.o[0]) / f.U)), Math.min(1, Math.max(0, (y - f.o[1]) / f.V))), i * 2); mat[i] = front ? 0 : 2; }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', P); b.setAttribute('normal', N); b.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); b.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); b.setAttribute('mat', new THREE.BufferAttribute(mat, 1));
    const m = new THREE.Mesh(b, wall); m.frustumCulled = true; b.computeBoundingSphere(); scene.add(m);
  }
  wall.uniforms.uReveal.value.set(SHAFT.wall - SHAFT.thick, SHAFT.wall);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, info.height + 40), new THREE.MeshBasicMaterial()); sky.position.set(0, info.height / 2, SHAFT.wall - 3); scene.add(sky);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); top.rotation.x = Math.PI / 2; top.position.set(0, info.height + 0.01, 0); scene.add(top);
  const light = [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)];
  const dim = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], state = { wall: 0.5, words: 1.6 };
  const set = {
    scene, state, light, floors: null, air: A.shaftAir, toward: new THREE.Vector3(...SUN).normalize(), mirror: { hide: [surface] }, surface, info, sky,
    flip(s) { wall.uniforms.uFlip.value = s; },
    prepare(t) {
      dim[0].copy(light[0]).multiplyScalar(state.wall); dim[1].copy(light[1]); dim[2].copy(light[2]); wall.lit(dim); const F = set.floors; if (F) { wall.uniforms.uByFloor.value = 1; F.forEach((f, i) => wall.uniforms.uFloors.value[i].copy(f)); dim[1].multiply(F[3]); } sea.lit(dim); sea.uniforms.uT.value = t; sea.uniforms.tMirror.value = film.reflection.texture; sea.uniforms.uRes.value.set(film.w, film.h); sea.uniforms.uPool.value.set(1e5, 1e5, 1, 1);
      sky.material.color.setRGB(...light[0].toArray().map((v) => v * state.words)); wall.uniforms.uEdge.value.copy(light[0]).multiplyScalar(state.words * 0.55); top.material.color.setRGB(...light[2].toArray().map((v) => v * 1.5));
    },
  };
  return set;
}
