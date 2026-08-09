/* ============================================================================
   BGM Studio — SynthVoices (Composer v2 · Phase 5b / R8)
   Native-node timbre backend for melodic instruments: every note is
   synthesized at its TRUE frequency through real BiquadFilters with a
   duration-fitted ADSR — replacing the baked-PCM + resample path whose
   artifacts the 2026-07 blind tests flagged (pitch-warped filters/vibrato,
   loop-seam phasing, naive-saw aliasing, seasick low-register detune).

   R7/R8 lessons baked into every patch:
   - browser oscillators only (spec band-limited → zero aliasing)
   - detune in CENTS (constant musical width at all registers, no slow
     low-frequency beating), and NO detune stacks below LOWCUT (mono-low
     policy — the bossa bass the user approved is the reference recipe)
   - filters are real nodes with Hz cutoffs: fixed-dark for basses,
     gently key-tracked for leads/keys — never dragged by resampling
   - vibrato/LFO rates are fixed Hz LFO nodes, independent of pitch
   - envelopes fit the actual note duration: nothing ever outlasts its
     source, nothing loops, nothing runs dry
   - deterministic: OfflineAudioContext nodes are spec-deterministic; the
     only randomness is the humanize cents passed in from the render rng
   Exposes window.BGMSynthVoices = { has(instId), play(...) }.
   ========================================================================== */
(function () {
  'use strict';

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const LOWCUT = 50;   // below D3: collapse detuned stacks to a single voice

  let SAT = null;
  function satCurve() {
    if (SAT) return SAT;
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * 2.2); }
    SAT = c; return c;
  }

  // duration-fitted ADSR on a gain node; returns the absolute stop time
  function env(g, t, peak, a, d, s, rel, dur) {
    peak = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t + a + d);
    const rs = Math.max(t + a + d, t + dur);
    g.gain.setValueAtTime(Math.max(0.0001, peak * s), rs);
    g.gain.exponentialRampToValueAtTime(0.0001, rs + rel);
    return rs + rel + 0.05;
  }
  function osc(ctx, type, f, cents, t, tEnd) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    if (cents) o.detune.value = cents;
    o.start(t); o.stop(tEnd); return o;
  }
  function lp(ctx, hz, Q) { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = hz; if (Q != null) b.Q.value = Q; return b; }
  // gently key-tracked cutoff (low notes stay dark, high notes stay present)
  function kt(f, base, amt) { return Math.min(9000, Math.max(150, base * Math.pow(f / 261.63, amt == null ? 0.5 : amt))); }
  // fixed-Hz vibrato LFO in cents onto each oscillator's detune
  function vib(ctx, oscs, rateHz, cents, t, tEnd) {
    const l = ctx.createOscillator(); l.frequency.value = rateHz;
    const g = ctx.createGain(); g.gain.value = cents;
    l.connect(g); oscs.forEach((o) => g.connect(o.detune));
    l.start(t); l.stop(tEnd);
  }

  // Every patch: (ctx, o) with o = { f, midi, vel, t, dur, dest, rng }
  const P = {};

  // ---- lofi ----
  P.ep = (ctx, o) => {   // FM epiano: velocity drives the FM index (soft→hard)
    const out = ctx.createGain(); const end = o.t + o.dur + 0.9;
    const car = osc(ctx, 'sine', o.f, 0, o.t, end);
    const mod = osc(ctx, 'sine', o.f * 2, 0, o.t, end);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(o.f * (1.1 + o.vel * 1.1), o.t);
    mg.gain.exponentialRampToValueAtTime(o.f * 0.15 + 1, o.t + 0.5);
    mod.connect(mg); mg.connect(car.frequency);
    car.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.5, 0.004, 0.4, 0.4, 0.3, Math.min(o.dur, 2.4));
  };
  P.pad = (ctx, o) => {  // warm pad; mono-low below LOWCUT
    const out = ctx.createGain(); const end = o.t + o.dur + 0.8;
    const low = o.midi < LOWCUT;
    const det = low ? [0] : [-6, 5];
    const oscs = det.map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    const f1 = lp(ctx, kt(o.f, 900, 0.4), 0.4);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out);
    if (low) { const s = osc(ctx, 'sine', o.f, 0, o.t, end); const sg = ctx.createGain(); sg.gain.value = 0.5; s.connect(sg); sg.connect(out); }
    out.connect(o.dest);
    env(out, o.t, o.vel * (low ? 0.4 : 0.27), Math.min(0.5, o.dur * 0.3), 0.3, 0.85, Math.min(0.7, o.dur * 0.35), o.dur);
  };
  P.bass = (ctx, o) => { // lofi bass — the approved bossa recipe, darker
    const out = ctx.createGain(); const end = o.t + o.dur + 0.2;
    const o1 = osc(ctx, 'triangle', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'sine', o.f, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.6;
    const f1 = lp(ctx, 560, 0.2);
    o1.connect(f1); o2.connect(g2); g2.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.9, 0.008, 0.25, 0.45, 0.09, Math.min(o.dur, 1.6));
  };

  // ---- cinematic / classical ----
  P.strings = (ctx, o) => {  // low register: narrower detune, half vibrato, darker
    const out = ctx.createGain(); const end = o.t + o.dur + 0.8;
    const low = o.midi < 52;
    const det = low ? [-3, 3] : [-7, -2, 4, 8];
    const oscs = det.map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    vib(ctx, oscs, 5.2, low ? 2.5 : 5, o.t, end);
    const f1 = lp(ctx, kt(o.f, 1400, 0.55), 0.3);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out); out.connect(o.dest);
    const a = Math.min(0.5, 0.14 + o.dur * 0.1);
    env(out, o.t, o.vel * (low ? 0.34 : 0.24), a, 0.3, 0.88, Math.min(0.8, o.dur * 0.4), o.dur);
  };
  function pnoWave(ctx) {
    if (!ctx.__bgmPnoWave) {
      const im = new Float32Array([0, 1, 0.5, 0.28, 0.14, 0.07, 0.03]);
      ctx.__bgmPnoWave = ctx.createPeriodicWave(new Float32Array(im.length), im);
    }
    return ctx.__bgmPnoWave;
  }
  P.pno = (ctx, o) => {  // grand piano: band-limited partial stack + brightness decay
    const out = ctx.createGain(); const end = o.t + o.dur + 1.4;
    const o1 = osc(ctx, 'sine', o.f, 0, o.t, end); o1.setPeriodicWave(pnoWave(ctx));
    const o2 = osc(ctx, 'sine', o.f, 1.6, o.t, end); o2.setPeriodicWave(pnoWave(ctx));
    const g2 = ctx.createGain(); g2.gain.value = 0.32;
    const f1 = lp(ctx, kt(o.f, 3200, 0.6), 0.2);
    f1.frequency.setValueAtTime(kt(o.f, 3200, 0.6), o.t);
    f1.frequency.exponentialRampToValueAtTime(kt(o.f, 1100, 0.6), o.t + 1.1);
    o1.connect(f1); o2.connect(g2); g2.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.52, 0.004, Math.min(1.6, Math.max(0.4, o.dur * 0.7)), 0.22, 0.3, Math.min(o.dur, 2.4));
  };
  P.subbass = (ctx, o) => {  // cinematic sub: MONO sine+tri, decays like Live's bass (no organ hold)
    const out = ctx.createGain(); const end = o.t + o.dur + 0.6;
    const o1 = osc(ctx, 'sine', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'triangle', o.f, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.22;
    const f1 = lp(ctx, 300, 0.1);
    o1.connect(out); o2.connect(g2); g2.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.62, 0.02, 0.5, 0.55, Math.min(0.5, o.dur * 0.3), o.dur);
  };

  // ---- jazz ----
  P.ubass = (ctx, o) => {  // upright: dark triangle, woody quick decay
    const out = ctx.createGain(); const end = o.t + o.dur + 0.25;
    const o1 = osc(ctx, 'triangle', o.f, 0, o.t, end);
    const f1 = lp(ctx, 430, 0.3);
    o1.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.95, 0.006, 0.2, 0.22, 0.1, Math.min(o.dur, 0.8));
  };

  // ---- ambient ----
  P.apad = (ctx, o) => {  // evolving pad: cutoff LFO gives the motion (no beating)
    const out = ctx.createGain(); const end = o.t + o.dur + 1.2;
    const low = o.midi < LOWCUT;
    const det = low ? [0] : [-7, -2, 4, 9];
    const oscs = det.map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    const base = kt(o.f, 820, 0.4);
    const f1 = lp(ctx, base, 0.5);
    const l = osc(ctx, 'sine', 0.11, 0, o.t, end);
    const lg = ctx.createGain(); lg.gain.value = base * 0.35; l.connect(lg); lg.connect(f1.frequency);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * (low ? 0.38 : 0.24), Math.min(1.1, o.dur * 0.35), 0.4, 0.9, Math.min(1.2, o.dur * 0.4), o.dur);
  };
  P.bell = (ctx, o) => {  // soft mallet: tamed inharmonic shimmer
    const out = ctx.createGain(); const end = o.t + o.dur + 1.3;
    [[1, 1], [2.76, 0.2], [5.4, 0.05]].forEach(([h, a]) => {
      const os = osc(ctx, 'sine', o.f * h, 0, o.t, end);
      const g = ctx.createGain(); g.gain.value = a; os.connect(g); g.connect(out);
    });
    out.connect(o.dest);
    env(out, o.t, o.vel * 0.5, 0.005, Math.min(1.4, 0.5 + o.dur * 0.4), 0.12, 0.5, Math.min(o.dur, 2));
  };
  P.adrone = (ctx, o) => {  // sub drone: mono fundamental + octave shimmer on an amp LFO
    const out = ctx.createGain(); const end = o.t + o.dur + 0.9;
    const o1 = osc(ctx, 'sine', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'sine', o.f * 2, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.16;
    const l = osc(ctx, 'sine', 0.09, 0, o.t, end);
    const lg = ctx.createGain(); lg.gain.value = 0.08; l.connect(lg); lg.connect(g2.gain);
    o1.connect(out); o2.connect(g2); g2.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.6, Math.min(1.2, o.dur * 0.3), 0.6, 0.65, Math.min(1.2, o.dur * 0.35), o.dur);
  };

  // ---- house ----
  P.pluck = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.3;
    const det = o.midi < LOWCUT ? [0] : [-5, 5];
    const oscs = det.map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    const c0 = kt(o.f, 3400, 0.5);
    const f1 = lp(ctx, c0, 3);
    f1.frequency.setValueAtTime(c0, o.t);
    f1.frequency.exponentialRampToValueAtTime(kt(o.f, 700, 0.5), o.t + 0.24);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.42, 0.003, 0.22, 0.25, 0.08, Math.min(o.dur, 0.5));
  };
  P.hbass = (ctx, o) => {  // saw pluck through closing filter + clean sine sub
    const out = ctx.createGain(); const end = o.t + o.dur + 0.15;
    const o1 = osc(ctx, 'sawtooth', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'sine', o.f, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.7;
    const f1 = lp(ctx, 900, 2);
    f1.frequency.setValueAtTime(900, o.t);
    f1.frequency.exponentialRampToValueAtTime(420, o.t + 0.18);
    o1.connect(f1); f1.connect(out); o2.connect(g2); g2.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.78, 0.004, 0.2, 0.4, 0.06, Math.min(o.dur, 0.6));
  };

  // ---- synthwave ----
  P.swlead = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.5;
    const oscs = [-9, 0, 8].map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    vib(ctx, oscs, 5.6, 4, o.t, end);
    const f1 = lp(ctx, kt(o.f, 2900, 0.45), 1.2);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.3, 0.012, 0.25, 0.62, 0.18, o.dur);
  };
  P.swpad = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.8;
    const low = o.midi < LOWCUT;
    const det = low ? [0] : [-10, -3, 4, 11];
    const oscs = det.map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    const f1 = lp(ctx, kt(o.f, 1150, 0.45), 0.5);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out);
    if (low) { const s = osc(ctx, 'sine', o.f, 0, o.t, end); const sg = ctx.createGain(); sg.gain.value = 0.45; s.connect(sg); sg.connect(out); }
    out.connect(o.dest);
    env(out, o.t, o.vel * (low ? 0.36 : 0.22), Math.min(0.45, o.dur * 0.28), 0.3, 0.86, Math.min(0.7, o.dur * 0.35), o.dur);
  };
  P.swbass = (ctx, o) => {  // dark filtered saw + sub through gentle saturation
    const out = ctx.createGain(); const end = o.t + o.dur + 0.15;
    const o1 = osc(ctx, 'sawtooth', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'sine', o.f, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.75;
    const f1 = lp(ctx, 760, 1.4);
    f1.frequency.setValueAtTime(760, o.t);
    f1.frequency.exponentialRampToValueAtTime(360, o.t + 0.16);
    const sh = ctx.createWaveShaper(); sh.curve = satCurve();
    o1.connect(f1); f1.connect(sh); o2.connect(g2); g2.connect(sh); sh.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.6, 0.005, 0.18, 0.5, 0.06, Math.min(o.dur, 0.7));
  };

  // ---- trap ----
  P.sub808 = (ctx, o) => {  // sine with pitch drop through tanh drive
    const out = ctx.createGain(); const end = o.t + o.dur + 0.4;
    const o1 = ctx.createOscillator(); o1.type = 'sine';
    o1.frequency.setValueAtTime(o.f * 2.2, o.t);
    o1.frequency.exponentialRampToValueAtTime(o.f, o.t + 0.055);
    o1.start(o.t); o1.stop(end);
    const sh = ctx.createWaveShaper(); sh.curve = satCurve();
    o1.connect(sh); sh.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.95, 0.004, Math.min(1.2, o.dur * 0.8), 0.35, 0.12, Math.min(o.dur, 2));
  };
  P.tbell = (ctx, o) => {  // HARMONIC partials now (the old ×3.01 tri read as out-of-tune)
    const out = ctx.createGain(); const end = o.t + o.dur + 0.9;
    [[1, 1], [2, 0.3], [3, 0.09]].forEach(([h, a]) => {
      const os = osc(ctx, 'sine', o.f * h, 0, o.t, end);
      const g = ctx.createGain(); g.gain.value = a; os.connect(g); g.connect(out);
    });
    out.connect(o.dest);
    env(out, o.t, o.vel * 0.55, 0.004, Math.min(0.9, 0.3 + o.dur * 0.4), 0.15, 0.35, Math.min(o.dur, 1.4));
  };

  // ---- dnb ----
  P.reese = (ctx, o) => {  // genre-intentional slow growl, cents-based so it never turns seasick
    const out = ctx.createGain(); const end = o.t + o.dur + 0.3;
    const oscs = [-13, 12].map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    const f1 = lp(ctx, 500, 0.8);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.55, 0.01, 0.3, 0.75, 0.1, o.dur);
  };
  P.dsub = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.2;
    osc(ctx, 'sine', o.f, 0, o.t, end).connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.9, 0.006, 0.3, 0.6, 0.08, Math.min(o.dur, 1.6));
  };
  P.dstab = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.25;
    const det = o.midi < LOWCUT ? [0] : [-6, 6];
    const oscs = det.map((c) => osc(ctx, 'sawtooth', o.f, c, o.t, end));
    const c0 = kt(o.f, 3800, 0.5);
    const f1 = lp(ctx, c0, 3.5);
    f1.frequency.setValueAtTime(c0, o.t);
    f1.frequency.exponentialRampToValueAtTime(kt(o.f, 650, 0.5), o.t + 0.2);
    oscs.forEach((os) => os.connect(f1)); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.44, 0.003, 0.2, 0.22, 0.07, Math.min(o.dur, 0.45));
  };

  // ---- bossa ----
  P.nylon = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.4;
    const o1 = osc(ctx, 'triangle', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'sawtooth', o.f, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    const f1 = lp(ctx, kt(o.f, 2300, 0.35), 0.4);
    o1.connect(f1); o2.connect(g2); g2.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.6, 0.004, 0.35, 0.2, 0.12, Math.min(o.dur, 1.1));
  };
  P.bbass = (ctx, o) => {  // the user-approved reference bass, unchanged recipe
    const out = ctx.createGain(); const end = o.t + o.dur + 0.2;
    const o1 = osc(ctx, 'sine', o.f, 0, o.t, end);
    const o2 = osc(ctx, 'triangle', o.f, 0, o.t, end);
    const g2 = ctx.createGain(); g2.gain.value = 0.42;
    const f1 = lp(ctx, 500, 0.2);
    o1.connect(f1); o2.connect(g2); g2.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.85, 0.007, 0.25, 0.35, 0.1, Math.min(o.dur, 1.0));
  };

  // ---- chiptune ----
  P.sqlead = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.1;
    const o1 = osc(ctx, 'square', o.f, 0, o.t, end);
    vib(ctx, [o1], 6, 3, o.t, end);
    const f1 = lp(ctx, kt(o.f, 4200, 0.4), 0.3);
    o1.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.28, 0.002, 0.06, 0.72, 0.04, o.dur);
  };
  P.sqbass = (ctx, o) => {
    const out = ctx.createGain(); const end = o.t + o.dur + 0.08;
    const o1 = osc(ctx, 'square', o.f, 0, o.t, end);
    const f1 = lp(ctx, 640, 0.3);
    o1.connect(f1); f1.connect(out); out.connect(o.dest);
    env(out, o.t, o.vel * 0.5, 0.002, 0.08, 0.65, 0.03, o.dur);
  };

  P.piano = P.pno;    // pack alias
  P.upright = P.ubass; // jazz preset inst id

  window.BGMSynthVoices = {
    has(instId) { return !!P[instId]; },
    // opts: { midi, vel, tStart, durSec, cents } — cents is the humanize
    // offset drawn by the caller from the render rng (determinism stays
    // with the render, not the voice).
    play(ctx, instId, dest, opts, rng) {
      const p = P[instId]; if (!p) return false;
      const f = mtof(opts.midi) * Math.pow(2, (opts.cents || 0) / 1200);
      p(ctx, { f, midi: opts.midi, vel: Math.max(0.02, Math.min(1, opts.vel)), t: opts.tStart, dur: Math.max(0.05, opts.durSec), dest, rng: rng || (() => 0.5) });
      return true;
    },
    PATCHES: P
  };
})();
