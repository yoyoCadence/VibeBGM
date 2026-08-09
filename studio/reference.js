/* ============================================================================
   BGM Studio v3 — ReferenceProfile Analyzer
   Imports a reference audio file and extracts ONLY descriptive curves —
   tempo, energy, spectral balance, density, stereo width, drum/bass activity.
   It deliberately does NOT extract or store melody, chords, or any identifiable
   musical material (no pitch detection, no note events). Privacy-by-design.
   Exposes window.BGMReference.
   ========================================================================== */
(function () {
  'use strict';
  const SEG = 32;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  function corr(a, b) { const n = Math.min(a.length, b.length); if (n < 2) return 0; const ma = mean(a.slice(0, n)), mb = mean(b.slice(0, n)); let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return num / Math.sqrt(da * db || 1); }
  function onepole(data, coef) { const o = new Float32Array(data.length); let z = 0; for (let i = 0; i < data.length; i++) { z += coef * (data[i] - z); o[i] = z; } return o; }

  // build descriptive curves from raw channels — NO pitch / note / chord data
  function profileFromChannels(channels, sr, knownBpm) {
    const L = channels[0], R = channels[1] || channels[0];
    const n = L.length, mono = new Float32Array(n);
    for (let i = 0; i < n; i++) mono[i] = (L[i] + R[i]) * 0.5;

    // band split (one-pole approximations)
    const low = onepole(mono, Math.min(1, 200 / (sr / 2)));
    const lowMid = onepole(mono, Math.min(1, 2000 / (sr / 2)));
    let lowE = 0, midE = 0, highE = 0;
    for (let i = 0; i < n; i++) { const lo = low[i], mi = lowMid[i] - low[i], hi = mono[i] - lowMid[i]; lowE += lo * lo; midE += mi * mi; highE += hi * hi; }
    const tot = lowE + midE + highE + 1e-9;
    const spectralBalance = { low: +(lowE / tot).toFixed(3), mid: +(midE / tot).toFixed(3), high: +(highE / tot).toFixed(3) };

    const seg = Math.floor(n / SEG);
    const energyCurve = [], bassActivityCurve = [], drumActivityCurve = [], stereoWidthCurve = [], densityCurve = [];
    for (let s = 0; s < SEG; s++) {
      let e = 0, be = 0, side = 0, midd = 0, hiTrans = 0, prevHi = 0, onsets = 0, prevE = 0;
      const i0 = s * seg, i1 = i0 + seg;
      for (let i = i0; i < i1 && i < n; i++) {
        e += mono[i] * mono[i]; be += low[i] * low[i];
        const hi = mono[i] - lowMid[i]; hiTrans += hi * hi;
        const sd = (L[i] - R[i]) * 0.5, md = (L[i] + R[i]) * 0.5; side += sd * sd; midd += md * md;
        const env = Math.abs(hi); if (env - prevHi > 0.04) onsets++; prevHi = env;
      }
      energyCurve.push(Math.sqrt(e / seg));
      bassActivityCurve.push(Math.sqrt(be / seg));
      drumActivityCurve.push(Math.sqrt(hiTrans / seg));
      stereoWidthCurve.push(+(Math.sqrt(side / seg) / (Math.sqrt(midd / seg) + 1e-6)).toFixed(3));
      densityCurve.push(onsets);
    }
    const norm = (a) => { const m = Math.max.apply(null, a) || 1; return a.map((x) => +(x / m).toFixed(3)); };

    return {
      schema: 'reference-profile/1', containsMusicalMaterial: false,
      durationSec: +(n / sr).toFixed(2), sampleRate: sr, channels: channels.length,
      bpm: knownBpm != null ? knownBpm : estimateBpm(mono, sr),
      energyCurve: norm(energyCurve), bassActivityCurve: norm(bassActivityCurve),
      drumActivityCurve: norm(drumActivityCurve), densityCurve: norm(densityCurve),
      stereoWidthCurve, spectralBalance
    };
  }

  function estimateBpm(mono, sr) {
    const hop = Math.floor(sr * 0.0116) || 512; const env = [];
    for (let i = 0; i + hop < mono.length; i += hop) { let e = 0; for (let j = i; j < i + hop; j++) e += mono[j] * mono[j]; env.push(Math.sqrt(e / hop)); }
    const flux = []; for (let i = 1; i < env.length; i++) flux.push(Math.max(0, env[i] - env[i - 1]));
    const fps = sr / hop; let best = 90, bestV = -1;
    for (let bpm = 60; bpm <= 180; bpm++) {
      const lag = Math.round(fps * 60 / bpm); if (lag < 1 || lag >= flux.length) continue;
      let v = 0; for (let i = 0; i + lag < flux.length; i++) v += flux[i] * flux[i + lag];
      if (v > bestV) { bestV = v; best = bpm; }
    }
    return best;
  }

  async function analyzeFile(file) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const ab = await file.arrayBuffer();
    const buf = await ctx.decodeAudioData(ab.slice(0));
    const cap = Math.min(buf.length, buf.sampleRate * 40); // analyze up to 40s
    const channels = []; for (let c = 0; c < buf.numberOfChannels; c++) channels.push(buf.getChannelData(c).subarray(0, cap));
    const profile = profileFromChannels(channels, buf.sampleRate);
    profile.name = file.name;
    return profile;
  }

  function compare(ref, gen) {
    const resample = (a, m) => { const o = []; for (let i = 0; i < m; i++) o.push(a[Math.floor(i * a.length / m)] || 0); return o; };
    const N = SEG;
    // bpm match — tolerate half/double tempo
    const cands = [gen.bpm, gen.bpm * 2, gen.bpm / 2].map((g) => 1 - Math.min(1, Math.abs(ref.bpm - g) / ref.bpm));
    const bpmMatch = clamp01(Math.max.apply(null, cands));
    const energyCurveMatch = clamp01((corr(resample(ref.energyCurve, N), resample(gen.energyCurve, N)) + 1) / 2);
    const densityCurveMatch = clamp01((corr(resample(ref.densityCurve, N), resample(gen.densityCurve, N)) + 1) / 2);
    const sb = (k) => 1 - Math.abs(ref.spectralBalance[k] - gen.spectralBalance[k]);
    const spectralBalanceMatch = clamp01((sb('low') + sb('mid') + sb('high')) / 3);
    const stereoWidthMatch = clamp01(1 - Math.abs(mean(ref.stereoWidthCurve) - mean(gen.stereoWidthCurve)));
    const overallReferenceSimilarity = clamp01(0.25 * bpmMatch + 0.25 * energyCurveMatch + 0.2 * spectralBalanceMatch + 0.2 * densityCurveMatch + 0.1 * stereoWidthMatch);
    const r2 = (x) => Math.round(x * 100) / 100;
    return {
      bpmMatch: r2(bpmMatch), energyCurveMatch: r2(energyCurveMatch), spectralBalanceMatch: r2(spectralBalanceMatch),
      densityCurveMatch: r2(densityCurveMatch), stereoWidthMatch: r2(stereoWidthMatch),
      overallReferenceSimilarity: r2(overallReferenceSimilarity),
      refBpm: ref.bpm, genBpm: gen.bpm
    };
  }

  window.BGMReference = { analyzeFile, profileFromChannels, compare };
})();
