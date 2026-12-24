/* ============================================================================
   BGM Studio v2 — Layer 1: SongPlan + shared music theory
   Deterministic: build(settings) is a pure function of settings (incl. seed).
   Exposes window.BGMTheory and window.BGMSongPlan.
   ========================================================================== */
(function () {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10],
    pentaMaj: [0, 2, 4, 7, 9], pentaMin: [0, 3, 5, 7, 10]
  };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function scaleNote(rootMidi, scale, idx, baseOct) {
    const L = scale.length;
    const oct = Math.floor(idx / L);
    const semi = scale[((idx % L) + L) % L];
    return rootMidi + baseOct * 12 + oct * 12 + semi;
  }
  function buildChord(rootMidi, scale, deg, seventh, baseOct) {
    const steps = seventh && scale.length >= 7 ? [0, 2, 4, 6] : [0, 2, 4];
    return steps.map((st) => scaleNote(rootMidi, scale, deg + st, baseOct));
  }
  // inverse of scaleNote: the scale index whose pitch is nearest `midi`.
  // Used by the melody-rules layer to work in scale-degree space and convert
  // back. Deterministic; ties resolve to the lower index.
  function scaleIndexOf(rootMidi, scale, midi) {
    const L = scale.length; let best = 0, bd = Infinity;
    for (let idx = -2 * L; idx <= 5 * L; idx++) {
      const d = Math.abs(scaleNote(rootMidi, scale, idx, 0) - midi);
      if (d < bd) { bd = d; best = idx; }
    }
    return best;
  }

  window.BGMTheory = { mulberry32, SCALES, mtof, scaleNote, buildChord, scaleIndexOf };

  // ---- arrangement templates --------------------------------------------
  // Canonical full song = 24 bars; required sections all present.
  const FULL = [
    ['intro', 2], ['A', 4], ['Avar', 4], ['B', 4], ['break', 2], ['build', 2], ['A', 4], ['outro', 2]
  ];
  // section-level intensity (0..1) drives density/arrangement
  const SECTION_ENERGY = { intro: 0.35, A: 0.7, Avar: 0.75, B: 0.85, break: 0.25, build: 0.9, outro: 0.4 };

  function buildSections(bars) {
    const mk = (name, startBar, len) => ({ name, startBar, bars: len, energy: SECTION_ENERGY[name] });
    if (bars <= 3) return [mk('A', 0, bars)];
    if (bars < 8) {
      // short loop: intro / A / outro
      const secs = []; let bar = 0;
      const add = (n, l) => { secs.push(mk(n, bar, l)); bar += l; };
      add('intro', 1); add('A', bars - 2); add('outro', 1);
      return secs;
    }
    // full arrangement — proportional allocation so every section appears
    const slots = [['intro', 1], ['A', 2], ['Avar', 2], ['B', 2], ['break', 1], ['build', 1], ['A', 2], ['outro', 1]];
    const weights = slots.map((s) => s[1]); const wsum = weights.reduce((a, b) => a + b, 0);
    const alloc = slots.map(() => 1);                 // min 1 bar each
    const rem = bars - slots.length;
    const frac = weights.map((w) => rem * w / wsum);
    frac.forEach((f, i) => { alloc[i] += Math.floor(f); });
    let left = bars - alloc.reduce((a, b) => a + b, 0);
    const order = frac.map((f, i) => [f - Math.floor(f), i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0; k < left; k++) alloc[order[k % order.length][1]]++;
    const sections = []; let bar = 0;
    slots.forEach((s, i) => { sections.push(mk(s[0], bar, alloc[i])); bar += alloc[i]; });
    return sections;
  }

  // ---- curated progression pools (Composer v2 · Phase 1) ------------------
  // 3 road-tested loops per style; the seed picks ONE (the style's own prog
  // ~50% of the time). Replaces the old random ±1-degree mutation, which could
  // land on accidental diminished chords / aimless progressions.
  const PP = (degs, s) => degs.map((d) => ({ d, s: !!s }));
  const PROG_POOLS = {
    lofi_cozy:        [PP([1, 4, 0, 5], 1), PP([0, 3, 0, 3], 1), PP([0, 6, 3, 4], 1), PP([3, 4, 0, 0], 1)],
    cinematic_epic:   [PP([5, 3, 0, 4], 1), PP([0, 5, 2, 6], 1), PP([0, 6, 5, 4], 1), PP([5, 4, 0, 3], 1)],
    jazz_lounge:      [PP([1, 4, 0, 5], 1), PP([0, 5, 1, 4], 1), PP([2, 5, 1, 4], 1), PP([0, 2, 1, 4], 1)],
    ambient_drift:    [PP([0, 3, 5, 4], 0), PP([0, 3], 0), PP([0, 2, 4, 3], 0), PP([0, 5], 0)],
    house_groove:     [PP([5, 3, 0, 4], 1), PP([0, 3, 4, 3], 1), PP([0, 6, 3, 4], 1), PP([5, 0, 3, 4], 1)],
    synthwave_drive:  [PP([0, 5, 3, 4], 0), PP([0, 6, 5, 4], 0), PP([0, 3, 5, 6], 0), PP([5, 6, 0, 4], 0)],
    trap_night:       [PP([0, 0, 5, 3], 0), PP([0, 5, 3, 4], 0), PP([0, 6, 5, 4], 0), PP([0, 3, 0, 5], 0)],
    dnb_runner:       [PP([0, 5, 3, 4], 0), PP([0, 6, 5, 4], 0), PP([0, 3, 5, 4], 0), PP([5, 3, 0, 4], 0)],
    bossa_cafe:       [PP([1, 4, 0, 5], 1), PP([0, 5, 1, 4], 1), PP([0, 2, 1, 4], 1), PP([1, 4, 0, 3], 1)],
    classical_grand:  [PP([0, 5, 3, 4], 1), PP([0, 5, 2, 6], 1), PP([0, 3, 0, 4], 1), PP([0, 4, 5, 0], 1)],
    corporate_bright: [PP([0, 4, 5, 3], 1), PP([0, 5, 3, 4], 1), PP([0, 3, 4, 3], 1), PP([3, 0, 4, 5], 1)],
    chiptune_8bit:    [PP([0, 4, 5, 3], 0), PP([0, 5, 3, 4], 0), PP([0, 3, 0, 4], 0), PP([0, 6, 4, 5], 0)]
  };

  // ---- SongPlan ----------------------------------------------------------
  function build(settings) {
    const preset = (window.BGM_PRESETS && window.BGM_PRESETS[settings.preset]) || (window.BGM_PRESETS && window.BGM_PRESETS.lofi_cozy) || {};
    const seed = settings.seed | 0;
    const rng = mulberry32(seed + 99173);

    const bpm = settings.bpm || preset.bpm || 78;
    const beatsPerBar = preset.beatsPerBar || 4;
    const keyIndex = settings.keyIndex != null ? settings.keyIndex : (preset.keyIndex || 0);
    const scaleName = settings.scale || preset.scale || 'dorian';
    const scale = SCALES[scaleName] || SCALES.dorian;

    // base musical params (preset/settings), then apply mood-seed deltas.
    // Deterministic: deltas are fixed table values (no RNG), so golden hashes
    // for a given moodSeeds set stay stable; empty moodSeeds = unchanged.
    let density = settings.density != null ? settings.density : (preset.density != null ? preset.density : 0.55);
    let moodV = settings.mood != null ? settings.mood : (preset.mood != null ? preset.mood : 0.45);
    let swing = settings.swing != null ? settings.swing : (preset.swing != null ? preset.swing : 0.62);
    let reverb = settings.reverb != null ? settings.reverb : (preset.reverb != null ? preset.reverb : 0.4);
    let bpmV = bpm, modeBias = null, tension = 0;
    const seeds = (settings.moodSeeds || []).map((id) => (window.BGM_MOODS || []).find((m) => m.id === id)).filter(Boolean);
    if (seeds.length) {
      let bD = 0, dD = 0, mD = 0, rD = 0, sD = 0, maj = 0, min = 0, tD = 0;
      seeds.forEach((s) => { const a = s.adj || {}; bD += a.bpm || 0; dD += a.density || 0; mD += a.mood || 0; rD += a.reverb || 0; sD += a.swing || 0; tD += a.tension || 0; if (a.mode === 'major') maj++; else if (a.mode === 'minor') min++; });
      const n = seeds.length;
      bpmV = Math.max(40, Math.min(220, bpm + Math.round(bD / n)));
      density = Math.max(0, Math.min(1, density + dD / n));
      moodV = Math.max(0, Math.min(1, moodV + mD / n));
      swing = Math.max(0.5, Math.min(0.75, swing + sD / n));
      reverb = Math.max(0, Math.min(1, reverb + rD / n));
      tension = Math.max(0, Math.min(1, tD / n));
      if (maj > min) modeBias = 'major'; else if (min > maj) modeBias = 'minor';
    }
    // purpose (where the BGM is used) — composition-layer deltas, coexists with
    // MixTarget. Deterministic table values; 'general'/none = unchanged.
    let drumsOff = false;
    const purpose = (window.BGM_PURPOSES || []).find((p) => p.id === settings.purpose);
    if (purpose && purpose.adj) {
      const a = purpose.adj;
      bpmV = Math.max(40, Math.min(220, bpmV + (a.bpm || 0)));
      density = Math.max(0, Math.min(1, density + (a.density || 0)));
      moodV = Math.max(0, Math.min(1, moodV + (a.mood || 0)));
      reverb = Math.max(0, Math.min(1, reverb + (a.reverb || 0)));
      if (a.drumsOff) drumsOff = true;
    }

    const want = settings.loopSec || preset.loopSec || 32;
    const barSec = (60 / bpmV) * beatsPerBar;
    const bars = Math.max(2, Math.round(want / barSec));
    const sections = buildSections(bars);
    const loopSec = bars * barSec;

    // melody-rules layer (opt-in). When absent, every downstream path is
    // byte-identical to before, so golden hashes are unaffected. A preset NAME
    // ('pleasant'|'classical'|...) resolves to a full rules object here so the
    // plan stays a pure function of settings.
    let melodyRules = settings.melodyRules || null;
    if (!melodyRules && settings.melodyPreset && settings.melodyPreset !== 'free' && window.BGMMelodyRules) {
      melodyRules = window.BGMMelodyRules.defaultsFor(settings.melodyPreset);
    }

    // chord progression with seeded variant (keeps preset character)
    let prog = (preset.prog || [{ d: 1, s: true }, { d: 4, s: true }, { d: 0, s: true }, { d: 5, s: true }]).map((c) => ({ ...c }));
    // A named progression preset (Axis / Pachelbel / Royal Road / ...) overrides
    // the style's prog and skips the seeded variant so the chosen, road-tested
    // loop stays recognizable. Still fully deterministic.
    let progFromPreset = false;
    if (melodyRules && melodyRules.progressionPreset && window.BGMMelodyRules) {
      const degs = window.BGMMelodyRules.resolveProgression(melodyRules.progressionPreset);
      if (degs && degs.length) { prog = degs.map((d) => ({ d, s: true })); progFromPreset = true; }
    }
    // a progression typed in the melody panel (degrees, 0-based) wins over a named preset; like a preset
    // it skips the seeded variant, so it stays deterministic and is absent from the golden paths
    if (melodyRules && Array.isArray(melodyRules.progressionCustom) && melodyRules.progressionCustom.length) {
      const degs = melodyRules.progressionCustom.filter((d) => Number.isInteger(d) && d >= 0 && d < 7).slice(0, 16);
      if (degs.length) { prog = degs.map((d) => ({ d, s: true })); progFromPreset = true; }
    }
    const arrange = settings.arrange === 'legacy' ? 'legacy' : 'v2';
    if (!progFromPreset) {
      if (arrange === 'v2') {
        // Composer v2: pick UNIFORMLY from the curated pool — every seed rolls
        // the progression die fairly (no bias to the style's house prog), and
        // ~28% of seeds double the harmonic rhythm (each chord held 2 bars) for
        // a genuinely different feel at zero quality risk.
        const pool = PROG_POOLS[settings.preset] || [prog];
        const idx = Math.floor(rng() * pool.length);
        prog = (pool[Math.min(idx, pool.length - 1)] || pool[0]).map((c) => ({ ...c }));
        if (prog.length <= 4 && bars >= 12 && rng() < 0.28) {
          const slow = []; prog.forEach((c) => { slow.push({ ...c }, { ...c }); }); prog = slow;
        }
      } else {
        const variant = Math.floor(rng() * 3);
        if (variant === 1 && prog.length > 1) { const k = 1 + Math.floor(rng() * (prog.length - 1)); prog = prog.slice(k).concat(prog.slice(0, k)); }
        else if (variant === 2 && prog.length > 1) { const i = Math.floor(rng() * prog.length); prog[i].d = (((prog[i].d + (rng() < 0.5 ? 1 : -1)) % scale.length) + scale.length) % scale.length; }
      }
    }

    return {
      version: 2,
      seed, style: settings.style || 'lofi', preset: settings.preset || 'lofi_cozy',
      license: preset.license || { type: 'placeholder', note: 'engine output is royalty-free; swap in CC0/user samples via manifest' },
      bpm: bpmV, beatsPerBar, key: { index: keyIndex, name: (window.BGM_KEYS || ['C'])[keyIndex] || 'C' },
      scaleName, rootMidi: 48 + keyIndex,
      bars, sections, loopSec, barSec, sampleRate: 44100,
      ...(Array.isArray(settings.hitBeats) && settings.hitBeats.length ? { hitBeats: settings.hitBeats.filter((b) => Number.isInteger(b) && b >= 0).slice(0, 32) } : {}),
      ...(Array.isArray(settings.hitBeats) && settings.hitBeats.length && settings.hitFill === true ? { hitFill: true } : {}),
      prog,
      density: density,
      mood: moodV,
      swing: swing,
      reverb: reverb,
      moodSeeds: (settings.moodSeeds || []).slice(),
      purpose: settings.purpose || 'general',
      instSwap: (settings.instSwap && Object.keys(settings.instSwap).length) ? Object.assign({}, settings.instSwap) : null,
      modeBias: modeBias, tension: tension,
      melodyRules: melodyRules,
      drums: settings.drums !== false && !drumsOff,
      arrange: arrange,
      composer: preset.composer || 'lofi',
      feel: preset.feel || null,
      meta: { engine: 'BGM Studio v2', createdAt: 'deterministic' }
    };
  }

  window.BGMSongPlan = { build, buildSections, SECTION_ENERGY };
})();
