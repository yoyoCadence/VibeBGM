/* ============================================================================
   BGM Studio — Live visualization renderers (read-only canvas drawing)
   Each renderer: fn(ctx, W, H, S, env) where
     S   = AudioVisualState (from BGMViz.buildState)
     env = { acc, grid, muted, text, store (per-canvas persistent {}), now }
   Attaches to BGMViz.renderers[modeId]. DPR scaling handled by the host.
   ========================================================================== */
(function () {
  'use strict';
  const R = window.BGMViz.renderers;
  const M = window.BGMViz.math;
  const hex = (c, a) => { // accent hex + alpha
    const h = c.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };

  function placeholder(ctx, W, H, env, msg) {
    ctx.fillStyle = env.muted; ctx.font = '600 12px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(msg, W / 2, H / 2); ctx.textAlign = 'start';
  }

  // ---- spectrum_bars: log bands + smoothing + peak-hold + broad-band tags
  R.spectrum_bars = function (ctx, W, H, S, env) {
    if (!S.frequencyData) return placeholder(ctx, W, H, env, env.t('viz_need_play'));
    const bands = M.logBands(S.frequencyData, S.sampleRate || 44100, 56);
    const st = env.store; if (!st.sm || st.sm.length !== bands.length) { st.sm = new Float32Array(bands.length); st.pk = new Float32Array(bands.length); }
    const bw = W / bands.length;
    for (let i = 0; i < bands.length; i++) {
      st.sm[i] += (bands[i] - st.sm[i]) * 0.35;                 // smoothing
      if (st.sm[i] >= st.pk[i]) st.pk[i] = st.sm[i]; else st.pk[i] = Math.max(st.sm[i], st.pk[i] - 0.012); // peak hold
      const h = Math.pow(st.sm[i], 0.9) * H * 0.86, x = i * bw;
      const g = ctx.createLinearGradient(0, H, 0, H - h); g.addColorStop(0, hex(env.acc, 0.15)); g.addColorStop(1, env.acc);
      ctx.fillStyle = g; ctx.fillRect(x + bw * 0.12, H - h, bw * 0.76, h);
      const py = H - Math.pow(st.pk[i], 0.9) * H * 0.86; ctx.fillStyle = hex(env.acc, 0.85); ctx.fillRect(x + bw * 0.12, py - 2, bw * 0.76, 2);
    }
    // broad-band footer labels
    const b = M.broadBands(S.frequencyData, S.sampleRate || 44100);
    ctx.font = '600 8.5px ui-monospace,monospace'; ctx.textAlign = 'center';
    ['sub', 'bass', 'lowMid', 'mid', 'presence', 'air'].forEach((k, i) => {
      const x = W * (i + 0.5) / 6; ctx.fillStyle = b[k] > 0.82 ? '#ffb020' : env.muted;
      ctx.fillText(k, x, H - 4);
    });
    ctx.textAlign = 'start';
  };

  // ---- energy_pulse: smooth pulsing blob from RMS
  R.energy_pulse = function (ctx, W, H, S, env) {
    const st = env.store; const target = S.isPlaying ? (S.rms || 0) : 0;
    st.e = (st.e || 0) + (target - (st.e || 0)) * 0.12;
    const cx = W / 2, cy = H / 2, base = Math.min(W, H) * 0.16, r = base + st.e * Math.min(W, H) * 0.5;
    for (let k = 3; k >= 1; k--) { ctx.beginPath(); ctx.arc(cx, cy, r * (1 + k * 0.32), 0, 7); ctx.fillStyle = hex(env.acc, 0.06 * k); ctx.fill(); }
    const wob = S.isPlaying ? Math.sin(env.now / 220) * base * 0.06 : 0;
    ctx.beginPath(); ctx.arc(cx, cy, r + wob, 0, 7); const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, hex(env.acc, 0.9)); g.addColorStop(1, hex(env.acc, 0.25)); ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = env.muted; ctx.font = '600 10px ui-monospace,monospace'; ctx.textAlign = 'center';
    ctx.fillText((S.styleLabel || '') + (S.bpm ? '  ·  ' + S.bpm + ' BPM' : '') + (S.loopSec ? '  ·  ' + Math.round(S.loopSec) + 's' : ''), cx, H - 8);
    ctx.textAlign = 'start';
  };

  // ---- mini_waveform: realtime time-domain line
  R.mini_waveform = function (ctx, W, H, S, env) {
    if (!S.timeDomainData) return placeholder(ctx, W, H, env, env.t('viz_need_play'));
    const d = S.timeDomainData, n = d.length; ctx.lineWidth = 2; ctx.strokeStyle = env.acc; ctx.beginPath();
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * W, y = H / 2 - ((d[i] - 128) / 128) * H * 0.42; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.strokeStyle = hex(env.acc, 0.18); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  };

  // ---- oscilloscope: zero-cross triggered, with grid
  R.oscilloscope = function (ctx, W, H, S, env) {
    if (!S.timeDomainData) return placeholder(ctx, W, H, env, env.t('viz_need_play'));
    ctx.strokeStyle = hex(env.acc, 0.12); ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const y = H * i / 4; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let i = 1; i < 6; i++) { const x = W * i / 6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    const d = S.timeDomainData, n = d.length; let trig = 0;
    for (let i = 1; i < n / 2; i++) { if (d[i - 1] < 128 && d[i] >= 128) { trig = i; break; } }
    ctx.strokeStyle = env.acc; ctx.lineWidth = 2; ctx.beginPath();
    const span = Math.floor(n / 2);
    for (let i = 0; i < span; i++) { const x = i / span * W, y = H / 2 - ((d[trig + i] - 128) / 128) * H * 0.42; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  };

  // ---- beat_grid: bar of beats with the current one lit (from position)
  R.beat_grid = function (ctx, W, H, S, env) {
    const bpb = 4, pos = S.durationSec ? (S.playbackPositionSec || 0) / S.durationSec : 0;
    const bpm = S.bpm || 0, totalBeats = bpm && S.durationSec ? Math.round(S.durationSec / (60 / bpm)) : bpb;
    const curBeat = S.isPlaying ? Math.floor(pos * totalBeats) % bpb : -1;
    const pad = 14, cell = (W - pad * 2) / bpb, cy = H / 2, sz = Math.min(cell * 0.6, H * 0.5);
    for (let i = 0; i < bpb; i++) {
      const x = pad + cell * (i + 0.5), on = i === curBeat;
      ctx.beginPath(); ctx.arc(x, cy, sz / 2 * (on ? 1.15 : 1), 0, 7);
      ctx.fillStyle = on ? env.acc : hex(env.acc, 0.16); ctx.fill();
      if (on) { ctx.shadowColor = env.acc; ctx.shadowBlur = 18; ctx.fill(); ctx.shadowBlur = 0; }
      ctx.fillStyle = on ? '#06120d' : env.muted; ctx.font = '700 12px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(i + 1, x, cy);
    }
    ctx.textAlign = 'start';
    ctx.fillStyle = env.muted; ctx.font = '600 10px ui-monospace,monospace';
    ctx.fillText((bpm ? bpm + ' BPM' : '') + (S.isPlaying ? '' : '  ·  ' + env.t('viz_idle_short')), pad, H - 8);
  };

  // ---- basic_meter: peak + rms bars (+ clip flag)
  R.basic_meter = function (ctx, W, H, S, env) {
    const peak = S.peak != null ? S.peak : (S.bufPeak || 0), rms = S.rms != null ? S.rms : (S.bufRms || 0);
    const rows = [['PEAK', peak, '#ff5d73'], ['RMS', rms, env.acc]];
    const pad = 16, lblW = 52, barH = 16, gap = 22, y0 = H / 2 - gap / 2;
    rows.forEach((r, i) => {
      const y = y0 + i * gap - barH / 2; ctx.fillStyle = env.muted; ctx.font = '700 11px ui-monospace,monospace'; ctx.textBaseline = 'middle';
      ctx.fillText(r[0], pad, y + barH / 2);
      const bx = pad + lblW, bw = W - bx - pad - 54;
      ctx.fillStyle = hex(env.acc, 0.1); ctx.fillRect(bx, y, bw, barH);
      ctx.fillStyle = r[2]; ctx.fillRect(bx, y, bw * Math.min(1, r[1]), barH);
      ctx.fillStyle = env.text; ctx.font = '600 11px ui-monospace,monospace';
      const db = r[1] > 0 ? (20 * Math.log10(r[1])).toFixed(1) + ' dB' : '-∞';
      ctx.fillText(db, bx + bw + 8, y + barH / 2);
    });
    if (peak >= 0.999) { ctx.fillStyle = '#ff5d73'; ctx.font = '700 11px ui-monospace,monospace'; ctx.fillText('● CLIP', pad, H - 10); }
  };

  // ---- remix_slices: imported-source slices + playhead
  R.remix_slices = function (ctx, W, H, S, env) {
    const rx = S.remix; if (!rx || !rx.peaks) return placeholder(ctx, W, H, env, env.t('viz_no_remix'));
    const pk = rx.peaks, n = pk.length, bw = W / n;
    for (let i = 0; i < n; i++) { const h = Math.max(2, pk[i] * H * 0.8); ctx.fillStyle = hex(env.acc, 0.5); ctx.fillRect(i * bw, (H - h) / 2, Math.max(1, bw * 0.7), h); }
    const slices = rx.slices || [];
    ctx.strokeStyle = hex(env.acc, 0.9); ctx.lineWidth = 1;
    if (rx.duration) slices.forEach((s) => { const x = (s.start / rx.duration) * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); });
    ctx.fillStyle = env.muted; ctx.font = '600 9.5px ui-monospace,monospace';
    ctx.fillText((rx.name || '') + '  ·  ' + slices.length + ' ' + env.t('viz_slices') + '  ·  mix ' + Math.round((rx.mix || 0) * 100) + '%', 6, H - 6);
  };

  // ---- input_vs_output: source (top) vs live output spectrum (bottom)
  R.input_vs_output = function (ctx, W, H, S, env) {
    const rx = S.remix; const midY = H / 2;
    ctx.strokeStyle = hex(env.acc, 0.15); ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(W, midY); ctx.stroke();
    ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace';
    ctx.fillText(env.t('viz_input'), 6, 12); ctx.fillText(env.t('viz_output'), 6, midY + 14);
    if (rx && rx.peaks) { const pk = rx.peaks, n = pk.length, bw = W / n; for (let i = 0; i < n; i++) { const h = pk[i] * (midY - 16); ctx.fillStyle = hex(env.acc, 0.4); ctx.fillRect(i * bw, midY - 14 - h, Math.max(1, bw * 0.7), h); } }
    else placeholder(ctx, W, midY, env, env.t('viz_no_remix'));
    if (S.frequencyData) { const bands = M.logBands(S.frequencyData, S.sampleRate || 44100, 48), bw = W / bands.length; for (let i = 0; i < bands.length; i++) { const h = bands[i] * (midY - 16); ctx.fillStyle = env.acc; ctx.fillRect(i * bw + bw * 0.12, midY + 16, bw * 0.76, h); } }
    else { ctx.fillStyle = env.muted; ctx.font = '600 11px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.fillText(env.t('viz_need_play'), W / 2, midY + (H - midY) / 2); ctx.textAlign = 'start'; }
  };

  // ---- idle_breath: gentle living waveform for the global monitor at rest
  R.idle_breath = function (ctx, W, H, S, env) {
    const t = env.now / 1000, mid = H / 2;
    const breathe = 0.5 + 0.5 * Math.sin(t * 0.7);              // slow in/out
    ctx.lineWidth = 2;
    for (let layer = 0; layer < 3; layer++) {
      const amp = (H * 0.13) * (0.4 + breathe * 0.8) * (1 - layer * 0.26);
      const ph = t * (0.6 + layer * 0.25), freq = 1.4 + layer * 0.7;
      ctx.strokeStyle = hex(env.acc, 0.5 - layer * 0.14); ctx.beginPath();
      for (let x = 0; x <= W; x += 5) {
        const u = x / W; const y = mid + Math.sin(u * Math.PI * freq + ph) * amp * Math.sin(u * Math.PI);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  };
  R.idle_breath.live = true;

  // ---- idle_orbit: concentric pulsing rings (calm radar)
  R.idle_orbit = function (ctx, W, H, S, env) {
    const t = env.now / 1000, cx = W / 2, cy = H / 2, maxR = Math.min(W, H) * 0.46;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const phase = (t * 0.32 + i / 4) % 1;
      const r = phase * maxR, a = (1 - phase) * 0.5;
      ctx.strokeStyle = hex(env.acc, a); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
    }
    const cr = 3 + (0.5 + 0.5 * Math.sin(t * 1.3)) * 3;
    ctx.fillStyle = hex(env.acc, 0.7); ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 7); ctx.fill();
  };
  R.idle_orbit.live = true;

  // ---- idle_aurora: soft drifting horizontal bands
  R.idle_aurora = function (ctx, W, H, S, env) {
    const t = env.now / 1000;
    for (let i = 0; i < 3; i++) {
      const yBase = H * (0.35 + i * 0.16);
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) {
        const u = x / W;
        const y = yBase + Math.sin(u * 3 + t * (0.5 + i * 0.3) + i) * H * 0.1 + Math.sin(u * 7 - t * 0.4) * H * 0.04;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath();
      const g = ctx.createLinearGradient(0, yBase - H * 0.2, 0, H);
      g.addColorStop(0, hex(env.acc, 0.18 - i * 0.04)); g.addColorStop(1, hex(env.acc, 0));
      ctx.fillStyle = g; ctx.fill();
    }
  };
  R.idle_aurora.live = true;

  // ---- idle_bars: gentle idling equalizer (sine-driven, not audio)
  R.idle_bars = function (ctx, W, H, S, env) {
    const t = env.now / 1000, n = 28, bw = W / n;
    for (let i = 0; i < n; i++) {
      const v = 0.18 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.1 + i * 0.5) * Math.sin(t * 0.6 + i), 2);
      const h = v * H * 0.8, x = i * bw;
      const g = ctx.createLinearGradient(0, H, 0, H - h);
      g.addColorStop(0, hex(env.acc, 0.12)); g.addColorStop(1, hex(env.acc, 0.7));
      ctx.fillStyle = g; ctx.fillRect(x + bw * 0.18, H - h, bw * 0.64, h);
    }
  };
  R.idle_bars.live = true;

  // realtime modes need continuous RAF; the rest can draw on demand
  R.spectrum_bars.live = R.energy_pulse.live = R.mini_waveform.live = R.oscilloscope.live = true;
  R.beat_grid.live = R.basic_meter.live = R.input_vs_output.live = true;
  R.remix_slices.live = true;
})();
