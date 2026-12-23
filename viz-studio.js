/* ============================================================================
   BGM Studio — Studio visualization renderers (read-only canvas drawing)
   Symbolic modes use BGMStudio.last (no render needed); buffer modes use
   BGMStudio.lastRender and show a clear fallback when absent. quality_dashboard
   and reference_compare are DOM components (in viz.jsx), not here.
   ========================================================================== */
(function () {
  'use strict';
  const R = window.BGMViz.renderers, M = window.BGMViz.math;
  const hex = (c, a) => { const h = c.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  function ph(ctx, W, H, env, msg) { ctx.fillStyle = env.muted; ctx.font = '600 12px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(msg, W / 2, H / 2); ctx.textAlign = 'start'; }
  const SECCOL = { intro: 0.3, A: 0.7, Avar: 0.78, B: 0.86, break: 0.22, build: 0.95, outro: 0.4 };
  const BUSCOL = { DrumBus: '#ff5d73', BassBus: '#ffb020', MusicBus: '#6d8cff', LeadBus: '#00e5a0', FXBus: '#c77dff' };

  // ---- arrangement_view: section blocks + density + playhead
  R.arrangement_view = function (ctx, W, H, S, env) {
    if (!S.sections || !S.sections.length) return ph(ctx, W, H, env, env.t('viz_no_song'));
    const total = S.loopSec || 1, top = 8, blockH = H - 44;
    S.sections.forEach((s) => {
      const x = (s.startSec / total) * W, w = ((s.endSec - s.startSec) / total) * W;
      ctx.fillStyle = hex(env.acc, 0.12 + (s.density || 0.5) * 0.55); ctx.fillRect(x + 1, top, w - 2, blockH);
      ctx.fillStyle = env.text; ctx.font = '700 11px ui-system,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (w > 26) ctx.fillText(s.label, x + w / 2, top + 14);
      ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace';
      if (w > 30) ctx.fillText(s.bars + 'b', x + w / 2, top + blockH - 10);
    });
    // density curve
    ctx.strokeStyle = env.acc; ctx.lineWidth = 1.5; ctx.beginPath();
    S.sections.forEach((s, i) => { const x = ((s.startSec + s.endSec) / 2 / total) * W, y = top + blockH - (s.density || 0.5) * blockH; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.textAlign = 'start'; ctx.fillStyle = env.muted; ctx.font = '600 9.5px ui-monospace,monospace';
    ctx.fillText((S.bars || '?') + ' bars · ' + (S.loopSec ? S.loopSec.toFixed(1) + 's' : '') + ' · ' + (S.keyLabel || ''), 4, H - 8);
    if (S.isPlaying && S.durationSec) { const px = (S.playbackPositionSec / S.durationSec) * W; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, top + blockH); ctx.stroke(); }
  };
  R.arrangement_view.playhead = true;

  // ---- waveform_timeline: rendered overview + sections + loop bounds + playhead
  R.waveform_timeline = function (ctx, W, H, S, env) {
    if (!S.waveformOverview) return ph(ctx, W, H, env, env.t('viz_need_render'));
    const ov = S.waveformOverview, n = ov.length, mid = H / 2 - 6;
    if (S.sections) S.sections.forEach((s) => { const x = (s.startSec / S.loopSec) * W; ctx.strokeStyle = hex(env.acc, 0.18); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, H - 16); ctx.stroke(); ctx.fillStyle = env.muted; ctx.font = '600 8px ui-monospace,monospace'; ctx.fillText(s.label, x + 3, 14); });
    ctx.fillStyle = env.acc;
    for (let i = 0; i < n; i++) { const x = i / n * W, a = ov[i][0], b = ov[i][1]; ctx.fillRect(x, mid - b * mid * 0.86, Math.max(1, W / n), Math.max(1, (b - a) * mid * 0.86)); }
    ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace';
    ctx.fillText('0:00', 3, H - 4); ctx.textAlign = 'end'; ctx.fillText(S.durationSec ? S.durationSec.toFixed(1) + 's' : '', W - 3, H - 4); ctx.textAlign = 'start';
    if (S.isPlaying && S.durationSec) { const px = (S.playbackPositionSec / S.durationSec) * W; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, 8); ctx.lineTo(px, H - 16); ctx.stroke(); }
  };
  R.waveform_timeline.playhead = true;

  // ---- piano_roll: performance events by bus, motif notes highlighted
  R.piano_roll = function (ctx, W, H, S, env) {
    if (!S.events || !S.events.length) return ph(ctx, W, H, env, env.t('viz_no_song'));
    const evs = S.events.filter((e) => e.midi != null), total = S.loopSec || 1;
    let lo = 127, hi = 0; evs.forEach((e) => { if (e.midi < lo) lo = e.midi; if (e.midi > hi) hi = e.midi; });
    if (hi <= lo) hi = lo + 12; const pad = 6, span = hi - lo + 2;
    // motif pitch set (for highlight)
    const motifSet = {}; if (S.motifA && S.rootMidi != null) S.motifA.forEach((mn) => { motifSet[mn.deg] = 1; });
    evs.forEach((e) => {
      const x = (e.tSec / total) * W, w = Math.max(2, (e.durSec / total) * W);
      const y = pad + (1 - (e.midi - lo + 1) / span) * (H - pad * 2 - 12), h = Math.max(2, (H - pad * 2 - 12) / span * 0.8);
      ctx.fillStyle = hex(BUSCOL[e.bus] || env.acc, 0.35 + e.vel * 0.6); ctx.fillRect(x, y, w, h);
    });
    // legend
    ctx.font = '600 9px ui-monospace,monospace'; let lx = 4; ['LeadBus', 'MusicBus', 'BassBus'].forEach((b) => { ctx.fillStyle = BUSCOL[b]; ctx.fillRect(lx, H - 11, 8, 8); ctx.fillStyle = env.muted; const lbl = b.replace('Bus', ''); ctx.fillText(lbl, lx + 11, H - 4); lx += 24 + lbl.length * 5; });
  };

  // ---- motif_map: lead contour with motif transforms annotated
  R.motif_map = function (ctx, W, H, S, env) {
    if (!S.events || !S.events.length) return ph(ctx, W, H, env, env.t('viz_no_song'));
    const lead = S.events.filter((e) => e.bus === 'LeadBus' && e.midi != null).sort((a, b) => a.tSec - b.tSec);
    if (!lead.length) return ph(ctx, W, H, env, env.t('viz_no_lead'));
    let lo = 127, hi = 0; lead.forEach((e) => { if (e.midi < lo) lo = e.midi; if (e.midi > hi) hi = e.midi; }); if (hi <= lo) hi = lo + 12;
    const total = S.loopSec || 1, pad = 10;
    // section bg
    if (S.sections) S.sections.forEach((s) => { const x = (s.startSec / total) * W, w = ((s.endSec - s.startSec) / total) * W; ctx.fillStyle = hex(env.acc, 0.04 + (SECCOLor(s.label)) * 0.07); ctx.fillRect(x, 0, w, H - 16); });
    ctx.strokeStyle = hex(env.acc, 0.5); ctx.lineWidth = 1.5; ctx.beginPath();
    lead.forEach((e, i) => { const x = (e.tSec / total) * W, y = pad + (1 - (e.midi - lo) / (hi - lo)) * (H - pad * 2 - 14); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    lead.forEach((e) => { const x = (e.tSec / total) * W, y = pad + (1 - (e.midi - lo) / (hi - lo)) * (H - pad * 2 - 14); ctx.fillStyle = env.acc; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); });
    ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace';
    ctx.fillText(env.t('viz_transforms') + ': ' + ((S.transformsUsed || []).join(', ') || '—'), 4, H - 4);
    function SECCOLor(l) { return SECCOL[l] || 0.5; }
  };

  // ---- chord_timeline: chord per bar over section background
  R.chord_timeline = function (ctx, W, H, S, env) {
    if (!S.chords || !S.chords.length) return ph(ctx, W, H, env, env.t('viz_no_song'));
    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'], bars = S.bars || S.chords.length, cw = W / bars;
    if (S.sections) S.sections.forEach((s) => { const x = (s.startBeat / (bars * (S.beatsPerBar || 4))) * W, w = ((s.endBeat - s.startBeat) / (bars * (S.beatsPerBar || 4))) * W; ctx.fillStyle = hex(env.acc, 0.05 + (s.density || 0.5) * 0.1); ctx.fillRect(x, 0, w, H); });
    S.chords.forEach((c, i) => {
      const x = i * cw; ctx.strokeStyle = hex(env.acc, 0.12); ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x, H - 8); ctx.stroke();
      const deg = ((c.deg % 7) + 7) % 7; let lbl = ROMAN[deg] + (c.seventh ? '7' : '');
      ctx.fillStyle = env.text; ctx.font = '700 ' + (cw > 24 ? 12 : 9) + 'px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(lbl, x + cw / 2, H / 2);
    });
    ctx.textAlign = 'start'; ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace'; ctx.fillText((S.keyLabel || ''), 4, H - 5);
    if (S.isPlaying && S.durationSec) { const px = (S.playbackPositionSec / S.durationSec) * W; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); }
  };
  R.chord_timeline.playhead = true;

  // ---- stem_activity: per-bus activity over time (+ peak/rms if rendered)
  R.stem_activity = function (ctx, W, H, S, env) {
    if (!S.stems) return ph(ctx, W, H, env, env.t('viz_no_song'));
    const buses = Object.keys(S.stems).filter((b) => S.stems[b].hasEvents);
    if (!buses.length) return ph(ctx, W, H, env, env.t('viz_no_stems'));
    const rowH = (H - 6) / buses.length, lblW = 52;
    buses.forEach((bus, r) => {
      const y = 3 + r * rowH, act = S.stems[bus].activity, n = act.length, bw = (W - lblW - 60) / n;
      ctx.fillStyle = BUSCOL[bus] || env.acc; ctx.font = '700 10px ui-monospace,monospace'; ctx.textBaseline = 'middle';
      ctx.fillText(bus.replace('Bus', ''), 4, y + rowH / 2);
      for (let i = 0; i < n; i++) { const h = act[i] * (rowH - 8); ctx.fillStyle = hex(BUSCOL[bus] || env.acc, 0.3 + act[i] * 0.7); ctx.fillRect(lblW + i * bw, y + rowH - 4 - h, Math.max(1, bw * 0.8), h); }
      const sm = S.stems[bus]; ctx.fillStyle = env.muted; ctx.font = '600 8.5px ui-monospace,monospace'; ctx.textAlign = 'end';
      ctx.fillText(sm.peakDbfs != null ? sm.peakDbfs + ' dB' : env.t('viz_render_for_db'), W - 4, y + rowH / 2); ctx.textAlign = 'start';
    });
  };

  // ---- fft_spectrum: analyser when playing, rendered buffer when idle (log/dB)
  R.fft_spectrum = function (ctx, W, H, S, env) {
    let mag, sr = S.sampleRate || 44100, fromBuf = false;
    if (S.isPlaying && S.frequencyData) { mag = S.frequencyData; }
    else if (S._Lraw) { mag = M.spectrumOf(S._Lraw, Math.floor(S._Lraw.length * 0.4), 2048); fromBuf = true; }
    else return ph(ctx, W, H, env, env.t('viz_need_render'));
    const nyq = sr / 2, fMin = 30, fMax = Math.min(20000, nyq), N = mag.length, bars = 80;
    for (let b = 0; b < bars; b++) {
      const f = fMin * Math.pow(fMax / fMin, b / bars); let idx = Math.round(f / nyq * N); idx = Math.min(N - 1, Math.max(0, idx));
      const v = fromBuf ? mag[idx] : mag[idx] / 255; const h = Math.pow(v, fromBuf ? 1 : 0.9) * H * 0.9, x = b / bars * W;
      ctx.fillStyle = hex(env.acc, 0.25 + v * 0.7); ctx.fillRect(x, H - h - 12, Math.max(1, W / bars * 0.82), h);
    }
    ctx.fillStyle = env.muted; ctx.font = '600 8.5px ui-monospace,monospace';
    ['100', '1k', '10k'].forEach((t, i) => { const fr = [100, 1000, 10000][i], x = (Math.log(fr / fMin) / Math.log(fMax / fMin)) * W; ctx.fillText(t, x, H - 2); });
    ctx.textAlign = 'end'; ctx.fillText(S.isPlaying ? env.t('viz_realtime') : env.t('viz_from_buffer'), W - 3, 10); ctx.textAlign = 'start';
  };
  R.fft_spectrum.live = true;

  // ---- loudness_meter: true peak, RMS and integrated LUFS (BS.1770) with the
  // delivery target tick, plus loudness range (EBU Tech 3342) from AudioQA.
  R.loudness_meter = function (ctx, W, H, S, env) {
    const peak = S.bufPeak != null ? S.bufPeak : S.peak, rms = S.bufRms != null ? S.bufRms : S.rms;
    if (peak == null) return ph(ctx, W, H, env, env.t('viz_need_render'));
    const toDb = (v) => v > 0 ? (20 * Math.log10(v)) : -60;
    const qa = S.audioQA || {}, prof = (window.BGMMixTargets && window.BGMMixTargets.PROFILES[S.mixTarget]) || {};
    const lufsTarget = S.loudnessNorm && S.loudnessNorm.targetLufs != null ? S.loudnessNorm.targetLufs : prof.lufs;
    const rows = [['True Peak', toDb(peak), prof.tpMax != null ? prof.tpMax : -1, '#ff5d73'], ['RMS', toDb(rms), -12, env.acc]];
    if (typeof qa.lufs === 'number' && isFinite(qa.lufs)) rows.push(['LUFS-I', qa.lufs, lufsTarget != null ? lufsTarget : -14, '#4fd1a5']);
    const pad = 14, lblW = 78, barH = 14, gap = 22, y0 = 12;
    rows.forEach((r, i) => {
      const y = y0 + i * gap; ctx.fillStyle = env.muted; ctx.font = '700 10px ui-monospace,monospace'; ctx.textBaseline = 'middle'; ctx.fillText(r[0], pad, y + barH / 2);
      const bx = pad + lblW, bw = W - bx - pad - 60; ctx.fillStyle = hex(env.acc, 0.1); ctx.fillRect(bx, y, bw, barH);
      const frac = Math.max(0, Math.min(1, (r[1] + 60) / 60)); ctx.fillStyle = r[3]; ctx.fillRect(bx, y, bw * frac, barH);
      const tx = bx + bw * Math.max(0, Math.min(1, (r[2] + 60) / 60)); ctx.strokeStyle = env.text; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(tx, y - 2); ctx.lineTo(tx, y + barH + 2); ctx.stroke();
      ctx.fillStyle = env.text; ctx.font = '600 11px ui-monospace,monospace'; ctx.fillText(r[1].toFixed(1), bx + bw + 8, y + barH / 2);
    });
    ctx.font = '600 9.5px ui-monospace,monospace';
    if (qa.lra != null) {
      ctx.fillStyle = env.text;
      ctx.fillText('LRA ' + qa.lra.toFixed(1) + ' LU  ·  ST max ' + (qa.shortTermMaxLufs != null ? qa.shortTermMaxLufs.toFixed(1) : '—') + ' LUFS', pad, H - 22);
    } else if (typeof qa.lufs !== 'number') {
      ctx.fillStyle = '#ffb020'; ctx.fillText('⚠ LUFS ' + env.t('viz_lufs_na'), pad, H - 22);
    }
    ctx.fillStyle = env.muted; ctx.fillText(env.t('viz_target') + ': ' + (prof.name || S.mixTarget || '—') + (lufsTarget != null ? ' ' + lufsTarget + ' LUFS' : '') + '  ·  ' + env.t('viz_ticks_pkrms'), pad, H - 8);
  };

  // ---- vectorscope: stereo lissajous from rendered buffer
  R.vectorscope = function (ctx, W, H, S, env) {
    if (!S._Lraw || !S.stereo) return ph(ctx, W, H, env, S._Lraw ? env.t('viz_mono') : env.t('viz_need_render'));
    const L = S._Lraw, Rr = S._Rraw, cx = W / 2, cy = H / 2, sc = Math.min(W, H) * 0.44;
    ctx.strokeStyle = hex(env.acc, 0.12); ctx.lineWidth = 1; ctx.strokeRect(cx - sc, cy - sc, sc * 2, sc * 2);
    ctx.beginPath(); ctx.moveTo(cx - sc, cy); ctx.lineTo(cx + sc, cy); ctx.moveTo(cx, cy - sc); ctx.lineTo(cx, cy + sc); ctx.stroke();
    ctx.fillStyle = hex(env.acc, 0.5); const step = Math.max(1, Math.floor(L.length / 2600));
    for (let i = 0; i < L.length; i += step) { const x = cx + (L[i] - Rr[i]) * 0.7071 * sc, y = cy - (L[i] + Rr[i]) * 0.7071 * sc; ctx.fillRect(x, y, 1.3, 1.3); }
    ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace'; ctx.fillText('L', cx - sc - 2, cy - sc + 2); ctx.fillText('R', cx + sc - 6, cy - sc + 2);
  };

  // ---- phase_correlation: correlation coefficient meter (-1..+1)
  R.phase_correlation = function (ctx, W, H, S, env) {
    if (!S._Lraw || !S.stereo) return ph(ctx, W, H, env, S._Lraw ? env.t('viz_mono') : env.t('viz_need_render'));
    const c = M.correlation(S._Lraw, S._Rraw, 0, Math.min(S._Lraw.length, 200000));
    const pad = 18, y = H / 2, bw = W - pad * 2;
    ctx.fillStyle = hex(env.acc, 0.1); ctx.fillRect(pad, y - 9, bw, 18);
    const cx = pad + (c + 1) / 2 * bw; ctx.fillStyle = c < 0 ? '#ff5d73' : env.acc; ctx.fillRect(pad + bw / 2, y - 9, cx - (pad + bw / 2), 18);
    ctx.strokeStyle = env.text; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad + bw / 2, y - 12); ctx.lineTo(pad + bw / 2, y + 12); ctx.stroke();
    ctx.fillStyle = env.text; ctx.font = '700 16px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.fillText(c.toFixed(2), W / 2, y - 22);
    ctx.font = '600 9px ui-monospace,monospace'; ctx.fillStyle = env.muted; ctx.fillText('-1', pad, y + 26); ctx.fillText('+1', W - pad, y + 26); ctx.textAlign = 'start';
    if (c < 0) { ctx.fillStyle = '#ff5d73'; ctx.font = '600 10px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.fillText('⚠ ' + env.t('viz_phase_warn'), W / 2, H - 10); ctx.textAlign = 'start'; }
  };

  // ---- spectrogram (heavy, drawn once on select)
  R.spectrogram = function (ctx, W, H, S, env) {
    if (!S._Lraw) return ph(ctx, W, H, env, env.t('viz_need_render'));
    const L = S._Lraw, cols = 120, win = 1024;
    for (let c = 0; c < cols; c++) {
      const start = Math.floor((c / cols) * (L.length - win)); const mag = M.spectrumOf(L, start, win);
      const x = c / cols * W, cw = Math.ceil(W / cols);
      for (let b = 0; b < 64; b++) { const idx = Math.floor(Math.pow(b / 64, 2) * (mag.length - 1)); const v = mag[idx]; const y = H - (b + 1) / 64 * H; ctx.fillStyle = hex(env.acc, Math.min(1, v * 1.2)); ctx.fillRect(x, y, cw, Math.ceil(H / 64)); }
    }
    ctx.fillStyle = env.muted; ctx.font = '600 8.5px ui-monospace,monospace'; ctx.fillText(env.t('viz_heavy'), 4, 10);
  };
  R.spectrogram.once = true;

  // ---- loop_seam_inspector: head vs tail of rendered loop + seam score
  R.loop_seam_inspector = function (ctx, W, H, S, env) {
    if (!S._Lraw) return ph(ctx, W, H, env, env.t('viz_need_render'));
    const L = S._Lraw, sr = S.sampleRate || 44100, win = Math.floor(sr * 0.2), loopLen = Math.floor((S.loopSec || (L.length / sr)) * sr);
    const tailStart = Math.max(0, loopLen - win), midX = W / 2;
    ctx.strokeStyle = hex(env.acc, 0.18); ctx.beginPath(); ctx.moveTo(midX, 8); ctx.lineTo(midX, H - 24); ctx.stroke();
    ctx.fillStyle = env.muted; ctx.font = '600 9px ui-monospace,monospace'; ctx.fillText(env.t('viz_loop_end'), 6, 12); ctx.textAlign = 'end'; ctx.fillText(env.t('viz_loop_start'), W - 6, 12); ctx.textAlign = 'start';
    const drawSeg = (x0, w, off) => { ctx.strokeStyle = env.acc; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < win; i += 4) { const x = x0 + (i / win) * w, y = (H - 24) / 2 - (L[off + i] || 0) * (H - 40) * 0.45; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); };
    drawSeg(8, midX - 16, tailStart); drawSeg(midX + 8, midX - 16, 0);
    const seam = S.loopSeamScore != null ? S.loopSeamScore : null;
    let jump = Math.abs((L[0] || 0) - (L[loopLen - 1] || 0));
    ctx.fillStyle = env.text; ctx.font = '700 10px ui-monospace,monospace';
    ctx.fillText(env.t('viz_seam') + ': ' + (seam != null ? seam.toFixed(3) : '—') + '   ' + env.t('viz_edge_jump') + ': ' + jump.toFixed(3), 6, H - 8);
    if (seam != null && seam < 0.7) { ctx.fillStyle = '#ffb020'; ctx.textAlign = 'end'; ctx.fillText('⚠ ' + env.t('viz_suggest_xfade'), W - 6, H - 8); ctx.textAlign = 'start'; }
  };
})();
