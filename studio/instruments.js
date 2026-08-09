/* ============================================================================
   BGM Studio v2 — Layer 3: InstrumentEngine
   Sample-based playback: zones · velocity layers · round-robin · ADSR ·
   pitch randomization · license metadata.
   Ships ZERO copyrighted audio — "samples" are synthesized one-shots rendered
   into buffers (deterministic). Swap the manifest's sample generators for URLs
   to load CC0 / royalty-free / user-owned files instead.
   Exposes window.BGMInstruments.
   ========================================================================== */
(function () {
  'use strict';
  // _KT = key-tracking multiplier for multi-zone baking (Phase 5 / R7).
  // ensureBuffers sets it per zone before calling a sample generator, so the
  // SAME generator bakes a native-pitch sample for each zone root — playback
  // rate then stays within ±6 st and the baked filter cutoffs / envelopes /
  // vibrato speeds are no longer dragged around by resampling.
  let _KT = 1;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12) * _KT;
  // fixed-seed rng so placeholder samples are byte-stable every load
  function srng(s) { return function () { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- placeholder one-shot generators: (sampleRate) -> Float32Array(mono) ----
  function pcm(sr, dur, fn) { _SR = sr; const n = (sr * dur) | 0, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = fn(i / sr, i, n); return o; }
  function softclip(x) { return Math.tanh(x * 1.3); }

  const SAMPLES = {
    // electric piano (FM), root C4=60. soft & hard velocity timbres, 2 round-robins each
    ep_s1: (sr) => pcm(sr, 1.7, (t) => { const f = mtof(60), I = 1.0 * Math.exp(-t * 3); const env = Math.min(1, t / 0.006) * Math.exp(-t * 2.1); return softclip(Math.sin(2 * Math.PI * f * t + I * Math.sin(2 * Math.PI * 2 * f * t)) * env * 0.5); }),
    ep_s2: (sr) => pcm(sr, 1.7, (t) => { const f = mtof(60) * 1.001, I = 1.05 * Math.exp(-t * 3.1); const env = Math.min(1, t / 0.007) * Math.exp(-t * 2.0); return softclip(Math.sin(2 * Math.PI * f * t + I * Math.sin(2 * Math.PI * 2 * f * t)) * env * 0.5); }),
    ep_h1: (sr) => pcm(sr, 1.7, (t) => { const f = mtof(60), I = 2.0 * Math.exp(-t * 2.6); const env = Math.min(1, t / 0.004) * Math.exp(-t * 1.9); return softclip(Math.sin(2 * Math.PI * f * t + I * Math.sin(2 * Math.PI * 2 * f * t)) * env * 0.62); }),
    ep_h2: (sr) => pcm(sr, 1.7, (t) => { const f = mtof(60) * 0.999, I = 2.1 * Math.exp(-t * 2.7); const env = Math.min(1, t / 0.004) * Math.exp(-t * 1.85); return softclip(Math.sin(2 * Math.PI * f * t + I * Math.sin(2 * Math.PI * 2 * f * t)) * env * 0.62); }),
    // warm pad (detuned saws), darker + softer so it sits UNDER the chords
    // instead of buzzing on top (tighter detune = less beating, lower cutoff)
    pad_1: (sr) => pcm(sr, 3.6, (t) => { const f = mtof(60); let s = 0; for (const d of [-0.02, 0, 0.02]) { const ff = f * (1 + d); s += saw(ff, t) * 0.3; } const env = Math.min(1, t / 0.5) * Math.min(1, (3.6 - t) / 0.8); return softclip(lp(s, 0.04) * env * 0.42); }),
    // bass (triangle+sine, dark), root C2=36
    bass_1: (sr) => pcm(sr, 1.5, (t) => { const f = mtof(36); const s = tri(f, t) * 0.7 + Math.sin(2 * Math.PI * f * t) * 0.5; const env = Math.min(1, t / 0.006) * Math.exp(-t * 1.6); return softclip(s * env * 0.8); }),
    bass_2: (sr) => pcm(sr, 1.5, (t) => { const f = mtof(36) * 1.002; const s = tri(f, t) * 0.7 + Math.sin(2 * Math.PI * f * t) * 0.5; const env = Math.min(1, t / 0.006) * Math.exp(-t * 1.55); return softclip(s * env * 0.8); }),
    // drum kit one-shots
    kick_1: (sr) => pcm(sr, 0.42, (t) => { const f = 150 * Math.exp(-t * 24) + 46; const env = Math.exp(-t * 7.5); const click = (t < 0.006 ? (rndN(t) * 0.4) : 0); return softclip((Math.sin(2 * Math.PI * f * t) + click) * env); }),
    kick_2: (sr) => pcm(sr, 0.42, (t) => { const f = 155 * Math.exp(-t * 23) + 45; const env = Math.exp(-t * 7.2); return softclip(Math.sin(2 * Math.PI * f * t) * env); }),
    snare_1: (sr) => pcm(sr, 0.22, (t) => { const tone = Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t * 18) * 0.5; const noise = hp(rndN(t)) * Math.exp(-t * 16) * 0.7; return softclip((tone + noise)); }),
    snare_2: (sr) => pcm(sr, 0.22, (t) => { const tone = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 17) * 0.5; const noise = hp(rndN(t + 9)) * Math.exp(-t * 15) * 0.7; return softclip((tone + noise)); }),
    hat_1: (sr) => pcm(sr, 0.06, (t) => hp(rndN(t)) * Math.exp(-t * 60) * 0.6),
    hat_2: (sr) => pcm(sr, 0.06, (t) => hp(rndN(t + 3)) * Math.exp(-t * 62) * 0.6),
    hat_3: (sr) => pcm(sr, 0.07, (t) => hp(rndN(t + 7)) * Math.exp(-t * 50) * 0.55),
    tom_1: (sr) => pcm(sr, 0.3, (t) => { const f = 120 * Math.exp(-t * 6) + 60; return softclip(Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9) * 0.8); }),
    // ---- cinematic instruments (HQ style #2) ----
    // lush strings: detuned saw stack, slow bow attack, gentle vibrato, soft LP
    str_s1: (sr) => pcm(sr, 3.8, (t) => { const f = mtof(60), vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5 * t); let s = 0; for (const d of [-0.014, -0.004, 0.006, 0.016]) s += saw(f * (1 + d) * vib, t) * 0.24; const env = Math.min(1, t / 0.35) * Math.min(1, (3.8 - t) / 0.7); return softclip(lp(s, 0.1) * env * 0.5); }),
    str_s2: (sr) => pcm(sr, 3.8, (t) => { const f = mtof(60) * 1.0008, vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.4 * t + 1); let s = 0; for (const d of [-0.016, 0, 0.008, 0.014]) s += saw(f * (1 + d) * vib, t) * 0.24; const env = Math.min(1, t / 0.4) * Math.min(1, (3.8 - t) / 0.7); return softclip(lp(s, 0.1) * env * 0.5); }),
    str_l1: (sr) => pcm(sr, 3.8, (t) => { const f = mtof(60), vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.6 * t); let s = 0; for (const d of [-0.016, -0.006, 0.006, 0.018]) s += saw(f * (1 + d) * vib, t) * 0.26; const env = Math.min(1, t / 0.22) * Math.min(1, (3.8 - t) / 0.6); return softclip(lp(s, 0.16) * env * 0.6); }),
    str_l2: (sr) => pcm(sr, 3.8, (t) => { const f = mtof(60) * 0.9992, vib = 1 + 0.006 * Math.sin(2 * Math.PI * 6 * t + 2); let s = 0; for (const d of [-0.018, -0.004, 0.008, 0.016]) s += saw(f * (1 + d) * vib, t) * 0.26; const env = Math.min(1, t / 0.25) * Math.min(1, (3.8 - t) / 0.6); return softclip(lp(s, 0.16) * env * 0.6); }),
    // grand piano: stacked partials, fast attack, natural decay
    pno_1: (sr) => pcm(sr, 2.6, (t) => { const f = mtof(60); let s = 0; for (const [h, a] of [[1, 1], [2, 0.5], [3, 0.28], [4, 0.14], [5, 0.07]]) s += Math.sin(2 * Math.PI * f * h * t) * a; const env = Math.min(1, t / 0.004) * Math.exp(-t * 1.5); return softclip(s * env * 0.32); }),
    pno_2: (sr) => pcm(sr, 2.6, (t) => { const f = mtof(60) * 1.0012; let s = 0; for (const [h, a] of [[1, 1], [2, 0.46], [3, 0.3], [4, 0.12], [5, 0.06]]) s += Math.sin(2 * Math.PI * f * h * t) * a; const env = Math.min(1, t / 0.004) * Math.exp(-t * 1.55); return softclip(s * env * 0.32); }),
    // sub/low-strings root
    sub_1: (sr) => pcm(sr, 3.4, (t) => { const f = mtof(36); const s = Math.sin(2 * Math.PI * f * t) * 0.8 + tri(f, t) * 0.25; const env = Math.min(1, t / 0.03) * Math.min(1, (3.4 - t) / 0.6); return softclip(s * env * 0.7); }),
    // orchestral percussion
    cine_kick: (sr) => pcm(sr, 0.7, (t) => { const f = 120 * Math.exp(-t * 14) + 38; const env = Math.exp(-t * 4.2); return softclip(Math.sin(2 * Math.PI * f * t) * env * 1.1); }),
    timp_1: (sr) => pcm(sr, 0.8, (t) => { const f = 98 * Math.exp(-t * 3) + 58; const env = Math.min(1, t / 0.004) * Math.exp(-t * 4.5); const skin = hp(rndN(t)) * Math.exp(-t * 40) * 0.18; return softclip((Math.sin(2 * Math.PI * f * t) + skin) * env * 0.9); }),
    timp_2: (sr) => pcm(sr, 0.8, (t) => { const f = 110 * Math.exp(-t * 3.2) + 64; const env = Math.min(1, t / 0.004) * Math.exp(-t * 4.8); const skin = hp(rndN(t + 5)) * Math.exp(-t * 38) * 0.18; return softclip((Math.sin(2 * Math.PI * f * t) + skin) * env * 0.9); }),
    cymbal_1: (sr) => pcm(sr, 1.4, (t) => { let s = 0; for (const fr of [3100, 4300, 5700, 7900]) s += Math.sin(2 * Math.PI * fr * t) * 0.18; s += hp(rndN(t)) * 0.6; const env = Math.min(1, t / 0.12) * Math.exp(-t * 2.6); return softclip(s * env * 0.5); }),
    // ---- jazz lounge instruments (HQ style #3) ----
    // upright bass: woody pizzicato, fast attack, quick natural decay + finger noise, root C2=36
    ubass_1: (sr) => pcm(sr, 1.0, (t) => { const f = mtof(36); const s = Math.sin(2 * Math.PI * f * t) * 0.7 + tri(f, t) * 0.32 + (t < 0.012 ? rndN(t) * 0.28 : 0); const env = Math.min(1, t / 0.004) * Math.exp(-t * 3.4); return softclip(s * env * 0.85); }),
    ubass_2: (sr) => pcm(sr, 1.0, (t) => { const f = mtof(36) * 1.0015; const s = Math.sin(2 * Math.PI * f * t) * 0.7 + tri(f, t) * 0.3 + (t < 0.012 ? rndN(t + 4) * 0.28 : 0); const env = Math.min(1, t / 0.004) * Math.exp(-t * 3.2); return softclip(s * env * 0.85); }),
    // ride cymbal ping: metallic partials + shimmer, medium decay
    ride_1: (sr) => pcm(sr, 0.9, (t) => { let s = 0; for (const fr of [520, 1050, 1610, 2400]) s += Math.sin(2 * Math.PI * fr * t) * 0.1; s += hp(rndN(t)) * 0.4; const env = Math.min(1, t / 0.002) * Math.exp(-t * 5.2); return softclip(s * env * 0.5); }),
    ride_2: (sr) => pcm(sr, 0.9, (t) => { let s = 0; for (const fr of [540, 1080, 1660, 2480]) s += Math.sin(2 * Math.PI * fr * t) * 0.1; s += hp(rndN(t + 6)) * 0.4; const env = Math.min(1, t / 0.002) * Math.exp(-t * 5.5); return softclip(s * env * 0.5); }),
    // brush snare: soft band-limited noise swish, no tone
    brush_1: (sr) => pcm(sr, 0.2, (t) => { const noise = hp(rndN(t)) * Math.exp(-t * 20) * 0.7; return softclip(noise * 0.8); }),
    brush_2: (sr) => pcm(sr, 0.2, (t) => { const noise = hp(rndN(t + 7)) * Math.exp(-t * 23) * 0.7; return softclip(noise * 0.8); }),
    // ---- ambient instruments (HQ style #4) ----
    // evolving warm pad: detuned saw stack with slow per-partial LFO shimmer, very long, loopable
    apad_1: (sr) => pcm(sr, 4.2, (t) => { const f = mtof(60); let s = 0; for (const d of [-0.012, 0, 0.008, 0.015]) { const lfo = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.15 * t + d * 200); s += saw(f * (1 + d), t) * 0.2 * lfo; } const env = Math.min(1, t / 0.9) * Math.min(1, (4.2 - t) / 1.1); return softclip(lp(s, 0.05) * env * 0.45); }),
    apad_2: (sr) => pcm(sr, 4.2, (t) => { const f = mtof(60) * 1.0006; let s = 0; for (const d of [-0.015, -0.004, 0.006, 0.013]) { const lfo = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.12 * t + 1 + d * 220); s += saw(f * (1 + d), t) * 0.2 * lfo; } const env = Math.min(1, t / 1.0) * Math.min(1, (4.2 - t) / 1.1); return softclip(lp(s, 0.05) * env * 0.45); }),
    // soft mallet/bell: sine fundamental + inharmonic partials, gentle decay
    bell_1: (sr) => pcm(sr, 1.9, (t) => { const f = mtof(60); let s = Math.sin(2 * Math.PI * f * t); s += Math.sin(2 * Math.PI * f * 2.76 * t) * 0.28; s += Math.sin(2 * Math.PI * f * 5.4 * t) * 0.1; const env = Math.min(1, t / 0.006) * Math.exp(-t * 2.3); return softclip(s * env * 0.5); }),
    bell_2: (sr) => pcm(sr, 1.9, (t) => { const f = mtof(60) * 1.0015; let s = Math.sin(2 * Math.PI * f * t); s += Math.sin(2 * Math.PI * f * 2.8 * t) * 0.26; s += Math.sin(2 * Math.PI * f * 5.6 * t) * 0.1; const env = Math.min(1, t / 0.006) * Math.exp(-t * 2.5); return softclip(s * env * 0.5); }),
    // sub drone: stacked low sines + sub-octave, very long, loopable, root C2=36
    adrone_1: (sr) => pcm(sr, 4.6, (t) => { const f = mtof(36); const s = Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(2 * Math.PI * f * 1.003 * t) * 0.4 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.2; const env = Math.min(1, t / 0.7) * Math.min(1, (4.6 - t) / 1.1); return softclip(s * env * 0.6); }),
    // soft shaker + felt rim for the ambient pulse bed
    shaker_1: (sr) => pcm(sr, 0.11, (t) => { const n = hp(rndN(t)); const env = Math.min(1, t / 0.005) * Math.exp(-t * 42); return softclip(n * env * 0.4); }),
    arim_1: (sr) => pcm(sr, 0.06, (t) => { const s = Math.sin(2 * Math.PI * 1400 * t); const env = Math.exp(-t * 52); return softclip(s * env * 0.4); }),
    // ---- house instruments (HQ style #5) ----
    // punchy 4-on-the-floor kick: fast pitch drop + click
    hkick_1: (sr) => pcm(sr, 0.4, (t) => { const f = 112 * Math.exp(-t * 30) + 46; const env = Math.exp(-t * 6.6); const click = (t < 0.005 ? rndN(t) * 0.5 : 0); return softclip((Math.sin(2 * Math.PI * f * t) + click) * env * 1.05); }),
    // open hat: high-passed noise with medium decay
    ohat_1: (sr) => pcm(sr, 0.24, (t) => { const n = hp(rndN(t)); const env = Math.min(1, t / 0.002) * Math.exp(-t * 9); return softclip(n * env * 0.45); }),
    // clap: layered noise bursts + body
    clap_1: (sr) => pcm(sr, 0.2, (t) => { let s = 0; for (const off of [0, 0.008, 0.016, 0.026]) { if (t >= off) { const lt = t - off; s += hp(rndN(lt + off * 50)) * Math.exp(-lt * 44); } } const body = hp(rndN(t + 3)) * Math.exp(-t * 15) * 0.3; return softclip((s * 0.5 + body) * 0.6); }),
    // house bass: saw+sub, plucky lowpass decay, root C2=36
    hbass_1: (sr) => pcm(sr, 0.7, (t) => { const f = mtof(36); let s = saw(f, t) * 0.5 + Math.sin(2 * Math.PI * f * t) * 0.6; const env = Math.min(1, t / 0.004) * Math.exp(-t * 2.9); return softclip(lp(s, 0.18) * env * 0.85); }),
    hbass_2: (sr) => pcm(sr, 0.7, (t) => { const f = mtof(36) * 1.002; let s = saw(f, t) * 0.5 + Math.sin(2 * Math.PI * f * t) * 0.6; const env = Math.min(1, t / 0.004) * Math.exp(-t * 2.7); return softclip(lp(s, 0.18) * env * 0.85); }),
    // house pluck/stab: detuned saws with fast filter-decay, bright, root C4=60
    pluck_1: (sr) => pcm(sr, 0.6, (t) => { const f = mtof(60); let s = saw(f, t) * 0.5 + saw(f * 1.006, t) * 0.4; const cut = Math.exp(-t * 9); s = lp(s, 0.05 + 0.32 * cut); const env = Math.min(1, t / 0.003) * Math.exp(-t * 4.6); return softclip(s * env * 0.5); }),
    pluck_2: (sr) => pcm(sr, 0.6, (t) => { const f = mtof(60) * 0.997; let s = saw(f, t) * 0.5 + saw(f * 1.005, t) * 0.4; const cut = Math.exp(-t * 8.5); s = lp(s, 0.05 + 0.32 * cut); const env = Math.min(1, t / 0.003) * Math.exp(-t * 4.4); return softclip(s * env * 0.5); }),
    // ---- synthwave instruments (HQ style #6) ----
    // bright analog saw lead: detuned saws, fixed-bright filter, slow vibrato, root C4=60
    swlead_1: (sr) => pcm(sr, 2.0, (t) => { const f = mtof(60), vib = 1 + 0.005 * Math.sin(2 * Math.PI * 5.5 * t); let s = 0; for (const d of [-0.02, -0.004, 0.018]) s += saw(f * (1 + d) * vib, t) * 0.3; const env = Math.min(1, t / 0.01) * Math.exp(-t * 1.6); return softclip(lp(s, 0.3) * env * 0.5); }),
    swlead_2: (sr) => pcm(sr, 2.0, (t) => { const f = mtof(60) * 1.0008, vib = 1 + 0.005 * Math.sin(2 * Math.PI * 5.8 * t + 1); let s = 0; for (const d of [-0.018, 0.004, 0.022]) s += saw(f * (1 + d) * vib, t) * 0.3; const env = Math.min(1, t / 0.01) * Math.exp(-t * 1.55); return softclip(lp(s, 0.3) * env * 0.5); }),
    // lush synthwave supersaw pad: subtle detune spread (a few cents, not semitones)
    swpad_1: (sr) => pcm(sr, 3.4, (t) => { const f = mtof(60); let s = 0; for (const d of [-0.022, -0.008, 0.008, 0.02]) s += saw(f * (1 + d), t) * 0.22; const env = Math.min(1, t / 0.3) * Math.min(1, (3.4 - t) / 0.7); return softclip(lp(s, 0.09) * env * 0.5); }),
    swpad_2: (sr) => pcm(sr, 3.4, (t) => { const f = mtof(60) * 1.0006; let s = 0; for (const d of [-0.02, -0.006, 0.01, 0.024]) s += saw(f * (1 + d), t) * 0.22; const env = Math.min(1, t / 0.34) * Math.min(1, (3.4 - t) / 0.7); return softclip(lp(s, 0.09) * env * 0.5); }),
    // synthwave bass: round saw+sub through a low filter, punchy, root C2=36
    swbass_1: (sr) => pcm(sr, 0.6, (t) => { const f = mtof(36); let s = saw(f, t) * 0.5 + Math.sin(2 * Math.PI * f * t) * 0.7; const env = Math.min(1, t / 0.005) * Math.exp(-t * 3.0); return softclip(lp(s, 0.14) * env * 0.85); }),
    swbass_2: (sr) => pcm(sr, 0.6, (t) => { const f = mtof(36) * 1.002; let s = saw(f, t) * 0.5 + Math.sin(2 * Math.PI * f * t) * 0.7; const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.9); return softclip(lp(s, 0.14) * env * 0.85); }),
    // gated 80s drums: punchy kick, big gated snare
    swkick_1: (sr) => pcm(sr, 0.4, (t) => { const f = 130 * Math.exp(-t * 26) + 50; const env = Math.exp(-t * 6.8); const click = (t < 0.005 ? rndN(t) * 0.4 : 0); return softclip((Math.sin(2 * Math.PI * f * t) + click) * env * 1.0); }),
    swsnare_1: (sr) => pcm(sr, 0.34, (t) => { const tone = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 16) * 0.4; const noise = hp(rndN(t)) * Math.exp(-t * 9) * 0.7; const gate = t < 0.18 ? 1 : 0; return softclip((tone + noise) * gate); }),
    swtom_1: (sr) => pcm(sr, 0.4, (t) => { const f = 180 * Math.exp(-t * 7) + 90; return softclip(Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 7) * 0.85); }),
    // ---- trap instruments (HQ style #7) ----
    // 808 sub: deep sine with pitch glide + saturation, long, root C1=24
    sub808_1: (sr) => pcm(sr, 1.4, (t) => { const f = mtof(36) * Math.pow(2, -Math.min(t, 0.04) * 1.2); const s = Math.sin(2 * Math.PI * f * t); const env = Math.min(1, t / 0.004) * Math.exp(-t * 1.4); return softclip(s * env * 1.15); }),
    sub808_2: (sr) => pcm(sr, 1.4, (t) => { const f = mtof(36) * 1.001 * Math.pow(2, -Math.min(t, 0.05) * 1.1); const s = Math.sin(2 * Math.PI * f * t); const env = Math.min(1, t / 0.004) * Math.exp(-t * 1.35); return softclip(s * env * 1.15); }),
    // trap kick: short punchy
    tkick_1: (sr) => pcm(sr, 0.34, (t) => { const f = 140 * Math.exp(-t * 32) + 48; const env = Math.exp(-t * 8.5); const click = (t < 0.004 ? rndN(t) * 0.45 : 0); return softclip((Math.sin(2 * Math.PI * f * t) + click) * env * 1.0); }),
    // trap snare/clap: tight snappy
    tsnare_1: (sr) => pcm(sr, 0.2, (t) => { const tone = Math.sin(2 * Math.PI * 200 * t) * Math.exp(-t * 22) * 0.35; const noise = hp(rndN(t)) * Math.exp(-t * 17) * 0.8; return softclip((tone + noise)); }),
    tsnare_2: (sr) => pcm(sr, 0.2, (t) => { const tone = Math.sin(2 * Math.PI * 210 * t) * Math.exp(-t * 21) * 0.35; const noise = hp(rndN(t + 4)) * Math.exp(-t * 16) * 0.8; return softclip((tone + noise)); }),
    // trap hats: crisp short ticks (for rolls)
    that_1: (sr) => pcm(sr, 0.05, (t) => hp(rndN(t)) * Math.exp(-t * 70) * 0.55),
    that_2: (sr) => pcm(sr, 0.05, (t) => hp(rndN(t + 5)) * Math.exp(-t * 66) * 0.55),
    // dark trap bell/pluck lead: detuned triangle+sine bell, medium decay, root C4=60
    tbell_1: (sr) => pcm(sr, 1.2, (t) => { const f = mtof(60); let s = Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(2 * Math.PI * f * 2.0 * t) * 0.25 + tri(f * 3.01, t) * 0.1; const env = Math.min(1, t / 0.004) * Math.exp(-t * 3.2); return softclip(s * env * 0.55); }),
    tbell_2: (sr) => pcm(sr, 1.2, (t) => { const f = mtof(60) * 1.001; let s = Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(2 * Math.PI * f * 2.0 * t) * 0.25 + tri(f * 3.0, t) * 0.1; const env = Math.min(1, t / 0.004) * Math.exp(-t * 3.0); return softclip(s * env * 0.55); }),
    // ---- drum & bass instruments (HQ style #8) ----
    // reese bass: detuned saws with slow phase beating through a low filter, root C2=36
    reese_1: (sr) => pcm(sr, 1.6, (t) => { const f = mtof(36); let s = 0; for (const d of [-0.03, 0, 0.025]) s += saw(f * (1 + d), t) * 0.4; const env = Math.min(1, t / 0.01) * Math.exp(-t * 1.0); return softclip(lp(s, 0.1) * env * 0.9); }),
    reese_2: (sr) => pcm(sr, 1.6, (t) => { const f = mtof(36) * 1.001; let s = 0; for (const d of [-0.035, 0, 0.03]) s += saw(f * (1 + d), t) * 0.4; const env = Math.min(1, t / 0.01) * Math.exp(-t * 0.95); return softclip(lp(s, 0.1) * env * 0.9); }),
    // dnb sub: clean deep sine, root C1=24-ish (use 36 root, plays low)
    dsub_1: (sr) => pcm(sr, 1.6, (t) => { const f = mtof(36); const s = Math.sin(2 * Math.PI * f * t); const env = Math.min(1, t / 0.005) * Math.exp(-t * 1.5); return softclip(s * env * 1.05); }),
    // breakbeat drums: tight punchy kick, cracking snare
    bkick_1: (sr) => pcm(sr, 0.3, (t) => { const f = 125 * Math.exp(-t * 34) + 50; const env = Math.exp(-t * 9); const click = (t < 0.004 ? rndN(t) * 0.45 : 0); return softclip((Math.sin(2 * Math.PI * f * t) + click) * env * 1.0); }),
    bsnare_1: (sr) => pcm(sr, 0.26, (t) => { const tone = Math.sin(2 * Math.PI * 240 * t) * Math.exp(-t * 20) * 0.35; const noise = hp(rndN(t)) * Math.exp(-t * 12) * 0.85; return softclip((tone + noise)); }),
    bsnare_2: (sr) => pcm(sr, 0.26, (t) => { const tone = Math.sin(2 * Math.PI * 256 * t) * Math.exp(-t * 19) * 0.35; const noise = hp(rndN(t + 6)) * Math.exp(-t * 11) * 0.85; return softclip((tone + noise)); }),
    dhat_1: (sr) => pcm(sr, 0.05, (t) => hp(rndN(t)) * Math.exp(-t * 68) * 0.5),
    dhat_2: (sr) => pcm(sr, 0.09, (t) => hp(rndN(t + 4)) * Math.exp(-t * 34) * 0.45),  // semi-open
    // dnb stab: bright detuned saw stab, fast filter decay, root C4=60
    dstab_1: (sr) => pcm(sr, 0.5, (t) => { const f = mtof(60); let s = saw(f, t) * 0.5 + saw(f * 1.007, t) * 0.4; const cut = Math.exp(-t * 11); s = lp(s, 0.06 + 0.34 * cut); const env = Math.min(1, t / 0.003) * Math.exp(-t * 5); return softclip(s * env * 0.5); }),
    dstab_2: (sr) => pcm(sr, 0.5, (t) => { const f = mtof(60) * 0.996; let s = saw(f, t) * 0.5 + saw(f * 1.006, t) * 0.4; const cut = Math.exp(-t * 10); s = lp(s, 0.06 + 0.34 * cut); const env = Math.min(1, t / 0.003) * Math.exp(-t * 4.7); return softclip(s * env * 0.5); }),
    // ---- bossa nova instruments (HQ style #9) ----
    // nylon guitar: plucked triangle+saw blend through soft LP, woody, root C4=60
    nylon_1: (sr) => pcm(sr, 1.4, (t) => { const f = mtof(60); let s = tri(f, t) * 0.6 + saw(f, t) * 0.18; const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.6); return softclip(lp(s, 0.22) * env * 0.6); }),
    nylon_2: (sr) => pcm(sr, 1.4, (t) => { const f = mtof(60) * 1.0012; let s = tri(f, t) * 0.6 + saw(f, t) * 0.17; const env = Math.min(1, t / 0.005) * Math.exp(-t * 2.5); return softclip(lp(s, 0.22) * env * 0.6); }),
    // bossa bass: soft round upright-style, root C2=36
    bbass_1: (sr) => pcm(sr, 0.9, (t) => { const f = mtof(36); const s = Math.sin(2 * Math.PI * f * t) * 0.7 + tri(f, t) * 0.3; const env = Math.min(1, t / 0.006) * Math.exp(-t * 2.4); return softclip(lp(s, 0.16) * env * 0.82); }),
    bbass_2: (sr) => pcm(sr, 0.9, (t) => { const f = mtof(36) * 1.0015; const s = Math.sin(2 * Math.PI * f * t) * 0.7 + tri(f, t) * 0.3; const env = Math.min(1, t / 0.006) * Math.exp(-t * 2.3); return softclip(lp(s, 0.16) * env * 0.82); }),
    // bossa kit: soft rim click + brushed snare + soft kick (reuse) + shaker
    brim_1: (sr) => pcm(sr, 0.06, (t) => { const s = Math.sin(2 * Math.PI * 1600 * t) + tri(2200, t) * 0.4; const env = Math.exp(-t * 60); return softclip(s * env * 0.4); }),
    bossh_1: (sr) => pcm(sr, 0.12, (t) => { const n = hp(rndN(t)); const env = Math.min(1, t / 0.005) * Math.exp(-t * 36); return softclip(n * env * 0.35); }),
    // ---- chiptune instruments (HQ style #12) ----
    // square lead/bass: 50% & 25% pulse (band-limited via two saws), classic NES
    sqlead_1: (sr) => pcm(sr, 1.6, (t) => { const f = mtof(60); const sq = saw(f, t) - saw(f, t - 0.5 / f); const env = Math.min(1, t / 0.003) * (0.5 + 0.5 * Math.exp(-t * 3)); return softclip(sq * 0.5 * env * 0.6); }),
    sqlead_2: (sr) => pcm(sr, 1.6, (t) => { const f = mtof(60) * 1.001; const sq = saw(f, t) - saw(f, t - 0.25 / f); const env = Math.min(1, t / 0.003) * (0.5 + 0.5 * Math.exp(-t * 3.2)); return softclip(sq * 0.5 * env * 0.6); }),
    sqbass_1: (sr) => pcm(sr, 1.2, (t) => { const f = mtof(36); const sq = saw(f, t) - saw(f, t - 0.5 / f); const env = Math.min(1, t / 0.003) * (0.45 + 0.55 * Math.exp(-t * 2.4)); return softclip(sq * 0.5 * env * 0.8); }),
    // chip drums: short noise burst kick/snare/hat (1-bit feel)
    ckick_1: (sr) => pcm(sr, 0.18, (t) => { const f = 120 * Math.exp(-t * 30) + 50; const env = Math.exp(-t * 12); return softclip((Math.sin(2 * Math.PI * f * t) + (t < 0.01 ? rndN(t) * 0.5 : 0)) * env); }),
    csnare_1: (sr) => pcm(sr, 0.14, (t) => { const n = (rndN(t) > 0 ? 1 : -1) * 0.7; const env = Math.exp(-t * 22); return softclip(n * env * 0.7); }),
    chat_1: (sr) => pcm(sr, 0.04, (t) => { const n = (rndN(t) > 0 ? 1 : -1); const env = Math.exp(-t * 80); return softclip(n * env * 0.4); })
  };
  // tiny DSP helpers (deterministic noise + naive osc/filters for sample baking)
  const _nrng = srng(20240614); const _ncache = [];
  function rndN(t) { const i = (t * 100000) | 0; if (_ncache[i] === undefined) _ncache[i] = _nrng() * 2 - 1; return _ncache[i]; }
  // band-limited sawtooth (PolyBLEP) — removes the aliasing that made the
  // naive saw harsh on higher chord/pad notes; _SR is set per bake in pcm().
  let _SR = 44100;
  function blep(p, dt) { if (p < dt) { p /= dt; return p + p - p * p - 1; } if (p > 1 - dt) { p = (p - 1) / dt; return p * p + p + p + 1; } return 0; }
  function saw(f, t) { const dt = Math.min(0.5, f / _SR); const p = (f * t) % 1; return (2 * p - 1) - blep(p, dt); }
  function tri(f, t) { const p = (f * t) % 1; return 4 * Math.abs(p - 0.5) - 1; }
  let _lpz = 0; function lp(x, a) { a = Math.min(0.6, a * _KT); _lpz += a * (x - _lpz); return _lpz; } // cutoff key-tracks the zone root
  let _hpz = 0; function hp(x) { const y = x - _hpz; _hpz = x; return y; }

  // ---- instrument manifests (CC0-ready) ----
  // Multi-zone (Phase 5 / R7): mz(baseRoot, roots, layers) bakes one native-
  // pitch sample per root so playback never resamples more than ±6 st.
  // baseRoot keeps the manifest's original written-pitch semantics (e.g. the
  // 'pad' manifest sounds an octave below written pitch — preserved via kt).
  const BASS_ROOTS = [24, 36, 48, 60], MEL_ROOTS = [36, 48, 60, 72, 84, 96];
  function mz(baseRoot, roots, layers) {
    return roots.map((r, i) => ({
      lo: i === 0 ? 0 : (roots[i - 1] + r) / 2,
      hi: i === roots.length - 1 ? 127 : (r + roots[i + 1]) / 2 - 1,
      root: r, kt: Math.pow(2, (r - baseRoot) / 12), layers
    }));
  }
  // seamless sustain loop: equal-power crossfade the region before loop-end
  // into the material that follows loop-start, so wrap-around is click-free
  // even with detuned/beating partials.
  function xfadeLoop(data, sr, spec) {
    const s = Math.round(spec.start * sr), e = Math.round(spec.end * sr), n = Math.round((spec.fade || 0.25) * sr), len = e - s;
    for (let i = 0; i < n; i++) {
      const idx = e - n + i, src = idx - len;
      if (src < 0 || idx >= data.length) continue;
      const w = i / n;
      data[idx] = data[idx] * Math.cos(w * Math.PI / 2) + data[src] * Math.sin(w * Math.PI / 2);
    }
    return data;
  }
  const MANIFESTS = {
    ep: {
      id: 'ep', name: 'Lo-fi Electric Piano',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0/royalty-free samples; set zone.url' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 0.55, rr: ['ep_s1', 'ep_s2'] }, { velLo: 0.55, velHi: 1.01, rr: ['ep_h1', 'ep_h2'] }]), sampleSec: 1.7, decays: true,
      adsr: { a: 0.005, d: 0.25, s: 0.55, r: 0.18 }, pitchRandCents: 5
    },
    pad: {
      id: 'pad', name: 'Warm Pad',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 pad sample' },
      zones: mz(72, [48, 60, 72, 84], [{ velLo: 0, velHi: 1.01, rr: ['pad_1'] }]), sampleSec: 3.6, sustainLoop: { start: 0.9, end: 2.7, fade: 0.3 },
      adsr: { a: 0.4, d: 0.3, s: 0.85, r: 0.6 }, pitchRandCents: 4
    },
    bass: {
      id: 'bass', name: 'Soft Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 bass sample' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['bass_1', 'bass_2'] }]), sampleSec: 1.5, decays: true,
      adsr: { a: 0.006, d: 0.2, s: 0.6, r: 0.1 }, pitchRandCents: 3
    },
    kit: {
      id: 'kit', name: 'Lo-fi Drum Kit',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 drum one-shots' },
      drums: { kick: ['kick_1', 'kick_2'], snare: ['snare_1', 'snare_2'], hat: ['hat_1', 'hat_2', 'hat_3'], tom: ['tom_1'] },
      adsr: { a: 0.001, d: 0.05, s: 1, r: 0.02 }, pitchRandCents: 8
    },
    strings: {
      id: 'strings', name: 'Cinematic Strings',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 string ensemble samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 0.5, rr: ['str_s1', 'str_s2'] }, { velLo: 0.5, velHi: 1.01, rr: ['str_l1', 'str_l2'] }]), sampleSec: 3.8, sustainLoop: { start: 0.8, end: 3.0, fade: 0.3 },
      adsr: { a: 0.28, d: 0.4, s: 0.82, r: 0.55 }, pitchRandCents: 4
    },
    piano: {
      id: 'piano', name: 'Grand Piano',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 piano samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['pno_1', 'pno_2'] }]), sampleSec: 2.6, decays: true,
      adsr: { a: 0.004, d: 0.6, s: 0.35, r: 0.4 }, pitchRandCents: 3
    },
    subbass: {
      id: 'subbass', name: 'Sub / Low Strings',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 sub/contrabass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['sub_1'] }]), sampleSec: 3.4, sustainLoop: { start: 0.4, end: 2.7, fade: 0.3 },
      adsr: { a: 0.03, d: 0.3, s: 0.85, r: 0.35 }, pitchRandCents: 2
    },
    cinekit: {
      id: 'cinekit', name: 'Orchestral Percussion',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 cinematic percussion' },
      drums: { kick: ['cine_kick'], timp: ['timp_1', 'timp_2'], cymbal: ['cymbal_1'], tom: ['timp_1', 'timp_2'], snare: ['timp_2'], hat: ['cymbal_1'] },
      adsr: { a: 0.001, d: 0.1, s: 1, r: 0.05 }, pitchRandCents: 4
    },
    upright: {
      id: 'upright', family: 'bass', name: 'Upright Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 upright/double-bass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['ubass_1', 'ubass_2'] }]), sampleSec: 1.0, decays: true,
      adsr: { a: 0.004, d: 0.18, s: 0.5, r: 0.12 }, pitchRandCents: 3
    },
    jazzkit: {
      id: 'jazzkit', name: 'Jazz Brush Kit',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 jazz brush/ride one-shots' },
      drums: { kick: ['kick_2'], snare: ['brush_1', 'brush_2'], brush: ['brush_1', 'brush_2'], ride: ['ride_1', 'ride_2'], hat: ['ride_1', 'ride_2'], tom: ['tom_1'] },
      adsr: { a: 0.001, d: 0.06, s: 1, r: 0.03 }, pitchRandCents: 6
    },
    apad: {
      id: 'apad', family: 'pad', name: 'Ambient Evolving Pad',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 ambient pad/texture samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['apad_1', 'apad_2'] }]), sampleSec: 4.2, sustainLoop: { start: 1.2, end: 3.0, fade: 0.4 },
      adsr: { a: 0.7, d: 0.4, s: 0.9, r: 0.9 }, pitchRandCents: 4
    },
    bell: {
      id: 'bell', family: 'mallet', name: 'Soft Mallet / Bell',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 mallet/glockenspiel samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['bell_1', 'bell_2'] }]), sampleSec: 1.9, decays: true,
      adsr: { a: 0.005, d: 0.5, s: 0.3, r: 0.7 }, pitchRandCents: 3
    },
    adrone: {
      id: 'adrone', family: 'subbass', name: 'Ambient Sub Drone',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 drone/sub samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['adrone_1'] }]), sampleSec: 4.6, sustainLoop: { start: 0.9, end: 3.4, fade: 0.4 },
      adsr: { a: 0.6, d: 0.3, s: 0.9, r: 0.8 }, pitchRandCents: 2
    },
    ambientkit: {
      id: 'ambientkit', name: 'Ambient Soft Percussion',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 soft percussion / foley' },
      drums: { kick: ['kick_2'], shaker: ['shaker_1'], rim: ['arim_1'], hat: ['shaker_1'], snare: ['arim_1'], tom: ['tom_1'] },
      adsr: { a: 0.002, d: 0.08, s: 1, r: 0.04 }, pitchRandCents: 10
    },
    pluck: {
      id: 'pluck', family: 'synth', name: 'House Pluck / Stab',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 synth pluck samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['pluck_1', 'pluck_2'] }]), sampleSec: 0.6, decays: true,
      adsr: { a: 0.002, d: 0.15, s: 0.3, r: 0.1 }, pitchRandCents: 4
    },
    hbass: {
      id: 'hbass', family: 'bass', name: 'House Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 house bass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['hbass_1', 'hbass_2'] }]), sampleSec: 0.7, decays: true,
      adsr: { a: 0.003, d: 0.18, s: 0.4, r: 0.08 }, pitchRandCents: 3
    },
    housekit: {
      id: 'housekit', name: 'House Drum Machine',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 house drum one-shots' },
      drums: { kick: ['hkick_1'], ohat: ['ohat_1'], clap: ['clap_1'], hat: ['hat_1', 'hat_2'], snare: ['clap_1'], tom: ['tom_1'] },
      adsr: { a: 0.001, d: 0.06, s: 1, r: 0.03 }, pitchRandCents: 5
    },
    swlead: {
      id: 'swlead', family: 'synth', name: 'Synthwave Saw Lead',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 analog synth samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['swlead_1', 'swlead_2'] }]), sampleSec: 2.0, decays: true,
      adsr: { a: 0.008, d: 0.2, s: 0.6, r: 0.18 }, pitchRandCents: 5
    },
    swpad: {
      id: 'swpad', family: 'pad', name: 'Synthwave Pad',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 analog pad samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['swpad_1', 'swpad_2'] }]), sampleSec: 3.4, sustainLoop: { start: 0.9, end: 2.6, fade: 0.3 },
      adsr: { a: 0.3, d: 0.3, s: 0.85, r: 0.5 }, pitchRandCents: 4
    },
    swbass: {
      id: 'swbass', family: 'bass', name: 'Synthwave Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 synth bass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['swbass_1', 'swbass_2'] }]), sampleSec: 0.6, decays: true,
      adsr: { a: 0.004, d: 0.18, s: 0.5, r: 0.1 }, pitchRandCents: 3
    },
    swkit: {
      id: 'swkit', name: 'Synthwave Gated Drums',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 80s gated drums' },
      drums: { kick: ['swkick_1'], snare: ['swsnare_1'], clap: ['swsnare_1'], hat: ['hat_1', 'hat_2'], tom: ['swtom_1'] },
      adsr: { a: 0.001, d: 0.08, s: 1, r: 0.04 }, pitchRandCents: 5
    },
    sub808: {
      id: 'sub808', family: 'bass', name: '808 Sub Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 808 samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['sub808_1', 'sub808_2'] }]), sampleSec: 1.4, decays: true,
      adsr: { a: 0.003, d: 0.3, s: 0.7, r: 0.2 }, pitchRandCents: 2
    },
    tbell: {
      id: 'tbell', family: 'mallet', name: 'Trap Dark Bell',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 bell/pluck samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['tbell_1', 'tbell_2'] }]), sampleSec: 1.2, decays: true,
      adsr: { a: 0.003, d: 0.4, s: 0.3, r: 0.3 }, pitchRandCents: 4
    },
    trapkit: {
      id: 'trapkit', name: 'Trap Drum Kit',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 trap one-shots' },
      drums: { kick: ['tkick_1'], snare: ['tsnare_1', 'tsnare_2'], clap: ['tsnare_1'], hat: ['that_1', 'that_2'], tom: ['tom_1'] },
      adsr: { a: 0.001, d: 0.05, s: 1, r: 0.02 }, pitchRandCents: 6
    },
    reese: {
      id: 'reese', family: 'bass', name: 'DnB Reese Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 reese/neuro bass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['reese_1', 'reese_2'] }]), sampleSec: 1.6, decays: true,
      adsr: { a: 0.006, d: 0.2, s: 0.6, r: 0.12 }, pitchRandCents: 3
    },
    dsub: {
      id: 'dsub', family: 'subbass', name: 'DnB Sub',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 sub samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['dsub_1'] }]), sampleSec: 1.6, decays: true,
      adsr: { a: 0.004, d: 0.2, s: 0.7, r: 0.12 }, pitchRandCents: 2
    },
    dstab: {
      id: 'dstab', family: 'synth', name: 'DnB Stab',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 synth stab samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['dstab_1', 'dstab_2'] }]), sampleSec: 0.5, decays: true,
      adsr: { a: 0.002, d: 0.14, s: 0.3, r: 0.1 }, pitchRandCents: 4
    },
    dnbkit: {
      id: 'dnbkit', name: 'Drum & Bass Breakbeat',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 amen/breakbeat one-shots' },
      drums: { kick: ['bkick_1'], snare: ['bsnare_1', 'bsnare_2'], clap: ['bsnare_1'], hat: ['dhat_1', 'dhat_2'], tom: ['tom_1'] },
      adsr: { a: 0.001, d: 0.05, s: 1, r: 0.02 }, pitchRandCents: 6
    },
    nylon: {
      id: 'nylon', family: 'guitar', name: 'Nylon Guitar',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 nylon/classical guitar samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['nylon_1', 'nylon_2'] }]), sampleSec: 1.4, decays: true,
      adsr: { a: 0.005, d: 0.3, s: 0.35, r: 0.25 }, pitchRandCents: 4
    },
    bbass: {
      id: 'bbass', family: 'bass', name: 'Bossa Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 soft bass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['bbass_1', 'bbass_2'] }]), sampleSec: 0.9, decays: true,
      adsr: { a: 0.005, d: 0.2, s: 0.45, r: 0.12 }, pitchRandCents: 3
    },
    bossakit: {
      id: 'bossakit', name: 'Bossa Soft Kit',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 bossa percussion' },
      drums: { kick: ['kick_2'], rim: ['brim_1'], snare: ['brim_1'], hat: ['bossh_1'], shaker: ['bossh_1'], tom: ['tom_1'] },
      adsr: { a: 0.001, d: 0.06, s: 1, r: 0.03 }, pitchRandCents: 8
    },
    sqlead: {
      id: 'sqlead', family: 'synth', name: 'Chiptune Square Lead',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 chip/NES samples' },
      zones: mz(60, MEL_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['sqlead_1', 'sqlead_2'] }]), sampleSec: 1.6, sustainLoop: { start: 0.4, end: 1.4, fade: 0.12 },
      adsr: { a: 0.002, d: 0.12, s: 0.6, r: 0.05 }, pitchRandCents: 2
    },
    sqbass: {
      id: 'sqbass', family: 'bass', name: 'Chiptune Square Bass',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 chip bass samples' },
      zones: mz(36, BASS_ROOTS, [{ velLo: 0, velHi: 1.01, rr: ['sqbass_1'] }]), sampleSec: 1.2, sustainLoop: { start: 0.3, end: 1.0, fade: 0.1 },
      adsr: { a: 0.002, d: 0.1, s: 0.5, r: 0.04 }, pitchRandCents: 2
    },
    chipkit: {
      id: 'chipkit', name: 'Chiptune Kit',
      license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'replace with CC0 1-bit/chip drums' },
      drums: { kick: ['ckick_1'], snare: ['csnare_1'], clap: ['csnare_1'], hat: ['chat_1'], tom: ['ckick_1'] },
      adsr: { a: 0.001, d: 0.04, s: 1, r: 0.02 }, pitchRandCents: 4
    }
  };

  // resolve the set of sample ids referenced by a list of instrument ids
  function samplesForInsts(instIds) {
    const ids = new Set();
    (instIds || []).forEach((iid) => {
      const man = MANIFESTS[iid]; if (!man) return;
      if (man.zones) man.zones.forEach((z) => z.layers.forEach((l) => l.rr.forEach((s) => ids.add(s))));
      if (man.drums) Object.keys(man.drums).forEach((k) => man.drums[k].forEach((s) => ids.add(s)));
    });
    return ids;
  }

  // bake placeholder samples into buffers for a given (offline) context. Pass
  // the instrument ids actually used so we only synth what's needed. PCM is
  // deterministic + context-independent, so cache raw Float32Array per
  // (sample, zone-kt, sr). Multi-zone (Phase 5): each zone bakes its own
  // native-pitch copy (keyed sampleId@root); drums stay single (rate 1).
  const _pcmCache = {};
  function ensureBuffers(ctx, instIds, opts) {
    const sr = ctx.sampleRate;
    const ids = instIds || Object.keys(MANIFESTS);
    const buffers = {};
    const mkBuf = (data) => { const b = ctx.createBuffer(1, data.length, sr); b.copyToChannel(data, 0); return b; };
    const bake = (sid, kt, loopSpec) => {
      const key = sid + '@' + kt.toFixed(5) + '@' + sr + (loopSpec ? '@L' : '');
      let data = _pcmCache[key];
      if (!data) { _lpz = 0; _hpz = 0; _KT = kt; data = SAMPLES[sid](sr); _KT = 1; if (loopSpec) data = xfadeLoop(data, sr, loopSpec); _pcmCache[key] = data; }
      return data;
    };
    ids.forEach((iid) => {
      const man = MANIFESTS[iid]; if (!man) return;
      if (man.drums) Object.keys(man.drums).forEach((k) => man.drums[k].forEach((sid) => {
        if (!buffers[sid] && SAMPLES[sid]) buffers[sid] = mkBuf(bake(sid, 1, null));
      }));
      // node-synth handles this melodic instrument — skip baking its zones
      if (man.zones && opts && opts.nodeSynth === true && window.BGMSynthVoices && window.BGMSynthVoices.has(iid)) return;
      if (man.zones) man.zones.forEach((z) => z.layers.forEach((l) => l.rr.forEach((sid) => {
        const bk = sid + '@' + z.root;
        if (!buffers[bk] && SAMPLES[sid]) buffers[bk] = mkBuf(bake(sid, z.kt || 1, man.sustainLoop || null));
      })));
    });
    // Real multisample packs (lazy-loaded). Opt-in via opts.useRealSamples so
    // golden/tests (which never pass it) render the deterministic synth path
    // unchanged. Pack zones are baked into this ctx (resampled if needed).
    if (opts && opts.useRealSamples && window.BGMSamples) {
      const real = {};
      (instIds || []).forEach((iid) => {
        const pack = window.BGMSamples.packForInst(iid, true);
        if (!pack) return;
        if (pack.drums) {
          // real drum pack: one-shot AudioBuffer per drumType
          const drums = {};
          Object.keys(pack.drums).forEach((dt) => {
            const url = pack.drums[dt]; const b = window.BGMSamples.bufferForZone(ctx, url);
            if (b) drums[dt] = b;
          });
          if (Object.keys(drums).length) real[iid] = { drums: drums, adsr: pack.adsr };
          return;
        }
        const zones = [];
        pack.zones.forEach((z) => {
          const b = window.BGMSamples.bufferForZone(ctx, z.url);
          if (b) zones.push({ buf: b, root: z.root, lo: z.lo, hi: z.hi });
        });
        if (zones.length) real[iid] = { zones, adsr: pack.adsr, pitchRandCents: pack.pitchRandCents };
      });
      if (Object.keys(real).length) buffers._real = real;
    }
    return buffers;
  }

  function newState() { return { rr: {} }; }

  function pickRR(state, key, arr) {
    const i = (state.rr[key] || 0) % arr.length; state.rr[key] = (state.rr[key] || 0) + 1; return arr[i];
  }

  // schedule one note/hit into dest at tStart
  function playNote(ctx, buffers, instId, dest, opts, state, rng) {
    const man = MANIFESTS[instId]; if (!man) return;
    const r = rng || Math.random;
    const real = buffers._real && buffers._real[instId];
    // Phase 5b (R8): node-synth backend — melodic notes synthesize natively at
    // true pitch (real filters, duration-fitted ADSR) instead of resampling a
    // baked PCM zone. Real sample packs still take priority when loaded; the
    // baked path remains reachable (state.nodeSynth falsy) for A/B and legacy.
    if (!real && !man.drums && state.nodeSynth === true && window.BGMSynthVoices && window.BGMSynthVoices.has(instId)) {
      const hum = (r() * 2 - 1) * (man.pitchRandCents || 0);
      window.BGMSynthVoices.play(ctx, instId, dest, { midi: opts.midi, vel: opts.vel, tStart: opts.tStart, durSec: opts.durSec, cents: hum }, r);
      return;
    }
    let buf, rate = 1, adsr = man.adsr, pitchCents = man.pitchRandCents || 0;
    if (real && man.drums && real.drums) {
      // real drum pack: pick one-shot by drumType (no pitch shift); still draws
      // one RNG value below to match the synth path's pitch-rand draw.
      buf = real.drums[opts.drumType] || real.drums.kick || real.drums.snare;
      rate = 1; adsr = real.adsr || man.adsr; pitchCents = man.pitchRandCents || 0;
    } else if (real && !man.drums) {
      // real multisample path: pick zone by range, else nearest root; pitch-
      // shift from that zone's root. Same single RNG draw as the synth path.
      let z = real.zones.find((zz) => opts.midi >= zz.lo && opts.midi <= zz.hi);
      if (!z) { let bd = 1e9; z = real.zones[0]; for (const zz of real.zones) { const d = Math.abs(opts.midi - zz.root); if (d < bd) { bd = d; z = zz; } } }
      buf = z.buf; rate = Math.pow(2, (opts.midi - z.root) / 12);
      adsr = real.adsr || man.adsr; if (real.pitchRandCents != null) pitchCents = real.pitchRandCents;
    } else {
      let sampleId, isDrum = !!man.drums;
      if (isDrum) {
        const grp = man.drums[opts.drumType] || man.drums.kick;
        sampleId = pickRR(state, 'd_' + opts.drumType, grp);
        rate = 1;
        buf = buffers[sampleId];
      } else {
        // multi-zone: pick the zone covering this midi (contiguous 0..127, so
        // find always succeeds); resample from that zone's native-pitch bake.
        const z = man.zones.find((z) => opts.midi >= z.lo && opts.midi <= z.hi) || man.zones[0];
        const layer = z.layers.find((l) => opts.vel >= l.velLo && opts.vel < l.velHi) || z.layers[z.layers.length - 1];
        sampleId = pickRR(state, instId + '_' + z.root + '_' + layer.velLo, layer.rr);
        rate = Math.pow(2, (opts.midi - z.root) / 12);
        buf = buffers[sampleId + '@' + z.root] || buffers[sampleId];
      }
    }
    const cents = (r() * 2 - 1) * pitchCents;
    rate *= Math.pow(2, cents / 1200);
    if (!buf) return;

    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    // sustained instruments loop their steady-state region (crossfade-baked
    // seamless) so long notes can never outlast the sample; ADSR release
    // closes the note instead of the sample's baked tail.
    if (man.sustainLoop && !man.drums && !(real && real.drums)) {
      src.loop = true; src.loopStart = man.sustainLoop.start; src.loopEnd = man.sustainLoop.end;
    }
    const g = ctx.createGain();
    const a = adsr, t = opts.tStart, peak = opts.vel, dur = Math.max(0.04, opts.durSec);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a.a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * a.s), t + a.a + a.d);
    const relStart = Math.max(t + a.a + a.d, t + dur);
    g.gain.setValueAtTime(Math.max(0.0001, peak * a.s), relStart);
    g.gain.exponentialRampToValueAtTime(0.0001, relStart + a.r);
    src.connect(g).connect(dest);
    src.start(t);
    src.stop(relStart + a.r + 0.05);
  }

  function licenseReport() {
    const out = {}; for (const id in MANIFESTS) out[id] = MANIFESTS[id].license; return out;
  }

  window.BGMInstruments = { MANIFESTS, SAMPLES, ensureBuffers, samplesForInsts, playNote, newState, licenseReport };
})();
