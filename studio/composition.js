/* ============================================================================
   BGM Studio v2 — Layer 2: CompositionEngine (motif-first) + PerformanceEngine
   Composition = "what notes" (beats).  Performance = "how it's played" (sec +
   swing + microtiming + humanize).  Both deterministic from plan.seed.
   Exposes window.BGMComposition and window.BGMPerformance.
   ========================================================================== */
(function () {
  'use strict';
  const T = window.BGMTheory;

  // ---------- motif helpers ----------
  function makeMotif(rng, lengthBeats) {
    const notes = []; let deg = [0, 2, 4][(rng() * 3) | 0]; let t = 0;
    while (t < lengthBeats - 0.01) {
      let d = [0.5, 1, 1, 1.5, 0.5][(rng() * 5) | 0];
      if (t + d > lengthBeats) d = lengthBeats - t;
      if (rng() < 0.18 && t > 0) { t += d; continue; } // rest
      const step = [-2, -1, 0, 1, 2][(rng() * 5) | 0];
      deg = Math.max(-3, Math.min(9, deg + step));
      notes.push({ beat: t, durBeats: Math.max(0.25, d * 0.92), deg, vel: 0.5 + rng() * 0.3 });
      t += d;
    }
    if (!notes.length) notes.push({ beat: 0, durBeats: 1, deg: 0, vel: 0.6 });
    return notes;
  }
  const transpose = (m, k) => m.map((n) => ({ ...n, deg: n.deg + k }));
  const rhythmAug = (m, f) => m.map((n) => ({ ...n, beat: n.beat * f, durBeats: n.durBeats * f })).filter((n) => n.beat < 4);

  // ---------- CompositionEngine ----------
  // Dispatch to the per-style composer, then (opt-in) run the melody-rules
  // layer. When plan.melodyRules is absent, output is byte-identical to before
  // (golden hashes unaffected).
  function compose(plan) {
    const out = composeRaw(plan);
    // Composer v2 Phase 2: correct-by-construction melody (cell bank + chord-
    // tone skeleton + tonal answer). Replaces the random-walk lead entirely;
    // no-op when plan.arrange !== 'v2'.
    const mel2 = window.BGMMelody2 && window.BGMMelody2.applies(plan);
    if (mel2) window.BGMMelody2.generate(plan, out);
    // melody-rules layer: with melody2 active only the polyphony features
    // (canon echo) still apply — pitch shaping is already built-in.
    if (plan.melodyRules && window.BGMMelodyRules) window.BGMMelodyRules.apply(plan, out, { leadDone: !!mel2 });
    // Composer v2 Phase 1: voice-led chord voicings + register separation.
    if (window.BGMArrange) window.BGMArrange.apply(plan, out);
    return out;
  }
  function composeRaw(plan) {
    if (plan.composer === 'cinematic') return composeCinematic(plan);
    if (plan.composer === 'jazz') return composeJazz(plan);
    if (plan.composer === 'ambient') return composeAmbient(plan);
    if (plan.composer === 'house') return composeHouse(plan);
    if (plan.composer === 'synthwave') return composeSynthwave(plan);
    if (plan.composer === 'trap') return composeTrap(plan);
    if (plan.composer === 'dnb') return composeDnB(plan);
    if (plan.composer === 'bossa') return composeBossa(plan);
    if (plan.composer === 'classical') return composeClassical(plan);
    if (plan.composer === 'corporate') return composeCorporate(plan);
    if (plan.composer === 'chiptune') return composeChiptune(plan);
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.dorian;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};

    const motifA = makeMotif(rng, bpb);               // 1-bar primary motif
    const motifB = transpose(makeMotif(rng, bpb), 2); // contrasting motif (higher)
    transformsUsed.motif = true;

    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };

    function chordAt(bar) { return plan.prog[bar % plan.prog.length]; }
    function deg2midi(deg, oct) { return T.scaleNote(root, scale, deg, oct); }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, ch.s, 0);
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // PAD — sustain when section has body
        if (energy > 0.3 && sec.name !== 'break') {
          chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.4, section: sec.name, voice: i }));
        }
        // CHORDS — soft syncopated comp (lo-fi feel: 1, 2.5, 3.5)
        if (energy > 0.25) {
          const steps = sec.name === 'build' ? [0, 4, 8, 12] : [0, 6, 10];
          steps.forEach((st) => {
            if (st !== 0 && rng() > 0.4 + energy * 0.4) return;
            chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + st / 4, durBeats: 1.4, midi: m + 12, vel: 0.4, section: sec.name, voice: i }));
          });
        }
        // BASS — root + fifth/approach
        const bassRoot = chMidis[0] - 12;
        out.bass.push({ beat: beat0, durBeats: 1.6, midi: bassRoot, vel: 0.8, section: sec.name });
        if (energy > 0.3) {
          let n2 = bassRoot;
          if (rng() < 0.5) n2 = deg2midi(ch.d + 4, -1); // fifth
          else if (rng() < 0.4) n2 = deg2midi(ch.d + 1, -1); // approach
          out.bass.push({ beat: beat0 + 2, durBeats: 1.4, midi: n2, vel: 0.7, section: sec.name });
        }

        // MELODY — motif-first, section-aware transforms
        if (sec.name !== 'break') {
          let phrase = null, oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = (b % 2 === 0) ? transpose(motifA, 1) : rhythmAug(motifA, 1.5); mark('transpose'); mark('rhythmic'); }
          else if (sec.name === 'B') { phrase = motifB; oct = 1; mark('contrast'); }
          else if (sec.name === 'build') { phrase = motifA.concat(transpose(motifA, 2).map((n) => ({ ...n, beat: n.beat + 0.25 }))); mark('density'); }
          else if (sec.name === 'intro') { phrase = (b % 2 === 1) ? motifA.filter((_, i) => i % 2 === 0) : null; }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              let midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.8 + b * 0.06 : 1);
              out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi, vel: Math.min(0.85, v), section: sec.name });
            });
            // cadence: resolve final note of a section to the chord root
            if (lastBarOfSec && out.lead.length) {
              const last = out.lead[out.lead.length - 1];
              last.midi = deg2midi(ch.d, oct); mark('cadence');
            }
          }
        }

        // DRUMS — with ghost notes + section-gated; fills on last bar of section
        if (plan.drums && energy > 0.28) {
          drumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
        }
      }
    }
    function mark(x) { if (!transformsUsed[x]) { transformsUsed[x] = true; out.transformsUsed.push(x); } }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  // ---------- CinematicComposer (HQ style #2) ----------
  // Sustained string beds + seventh chords, sparse expressive piano motif,
  // long cello/sub roots, and an orchestral percussion bed (boom / timpani /
  // cymbal swells) that grows with section energy. Straight feel (no swing).
  function composeCinematic(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.minor;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 3);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, true, 0); // lush sevenths
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // STRING BED — full sustained chord every bar; octave shimmer when big
        chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.99, midi: m + 12, vel: 0.32 + energy * 0.3, section: sec.name, voice: i }));
        if (energy >= 0.7) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.99, midi: m + 24, vel: 0.2 + energy * 0.2, section: sec.name, voice: i + 9 }));

        // SHORT STRING STABS — rhythmic drive in B / build
        if (sec.name === 'build' || sec.name === 'B') {
          [0, 8].forEach((st) => chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + st / 4, durBeats: 1.9, midi: m + 12, vel: 0.36 + energy * 0.2, section: sec.name, voice: i })));
        }

        // LOW STRINGS / SUB — R9: pulse like Live (short decaying root + soft
        // re-articulation + gap), not a wall-to-wall hold. The 2026-07 blind
        // tests flagged the 100%-coverage sustained low drone as fatiguing.
        const bassRoot = chMidis[0] - 12;
        out.bass.push({ beat: beat0, durBeats: 1.7, midi: bassRoot, vel: 0.6 + energy * 0.2, section: sec.name });
        out.bass.push({ beat: beat0 + 2, durBeats: 1.5, midi: bassRoot, vel: 0.48 + energy * 0.16, section: sec.name });

        // PIANO MELODY — sparse, long, motif-first
        if (sec.name !== 'break') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = (b % 2 === 0) ? transpose(motifA, 2) : rhythmAug(motifA, 1.5); mark('transpose'); mark('rhythmic'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = motifA.concat(transpose(motifA, 4).map((n) => ({ ...n, beat: n.beat + 0.5 }))); mark('density'); }
          else if (sec.name === 'intro') { phrase = (b % 2 === 1) ? motifA.filter((_, i) => i % 2 === 0) : null; }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              const midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.7 + b * 0.08 : 0.85);
              out.lead.push({ beat: beat0 + n.beat, durBeats: Math.max(n.durBeats, 0.8), midi, vel: Math.min(0.8, v), section: sec.name });
            });
            if (lastBarOfSec && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); last.durBeats = bpb * 0.9; mark('cadence'); }
          }
        }

        // ORCHESTRAL PERCUSSION — grows with energy
        if (plan.drums) cineDrumBar(out.drums, rng, bar, bpb, energy, sec.name, b === 0, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  // ---------- JazzComposer (HQ style #3) ----------
  // Swung triplet feel baked into note positions (preset stays straight in
  // Performance). Walking bass (quarter-notes), off-beat seventh-chord comping
  // on Rhodes, ride "spang-a-lang" pattern, brush snare + hat-foot on 2 & 4,
  // and a motif-first piano melody. ii–V–I leaning sevenths.
  function composeJazz(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.major;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const SW = 0.66; // swung 'and' position (triplet)
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const next = chordAt(bar + 1);
        const chMidis = T.buildChord(root, scale, ch.d, true, 0); // sevenths
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // WALKING BASS — a note on every beat, chord tones + chromatic approach to next
        const chTones = [ch.d, ch.d + 2, ch.d + 4, ch.d + 6];
        for (let beat = 0; beat < bpb; beat++) {
          let deg;
          if (beat === 0) deg = ch.d;                              // root on the downbeat
          else if (beat === bpb - 1) deg = next.d - 1;             // leading approach into next bar
          else deg = chTones[(beat * 2) % chTones.length];        // arpeggiate the seventh
          const midi = deg2midi(deg, -1);
          out.bass.push({ beat: beat0 + beat, durBeats: 0.92, midi, vel: 0.62 + (beat === 0 ? 0.16 : 0) + rng() * 0.1, section: sec.name });
        }

        // COMPING — Rhodes seventh-chord stabs on off-beats (swung), sparser when calm
        if (energy > 0.3) {
          const slots = sec.name === 'build' ? [0 + SW, 1 + SW, 2 + SW, 3 + SW] : [0 + SW, 2 + SW];
          slots.forEach((pos) => {
            if (rng() > 0.45 + energy * 0.45) return;
            chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + pos, durBeats: 0.45, midi: m + 12, vel: 0.3 + energy * 0.18 + rng() * 0.06, section: sec.name, voice: i }));
          });
        }

        // PIANO MELODY — motif-first, section-aware (same transform vocabulary)
        if (sec.name !== 'break') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = (b % 2 === 0) ? transpose(motifA, 1) : rhythmAug(motifA, 1.5); mark('transpose'); mark('rhythmic'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'intro') { phrase = (b % 2 === 1) ? motifA.filter((_, i) => i % 2 === 0) : null; }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              let beat = n.beat; const frac = beat - Math.floor(beat);   // swing melodic 'and's onto triplet
              if (Math.abs(frac - 0.5) < 0.01) beat = Math.floor(beat) + SW;
              const midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.78 + b * 0.06 : 0.9);
              out.lead.push({ beat: beat0 + beat, durBeats: n.durBeats, midi, vel: Math.min(0.82, v), section: sec.name });
            });
            mark('cadence');
            // resolve to a chord tone only at the loop's true end (keeps mid-loop motif contour intact)
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }

        // DRUMS — ride 'spang-a-lang' + brush snare/hat-foot on 2 & 4
        if (plan.drums && energy > 0.22) jazzDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  // ---------- AmbientComposer (HQ style #4) ----------
  // Slow evolving pad beds (held 2 bars), a sub drone root, a sparse bell motif
  // that floats with lots of rest, and a soft pulse bed (felt kick + shaker +
  // rim) so the groove still reads. Pentatonic-leaning, very spacious.
  function composeAmbient(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.pentaMaj;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, false, 0);
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // PAD BED — long sustained chord (held two bars when possible), octave shimmer
        if (b % 2 === 0) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * Math.min(2, sec.bars - b) * 0.99, midi: m + 12, vel: 0.34 + energy * 0.2, section: sec.name, voice: i }));
        if (energy >= 0.7 && b % 2 === 0) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.99, midi: m + 24, vel: 0.16, section: sec.name, voice: i + 9 }));

        // SUB DRONE — R9: leave air at the bar tail (drone character stays,
        // the low band stops pressing for ~30% of every bar)
        out.bass.push({ beat: beat0, durBeats: bpb * 0.72, midi: chMidis[0] - 12, vel: 0.44 + energy * 0.15, section: sec.name });

        // BELL MOTIF — sparse, lots of space, motif-first
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 2 : 1); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = motifA; mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            const dense = sec.name === 'build';
            phrase.forEach((n, i) => {
              if (n.beat >= bpb || (!dense && i % 2 === 1)) return;   // thin for space, but keep build full
              const midi = deg2midi(n.deg, oct + 1);
              out.lead.push({ beat: beat0 + n.beat, durBeats: Math.max(n.durBeats, dense ? 0.9 : 1.5), midi, vel: Math.min(0.7, n.vel * 0.8), section: sec.name });
            });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct + 1); }
          }
        }

        // SOFT PULSE BED — felt kick on 1, shaker on off-beats, rim accents (none in break)
        if (plan.drums && energy > 0.3) ambientDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  function ambientDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const soft = energy < 0.5;
    const busy = energy >= 0.8;
    arr.push({ beat: beat0, type: 'kick', vel: 0.22 + energy * 0.16, section: sec, ghost: soft });   // felt pulse on 1
    if (!soft) arr.push({ beat: beat0 + 2, type: 'kick', vel: 0.18 + energy * 0.12, section: sec, ghost: true });
    for (let beat = 0; beat < bpb; beat++) {                                                          // shaker on off-beats
      if (soft && beat % 2 === 1) continue;
      arr.push({ beat: beat0 + beat + 0.5, type: 'shaker', vel: 0.16 + energy * 0.18 + rng() * 0.08, section: sec, ghost: true });
      if (busy) arr.push({ beat: beat0 + beat + 0.25, type: 'shaker', vel: 0.12 + rng() * 0.08, section: sec, ghost: true });   // denser when driving
    }
    if (!soft && rng() < 0.5 + energy * 0.3) arr.push({ beat: beat0 + 2, type: 'rim', vel: 0.18 + rng() * 0.12, section: sec, ghost: true });
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.4) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'shaker' : 'rim', vel: 0.2 + rng() * 0.2, section: sec, fill: true });
  }

  // ---------- HouseComposer (HQ style #5) ----------
  // Four-on-the-floor kick, off-beat open hats, claps on 2 & 4, off-beat seventh
  // chord stabs, a rolling pluck bassline, and a pluck lead motif. Energy-scaled
  // sections give clear intro / break / build dynamics. Straight feel.
  function composeHouse(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.dorian;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, true, 0); // seventh stabs
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // WARM PAD — sustained under the stabs in fuller sections
        if (energy >= 0.6) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.22, section: sec.name, voice: i }));

        // CHORD STABS — classic house off-beat ('and' of each beat)
        if (energy > 0.3 && sec.name !== 'break') {
          const slots = energy >= 0.7 ? [0.5, 1.5, 2.5, 3.5] : [0.5, 2.5];
          slots.forEach((pos) => {
            if (rng() > 0.55 + energy * 0.4) return;
            chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + pos, durBeats: 0.4, midi: m + 12, vel: 0.3 + energy * 0.16 + rng() * 0.06, section: sec.name, voice: i }));
          });
        }

        // ROLLING BASS — root-driven off-beat pulse (skips the kick on the beat)
        if (sec.name !== 'break') {
          const bRoot = chMidis[0] - 12;
          const pat = energy >= 0.7 ? [0.5, 1, 1.5, 2.5, 3, 3.5] : [0.5, 1.5, 2.5, 3.5];
          pat.forEach((pos) => {
            let midi = bRoot;
            if (rng() < 0.3) midi = deg2midi(ch.d + 4, -1);
            out.bass.push({ beat: beat0 + pos, durBeats: 0.4, midi, vel: 0.6 + energy * 0.18 + rng() * 0.08, section: sec.name });
          });
        }

        // PLUCK LEAD — motif-first
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 1 : 2); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              const midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.78 + b * 0.06 : 0.88);
              out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi, vel: Math.min(0.8, v), section: sec.name });
            });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }

        // DRUMS — four-on-floor + off-beat open hats + claps
        if (plan.drums && energy > 0.2) houseDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  function houseDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const soft = energy < 0.4;        // intro / break → drop the four-floor
    for (let beat = 0; beat < bpb; beat++) {
      if (!soft) arr.push({ beat: beat0 + beat, type: 'kick', vel: 0.8 + (beat === 0 ? 0.12 : 0) + rng() * 0.05, section: sec });   // four-on-the-floor
      arr.push({ beat: beat0 + beat + 0.5, type: 'ohat', vel: (soft ? 0.3 : 0.42) + energy * 0.16 + rng() * 0.06, section: sec });   // off-beat open hats
      if (!soft && energy >= 0.7) { arr.push({ beat: beat0 + beat + 0.25, type: 'hat', vel: 0.2 + rng() * 0.08, section: sec, ghost: true }); arr.push({ beat: beat0 + beat + 0.75, type: 'hat', vel: 0.2 + rng() * 0.08, section: sec, ghost: true }); }
    }
    if (!soft) { arr.push({ beat: beat0 + 1, type: 'clap', vel: 0.5 + energy * 0.2, section: sec }); arr.push({ beat: beat0 + 3, type: 'clap', vel: 0.5 + energy * 0.2, section: sec }); }   // claps on 2 & 4
    if (rng() < 0.4 * energy) arr.push({ beat: beat0 + 3.75, type: 'hat', vel: 0.16, section: sec, ghost: true });
    if (fill) for (let st = 12; st < 16; st++) if (rng() < 0.4 + energy * 0.3) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'clap' : 'tom', vel: 0.4 + rng() * 0.3, section: sec, fill: true });
  }

  // ---------- SynthwaveComposer (HQ style #6) ----------
  // Driving 16th-note arpeggiated bass, gated lush pad, a bright saw lead motif,
  // and punchy 80s gated drums (kick on 1&3, big snare on 2&4). Straight feel.
  function composeSynthwave(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.minor;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, false, 0);
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // GATED PAD — sustained chord, rhythmically gated (8th pulses) in fuller sections
        if (energy > 0.3) {
          if (energy >= 0.6) { for (let st = 0; st < 8; st++) chMidis.forEach((m, i) => out.pad.push({ beat: beat0 + st * 0.5, durBeats: 0.4, midi: m + 12, vel: 0.28 + energy * 0.12, section: sec.name, voice: i })); }
          else chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.3, section: sec.name, voice: i }));
        }

        // ARPEGGIATED BASS — driving 16th root/octave pulse (the synthwave engine)
        if (sec.name !== 'break') {
          const bRoot = chMidis[0] - 12;
          const steps = energy >= 0.5 ? 16 : 8;
          for (let s = 0; s < steps; s++) {
            const pos = s * (16 / steps) / 4;
            const midi = (s % 4 === 2) ? bRoot + 12 : bRoot;   // octave lift on the off-beat
            out.bass.push({ beat: beat0 + pos, durBeats: (16 / steps) / 4 * 0.9, midi, vel: 0.6 + (s % 4 === 0 ? 0.14 : 0) + rng() * 0.05, section: sec.name });
          }
        }

        // SAW LEAD — motif-first, bright
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 1 : 2); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              const midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.78 + b * 0.06 : 0.9);
              out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi, vel: Math.min(0.82, v), section: sec.name });
            });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }

        // DRUMS — kick on 1 & 3, big gated snare on 2 & 4
        if (plan.drums && energy > 0.2) synthwaveDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  function synthwaveDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const soft = energy < 0.4;
    arr.push({ beat: beat0, type: 'kick', vel: 0.82 + rng() * 0.06, section: sec });
    if (!soft) arr.push({ beat: beat0 + 2, type: 'kick', vel: 0.78 + rng() * 0.06, section: sec });
    if (!soft) { arr.push({ beat: beat0 + 1, type: 'snare', vel: 0.7 + energy * 0.18, section: sec }); arr.push({ beat: beat0 + 3, type: 'snare', vel: 0.7 + energy * 0.18, section: sec }); }
    for (let st = 0; st < 8; st++) {                                          // straight 8th hats
      if (soft && st % 2 === 1) continue;
      arr.push({ beat: beat0 + st * 0.5, type: 'hat', vel: 0.3 + energy * 0.14 + rng() * 0.06, section: sec, ghost: st % 2 === 1 });
    }
    if (energy >= 0.8) for (let st = 0; st < 16; st++) if (st % 4 === 3) arr.push({ beat: beat0 + st * 0.25, type: 'hat', vel: 0.18 + rng() * 0.06, section: sec, ghost: true });
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.45) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'snare' : 'tom', vel: 0.42 + rng() * 0.3, section: sec, fill: true });
  }

  // ---------- TrapComposer (HQ style #7) ----------
  // Booming 808 bassline (glides), half-time kick/snare backbone, rolling triplet
  // hi-hats, a sparse dark bell motif, and a moody pad. Minor, spacious low end.
  function composeTrap(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.minor;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 3);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, false, 0);
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // DARK PAD — sustained, soft
        if (energy > 0.3) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.24 + energy * 0.12, section: sec.name, voice: i }));

        // 808 BASS — root hits with melodic moves (1–2 per bar, long glides)
        const bRoot = chMidis[0] - 12;
        out.bass.push({ beat: beat0, durBeats: 2.4, midi: bRoot, vel: 0.85, section: sec.name });
        if (energy > 0.4 && rng() < 0.7) { const move = rng() < 0.5 ? deg2midi(ch.d + 2, -1) : deg2midi(ch.d - 1, -1); out.bass.push({ beat: beat0 + 2.5, durBeats: 1.4, midi: move, vel: 0.78, section: sec.name }); }

        // DARK BELL LEAD — sparse motif, lots of space
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 2 : 1); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = motifA; mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            const dense = sec.name === 'build';
            phrase.forEach((n, i) => {
              if (n.beat >= bpb || (!dense && i % 2 === 1)) return;
              const midi = deg2midi(n.deg, oct);
              out.lead.push({ beat: beat0 + n.beat, durBeats: Math.max(n.durBeats, 0.8), midi, vel: Math.min(0.72, n.vel * 0.85), section: sec.name });
            });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }

        // DRUMS — half-time kick/snare + rolling triplet hats
        if (plan.drums && energy > 0.2) trapDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  function trapDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const soft = energy < 0.4;
    // half-time backbone: kick on 1 (+ syncopated), snare/clap on 3
    arr.push({ beat: beat0, type: 'kick', vel: 0.85 + rng() * 0.06, section: sec });
    if (!soft && rng() < 0.6) arr.push({ beat: beat0 + 1.75, type: 'kick', vel: 0.7 + rng() * 0.1, section: sec, ghost: true });
    if (!soft) arr.push({ beat: beat0 + 2, type: 'snare', vel: 0.72 + energy * 0.16, section: sec });
    // rolling hats: straight 8ths, with triplet/16th rolls when energetic
    const base = soft ? 4 : 8;
    for (let s = 0; s < base; s++) arr.push({ beat: beat0 + s * (bpb / base), type: 'hat', vel: 0.3 + energy * 0.12 + rng() * 0.06, section: sec, ghost: s % 2 === 1 });
    if (!soft) { // a triplet roll somewhere in the bar
      const rb = 2 + Math.floor(rng() * 2);
      if (rng() < 0.4 + energy * 0.4) for (let k = 0; k < 3; k++) arr.push({ beat: beat0 + rb + k / 3, type: 'hat', vel: 0.22 + rng() * 0.1, section: sec, ghost: true });
    }
    if (energy >= 0.85) for (let k = 0; k < 6; k++) arr.push({ beat: beat0 + 3 + k / 6, type: 'hat', vel: 0.2 + rng() * 0.08, section: sec, ghost: true }); // 16th roll into next bar
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.4) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'snare' : 'tom', vel: 0.4 + rng() * 0.3, section: sec, fill: true });
  }

  // ---------- DnBComposer (HQ style #8) ----------
  // Fast breakbeat (~174bpm), rolling sub + reese movement, sparse bright stabs,
  // a syncopated lead motif. Two-step break: kick on 1, snare on 3 (+ ghosts).
  function composeDnB(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.minor;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, false, 0);
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // PAD — soft sustained chord in fuller sections
        if (energy >= 0.6) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.2, section: sec.name, voice: i }));

        // STABS — bright off-beat seventh-ish hits in B / build
        if ((sec.name === 'B' || sec.name === 'build') && energy > 0.4) {
          [0.5, 2.5].forEach((pos) => chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + pos, durBeats: 0.4, midi: m + 12, vel: 0.3 + energy * 0.14, section: sec.name, voice: i })));
        }

        // ROLLING SUB BASS — long root + a melodic move (the DnB engine)
        const bRoot = chMidis[0] - 12;
        out.bass.push({ beat: beat0, durBeats: 1.9, midi: bRoot, vel: 0.82, section: sec.name });
        if (sec.name !== 'break') { out.bass.push({ beat: beat0 + 2, durBeats: 1.4, midi: bRoot, vel: 0.7, section: sec.name }); if (energy > 0.4 && rng() < 0.6) out.bass.push({ beat: beat0 + 3, durBeats: 0.9, midi: deg2midi(ch.d + (rng() < 0.5 ? 2 : 4), -1), vel: 0.62, section: sec.name }); }

        // LEAD — syncopated motif
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 1 : 2); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              const midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.78 + b * 0.06 : 0.88);
              out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi, vel: Math.min(0.8, v), section: sec.name });
            });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }

        // DRUMS — two-step amen-style break
        if (plan.drums && energy > 0.2) dnbDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  function dnbDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const soft = energy < 0.4;
    // two-step: kick on 1 (+ syncopated &-of-2), snare on 2 & 4 backbeat
    arr.push({ beat: beat0, type: 'kick', vel: 0.82 + rng() * 0.06, section: sec });
    if (!soft && rng() < 0.7) arr.push({ beat: beat0 + 2.5, type: 'kick', vel: 0.68 + rng() * 0.1, section: sec, ghost: true });
    if (!soft) { arr.push({ beat: beat0 + 1, type: 'snare', vel: 0.74 + energy * 0.16, section: sec }); arr.push({ beat: beat0 + 3, type: 'snare', vel: 0.72 + energy * 0.16, section: sec }); }
    // fast hats (16ths) with ghosts
    const steps = soft ? 8 : 16;
    for (let s = 0; s < steps; s++) { if (soft && s % 2 === 1) continue; arr.push({ beat: beat0 + s * (bpb / steps), type: 'hat', vel: 0.26 + energy * 0.12 + rng() * 0.06, section: sec, ghost: s % 2 === 1 }); }
    if (!soft && rng() < 0.4 + energy * 0.3) arr.push({ beat: beat0 + 3.5, type: 'snare', vel: 0.3 + rng() * 0.12, section: sec, ghost: true }); // ghost snare
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.45) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'snare' : 'tom', vel: 0.42 + rng() * 0.3, section: sec, fill: true });
  }

  // ---------- ClassicalComposer (HQ style #10) ----------
  // Alberti broken-chord accompaniment, contrapuntal piano motif, sustained
  // string pad, low-string roots, soft orchestral timpani accents (no drum kit).
  function composeClassical(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.minor;
    const root = plan.rootMidi, bpb = plan.beatsPerBar;
    const transformsUsed = {}; const mark = (x) => { transformsUsed[x] = true; };
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b, beat0 = bar * bpb;
        const ch = chordAt(bar), chMidis = T.buildChord(root, scale, ch.d, false, 0);
        const lastBarOfSec = b === sec.bars - 1, energy = sec.energy;

        if (energy > 0.28) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.34 + energy * 0.16, section: sec.name, voice: i }));
        // ALBERTI BASS — broken chord low-high-mid-high on 8ths
        if (sec.name !== 'break') {
          const lo = chMidis[0], mid = chMidis[1] || chMidis[0], hi = chMidis[2] || chMidis[0], pat = [lo, hi, mid, hi];
          const notes = energy >= 0.6 ? 8 : 4;
          for (let k = 0; k < notes; k++) out.chords.push({ beat: beat0 + k * (bpb / notes), durBeats: bpb / notes * 0.95, midi: pat[k % 4], vel: 0.26 + energy * 0.12 + rng() * 0.04, section: sec.name, voice: k % 4 });
        }
        // BASS — R9: classical two-feel (root, then fifth-or-root), breathing
        // gaps instead of a bar-long organ pedal
        out.bass.push({ beat: beat0, durBeats: 1.8, midi: chMidis[0] - 12, vel: 0.52 + energy * 0.14, section: sec.name });
        out.bass.push({ beat: beat0 + 2, durBeats: 1.6, midi: (bar % 2 === 1 && chMidis[2]) ? chMidis[2] - 12 : chMidis[0] - 12, vel: 0.44 + energy * 0.12, section: sec.name });
        // CONTRAPUNTAL PIANO MOTIF
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 2 : 1); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = motifA; mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => { if (n.beat >= bpb) return; out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi: deg2midi(n.deg, oct), vel: Math.min(0.78, n.vel * 0.92), section: sec.name }); });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }
        if (plan.drums && energy > 0.3) classicalDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }
  function classicalDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb, soft = energy < 0.55;
    arr.push({ beat: beat0, type: 'kick', vel: 0.3 + energy * 0.2, section: sec, ghost: soft });
    if (!soft) arr.push({ beat: beat0 + 2, type: 'kick', vel: 0.24 + energy * 0.12, section: sec, ghost: true });
    if (energy >= 0.7) arr.push({ beat: beat0 + 3, type: 'tom', vel: 0.3 + rng() * 0.12, section: sec, ghost: true });
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.4) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'tom' : 'kick', vel: 0.34 + rng() * 0.2, section: sec, fill: true });
  }

  // ---------- CorporateComposer (HQ style #11) ----------
  // Bright piano chords on the beat, off-beat pluck arpeggio, uplifting motif,
  // light claps on 2 & 4. Major, positive, presentation-friendly.
  function composeCorporate(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.major;
    const root = plan.rootMidi, bpb = plan.beatsPerBar;
    const transformsUsed = {}; const mark = (x) => { transformsUsed[x] = true; };
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b, beat0 = bar * bpb;
        const ch = chordAt(bar), chMidis = T.buildChord(root, scale, ch.d, ch.s, 0);
        const lastBarOfSec = b === sec.bars - 1, energy = sec.energy;

        if (energy >= 0.55) chMidis.forEach((m, i) => out.pad.push({ beat: beat0, durBeats: bpb * 0.98, midi: m + 12, vel: 0.2, section: sec.name, voice: i }));
        if (energy > 0.28) {
          const hits = energy >= 0.7 ? [0, 1, 2, 3] : [0, 2];
          hits.forEach((p) => { if (p !== 0 && rng() > 0.5 + energy * 0.4) return; chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + p, durBeats: 0.9, midi: m + 12, vel: 0.3 + energy * 0.16, section: sec.name, voice: i })); });
        }
        if (sec.name !== 'break' && energy > 0.4) [0.5, 1.5, 2.5, 3.5].forEach((p, k) => { if (rng() > 0.55 + energy * 0.35) return; out.bass.push({ beat: beat0 + p, durBeats: 0.45, midi: (k % 2 === 0 ? chMidis[0] : chMidis[0] + 7) - 12, vel: 0.3 + rng() * 0.1, section: sec.name }); }); // R7 fix: keep off-beat pops in the bass register (root/fifth), not mid-register chord tones
        out.bass.push({ beat: beat0, durBeats: 1.4, midi: chMidis[0] - 12, vel: 0.62 + energy * 0.16, section: sec.name });
        if (energy > 0.4) out.bass.push({ beat: beat0 + 2, durBeats: 1.4, midi: chMidis[0] - 12, vel: 0.56, section: sec.name });
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 1 : 2); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => { if (n.beat >= bpb) return; const v = n.vel * (sec.name === 'build' ? 0.78 + b * 0.05 : 0.86); out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi: deg2midi(n.deg, oct), vel: Math.min(0.82, v), section: sec.name }); });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }
        if (plan.drums && energy > 0.25) corporateDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }
  function corporateDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb, soft = energy < 0.4;
    for (let beat = 0; beat < bpb; beat++) {
      if (!soft) arr.push({ beat: beat0 + beat, type: 'kick', vel: 0.6 + (beat % 2 === 0 ? 0.12 : 0), section: sec });
      arr.push({ beat: beat0 + beat + 0.5, type: 'hat', vel: 0.26 + energy * 0.14 + rng() * 0.06, section: sec, ghost: true });
    }
    if (!soft) { arr.push({ beat: beat0 + 1, type: 'clap', vel: 0.46 + energy * 0.18, section: sec }); arr.push({ beat: beat0 + 3, type: 'clap', vel: 0.46 + energy * 0.18, section: sec }); }
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.4) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'clap' : 'tom', vel: 0.4 + rng() * 0.26, section: sec, fill: true });
  }

  // ---------- ChiptuneComposer (HQ style #12) ----------
  // Fast 16th square arpeggios, square pulse bass, bright lead motif, crunchy
  // 1-bit noise percussion. Major, energetic, pixel feel.
  function composeChiptune(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.major;
    const root = plan.rootMidi, bpb = plan.beatsPerBar;
    const transformsUsed = {}; const mark = (x) => { transformsUsed[x] = true; };
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b, beat0 = bar * bpb;
        const ch = chordAt(bar), chMidis = T.buildChord(root, scale, ch.d, false, 0);
        const lastBarOfSec = b === sec.bars - 1, energy = sec.energy;

        if (sec.name !== 'break' && energy > 0.3) {
          const steps = energy >= 0.6 ? 16 : 8;
          for (let k = 0; k < steps; k++) out.chords.push({ beat: beat0 + k * (bpb / steps), durBeats: bpb / steps * 0.9, midi: chMidis[k % chMidis.length] + 12, vel: 0.26 + (k % 4 === 0 ? 0.12 : 0) + rng() * 0.04, section: sec.name, voice: k % chMidis.length });
        }
        for (let beat = 0; beat < bpb; beat++) { let midi = chMidis[0] - 12; if (energy >= 0.7 && beat % 2 === 1) midi += 12; out.bass.push({ beat: beat0 + beat, durBeats: 0.9, midi, vel: 0.6 + energy * 0.16, section: sec.name }); }
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 2;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 1 : 2); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => { if (n.beat >= bpb) return; const v = n.vel * (sec.name === 'build' ? 0.8 + b * 0.05 : 0.88); out.lead.push({ beat: beat0 + n.beat, durBeats: n.durBeats, midi: deg2midi(n.deg, oct), vel: Math.min(0.82, v), section: sec.name }); });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }
        if (plan.drums && energy > 0.25) chiptuneDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }
  function chiptuneDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb, soft = energy < 0.4;
    for (let beat = 0; beat < bpb; beat++) {
      if (beat % 2 === 0) arr.push({ beat: beat0 + beat, type: 'kick', vel: 0.62 + (beat === 0 ? 0.12 : 0), section: sec });
      else if (!soft) arr.push({ beat: beat0 + beat, type: 'snare', vel: 0.5 + energy * 0.16, section: sec });
      const hh = energy >= 0.6 ? 4 : 2; for (let h = 1; h < hh; h++) arr.push({ beat: beat0 + beat + h / hh, type: 'hat', vel: 0.2 + rng() * 0.08, section: sec, ghost: true });
    }
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.45) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'snare' : 'kick', vel: 0.42 + rng() * 0.26, section: sec, fill: true });
  }

  // ---------- BossaComposer (HQ style #9) ----------
  // Gentle bossa nova: nylon-guitar comping on a swung-ish pattern, soft two-feel
  // bass (root–fifth), clave-style rim pattern + shaker, and a mellow nylon lead.
  function composeBossa(plan) {
    const rng = T.mulberry32(plan.seed + 1337);
    const scale = T.SCALES[plan.scaleName] || T.SCALES.major;
    const root = plan.rootMidi;
    const bpb = plan.beatsPerBar;
    const transformsUsed = {};
    const motifA = makeMotif(rng, bpb);
    const motifB = transpose(makeMotif(rng, bpb), 2);
    transformsUsed.motif = true;
    const out = { chords: [], pad: [], bass: [], lead: [], drums: [], motifA, motifB, transformsUsed: [] };
    const chordAt = (bar) => plan.prog[bar % plan.prog.length];
    const deg2midi = (deg, oct) => T.scaleNote(root, scale, deg, oct);
    function mark(x) { transformsUsed[x] = true; }

    for (const sec of plan.sections) {
      for (let b = 0; b < sec.bars; b++) {
        const bar = sec.startBar + b;
        const beat0 = bar * bpb;
        const ch = chordAt(bar);
        const chMidis = T.buildChord(root, scale, ch.d, true, 0); // jazzy sevenths
        const lastBarOfSec = b === sec.bars - 1;
        const energy = sec.energy;

        // NYLON COMPING — soft syncopated chord hits (bossa pattern: 1, &-2, 3, &-4)
        if (energy > 0.25) {
          const slots = sec.name === 'break' ? [0] : [0, 1.5, 2, 3.5];
          slots.forEach((pos) => {
            if (pos !== 0 && rng() > 0.5 + energy * 0.4) return;
            chMidis.forEach((m, i) => out.chords.push({ beat: beat0 + pos, durBeats: 0.7, midi: m + 12, vel: 0.32 + energy * 0.14 + rng() * 0.05, section: sec.name, voice: i }));
          });
        }

        // TWO-FEEL BASS — root on 1, fifth on 3 (classic bossa)
        const bRoot = chMidis[0] - 12;
        out.bass.push({ beat: beat0, durBeats: 1.8, midi: bRoot, vel: 0.74, section: sec.name });
        out.bass.push({ beat: beat0 + 2, durBeats: 1.8, midi: deg2midi(ch.d + 4, -1), vel: 0.68, section: sec.name });

        // NYLON LEAD — mellow motif
        if (sec.name !== 'break' && sec.name !== 'intro') {
          let phrase = null; const oct = 1;
          if (sec.name === 'A') { phrase = motifA; mark('repeat'); }
          else if (sec.name === 'Avar') { phrase = transpose(motifA, b % 2 === 0 ? 1 : 2); mark('transpose'); }
          else if (sec.name === 'B') { phrase = motifB; mark('contrast'); }
          else if (sec.name === 'build') { phrase = transpose(motifA, 1); mark('density'); }
          else if (sec.name === 'outro') { phrase = (b < sec.bars - 1) ? motifA : null; }
          if (phrase) {
            phrase.forEach((n) => {
              if (n.beat >= bpb) return;
              const midi = deg2midi(n.deg, oct);
              const v = n.vel * (sec.name === 'build' ? 0.76 + b * 0.05 : 0.84);
              out.lead.push({ beat: beat0 + n.beat, durBeats: Math.max(n.durBeats, 0.7), midi, vel: Math.min(0.74, v), section: sec.name });
            });
            mark('cadence');
            if (lastBarOfSec && sec.name === 'outro' && out.lead.length) { const last = out.lead[out.lead.length - 1]; last.midi = deg2midi(ch.d, oct); }
          }
        }

        // PERCUSSION — clave-style rim pattern + shaker (none in break)
        if (plan.drums && energy > 0.3) bossaDrumBar(out.drums, rng, bar, bpb, energy, sec.name, lastBarOfSec);
      }
    }
    out.transformsUsed = Object.keys(transformsUsed);
    return out;
  }

  // 2-3 clave (in 16ths): hits at 0, 0.75, 1.5, 2.5, 3 (positions vary by bar)
  const CLAVE = [0, 0.75, 1.5, 2.5, 3];
  function bossaDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const soft = energy < 0.5;
    const busy = energy >= 0.8;
    // rim clave
    if (!soft) CLAVE.forEach((pos) => arr.push({ beat: beat0 + pos, type: 'rim', vel: 0.34 + energy * 0.16 + rng() * 0.06, section: sec }));
    else { arr.push({ beat: beat0, type: 'rim', vel: 0.3, section: sec }); arr.push({ beat: beat0 + 2.5, type: 'rim', vel: 0.28, section: sec }); }
    // shaker on 8ths (16ths when driving)
    const sh = busy ? 16 : 8;
    for (let s = 0; s < sh; s++) { if (soft && s % 2 === 1) continue; arr.push({ beat: beat0 + s * (bpb / sh), type: 'shaker', vel: 0.18 + energy * 0.14 + rng() * 0.06, section: sec, ghost: s % 2 === 1 }); }
    // soft kick on 1 (+ 3 when fuller)
    arr.push({ beat: beat0, type: 'kick', vel: 0.3 + energy * 0.16, section: sec, ghost: soft });
    if (!soft) arr.push({ beat: beat0 + 2, type: 'kick', vel: 0.26 + energy * 0.12, section: sec, ghost: true });
    if (fill && !soft) for (let st = 12; st < 16; st++) if (rng() < 0.4) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'rim' : 'shaker', vel: 0.24 + rng() * 0.18, section: sec, fill: true });
  }

  function jazzDrumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    const SW = 0.66;
    const soft = energy < 0.4;            // intro / break → brushy and sparse
    const busy = energy >= 0.7;           // build → driving
    for (let beat = 0; beat < bpb; beat++) {
      if (soft) {                          // half-time ride: beats 1 & 3 only
        if (beat % 2 === 0) arr.push({ beat: beat0 + beat, type: 'ride', vel: 0.34 + rng() * 0.06, section: sec });
        continue;
      }
      arr.push({ beat: beat0 + beat, type: 'ride', vel: (beat % 2 === 0 ? 0.5 : 0.4) + energy * 0.18 + rng() * 0.06, section: sec });   // ride ping each beat
      if (beat % 2 === 1) arr.push({ beat: beat0 + beat + SW, type: 'ride', vel: 0.3 + energy * 0.14 + rng() * 0.06, section: sec });   // swung skip on 2 & 4
      if (busy && beat % 2 === 0) arr.push({ beat: beat0 + beat + SW, type: 'ride', vel: 0.26 + rng() * 0.08, section: sec, ghost: true }); // extra skips when driving
      if (beat % 2 === 1) arr.push({ beat: beat0 + beat, type: 'hat', vel: 0.3 + energy * 0.12, section: sec });                         // hat-foot chick
    }
    if (soft) {                            // a single soft brush accent, no backbeat comping
      if (rng() < 0.6) arr.push({ beat: beat0 + 2, type: 'snare', vel: 0.16 + rng() * 0.06, section: sec, ghost: true });
      return;
    }
    arr.push({ beat: beat0 + 1, type: 'snare', vel: 0.26 + energy * 0.2, section: sec });   // brush comping on 2 & 4
    arr.push({ beat: beat0 + 3, type: 'snare', vel: 0.24 + energy * 0.2, section: sec });
    if (rng() < 0.4 * energy) arr.push({ beat: beat0 + 2 + SW, type: 'snare', vel: 0.14, section: sec, ghost: true });
    if (busy) arr.push({ beat: beat0 + 3 + SW, type: 'snare', vel: 0.2 + rng() * 0.1, section: sec, ghost: true });
    arr.push({ beat: beat0, type: 'kick', vel: 0.2 + energy * 0.12, section: sec, ghost: energy < 0.6 });   // feathered kick on 1
    if (busy) arr.push({ beat: beat0 + 2, type: 'kick', vel: 0.22 + rng() * 0.1, section: sec });            // extra kick when driving
    if (fill) for (let st = 10; st < 16; st++) if (rng() < 0.35 + energy * 0.3) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'snare' : 'tom', vel: 0.36 + rng() * 0.34, section: sec, fill: true });
  }

  function cineDrumBar(arr, rng, bar, bpb, energy, sec, firstBarOfSec, fill) {
    const beat0 = bar * bpb;
    arr.push({ beat: beat0, type: 'kick', vel: 0.66 + energy * 0.32, section: sec });           // downbeat boom
    if (energy >= 0.65) arr.push({ beat: beat0 + 2, type: 'timp', vel: 0.4 + energy * 0.3, section: sec });
    if (energy >= 0.85) arr.push({ beat: beat0 + 3, type: 'timp', vel: 0.3 + rng() * 0.2, section: sec, ghost: true });
    if (rng() < 0.3 * energy) arr.push({ beat: beat0 + 1.5, type: 'timp', vel: 0.16, section: sec, ghost: true }); // texture
    if (firstBarOfSec && (sec === 'A' || sec === 'Avar' || sec === 'B' || sec === 'build')) arr.push({ beat: beat0, type: 'cymbal', vel: 0.4 + energy * 0.3, section: sec });
    if (fill) for (let st = 8; st < 16; st++) if (rng() < 0.3 + energy * 0.4) arr.push({ beat: beat0 + st / 4, type: 'timp', vel: 0.35 + rng() * 0.4, section: sec, fill: true });
  }

  // lo-fi kit: velocity templates (16 steps)
  const KICK = [.9, 0, 0, 0, 0, 0, .5, 0, 0, 0, .8, 0, 0, 0, 0, 0];
  const SNARE = [0, 0, 0, 0, .85, 0, 0, 0, 0, 0, 0, 0, .85, 0, 0, 0];
  const HAT = [.42, 0, .3, 0, .42, 0, .3, 0, .42, 0, .3, 0, .42, 0, .34, 0];
  function drumBar(arr, rng, bar, bpb, energy, sec, fill) {
    const beat0 = bar * bpb;
    for (let st = 0; st < 16; st++) {
      const beat = beat0 + st / 4;
      if (KICK[st]) arr.push({ beat, type: 'kick', vel: KICK[st], section: sec });
      if (SNARE[st]) arr.push({ beat, type: 'snare', vel: SNARE[st], section: sec });
      if (HAT[st]) arr.push({ beat, type: 'hat', vel: HAT[st] * (0.7 + energy * 0.4), section: sec });
      // ghost notes — soft, off-grid snares/hats
      if (!SNARE[st] && rng() < 0.06 * energy) arr.push({ beat, type: 'snare', vel: 0.18, section: sec, ghost: true });
      if (!HAT[st] && rng() < 0.12 * energy) arr.push({ beat, type: 'hat', vel: 0.16, section: sec, ghost: true });
    }
    // fill in the second half of the final bar of a section / every-4 boundary
    if (fill) {
      for (let st = 8; st < 16; st++) {
        if (rng() < 0.35 + energy * 0.3) arr.push({ beat: beat0 + st / 4, type: rng() < 0.5 ? 'snare' : 'tom', vel: 0.4 + rng() * 0.35, section: sec, fill: true });
      }
    }
  }

  window.BGMComposition = { compose, makeMotif, transpose, rhythmAug };

  // ---------- PerformanceEngine ----------
  // Converts musical (beats) events to performed (seconds) events with swing,
  // microtiming and humanization, and assigns instrument + mix bus.
  const ROUTE = {
    chords: { inst: 'ep', bus: 'MusicBus' }, pad: { inst: 'pad', bus: 'MusicBus' },
    bass: { inst: 'bass', bus: 'BassBus' }, lead: { inst: 'ep', bus: 'LeadBus' }
  };
  function perform(plan, comp) {
    const spb = 60 / plan.bpm;          // seconds per beat
    const sixteenth = spb / 4;
    const swingOff = (plan.swing - 0.5) * 2 * sixteenth;
    const rng = T.mulberry32(plan.seed + 555);
    const events = []; const kickTimes = [];
    const feelInst = (plan.feel && plan.feel.inst) || null;
    const kit = (plan.feel && plan.feel.kit) || 'kit';

    function pushNote(ev, route, microBase, part) {
      const six = Math.round(ev.beat * 4);
      let tSec = ev.beat * spb + (six % 2 === 1 ? swingOff : 0);
      tSec += (rng() - 0.5) * microBase;                // microtiming/humanize
      if (tSec < 0) tSec = 0;
      const vel = Math.max(0.05, Math.min(1, ev.vel * (0.9 + rng() * 0.2)));
      const inst = (plan.instSwap && plan.instSwap[part === 'chords' ? 'chord' : part]) || (feelInst && feelInst[part]) || route.inst;
      events.push({ tSec, durSec: ev.durBeats * spb, midi: ev.midi, vel, inst, bus: route.bus, section: ev.section });
    }
    ['chords', 'pad', 'bass', 'lead'].forEach((part) => comp[part].forEach((ev) => pushNote(ev, ROUTE[part], part === 'lead' ? 0.014 : 0.009, part)));

    // drums — tighter timing, kick times collected for sidechain
    comp.drums.forEach((d) => {
      const six = Math.round(d.beat * 4);
      let tSec = d.beat * spb + (six % 2 === 1 ? swingOff : 0) + (rng() - 0.5) * 0.006;
      if (tSec < 0) tSec = 0;
      const vel = Math.max(0.05, Math.min(1, d.vel * (0.92 + rng() * 0.14)));
      const ddur = (d.type === 'cymbal') ? 1.2 : (d.type === 'ride') ? 0.9 : (d.type === 'ohat') ? 0.26 : 0.3;
      events.push({ tSec, durSec: ddur, drumType: d.type, vel, inst: kit, bus: 'DrumBus', section: d.section, ghost: !!d.ghost });
      if (d.type === 'kick') kickTimes.push(tSec);
    });

    // hit accents (tasks.md P3): kick + crash on the beats picked in the hit-point panel. Added after
    // every rng draw, so the rest of the performance is unchanged; plans without hitBeats are untouched.
    (plan.hitBeats || []).forEach((b) => {
      if (!Number.isInteger(b) || b < 0) return;
      const tSec = b * spb;
      if (tSec >= plan.loopSec - 0.001) return;   // past the loop's end
      const bar = Math.floor(b / (plan.beatsPerBar || 4));
      const sec = (plan.sections || []).find((x) => bar >= x.startBar && bar < x.startBar + x.bars);
      const section = sec ? sec.name : null;
      events.push({ tSec, durSec: 0.3, drumType: 'kick', vel: 1, inst: kit, bus: 'DrumBus', section, ghost: false, accent: true });
      events.push({ tSec, durSec: 1.2, drumType: 'cymbal', vel: 0.8, inst: kit, bus: 'DrumBus', section, ghost: false, accent: true });
      kickTimes.push(tSec);
    });
    // optional lead-in fill (tasks.md P3): four rising snare hits on the beat before each accent;
    // skipped for beat 0 and when that beat is itself an accent. No rng, so nothing else moves.
    if (plan.hitFill === true) {
      const accentSet = new Set((plan.hitBeats || []).filter((b) => Number.isInteger(b) && b >= 0));
      accentSet.forEach((b) => {
        if (b < 1 || accentSet.has(b - 1) || b * spb >= plan.loopSec - 0.001) return;
        const bar = Math.floor((b - 1) / (plan.beatsPerBar || 4));
        const sec = (plan.sections || []).find((x) => bar >= x.startBar && bar < x.startBar + x.bars);
        [0.4, 0.55, 0.7, 0.85].forEach((vel, k) => events.push({ tSec: (b - 1 + k / 4) * spb, durSec: 0.3, drumType: 'snare', vel, inst: kit,
          bus: 'DrumBus', section: sec ? sec.name : null, ghost: false, fill: true, hitFill: true }));
      });
    }
    kickTimes.sort((a, b) => a - b);

    events.sort((a, b) => a.tSec - b.tSec);
    return { events, kickTimes, loopSec: plan.loopSec };
  }

  window.BGMPerformance = { perform, ROUTE };
})();
