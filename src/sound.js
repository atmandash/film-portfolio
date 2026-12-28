// The soundtrack. Nothing is recorded: every sound is made here, and follows what is on screen.
const SCENES = {
  hall: { drone: 0.17, pad: 0.17, air: 0.03, lap: 0.1, room: 0.05, chord: [110, 164.81, 246.94, 261.63], cut: 620 },
  shaft: { drone: 0.14, pad: 0.11, air: 0.07, lap: 0.02, room: 0.08, chord: [82.41, 164.81, 246.94, 369.99], cut: 560 },
  rotunda: { drone: 0.08, pad: 0.2, air: 0.03, lap: 0.06, room: 0.05, chord: [87.31, 174.61, 261.63, 329.63], cut: 900 },
  archive: { drone: 0.08, pad: 0, air: 0.02, lap: 0, room: 0.16, chord: [73.42, 146.83, 220, 233.08], cut: 420 },
  shore: { drone: 0.04, pad: 0.24, air: 0.02, lap: 0.03, room: 0.02, waves: 0.34, chord: [130.81, 196, 293.66, 329.63], cut: 1150 },
};

export class Sound {
  constructor(ctx = new AudioContext()) {
    this.ctx = ctx; const g = (v = 0, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    this.master = g(0); const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.attack.value = 0.01; limit.release.value = 0.3; this.master.connect(limit).connect(ctx.destination);
    // Everything passes through one filter, so the whole world can go under water.
    this.lid = ctx.createBiquadFilter(); this.lid.type = 'lowpass'; this.lid.frequency.value = 16000; this.lid.Q.value = 0.4; this.lid.connect(this.master);
    this.dry = g(1, this.lid); this.hall = ctx.createConvolver(); this.hall.buffer = this.space(3.6); this.wet = g(0.9); this.wet.connect(this.hall).connect(this.lid);
    this.noise = this.pink(7); const lfo = (hz, depth, param) => { const o = ctx.createOscillator(), a = g(depth, param); o.frequency.value = hz; o.connect(a); o.start(); };
    const wind = (type, f, q, out) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(out); s.start(0, Math.random() * 6); return b; };
    this.v = {};
    // drone: the building itself
    { const o = (this.v.drone = g(0)), low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 210; low.connect(o); o.connect(this.dry); const s = g(0.35, this.wet); o.connect(s);
      [[55, 0.5], [55.27, 0.4], [82.6, 0.22], [110.2, 0.12]].forEach(([f, a], i) => { const x = ctx.createOscillator(), y = g(a, low); x.type = i ? 'triangle' : 'sine'; x.frequency.value = f; x.connect(y); x.start(); lfo(0.05 + i * 0.031, a * 0.35, y.gain); }); }
    // pad: four soft voices that move to a new chord with every scene
    { const o = (this.v.pad = g(0)); this.warm = ctx.createBiquadFilter(); this.warm.type = 'lowpass'; this.warm.frequency.value = 600; this.warm.Q.value = 0.3; this.warm.connect(o); o.connect(g(0.35, this.dry)); o.connect(g(0.9, this.wet)); this.voices = SCENES.hall.chord.map((f, i) => { const y = g(0.2, this.warm), pair = [-3.5, 3.5].map((cents) => { const x = ctx.createOscillator(); x.type = i % 2 ? 'triangle' : 'sawtooth'; x.frequency.value = f; x.detune.value = cents; const z = g(i % 2 ? 0.7 : 0.28, y); x.connect(z); x.start(); return x; }); lfo(0.06 + i * 0.043, 0.09, y.gain); return pair; }); }
    { const o = (this.v.air = g(0)); o.connect(this.dry); o.connect(g(0.5, this.wet)); this.gust = wind('bandpass', 420, 0.8, o); }
    { const o = (this.v.lap = g(0)), sw = g(0.5, o); o.connect(this.dry); wind('bandpass', 520, 0.9, sw); lfo(0.23, 0.3, sw.gain); lfo(0.37, 0.18, sw.gain); }
    { const o = (this.v.room = g(0)); o.connect(this.dry); wind('lowpass', 170, 0.5, o); }
    { const o = (this.v.waves = g(0)); o.connect(this.dry); o.connect(g(0.25, this.wet)); [[0.083, 380, 0.5], [0.061, 900, 0.22]].forEach(([hz, f, a]) => { const sw = g(a * 0.55, o), b = wind('lowpass', f, 0.3, sw); lfo(hz, a * 0.45, sw.gain); lfo(hz, f * 0.4, b.frequency); }); }
    this.last = { p: 0, scene: '' }; this.next = 0; this.on = false;
  }
  // An empty stone room, as an impulse
  space(seconds) { const { ctx } = this, n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.62 * (1 - t) ** 2 + 0.035; y += ((Math.random() * 2 - 1) - y) * k; d[i] = y * Math.exp(-t * 5.6) * Math.min(1, i / 400) * 0.6; } } return b; }
  pink(seconds) { const { ctx } = this, n = Math.floor(ctx.sampleRate * seconds), f = Math.floor(ctx.sampleRate * 0.5), raw = new Float32Array(n + f); let a = 0, b = 0, c = 0; for (let i = 0; i < raw.length; i++) { const w = Math.random() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; raw[i] = (a + b + c + w * 0.1848) * 0.16; }
    const o = ctx.createBuffer(1, n, ctx.sampleRate), d = o.getChannelData(0); for (let i = 0; i < n; i++) d[i] = i < f ? raw[i] * Math.sqrt(i / f) + raw[n + i] * Math.sqrt(1 - i / f) : raw[i]; return o; }
  to(param, v, tau = 0.5) { param.setTargetAtTime(v, this.ctx.currentTime, tau); }
  toggle(on = !this.on) { this.on = on; if (on) this.ctx.resume(); this.to(this.master.gain, on ? 0.85 : 0, on ? 0.7 : 0.18); clearTimeout(this.rest); if (!on) this.rest = setTimeout(() => this.ctx.suspend?.(), 1200); return on; }

  // One short sound: a burst of filtered noise or a struck tone
  hit({ tone = 0, to = tone, f = 2000, q = 1, a = 0.002, d = 0.1, level = 0.2, send = 0.6, at = 0, pan = 0 }) {
    const { ctx } = this, t = ctx.currentTime + at, e = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = pan; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(level, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + d); e.connect(p); p.connect(this.dry); const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(this.wet);
    let src; if (tone) { src = ctx.createOscillator(); src.frequency.setValueAtTime(tone, t); src.frequency.exponentialRampToValueAtTime(to, t + a + d * 0.6); src.connect(e); } else { src = ctx.createBufferSource(); src.buffer = this.noise; const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; src.connect(b).connect(e); }
    tone ? src.start(t) : src.start(t, Math.random() * 5); src.stop(t + a + d + 0.05);
  }
  drip() { const f = 850 + Math.random() * 900, pan = Math.random() * 1.4 - 0.7; this.hit({ tone: f, to: f * 1.45, a: 0.002, d: 0.07, level: 0.05, send: 1.3, pan }); if (Math.random() > 0.5) this.hit({ tone: f * 0.8, to: f * 1.2, d: 0.05, level: 0.022, send: 1.2, at: 0.11, pan }); }
  torch() { this.hit({ f: 3200, q: 1.2, d: 0.02, level: 0.5, send: 0.5 }); this.hit({ tone: 240, to: 150, d: 0.05, level: 0.09, send: 0.4 }); }
  key() { [[0, 2600, 0.35], [0.09, 3900, 0.28], [0.24, 1700, 0.5]].forEach(([at, f, level]) => this.hit({ f, q: 5, d: 0.035, level, send: 0.6, at })); this.hit({ tone: 1980, to: 1960, d: 0.22, level: 0.018, send: 0.8, at: 0.02 }); this.hit({ tone: 150, to: 88, d: 0.16, level: 0.2, send: 0.7, at: 0.25 }); }
  door() { this.hit({ tone: 74, to: 48, a: 0.02, d: 0.9, level: 0.24, send: 0.9 }); this.hit({ f: 330, q: 0.7, a: 0.5, d: 1.8, level: 0.4, send: 0.8 }); }
  splash() { this.hit({ f: 700, q: 0.5, a: 0.03, d: 0.8, level: 0.5, send: 0.6 }); this.hit({ tone: 95, to: 45, a: 0.01, d: 0.6, level: 0.28, send: 0.5 }); }

  // Called every frame; writes to the audio thread a few times a second.
  update({ scene, p, speed, sink }) {
    if (!this.on) { this.last = { scene, p, sink }; return; }
    const L = this.last, cross = (x) => scene === L.scene && (L.p < x) !== (p < x);
    if (scene === 'archive') { if (cross(0.3)) this.torch(); if (cross(4.92)) this.key(); if (cross(5.24)) this.door(); }
    if ((sink > 0.45) !== ((L.sink ?? 0) > 0.45)) this.splash();
    this.last = { scene, p, sink }; const now = this.ctx.currentTime; if (now < this.next) return; this.next = now + 0.07;
    const S = SCENES[scene], rush = Math.min(1, speed); for (const k in this.v) this.to(this.v[k].gain, (S[k] ?? 0) + (k === 'air' ? rush * (scene === 'shaft' ? 0.27 : 0.16) : 0), k === 'air' ? 0.22 : 0.8);
    this.to(this.gust.frequency, 260 + rush * (scene === 'shaft' ? 760 : 420), 0.25); this.to(this.lid.frequency, sink > 0.4 ? 340 : 16000, 0.09); this.to(this.warm.frequency, S.cut * (scene === 'rotunda' && p > 2.7 && p < 4 ? 0.55 : 1), 0.8);
    if (this.chord !== scene) { this.chord = scene; this.voices.forEach((pair, i) => pair.forEach((o) => this.to(o.frequency, S.chord[i], 0.45))); }
  }
}
