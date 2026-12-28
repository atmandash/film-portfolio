import Lenis from 'lenis';
import gsap from 'gsap';
import manifest from './manifest.json';
import sets from './sets/baked.json';

const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/* ---------- The running order ---------- */
// len = screen heights of scrolling. lines: [from, to, subtitle]
const REEL = [
  { id: 'hall', scene: 'hall', len: 5.9, slug: 'Int. flooded hall, night', lines: [[0, 0.62, 'Two full-stack web developers. Scroll to roll the film.'], [4.72, 5.5, 'What we build with is through there.']] },
  { id: 'stack', scene: 'shaft', len: 6.95, slug: 'Int. the stack, going down', lines: [[0.3, 0.95, 'The stack, from the top.'], [1.05, 2.2, 'What people see, on any screen.'], [2.5, 3.55, 'What answers them, and checks who’s asking.'], [3.85, 4.85, 'What remembers.'], [5.1, 5.95, 'What ships it.'], [6.02, 6.6, 'Mind the water.']] },
  { id: 'solveathon', scene: 'rotunda', len: 5.75, slug: 'Int. rotunda, 4 pm to 4 pm', lines: [[0.3, 1.0, 'A hackathon lasts 24 hours. So does its website.'], [1.2, 1.95, 'Teams sign in, register and pick a challenge.'], [2.05, 2.75, 'Everyone follows the same timeline.'], [2.95, 3.75, 'All night, every team’s progress is tracked in real time.'], [4.0, 4.65, 'Projects come in through the site.'], [4.75, 5.4, 'Organisers run it all from their own side.']] },
  { id: 'lost', scene: 'archive', len: 6.2, slug: 'Int. lost property, night', lines: [[0.4, 1.15, 'Somebody on campus has your keys.'], [1.3, 2.0, 'Post what you lost, or what you picked up, with a photo.'], [2.12, 2.8, 'Search, filter, ask the owner, claim it.'], [2.95, 3.7, 'Behind a proper sign-in, with admins keeping it honest.'], [5.08, 5.65, 'Found.']] },
  { id: 'contact', scene: 'shore', len: 1.75, slug: 'Ext. open water, first light', lines: [[0.45, 1.0, 'That’s the film.'], [1.05, 99, 'Write the next scene with us.']] },
];
let sum = 0; REEL.forEach((r) => { r.at = sum; sum += r.len; }); const TOTAL = sum;
const JUMP = { hall: 0, cast: 1.95, stack: REEL[1].at + 1.35, solveathon: REEL[2].at + 1.32, lost: REEL[3].at + 0.75, contact: TOTAL };

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
reduced.addEventListener('change', () => location.reload());
function capable() { try { const g = document.createElement('canvas').getContext('webgl2'); return !!g && !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); } catch { return false; } }

root.dataset.alive = 1;
if (reduced.matches || !capable()) { root.classList.remove('film'); still(); } else roll().catch((e) => { console.error(e); stop(); still(); });

// If the graphics fail at any point, everything on the page still works without them.
let ended = false;
function stop() { ended = true; root.classList.remove('film', 'open', 'rolling', 'quiet'); $('main').style.height = ''; $$('main section, #cast').forEach((s) => { s.style.cssText = ''; }); }

/* ---------- Still version: one graded frame behind each section ---------- */
function still() { $$('main section').forEach((s) => { s.style.setProperty('--still', `url("${new URL(`${import.meta.env.BASE_URL}stills/${s.dataset.scene}.webp`, location.href)}")`); }); }

/* ---------- The film ---------- */
async function roll() {
  root.classList.add('film'); history.scrollRestoration = 'manual';
  const base = import.meta.env.BASE_URL, slit = $('.slit'), slitTo = (k) => slit.style.setProperty('--k', k); slit.style.setProperty('--w', '2px'); slit.style.setProperty('--h', `${Math.round(innerHeight * 0.4)}px`);
  const [{ FilmCamera }, { Loader }, { direct }, { Motes }] = await Promise.all([import('./film/camera.js'), import('./film/load.js'), import('./story.js'), import('./film/motes.js')]);

  const at = { T: 0, r: -1 }, film = new FilmCamera($('#film')), stage = { W: 1, H: 1, pic: 1, shift: 0, aspect: 2, tall: 0, time: 0, pointer: { x: 0, y: 0 }, intro: { blade: 0, lamps: 0, wash: 0, faces: 0, names: 0 } };
  // H is the tallest the window gets (phones hide their address bar while you scroll); seen is what shows right now.
  const barLow = $('.bar.low');
  function measure() {
    const probe = (h) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;top:0;height:${h};visibility:hidden`; document.body.append(d); const v = d.offsetHeight; d.remove(); return v; };
    const W = innerWidth, H = probe('100lvh') || innerHeight, top = probe('var(--top)'), most = probe('var(--low)'), upright = W <= innerHeight;
    Object.assign(stage, { W, H, seen: innerHeight, base: innerHeight, top, most, least: upright ? 128 : most, upright }); stage.low ??= stage.least; frameUp(stage.low);
    const now = REEL[Math.max(0, at.r)]; film.resize(W, H, Math.min(devicePixelRatio || 1, 1.5), now.inner || 1);
    $('main').style.height = `calc(${TOTAL * 100}lvh + 100svh)`;
    REEL.forEach((r) => { const s = $(`#${r.id}`); s.style.cssText = `position:absolute;left:0;right:0;top:${r.at * 100}lvh;height:${r.len * 100}lvh`; });
    $('#cast').style.top = `${JUMP.cast * 100}lvh`;
  }
  // The picture sits between the bars. tall: 0 for a cinema shape, 1 for an upright phone.
  function frameUp(low) {
    const under = low + stage.H - stage.seen, pic = Math.max(120, stage.H - stage.top - under); Object.assign(stage, { low, pic, shift: (under - stage.top) / 2, aspect: stage.W / pic }); stage.tall = clamp((1.75 - stage.aspect) / 0.75);
    if (stage.drop !== stage.most - low) { stage.drop = stage.most - low; barLow.style.setProperty('--drop', `${stage.drop.toFixed(1)}px`); }
  }
  measure();

  // Load. The line grows with the bytes that have really arrived.
  const load = new Loader(base); load.total = 0; const size = (f) => manifest[f], shown = { k: 0 };
  load.onProgress = () => {}; const full = Object.values(manifest).reduce((a, b) => a + b, 0);
  const ease = setInterval(() => { shown.k += (Math.min(1, load.got / full) * 0.9 - shown.k) * 0.14; slitTo(shown.k); }, 16);
  const A = { sets }, tex = (f, o) => load.texture(f, size(f), o), jobs = [];
  for (const n of ['hall', 'shaft', 'rotunda']) { jobs.push(tex(`set/${n}-light.avif`).then((t) => { A[`${n}Light`] = t; }), tex(`set/${n}-from.avif`).then((t) => { A[`${n}From`] = t; })); if (sets[n].air) jobs.push(load.air(`set/${n}-air.avif`, size(`set/${n}-air.avif`), sets[n].air).then((t) => { A[`${n}Air`] = t; })); }
  jobs.push(tex('set/concrete.avif', { repeat: true }).then((t) => { A.concrete = t; }), tex('set/stains.avif', { repeat: true }).then((t) => { A.stains = t; }));
  for (const n of ['atman', 'suyash']) jobs.push(tex(`people/${n}.webp`, { premultiply: true }).then((t) => { A[n] = t; }), tex(`people/${n}-relief.avif`).then((t) => { A[`${n}Relief`] = t; }));
  await Promise.all([...jobs, document.fonts.load('700 40px Antonio'), document.fonts.load('500 20px "Instrument Sans Variable"')]);

  // Build every set and shoot one hidden frame of each, so nothing stutters later.
  const make = direct(film, A, stage), breathe = () => new Promise((r) => setTimeout(r)), gl = film.renderer.getContext(), px = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0;
  for (const r of REEL) {
    const s = (r.play = make[r.scene]()); if (s.motes) { s.dust = new Motes(...s.motes); s.set.over = s.dust.scene; s.set.overDepth = (d) => s.dust.depth(d); }
    await breathe();
    // Time the scene on this machine, then give it the sharpest picture that still leaves room for 60 frames a second.
    const dpr = Math.min(devicePixelRatio || 1, 2), out = Math.min(dpr, 1.5), test = Math.min(dpr, 1), busy = r.scene === 'shore' ? r.len : r.len * 0.35; film.resize(stage.W, stage.H, out, test); shootAt(r, busy); finish();
    // The quickest of a few frames counts: the slow ones include one-off preparation.
    let ms = 1e3; const t0 = performance.now(); for (let k = 0; k < 7 && performance.now() - t0 < 260; k++) { const t = performance.now(); shootAt(r, busy); finish(); ms = Math.min(ms, performance.now() - t); }
    r.ms = ms; r.fit = test * Math.sqrt((10.5 - 2.4) / Math.max(0.6, ms - 2.4)) * Math.sqrt(stage.W * stage.H); r.inner = sharpest(r); n++; clearInterval(ease); shown.k = 0.9 + 0.1 * (n / REEL.length); slitTo(shown.k); await breathe();
  }
  const show = (r) => { film.resize(stage.W, stage.H, Math.min(devicePixelRatio || 1, 1.5), r.inner); }; show(REEL[0]);

  /* ---------- one frame ---------- */
  // The same number of pixels costs the same time, whatever shape the window is.
  function sharpest(r) { return clamp(r.fit / Math.sqrt(stage.W * stage.H), 0.62, Math.min(devicePixelRatio || 1, 1.5)); }
  function shootAt(r, p, dt = 1 / 60) {
    const { play } = r, look = play.frame(p, stage.time);
    play.set.prepare(stage.time, dt); play.dust?.update(play.set, film, stage.time, look.focus || 12);
    film.shoot(play.set, look, stage.time); return look;
  }

  let sound = null; const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
  const aim = { x: 0, y: 0 }, lineEl = $('.line'), slug = $('.slug'), reel = $('.reel'), words = $$('.words').map((el) => ({ el, scene: el.closest('section').dataset.scene, a: +el.dataset.in, b: +el.dataset.out, on: false }));
  words.forEach(({ el }) => [...el.children].forEach((c, i) => c.style.setProperty('--i', i)));
  REEL.forEach((r, i) => { const b = document.createElement('button'), k = document.createElement('i'); b.type = 'button'; b.ariaLabel = `Scene ${i + 1}: ${r.slug}`; b.style.flexGrow = r.len; b.append(k); b.onclick = () => go(r.id); reel.append(b); r.bar = k; });
  let said = null, wait;
  function say(text) { if (text === said) return; said = text; lineEl.classList.add('away'); clearTimeout(wait); wait = setTimeout(() => { lineEl.textContent = text ?? ''; if (text) lineEl.classList.remove('away'); }, lineEl.textContent ? 320 : 30); }
  const clockB = $('.clock b'), clockS = $('.clock span'), HOURS = [[0, 0], [1.2, 0], [2.35, 2.4], [2.75, 4], [3.6, 10], [3.86, 12.6], [4.35, 15.5], [5.2, 23.4], [5.4, 24]]; let told = -1;
  function clock(p) { let i = 0; while (i < HOURS.length - 2 && p > HOURS[i + 1][0]) i++; const [[a, x], [b, y]] = [HOURS[i], HOURS[i + 1]], m = Math.round(((x + (y - x) * clamp((p - a) / (b - a))) * 60) / 5) * 5; if (m === told) return; told = m; const q = (16 * 60 + m) % 1440, h = Math.floor(q / 60); clockB.textContent = `${h % 12 || 12}:${String(q % 60).padStart(2, '0')}`; clockS.textContent = h < 12 ? 'am' : 'pm'; }

  let last = performance.now(), drip = 0; const pace = { sum: 0, n: 0, tries: 0, skip: 40, last: 0, off: false };
  $('#film').addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (ended) return; lenis.destroy(); sound?.toggle(false); stop(); still(); });
  function tick(now) {
    if (ended) return; requestAnimationFrame(tick);
    const ms = now - last, dt = Math.min(0.05, ms / 1000); last = now; stage.time += dt; lenis.raf(now);
    const P = stage.pointer, e = 1 - Math.exp(-dt * 3.2); P.x += (aim.x - P.x) * e; P.y += (aim.y - P.y) * e;
    const before = at.T, goal = clamp(lenis.scroll / stage.H, 0, TOTAL); at.T += (goal - at.T) * (1 - Math.exp(-dt * 7)); if (Math.abs(goal - at.T) > 3) at.T = goal;
    let i = REEL.length - 1; while (i > 0 && at.T < REEL[i].at) i--; const r = REEL[i], p = at.T - r.at;
    if (i !== at.r) { at.r = i; if (Math.abs(r.inner / film.inner - 1) > 0.04) show(r); pace.sum = pace.n = pace.tries = 0; pace.skip = 14; slug.textContent = r.slug; root.classList.toggle('quiet', r.scene === 'hall' || r.scene === 'archive'); $$('.bar nav a').forEach((a) => a.classList.toggle('on', a.hash === `#${r.id}` || (i === 0 && a.hash === '#cast' && p > 1))); }
    drip += dt; if (drip > 1.7 && r.play.drip) { drip = Math.random(); r.play.drip(Math.random); if (r.scene === 'hall') sound?.on && sound.drip(); }
    if (stage.upright) { const want = words.some((w) => w.on) ? stage.most : stage.least; if (Math.abs(want - stage.low) > 0.3) frameUp(stage.low + (want - stage.low) * (1 - Math.exp(-dt * 4.2))); }
    const look = shootAt(r, p, dt);
    REEL.forEach((q, j) => q.bar.style.setProperty('--k', j < i ? 1 : j > i ? 0 : clamp(p / r.len)));
    sound?.update({ scene: r.scene, p, speed: Math.abs(at.T - before) / Math.max(dt, 0.004) / 1.6, sink: look.sink ?? 0 });
    if (root.classList.contains('rolling')) { const l = r.lines.find(([a, b]) => p >= a && p < b); say(stage.intro.names > 0.6 || i ? l?.[2] ?? null : null); words.forEach((w) => { const on = w.scene === r.scene && p >= w.a && p < w.b; if (on !== w.on) { w.on = on; w.el.classList.toggle('on', on); } }); if (r.scene === 'rotunda') clock(p); }
    if (document.visibilityState === 'visible' && ms < 200) keepPace(r, ms);
  }

  // Watches the real time between frames and trades sharpness for smoothness, or the other way round.
  function keepPace(r, ms) {
    if (pace.off || pace.skip-- > 0) return; pace.sum += ms; if (++pace.n < 36) return;
    const avg = pace.sum / pace.n, change = (v) => { r.inner = v; show(r); pace.skip = 12; }; pace.sum = pace.n = 0;
    if (r.soft && avg > 18.2) { const v = r.soft; r.soft = 0; r.done = true; return change(v); } // sharpening cost too much: step back
    if (avg > 20) {
      // Fewer pixels did not help, so something else sets the speed (a battery saver, say): keep the good picture.
      if (pace.tries && avg > pace.last * 0.93) { pace.off = true; REEL.forEach((q) => { q.inner = q.before ?? q.inner; }); return change(r.inner); }
      if (!pace.tries++) pace.last = avg; r.done = true; r.before ??= r.inner;
      REEL.forEach((q) => { if (q !== r && !q.done) { q.before ??= q.inner; q.inner = Math.max(0.55, q.inner * 0.88); } }); // the scenes still to come will need it too
      return change(Math.max(0.55, r.inner * 0.84));
    }
    pace.tries = 0; if (!r.done && avg < 17.6 && r.inner < Math.min(devicePixelRatio || 1, 1) * 0.98) { r.soft = r.inner; change(Math.min(1, r.inner * 1.15)); } else r.soft = 0;
  }

  /* ---------- pointer ---------- */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', (e) => {
    aim.x = (e.clientX / stage.W) * 2 - 1; aim.y = 1 - (e.clientY / stage.H) * 2; const play = REEL[at.r]?.play; if (!play?.touch) return;
    const L = film.lens, a = L.position.clone(), d = L.position.clone().set(aim.x, aim.y, 0.5).unproject(L).sub(a).normalize(); play.touch({ from: a, dir: d, speed: clamp(Math.hypot(e.movementX, e.movementY) / 18, 0.15, 1) });
  }, { passive: true });

  /* ---------- sound: off until asked for ---------- */
  const ear = $('.sound'); if (window.AudioContext) { ear.hidden = false; ear.addEventListener('click', async () => { sound ??= new (await import('./sound.js')).Sound(); ear.setAttribute('aria-pressed', sound.toggle()); }); document.addEventListener('visibilitychange', () => { if (sound?.on) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); }); }

  /* ---------- getting around ---------- */
  function go(id, now) { const el = $(`#${id}`); lenis.scrollTo((JUMP[id] ?? 0) * stage.H, { immediate: now, force: true, duration: clamp(Math.abs((JUMP[id] ?? 0) - at.T) * 0.45, 1.6, 5), easing: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2), onComplete: () => { if (el) { el.tabIndex = -1; el.focus({ preventScroll: true }); } } }); }
  document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); go(a.hash.slice(1)); history.replaceState(null, '', a.hash === '#hall' ? location.pathname : a.hash); });
  // Phones resize the window a little whenever the address bar moves: just reframe. Anything bigger means measuring again.
  const same = () => innerWidth === stage.W && Math.abs(innerHeight - stage.base) <= 120;
  function fit() { if (same()) { if (stage.seen !== innerHeight) { stage.seen = innerHeight; frameUp(stage.low); } return; } const T = at.T; stage.low = undefined; REEL.forEach((r) => { r.inner = 0; }); measure(); REEL.forEach((r) => { r.inner = sharpest(r); }); show(REEL[Math.max(0, at.r)]); lenis.resize(); lenis.scrollTo(T * stage.H, { immediate: true, force: true }); }
  let timer; addEventListener('resize', () => { clearTimeout(timer); if (same()) fit(); else timer = setTimeout(fit, 150); });

  /* ---------- the opening ---------- */
  const start = location.hash.slice(1); scrollTo(0, 0); fit(); // the window may have changed while loading
  if (import.meta.env.DEV) window.__film = { film, stage, REEL, lenis, at, go, TOTAL, shootAt };
  if (JUMP[start]) { Object.assign(stage.intro, { blade: 1, lamps: 1, wash: 1, faces: 1, names: 1 }); lenis.scrollTo(JUMP[start] * stage.H, { immediate: true, force: true }); at.T = JUMP[start]; }
  // Fit the loading line exactly over the opening at the far end of the hall.
  { const L = film.lens; REEL[0].play.frame(0, 0); L.updateMatrixWorld(); const pt = (x, y) => { const q = L.position.clone().set(x, y, -96).project(L); return [(q.x * 0.5 + 0.5) * stage.W, (0.5 - q.y * 0.5) * stage.H]; }, [x0, y0] = pt(-2.4, 2.1), [x1, y1] = pt(2.4, 33.4);
    gsap.to(slit, { '--w': `${x1 - x0}px`, '--h': `${y0 - y1}px`, y: (y0 + y1) / 2 - innerHeight / 2, x: (x0 + x1) / 2 - innerWidth / 2, duration: JUMP[start] ? 0.01 : 1.15, ease: 'power3.inOut' }); }
  await new Promise((r) => setTimeout(r, JUMP[start] ? 60 : 1050));
  requestAnimationFrame((t) => { last = t; tick(t); });
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open'))); setTimeout(() => root.classList.add('rolling'), JUMP[start] ? 300 : 1900);
  gsap.timeline().to(stage.intro, { blade: 1, duration: 0.6 }, 0).to(stage.intro, { lamps: 1, duration: 2.6, ease: 'power1.inOut' }, 0.35).to(stage.intro, { wash: 1, duration: 2.6, ease: 'power2.inOut' }, 1.3).to(stage.intro, { faces: 1, duration: 2.4, ease: 'power2.inOut' }, 1.9).to(stage.intro, { names: 1, duration: 2.6, ease: 'power3.out' }, 2.5);
}
