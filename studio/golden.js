/* ============================================================================
   BGM Studio v3 — Golden Seed Regression + Candidate Ranking
   A fixed golden seed set for lofi_cozy, snapshotting (event hash + quality
   scores), diff vs a saved baseline, and N-candidate generation ranked by
   commercialReadinessScore. Symbolic (render-free) so it's fast & repeatable.
   Exposes window.BGMGolden.
   ========================================================================== */
(function () {
  'use strict';
  const SEEDS = [1011, 2027, 3041, 4099, 5087, 6101, 7013, 8093, 9091, 10007,
    11071, 12041, 13063, 14029, 15083, 16001, 17033, 18097, 19087, 20011];

  function scoreOf(o) {
    const q = o.quality;
    return { commercial: q.commercialReadinessScore, loop: q.loopMusicalityScore, motif: q.motifScore, groove: q.grooveScore, contrast: q.sectionContrastScore, pass: q.pass };
  }

  function snapshot(base) {
    base = Object.assign({ preset: 'lofi_cozy', loopSec: 32 }, base || {});
    return {
      version: window.BGMStudio.ENGINE_VERSION,
      seeds: SEEDS.map((seed) => {
        const o = window.BGMStudio.buildOne(Object.assign({}, base, { seed }));
        return { seed, hash: window.BGMStudio.hashEvents(o.perf), score: scoreOf(o) };
      })
    };
  }

  function regression(baseline, base) {
    const cur = snapshot(base);
    const bySeed = {}; if (baseline && baseline.seeds) baseline.seeds.forEach((s) => { bySeed[s.seed] = s; });
    let changed = 0, regressed = 0;
    const rows = cur.seeds.map((s) => {
      const prev = bySeed[s.seed];
      const hashChanged = prev ? prev.hash !== s.hash : true;
      const dCommercial = prev ? +(s.score.commercial - prev.score.commercial).toFixed(2) : null;
      if (hashChanged) changed++;
      if (dCommercial != null && dCommercial < -0.02) regressed++;
      return { seed: s.seed, hashChanged, commercial: s.score.commercial, dCommercial, pass: s.score.pass, loop: s.score.loop };
    });
    return {
      versionChanged: baseline ? baseline.version !== cur.version : true,
      changed, regressed, total: cur.seeds.length, rows, snapshot: cur,
      passCount: cur.seeds.filter((s) => s.score.pass).length
    };
  }

  // generate N candidates from random seeds, ranked by commercialReadinessScore
  function candidates(n, base) {
    base = Object.assign({ preset: 'lofi_cozy', loopSec: 32 }, base || {});
    const list = [];
    for (let i = 0; i < n; i++) {
      const seed = Math.floor(Math.random() * 99999);
      const o = window.BGMStudio.buildOne(Object.assign({}, base, { seed }));
      list.push({ seed, score: scoreOf(o), quality: o.quality });
    }
    list.sort((a, b) => b.score.commercial - a.score.commercial);
    list.forEach((c, i) => { c.rank = i + 1; });
    return list;
  }

  // all 12 Studio presets — used by hashAll/regressAll for full-engine regression
  const ALL_PRESETS = ['lofi_cozy', 'cinematic_epic', 'jazz_lounge', 'ambient_drift', 'house_groove',
    'synthwave_drive', 'trap_night', 'dnb_runner', 'bossa_cafe', 'classical_grand', 'corporate_bright', 'chiptune_8bit'];

  // event-hash fingerprint for every style (seed 4242, loopSec 32). Deterministic
  // → diff vs a saved baseline catches any accidental composition change.
  function hashAll(seed, loopSec) {
    seed = seed == null ? 4242 : seed; loopSec = loopSec || 32;
    const out = { version: window.BGMStudio.ENGINE_VERSION, seed, loopSec, hashes: {} };
    ALL_PRESETS.forEach((preset) => {
      const o = window.BGMStudio.buildOne({ preset, seed, loopSec });
      out.hashes[preset] = window.BGMStudio.hashEvents(o.perf);
    });
    return out;
  }

  // compare current hashAll() against a saved baseline; lists changed styles.
  function regressAll(baseline) {
    const cur = hashAll(baseline && baseline.seed, baseline && baseline.loopSec);
    const changed = [];
    ALL_PRESETS.forEach((p) => {
      const was = baseline && baseline.hashes ? baseline.hashes[p] : null;
      if (was != null && was !== cur.hashes[p]) changed.push(p);
    });
    return { versionChanged: baseline ? baseline.version !== cur.version : true, changed, current: cur };
  }

  window.BGMGolden = { SEEDS, ALL_PRESETS, snapshot, regression, candidates, scoreOf, hashAll, regressAll };
})();
