/* ============================================================================
   BGM Studio v2 — Layer 5: RenderEngine + QAEngine
   Offline render of the full arrangement, seamless looping (exact-bar render +
   reverb-tail wrap + optional crossfade + seam test), stems, WAV + JSON export,
   and an AudioQAReport. Returns raw float channel data (ctx-independent).
   Exposes window.BGMRender and window.BGMQA.
   ========================================================================== */
(function () {
  'use strict';
  const PRE = 0.05;     // lead-in so envelopes don't start exactly at t=0
  const TAIL = 2.6;     // reverb/delay tail captured past the loop point

  async function renderBuffer(plan, events, kickTimes, target, useRealSamples, useNodeSynth, studio) {
    const sr = plan.sampleRate;
    const total = Math.ceil((PRE + plan.loopSec + TAIL) * sr);
    const octx = new OfflineAudioContext(2, total, sr);
    const mix = window.BGMMix.build(octx, plan, target, studio);
    const instIds = [...new Set(events.map((e) => e.inst))];
    const buffers = window.BGMInstruments.ensureBuffers(octx, instIds, { useRealSamples: !!useRealSamples, nodeSynth: useNodeSynth !== false });
    const state = window.BGMInstruments.newState();
    state.nodeSynth = useNodeSynth !== false;   // Phase 5b default ON; abtest passes false for the baked A/B arm
    const rng = window.BGMTheory.mulberry32(plan.seed + 24601);

    events.forEach((ev) => {
      const dest = mix.inputFor(ev.bus);
      window.BGMInstruments.playNote(octx, buffers, ev.inst, dest, {
        midi: ev.midi, vel: ev.vel, tStart: ev.tSec + PRE, durSec: ev.durSec, drumType: ev.drumType
      }, state, rng);
    });
    mix.applySidechain((kickTimes || []).map((t) => t + PRE));
    return octx.startRendering();
  }

  // crop to an exact loop with reverb-tail wrap + optional crossfade
  function makeLoop(buf, plan, opts) {
    const sr = plan.sampleRate;
    const start = Math.round(PRE * sr);
    const loopLen = Math.round(plan.loopSec * sr);
    const cf = Math.max(0, Math.round((opts && opts.crossfade || 0) * sr));
    const channels = [];
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const src = buf.getChannelData(c);
      const out = new Float32Array(loopLen);
      for (let i = 0; i < loopLen; i++) out[i] = src[start + i] || 0;
      // wrap reverb/delay tail spilling past the loop point back to the head
      for (let j = start + loopLen; j < src.length; j++) { const k = j - (start + loopLen); if (k < loopLen) out[k] += src[j]; }
      // optional equal-power crossfade across the seam (blends the post-loop
      // reverb continuation into the head; tail-wrap already covers most cases)
      if (cf > 0) {
        for (let i = 0; i < cf; i++) {
          const w = i / cf, a = Math.sqrt(w), b = Math.sqrt(1 - w);
          const contin = src[start + loopLen + i] || 0;
          out[i] = out[i] * a + contin * b;
        }
      }
      channels.push(out);
    }
    // final safety: tail-wrap + crossfade can sum above the limiter ceiling, so
    // normalize the assembled loop to ~-1 dBFS (master boosts/cuts; stems cut only)
    let peak = 0;
    for (const d of channels) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
    const target = 0.89;
    if (peak > 0) {
      const g = (opts && opts.normalize) ? target / peak : Math.min(1, target / peak);
      if (g !== 1) for (const d of channels) for (let i = 0; i < d.length; i++) d[i] *= g;
    }
    return { sr, length: loopLen, channels, loopSec: plan.loopSec };
  }

  async function render(plan, perf, opts) {
    opts = Object.assign({ crossfade: 0, normalize: true }, opts || {});
    const buf = await renderBuffer(plan, perf.events, perf.kickTimes, opts.target, opts.useRealSamples, opts.useNodeSynth, opts.studio);
    const loop = makeLoop(buf, plan, opts);
    // optional loudness normalization to the delivery target (ITU-R BS.1770).
    // Deterministic: pure measure → fixed-gain → true-peak guard. Off by default
    // so direct callers (golden/QA self-tests) keep byte-stable output; the app
    // opts in per export/preview.
    if (opts.loudnessNorm && opts.target) {
      const prof = window.BGMMixTargets.get(opts.target);
      // opts.lufsTarget / opts.tpMax override the profile when the user sets a
      // custom delivery loudness; otherwise fall back to the profile's values.
      const lufsT = (opts.lufsTarget != null) ? opts.lufsTarget : prof.lufs;
      const tpT = (opts.tpMax != null) ? opts.tpMax : prof.tpMax;
      loop.loudnessNorm = normalizeLoudness(loop.channels, loop.sr, lufsT, tpT);
    }
    const qa = window.BGMQA.analyze(loop, plan);
    return Object.assign(loop, { qa });
  }

  // per-bus stems (each rendered through the full mix → carries its own FX)
  async function renderStems(plan, perf, opts) {
    opts = Object.assign({ crossfade: 0, normalize: false }, opts || {});
    const stems = {};
    const busNames = ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus'];
    for (const bus of busNames) {
      const evs = perf.events.filter((e) => e.bus === bus);
      const kt = bus === 'DrumBus' ? perf.kickTimes : [];
      const buf = await renderBuffer(plan, evs, kt, opts.target, opts.useRealSamples, opts.useNodeSynth);
      stems[bus] = makeLoop(buf, plan, opts);
    }
    return stems;
  }

  // ---- WAV encode from float channels ----
  // opts.loop = { start, end } in sample frames (end exclusive) adds a 'smpl' chunk with one
  // forward loop, which game audio tools and samplers (Wwise, FMOD, Kontakt…) read as loop points.
  function encodeWav(channels, sr, opts) {
    const n = channels.length, len = channels[0].length;
    const lp = opts && opts.loop;
    const loop = lp && Number.isFinite(lp.start) && Number.isFinite(lp.end)
      ? { start: Math.max(0, Math.min(len - 1, Math.round(lp.start))), end: Math.max(0, Math.min(len, Math.round(lp.end))) } : null;
    const smpl = loop && loop.end - loop.start >= 2 ? 8 + 60 : 0;
    const dataBytes = len * n * 2;
    const ab = new ArrayBuffer(44 + dataBytes + smpl), dv = new DataView(ab);
    let p = 0; const w = (s) => { for (let i = 0; i < s.length; i++) dv.setUint8(p++, s.charCodeAt(i)); };
    const u32 = (v) => { dv.setUint32(p, v, true); p += 4; }, u16 = (v) => { dv.setUint16(p, v, true); p += 2; };
    w('RIFF'); u32(36 + dataBytes + smpl); w('WAVE'); w('fmt '); u32(16); u16(1); u16(n); u32(sr); u32(sr * n * 2); u16(n * 2); u16(16); w('data'); u32(dataBytes);
    for (let i = 0; i < len; i++) for (let c = 0; c < n; c++) { let s = Math.max(-1, Math.min(1, channels[c][i])); dv.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7FFF, true); p += 2; }
    if (smpl) {
      w('smpl'); u32(60);
      u32(0); u32(0); u32(Math.round(1e9 / sr)); u32(60); u32(0); u32(0); u32(0);   // maker, product, sample period (ns), unity note, fraction, SMPTE
      u32(1); u32(0);                                                                // one loop, no extra data
      u32(0); u32(0); u32(loop.start); u32(loop.end - 1); u32(0); u32(0);           // id, forward, first and last frame (inclusive), fraction, endless
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  // Reads the first loop of a WAV's 'smpl' chunk (for the self-test), or null.
  function readWavLoop(buffer) {
    const dv = new DataView(buffer);
    for (let p = 12; p + 8 <= dv.byteLength;) {
      const id = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3)), size = dv.getUint32(p + 4, true);
      if (id === 'smpl' && size >= 60 && dv.getUint32(p + 8 + 28, true) >= 1) {
        return { start: dv.getUint32(p + 8 + 44, true), end: dv.getUint32(p + 8 + 48, true) + 1, riffSize: dv.getUint32(4, true) };
      }
      p += 8 + size + (size & 1);
    }
    return null;
  }

  // ---- MIDI-like JSON event export ----
  function exportJSON(plan, perf, qa) {
    const data = {
      format: 'bgm-studio-events/1',
      meta: { engine: 'BGM Studio v2', seed: plan.seed, preset: plan.preset, style: plan.style },
      song: { bpm: plan.bpm, beatsPerBar: plan.beatsPerBar, key: plan.key, scale: plan.scaleName, bars: plan.bars, loopSec: plan.loopSec },
      arrangement: plan.sections,
      chords: plan.prog,
      license: { engineOutput: 'royalty-free', samples: window.BGMInstruments.licenseReport(), note: plan.license.note },
      qa: qa || null,
      events: perf.events.map((e) => ({
        t: +e.tSec.toFixed(4), dur: +e.durSec.toFixed(4), midi: e.midi || null,
        drum: e.drumType || null, vel: +e.vel.toFixed(3), inst: e.inst, bus: e.bus, section: e.section
      }))
    };
    return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  }

  window.BGMRender = { render, renderStems, encodeWav, readWavLoop, exportJSON, PRE, TAIL };

  // ---- loudness normalization to a target LUFS, guarded by a true-peak ceiling.
  // Measures integrated LUFS, computes the makeup gain to hit `targetLufs`
  // (clamped to ±14 dB so a near-silent buffer can't be slammed to the ceiling),
  // applies it in place, then if the resulting 4× true-peak exceeds `tpMaxDb`
  // pulls the whole thing down so it sits exactly on the ceiling. Pure + fixed:
  // identical input → identical output. Returns the applied metrics for the UI.
  function normalizeLoudness(channels, sr, targetLufs, tpMaxDb) {
    if (targetLufs == null) return null;
    const before = +integratedLUFS(channels, sr).toFixed(2);
    if (!isFinite(before)) return { targetLufs, gainDb: 0, lufs: before, truePeakDbfs: truePeakDb(channels) };
    let gainDb = targetLufs - before;
    gainDb = Math.max(-14, Math.min(14, gainDb));
    let g = Math.pow(10, gainDb / 20);
    // apply makeup gain
    for (const d of channels) for (let i = 0; i < d.length; i++) d[i] *= g;
    // true-peak guard: never let the normalized signal exceed the ceiling
    if (tpMaxDb != null) {
      const tp = truePeakDb(channels);
      if (isFinite(tp) && tp > tpMaxDb) {
        const cut = Math.pow(10, (tpMaxDb - tp) / 20);
        for (const d of channels) for (let i = 0; i < d.length; i++) d[i] *= cut;
        gainDb += (tpMaxDb - tp);
      }
    }
    return {
      targetLufs, gainDb: +gainDb.toFixed(2),
      lufs: +integratedLUFS(channels, sr).toFixed(2),
      truePeakDbfs: truePeakDb(channels)
    };
  }
  window.BGMRender.normalizeLoudness = normalizeLoudness;

  // ---- QAEngine ----
  // ---- ITU-R BS.1770 K-weighting + integrated LUFS, and 4× true-peak ----
  function kCoeffs(fs) {
    // Stage 1: high-shelf (+~4dB); Stage 2: high-pass. Recomputed for fs.
    const db = 3.999843853973347, f1 = 1681.974450955533, Q1 = 0.7071752369554196;
    const K1 = Math.tan(Math.PI * f1 / fs), Vh = Math.pow(10, db / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K1 / Q1 + K1 * K1;
    const s1 = { b0: (Vh + Vb * K1 / Q1 + K1 * K1) / a0, b1: 2 * (K1 * K1 - Vh) / a0, b2: (Vh - Vb * K1 / Q1 + K1 * K1) / a0, a1: 2 * (K1 * K1 - 1) / a0, a2: (1 - K1 / Q1 + K1 * K1) / a0 };
    const f2 = 38.13547087602444, Q2 = 0.5003270373238773, K2 = Math.tan(Math.PI * f2 / fs);
    const a0b = 1 + K2 / Q2 + K2 * K2;
    const s2 = { b0: 1 / a0b * 1, b1: -2 / a0b, b2: 1 / a0b, a1: 2 * (K2 * K2 - 1) / a0b, a2: (1 - K2 / Q2 + K2 * K2) / a0b };
    return [s1, s2];
  }
  function biquad(x, c) {
    const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const xn = x[i]; const yn = c.b0 * xn + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2; x2 = x1; x1 = xn; y2 = y1; y1 = yn; y[i] = yn; }
    return y;
  }
  function kWeight(ch, sr) {
    const [s1, s2] = kCoeffs(sr);
    return ch.map((d) => biquad(biquad(d, s1), s2));
  }
  function integratedLUFS(ch, sr) { return integratedFromK(kWeight(ch, sr), sr); }
  function integratedFromK(kch, sr) {
    const block = Math.round(0.4 * sr), step = Math.round(0.1 * sr);
    const n = kch[0].length; const zs = [];
    for (let start = 0; start + block <= n; start += step) {
      let z = 0;
      for (let c = 0; c < kch.length; c++) { let s = 0; const d = kch[c]; for (let i = start; i < start + block; i++) s += d[i] * d[i]; z += s / block; }
      zs.push(z);
    }
    if (!zs.length) return -Infinity;
    const lk = (z) => -0.691 + 10 * Math.log10(z + 1e-12);
    // absolute gate -70 LUFS
    let g1 = zs.filter((z) => lk(z) > -70);
    if (!g1.length) return -Infinity;
    const mean1 = g1.reduce((a, b) => a + b, 0) / g1.length;
    // relative gate: -10 LU below ungated mean
    const relThresh = lk(mean1) - 10;
    const g2 = g1.filter((z) => lk(z) > relThresh);
    const meanZ = (g2.length ? g2 : g1).reduce((a, b) => a + b, 0) / (g2.length || g1.length);
    return -0.691 + 10 * Math.log10(meanZ + 1e-12);
  }
  // ---- EBU Tech 3342 loudness range (LRA) from short-term (3 s) loudness ----
  // Short-term blocks are 3 s long, hopped every 0.1 s, summed over channels
  // from K-weighted mean squares (prefix sums keep it linear in length). LRA is
  // the spread between the 10th and 95th percentile of the gated blocks: an
  // absolute gate at -70 LUFS, then a relative gate 20 LU below the energy mean
  // of what is left. Returns null when the buffer is shorter than one block.
  function loudnessRangeFromK(kch, sr) {
    const n = kch[0].length, block = Math.round(3 * sr), step = Math.round(0.1 * sr);
    if (n < block) return null;
    const pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) { let e = 0; for (let c = 0; c < kch.length; c++) e += kch[c][i] * kch[c][i]; pre[i + 1] = pre[i] + e; }
    const zs = [];
    for (let start = 0; start + block <= n; start += step) zs.push((pre[start + block] - pre[start]) / block);
    const lk = (z) => -0.691 + 10 * Math.log10(z + 1e-12);
    const shortTermMax = +Math.max.apply(null, zs.map(lk)).toFixed(2);
    const g1 = zs.filter((z) => lk(z) > -70);
    if (!g1.length) return { lra: 0, shortTermMax };
    const rel = lk(g1.reduce((a, b) => a + b, 0) / g1.length) - 20;
    const vals = g1.filter((z) => lk(z) > rel).map(lk).sort((a, b) => a - b);
    const pct = (p) => { const x = (vals.length - 1) * p, lo = Math.floor(x), hi = Math.ceil(x); return vals[lo] + (vals[hi] - vals[lo]) * (x - lo); };
    return { lra: +Math.max(0, pct(0.95) - pct(0.10)).toFixed(2), shortTermMax };
  }
  function truePeakDb(ch) {
    // 4× cubic-oversample peak estimate (inter-sample peak)
    let tp = 0;
    for (let c = 0; c < ch.length; c++) {
      const d = ch[c], n = d.length;
      for (let i = 0; i < n - 1; i++) {
        const p0 = d[i - 1 < 0 ? 0 : i - 1], p1 = d[i], p2 = d[i + 1], p3 = d[i + 2 >= n ? n - 1 : i + 2];
        for (let k = 1; k < 4; k++) {
          const u = k / 4, u2 = u * u, u3 = u2 * u;
          const v = 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
          const a = Math.abs(v); if (a > tp) tp = a;
        }
        if (Math.abs(p1) > tp) tp = Math.abs(p1);
      }
    }
    return tp > 0 ? +(20 * Math.log10(tp)).toFixed(2) : -Infinity;
  }

  function analyze(loop, plan) {
    const ch = loop.channels, sr = loop.sr, len = loop.length;
    let peak = 0, clip = 0, sum = 0, sumSq = 0, count = 0;
    for (let c = 0; c < ch.length; c++) {
      const d = ch[c];
      for (let i = 0; i < len; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a >= 0.999) clip++; sum += d[i]; sumSq += d[i] * d[i]; count++; }
    }
    const peakDbfs = peak > 0 ? +(20 * Math.log10(peak)).toFixed(2) : -Infinity;
    const rms = Math.sqrt(sumSq / count);
    const rmsDbfs = rms > 0 ? +(20 * Math.log10(rms)).toFixed(2) : -Infinity;
    const dcOffset = +(sum / count).toFixed(5);

    // loop seam score: boundary discontinuity (click risk) vs the signal's
    // typical sample-to-sample step. 1 = perfectly continuous loop point.
    let jump = 0, step = 0; const sn = Math.min(len, 4000);
    for (let c = 0; c < ch.length; c++) {
      const d = ch[c];
      jump += Math.abs(d[0] - d[len - 1]);
      for (let i = 1; i < sn; i++) step += Math.abs(d[i] - d[i - 1]);
    }
    jump /= ch.length; const avgStep = step / (ch.length * (sn - 1)) + 1e-6;
    const seamScore = +Math.max(0, 1 - Math.min(1, jump / (avgStep * 12))).toFixed(3);

    const warnings = [];
    if (peakDbfs > -0.1) warnings.push('peak near 0 dBFS — risk of inter-sample clipping');
    if (clip > 0) warnings.push(clip + ' clipped samples');
    if (Math.abs(dcOffset) > 0.01) warnings.push('DC offset ' + dcOffset);
    if (seamScore < 0.7) warnings.push('loop seam may be audible (score ' + seamScore + ')');
    if (rmsDbfs < -30) warnings.push('mix is quiet (RMS ' + rmsDbfs + ' dBFS)');

    // ITU-R BS.1770 integrated loudness + true peak
    const kch = kWeight(ch, sr);
    const lufs = +integratedFromK(kch, sr).toFixed(2);
    const range = loudnessRangeFromK(kch, sr);
    const truePeak = truePeakDb(ch);
    if (truePeak > -1.0) warnings.push('true-peak ' + truePeak + ' dBTP — may clip on lossy codecs / DAC');

    return {
      durationSec: +(len / sr).toFixed(3), sampleRate: sr, channels: ch.length,
      peakDbfs, rmsDbfs, clippingSamples: clip, dcOffset, loopSeamScore: seamScore,
      lufs, truePeakDbfs: truePeak,
      lra: range ? range.lra : null, shortTermMaxLufs: range ? range.shortTermMax : null,
      warnings, pass: clip === 0 && peakDbfs <= -0.1 && seamScore >= 0.6
    };
  }

  window.BGMQA = { analyze, loudnessRange: (ch, sr) => loudnessRangeFromK(kWeight(ch, sr), sr) };
})();
