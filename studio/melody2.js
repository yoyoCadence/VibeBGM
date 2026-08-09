/* ============================================================================
   BGM Studio — Melody Engine v2 (Composer v2 · Phase 2)
   Correct-by-construction melody generation from 音樂生成邏輯重設計.md L1+L2:
     · Rhythm CELL BANK per style (16-slot grids with accents) — no more random
       durations; every style speaks its own rhythmic idiom.
     · Skeleton-first pitch: accented onsets = CHORD TONES following a contour
       template (arch apex near the golden section); weak onsets = stepwise
       connectors between skeleton anchors. Dissonance can't be generated.
     · TONAL ANSWER re-anchoring: a motif repeated over a different chord maps
       "k-th chord tone → k-th chord tone" (pure function, no re-rolls), so
       every repeat is recognizably the same motif, re-fitted to the harmony.
     · Question/answer phrase endings (A ends on the dominant, loop ends on the
       tonic with a leading-tone approach).
     · melodyRole per style: 'hook' (a real melody), 'arp' (chord-tone arpeggio
       — always consonant), 'texture' (sparse, long, spacious).
   Deterministic: motif specs from mulberry32(seed); per-note jitter is keyed
   by (progression phase, slot) so identical bars stay byte-identical.
   Replaces out.lead when plan.arrange === 'v2'; legacy plans untouched.
   Exposes window.BGMMelody2.
   ========================================================================== */
(function () {
  'use strict';
  const T = window.BGMTheory;

  // Cells: 16 slots. 'X' = accented onset (chord-tone skeleton), 'x' = onset
  // (stepwise fill), '.' = sustain/rest. Hook cells keep slots 13–15 free so
  // every bar breathes.
  const VOCAB = {
    lofi:      { role: 'hook', center: 72, minDur: 0.4, legato: 0.85, cells: ['X..x....x..X....', '..X...x...xX....', 'X...x..X..x.....', 'X.....x.X...x...', '..X..x..X...x...', 'X..x..X..x......'] },
    cinematic: { role: 'hook', center: 74, minDur: 1.0, legato: 0.95, cells: ['X.......x...X...', 'X.....x.....X...', 'X...........X...', '....X.....X.....', 'X.....X.....x...'] },
    jazz:      { role: 'hook', center: 74, minDur: 0.3, legato: 0.8, swing: true, cells: ['X.x...x.X.x.....', 'X...x.X...x.....', '..X.x...X.x.....', '..x.X...x.X.....', 'X.x.X....x......'] },
    dnb:       { role: 'hook', center: 74, minDur: 0.3, legato: 0.7, cells: ['X..x..X...x.....', 'X..X..x...x.....', '..x.X..x..X.....', '..X..x..X..x....', 'X...x..X..x.x...'] },
    bossa:     { role: 'hook', center: 72, minDur: 0.4, legato: 0.8, cells: ['X..x..X...x.....', 'X..x....X.x.....', '..X...x..Xx.....', 'X...x.X..x......', '..x..X..x.X.....'] },
    synthwave: { role: 'hook', center: 74, minDur: 0.25, legato: 0.7, cells: ['X.x.X...x.x.....', 'X...x.X.x.......', 'X.x...X.x.x.....', 'X.x.x...X.x.....', 'X...X.x...x.....'] },
    classical: { role: 'hook', center: 74, minDur: 0.3, legato: 0.9, cells: ['X.x.x.X.x.x.....', 'X...x.x.X.x.....', 'X.x.X...x...x...', 'X.x.x.x.X...x...', 'X...x.X.x.x.....'] },
    ambient:   { role: 'texture', center: 81, minDur: 1.5, legato: 1.0, cells: ['X.........x.....', '....X.......x...', 'X.......x.......', '......X.....x...', 'X...........x...'] },
    trap:      { role: 'texture', center: 74, minDur: 0.8, legato: 0.9, cells: ['X.....x.....X...', 'X........x......', '...X.....X......', 'X..........x....', '..X.....x.......'] },
    house:     { role: 'arp', center: 74, minDur: 0.25, legato: 0.6, cells: ['..X...x...X...x.', 'X...x...X...x...', '..X..x...X..x...', 'X..x...X..x.....'] },
    corporate: { role: 'arp', center: 74, minDur: 0.3, legato: 0.7, cells: ['X...x...X...x...', 'X.x...x.X.x...x.', 'X...x.x.X...x...', 'X.x.X.x...X.x...'] },
    chiptune:  { role: 'arp', center: 84, minDur: 0.2, legato: 0.7, cells: ['X.x.x.x.X.x.x.x.', 'X..x..x.X..x..x.', 'X.x.X.x.X.x.X.x.', 'X..x.x.X..x.x...'] }
  };

  function applies(plan) { return plan.arrange === 'v2' && !!VOCAB[plan.composer || 'lofi']; }

  function generate(plan, out) {
    if (!applies(plan)) return out;
    const V = VOCAB[plan.composer || 'lofi'];
    const scale = T.SCALES[plan.scaleName] || T.SCALES.dorian;
    const root = plan.rootMidi, bpb = plan.beatsPerBar, L = scale.length;
    const rng = T.mulberry32((plan.seed + 0x4D3232) | 0);
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const idx2midi = (idx) => T.scaleNote(root, scale, idx, 0);

    // keyed jitter: same progression phase + slot → same value (motif identity)
    const progLen = plan.prog.length;
    const kj = (bar, slot, salt) => {
      let h = (plan.seed | 0) ^ 0x4D454C32;
      h = Math.imul(h ^ ((bar % progLen) + 1), 2654435761);
      h = Math.imul(h ^ (slot + 7), 40503);
      h = Math.imul(h ^ (salt + 3), 2246822519);
      return T.mulberry32(h | 0)();
    };

    // nearest octave placement of a scale-degree pitch-class
    // (center is seed-shifted ±2 semitones — register color varies per seed)
    const CONTOURS = ['arch', 'descend', 'rise', 'valley', 'wave'];
    let REG_OFF = 0;   // assigned with the variety draws below
    function nearestIdx(deg, refIdx) {
      const pc = ((deg % L) + L) % L; let best = pc, bd = Infinity;
      for (let k = -2; k <= 5; k++) { const c = pc + k * L; const d = Math.abs(idx2midi(c) - idx2midi(refIdx)); if (d < bd) { bd = d; best = c; } }
      return best;
    }
    function nearCenter(deg) {
      const target = V.center + REG_OFF;
      const pc = ((deg % L) + L) % L; let best = pc, bd = Infinity;
      for (let k = -2; k <= 5; k++) { const c = pc + k * L; const d = Math.abs(idx2midi(c) - target); if (d < bd) { bd = d; best = c; } }
      return best;
    }

    // ---- motif specs + seed variety axes (chosen once per song) -----------
    const mkSpec = () => ({ cell: V.cells[(rng() * V.cells.length) | 0], contour: CONTOURS[(rng() * CONTOURS.length) | 0] });
    const specA = mkSpec(); const specB = mkSpec();
    if (specB.cell === specA.cell && V.cells.length > 1) specB.cell = V.cells[(V.cells.indexOf(specA.cell) + 1) % V.cells.length];
    // variety: which chord tone colors the motif (root/3rd/5th start), where
    // the line sits, how Avar/build develop it, and how arps traverse chords.
    // All axes stay inside chord-tone space — more different, never worse.
    const ctColor = (rng() * 3) | 0;           // 0 root / 1 third / 2 fifth color
    REG_OFF = [-2, 0, 2][(rng() * 3) | 0];     // register color ±2 semitones
    const schedule = (rng() * 3) | 0;          // Avar/build development plan
    const arpPat = (rng() * 4) | 0;            // arp traversal shape

    function parse(cell) {
      const ons = [];
      for (let s = 0; s < 16; s++) { const c = cell[s]; if (c === 'X' || c === 'x') ons.push({ slot: s, accent: c === 'X' }); }
      if (ons.length && !ons.some((o) => o.accent)) ons[0].accent = true;
      return ons;
    }

    // contour template → chord-tone index sequence for k accents (apex ~0.618)
    function contourSeq(contour, k, cts) {
      const top = cts - 1, seq = [];
      if (k === 1) return [(contour === 'descend' || contour === 'valley') ? top : 0];
      if (contour === 'rise') { for (let j = 0; j < k; j++) seq.push(Math.round(j * top / (k - 1))); return seq; }
      if (contour === 'descend') { for (let j = 0; j < k; j++) seq.push(Math.round(top - j * top / (k - 1))); return seq; }
      if (contour === 'wave') { for (let j = 0; j < k; j++) seq.push(j % 2 === 0 ? Math.min(top, j >> 1) : Math.max(0, top - (j >> 1))); return seq; }
      if (contour === 'valley') {
        const dip = Math.max(1, Math.min(k - 1, Math.round(0.5 * (k - 1))));
        for (let j = 0; j < k; j++) seq.push(j <= dip ? Math.round(top - j * top / dip) : Math.round((j - dip) * top / Math.max(1, k - 1 - dip)));
        return seq;
      }
      const apex = Math.max(1, Math.min(k - 1, Math.round(0.618 * (k - 1))));   // arch
      for (let j = 0; j < k; j++) seq.push(j <= apex ? Math.round(j * top / apex) : Math.round(top - (j - apex) * top / (k - apex)));
      return seq;
    }

    // ---- realize one bar (pure fn of spec+chord+bar-phase → motif identity) --
    // ctShift transposes in chord-tone space (the "tonal answer" transform).
    // Notes carry mkey (motif + development params) so QA v4 motifFidelity can
    // compare TRUE repeats of one motif — not accidental rhythm twins.
    function realizeBar(spec, bar, sec, b, o) {
      const mkey = (spec === specA ? 'A' : 'B') + (o.ctShift || 0) + (o.thin ? 't' : '');
      const ch = chordAt(bar);
      const cts = ch.s ? 4 : 3;
      let ons = parse(spec.cell);
      if (o.thin) ons = ons.filter((x) => x.accent);
      if (!ons.length) return [];
      const accIdx = []; ons.forEach((x, i) => { if (x.accent) accIdx.push(i); });
      const seq = contourSeq(spec.contour, accIdx.length, cts);
      const pitches = new Array(ons.length).fill(null);
      // skeleton: k-th accent → chord tone (deg = ch.d + 2*ctIndex)
      let prev = null;
      accIdx.forEach((oi, j) => {
        let ct = seq[j] + (o.ctShift || 0) + ctColor; ct = ((ct % cts) + cts) % cts;
        const deg = ch.d + 2 * ct;
        const idx = (prev == null) ? nearCenter(deg) : nearestIdx(deg, prev);
        pitches[oi] = idx; prev = idx;
      });
      // fills: stepwise interpolation between surrounding skeleton anchors
      for (let a = 0; a <= accIdx.length; a++) {
        const from = a === 0 ? null : pitches[accIdx[a - 1]];
        const to = a === accIdx.length ? null : pitches[accIdx[a]];
        const lo = a === 0 ? 0 : accIdx[a - 1] + 1, hi = a === accIdx.length ? ons.length - 1 : accIdx[a] - 1;
        const m = hi - lo + 1; if (m <= 0) continue;
        for (let i = 0; i < m; i++) {
          const oi = lo + i;
          if (from == null) pitches[oi] = to + (m - i);                                 // pickup: step down into the anchor
          else if (to == null) pitches[oi] = from - (i + 1);                            // tail: step away downward
          else if (from === to) pitches[oi] = from + (kj(bar, ons[oi].slot, 9) < 0.5 ? 1 : -1);  // neighbor
          else pitches[oi] = Math.round(from + (to - from) * (i + 1) / (m + 1));        // passing
        }
      }
      // emit
      const notes = [];
      const energy = sec.energy;
      for (let i = 0; i < ons.length; i++) {
        const slot = ons[i].slot;
        let pos = slot / 4;
        if (V.swing && slot % 4 === 2) pos = Math.floor(pos) + 0.66;                    // swung '&'
        const nextSlot = i + 1 < ons.length ? ons[i + 1].slot : 16;
        const dur = Math.max(V.minDur, (nextSlot - slot) / 4 * V.legato);
        const vel = Math.min(0.85, ((ons[i].accent ? 0.66 : 0.52) + energy * 0.1 + (kj(bar, slot, 1) - 0.5) * 0.08) * (o.velMul || 1));
        notes.push({ beat: bar * bpb + pos, durBeats: dur, midi: idx2midi(pitches[i]), vel: vel, section: sec.name, mkey: mkey, skel: ons[i].accent ? 1 : 0, _idx: pitches[i], _slot: slot });
      }
      return notes;
    }

    // ---- arp role: chord-tone traversal, shape picked by the seed ----------
    function arpBar(spec, bar, sec, o) {
      const mkey = 'arp' + arpPat + (arpPat === 0 || arpPat >= 4 ? ((bar >> 1) % 2) : '') + (o.thin ? 't' : '');
      const ch = chordAt(bar);
      const cts = ch.s ? 4 : 3;
      let ons = parse(spec.cell);
      if (o.thin) ons = ons.filter((x) => x.accent);
      const pend = [];                                    // pendulum: 0,1,2,1 / 0,1,2,3,2,1
      for (let k = 0; k < cts; k++) pend.push(k);
      for (let k = cts - 2; k >= 1; k--) pend.push(k);
      const pick = (i) => {
        if (arpPat === 1) return i % cts;                                  // always up
        if (arpPat === 2) return pend[i % pend.length];                    // pendulum
        if (arpPat === 3) return [0, 2, 1, 3][i % 4] % cts;               // broken thirds
        const up = ((bar >> 1) % 2) === 0;                                 // up/down per 2 bars
        return up ? i % cts : (cts - 1) - (i % cts);
      };
      const notes = []; const energy = sec.energy;
      for (let i = 0; i < ons.length; i++) {
        const deg = ch.d + 2 * pick(i);
        const idx = nearCenter(deg);
        const slot = ons[i].slot;
        const nextSlot = i + 1 < ons.length ? ons[i + 1].slot : 16;
        const dur = Math.max(V.minDur, (nextSlot - slot) / 4 * V.legato);
        const vel = Math.min(0.85, ((ons[i].accent ? 0.62 : 0.5) + energy * 0.1 + (kj(bar, slot, 1) - 0.5) * 0.08) * (o.velMul || 1));
        notes.push({ beat: bar * bpb + slot / 4, durBeats: dur, midi: idx2midi(idx), vel: vel, section: sec.name, mkey: mkey, _idx: idx, _slot: slot });
      }
      return notes;
    }

    // ---- assemble the whole lead --------------------------------------------
    const lead = [];
    const hook = V.role === 'hook';
    for (const sec of plan.sections) {
      const secNotes = [];
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        let bn = [];
        if (sec.name === 'break') bn = [];
        else if (sec.name === 'intro') {
          if (hook && b % 2 === 1) bn = realizeBar(specA, bar, sec, b, { thin: true, velMul: 0.8 });
        } else if (sec.name === 'outro') {
          if (b < sec.bars - 1) bn = (V.role === 'arp') ? arpBar(specA, bar, sec, { velMul: 0.85 }) : realizeBar(specA, bar, sec, b, { velMul: 0.85 });
          else if (hook || V.role === 'texture') {
            // final bar: one long resolution note — the tonic when the last
            // chord contains it, else that chord's root (keeps the cadence
            // both audible and chord-tone-consonant)
            const ch = chordAt(bar);
            const cts = ch.s ? 4 : 3;
            let deg = ch.d;
            for (let k = 0; k < cts; k++) { if ((((ch.d + 2 * k) % L) + L) % L === 0) { deg = 0; break; } }
            const prevN = secNotes.length ? secNotes[secNotes.length - 1] : null;
            const tIdx = nearestIdx(deg, prevN ? prevN._idx : nearCenter(deg));
            if (prevN) prevN._idx = tIdx - 1;                                   // stepwise approach
            bn = [{ beat: bar * bpb, durBeats: bpb * 0.9, midi: idx2midi(tIdx), vel: 0.55, section: sec.name, _idx: tIdx, _slot: 0 }];
          }
        } else if (V.role === 'arp') {
          bn = arpBar(sec.name === 'B' ? specB : specA, bar, sec, { velMul: sec.name === 'build' ? 0.9 + b * 0.05 : 1 });
        } else {
          // development plan (seed-chosen schedule): how Avar and build vary A
          let spec = specA, ctShift = 0, velMul = 1, thin = false;
          if (sec.name === 'Avar') {
            if (schedule === 0) ctShift = (b % 2 === 0) ? 1 : 0;
            else if (schedule === 1) ctShift = 1;
            else thin = (b % 2 === 1);
          } else if (sec.name === 'B') spec = specB;
          else if (sec.name === 'build') { ctShift = schedule === 1 ? 2 : 1; velMul = 0.88 + b * 0.06; }
          bn = realizeBar(spec, bar, sec, b, { ctShift, velMul, thin });
        }
        bn.forEach((n) => secNotes.push(n));
      }
      // question/answer phrase endings (hook styles)
      if (hook && secNotes.length) {
        const last = secNotes[secNotes.length - 1];
        if (sec.name === 'A' || sec.name === 'Avar') last._idx = nearestIdx(4, last._idx);       // half cadence: rest on the dominant
        else if (sec.name === 'B' || sec.name === 'build') last._idx = nearestIdx(chordAt(sec.startBar + sec.bars - 1).d, last._idx); // land on the chord root
        last.midi = idx2midi(last._idx);
      }
      secNotes.forEach((n) => { n.midi = idx2midi(n._idx); delete n._idx; delete n._slot; lead.push(n); });
    }
    lead.sort((a, b) => a.beat - b.beat);
    // final safety: the very last note must be a TRIAD tone of its bar's chord
    // (root/3rd/5th — the loop-cadence definition), whatever section it's in
    if (lead.length) {
      const last = lead[lead.length - 1];
      const ch = chordAt(Math.floor(last.beat / bpb));
      let bestM = last.midi, bd = Infinity;
      for (let k = 0; k < 3; k++) {
        for (let oc = -2; oc <= 5; oc++) {
          const m = idx2midi(ch.d + 2 * k + oc * L);
          const d = Math.abs(m - last.midi);
          if (d < bd) { bd = d; bestM = m; }
        }
      }
      last.midi = bestM;
    }
    out.lead = lead;
    if (out.transformsUsed && out.transformsUsed.indexOf('cadence') < 0) out.transformsUsed.push('cadence');
    return out;
  }

  window.BGMMelody2 = { VOCAB, applies, generate };
})();
