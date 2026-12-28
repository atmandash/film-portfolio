// The film itself: five scenes, each with its camera moves, lighting cues and subtitles.
// Time inside a scene is measured in screen heights of scrolling.
import * as THREE from 'three';
import { track, ramp, clamp, mix } from './film/track.js';
import { LOOK } from './film/camera.js';
import { buildHall } from './scenes/hall.js';
import { buildShaft } from './scenes/shaft.js';
import { buildRotunda } from './scenes/rotunda.js';
import { buildArchive } from './scenes/archive.js';
import { buildShore } from './scenes/shore.js';
import { HALL } from './sets/hall.js';

const HALL_Z = HALL.figures.z + 0.9; // where the faces are, a little in front of the flat of the photographs

// tall = how much of the picture's width is missing compared with a cinema frame (0 on a desktop, 1 on a phone)
export function direct(film, A, stage) {
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), S = {};
  const pointer = stage.pointer;

  // Put the lens where a key says. fov is the height of the visible picture; wide makes sure that many metres fit across at the subject.
  function lens(k, near = 0.1, far = 400, sway = 0.25) {
    const L = film.lens, look = v.set(...k.look), pos = L.position.set(...k.pos); if (k.mid !== undefined) look.x = mix(look.x, k.mid, stage.tall);
    pos.x += pointer.x * sway * (k.sway ?? 1); pos.y += pointer.y * sway * 0.5 * (k.sway ?? 1);
    // The faintest drift, as if a person held the camera
    const t = stage.time; pos.x += Math.sin(t * 0.31) * 0.02 * sway * 4; pos.y += Math.sin(t * 0.43 + 1) * 0.014 * sway * 4;
    L.up.copy(up).applyAxisAngle(new THREE.Vector3(0, 0, 1), k.roll ?? 0); L.lookAt(look);
    let half = Math.tan((k.fov * Math.PI) / 360); if (k.wide) half = Math.max(half, k.wide / 2 / pos.distanceTo(look) / stage.aspect);
    // The picture sits between the black bars, so widen the lens and shift it to match.
    L.fov = (Math.atan(half * (stage.H / stage.pic)) * 360) / Math.PI; L.near = near; L.far = far; L.aspect = stage.W / stage.H;
    L.setViewOffset(stage.W, stage.H, 0, stage.shift, stage.W, stage.H); L.updateProjectionMatrix();
  }
  const light = (set, a, b, c) => { set.light[0].set(...a); set.light[1].set(...b); set.light[2].set(...c); };
  const base = (o) => ({ ...LOOK, ...o });

  /* ------------------------------------------------------------------ 1. THE HALL */
  S.hall = () => {
    const set = buildHall(film, A), [a, s] = set.people; let was = 1;
    const cam = track([
      { at: 0, pos: [0, 2.1, -1], look: [0, 7.9, -45], mid: 0, fov: 30, wide: 31.5, narrow: 26.4, focus: 40, aperture: 0, sway: 1, haze: 0.0036, mist: 0.0045, blade: 0.5, wash: 28, lamps: 5, ka: 1.15, ks: 1.2, exposure: 1.12 },
      { at: 0.3, pos: [0, 2.1, -1], look: [0, 7.9, -45], mid: 0, fov: 30, wide: 31.5, narrow: 26.4, aperture: 0 },
      { at: 1.45, pos: [-5.2, 12.2, -17.5], look: [-12.4, 12.6, -45], mid: -6.2, fov: 28.5, wide: 10, narrow: 10, focus: 29.5, aperture: 0.75, blade: 0.42, wash: 19, lamps: 2.6, ka: 2.7, ks: 0.05, haze: 0.0026, mist: 0.006 },
      { at: 2.45, pos: [-7.4, 12.5, -18.6], look: [-12.7, 12.7, -45], mid: -6.3, fov: 28, wide: 10, focus: 28, aperture: 0.75, ka: 2.9, ks: 0.06 },
      { at: 3.45, pos: [5.0, 12.2, -17.5], look: [12.4, 12.6, -45], mid: 6.8, fov: 28.5, wide: 10, focus: 29, aperture: 0.75, ka: 0.05, ks: 2.4, lamps: 2.6 },
      { at: 4.4, pos: [7.2, 12.5, -18.6], look: [12.7, 12.7, -45], mid: 6.9, fov: 28, wide: 10, focus: 28, aperture: 0.7, ka: 0.08, ks: 2.5, haze: 0.003, blade: 0.42 },
      { at: 5.15, pos: [0, 9, -33], look: [0, 11, -96], mid: 0, fov: 40, wide: 8, narrow: 8, focus: 50, aperture: 0, haze: 0.005, blade: 0.8, ka: 0.6, ks: 0.6, wash: 24, lamps: 4, exposure: 1.1 },
      { at: 5.9, pos: [0, 10.5, -82], look: [0, 12, -110], fov: 46, wide: 6, narrow: 6, haze: 0.012, blade: 2.4, exposure: 1.3 },
    ]);
    return {
      set, motes: ['BAKED', 300, 1.1],
      frame(p, t) {
        const k = cam(p), i = stage.intro; k.wide = mix(k.wide, k.narrow, stage.tall); lens(k, 0.2, 260, 0.7); set.huddle(stage.tall);
        // Focus is measured, not guessed: always exactly on the person in the frame.
        film.lens.updateMatrixWorld(); const focus = mix(-v.set(p < 2.95 ? a.position.x : s.position.x, 12.6, HALL_Z).applyMatrix4(film.lens.matrixWorldInverse).z, k.focus, ramp(4.45, 4.95, p));
        // Opening: the blade first, then the lamps come on one bay at a time, then the walls, then the faces.
        const lamps = i.lamps, flick = i.lamps < 1 ? 0.8 + 0.2 * Math.sin(t * 61) * Math.sin(t * 37) : 1;
        set.wave = lamps >= 1 ? 1e4 : mix(-104, 40, lamps); const g = i.wash, w = k.lamps * flick;
        light(set, [k.blade, k.blade * 0.965, k.blade * 0.9], [0.44 * k.wash * g, 0.7 * k.wash * g, 1.02 * k.wash * g], [w, w * 0.5, w * 0.19]);
        [[a, k.ka, 1], [s, k.ks, -1]].forEach(([m, e, q]) => {
          const f = i.faces, sweep = Math.sin(t * 0.23 + q) * 0.12 + pointer.x * 0.28;
          m.key(q * 0.72 + sweep, 0.34 + pointer.y * 0.12, 0.56, 1.02 * e * f, 0.95 * e * f, 0.87 * e * f);
          m.u.uSideDir.value.set(-q * 0.85, 0.28, 0.35).normalize(); m.u.uSide.value.set(0.07, 0.115, 0.19).multiplyScalar(e * f * 0.75 + 0.02);
          m.u.uRimDir.value.set(q, 0.2, 0).normalize(); m.u.uRim.value.set(1, 0.98, 0.93).multiplyScalar(0.55 * i.blade); m.u.uFill.value.set(0.006, 0.008, 0.012).multiplyScalar(1 + e * 2);
        });
        // The names stand in the water: they rise when the lights are on, and sink when the camera sets off.
        const down = Math.max(1 - i.names, ramp(0.12, 0.98, p)); set.names.position.y = -5.7 * down; set.names.visible = down < 0.999; set.sign.uniforms.uSweep.value = 1; set.sign.uniforms.uLevel.value = 1.8;
        const move = Math.abs(down - was); was = down; if (down > 0.01 && down < 0.99 && move > 0.0004) for (let n = 0; n < 3; n++) { const side = Math.random() < 0.5 ? -1 : 1; set.ripples.drop((side * (3 + Math.random() * 7.5) + 22) / 44, (-37.5 + 46 + (Math.random() - 0.5)) / 44, 0.007, -0.05 * Math.min(1, move * 90)); }
        set.surface.material.uniforms.uCalm.value = 0.42;
        return base({ haze: k.haze, hazeB: 3, hazeC: 0.12, mist: k.mist, mistFall: 0.3, smoke: 0.85, forward: 0.22, exposure: k.exposure * mix(0.9, 1, i.wash), focus, aperture: k.aperture, maxBlur: 20, contrast: 0.85, bloom: 0.1, halo: 0.022, streak: 0.02 * i.blade, sat: 1.18, low: [0.94, 1.0, 1.07], high: [1.03, 1.0, 0.95], flash: ramp(5.35, 5.9, p) ** 2 * 1.1, vignette: 0.6 });
      },
      // Ripples follow the pointer across the pool
      touch(ray) { if (ray.dir.y < -0.01) { const d = -ray.from.y / ray.dir.y, x = ray.from.x + ray.dir.x * d, z = ray.from.z + ray.dir.z * d; set.ripples.drop((x + 22) / 44, (z + 46) / 44, 0.012, -0.02 * ray.speed); } },
      drip(r) { set.ripples.drop(r(), 0.3 + r() * 0.6, 0.008, -0.05); },
    };
  };

  /* ------------------------------------------------------------------ 2. THE STACK */
  S.shaft = () => {
    const set = buildShaft(film, A), F = set.info.floors, H = set.info.height, mid = F.map((f) => (f.lo + f.hi) / 2);
    set.floors = [[1.0, 0.66, 0.36], [1.0, 0.42, 0.13], [0.16, 0.62, 0.66], [1.0, 0.24, 0.12]].map((c, i) => new THREE.Vector4(...c, i ? F[i].hi + 1 : 0)); // colour of each gallery, and the height where it takes over
    // uFloors[i].a = height above which the floor before it shows
    const cam = track([
      { at: 0, pos: [0, H - 1.6, 5.8], look: [0, H - 22, -5.5], fov: 58, wide: 9, day: [1.5, 1.44, 1.32], glow: 1.5, top: 1.6, haze: 0.032, exposure: 1.1, roll: 0, wall: 0.45, words: 2.0 },
      { at: 0.75, pos: [0, F[0].hi - 1.6, 6.2], look: [0, F[0].hi - 3.4, -7], fov: 45, wide: 14.6, day: [1, 0.955, 0.87], top: 1.5, haze: 0.022, exposure: 0.88, wall: 0.18, words: 2.2 },
      { at: 1.6, pos: [-1.9, mid[0] - 1.4, 5.4], look: [0.4, mid[0] - 2, -7], fov: 44, wide: 14.6, top: 0.9 },
      { at: 2.15, pos: [0.3, F[0].lo + 0.6, 6], look: [0, F[0].lo - 0.4, -7], fov: 45, wide: 14.6, top: 0.5, day: [1, 0.93, 0.8] },
      { at: 2.75, pos: [2.0, mid[1] + 1.6, 5.6], look: [-0.3, mid[1] + 1.2, -7], fov: 43, wide: 14.6, day: [1.05, 0.88, 0.68], exposure: 0.95, haze: 0.026, wall: 0.26 },
      { at: 3.4, pos: [0.4, F[1].lo + 1.4, 6.1], look: [0, F[1].lo + 0.4, -7], fov: 45, wide: 14.6, top: 0.3, day: [1.02, 0.92, 0.78] },
      { at: 4.0, pos: [-2.0, mid[2] + 1.8, 5.4], look: [0.3, mid[2] + 1.4, -7], fov: 43, wide: 14.6, day: [0.82, 0.97, 1.0] },
      { at: 4.65, pos: [-0.3, F[2].lo + 1.6, 6.1], look: [0, F[2].lo + 0.6, -7], fov: 45, wide: 14.6, top: 0.15, day: [0.9, 0.96, 0.96] },
      { at: 5.25, pos: [1.7, mid[3] + 1.2, 5.6], look: [-0.2, mid[3] + 0.8, -7], fov: 43, wide: 14.6, day: [1.08, 0.86, 0.72] },
      { at: 5.8, pos: [0.2, 3.1, 6.2], look: [0, 4.6, -7], fov: 47, wide: 14.6, haze: 0.028 },
      { at: 6.35, pos: [0, 0.9, 5.4], look: [0, 13, -7], fov: 62, wide: 12, haze: 0.032, exposure: 1.0 },
      { at: 6.9, pos: [0, 0.3, 4.2], look: [0, 15, -5], fov: 66, wide: 12, haze: 0.036 },
    ]);
    const { state } = set;
    return {
      set, motes: ['BAKED', 520, 1.1],
      frame(p) {
        const k = cam(p); lens(k, 0.12, 200, 0.34); state.wall = k.wall; state.words = k.words;
        light(set, k.day, [k.glow, k.glow, k.glow], [0.52 * k.top, 0.74 * k.top, 1.05 * k.top]);
        return base({ haze: k.haze, mist: 0, smoke: 0.72, forward: 0.34, crisp: [0.16, 3.1], hazeB: 0.1, hazeC: 0.12, exposure: k.exposure, contrast: 0.97, bloom: 0.07, halo: 0.02, streak: 0.012, sat: 1.12, vignette: 0.62, low: [0.96, 1, 1.05], high: [1.02, 1, 0.96], flash: (1 - ramp(0, 0.4, p)) ** 2 * 1.1, sink: ramp(6.45, 6.95, p), focus: 13, aperture: 0 });
      },
    };
  };

  /* ------------------------------------------------------------------ 3. THE ROTUNDA: twenty-four hours */
  S.rotunda = () => {
    const set = buildRotunda(film, A), st = set.state, top = set.top;
    const cam = track([
      { at: 0, pos: [0, 0.4, 3.0], look: [0, top, -1.4], mid: 0, fov: 66, wide: 10, exposure: 2.5, haze: 0.0022 },
      { at: 0.55, pos: [0, 0.8, 5.5], look: [0, top, -2.5], fov: 62, wide: 10, exposure: 2.7, haze: 0.005 },
      { at: 1.35, pos: [-3.2, 1.35, 15.2], look: [2.4, 8.2, -4], mid: 0.2, fov: 55, wide: 15, exposure: 3.1, haze: 0.0095 },
      { at: 2.35, pos: [-6.2, 1.35, 14.2], look: [2.4, 8.4, -4], mid: 0.2, fov: 54, wide: 15, exposure: 3.2 },
      { at: 3.0, pos: [-3.4, 1.1, 12.6], look: [0.9, 17.4, -3], mid: 0.4, fov: 62, wide: 15, exposure: 3.4 },
      { at: 3.6, pos: [0.2, 1.1, 12.4], look: [-0.6, 16.6, -3], mid: -0.3, fov: 61, wide: 15, exposure: 3.4 },
      { at: 4.15, pos: [2.0, 1.15, 12.4], look: [-0.2, 14.8, -2.6], mid: -0.2, fov: 61, wide: 15, exposure: 3.3 },
      { at: 4.8, pos: [4.0, 1.35, 14.3], look: [-2.4, 8.2, -4], mid: -0.2, fov: 54, wide: 15, exposure: 3.1 },
      { at: 5.2, pos: [0.4, 1.5, 16.2], look: [-2.2, 6.4, -4], mid: -0.1, fov: 48, wide: 15, exposure: 3.0 },
      { at: 5.75, pos: [0, 1.7, 13.2], look: [-1.0, 5.6, -4], mid: 0, fov: 46, wide: 14, exposure: 2.8 },
    ]);
    // sun: direction, colour x strength; sky colour; how much of the bounce comes off the wall
    const day = track([
      { at: 0.0, dir: [0.10, 1, -0.16], sun: [7.4, 6.6, 5.2], sky: [3.6, 4.7, 6.2], air: [0.5, 0.72, 1.12], wall: 0, stars: 0 },
      { at: 1.0, dir: [0.0, 1, 0.0], sun: [8.2, 6.9, 4.9], sky: [3.3, 4.3, 5.7], air: [0.5, 0.7, 1.08], wall: 0, stars: 0 },
      { at: 1.45, dir: [-0.05, 1, 0.07], sun: [8.6, 6.8, 4.4], sky: [3.1, 3.9, 5.1], air: [0.52, 0.66, 0.98], wall: 0.05, stars: 0 },
      { at: 1.95, dir: [-0.3, 1, 0.5], sun: [10.2, 6.3, 2.9], sky: [2.6, 2.7, 3.5], air: [0.62, 0.55, 0.7], wall: 0.45, stars: 0 },
      { at: 2.4, dir: [-0.62, 1, 0.98], sun: [11.5, 4.3, 1.25], sky: [1.7, 1.35, 1.9], air: [0.62, 0.34, 0.42], wall: 1, stars: 0 },
      { at: 2.75, dir: [-0.78, 0.9, 1.2], sun: [1.9, 0.42, 0.12], sky: [0.5, 0.5, 1.05], air: [0.12, 0.12, 0.28], wall: 1, stars: 0.35 },
      { at: 2.76, dir: [-0.52, 1, -0.4], sun: [0, 0, 0] },
      { at: 3.15, dir: [-0.44, 1, -0.36], sun: [1.15, 1.6, 2.5], sky: [0.26, 0.4, 0.85], air: [0.010, 0.018, 0.05], wall: 0.1, stars: 1 },
      { at: 3.6, dir: [-0.24, 1, -0.32], sun: [1.15, 1.6, 2.5], sky: [0.26, 0.4, 0.85], air: [0.010, 0.018, 0.05], wall: 0, stars: 1 },
      { at: 3.85, dir: [-0.16, 1, -0.3], sun: [0, 0, 0], sky: [0.8, 0.75, 1.3], air: [0.16, 0.14, 0.26], stars: 0.35 },
      { at: 3.86, dir: [-0.8, 0.9, -0.95], sun: [0, 0, 0] },
      { at: 4.2, dir: [-0.6, 1, -0.6], sun: [8.8, 3.9, 2.1], sky: [2.0, 1.6, 2.1], air: [0.72, 0.42, 0.4], wall: 0.8, stars: 0 },
      { at: 4.7, dir: [-0.34, 1, -0.38], sun: [8.6, 6.0, 3.8], sky: [3.0, 3.5, 4.5], air: [0.6, 0.72, 0.98], wall: 0.3 },
      { at: 5.25, dir: [-0.02, 1, 0.04], sun: [8.8, 7.6, 5.8], sky: [3.4, 4.4, 5.8], air: [0.5, 0.72, 1.12], wall: 0 },
      { at: 5.75, dir: [0.0, 1, 0.05], sun: [8.8, 7.6, 5.8], sky: [3.4, 4.4, 5.8], air: [0.5, 0.72, 1.12], wall: 0 },
    ]);
    return {
      set, motes: ['SUN', 620, 1.4], day,
      frame(p) {
        const k = cam(p), d = day(p); lens(k, 0.1, 120, 0.4);
        st.dir.set(...d.dir); st.sun.set(...d.sun); st.sky.set(...d.sky); st.air.setRGB(...d.air); st.disc.set(...d.sun).multiplyScalar(0.35); st.wallness = d.wall; st.stars = d.stars;
        return base({ haze: k.haze, mist: 0, smoke: 0.66, forward: 0.34, air: d.sky.map((x) => x * 0.0042), exposure: k.exposure, contrast: 0.52, bloom: 0.09, halo: 0.02, streak: 0.012, sat: 1.12, vignette: 0.6, sink: 1 - ramp(0.02, 0.55, p), fade: 1 - ramp(5.35, 5.75, p), low: [0.97, 1, 1.04], high: [1.03, 1, 0.95] });
      },
    };
  };

  /* ------------------------------------------------------------------ 4. LOST PROPERTY */
  S.archive = () => {
    const set = buildArchive(film, A), st = set.state, D = set.DOOR.z;
    const cam = track([
      { at: 0, pos: [0.05, 1.66, 3.4], look: [0, 1.6, -14], mid: 0, fov: 46, torch: [0.4, 1.32, 3.2], aim: [-0.3, 0.05, -2.2], power: 0, spread: 15, focus: 6, aperture: 0, leak: 0, open: 0, turn: 0, exposure: 1.55, haze: 0.012 },
      { at: 0.25, power: 0 },
      { at: 0.32, power: 1 },
      { at: 0.9, pos: [0.15, 1.62, 0.2], look: [-0.9, 1.6, -8], mid: -2.7, fov: 45, torch: [0.45, 1.32, 0], aim: [-1.9, 1.75, -4.4], power: 1, focus: 5 },
      { at: 1.6, pos: [0.35, 1.6, -6.2], look: [-1.7, 1.55, -10.2], mid: -2.8, fov: 42, torch: [0.6, 1.4, -6.1], aim: [-1.8, 1.45, -9.2], power: 0.85, spread: 17 },
      { at: 2.3, pos: [-0.35, 1.7, -13.2], look: [1.7, 2.0, -17.4], mid: 2.8, fov: 42, torch: [-0.55, 1.5, -13.1], aim: [1.8, 2.0, -16.4], power: 0.85, spread: 17 },
      { at: 3.0, pos: [0, 1.62, -21], look: [0, 2.2, -34], mid: 0, fov: 40, torch: [0.35, 1.35, -21], aim: [-0.1, 3.0, D], power: 1.5, spread: 15, focus: 13 },
      { at: 3.6, pos: [0, 1.6, -25.8], look: [0, 2.55, -34], mid: 0, fov: 42, torch: [0.3, 1.35, -26.6], aim: [0.05, 2.5, D], power: 1.0, spread: 17, focus: 8, aperture: 0, leak: 0.2 },
      { at: 4.25, pos: [-0.22, 1.2, D + 1.0], look: [0.42, 0.985, D], mid: 0.46, fov: 24, torch: [-0.5, 1.72, D + 1.35], aim: [0.47, 0.98, D], power: 0.075, spread: 9.5, focus: 1.16, aperture: 0.55, leak: 1 },
      { at: 4.75, pos: [-0.14, 1.12, D + 0.74], look: [0.445, 0.97, D], mid: 0.47, fov: 22, focus: 0.93, aperture: 0.55, turn: 0, leak: 1, power: 0.075, haze: 0.012 },
      { at: 5.15, pos: [-0.12, 1.12, D + 0.74], look: [0.445, 0.97, D], mid: 0.47, fov: 22, focus: 0.92, turn: 1, open: 0 },
      { at: 5.7, pos: [-0.25, 1.5, D + 4.2], look: [0.1, 1.45, D - 4], mid: 0.1, fov: 46, focus: 4, aperture: 0, turn: 1, open: 0.42, power: 0.0, leak: 1, exposure: 1.4, haze: 0.06 },
      { at: 6.2, pos: [0, 1.65, D + 0.15], look: [0, 1.7, D - 5], fov: 52, open: 1, power: 0, exposure: 1.6 },
    ]);
    return {
      set, motes: ['TORCH', 520, 0.5],
      frame(p, t) {
        const k = cam(p); lens(k, 0.04, 80, 0.07);
        st.pos.set(...k.torch); const loose = p < 3.8 ? 1 : 0.02, reach = 1.7 * loose;
        // The hand that holds the torch is never perfectly still, and it follows the visitor's pointer.
        st.aim.set(k.aim[0] + pointer.x * reach + Math.sin(t * 0.7) * 0.05 * loose, k.aim[1] + pointer.y * reach * 0.7 + Math.sin(t * 0.93) * 0.04 * loose, k.aim[2] + Math.abs(pointer.x) * reach * 0.35);
        const blink = p < 0.45 && p > 0.25 ? (Math.sin(t * 47) > -0.2 ? 1 : 0.25) : 1; st.power = k.power * blink; st.spread = k.spread; st.leak = k.leak; st.open = clamp(k.open); st.turn = clamp(k.turn);
        return base({ haze: k.haze, mist: 0, smoke: 0.8, forward: 0.4, exposure: k.exposure, contrast: 0.55, bloom: 0.1, halo: 0.028, streak: 0.016, sat: 1.1, vignette: 0.66, focus: k.focus, aperture: k.aperture, maxBlur: 20, fade: ramp(0, 0.12, p), flash: ramp(5.7, 6.2, p) ** 2 * 1.15, low: [0.95, 1.02, 1.06], high: [1.04, 1, 0.94] });
      },
    };
  };

  /* ------------------------------------------------------------------ 5. FIRST LIGHT */
  S.shore = () => {
    const set = buildShore(film, A), u = set.u;
    const cam = track([
      { at: 0, pos: [0, 5.4, 8], look: [0, 7.4, -45], fov: 38, wide: 37, sun: 0.012, dawn: 0.02, exposure: 1.0, title: 0, faces: 0.25 },
      { at: 0.6, pos: [0, 3.4, 2], look: [0, 7.3, -45], fov: 37, wide: 37, title: 0 },
      { at: 1.6, pos: [0, 2.3, -3], look: [0, 7.2, -45], fov: 37, wide: 37, sun: 0.05, dawn: 0.05, exposure: 1.06, title: 1, faces: 1 },
    ]);
    return {
      set,
      frame(p, t) {
        const k = cam(p); lens(k, 0.3, 900, 0.8);
        u.uSunDir.value.set(0, k.sun, -1).normalize(); u.uTop.value.set(0.005, 0.014, 0.045); u.uMid.value.set(0.036, 0.062, 0.15); u.uLow.value.set(0.62, 0.235, 0.105); u.uSun.value.set(1.5, 0.66, 0.26);
        set.people.forEach((m, i) => { const q = i ? -1 : 1, e = k.faces; m.key(q * 0.7 + pointer.x * 0.25, 0.3, 0.6, 0.85 * e, 0.72 * e, 0.62 * e); m.u.uSideDir.value.set(-q * 0.8, 0.35, 0.4).normalize(); m.u.uSide.value.set(0.09, 0.13, 0.24).multiplyScalar(e); m.u.uRimDir.value.set(q, 0.1, 0).normalize(); m.u.uRim.value.set(2.0, 1.0, 0.46).multiplyScalar(0.6); m.u.uFill.value.set(0.02, 0.024, 0.04); });
        set.sign.uniforms.uSweep.value = k.title; set.sign.uniforms.uLevel.value = 2.6; set.sign.uniforms.uColor.value.setRGB(1, 0.95, 0.88);
        return base({ haze: 0.0009, mist: 0.006, mistFall: 0.34, smoke: 0.9, forward: 0.62, air: [0.008, 0.013, 0.03], dawn: k.dawn, exposure: k.exposure, contrast: 0.6, bloom: 0.11, halo: 0.03, streak: 0.02, sat: 1.15, vignette: 0.55, flash: (1 - ramp(0, 0.55, p)) ** 2 * 1.15, low: [0.95, 1, 1.07], high: [1.04, 1, 0.94] });
      },
      touch(ray) { if (ray.dir.y < -0.01) { const d = -ray.from.y / ray.dir.y, x = ray.from.x + ray.dir.x * d, z = ray.from.z + ray.dir.z * d; set.ripples.drop((x + 22) / 44, (z + 46) / 44, 0.012, -0.022 * ray.speed); } },
      drip(r) { set.ripples.drop(r(), 0.2 + r() * 0.7, 0.008, -0.04); },
    };
  };
  return S;
}
