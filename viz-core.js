/* ============================================================================
   BGM Studio — Visualization framework (shared core)
   READ-ONLY relative to music generation. Nothing here calls into SongPlan /
   Composition / Performance / Mix / Render / QA write paths or uses unseeded
   randomness that could affect output. It only *reads* already-produced data:
     · Live   → BGM_ACTIVE.analyser (realtime)
     · Studio → BGMStudio.last (symbolic) + BGMStudio.lastRender (offline buffer)
   Exposes window.BGMViz = { MODES, GROUPS, providers, buildState, renderers,
                             math, modesFor }.
   Studio renderers live in viz-studio.js and also attach to BGMViz.renderers.
   ========================================================================== */
(function () {
  'use strict';

  // ---- mode registry ----------------------------------------------------
  // group order is the tab order; defaultFor picks the engine's initial mode.
  const MODES = [
    // Live · basic
    { id: 'spectrum_bars', group: 'basic', engines: ['live', 'studio'], data: ['frequencyData'], defaultFor: ['live'], live: true },
    { id: 'energy_pulse', group: 'basic', engines: ['live'], data: ['timeDomainData'], live: true },
    { id: 'mini_waveform', group: 'basic', engines: ['live'], data: ['timeDomainData'], live: true },
    // Live · rhythm
    { id: 'beat_grid', group: 'rhythm', engines: ['live'], data: ['bpm'], live: true },
    { id: 'basic_meter', group: 'rhythm', engines: ['live', 'studio'], data: ['timeDomainData'], live: true },
    { id: 'oscilloscope', group: 'rhythm', engines: ['live'], data: ['timeDomainData'], live: true },
    // Live · remix (only when an imported source exists)
    { id: 'remix_slices', group: 'remix', engines: ['live'], data: ['remix'], live: true },
    { id: 'input_vs_output', group: 'remix', engines: ['live'], data: ['remix'], live: true },
    // Studio · basic monitor (backward-compatible base modes, studio-only group)
    { id: 'spectrum_bars', group: 'basic_monitor', engines: ['studio'], data: ['frequencyData'], live: true },
    { id: 'energy_pulse', group: 'basic_monitor', engines: ['studio'], data: ['timeDomainData'], live: true },
    { id: 'mini_waveform', group: 'basic_monitor', engines: ['studio'], data: ['timeDomainData'], live: true },
    { id: 'oscilloscope', group: 'basic_monitor', engines: ['studio'], data: ['timeDomainData'], live: true },
    { id: 'basic_meter', group: 'basic_monitor', engines: ['studio'], data: ['timeDomainData'], live: true },
    // Studio · overview
    { id: 'arrangement_view', group: 'overview', engines: ['studio'], data: ['sections'], defaultFor: ['studio'] },
    { id: 'waveform_timeline', group: 'overview', engines: ['studio'], data: ['waveformOverview'] },
    { id: 'quality_dashboard', group: 'overview', engines: ['studio'], data: ['audioQA', 'musicQA'] },
    // Studio · composition
    { id: 'piano_roll', group: 'composition', engines: ['studio'], data: ['events'] },
    { id: 'motif_map', group: 'composition', engines: ['studio'], data: ['events'] },
    { id: 'chord_timeline', group: 'composition', engines: ['studio'], data: ['chords'] },
    // Studio · mix
    { id: 'stem_activity', group: 'mix', engines: ['studio'], data: ['events'] },
    { id: 'fft_spectrum', group: 'mix', engines: ['studio'], data: ['frequencyData', 'waveformOverview'], live: true },
    { id: 'loudness_meter', group: 'mix', engines: ['studio'], data: ['waveformOverview'] },
    { id: 'vectorscope', group: 'mix', engines: ['studio'], data: ['stereo'] },
    { id: 'phase_correlation', group: 'mix', engines: ['studio'], data: ['stereo'] },
    { id: 'spectrogram', group: 'mix', engines: ['studio'], data: ['waveformOverview'], heavy: true },
    // Studio · delivery
    { id: 'loop_seam_inspector', group: 'delivery', engines: ['studio'], data: ['waveformOverview'] },
    // Studio · reference (only when a reference profile exists)
    { id: 'reference_compare', group: 'reference', engines: ['studio'], data: ['referenceProfile'] }
  ];
  const LIVE_GROUPS = ['basic', 'rhythm', 'remix'];
  const STUDIO_GROUPS = ['basic_monitor', 'overview', 'composition', 'mix', 'delivery', 'reference'];

  function modesFor(engine, avail) {
    avail = avail || {};
    return MODES.filter((m) => {
      if (m.engines.indexOf(engine) < 0) return false;
      if (m.group === 'remix' && !avail.remix) return false;
      if (m.group === 'reference' && !avail.referenceProfile) return false;
      return true;
    });
  }

  // ---- math helpers -----------------------------------------------------
  // log-spaced frequency bands from a byte FFT (0..255)
  function logBands(freq, sr, nBands, fMin, fMax) {
    fMin = fMin || 30; fMax = fMax || Math.min(20000, sr / 2);
    const N = freq.length, nyq = sr / 2, out = new Float32Array(nBands);
    for (let b = 0; b < nBands; b++) {
      const f0 = fMin * Math.pow(fMax / fMin, b / nBands);
      const f1 = fMin * Math.pow(fMax / fMin, (b + 1) / nBands);
      let i0 = Math.max(0, Math.floor(f0 / nyq * N)), i1 = Math.min(N - 1, Math.ceil(f1 / nyq * N));
      if (i1 < i0) i1 = i0;
      let m = 0; for (let i = i0; i <= i1; i++) m = Math.max(m, freq[i]);
      out[b] = m / 255;
    }
    return out;
  }
  const BANDS = [['sub', 20, 60], ['bass', 60, 250], ['lowMid', 250, 500], ['mid', 500, 2000], ['presence', 2000, 6000], ['air', 6000, 20000]];
  function broadBands(freq, sr) {
    const N = freq.length, nyq = sr / 2, out = {};
    BANDS.forEach(([name, lo, hi]) => {
      let i0 = Math.max(0, Math.floor(lo / nyq * N)), i1 = Math.min(N - 1, Math.ceil(hi / nyq * N));
      let s = 0, c = 0; for (let i = i0; i <= i1; i++) { s += freq[i]; c++; }
      out[name] = c ? (s / c) / 255 : 0;
    });
    return out;
  }
  function peakRmsFromTime(time) { // Uint8 centered at 128
    let peak = 0, sq = 0; for (let i = 0; i < time.length; i++) { const v = (time[i] - 128) / 128; const a = Math.abs(v); if (a > peak) peak = a; sq += v * v; }
    return { peak, rms: Math.sqrt(sq / time.length) };
  }
  // downsample a Float32 channel to N min/max buckets for an overview
  function overview(ch, n) {
    const out = new Array(n), step = ch.length / n;
    for (let i = 0; i < n; i++) {
      let mn = 1, mx = -1; const a = Math.floor(i * step), b = Math.floor((i + 1) * step);
      for (let j = a; j < b; j++) { const v = ch[j]; if (v < mn) mn = v; if (v > mx) mx = v; }
      out[i] = [mn, mx];
    }
    return out;
  }
  // radix-2 Cooley–Tukey FFT (in-place), used for idle Studio spectra
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k, b = i + k + len / 2;
          const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
  }
  // magnitude spectrum (dB, normalized 0..1) of a window taken from a channel
  function spectrumOf(ch, start, size) {
    size = size || 2048; start = start || 0;
    const re = new Float32Array(size), im = new Float32Array(size);
    for (let i = 0; i < size; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)); re[i] = (ch[start + i] || 0) * w; }
    fft(re, im);
    const half = size / 2, mag = new Float32Array(half);
    for (let i = 0; i < half; i++) { const m = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / half; mag[i] = Math.max(0, (20 * Math.log10(m + 1e-7) + 70) / 70); }
    return mag;
  }
  function correlation(L, R, start, n) {
    start = start || 0; n = Math.min(n || L.length, L.length - start);
    let sll = 0, srr = 0, slr = 0;
    for (let i = 0; i < n; i++) { const l = L[start + i], r = R[start + i]; sll += l * l; srr += r * r; slr += l * r; }
    const d = Math.sqrt(sll * srr); return d > 1e-9 ? slr / d : 1;
  }

  // ---- analysis providers (each returns a partial AudioVisualState) -----
  const providers = {
    realtime(an) {
      an = an || (window.BGM_ACTIVE && window.BGM_ACTIVE.analyser);
      if (!an) return {};
      const freq = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(freq);
      const time = new Uint8Array(an.fftSize); an.getByteTimeDomainData(time);
      const pr = peakRmsFromTime(time);
      return { frequencyData: freq, timeDomainData: time, sampleRate: an.context.sampleRate, peak: pr.peak, rms: pr.rms };
    },
    renderedBuffer() {
      const r = window.BGMStudio && window.BGMStudio.lastRender;
      if (!r || !r.channels) return {};
      const L = r.channels[0], R = r.channels[1] || r.channels[0];
      let peak = 0, sq = 0; for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]); if (a > peak) peak = a; sq += L[i] * L[i]; }
      return {
        channels: r.channels, sampleRate: r.sr, durationSec: r.length / r.sr, loopSec: r.loopSec,
        waveformOverview: overview(L, 600), stereo: r.channels.length > 1,
        bufPeak: peak, bufRms: Math.sqrt(sq / L.length),
        audioQA: r.qa || null, loopSeamScore: r.qa ? r.qa.loopSeamScore : undefined,
        loudnessNorm: r.loudnessNorm || null,
        _Lraw: L, _Rraw: R
      };
    },
    symbolic() {
      const s = window.BGMStudio && window.BGMStudio.last;
      if (!s || !s.plan) return {};
      const plan = s.plan, perf = s.perf, comp = s.comp;
      const spb = 60 / plan.bpm, bpb = plan.beatsPerBar;
      const sections = (plan.sections || []).map((sec, i) => ({
        id: 'sec' + i, label: sec.name, startBeat: sec.startBar * bpb, endBeat: (sec.startBar + sec.bars) * bpb,
        startSec: sec.startBar * bpb * spb, endSec: (sec.startBar + sec.bars) * bpb * spb, bars: sec.bars, density: sec.energy, tension: sec.energy
      }));
      const chords = [];
      for (let bar = 0; bar < plan.bars; bar++) { const c = plan.prog[bar % plan.prog.length]; chords.push({ beat: bar * bpb, bar: bar, deg: c.d, seventh: !!c.s }); }
      const motifLen = comp && comp.motifA ? comp.motifA.length : 0;
      return {
        bpm: plan.bpm, beatsPerBar: bpb, styleLabel: (window.BGM_PRESETS[plan.preset] || {}).name || plan.preset,
        keyLabel: (plan.key ? plan.key.name : '') + ' ' + plan.scaleName, loopSec: plan.loopSec, bars: plan.bars,
        sections, chords, events: perf ? perf.events : [], kickTimes: perf ? perf.kickTimes : [],
        motifA: comp ? comp.motifA : null, transformsUsed: comp ? comp.transformsUsed : [], rootMidi: plan.rootMidi, scaleName: plan.scaleName
      };
    },
    // stem activity is derived from symbolic events per bus (real, not faked);
    // peak/rms per stem only when stems were actually rendered (extra.stems).
    stem(extra) {
      const s = window.BGMStudio && window.BGMStudio.last;
      if (!s || !s.perf) return { stems: null };
      const buses = ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus', 'FXBus'];
      const plan = s.plan, spb = 60 / plan.bpm, total = plan.loopSec, slots = 48;
      const stems = {};
      buses.forEach((bus) => {
        const act = new Float32Array(slots);
        s.perf.events.forEach((e) => { if (e.bus !== bus) return; const idx = Math.min(slots - 1, Math.floor((e.tSec / total) * slots)); act[idx] += e.vel; });
        let mx = 0; for (let i = 0; i < slots; i++) mx = Math.max(mx, act[i]);
        if (mx > 0) for (let i = 0; i < slots; i++) act[i] /= mx;
        const rendered = extra && extra.stems && extra.stems[bus];
        stems[bus] = { activity: Array.from(act), hasEvents: mx > 0, peakDbfs: rendered ? rendered.peakDbfs : undefined, rmsDbfs: rendered ? rendered.rmsDbfs : undefined };
      });
      return { stems };
    },
    reference(extra) {
      if (!extra || !extra.ref || !extra.ref.report) return {};
      return { referenceProfile: extra.ref.report, referenceName: extra.ref.name };
    },
    // Studio basic-monitor data when idle: a cached one-shot spectrum + time
    // window from the rendered buffer (so spectrum/waveform/meter still read
    // something without the Live analyser). Cached on lastRender to stay cheap.
    bufferMonitor() {
      const r = window.BGMStudio && window.BGMStudio.lastRender;
      if (!r || !r.channels) return {};
      if (!r._viz) {
        const L = r.channels[0], mid = Math.floor(L.length * 0.4);
        const mag = spectrumOf(L, mid, 2048);                 // 1024 bins, 0..1
        const freq = new Uint8Array(mag.length); for (let i = 0; i < mag.length; i++) freq[i] = Math.max(0, Math.min(255, mag[i] * 255)) | 0;
        const tlen = 2048, time = new Uint8Array(tlen); for (let i = 0; i < tlen; i++) time[i] = Math.max(0, Math.min(255, (L[mid + i] || 0) * 128 + 128)) | 0;
        const pr = peakRmsFromTime(time);
        r._viz = { frequencyData: freq, timeDomainData: time, sampleRate: r.sr, peak: pr.peak, rms: pr.rms, fromBuffer: true };
      }
      return r._viz;
    }
  };

  // ---- compose the normalized AudioVisualState --------------------------
  function buildState(engineType, extra) {
    extra = extra || {};
    if (engineType === 'live') {
      const eng = window.BGMEngine;
      const playing = !!(eng && eng.playing);
      const own = window.BGM_ACTIVE && window.BGM_ACTIVE.engine === 'live';
      const an = playing && own ? eng.analyser : null;     // Live uses its OWN analyser only
      const st = Object.assign({ engineType: 'live', isPlaying: playing, activeEngine: (window.BGM_ACTIVE || {}).engine || 'none' }, providers.realtime(an));
      st.bpm = extra.bpm; st.styleLabel = extra.styleLabel; st.loopSec = extra.loopSec;
      st.playbackPositionSec = playing && eng.comp ? eng.position() * (eng.comp.loopSec || 0) : 0;
      st.durationSec = eng && eng.comp ? eng.comp.loopSec : extra.loopSec;
      if (extra.remix) { st.remix = extra.remix; }      // { slices, peaks, name, mix, shift }
      st.warnings = spectrumWarnings(st);
      return st;
    }
    // studio
    const studio = window.BGMStudio;
    const playing = !!(studio && studio.playing);
    let st = Object.assign({ engineType: 'studio', isPlaying: playing, activeEngine: (window.BGM_ACTIVE || {}).engine || 'none' }, providers.symbolic(), providers.renderedBuffer(), providers.stem(extra), providers.reference(extra));
    if (playing && studio.analyser) Object.assign(st, providers.realtime(studio.analyser));   // Studio's OWN analyser while playing
    else Object.assign(st, providers.bufferMonitor());                                          // else fall back to rendered-buffer snapshot
    st.musicQA = extra.quality || (studio && studio.last && studio.last.quality) || null;
    if (!st.audioQA && extra.qa) st.audioQA = extra.qa;
    st.mixTarget = extra.mixTarget;
    st.playbackPositionSec = playing && studio.last ? studio.position() * (studio.last.plan.loopSec || 0) : 0;
    if (st.durationSec == null) st.durationSec = st.loopSec;   // stems-preview has no full render → use plan loop length so playheads still move
    st.previewMode = !!(studio && studio.previewMode);
    st.hasRender = !!(studio && studio.lastRender);
    st.warnings = (st.audioQA && st.audioQA.warnings ? st.audioQA.warnings.map((w) => ({ level: 'warning', message: w })) : [])
      .concat(st.musicQA && st.musicQA.warnings ? st.musicQA.warnings.map((w) => ({ level: 'info', message: w })) : []);
    return st;
  }

  // ---- VisualizerHealth: why a mode can or can't show meaningful data -----
  const _silence = { live: 0, studio: 0 };
  function health(engineType, modeId, S) {
    const mode = MODES.find((m) => m.id === modeId && m.engines.indexOf(engineType) >= 0) || MODES.find((m) => m.id === modeId);
    const active = (window.BGM_ACTIVE || {}).engine || 'none';
    const need = mode ? mode.data : [];
    const ctxSuspended = (() => {
      const e = engineType === 'live' ? window.BGMEngine : window.BGMStudio;
      const ctx = e && (e.ctx || e.playCtx); return ctx && ctx.state === 'suspended';
    })();
    const mk = (status, reason, hints, extra) => Object.assign({ status, sourceEngine: active, expectedEngine: engineType, reason, hints: hints || [] }, extra || {});

    if (!mode) return mk('unsupported', 'unknown mode', []);
    // data presence (symbolic / buffer / remix / reference)
    if (need.indexOf('remix') >= 0 && !S.remix) return mk('missing_data', 'no imported source', ['import an audio or video file to remix']);
    if (need.indexOf('referenceProfile') >= 0 && !S.referenceProfile) return mk('missing_data', 'no reference profile', ['import a reference track to compare']);
    if (need.indexOf('sections') >= 0 && (!S.sections || !S.sections.length)) return mk('missing_data', 'no song generated yet', ['press Play HQ or Record to generate']);
    if (need.indexOf('events') >= 0 && (!S.events || !S.events.length)) return mk('missing_data', 'no song generated yet', ['generate a Studio track first']);
    if (need.indexOf('chords') >= 0 && (!S.chords || !S.chords.length)) return mk('missing_data', 'no song generated yet', ['generate a Studio track first']);
    if (need.indexOf('stereo') >= 0 && !S.stereo) return mk(S.hasRender ? 'unsupported' : 'missing_data', S.hasRender ? 'mono signal' : 'needs a rendered Studio buffer', ['press Play HQ to render the loop']);
    if (need.indexOf('waveformOverview') >= 0 && !S.waveformOverview) return mk('missing_data', 'this mode needs a rendered Studio buffer', ['press Play HQ to render the loop']);

    // realtime-driven modes (spectrum/waveform/meter/energy/fft etc.)
    const realtimeMode = (need.indexOf('frequencyData') >= 0 || need.indexOf('timeDomainData') >= 0 || need.indexOf('bpm') >= 0);
    if (realtimeMode) {
      if (engineType === 'live') {
        if (!S.isPlaying) {
          if (active === 'studio') return mk('wrong_source', 'currently monitoring Studio, not Live', ['the global monitor is showing Studio', 'press Live Play to drive this view']);
          if (ctxSuspended) return mk('audio_suspended', 'AudioContext is suspended', ['press Play to start audio']);
          return mk('idle', 'Live engine is idle', ['press Play to hear and see Live output']);
        }
      } else { // studio
        const hasData = S.frequencyData || S.timeDomainData;
        if (!S.isPlaying && !hasData) return mk('missing_data', 'play or render the Studio track for live metering', ['press Play HQ']);
      }
      // signal-level checks when we DO have data
      const peak = S.peak != null ? S.peak : (S.bufPeak || 0), rms = S.rms != null ? S.rms : (S.bufRms || 0);
      if (S.isPlaying && (S.frequencyData || S.timeDomainData)) {
        if (peak < 0.002) { _silence[engineType] = (_silence[engineType] || 0) + 1; if (_silence[engineType] > 4) return mk('no_signal', 'no signal detected', ['check master volume', 'the source may be silent'], { signalPeakDbfs: -Infinity }); }
        else { _silence[engineType] = 0; }
        if (rms > 0 && rms < 0.01) return mk('too_quiet', 'signal too quiet for this mode', ['raise master volume'], { signalRmsDbfs: +(20 * Math.log10(rms)).toFixed(1) });
      }
    }
    return mk('ok', 'ok', []);
  }

  function spectrumWarnings(st) {
    if (!st.frequencyData || !st.isPlaying) return [];
    const b = broadBands(st.frequencyData, st.sampleRate || 44100), w = [];
    if (b.sub > 0.85) w.push({ level: 'warning', message: 'excessive sub' });
    if (b.lowMid > 0.8 && b.lowMid > b.mid + 0.15) w.push({ level: 'warning', message: 'muddy low-mid' });
    if (b.presence > 0.9) w.push({ level: 'warning', message: 'harsh presence' });
    if (b.air < 0.06 && (b.mid > 0.3)) w.push({ level: 'info', message: 'weak high-end' });
    return w;
  }

  window.BGMViz = { MODES, LIVE_GROUPS, STUDIO_GROUPS, modesFor, providers, buildState, health, renderers: {},
    math: { logBands, broadBands, peakRmsFromTime, overview, fft, spectrumOf, correlation, BANDS } };
})();
