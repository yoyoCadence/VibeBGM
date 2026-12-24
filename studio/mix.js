/* ============================================================================
   BGM Studio v2 — Layer 4: MixEngine
   6 buses (Drum / Bass / Music / Lead / FX / Master) with per-bus EQ +
   compression, reverb & delay sends, kick->bass sidechain ducking, and a
   master glue-comp + brickwall limiter. Built per (offline) AudioContext.
   Exposes window.BGMMix.
   ========================================================================== */
(function () {
  'use strict';

  // seeded RNG so the reverb impulse is deterministic (same audio every render)
  function srng(s) { return function () { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const _impCache = {};
  function impulse(ctx, sec, decay) {
    const sr = ctx.sampleRate, len = (sr * sec) | 0, b = ctx.createBuffer(2, len, sr);
    const key = sec + ':' + decay + '@' + sr;
    let pcm = _impCache[key];
    if (!pcm) {
      const rnd = srng(13577);
      pcm = [new Float32Array(len), new Float32Array(len)];
      for (let c = 0; c < 2; c++) { const d = pcm[c]; for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / len, decay); }
      _impCache[key] = pcm;
    }
    b.copyToChannel(pcm[0], 0); b.copyToChannel(pcm[1], 1);
    return b;
  }
  function comp(ctx, o) { const c = ctx.createDynamicsCompressor(); c.threshold.value = o.threshold; c.ratio.value = o.ratio; c.attack.value = o.attack; c.release.value = o.release; c.knee.value = o.knee != null ? o.knee : 6; return c; }
  function eq(ctx, type, freq, q, gain) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q != null) f.Q.value = q; if (gain != null) f.gain.value = gain; return f; }

  // stereo width via M/S: M=(L+R)/2, S=(L-R)/2, out L=M+S*w, R=M-S*w
  function widthStage(ctx, input, output, width) {
    const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2);
    input.connect(sp);
    const lM = ctx.createGain(); lM.gain.value = 0.5; const rM = ctx.createGain(); rM.gain.value = 0.5;
    const lS = ctx.createGain(); lS.gain.value = 0.5; const rS = ctx.createGain(); rS.gain.value = -0.5;
    sp.connect(lM, 0); sp.connect(rM, 1); sp.connect(lS, 0); sp.connect(rS, 1);
    const M = ctx.createGain(); lM.connect(M); rM.connect(M);
    const S = ctx.createGain(); lS.connect(S); rS.connect(S);
    const sW = ctx.createGain(); sW.gain.value = width; S.connect(sW);
    const sN = ctx.createGain(); sN.gain.value = -1; sW.connect(sN);
    M.connect(mg, 0, 0); sW.connect(mg, 0, 0);   // L = M + S*w
    M.connect(mg, 0, 1); sN.connect(mg, 0, 1);   // R = M - S*w
    mg.connect(output);
  }

  function build(ctx, plan, target, studio) {
    target = (typeof target === 'string') ? (window.BGMMixTargets && window.BGMMixTargets.get(target)) : target;
    target = target || (window.BGMMixTargets ? window.BGMMixTargets.get(plan.mixTarget || 'streaming_preview') : { loudness: 1, lead: 1, bass: 1, reverb: 1, width: 1, midDip: 0, ceiling: 0.82 });
    const master = ctx.createGain(); master.gain.value = target.loudness;
    const glue = comp(ctx, { threshold: -14, ratio: 2.5, attack: 0.012, release: 0.22, knee: 6 });
    const air = eq(ctx, 'highshelf', 9000, null, 2.2);
    const limiter = comp(ctx, { threshold: -2.5, ratio: 20, attack: 0.002, release: 0.1, knee: 0 });
    const ceiling = ctx.createGain(); ceiling.gain.value = target.ceiling;
    widthStage(ctx, master, glue, target.width);
    glue.connect(air).connect(limiter).connect(ceiling).connect(ctx.destination);

    // FX returns
    const reverb = ctx.createConvolver(); reverb.buffer = impulse(ctx, 2.6, 3);
    const reverbReturn = ctx.createGain(); reverbReturn.gain.value = (0.22 + (plan.reverb || 0.3) * 0.6) * target.reverb;
    const revDamp = eq(ctx, 'lowpass', 5200); reverb.connect(revDamp).connect(reverbReturn).connect(master);

    const delay = ctx.createDelay(1.5); delay.delayTime.value = (60 / plan.bpm) * 0.75; // dotted-8th-ish
    const dTone = eq(ctx, 'lowpass', 2400);
    const dFb = ctx.createGain(); dFb.gain.value = 0.3;
    const delayReturn = ctx.createGain(); delayReturn.gain.value = 0.16;
    delay.connect(dTone); dTone.connect(dFb).connect(delay); dTone.connect(delayReturn).connect(master);

    function makeBus(cfg) {
      const input = ctx.createGain(); let node = input;
      if (cfg.hp) { const f = eq(ctx, 'highpass', cfg.hp); node.connect(f); node = f; }
      if (cfg.lp) { const f = eq(ctx, 'lowpass', cfg.lp); node.connect(f); node = f; }
      if (cfg.peak) { const f = eq(ctx, 'peaking', cfg.peak.freq, cfg.peak.q || 1, cfg.peak.gain); node.connect(f); node = f; }
      if (cfg.comp) { const c = comp(ctx, cfg.comp); node.connect(c); node = c; }
      let duckGain = null;
      if (cfg.duck) { duckGain = ctx.createGain(); duckGain.gain.value = 1; node.connect(duckGain); node = duckGain; }
      const busGain = ctx.createGain(); busGain.gain.value = cfg.gain != null ? cfg.gain : 1;
      node.connect(busGain); busGain.connect(master);
      if (cfg.revSend) { const s = ctx.createGain(); s.gain.value = cfg.revSend; busGain.connect(s); s.connect(reverb); }
      if (cfg.delSend) { const s = ctx.createGain(); s.gain.value = cfg.delSend; busGain.connect(s); s.connect(delay); }
      return { input, busGain, duckGain };
    }

    const buses = {
      DrumBus: makeBus({ hp: 35, comp: { threshold: -18, ratio: 3, attack: 0.003, release: 0.12 }, revSend: 0.05, gain: 0.95 }),
      BassBus: makeBus({ hp: 28, lp: 3500, comp: { threshold: -20, ratio: 3.5, attack: 0.008, release: 0.14 }, duck: true, revSend: 0.02, gain: 0.95 * target.bass }),
      MusicBus: makeBus({ hp: 120, lp: 9000, peak: target.midDip ? { freq: 500, q: 1.1, gain: -target.midDip } : null, comp: { threshold: -22, ratio: 2, attack: 0.02, release: 0.2 }, revSend: 0.22, delSend: 0.1, gain: 0.8 }),
      LeadBus: makeBus({ hp: 200, comp: { threshold: -20, ratio: 2.2, attack: 0.01, release: 0.18 }, revSend: 0.3, delSend: 0.22, gain: 0.85 * target.lead }),
      FXBus: makeBus({ gain: 1, revSend: 0.2 })
    };

    // per-bus mute / solo / trim — applied ONLY at export time via _mixApply
    // (defaults neutral, so normal renders & golden are unaffected). Live preview
    // mixing is done on stem GainNodes, not here. Solo wins over mute-others.
    // `studio` is the Studio instance doing the render (a copy for batch export); default: the app's own
    const S = studio || window.BGMStudio;
    const ms = (S && S._mixApply) || {};
    const soloActive = ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus', 'FXBus'].some((b) => ms[b] && ms[b].solo);
    ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus', 'FXBus'].forEach((b) => {
      const s = ms[b] || {}; const bus = buses[b]; if (!bus) return;
      const audible = s.solo || (!s.mute && !(soloActive));
      const trim = s.gain != null ? s.gain : 1;
      const layer = (S && S._layerGain) ? S._layerGain(b) : 1;
      bus.busGain.gain.value = bus.busGain.gain.value * (audible ? trim : 0) * layer;
    });

    function applySidechain(kickTimes) {
      const dg = buses.BassBus.duckGain; if (!dg) return;
      const g = dg.gain; g.setValueAtTime(1, 0);
      (kickTimes || []).forEach((t) => {
        const t0 = Math.max(0, t - 0.004);
        g.setValueAtTime(1, t0);
        g.linearRampToValueAtTime(0.34, t + 0.014);
        g.linearRampToValueAtTime(1, t + 0.17);
      });
    }

    return {
      buses, master, reverb, delay, applySidechain,
      inputFor: (b) => (buses[b] ? buses[b].input : master),
      busNames: ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus', 'FXBus']
    };
  }

  window.BGMMix = { build };
})();
