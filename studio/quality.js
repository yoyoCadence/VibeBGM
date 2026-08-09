/* ============================================================================
   BGM Studio v3 — MusicQualityReport + MelodyCritic + GrooveCritic
   Symbolic analysis of the composition (fast, deterministic, render-free) so
   quality is measurable, and critics that auto-fix weak melody / groove.
   Exposes window.BGMQuality.
   ========================================================================== */
(function () {
  'use strict';
  const T = window.BGMTheory;
  const THRESH = { motifScore: 0.70, sectionContrastScore: 0.65, grooveScore: 0.70, loopMusicalityScore: 0.90, commercialReadinessScore: 0.75 };
  // QA v4 (Composer v2 · Phase 3) — vertical/voice-leading gates. These are
  // regression fences: under correct-by-construction generation they should
  // sit near-perfect; a breach means the GENERATOR has a bug. Enforced only
  // on the v2 path (plan.arrange === 'v2'); legacy plans report but never gate.
  const THRESH4 = {
    verticalDissonanceScore: 0.85,   // min — strong-beat cross-track harshness
    voiceLeadingCost: 5.0,           // max — avg semitones moved per chord change (calibrated: worst golden 4.4)
    registerCollisionScore: 0.15,    // max — lead vs chord/pad sustained m2 rub (calibrated: worst golden 0.12)
    motifFidelityScore: 0.90         // min — same motif × same harmonic phase must realize identically
  };
  const HARSH_OK = { jazz: true, lofi: true, bossa: true };  // 7th-chord idiom whitelist (m9/M7/tritone are style色彩)

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const r2 = (x) => Math.round(x * 100) / 100;
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const std = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) * (x - m)))); };
  function pearson(a, b) { const n = a.length; if (n < 2) return 0; const ma = mean(a), mb = mean(b); let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return num / Math.sqrt(da * db || 1); }
  const barOf = (plan, beat) => Math.floor(beat / plan.beatsPerBar);
  function secIndexByBar(plan) { const m = []; plan.sections.forEach((s, i) => { for (let b = 0; b < s.bars; b++) m[s.startBar + b] = i; }); return m; }
  function scaleSetOf(plan) { const sc = T.SCALES[plan.scaleName] || T.SCALES.dorian; return { sc, set: new Set(sc.map((x) => ((x % 12) + 12) % 12)) }; }
  function recurrenceOf(lead) {
    // direction-quantized (see contourRecall) so tonal-answer repeats count
    const quant = (d) => (d === 0 ? 0 : (Math.abs(d) <= 2 ? Math.sign(d) : Math.sign(d) * 2));
    const iv = []; for (let i = 1; i < lead.length; i++) iv.push(quant(lead[i].midi - lead[i - 1].midi));
    const grams = {}; let rep = 0; const total = Math.max(1, iv.length - 2);
    for (let i = 0; i + 3 <= iv.length; i++) { const k = iv.slice(i, i + 3).join(','); grams[k] = (grams[k] || 0) + 1; }
    for (const k in grams) if (grams[k] > 1) rep += grams[k];
    return rep / total;
  }
  // motif recall: fraction of melodic bars sharing the most common contour.
  // Intervals are direction-quantized (unison / step ±1-2st / leap) so a TONAL
  // ANSWER — the same motif re-anchored to another chord — reads as the same
  // signature, per the redesign's motif-fidelity definition (輪廓相關, not
  // exact semitones).
  function contourRecall(plan, lead) {
    const quant = (d) => (d === 0 ? 0 : (Math.abs(d) <= 2 ? Math.sign(d) : Math.sign(d) * 2));
    const byBar = {}; lead.forEach((n) => { const b = Math.floor(n.beat / plan.beatsPerBar); (byBar[b] = byBar[b] || []).push(n); });
    const sigs = {}; let bars = 0;
    Object.keys(byBar).forEach((b) => {
      const arr = byBar[b].sort((x, y) => x.beat - y.beat); if (arr.length < 2) return;
      const iv = []; for (let i = 1; i < arr.length; i++) iv.push(quant(arr[i].midi - arr[i - 1].midi));
      const sig = iv.join(','); sigs[sig] = (sigs[sig] || 0) + 1; bars++;
    });
    if (!bars) return 0;
    const counts = Object.values(sigs).sort((a, b) => b - a);
    return ((counts[0] || 0) + (counts[1] || 0)) / bars;  // top-2 motifs (A + B)
  }

  // ---------- QA v4 vertical metrics (symbolic, render-free) ----------
  function analyzeVertical(plan, comp) {
    const bpb = plan.beatsPerBar;
    const ok7 = !!HARSH_OK[plan.composer || 'lofi'];
    const mk = (k) => (comp[k] || []).map((n) => ({ s: n.beat, e: n.beat + n.durBeats, m: n.midi, k }));
    const all = mk('lead').concat(mk('bass'), mk('chords'), mk('pad'));

    // 1. vertical dissonance: at every strong beat, cross-track pairwise
    //    intervals; penalize m2 (hard), compound m9/M7, and tritone unless the
    //    style's harmony is 7th-chord idiomatic (jazz/lofi/bossa whitelist).
    let pen = 0, pairs = 0;
    const offs = bpb >= 4 ? [0, 2] : [0];
    for (let bar = 0; bar < plan.bars; bar++) for (let oi = 0; oi < offs.length; oi++) {
      const t = bar * bpb + offs[oi] + 1e-3;
      const snd = all.filter((n) => n.s <= t && n.e > t);
      for (let i = 0; i < snd.length; i++) for (let j = i + 1; j < snd.length; j++) {
        if (snd[i].k === snd[j].k) continue;              // voicing-internal spice is the Voicer's business
        const d = Math.abs(snd[i].m - snd[j].m); const ic = d % 12;
        pairs++;
        if (d === 1) pen += 1;                                          // true minor-second clash
        else if (ic === 1) pen += ok7 ? 0.15 : (d === 11 ? 0.5 : 0.35); // M7 / compound m9
        else if (ic === 6) pen += ok7 ? 0 : (d === 6 ? 0.7 : 0.3);      // tritone
      }
    }
    const verticalDissonanceScore = clamp01(1 - pen / Math.max(1, pairs));

    // 2. voice-leading cost: avg total semitone motion between consecutive
    //    chord stacks (≥3 simultaneous notes; shimmer voices ≥9 excluded)
    function stackCost(arr) {
      const groups = new Map();
      (arr || []).forEach((ev) => {
        if (ev.voice != null && ev.voice >= 9) return;
        const k = +ev.beat.toFixed(4);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(ev.midi);
      });
      const beats = Array.from(groups.keys()).sort((a, b) => a - b);
      let prev = null; const costs = [];
      for (let bi = 0; bi < beats.length; bi++) {
        const g = groups.get(beats[bi]).slice().sort((a, b) => a - b);
        if (g.length < 3) continue;                       // arps/dyads are not stacks
        if (prev) { let c = 0; g.forEach((m) => { let d = 48; prev.forEach((p) => { const x = Math.abs(m - p); if (x < d) d = x; }); c += d; }); costs.push(c); }
        prev = g;
      }
      return costs.length ? mean(costs) : null;
    }
    const scChords = stackCost(comp.chords), scPad = stackCost(comp.pad);
    const scs = [scChords, scPad].filter((x) => x != null);
    const voiceLeadingCost = scs.length ? mean(scs) : 0;

    // 3. register collision: fraction of lead notes that materially overlap a
    //    chord/pad note 1–2 semitones away (true same-band rub — unison/octave
    //    doubling is consonant reinforcement, not a collision)
    const lead = comp.lead || [];
    const harm = (comp.chords || []).concat(comp.pad || []).filter((h) => !(h.voice != null && h.voice >= 9)); // shimmer air layers excluded
    let coll = 0;
    lead.forEach((n) => {
      const s = n.beat, e = n.beat + n.durBeats;
      for (let i = 0; i < harm.length; i++) {
        const h = harm[i];
        const ov = Math.min(e, h.beat + h.durBeats) - Math.max(s, h.beat);
        const d = Math.abs(h.midi - n.midi);
        if (ov >= 0.2 && d === 1) { coll++; break; }
      }
    });
    const registerCollisionScore = lead.length ? coll / lead.length : 0;

    // 4. motif fidelity: the invariant the v2 engine GUARANTEES is that the
    //    same motif (mkey) over the same harmonic phase (bar % prog length)
    //    realizes identically — root cause R2 was per-occurrence re-rolls.
    //    Bars are grouped by (mkey, rhythm, phase); any contour deviation
    //    inside a group means unkeyed randomness crept back in. Cross-chord
    //    contour drift of the tonal answer is by-design and NOT penalized
    //    (Phase 4 revisits it). Arp bars are formula-generated, section-final
    //    bars carry question/answer cadence retouches, and the outro is pure
    //    cadence territory (stepwise approach into the resolution note) —
    //    all skipped.
    const quant = (d) => (d === 0 ? 0 : (Math.abs(d) <= 2 ? Math.sign(d) : Math.sign(d) * 2));
    const progLen = (plan.prog && plan.prog.length) || 1;
    const cadenceBars = {}; (plan.sections || []).forEach((s) => { for (let b = (s.name === 'outro' ? 0 : s.bars - 1); b < s.bars; b++) cadenceBars[s.startBar + b] = true; });
    const byBar = {}; lead.forEach((n) => { const b = Math.floor(n.beat / bpb); (byBar[b] = byBar[b] || []).push(n); });
    const groups = {};
    Object.keys(byBar).forEach((b) => {
      if (cadenceBars[+b]) return;
      const arr = byBar[b].sort((x, y) => x.beat - y.beat);
      const mkey = arr[0].mkey || '';
      if (mkey.slice(0, 3) === 'arp') return;
      if (arr.length < 3) return;                          // too short to carry a contour
      const rhythm = arr.map((n) => Math.round((n.beat % bpb) * 4)).join('.');
      const key = mkey + '|' + rhythm + '|' + ((+b) % progLen);
      const iv = []; for (let i = 1; i < arr.length; i++) iv.push(quant(arr[i].midi - arr[i - 1].midi));
      (groups[key] = groups[key] || []).push(iv);
    });
    let num = 0, den = 0;
    Object.keys(groups).forEach((k) => {
      const g = groups[k]; if (g.length < 2) return;
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const a = g[i], b = g[j], L = Math.min(a.length, b.length); if (!L) continue;
        let m = 0; for (let x = 0; x < L; x++) { if (a[x] === b[x]) m += 1; else if (Math.abs(a[x] - b[x]) === 1) m += 0.5; }
        num += m / L; den++;
      }
    });
    const motifFidelityScore = den ? num / den : 1;        // nothing repeats → nothing violated

    return { verticalDissonanceScore, voiceLeadingCost, registerCollisionScore, motifFidelityScore };
  }

  // ---------- MusicQualityReport ----------
  function analyzeMusic(plan, comp) {
    const bpb = plan.beatsPerBar;
    const { sc, set } = scaleSetOf(plan);
    const lead = comp.lead.slice().sort((a, b) => a.beat - b.beat);
    const sidx = secIndexByBar(plan);

    const recurrence = recurrenceOf(lead);
    const recall = contourRecall(plan, lead);
    // motif coherence: bar-level contour recall, lifted (never lowered) when
    // phrase-level interval recurrence independently confirms a motif. Monotonic
    // in recall so it can only reward additional evidence, never penalize.
    const motifBlend = Math.max(recall, 0.78 * recall + 0.22 * Math.min(1, recurrence * 1.6));
    const motifScore = clamp01(0.40 + motifBlend * 0.95);

    let inScale = 0; lead.forEach((n) => { const pc = (((n.midi - plan.rootMidi) % 12) + 12) % 12; if (set.has(pc)) inScale++; });
    const harmonicStabilityScore = clamp01(lead.length ? inScale / lead.length : 0.85);

    const sec = plan.sections.map((s) => ({ energy: s.energy, bars: s.bars, notes: 0, reg: 0, drum: 0 }));
    lead.forEach((n) => { const si = sidx[barOf(plan, n.beat)]; if (si != null) { sec[si].notes++; sec[si].reg += n.midi; } });
    comp.drums.forEach((d) => { const si = sidx[barOf(plan, d.beat)]; if (si != null) sec[si].drum++; });
    sec.forEach((s) => { s.npb = s.notes / s.bars; s.dpb = s.drum / s.bars; });

    const npb = sec.map((s) => s.npb), dpb = sec.map((s) => s.dpb), energy = sec.map((s) => s.energy);
    const contrast = (std(npb) / (mean(npb) + 0.5) + std(dpb) / (mean(dpb) + 0.5)) / 2;
    const sectionContrastScore = clamp01(contrast * 1.9);
    const densityCurveScore = clamp01((pearson(npb, energy) + 1) / 2);

    let restSum = 0, phr = 0;
    for (let bar = 0; bar < plan.bars; bar += 4) { let dur = 0; lead.forEach((n) => { const b = barOf(plan, n.beat); if (b >= bar && b < bar + 4) dur += n.durBeats; }); const restRatio = clamp01(1 - dur / (4 * bpb)); restSum += clamp01(1 - Math.abs(restRatio - 0.45) / 0.45); phr++; }
    const phraseBalanceScore = clamp01(phr ? restSum / phr : 0.6);

    const dv = comp.drums.map((d) => d.vel); const sv = std(dv);
    const velScore = clamp01(sv / 0.16);
    const swingScore = (plan.swing > 0.55 || (plan.feel && plan.feel.straight)) ? 1 : 0.65;
    const ghosts = comp.drums.some((d) => d.ghost) ? 1 : 0.5;
    const fills = comp.drums.some((d) => d.fill) ? 1 : 0.4;
    const grooveScore = clamp01(0.4 * velScore + 0.2 * swingScore + 0.2 * ghosts + 0.2 * fills);

    const repetitionScore = clamp01(1 - Math.abs(recurrence - 0.55) / 0.6);

    const bassPerBar = comp.bass.length / plan.bars;
    const mudDivisor = (plan.feel && plan.feel.tightBass) ? 6.5 : 3.4; // pizzicato/upright decays fast → low mud
    const bassMudRisk = clamp01(bassPerBar / mudDivisor * 0.7 + (plan.reverb > 0.5 ? 0.1 : 0));

    const lastBar = plan.bars - 1; const lastChord = plan.prog[lastBar % plan.prog.length];
    const lastNote = lead[lead.length - 1];
    let cadence = false;
    if (lastNote) {
      const nb = barOf(plan, lastNote.beat); const ch = plan.prog[nb % plan.prog.length];
      const tones = [0, 2, 4].map((s) => (((T.scaleNote(plan.rootMidi, sc, ch.d + s, 0) - plan.rootMidi) % 12) + 12) % 12);
      const pc = (((lastNote.midi - plan.rootMidi) % 12) + 12) % 12;
      cadence = tones.includes(pc);
    }
    const downbeat = comp.bass.some((b) => b.beat < 0.01) || comp.drums.some((d) => d.beat < 0.01);
    const loopMusicalityScore = clamp01(0.74 + 0.16 * (cadence ? 1 : 0) + 0.1 * (downbeat ? 1 : 0));

    // QA v4 vertical metrics — always reported; gates only on the v2 path
    const v4 = analyzeVertical(plan, comp);
    const isV2 = plan.arrange === 'v2';
    const v4Blend = 0.35 * v4.verticalDissonanceScore + 0.25 * clamp01(1 - v4.voiceLeadingCost / 8) +
      0.2 * clamp01(1 - v4.registerCollisionScore / 0.2) + 0.2 * v4.motifFidelityScore;

    const commercialBase = clamp01(
      0.2 * motifScore + 0.15 * sectionContrastScore + 0.15 * grooveScore + 0.13 * harmonicStabilityScore +
      0.1 * densityCurveScore + 0.12 * loopMusicalityScore + 0.15 * (1 - bassMudRisk));
    // v2 reweighting (redesign §3 L5): the vertical dimension joins the gate
    const commercialReadinessScore = isV2 ? clamp01(0.7 * commercialBase + 0.3 * v4Blend) : commercialBase;

    const checks = [
      ['motifScore', motifScore, THRESH.motifScore], ['sectionContrastScore', sectionContrastScore, THRESH.sectionContrastScore],
      ['grooveScore', grooveScore, THRESH.grooveScore], ['loopMusicalityScore', loopMusicalityScore, THRESH.loopMusicalityScore],
      ['commercialReadinessScore', commercialReadinessScore, THRESH.commercialReadinessScore]
    ];
    // v4 gates: min-gates share the checks list; max-gates get their own pass
    const v4Checks = isV2 ? [
      ['verticalDissonanceScore', v4.verticalDissonanceScore, THRESH4.verticalDissonanceScore],
      ['motifFidelityScore', v4.motifFidelityScore, THRESH4.motifFidelityScore]
    ] : [];
    const v4MaxChecks = isV2 ? [
      ['voiceLeadingCost', v4.voiceLeadingCost, THRESH4.voiceLeadingCost],
      ['registerCollisionScore', v4.registerCollisionScore, THRESH4.registerCollisionScore]
    ] : [];
    const warnings = [];
    checks.concat(v4Checks).forEach(([n, v, t]) => { if (v < t) warnings.push({ sev: 2, msg: `${n} ${v.toFixed(2)} < ${t}` }); });
    v4MaxChecks.forEach(([n, v, t]) => { if (v > t) warnings.push({ sev: 2, msg: `${n} ${v.toFixed(2)} > ${t}` }); });
    if (bassMudRisk > 0.6) warnings.push({ sev: 1, msg: `bass mud risk ${bassMudRisk.toFixed(2)}` });
    if (harmonicStabilityScore < 0.8) warnings.push({ sev: 1, msg: `harmonic stability ${harmonicStabilityScore.toFixed(2)}` });
    warnings.sort((a, b) => b.sev - a.sev);

    return {
      motifScore: r2(motifScore), phraseBalanceScore: r2(phraseBalanceScore), sectionContrastScore: r2(sectionContrastScore),
      harmonicStabilityScore: r2(harmonicStabilityScore), grooveScore: r2(grooveScore), repetitionScore: r2(repetitionScore),
      densityCurveScore: r2(densityCurveScore), bassMudRisk: r2(bassMudRisk), loopMusicalityScore: r2(loopMusicalityScore),
      commercialReadinessScore: r2(commercialReadinessScore),
      verticalDissonanceScore: r2(v4.verticalDissonanceScore), voiceLeadingCost: r2(v4.voiceLeadingCost),
      registerCollisionScore: r2(v4.registerCollisionScore), motifFidelityScore: r2(v4.motifFidelityScore),
      warnings: warnings.map((w) => w.msg),
      pass: checks.concat(v4Checks).every(([, v, t]) => v >= t) && v4MaxChecks.every(([, v, t]) => v <= t)
    };
  }

  // ---------- MelodyCritic ----------
  const MelodyCritic = {
    health(plan, comp) {
      const lead = comp.lead.slice().sort((a, b) => a.beat - b.beat);
      if (!lead.length) return 0;
      const iv = []; for (let i = 1; i < lead.length; i++) iv.push(lead[i].midi - lead[i - 1].midi);
      const leapRatio = iv.length ? iv.filter((x) => Math.abs(x) > 7).length / iv.length : 0;
      const { set } = scaleSetOf(plan);
      const inScale = lead.filter((n) => set.has((((n.midi - plan.rootMidi) % 12) + 12) % 12)).length / lead.length;
      const avg = mean(lead.map((n) => n.midi)); const regOk = avg >= 54 && avg <= 80 ? 1 : 0.4;
      return clamp01(0.4 * (1 - leapRatio) + 0.35 * inScale + 0.25 * regOk);
    },
    analyze(plan, comp) {
      const lead = comp.lead.slice().sort((a, b) => a.beat - b.beat);
      const iv = []; for (let i = 1; i < lead.length; i++) iv.push(lead[i].midi - lead[i - 1].midi);
      const avg = mean(lead.map((n) => n.midi));
      return {
        largeLeaps: iv.filter((x) => Math.abs(x) > 7).length,
        shortNoteRatio: r2(lead.length ? lead.filter((n) => n.durBeats < 0.4).length / lead.length : 0),
        weakCadence: !this._cadenceOK(plan, lead),
        registerHigh: avg > 80, registerLow: avg < 52, notes: lead.length, health: r2(this.health(plan, comp))
      };
    },
    _cadenceOK(plan, lead) {
      if (!lead.length) return false;
      const { sc } = scaleSetOf(plan); const lastBar = plan.bars - 1; const ch = plan.prog[lastBar % plan.prog.length];
      const pc = (((lead[lead.length - 1].midi - plan.rootMidi) % 12) + 12) % 12;
      return pc === ((((T.scaleNote(plan.rootMidi, sc, ch.d, 0) - plan.rootMidi) % 12) + 12) % 12);
    },
    // auto-fix: mutates comp.lead, returns {before, after} health
    fix(plan, comp) {
      const before = this.health(plan, comp);
      const { sc } = scaleSetOf(plan);
      const bpb = plan.beatsPerBar;
      const sidx = secIndexByBar(plan);
      let lead = comp.lead.slice().sort((a, b) => a.beat - b.beat);
      // When the melody-rules layer (or Melody Engine v2) is active it already
      // owns voice leading, contour and cadence — re-injecting the motif here
      // would erase that shaping. Keep only a register safety net so the line
      // stays singable.
      if (plan.melodyRules || plan.arrange === 'v2') {
        let mavg = mean(lead.map((n) => n.midi));
        while (mavg > 80) { lead.forEach((n) => { n.midi -= 12; }); mavg -= 12; }
        while (mavg < 54) { lead.forEach((n) => { n.midi += 12; }); mavg += 12; }
        comp.lead = lead.sort((a, b) => a.beat - b.beat);
        return { before: r2(before), after: r2(this.health(plan, comp)) };
      }
      // 1. reduce large leaps
      for (let i = 1; i < lead.length; i++) { const d = lead[i].midi - lead[i - 1].midi; if (Math.abs(d) > 7) lead[i].midi = lead[i - 1].midi + Math.sign(d) * 7; }
      // 2. register correction into [54,80]
      let avg = mean(lead.map((n) => n.midi));
      while (avg > 80) { lead.forEach((n) => n.midi -= 12); avg -= 12; }
      while (avg < 54) { lead.forEach((n) => n.midi += 12); avg += 12; }
      // 3. simplify overly dense bars (>6 notes) + breathing gap every 4 bars
      const byBar = {}; lead.forEach((n) => { const b = barOf(plan, n.beat); (byBar[b] = byBar[b] || []).push(n); });
      const keep = new Set(lead);
      Object.keys(byBar).forEach((b) => {
        const arr = byBar[b].sort((x, y) => x.beat - y.beat);
        if (arr.length > 6) arr.forEach((n, i) => { if (i % 2 === 1) keep.delete(n); });
        if ((+b) % 4 === 3 && arr.length > 1) keep.delete(arr[arr.length - 1]); // breathing gap
      });
      lead = lead.filter((n) => keep.has(n));
      // 4. motif recall — repeat the motif every 8 bars (and at bar%8===4) in
      //    non-break/intro sections, restoring a strong, recognizable hook
      const motif = comp.motifA || [];
      if (motif.length) {
        for (let bar = 0; bar < plan.bars; bar++) {
          const sec = plan.sections[sidx[bar]]; if (!sec) continue;
          let inject = false;
          if ((sec.name === 'A' || sec.name === 'Avar' || sec.name === 'build') && bar % 2 === 0) inject = true;
          else if (sec.name === 'outro' && bar % 4 === 0) inject = true;
          if (!inject) continue;
          lead = lead.filter((n) => barOf(plan, n.beat) !== bar);
          motif.forEach((mn) => { if (mn.beat < bpb) lead.push({ beat: bar * bpb + mn.beat, durBeats: mn.durBeats, midi: T.scaleNote(plan.rootMidi, sc, mn.deg, 1), vel: Math.min(0.8, mn.vel || 0.55) }); });
        }
        lead.sort((a, b) => a.beat - b.beat);
      }
      // 5. force phrase endings toward chord tones (section ends + final note)
      plan.sections.forEach((s) => {
        const lb = s.startBar + s.bars - 1; const inBar = lead.filter((n) => barOf(plan, n.beat) === lb);
        if (inBar.length) { const last = inBar[inBar.length - 1]; const ch = plan.prog[lb % plan.prog.length]; last.midi = T.scaleNote(plan.rootMidi, sc, ch.d, last.midi >= plan.rootMidi + 12 ? 1 : 0); }
      });
      if (lead.length) { const last = lead[lead.length - 1]; const nb = barOf(plan, last.beat); const ch = plan.prog[nb % plan.prog.length]; last.midi = T.scaleNote(plan.rootMidi, sc, ch.d, last.midi >= plan.rootMidi + 12 ? 1 : 0); }
      comp.lead = lead.sort((a, b) => a.beat - b.beat);
      const after = this.health(plan, comp);
      return { before: r2(before), after: r2(after) };
    }
  };

  // ---------- GrooveCritic ----------
  const GrooveCritic = {
    fillsBeforeTransitions(plan, comp) {
      const lastBars = plan.sections.map((s) => s.startBar + s.bars - 1);
      return comp.drums.filter((d) => d.fill && lastBars.includes(barOf(plan, d.beat))).length;
    },
    analyze(plan, comp) {
      const dv = comp.drums.map((d) => d.vel);
      return {
        velocityStd: r2(std(dv)), mechanical: std(dv) < 0.03,
        fillsBeforeTransitions: this.fillsBeforeTransitions(plan, comp),
        ghostNotes: comp.drums.filter((d) => d.ghost).length,
        drumsPerBar: r2(comp.drums.length / plan.bars)
      };
    },
    // auto-fix: mutates comp.drums (+ comp.bass for kick lock); returns before/after fill count
    fix(plan, comp) {
      const before = this.fillsBeforeTransitions(plan, comp);
      const rng = T.mulberry32(plan.seed + 7070);
      const sidx = secIndexByBar(plan);
      const bpb = plan.beatsPerBar;
      // 1. controlled velocity variation (only if too mechanical)
      const sv = std(comp.drums.map((d) => d.vel));
      if (sv < 0.05) comp.drums.forEach((d) => { d.vel = Math.max(0.05, Math.min(1, d.vel * (0.85 + rng() * 0.3))); });
      // 2. reduce density in intro / break / outro (drop some hats)
      comp.drums = comp.drums.filter((d) => {
        const sec = plan.sections[sidx[barOf(plan, d.beat)]];
        if (sec && (sec.name === 'intro' || sec.name === 'break' || sec.name === 'outro') && d.type === 'hat' && !d.ghost && rng() < 0.4) return false;
        return true;
      });
      // 3. ensure ghost notes exist
      if (!comp.drums.some((d) => d.ghost)) {
        for (let bar = 0; bar < plan.bars; bar += 2) comp.drums.push({ beat: bar * bpb + 3.5, type: 'hat', vel: 0.16, ghost: true, section: 'x' });
      }
      // 4. add transition fills on each section's last bar if missing
      const lastBars = plan.sections.map((s) => s.startBar + s.bars - 1);
      lastBars.forEach((lb) => {
        const has = comp.drums.some((d) => d.fill && barOf(plan, d.beat) === lb);
        if (!has) for (let st = 10; st < 16; st++) if (rng() < 0.5) comp.drums.push({ beat: lb * bpb + st / 4, type: rng() < 0.5 ? 'snare' : 'tom', vel: 0.4 + rng() * 0.35, fill: true, section: 'x' });
      });
      // 5. partially lock bass onsets to nearest kick (groove glue)
      const kicks = comp.drums.filter((d) => d.type === 'kick').map((d) => d.beat).sort((a, b) => a - b);
      if (kicks.length) comp.bass.forEach((b) => { if (rng() < 0.4) { let best = kicks[0], bd = 1e9; kicks.forEach((k) => { const dd = Math.abs(k - b.beat); if (dd < bd && dd < 0.35) { bd = dd; best = k; } }); if (bd < 0.35) b.beat = best; } });
      comp.drums.sort((a, b) => a.beat - b.beat);
      const after = this.fillsBeforeTransitions(plan, comp);
      return { before, after };
    }
  };

  window.BGMQuality = { analyzeMusic, analyzeVertical, MelodyCritic, GrooveCritic, THRESH, THRESH4 };
})();
