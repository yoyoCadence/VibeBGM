/* ============================================================================
   BGM Studio — Melody Rules Layer (opt-in, deterministic)
   Turns the engine's random-walk lead into a melody that follows human-derived
   rules of "what sounds good": chord tones on strong beats, mostly-stepwise
   motion with gap-fill after leaps, tendency-tone resolution, a single arch
   climax near the golden section, and a real cadence.

   Contract: this layer runs ONLY when plan.melodyRules is present. When absent,
   compose() returns byte-identical output (golden hashes unaffected). Every
   transform is a pure function of plan.seed, so same settings → same melody.

   Research + parameter schema: 旋律規則研究.md
   Exposes window.BGMMelodyRules.
   ========================================================================== */
(function () {
  'use strict';

  // ---- D. road-tested loop progressions (scale-degree arrays, 0-indexed) ----
  // A named progression overrides the style's prog in plan.js. Sevenths on.
  const PROGRESSIONS = {
    axis: [0, 4, 5, 3],        // I–V–vi–IV  (pop "axis of awesome")
    fifties: [0, 5, 3, 4],     // I–vi–IV–V  (50s / doo-wop)
    pachelbel: [0, 4, 5, 2, 3, 0, 3, 4], // I–V–vi–iii–IV–I–IV–V (canon)
    royalRoad: [3, 4, 2, 5],   // IV–V–iii–vi (J-pop "royal road")
    andalusian: [0, 6, 5, 4],  // i–VII–VI–V (Andalusian cadence)
    minorLoop: [0, 5, 2, 6]    // i–VI–III–VII (epic / melancholic)
  };

  // ---- parameter schema (defaults = a gentle, broadly-pleasing rule set) ----
  const DEFAULTS = {
    // A. pitch layer
    stepBias: 0.75,        // chance a free note becomes a stepwise connector
    gapFill: 0.8,          // chance a note after a leap reverses by a step
    maxLeap: 4,            // largest leap (scale steps) for free notes
    leapToConsonant: true, // free leaps snap to a consonant interval (3rd/5th/8ve)
    chordToneOnBeat: 0.85, // chance a strong-beat note snaps to a chord tone
    resolveTendency: 0.7,  // chance a leading tone resolves up at the cadence
    // A2. contour + climax
    contour: 'arch',       // arch | free
    climaxAt: 0.618,       // apex position within a phrase (golden section)
    singleClimax: true,    // the apex is the sole highest note of the phrase
    // B. structure layer (enabled in later presets)
    sequence: { on: false, step: -1, count: 3 },
    period: { on: false, antecedentEndDeg: 4, consequentEndDeg: 0 },
    cadence: { type: 'authentic', leadingApproach: true },
    // C. polyphony layer
    canon: { on: false, delayBeats: 2, interval: 12, voice: 'lead', strict: false },
    avoidParallels: false,
    // D. harmony base
    progressionPreset: null
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function deepMerge(base, over) {
    const out = clone(base);
    for (const k in (over || {})) {
      if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k])) out[k] = deepMerge(base[k] || {}, over[k]);
      else out[k] = over[k];
    }
    return out;
  }

  // ---- preset library (each = overrides on DEFAULTS) ----
  // Stage 1 ships 'pleasant' (the out-of-box default). Further presets land with
  // their structural/polyphonic features (sequence, period, canon).
  const PRESET_OVERRIDES = {
    // = DEFAULTS: chord tones + stepwise + arch + authentic cadence
    pleasant: {},
    // 古典樂句: question/answer period (half cadence → authentic), strong chord tones
    classical: {
      chordToneOnBeat: 0.9, stepBias: 0.8,
      period: { on: true, antecedentEndDeg: 4, consequentEndDeg: 0 },
      cadence: { type: 'authentic', leadingApproach: true }
    },
    // 流行抓耳: descending sequence hook over the Axis progression
    pop: {
      chordToneOnBeat: 0.8, progressionPreset: 'axis',
      sequence: { on: true, step: -1, count: 3 }
    },
    // 史詩/小調: minor loop + descending sequence + single soaring climax
    epic: {
      progressionPreset: 'minorLoop', chordToneOnBeat: 0.82,
      sequence: { on: true, step: -1, count: 3 },
      singleClimax: true, cadence: { type: 'authentic', leadingApproach: true }
    },
    // 卡農: I–V–vi–iii–IV–I–IV–V (帕海貝爾) + octave echo voice
    canon: {
      chordToneOnBeat: 0.85, progressionPreset: 'pachelbel', singleClimax: false,
      canon: { on: true, delayBeats: 2, interval: 12, voice: 'lead', strict: false }
    }
  };

  function defaultsFor(name) {
    if (!name || name === 'free') return null;
    const ov = PRESET_OVERRIDES[name];
    if (!ov) return null;
    return deepMerge(DEFAULTS, ov);
  }
  function resolveProgression(name) { return PROGRESSIONS[name] ? PROGRESSIONS[name].slice() : null; }

  const CONSONANT = [2, 4, 7]; // scale-step magnitudes: 3rd, 5th, octave
  function nearestConsonant(mag) {
    let best = CONSONANT[0], bd = Infinity;
    CONSONANT.forEach((c) => { const d = Math.abs(c - mag); if (d < bd) { bd = d; best = c; } });
    return best;
  }

  // ---- the post-processor ----------------------------------------------
  function apply(plan, out, opts) {
    const rules = plan.melodyRules;
    if (!rules || !out || !out.lead || !out.lead.length) return out;
    const T = window.BGMTheory;
    const scale = T.SCALES[plan.scaleName] || T.SCALES.dorian;
    const L = scale.length, root = plan.rootMidi, bpb = plan.beatsPerBar;
    const rng = T.mulberry32((plan.seed + 0x4D454C) | 0); // 'MEL'
    const prog = plan.prog, progLen = prog.length;
    // Composer v2 (plan.arrange==='v2'): per-note decisions are drawn from a
    // POSITION-KEYED hash (bar-phase within the progression + beat-in-bar +
    // decision salt) instead of one sequential stream. Same motif over the same
    // chord → the exact same treatment, so repeats stay recognizable (motif
    // identity). Legacy plans keep the sequential stream byte-for-byte.
    const v2 = plan.arrange === 'v2';
    const keyed = (n, salt) => {
      const phase = ((n._bar % progLen) + progLen) % progLen;
      const pos = Math.round((n.beat - n._bar * bpb) * 4);
      let h = (plan.seed | 0) ^ 0x4D454C32;
      h = Math.imul(h ^ (phase + 1), 2654435761);
      h = Math.imul(h ^ (pos + 17), 40503);
      h = Math.imul(h ^ (salt + 29), 2246822519);
      return T.mulberry32(h | 0)();
    };
    const draw = (n, salt) => (v2 ? keyed(n, salt) : rng());
    const chordAt = (bar) => prog[((bar % progLen) + progLen) % progLen];
    const tonePCsAt = (bar) => { const ch = chordAt(bar); const t = [ch.d, ch.d + 2, ch.d + 4]; if (ch.s) t.push(ch.d + 6); return t.map((d) => ((d % L) + L) % L); };
    const midiOf = (idx) => T.scaleNote(root, scale, idx, 0);

    function nearestInSet(idx, pcs) {
      let best = idx, bd = Infinity;
      for (const p of pcs) for (let o = -1; o <= 1; o++) {
        const cand = (Math.floor(idx / L) + o) * L + p;
        const d = Math.abs(cand - idx);
        if (d < bd) { bd = d; best = cand; }
      }
      return best;
    }

    // bar -> section index
    const secOf = []; plan.sections.forEach((s, si) => { for (let b = 0; b < s.bars; b++) secOf[s.startBar + b] = si; });

    // Melody Engine v2 already built the line (chord tones, contour, cadence)
    // — only the polyphony layer (canon echo) still applies on top of it.
    if (opts && opts.leadDone) {
      if (rules.canon && rules.canon.on) addCanon();
      out.lead.sort((a, b) => a.beat - b.beat);
      return out;
    }

    // annotate notes (work in scale-index space)
    const notes = out.lead.slice().sort((a, b) => a.beat - b.beat);
    notes.forEach((n) => {
      n._bar = Math.floor(n.beat / bpb + 1e-9);
      const lb = n.beat - n._bar * bpb;
      n._strong = Math.abs(lb - Math.round(lb)) < 1e-6;  // on a beat
      n._idx = T.scaleIndexOf(root, scale, n.midi);
      n._locked = false;
    });

    // group into phrases by section instance
    const phrases = []; let cur = null, curSec = -2;
    notes.forEach((n) => { const si = secOf[n._bar]; if (si !== curSec) { cur = []; phrases.push(cur); curSec = si; } cur.push(n); });

    phrases.forEach((ph) => processPhrase(ph));
    applyFinalCadence(notes);

    // write idx -> midi, strip scratch fields
    notes.forEach((n) => { n.midi = midiOf(n._idx); delete n._bar; delete n._strong; delete n._idx; delete n._locked; });
    // C1. canon / imitation: a delayed, transposed echo of the finished melody
    if (rules.canon && rules.canon.on) addCanon();
    out.lead.sort((a, b) => a.beat - b.beat);
    return out;

    // --- per-phrase pitch shaping -------------------------------------
    function processPhrase(ph) {
      if (!ph.length) return;
      const secName = ph[0].section;
      // 1. chord tone on strong beat (the single biggest "fits the harmony" lever)
      ph.forEach((n) => {
        if (n._strong && draw(n, 1) < rules.chordToneOnBeat) { n._idx = nearestInSet(n._idx, tonePCsAt(n._bar)); n._locked = true; }
      });
      // 2. voice leading on free (weak / un-snapped) notes
      let prev = null, prevInterval = 0;
      ph.forEach((n, i) => {
        if (n._locked) { if (prev) prevInterval = n._idx - prev._idx; prev = n; return; }
        if (prev) {
          const next = ph[i + 1] || null;
          if (draw(n, 3) < rules.stepBias && next) {           // stepwise connector (passing / neighbor / approach)
            const gap = next._idx - prev._idx;
            if (gap === 0) n._idx = prev._idx + (draw(n, 2) < 0.5 ? 1 : -1);   // neighbor tone
            else n._idx = prev._idx + Math.sign(gap);                     // passing / step toward next
          } else {                                        // keep contour, but tame the leap
            let iv = n._idx - prev._idx;
            if (Math.abs(prevInterval) >= 3 && draw(n, 4) < rules.gapFill) iv = -Math.sign(prevInterval); // gap-fill after a leap
            else {
              if (Math.abs(iv) > rules.maxLeap) iv = Math.sign(iv) * rules.maxLeap;
              if (Math.abs(iv) >= 3 && rules.leapToConsonant) iv = Math.sign(iv) * nearestConsonant(Math.abs(iv));
            }
            n._idx = prev._idx + iv;
          }
        }
        prevInterval = prev ? (n._idx - prev._idx) : 0;
        prev = n;
      });
      // 2.5 melodic sequence (B2): echo the first bar transposed, in developmental
      // sections — the strong directional drive of a descending/ascending sequence
      let seqd = false;
      if (rules.sequence && rules.sequence.on && secName !== 'intro' && secName !== 'break' && secName !== 'outro') {
        seqd = applySequence(ph);
      }
      // 3. contour: a single clear climax near the golden section (a sequence
      //    already defines the shape, so don't fight it)
      if (!seqd && rules.singleClimax && rules.contour === 'arch' && ph.length >= 3) {
        const apexPos = Math.max(1, Math.min(ph.length - 1, Math.round(rules.climaxAt * (ph.length - 1))));
        const apex = ph[apexPos];
        let peak = -Infinity; ph.forEach((n, k) => { if (k !== apexPos) peak = Math.max(peak, n._idx); });
        if (apex._idx <= peak) apex._idx = Math.min(peak + 2, Math.max(apex._idx, peak + 1)); // lift apex just above the field
        ph.forEach((n, k) => { if (k !== apexPos && n._idx > apex._idx) n._idx -= L; });        // nobody outshines the apex
      }
      // 4. period: question/answer phrase endings (half cadence → tonic)
      if (rules.period && rules.period.on) applyPeriod(ph);
    }

    // group phrase notes by bar (sorted)
    function barsOf(ph) {
      const byBar = {}; ph.forEach((n) => { (byBar[n._bar] = byBar[n._bar] || []).push(n); });
      const nums = Object.keys(byBar).map(Number).sort((a, b) => a - b);
      nums.forEach((b) => byBar[b].sort((x, y) => x.beat - y.beat));
      return { byBar, nums };
    }

    // B2. sequence: bars 1..count-1 echo bar 0's pitch contour, transposed by
    // step each time; each echo's downbeat is re-grounded on its chord root so
    // the sequence stays tonal (adapts to the harmony) rather than mechanical.
    function applySequence(ph) {
      const { byBar, nums } = barsOf(ph);
      if (nums.length < 2) return false;
      const seed = byBar[nums[0]];
      const step = rules.sequence.step | 0;
      const count = Math.max(2, rules.sequence.count | 0);
      let applied = false;
      for (let k = 1; k < count && k < nums.length; k++) {
        const arr = byBar[nums[k]];
        arr.forEach((n, j) => { n._idx = seed[j % seed.length]._idx + step * k; });
        const downbeat = arr.find((n) => n._strong) || arr[0];
        if (downbeat) downbeat._idx = nearestInSet(downbeat._idx, [((chordAt(nums[k]).d % L) + L) % L]);
        applied = true;
      }
      return applied;
    }

    // B3. period: first half = antecedent ending on the dominant (a "question"
    // half cadence), second half = consequent ending on the tonic (the "answer").
    function applyPeriod(ph) {
      const { byBar, nums } = barsOf(ph);
      if (nums.length < 2) return;
      const mid = Math.ceil(nums.length / 2);
      const lastIn = (bars) => { let last = null; bars.forEach((b) => byBar[b].forEach((n) => { if (!last || n.beat > last.beat) last = n; })); return last; };
      const a = lastIn(nums.slice(0, mid)), c = lastIn(nums.slice(mid));
      if (a) a._idx = nearestInSet(a._idx, [((rules.period.antecedentEndDeg % L) + L) % L]);
      if (c) c._idx = nearestInSet(c._idx, [((rules.period.consequentEndDeg % L) + L) % L]);
    }

    // --- final cadence: land the loop with intent ---------------------
    function applyFinalCadence(all) {
      if (!all.length || !rules.cadence) return;
      const last = all[all.length - 1];
      let targetPC;
      if (rules.cadence.type === 'half') targetPC = ((4 % L) + L) % L;       // rest on the dominant
      else targetPC = 0;                                                      // authentic / plagal land on the tonic
      last._idx = nearestInSet(last._idx, [targetPC]);
      // leading-tone approach: the note before a tonic finish steps up from below
      if (rules.cadence.leadingApproach && rules.cadence.type === 'authentic' && all.length >= 2 && rng() < rules.resolveTendency) {
        const pen = all[all.length - 2];
        pen._idx = last._idx - 1;   // scale step below tonic = leading tone resolving up
      }
    }

    // C1. canon: copy the finished lead, shifted later by delayBeats and up by
    // `interval` semitones. Loose mode snaps each echoed note to a chord tone at
    // its new bar so the imitation harmonizes; strict mode keeps an exact
    // transposition (use only with a canon-friendly progression, e.g. Pachelbel).
    function addCanon() {
      const c = rules.canon;
      const totalBeats = plan.bars * bpb;
      const delay = c.delayBeats == null ? 2 : c.delayBeats;
      const src = out.lead.filter((n) => n.voice !== 'canon').slice().sort((a, b) => a.beat - b.beat);
      const dest = (c.voice === 'pad') ? out.pad : out.lead;
      src.forEach((n) => {
        const beat = n.beat + delay;
        if (beat >= totalBeats - 0.01) return;
        let midi = n.midi + (c.interval || 0);
        if (!c.strict) {
          const bar = Math.floor(beat / bpb + 1e-9);
          midi = midiOf(nearestInSet(T.scaleIndexOf(root, scale, midi), tonePCsAt(bar)));
        }
        dest.push({ beat, durBeats: n.durBeats, midi, vel: Math.max(0.05, (n.vel || 0.5) * 0.66), section: n.section, voice: 'canon' });
      });
    }
  }

  window.BGMMelodyRules = { PROGRESSIONS, DEFAULTS, PRESET_OVERRIDES, defaultsFor, resolveProgression, apply };

  // Per-progression descriptions (trilingual) for the UI info card.
  // degrees = scale-degree shorthand · vibe = character · use = when to pick it.
  window.BGM_PROG_INFO = {
    __style: {
      degrees: '', rec: false,
      zh: { vibe: '沿用該風格內建的和弦進行', use: '想保留每種風格原本的色彩時選這個' },
      en: { vibe: 'Keep the style’s own built-in progression', use: 'Pick this to preserve each style’s original color' },
      ja: { vibe: 'スタイル内蔵のコード進行を使用', use: '各スタイル本来の色を残したいとき' }
    },
    axis: {
      degrees: 'I–V–vi–IV', rec: true,
      zh: { vibe: '最通用、明亮上揚(四和弦神曲)', use: '首選:百搭、最不會出錯,流行 / 影片配樂萬用' },
      en: { vibe: 'The most universal, bright & uplifting ("axis of awesome")', use: 'Top pick: works almost anywhere — pop & video scoring' },
      ja: { vibe: '最も万能で明るい(王道4コード)', use: 'まず選ぶならこれ:ポップ/動画BGMに万能' }
    },
    fifties: {
      degrees: 'I–vi–IV–V', rec: false,
      zh: { vibe: '復古、甜美(50s / doo-wop)', use: '懷舊、溫馨、告白或片尾' },
      en: { vibe: 'Retro & sweet (50s / doo-wop)', use: 'Nostalgic, warm, confessions or end credits' },
      ja: { vibe: 'レトロで甘い(50s / ドゥーワップ)', use: '懐かしさ・温かさ・告白やエンディング' }
    },
    pachelbel: {
      degrees: 'I–V–vi–iii–IV–I–IV–V', rec: false,
      zh: { vibe: '莊重、層層推進', use: '卡農首選;婚禮、畢業、莊嚴史詩' },
      en: { vibe: 'Stately, steadily building', use: 'Best for canon; weddings, graduations, grand & epic' },
      ja: { vibe: '荘厳で段階的に高まる', use: 'カノン最適;結婚式・卒業・壮大な場面' }
    },
    royalRoad: {
      degrees: 'IV–V–iii–vi', rec: false,
      zh: { vibe: '日系 / 動漫、情感濃烈(王道進行)', use: 'J-pop、動漫、催淚或熱血橋段' },
      en: { vibe: 'J-pop / anime, emotionally rich ("royal road")', use: 'J-pop, anime, tearjerker or hot-blooded moments' },
      ja: { vibe: 'J-POP / アニメ、情感豊か(王道進行)', use: 'J-POP・アニメ・泣き / 熱血シーン' }
    },
    andalusian: {
      degrees: 'i–VII–VI–V', rec: false,
      zh: { vibe: '西班牙 / 弗朗明哥、戲劇張力', use: '異國風、緊張、戲劇性場面' },
      en: { vibe: 'Spanish / flamenco, dramatic tension', use: 'Exotic, tense, dramatic scenes' },
      ja: { vibe: 'スペイン / フラメンコ、劇的な緊張', use: 'エキゾチック・緊張・ドラマチックな場面' }
    },
    minorLoop: {
      degrees: 'i–VI–III–VII', rec: false,
      zh: { vibe: '史詩、憂鬱(小調循環)', use: '電影 / 遊戲張力、黑暗或感傷' },
      en: { vibe: 'Epic & melancholic (minor loop)', use: 'Film / game tension, dark or sorrowful' },
      ja: { vibe: '壮大で憂いのある(短調ループ)', use: '映画 / ゲームの緊張、ダーク / 哀愁' }
    }
  };
})();
