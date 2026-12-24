/* ============================================================================
   BGM Studio — Generative audio engine (Web Audio API)
   Deterministic from a seed: same settings + seed => same music.
   Exposes window.BGMEngine.
   ========================================================================== */
(function () {
  'use strict';

  // ---- seeded PRNG -------------------------------------------------------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- manual chord progression (tasks.md P5) ---------------------------
  // "I V vi IV", "ii7 V7 I", "1 5 6 4" or "1-5-6-4": scale degrees, one chord per bar, looped.
  // Roman numerals (any case; the scale decides major/minor) or digits 1-7; a trailing 7 on a
  // numeral adds the seventh. Empty → the style's own progression.
  const PROG_MAX = 16;
  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };
  function parseProgression(text) {
    const chords = [], bad = [];
    String(text || '').split(/[\s,，、|\-–>→]+/).filter(Boolean).forEach((tok) => {
      const m = /^([ivIV]+)(7?)$/.exec(tok);
      if (m && ROMAN[m[1].toLowerCase()]) chords.push({ d: ROMAN[m[1].toLowerCase()] - 1, s: !!m[2] });
      else if (/^[1-7]$/.test(tok)) chords.push({ d: Number(tok) - 1, s: false });
      else bad.push(tok);
    });
    if (chords.length > PROG_MAX) bad.push('…');
    return { chords: chords.slice(0, PROG_MAX), bad };
  }

  const SCALES = {
    major:    [0, 2, 4, 5, 7, 9, 11],
    minor:    [0, 2, 3, 5, 7, 8, 10],
    dorian:   [0, 2, 3, 5, 7, 9, 10],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    lydian:   [0, 2, 4, 6, 7, 9, 11],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    pentaMaj: [0, 2, 4, 7, 9],
    pentaMin: [0, 3, 5, 7, 10]
  };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // modes the user can pick directly (tasks.md P5); 'auto' / 'major' / 'minor' keep the style's own mapping
  const CHURCH_MODES = ['dorian', 'mixolydian', 'lydian', 'phrygian'];
  window.BGM_MODES = CHURCH_MODES.slice();

  // ---- shared buffers ----------------------------------------------------
  function makeNoise(ctx) {
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function makeImpulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++)
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }
  function satCurve() {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(x * 2.2);
    }
    return c;
  }

  // ---- voices ------------------------------------------------------------
  // Each returns an output GainNode; caller routes it to dry + reverb.
  function env(g, t, peak, a, d, s, rel, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t + a + d);
    g.gain.setValueAtTime(Math.max(0.0001, peak * s), t + Math.max(a + d, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  const VOICES = {
    piano(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [[1, 1, 'triangle'], [2, 0.32, 'sine'], [3, 0.14, 'sine'], [4.01, 0.06, 'sine']].forEach(([h, a, ty]) => {
        const o = ctx.createOscillator(); o.type = ty; o.frequency.value = f * h;
        const g = ctx.createGain(); g.gain.value = a;
        o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.4);
      });
      env(out, t, v, 0.004, 0.6, 0.18, 0.25, dur);
      return out;
    },
    epiano(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
      const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * 2;
      const mg = ctx.createGain(); mg.gain.value = f * 1.4;
      mg.gain.exponentialRampToValueAtTime(f * 0.2 + 1, t + 0.4);
      mod.connect(mg).connect(car.frequency);
      car.connect(out); car.start(t); mod.start(t); car.stop(t + dur + 0.4); mod.stop(t + dur + 0.4);
      env(out, t, v * 0.9, 0.006, 0.5, 0.2, 0.3, dur);
      return out;
    },
    nylon(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f;
      const g2 = ctx.createGain(); g2.gain.value = 0.18;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
      o.connect(lp); o2.connect(g2).connect(lp); lp.connect(out);
      o.start(t); o2.start(t); o.stop(t + dur + 0.3); o2.stop(t + dur + 0.3);
      env(out, t, v * 0.85, 0.005, 0.35, 0.12, 0.2, dur);
      return out;
    },
    pluck(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime((p.bright || 2600), t);
      lp.frequency.exponentialRampToValueAtTime(700, t + Math.min(dur, 0.5));
      o.connect(lp).connect(out); o.start(t); o.stop(t + dur + 0.2);
      env(out, t, v, 0.003, 0.18, 0.0, 0.06, dur);
      return out;
    },
    square(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      o.connect(out); o.start(t); o.stop(t + dur + 0.05);
      env(out, t, v * 0.5, 0.002, 0.05, 0.7, 0.04, dur);
      return out;
    },
    saw(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [-7, 7].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        o.connect(out); o.start(t); o.stop(t + dur + 0.1);
      });
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = p.bright || 2800; lp.Q.value = 6;
      const wrap = ctx.createGain(); out.connect(lp); 
      env(out, t, v * 0.5, 0.01, 0.2, 0.6, 0.15, dur);
      return lp;
    },
    stab(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [-6, 6].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        o.connect(out); o.start(t); o.stop(t + 0.4);
      });
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(p.bright || 4000, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.25); lp.Q.value = 4;
      out.connect(lp);
      env(out, t, v * 0.6, 0.004, 0.22, 0.0, 0.1, Math.min(dur, 0.3));
      return lp;
    },
    warmpad(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [-8, 0, 8].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        o.connect(out); o.start(t); o.stop(t + dur + 0.6);
      });
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = (p.bright || 1500); lp.Q.value = 0.5;
      out.connect(lp);
      env(out, t, v * 0.34, Math.min(0.6, dur * 0.3), 0.2, 0.8, Math.min(0.8, dur * 0.4), dur);
      return lp;
    },
    darkpad(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [-10, 5].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        o.connect(out); o.start(t); o.stop(t + dur + 0.6);
      });
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(900, p.bright || 900);
      out.connect(lp);
      env(out, t, v * 0.32, Math.min(0.7, dur * 0.35), 0.2, 0.85, 0.7, dur);
      return lp;
    },
    strings(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [-6, 6, 0].forEach((det, i) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * (i === 2 ? 2 : 1); o.detune.value = det;
        const g = ctx.createGain(); g.gain.value = i === 2 ? 0.3 : 1;
        o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.6);
      });
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = (p.bright || 2400); lp.Q.value = 0.7;
      out.connect(lp);
      env(out, t, v * 0.3, Math.min(0.5, dur * 0.3), 0.3, 0.85, 0.5, dur);
      return lp;
    },
    bell(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      [[1, 1], [2.76, 0.4], [5.4, 0.16]].forEach(([h, a]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * h;
        const g = ctx.createGain(); g.gain.value = a;
        o.connect(g).connect(out); o.start(t); o.stop(t + dur + 1);
      });
      env(out, t, v * 0.7, 0.005, 1.4, 0.05, 0.6, dur);
      return out;
    },
    bass(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f;
      const g2 = ctx.createGain(); g2.gain.value = 0.6;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      o.connect(lp); o2.connect(g2).connect(lp); lp.connect(out);
      o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
      env(out, t, v, 0.006, 0.25, 0.5, 0.08, dur);
      return out;
    },
    upright(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      o.connect(lp).connect(out); o.start(t); o.stop(t + dur + 0.1);
      env(out, t, v * 0.95, 0.01, 0.18, 0.2, 0.1, Math.min(dur, 0.5));
      return out;
    },
    cello(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 1;
      o.connect(lp).connect(out); o.start(t); o.stop(t + dur + 0.3);
      env(out, t, v * 0.6, 0.08, 0.2, 0.8, 0.3, dur);
      return out;
    },
    synbass(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3;
      const sh = ctx.createWaveShaper(); sh.curve = satCurve();
      o.connect(lp).connect(sh).connect(out); o.start(t); o.stop(t + dur + 0.05);
      env(out, t, v * 0.8, 0.005, 0.15, 0.55, 0.06, dur);
      return out;
    },
    squarebass(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
      o.connect(lp).connect(out); o.start(t); o.stop(t + dur + 0.02);
      env(out, t, v * 0.6, 0.002, 0.05, 0.7, 0.03, dur);
      return out;
    },
    sub808(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f * 2, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      const sh = ctx.createWaveShaper(); sh.curve = satCurve();
      const g = ctx.createGain(); o.connect(g).connect(sh).connect(out);
      o.start(t); o.stop(t + dur + 0.1);
      env(g, t, v, 0.005, 0.1, 0.7, 0.2, dur);
      return out;
    },
    subpad(ctx, t, f, dur, v, p) {
      const out = ctx.createGain();
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      o.connect(out); o.start(t); o.stop(t + dur + 0.5);
      env(out, t, v * 0.5, 0.4, 0.2, 0.9, 0.5, dur);
      return out;
    }
  };

  // ---- drum voices -------------------------------------------------------
  function drumKick(ctx, t, v, noise) {
    const out = ctx.createGain();
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    o.connect(out); o.start(t); o.stop(t + 0.42);
    out.gain.setValueAtTime(v, t); out.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    const click = ctx.createBufferSource(); click.buffer = noise;
    const cg = ctx.createGain(); cg.gain.setValueAtTime(v * 0.4, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    click.connect(hp).connect(cg).connect(out); click.start(t); click.stop(t + 0.03);
    return out;
  }
  function drumSnare(ctx, t, v, noise) {
    const out = ctx.createGain();
    const n = ctx.createBufferSource(); n.buffer = noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'highpass'; bp.frequency.value = 1400;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(v, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(t + 0.2);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 180;
    const og = ctx.createGain(); og.gain.setValueAtTime(v * 0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.12);
    return out;
  }
  function drumHat(ctx, t, v, noise, open) {
    const out = ctx.createGain();
    const n = ctx.createBufferSource(); n.buffer = noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const dur = open ? 0.22 : 0.045;
    out.gain.setValueAtTime(v, t); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp).connect(out); n.start(t); n.stop(t + dur + 0.02);
    return out;
  }
  function drumClap(ctx, t, v, noise) {
    const out = ctx.createGain();
    [0, 0.01, 0.02].forEach((off) => {
      const n = ctx.createBufferSource(); n.buffer = noise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.2;
      const g = ctx.createGain(); g.gain.setValueAtTime(v * 0.6, t + off); g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.08);
      n.connect(bp).connect(g).connect(out); n.start(t + off); n.stop(t + off + 0.1);
    });
    return out;
  }
  function drumRim(ctx, t, v, noise) {
    const out = ctx.createGain();
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 1700;
    out.gain.setValueAtTime(v * 0.5, t); out.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(out); o.start(t); o.stop(t + 0.04);
    return out;
  }
  function drumTom(ctx, t, v) {
    const out = ctx.createGain();
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.3);
    o.connect(out); o.start(t); o.stop(t + 0.5);
    out.gain.setValueAtTime(v, t); out.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    return out;
  }

  // 16-step patterns: arrays of velocities (0 = silent). hh2 = open hat.
  const DRUMS = {
    lofi: { k:[.9,0,0,0, 0,0,.6,0, 0,0,.8,0, 0,0,0,.5], s:[0,0,0,0, .8,0,0,0, 0,0,0,0, .8,0,0,0], h:[.4,0,.3,0, .4,0,.3,0, .4,0,.3,0, .4,0,.3,0] },
    trap: { k:[1,0,0,0, 0,0,.8,0, 0,.7,0,0, .8,0,0,0], s:[0,0,0,0, .9,0,0,0, 0,0,0,0, .9,0,0,0], h:[.5,.5,.5,.6, .5,.5,.5,.5, .5,.6,.5,.5, .5,.5,.6,.5], roll:true },
    jazz: { k:[.5,0,0,0, 0,0,.4,0, 0,0,.4,0, 0,0,0,0], s:[0,0,.2,0, 0,0,.25,0, .2,0,0,0, .3,0,.2,0], h:[.35,0,.25,.3, .35,0,.25,.3, .35,0,.25,.3, .35,0,.25,.3] },
    cine: { k:[1,0,0,0, 0,0,0,0, .8,0,0,0, 0,0,0,0], s:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], h:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], tom:[0,0,0,0, .7,0,0,0, 0,0,0,0, .7,0,.6,0] },
    synth: { k:[1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0], s:[0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], h:[.4,0,.5,0, .4,0,.5,0, .4,0,.5,0, .4,0,.5,0] },
    house: { k:[1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], s:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], h:[0,0,.5,0, 0,0,.5,0, 0,0,.5,0, 0,0,.5,0], hh2:[0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0], c:[0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0] },
    chip: { k:[1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0], s:[0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], h:[.4,.4,.4,.4, .4,.4,.4,.4, .4,.4,.4,.4, .4,.4,.4,.4] },
    bossa: { k:[.7,0,0,0, 0,0,.5,0, .6,0,0,0, 0,0,0,0], s:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], h:[.3,0,.3,0, .3,0,.3,0, .3,0,.3,0, .3,0,.3,0], rim:[1,0,0,1, 0,0,1,0, 0,1,0,0, 1,0,0,0] },
    corp: { k:[.9,0,0,0, 0,0,0,0, .8,0,0,0, 0,0,0,0], s:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], h:[.3,0,.3,0, .3,0,.3,0, .3,0,.3,0, .3,0,.3,0], c:[0,0,0,0, .8,0,0,0, 0,0,0,0, .8,0,0,0] },
    dnb: { k:[1,0,0,0, 0,0,0,.6, 0,0,1,0, 0,0,0,0], s:[0,0,0,0, .9,0,0,0, 0,0,0,.5, .9,0,0,0], h:[.4,.3,.4,.3, .4,.3,.4,.3, .4,.3,.4,.3, .4,.3,.4,.3] }
  };

  // ---- the engine --------------------------------------------------------
  function BGMEngine() {
    this.ctx = null;
    this.master = null; this.dry = null; this.reverb = null; this.reverbGain = null;
    this.analyser = null; this.noise = null;
    this.playing = false; this.loop = true;
    this.comp = null;
    this.onEnd = null;
    this.sampler = null;   // remix sampler {buffer, slices, mix}
    this.masterVol = 0.85;
  }

  BGMEngine.prototype.ensure = function () {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this._buildBus(this.ctx, this.ctx.destination, true);
  };

  BGMEngine.prototype._buildBus = function (ctx, dest, withAnalyser) {
    const bus = {};
    bus.noise = makeNoise(ctx);
    bus.master = ctx.createGain(); bus.master.gain.value = this.masterVol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 8;
    comp.attack.value = 0.002; comp.release.value = 0.16;
    const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 8000; shelf.gain.value = 1.8;
    const ceiling = ctx.createGain(); ceiling.gain.value = 0.9; // safety headroom
    bus.master.connect(shelf).connect(comp).connect(ceiling).connect(dest);
    bus.dry = ctx.createGain(); bus.dry.gain.value = 1; bus.dry.connect(bus.master);
    bus.reverb = ctx.createConvolver(); bus.reverb.buffer = makeImpulse(ctx, 3, 3);
    bus.reverbGain = ctx.createGain(); bus.reverbGain.gain.value = 0.3;
    bus.reverb.connect(bus.reverbGain).connect(bus.master);
    if (withAnalyser) {
      bus.analyser = ctx.createAnalyser(); bus.analyser.fftSize = 2048;
      bus.master.connect(bus.analyser);
      this.analyser = bus.analyser;
      this.master = bus.master; this.dry = bus.dry; this.reverb = bus.reverb;
      this.reverbGain = bus.reverbGain; this.noise = bus.noise;
    }
    return bus;
  };

  // ---- generation: settings -> note events ------------------------------
  BGMEngine.prototype.generate = function (settings) {
    this.settings = settings;
    const S = window.BGM_STYLES.find((s) => s.id === settings.style) || window.BGM_STYLES[0];
    const purposeDef = window.BGM_PURPOSES.find((p) => p.id === settings.purpose) || {};
    const adj = Object.assign({}, purposeDef.adj || {});
    if (settings.purpose === 'game' && settings.gameGenre) {
      const g = (window.BGM_GAME_GENRES || []).find((x) => x.id === settings.gameGenre);
      if (g) Object.keys(g.adj).forEach((k) => {
        if (typeof g.adj[k] === 'number') adj[k] = (adj[k] || 0) + g.adj[k];
        else adj[k] = g.adj[k];
      });
    }
    const rng = mulberry32((settings.seed | 0) + S.id.length * 7919);

    let bpm = (settings.bpm || S.bpm) + (adj.bpm || 0);
    bpm = Math.max(40, Math.min(220, bpm));
    let density = clamp01((settings.density != null ? settings.density : 0.55) + (adj.density || 0));
    let mood = clamp01((settings.mood != null ? settings.mood : 0.5) + (adj.mood || 0));
    let reverbAmt = clamp01((settings.reverb != null ? settings.reverb : S.reverb) + (adj.reverb || 0));
    let drumsOn = settings.drums !== false && S.drum !== 'none' && !adj.drumsOff;

    // ----- mood seeds (multi-select) blended into the generation -----
    let swingDelta = 0, durMul = 1, tension = 0, fillBoost = 0, forceSeventh = false, moodMode = null;
    const moods = (settings.moodSeeds || []).map((id) => (window.BGM_MOODS || []).find((m) => m.id === id)).filter(Boolean);
    if (moods.length) {
      let bD = 0, dD = 0, mD = 0, rD = 0, sD = 0, uD = 0, maj = 0, min = 0, sev = 0;
      moods.forEach((m) => { const a = m.adj;
        bD += a.bpm || 0; dD += a.density || 0; mD += a.mood || 0; rD += a.reverb || 0; sD += a.swing || 0;
        uD += (a.dur != null ? a.dur : 1); tension = Math.max(tension, a.tension || 0); fillBoost = Math.max(fillBoost, a.fill || 0);
        if (a.mode === 'major') maj++; if (a.mode === 'minor') min++;
        if (a.ext === 'maj7' || a.ext === 'min7' || a.ext === 'add6') sev++;
      });
      const k = moods.length;
      bpm = Math.max(40, Math.min(220, bpm + bD / k));
      density = clamp01(density + dD / k + (k - 1) * 0.02);
      mood = clamp01(mood + mD / k);
      reverbAmt = clamp01(reverbAmt + rD / k + (k - 1) * 0.015);
      swingDelta = sD / k; durMul = uD / k;
      moodMode = min > maj ? 'minor' : maj > min ? 'major' : null;
      forceSeventh = sev >= Math.ceil(k / 2);
    }

    const beats = S.beats;
    const barSec = (60 / bpm) * beats;
    const want = settings.loopSec || 30;
    const bars = Math.max(2, Math.round(want / barSec));
    const loopSec = bars * barSec;

    // key + scale (mood nudges toward major/minor flavor via scale brightness)
    const keyIdx = settings.keyIndex != null ? settings.keyIndex : 0;
    const biasMode = moodMode || adj.modeBias;
    const effMode = settings.mode === 'auto' ? (biasMode || 'auto') : settings.mode;
    let scaleName = CHURCH_MODES.indexOf(effMode) >= 0 ? effMode
                  : effMode === 'major' ? (S.scale === 'pentaMin' ? 'pentaMaj' : (S.scale === 'minor' || S.scale === 'dorian' ? 'major' : S.scale))
                  : effMode === 'minor' ? (S.scale === 'pentaMaj' ? 'pentaMin' : (S.scale === 'major' ? 'minor' : S.scale))
                  : S.scale;
    const scale = SCALES[scaleName] || SCALES.major;
    const diatonic = scale.length >= 7;
    const rootMidi = 48 + keyIdx;           // root around C3
    const bright = (700 + mood * 4200) * (1 - tension * 0.25); // tension darkens timbre

    // progression variant — keeps the style's character but differs per seed
    const variant = Math.floor(rng() * 4);
    let PROG = S.prog.slice();
    if (variant === 1 && PROG.length > 1) {
      const k = 1 + Math.floor(rng() * (PROG.length - 1));
      PROG = PROG.slice(k).concat(PROG.slice(0, k));
    } else if (variant === 2 && PROG.length > 1) {
      const i = Math.floor(rng() * PROG.length);
      PROG = PROG.map((c, j) => j === i
        ? { d: (((c.d + (rng() < 0.5 ? 1 : -1)) % scale.length) + scale.length) % scale.length, s: c.s }
        : c);
    } else if (variant === 3) {
      PROG = PROG.slice().reverse();
    }
    // a progression the user wrote replaces the style's (the rng calls above still happen,
    // so melody and rhythm stay those of the seed)
    if (settings.progression) {
      const custom = parseProgression(settings.progression);
      if (custom.chords.length && !custom.bad.length) PROG = custom.chords;
    }

    // chord builder
    function chordNotes(deg, seventh, baseOct) {
      const notes = [];
      const steps = seventh && diatonic ? [0, 2, 4, 6] : [0, 2, 4];
      steps.forEach((st) => {
        const idx = deg + st;
        const oct = Math.floor(idx / scale.length);
        const semi = scale[((idx % scale.length) + scale.length) % scale.length];
        notes.push(rootMidi + baseOct * 12 + oct * 12 + semi);
      });
      return notes;
    }
    function scaleNote(idx, baseOct) {
      const oct = Math.floor(idx / scale.length);
      const semi = scale[((idx % scale.length) + scale.length) % scale.length];
      return rootMidi + baseOct * 12 + oct * 12 + semi;
    }

    const tracks = { pad: [], chord: [], bass: [], lead: [], drums: [] };
    // per-role instrument swap (settings.instSwap) — '' / missing = style default
    const _swap = settings.instSwap || {};
    const instOf = (r) => _swap[r] || S.inst[r];
    const swing = Math.max(0.5, Math.min(0.72, S.swing + swingDelta));
    const stepSec = barSec / 16;
    function stepTime(bar, step) {
      let t = bar * barSec + step * stepSec;
      if (step % 2 === 1) t += (swing - 0.5) * 2 * stepSec; // swing offsets odd 16ths
      return t;
    }

    let leadIdx = 0; // melodic walk position (scale steps)
    for (let bar = 0; bar < bars; bar++) {
      const prog = PROG[bar % PROG.length];
      const ch = chordNotes(prog.d, prog.s || forceSeventh, 0);
      const sec = bar >= bars / 2 ? 1 : 0;   // simple A/B feel

      // PAD — sustained chord across the bar
      if (S.pad && settings.layers !== 'min' && density > 0.15) {
        ch.forEach((m, i) => tracks.pad.push({ inst: instOf('pad'), f: mtof(m + 12), t: bar * barSec, dur: barSec * 0.98, v: 0.5, pan: (i - 1) * 0.25, send: reverbAmt }));
      }
      // CHORD comp — rhythmic chord hits
      if (S.inst.chord && density > 0.1) {
        const hits = S.id === 'house' || S.id === 'synthwave' ? [2, 6, 10, 14]
                   : S.id === 'jazz' || S.id === 'bossa' ? [0, 6, 8, 14]
                   : [0, 8];
        hits.forEach((st) => {
          if (rng() > 0.25 + density * 0.6 && st !== 0) return;
          ch.forEach((m, i) => tracks.chord.push({ inst: instOf('chord'), f: mtof(m + 12), t: stepTime(bar, st), dur: stepSec * (instOf('chord') === 'stab' ? 3 : 6) * durMul, v: 0.42, pan: (i - 1) * 0.18, send: reverbAmt * 0.8 }));
        });
      }
      // BASS — root + occasional fifth, rhythm by style
      if (S.bass) {
        const bassMidi = ch[0] - 12;
        let pat;
        if (S.id === 'house' || S.id === 'synthwave') pat = [0, 4, 8, 12];
        else if (S.id === 'trap' || S.id === 'dnb') pat = [0, 6, 10];
        else if (S.id === 'jazz' || S.id === 'bossa') pat = [0, 4, 8, 12]; // walking-ish
        else pat = [0, 8];
        pat.forEach((st, k) => {
          let note = bassMidi;
          if ((S.id === 'jazz' || S.id === 'bossa') && k > 0) note = scaleNote(prog.d + [0, 2, 4, 1][k % 4], -1);
          if (rng() < 0.12 && k > 0) note += 7;
          tracks.bass.push({ inst: instOf('bass'), f: mtof(note), t: stepTime(bar, st), dur: stepSec * (S.id === 'trap' || S.id === 'dnb' ? 4 : 6), v: 0.85, pan: 0, send: reverbAmt * 0.15 });
        });
      }
      // LEAD — arpeggio / melody / sparse, driven by density
      if (S.lead && S.lead !== 'none' && instOf('lead') && density > 0.25) {
        const rate = Math.max(0.5, S.arpRate * (0.6 + density));
        const notesPerBar = Math.round(beats * rate);
        const leadOct = 1 + (mood > 0.6 ? 1 : 0) + (sec && rng() < 0.4 ? 1 : 0);
        for (let n = 0; n < notesPerBar; n++) {
          const st = Math.round((n / notesPerBar) * 16);
          if (S.lead === 'sparse' && rng() > 0.4) continue;
          if (S.lead === 'melody' && rng() > 0.55 + density * 0.4) continue;
          let midi;
          if (S.lead === 'arp') {
            midi = ch[n % ch.length] + 12 * leadOct;
          } else {
            const stepMove = [[-2, -1, 0, 1, 2][Math.floor(rng() * 5)]];
            leadIdx += stepMove[0];
            leadIdx = Math.max(-2, Math.min(10, leadIdx));
            midi = scaleNote(prog.d + leadIdx, leadOct);
            if (rng() < 0.3) midi = ch[Math.floor(rng() * ch.length)] + 12 * leadOct; // resolve to chord tone
          }
          if (tension > 0 && rng() < tension * 0.3) midi += (rng() < 0.5 ? 1 : 6); // dissonant grace
          tracks.lead.push({ inst: instOf('lead'), f: mtof(midi), t: stepTime(bar, st), dur: stepSec * (S.lead === 'sparse' ? 8 : 2.2) * durMul, v: 0.5, pan: (rng() - 0.5) * 0.5, send: reverbAmt * (S.lead === 'sparse' ? 1 : 0.5), bright });
        }
      }
      // DRUMS
      if (drumsOn) {
        const D = DRUMS[S.drum];
        for (let st = 0; st < 16; st++) {
          const t = stepTime(bar, st);
          if (D.k && D.k[st]) tracks.drums.push({ drum: 'k', t, v: D.k[st] });
          if (D.s && D.s[st]) tracks.drums.push({ drum: 's', t, v: D.s[st] });
          if (D.h && D.h[st]) {
            let hv = D.h[st] * (0.6 + density * 0.6);
            tracks.drums.push({ drum: 'h', t, v: hv });
            if (D.roll && rng() < density * 0.4) tracks.drums.push({ drum: 'h', t: t + stepSec / 2, v: hv * 0.8 });
          }
          if (D.hh2 && D.hh2[st]) tracks.drums.push({ drum: 'ho', t, v: D.hh2[st] });
          if (D.c && D.c[st]) tracks.drums.push({ drum: 'c', t, v: D.c[st] });
          if (D.rim && D.rim[st]) tracks.drums.push({ drum: 'rim', t, v: D.rim[st] });
          if (D.tom && D.tom[st]) tracks.drums.push({ drum: 'tom', t, v: D.tom[st] });
        }
        // end-of-phrase fill on the final bar — adds movement & inter-seed variety
        if (bar === bars - 1 && rng() < 0.55 + fillBoost * 0.4) {
          for (let f = 8; f < 16; f++) {
            if (rng() < 0.3 + fillBoost * 0.3) tracks.drums.push({ drum: rng() < 0.5 ? 's' : 'tom', t: stepTime(bar, f), v: 0.4 + rng() * 0.4 });
          }
        }
      }
    }

    // SAMPLER (remix) events — chop source across bars at chord-root pitch
    const samplerEvents = [];
    if (this.sampler && this.sampler.buffer && (settings.sourceMix || 0) > 0.01) {
      const slices = this.sampler.slices;
      const sliceCount = slices.length;
      const everyBeats = Math.max(1, Math.round(2 / (0.5 + density)));
      let si = Math.floor(rng() * sliceCount);
      for (let bar = 0; bar < bars; bar++) {
        const prog = PROG[bar % PROG.length];
        const rootMidiHere = chordNotes(prog.d, false, 0)[0];
        for (let b = 0; b < beats; b += everyBeats) {
          si = (si + 1 + Math.floor(rng() * 2)) % sliceCount;
          const sl = slices[si];
          const semis = (rootMidiHere - 60) + (settings.sourceShift || 0);
          samplerEvents.push({
            start: sl.start, dur: sl.dur,
            rate: Math.pow(2, semis / 12),
            t: bar * barSec + b * (60 / bpm),
            v: 0.6 * (settings.sourceMix || 0), pan: (rng() - 0.5) * 0.4, send: reverbAmt * 0.4
          });
        }
      }
    }

    // humanize — small seeded timing/velocity jitter so it never sounds robotic
    // (and so two seeds diverge audibly)
    [tracks.chord, tracks.bass, tracks.lead].forEach((arr) => arr.forEach((e) => {
      e.t = Math.max(0, e.t + (rng() - 0.5) * 0.014);
      e.v *= 0.82 + rng() * 0.34;
    }));
    tracks.drums.forEach((e) => { e.t = Math.max(0, e.t + (rng() - 0.5) * 0.006); e.v *= 0.88 + rng() * 0.22; });

    // hit accents (tasks.md P3): beats chosen in the hit-point panel get a kick + open hat + clap,
    // added after humanize (no rng use) so the rest of the seed's track stays exactly the same
    const accentBeats = Array.isArray(settings.hitBeats) ? settings.hitBeats : [];
    const beatLen = barSec / beats;
    accentBeats.forEach((b) => {
      if (!Number.isInteger(b) || b < 0) return;
      const t = b * beatLen;
      if (t >= loopSec - 0.001) return;   // past the loop's end
      tracks.drums.push({ drum: 'k', t, v: 1, accent: true }, { drum: 'ho', t, v: 0.85, accent: true }, { drum: 'c', t, v: 0.8, accent: true });
    });
    // optional lead-in fill (tasks.md P3): a four-step snare build on the beat before each accent,
    // skipped for beat 0 and when the previous beat is itself an accent; also no rng use
    if (settings.hitFill === true) {
      const accentSet = new Set(accentBeats.filter((b) => Number.isInteger(b) && b >= 0));
      accentSet.forEach((b) => {
        if (b < 1 || accentSet.has(b - 1) || b * beatLen >= loopSec - 0.001) return;
        [0.4, 0.55, 0.7, 0.85].forEach((v, k) => tracks.drums.push({ drum: 's', t: (b - 1 + k / 4) * beatLen, v, fill: true }));
      });
    }

    this.comp = { bpm, bars, loopSec, barSec, tracks, samplerEvents, vinyl: S.vinyl, reverbAmt,
      sourceMix: settings.sourceMix || 0 };
    return this.comp;
  };

  function clamp01(x) { return Math.max(0, Math.min(1, x)); }

  // ---- schedule one voice/drum/sample at absolute time ------------------
  BGMEngine.prototype._fire = function (ctx, bus, ev, t) {
    let out, pan = ev.pan || 0, send = ev.send || 0;
    if (ev.drum) {
      const v = ev.v;
      if (ev.drum === 'k') out = drumKick(ctx, t, v, bus.noise);
      else if (ev.drum === 's') out = drumSnare(ctx, t, v, bus.noise);
      else if (ev.drum === 'h') out = drumHat(ctx, t, v, bus.noise, false);
      else if (ev.drum === 'ho') out = drumHat(ctx, t, v, bus.noise, true);
      else if (ev.drum === 'c') out = drumClap(ctx, t, v, bus.noise);
      else if (ev.drum === 'rim') out = drumRim(ctx, t, v, bus.noise);
      else if (ev.drum === 'tom') out = drumTom(ctx, t, v);
      send = (this.comp.reverbAmt || 0.2) * 0.2;
    } else if (ev.start != null) { // sampler
      const rate = this.rate || 1, pitchMul = (this.speedMode === 'tape') ? rate : 1;
      const real = ev.dur / ev.rate / rate, pr = ev.rate * pitchMul;
      const src = ctx.createBufferSource(); src.buffer = this.sampler.buffer; src.playbackRate.value = pr;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(ev.v, t + 0.005);
      g.gain.setValueAtTime(ev.v, t + real - 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + real);
      src.connect(g); out = g;
      src.start(t, ev.start, pr * real + 0.05);
    } else {
      const fn = VOICES[ev.inst] || VOICES.piano;
      const rate = this.rate || 1, pitchMul = (this.speedMode === 'tape') ? rate : 1;
      out = fn(ctx, t, ev.f * pitchMul, ev.dur / rate, ev.v, { bright: ev.bright });
    }
    if (!out) return;
    const _lg = this._layerGain(ev._layer);
    if (_lg < 0.999) { const lgN = ctx.createGain(); lgN.gain.value = _lg; out.connect(lgN); out = lgN; }
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = pan; out.connect(panner); panner.connect(bus.dry); }
    else out.connect(bus.dry);
    if (send > 0) {
      const sg = ctx.createGain(); sg.gain.value = send;
      (panner || out).connect(sg); sg.connect(bus.reverb);
    }
  };

  BGMEngine.prototype._allEvents = function () {
    const t = this.comp.tracks;
    t.pad.forEach((e) => { e._layer = 'harmony'; }); t.chord.forEach((e) => { e._layer = 'harmony'; });
    t.bass.forEach((e) => { e._layer = 'bass'; }); t.lead.forEach((e) => { e._layer = 'lead'; }); t.drums.forEach((e) => { e._layer = 'drums'; });
    const all = [].concat(t.pad, t.chord, t.bass, t.lead, t.drums, this.comp.samplerEvents);
    all.sort((a, b) => a.t - b.t);
    return all;
  };

  // adaptive layers (vertical remix): intensity 0..1 fades tracks in/out.
  // 1 = all full (no change). harmony always on; bass/drums/lead fade in.
  BGMEngine.prototype._LAYERS = { harmony: [0, 0], bass: [0.15, 0.35], drums: [0.35, 0.55], lead: [0.55, 0.78] };
  BGMEngine.prototype._layerGain = function (layer) {
    const it = this.intensity == null ? 1 : this.intensity;
    if (it >= 1 || !layer) return 1;
    const w = this._LAYERS[layer]; if (!w) return 1;
    if (it >= w[1]) return 1; if (it <= w[0]) return 0;
    const x = (it - w[0]) / (w[1] - w[0]); return x * x * (3 - 2 * x);
  };
  BGMEngine.prototype.setIntensity = function (v) { this.intensity = Math.max(0, Math.min(1, v == null ? 1 : v)); };

  // ---- realtime playback with lookahead scheduler -----------------------
  BGMEngine.prototype.play = function () {
    this.ensure();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.comp) return;
    this.stop();
    this.reverbGain.gain.value = 0.18 + (this.comp.reverbAmt || 0.3) * 0.7;
    this.playing = true;
    const bus = { noise: this.noise, dry: this.dry, reverb: this.reverb };
    this.events = this._allEvents();
    this.ptr = 0;
    this.loopBase = this.ctx.currentTime + 0.08;
    this.startedAt = this.loopBase;
    this._tick(bus);
    if (this.analyser) { window.BGM_ACTIVE.analyser = this.analyser; window.BGM_ACTIVE.engine = 'live'; }
  };

  // A–B loop region in bars ({startBar, endBar}) or null for the whole piece. While looping, the
  // piece plays from where it is up to the region end once, then repeats the region. Kept in bars so
  // a new composition (other seed or BPM) keeps the same bars; it is clamped to the piece's length.
  BGMEngine.prototype.setLoopBars = function (region) {
    const pos = this.playing && this.comp ? this.position() : null;
    this.loopBars = region && Number.isInteger(region.startBar) && Number.isInteger(region.endBar) && region.endBar > region.startBar
      ? { startBar: region.startBar, endBar: region.endBar } : null;
    if (pos != null) {
      const r = this._region(), t = pos * this.comp.loopSec;
      this._rebase((t >= r.end ? r.start : t) / this.comp.loopSec);
    }
  };

  // turning looping on or off while playing keeps the place in the piece (the region only applies while looping)
  BGMEngine.prototype.setLoop = function (on) {
    const pos = this.playing && this.comp ? this.position() : null;
    this.loop = !!on;
    if (pos != null) this._rebase(pos);
  };

  // the loop region in seconds of the composition ({start, end}); the whole piece when there is none.
  // Playback uses it only while looping; an export (always) uses it whenever one is set.
  BGMEngine.prototype._region = function (always) {
    const c = this.comp, lb = this.loopBars;
    if ((!this.loop && !always) || !lb || !c || !c.barSec) return { start: 0, end: c ? c.loopSec : 0 };
    const endBar = Math.min(lb.endBar, c.bars), startBar = Math.min(lb.startBar, endBar - 1);
    if (startBar < 0 || endBar - startBar < 1) return { start: 0, end: c.loopSec };
    return { start: startBar * c.barSec, end: endBar * c.barSec };
  };

  BGMEngine.prototype._tick = function (bus) {
    if (!this.playing) return;
    const rate = this.rate || 1;
    const ahead = 0.12, now = this.ctx.currentTime;
    const r = this._region(), L = this.comp.loopSec / rate, ev = this.events;
    while (this.ptr < ev.length && ev[this.ptr].t < r.end) {
      const abs = this.loopBase + ev[this.ptr].t / rate;
      if (abs > now + ahead) break;
      if (abs >= now - 0.02) this._fire(this.ctx, bus, ev[this.ptr], abs);
      this.ptr++;
    }
    if (this.ptr >= ev.length || ev[this.ptr].t >= r.end) {
      if (this.loop) {
        // the next pass starts at the region start, one region length after this pass started there
        this.loopBase += (r.end - r.start) / rate;
        let i = 0; while (i < ev.length && ev[i].t < r.start) i++;
        this.ptr = i;
      } else if (now > this.loopBase + L) { this.stop(); if (this.onEnd) this.onEnd(); return; }
    }
    this._timer = setTimeout(() => this._tick(bus), 25);
  };

  BGMEngine.prototype.stop = function () {
    this.playing = false;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (window.BGM_ACTIVE && window.BGM_ACTIVE.engine === 'live') { window.BGM_ACTIVE.engine = null; window.BGM_ACTIVE.analyser = null; }
  };

  BGMEngine.prototype.position = function () {
    if (!this.playing || !this.comp) return 0;
    // seconds of the composition since the (virtual) start: the first pass runs up to the region
    // end, every later pass repeats start..end
    const r = this._region(), el = Math.max(0, (this.ctx.currentTime - this.startedAt) * (this.rate || 1));
    const t = el < r.end ? el : r.start + ((el - r.end) % (r.end - r.start));
    return t / this.comp.loopSec;
  };

  // ---- seek + speed (real-time, pitch-preserving tempo scale) ------------
  // _rebase: re-anchor the scheduler so the given loop fraction plays *now*.
  BGMEngine.prototype._rebase = function (frac) {
    const rate = this.rate || 1, now = this.ctx.currentTime;
    const L = this.comp.loopSec / rate, r = this._region();
    if (frac * this.comp.loopSec >= r.end) frac = r.start / this.comp.loopSec;   // past the loop region: back to its start
    this.loopBase = now - frac * L;
    this.startedAt = now - frac * L;
    const ev = this.events, targetT = frac * this.comp.loopSec;
    let i = 0; while (i < ev.length && ev[i].t < targetT) i++;
    this.ptr = i;
  };

  BGMEngine.prototype.seek = function (frac) {
    if (!this.comp) return;
    frac = Math.max(0, Math.min(0.9999, frac));
    if (!this.playing) {
      this.ensure();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.stop();
      this.reverbGain.gain.value = 0.18 + (this.comp.reverbAmt || 0.3) * 0.7;
      this.playing = true;
      this.events = this._allEvents();
      if (this.analyser) { window.BGM_ACTIVE.analyser = this.analyser; window.BGM_ACTIVE.engine = 'live'; }
      this._rebase(frac);
      this._tick({ noise: this.noise, dry: this.dry, reverb: this.reverb });
    } else {
      this._rebase(frac);
    }
  };

  // setSpeed: change tempo without pitch shift (scales the time axis); keeps
  // setSpeed: rate = multiplier; mode 'tempo' (pitch-preserved time scale) or
  // 'tape' (nightcore: speed + pitch up). Keeps current playback position.
  BGMEngine.prototype.setSpeed = function (rate, mode) {
    rate = Math.max(0.25, Math.min(4, rate || 1));
    this.speedMode = (mode === 'tape') ? 'tape' : 'tempo';
    if (this.playing && this.comp) {
      const frac = this.position();
      this.rate = rate;
      this._rebase(frac);
    } else {
      this.rate = rate;
    }
  };

  // ---- offline render to AudioBuffer ------------------------------------
  const OFFLINE_LEAD = 0.01;   // seconds of silence before the first note in an offline render
  BGMEngine.prototype.renderOffline = async function (tailSec) {
    if (!this.comp) return null;
    const rate = this.rate || 1;
    // with a loop region the render stops at its end (the intro plays once, then the loop points repeat it)
    const sr = 44100, L = this._region(true).end / rate, tail = tailSec != null ? tailSec : 1.5;
    const octx = new OfflineAudioContext(2, Math.ceil((L + tail) * sr), sr);
    const bus = this._buildBus(octx, octx.destination, false);
    bus.reverbGain.gain.value = 0.18 + (this.comp.reverbAmt || 0.3) * 0.7;
    const ev = this._allEvents();
    const oldSampler = this.sampler;
    // rebuild sampler buffer in offline ctx if needed
    if (this.sampler && this.sampler.buffer) {
      const sb = this.sampler.buffer;
      const nb = octx.createBuffer(sb.numberOfChannels, sb.length, sb.sampleRate);
      for (let c = 0; c < sb.numberOfChannels; c++) nb.copyToChannel(sb.getChannelData(c), c);
      this.sampler = Object.assign({}, this.sampler, { buffer: nb });
    }
    const lim = this.loopBars ? L - 1e-9 : L + 0.001;   // a note on the region's end bar line belongs to the next bar
    ev.forEach((e) => { const abs = e.t / rate; if (abs < lim) this._fire(octx, bus, e, abs + OFFLINE_LEAD); });
    this.sampler = oldSampler;
    const buf = await octx.startRendering();
    return buf;
  };

  // ---- WAV encode --------------------------------------------------------
  // loop (optional) = { start, end } in sample frames, end exclusive: adds a 'smpl' chunk with one forward
  // loop, the same loop points Studio's WAVs carry (Wwise, FMOD and samplers read them).
  function encodeWav(buffer, loop) {
    const n = buffer.numberOfChannels, len = buffer.length;
    const loopStart = loop ? Math.max(0, Math.round(loop.start)) : 0;
    const loopEnd = loop ? Math.min(len, Math.round(loop.end)) : 0;
    const smpl = loop && loopEnd - loopStart >= 2 ? 8 + 60 : 0;
    const out = new ArrayBuffer(44 + len * n * 2 + smpl);
    const dv = new DataView(out);
    const ch = [];
    for (let c = 0; c < n; c++) ch.push(buffer.getChannelData(c));
    let p = 0;
    const w = (s) => { for (let i = 0; i < s.length; i++) dv.setUint8(p++, s.charCodeAt(i)); };
    const u32 = (v) => { dv.setUint32(p, v, true); p += 4; };
    const u16 = (v) => { dv.setUint16(p, v, true); p += 2; };
    w('RIFF'); u32(36 + len * n * 2 + smpl); w('WAVE'); w('fmt '); u32(16); u16(1); u16(n);
    u32(buffer.sampleRate); u32(buffer.sampleRate * n * 2); u16(n * 2); u16(16); w('data'); u32(len * n * 2);
    for (let i = 0; i < len; i++)
      for (let c = 0; c < n; c++) {
        let s = Math.max(-1, Math.min(1, ch[c][i]));
        dv.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7FFF, true); p += 2;
      }
    if (smpl) {
      w('smpl'); u32(60);
      u32(0); u32(0); u32(Math.round(1e9 / buffer.sampleRate)); u32(60); u32(0); u32(0); u32(0);
      u32(1); u32(0);
      u32(0); u32(0); u32(loopStart); u32(loopEnd - 1); u32(0); u32(0);   // id, forward, first and last frame (inclusive)
    }
    return new Blob([out], { type: 'audio/wav' });
  }

  BGMEngine.prototype.exportWav = async function () {
    const buf = await this.renderOffline(1.5);
    // renderOffline starts the music OFFLINE_LEAD seconds in; the loop is the composition's length at the
    // current speed from there, and the reverb tail after it is not part of the loop
    // with a loop region the loop points mark that region instead of the whole piece
    const sr = buf.sampleRate, lead = OFFLINE_LEAD * sr, r = this._region(true), rate = this.rate || 1;
    return encodeWav(buf, { start: lead + (r.start / rate) * sr, end: lead + (r.end / rate) * sr });
  };

  // ---- MP3 encode (lamejs if present) -----------------------------------
  BGMEngine.prototype.exportMp3 = async function () {
    if (!window.lamejs) throw new Error('mp3-unavailable');
    const buf = await this.renderOffline(1.5);
    const sr = buf.sampleRate, ch = buf.numberOfChannels;
    const enc = new window.lamejs.Mp3Encoder(ch, sr, 192);
    const l = buf.getChannelData(0), r = ch > 1 ? buf.getChannelData(1) : l;
    const toInt = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? s * 0x8000 : s * 0x7FFF; } return o; };
    const li = toInt(l), ri = toInt(r);
    const block = 1152, data = [];
    for (let i = 0; i < li.length; i += block) {
      const lc = li.subarray(i, i + block), rc = ri.subarray(i, i + block);
      const mp3 = ch > 1 ? enc.encodeBuffer(lc, rc) : enc.encodeBuffer(lc);
      if (mp3.length) data.push(mp3);
    }
    const end = enc.flush(); if (end.length) data.push(end);
    return new Blob(data, { type: 'audio/mpeg' });
  };

  BGMEngine.prototype.setMasterVol = function (v) {
    this.masterVol = v;
    if (this.master) this.master.gain.value = v;
  };

  window.BGMEngine = new BGMEngine();
  window.BGMProgression = { parse: parseProgression, MAX_CHORDS: PROG_MAX };
})();
