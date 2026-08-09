/* ============================================================================
   BGM Studio — Arrangement Pass (Composer v2 · Phase 1)
   Post-composition, pre-performance quick wins from 音樂生成邏輯重設計.md:
     A. Voicer: chord/pad stacks get voice-led voicings (nearest inversion,
        minimal per-voice motion) inside a fixed comp register band — instead
        of parallel root-position stacks jumping around.
     B. Diminished substitution: a b5 against the stack's root is dropped
        (root doubled instead) outside styles where ø7 is idiomatic.
     C. Register separation: the lead is lifted out of the comp band (+12)
        when it sits inside it, so melody and chords stop fighting.
   Fully deterministic — pure function of the composed events, NO RNG.
   Gated by plan.arrange === 'v2'; 'legacy' plans pass through byte-identical.
   Exposes window.BGMArrange.
   ========================================================================== */
(function () {
  'use strict';

  const BAND_LO = 50, BAND_HI = 67;                        // comp/chord register band
  const DIM_OK = { jazz: true, lofi: true, bossa: true };  // ø7 is idiomatic here

  function apply(plan, out) {
    if (!plan || plan.arrange !== 'v2' || !out) return out;
    voiceTrack(plan, out.pad);
    voiceTrack(plan, out.chords);
    liftLead(out.lead);
    return out;
  }

  // ---- A+B: voice-led chord stacks -----------------------------------------
  function voiceTrack(plan, arr) {
    if (!arr || !arr.length) return;
    const groups = new Map();
    arr.forEach((ev) => {
      if (ev.voice != null && ev.voice >= 9) return;       // shimmer/echo layers stay put
      const k = +ev.beat.toFixed(4);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ev);
    });
    const beats = Array.from(groups.keys()).sort((a, b) => a - b);
    let prev = null;
    for (const k of beats) {
      const g = groups.get(k).slice().sort((a, b) => a.midi - b.midi);
      if (g.length < 3) continue;                          // arps/dyads: not a stack
      const rootPc = ((g[0].midi % 12) + 12) % 12;         // stacks arrive root-position
      let pcs = [];
      g.forEach((ev) => { const pc = ((ev.midi % 12) + 12) % 12; if (pcs.indexOf(pc) < 0) pcs.push(pc); });
      if (!DIM_OK[plan.composer || 'lofi'] && pcs.length > 2)
        pcs = pcs.filter((pc) => (pc - rootPc + 12) % 12 !== 6);   // drop the b5-vs-root
      const v = choose(pcs, rootPc, prev, g.length);
      for (let i = 0; i < g.length; i++) g[i].midi = v[Math.min(i, v.length - 1)];
      prev = v;
    }
  }

  // Candidate close-position inversions in nearby octaves, scored by register-
  // band fit + per-voice motion from the previous voicing (+ slight compactness
  // bias). Deterministic tie-break (first best wins).
  function choose(pcs, rootPc, prev, want) {
    const ord = pcs.slice().sort((a, b) => ((a - rootPc + 12) % 12) - ((b - rootPc + 12) % 12));
    const n = ord.length;
    let best = null, bestCost = Infinity;
    for (let inv = 0; inv < n; inv++) {
      const seq = ord.slice(inv).concat(ord.slice(0, inv));
      for (let oct = 3; oct <= 5; oct++) {
        const v = [oct * 12 + seq[0]];
        for (let i = 1; i < n; i++) {
          const step = ((seq[i] - v[i - 1]) % 12 + 12) % 12 || 12;
          v.push(v[i - 1] + step);
        }
        while (v.length < want) v.push(v[v.length - n] + 12);   // double from the bottom up
        v.sort((a, b) => a - b);
        let cost = 0;
        v.forEach((m) => { if (m < BAND_LO) cost += (BAND_LO - m) * 3; if (m > BAND_HI) cost += (m - BAND_HI) * 3; });
        if (prev) v.forEach((m) => { let d = 48; prev.forEach((p) => { const x = Math.abs(m - p); if (x < d) d = x; }); cost += d; });
        else cost += Math.abs((v[0] + v[v.length - 1]) / 2 - 58);  // first chord: sit mid-band
        cost += (v[v.length - 1] - v[0]) * 0.05;
        if (cost < bestCost - 1e-9) { bestCost = cost; best = v; }
      }
    }
    return best || [48 + rootPc];
  }

  // ---- C: lead register separation ------------------------------------------
  function liftLead(lead) {
    if (!lead || !lead.length) return;
    const mids = lead.map((n) => n.midi).sort((a, b) => a - b);
    const median = mids[mids.length >> 1];
    if (median >= 65) return;                              // already above the comp band
    const avg = mids.reduce((a, b) => a + b, 0) / mids.length;
    if (avg + 12 > 79) return;                             // stay inside the critic's [54,80] net
    lead.forEach((n) => { n.midi += 12; });
  }

  window.BGMArrange = { apply, BAND_LO, BAND_HI };
})();
