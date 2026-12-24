/* ============================================================================
   BGM Studio v2 — Orchestrator + preset + player + tests
   Ties SongPlan → Composition → Performance → Instruments → Mix → Render → QA.
   Plays by looping the rendered buffer (best loop quality). Exposes
   window.BGM_PRESETS and window.BGMStudio.
   ========================================================================== */
window.BGM_ACTIVE = window.BGM_ACTIVE || { analyser: null, engine: null };

window.BGM_PRESETS = {
  lofi_cozy: {
    name: 'Lo-fi Cozy', bpm: 75, beatsPerBar: 4, scale: 'dorian', keyIndex: 0,
    prog: [{ d: 1, s: true }, { d: 4, s: true }, { d: 0, s: true }, { d: 5, s: true }],
    density: 0.55, mood: 0.42, swing: 0.62, reverb: 0.42, loopSec: 32,
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder instruments are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  cinematic_epic: {
    name: 'Cinematic', bpm: 86, beatsPerBar: 4, scale: 'minor', keyIndex: 0,
    composer: 'cinematic', swing: 0.5,
    prog: [{ d: 5, s: true }, { d: 3, s: true }, { d: 0, s: true }, { d: 4, s: true }],
    density: 0.6, mood: 0.34, reverb: 0.6, loopSec: 32,
    feel: { inst: { chords: 'strings', pad: 'strings', bass: 'subbass', lead: 'piano' }, kit: 'cinekit', straight: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder orchestral instruments are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  jazz_lounge: {
    name: 'Jazz Lounge', bpm: 108, beatsPerBar: 4, scale: 'major', keyIndex: 0,
    composer: 'jazz', swing: 0.5,
    prog: [{ d: 1, s: true }, { d: 4, s: true }, { d: 0, s: true }, { d: 5, s: true }], // ii–V–I–vi sevenths
    density: 0.55, mood: 0.55, reverb: 0.34, loopSec: 32,
    feel: { inst: { chords: 'ep', pad: 'ep', bass: 'upright', lead: 'piano' }, kit: 'jazzkit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder jazz instruments (upright bass, Rhodes, brush kit) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  ambient_drift: {
    name: 'Ambient Drift', bpm: 70, beatsPerBar: 4, scale: 'pentaMaj', keyIndex: 0,
    composer: 'ambient', swing: 0.5,
    prog: [{ d: 0, s: false }, { d: 3, s: false }, { d: 5, s: false }, { d: 4, s: false }],
    density: 0.4, mood: 0.6, reverb: 0.62, loopSec: 32,
    feel: { inst: { chords: 'apad', pad: 'apad', bass: 'adrone', lead: 'bell' }, kit: 'ambientkit', straight: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder ambient instruments (evolving pad, mallet, sub drone, soft percussion) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  house_groove: {
    name: 'House Groove', bpm: 124, beatsPerBar: 4, scale: 'dorian', keyIndex: 0,
    composer: 'house', swing: 0.5,
    prog: [{ d: 5, s: true }, { d: 3, s: true }, { d: 0, s: true }, { d: 4, s: true }],
    density: 0.62, mood: 0.6, reverb: 0.3, loopSec: 32,
    feel: { inst: { chords: 'pluck', pad: 'pad', bass: 'hbass', lead: 'pluck' }, kit: 'housekit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder house instruments (pluck/stab, house bass, drum machine) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  synthwave_drive: {
    name: 'Synthwave Drive', bpm: 100, beatsPerBar: 4, scale: 'minor', keyIndex: 0,
    composer: 'synthwave', swing: 0.5,
    prog: [{ d: 0, s: false }, { d: 5, s: false }, { d: 3, s: false }, { d: 4, s: false }],
    density: 0.6, mood: 0.55, reverb: 0.4, loopSec: 32,
    feel: { inst: { chords: 'swpad', pad: 'swpad', bass: 'swbass', lead: 'swlead' }, kit: 'swkit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder synthwave instruments (saw lead, analog pad, synth bass, gated drums) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  trap_night: {
    name: 'Trap Night', bpm: 140, beatsPerBar: 4, scale: 'minor', keyIndex: 0,
    composer: 'trap', swing: 0.5,
    prog: [{ d: 0, s: false }, { d: 0, s: false }, { d: 5, s: false }, { d: 3, s: false }],
    density: 0.5, mood: 0.32, reverb: 0.36, loopSec: 32,
    feel: { inst: { chords: 'tbell', pad: 'pad', bass: 'sub808', lead: 'tbell' }, kit: 'trapkit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder trap instruments (808 sub, trap kit, dark bell) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  dnb_runner: {
    name: 'Drum & Bass', bpm: 174, beatsPerBar: 4, scale: 'minor', keyIndex: 0,
    composer: 'dnb', swing: 0.5,
    prog: [{ d: 0, s: false }, { d: 5, s: false }, { d: 3, s: false }, { d: 4, s: false }],
    density: 0.6, mood: 0.45, reverb: 0.36, loopSec: 32,
    feel: { inst: { chords: 'dstab', pad: 'pad', bass: 'reese', lead: 'dstab' }, kit: 'dnbkit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder DnB instruments (reese/sub bass, breakbeat kit, stab) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  bossa_cafe: {
    name: 'Bossa Nova', bpm: 128, beatsPerBar: 4, scale: 'major', keyIndex: 0,
    composer: 'bossa', swing: 0.5,
    prog: [{ d: 1, s: true }, { d: 4, s: true }, { d: 0, s: true }, { d: 5, s: true }],
    density: 0.5, mood: 0.6, reverb: 0.34, loopSec: 32,
    feel: { inst: { chords: 'nylon', pad: 'nylon', bass: 'bbass', lead: 'nylon' }, kit: 'bossakit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder bossa instruments (nylon guitar, soft bass, clave kit) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  classical_grand: {
    name: 'Classical', bpm: 88, beatsPerBar: 4, scale: 'minor', keyIndex: 0,
    composer: 'classical', swing: 0.5,
    prog: [{ d: 0, s: true }, { d: 5, s: true }, { d: 3, s: true }, { d: 4, s: true }],
    density: 0.6, mood: 0.42, reverb: 0.5, loopSec: 32,
    feel: { inst: { chords: 'strings', pad: 'strings', bass: 'subbass', lead: 'piano' }, kit: 'cinekit', straight: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder classical instruments (grand piano, string ensemble, low strings) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  corporate_bright: {
    name: 'Corporate', bpm: 112, beatsPerBar: 4, scale: 'major', keyIndex: 0,
    composer: 'corporate', swing: 0.5,
    prog: [{ d: 0, s: true }, { d: 4, s: true }, { d: 5, s: true }, { d: 3, s: true }],
    density: 0.5, mood: 0.7, reverb: 0.32, loopSec: 32,
    feel: { inst: { chords: 'piano', pad: 'pad', bass: 'hbass', lead: 'pluck' }, kit: 'housekit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder corporate instruments (bright piano, pluck, soft bass) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  },
  chiptune_8bit: {
    name: 'Chiptune', bpm: 132, beatsPerBar: 4, scale: 'major', keyIndex: 0,
    composer: 'chiptune', swing: 0.5,
    prog: [{ d: 0, s: false }, { d: 4, s: false }, { d: 5, s: false }, { d: 3, s: false }],
    density: 0.6, mood: 0.7, reverb: 0.16, loopSec: 32,
    feel: { inst: { chords: 'sqlead', pad: 'sqlead', bass: 'sqbass', lead: 'sqlead' }, kit: 'chipkit', straight: true, tightBass: true },
    license: { type: 'placeholder', note: 'Engine output is royalty-free. Placeholder chiptune instruments (square lead/bass, 1-bit drums) are synthesized; point the InstrumentEngine manifest at CC0 / royalty-free / user-owned samples for production.' }
  }
};

(function () {
  'use strict';

  const Studio = {
    ENGINE_VERSION: 'v5.1.0', mixTarget: 'streaming_preview',
    last: null, lastRender: null, playCtx: null, src: null, gain: null, analyser: null,
    playing: false, startTime: 0, vol: 0.9, mixState: {}, _mixApply: {},
    stemBuffers: null, busGains: null, stemSources: null, previewMode: false, renderJobId: 0,
    useRealSamples: false,   // opt-in: prefer loaded real multisample packs over synth

    // build the full symbolic chain (with MelodyCritic + GrooveCritic auto-fix)
    buildOne(settings, opts) {
      opts = opts || {};
      const plan = window.BGMSongPlan.build(settings); plan.meta.engineVersion = this.ENGINE_VERSION;
      const comp = window.BGMComposition.compose(plan);
      let critics = null;
      if (opts.autofix !== false) {
        const melody = window.BGMQuality.MelodyCritic.fix(plan, comp);
        const groove = window.BGMQuality.GrooveCritic.fix(plan, comp);
        critics = { melody, groove };
      }
      const perf = window.BGMPerformance.perform(plan, comp);
      const quality = window.BGMQuality.analyzeMusic(plan, comp);
      return { plan, comp, perf, quality, critics };
    },
    hashEvents(perf) {
      const s = JSON.stringify(perf.events.map((e) => [+e.tSec.toFixed(3), e.midi || e.drumType, +e.vel.toFixed(2), e.bus]));
      let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(16);
    },
    setMixTarget(id) { this.mixTarget = id; this.lastRender = null; this.stemBuffers = null; },
    // Loudness normalization to the MixTarget's LUFS target (BS.1770) at render/
    // export. Default on. Invalidates caches so the next render reflects it.
    setLoudnessNorm(b) { b = !!b; if (b === this.loudnessNorm) return; this.loudnessNorm = b; this.lastRender = null; this.stemBuffers = null; },
    // Custom delivery loudness target overriding the MixTarget profile. Pass
    // ({lufs, tp}) to set, or null to follow the profile. Invalidates caches.
    setLoudnessTarget(t) {
      const norm = t ? { lufs: t.lufs, tp: t.tp } : null;
      if (JSON.stringify(norm) === JSON.stringify(this.loudnessTarget || null)) return;
      this.loudnessTarget = norm; this.lastRender = null; this.stemBuffers = null;
    },
    _loudOpts() {
      const o = { loudnessNorm: this.loudnessNorm !== false };
      if (this.loudnessTarget) { o.lufsTarget = this.loudnessTarget.lufs; o.tpMax = this.loudnessTarget.tp; }
      return o;
    },
    // Mixer state change is NOT a re-render trigger. It only updates live preview
    // gains (if stems are playing) and is applied at export time. Default-neutral
    // mixState leaves output byte-identical, so golden/event hashes are unaffected.
    setMixState(ms) { this.mixState = ms || {}; this.setBusGainLive(); },

    // effective linear gain for a bus from a mix state (solo wins; mute = 0)
    _busGainValue(bus, ms) {
      ms = ms || this.mixState || {};
      const avail = this.stemBuffers ? Object.keys(this.stemBuffers) : ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus', 'FXBus'];
      const soloActive = avail.some((b) => ms[b] && ms[b].solo);
      const s = ms[bus] || {};
      const audible = s.solo || (!s.mute && !soloActive);
      return (audible ? (s.gain != null ? s.gain : 1) : 0) * this._layerGain(bus);
    },
    // ---- adaptive layers (vertical remix): one "intensity" 0..1 fades buses
    // in/out around a base harmony, FMOD-style. intensity 1 = all buses full
    // (byte-identical to no-layering → golden/neutral safe).
    _LAYERS: { MusicBus: [0, 0], BassBus: [0.15, 0.35], DrumBus: [0.35, 0.55], LeadBus: [0.55, 0.78], FXBus: [0.68, 0.9] },
    _layerGain(bus) {
      const it = this.intensity == null ? 1 : this.intensity;
      if (it >= 1) return 1;
      const w = this._LAYERS[bus]; if (!w) return 1;
      if (it >= w[1]) return 1;
      if (it <= w[0]) return 0;
      const x = (it - w[0]) / (w[1] - w[0]);
      return x * x * (3 - 2 * x); // smoothstep
    },
    setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v == null ? 1 : v)); this.setBusGainLive(); },
    // ---- Intro / Loop / Outro (horizontal resequencing) -------------------
    // loopRegion = {start,end} seconds. While playing: 0→end plays once (intro),
    // then [start,end] loops. releaseToOutro() lets it run past end (outro tail).
    setLoopRegion(startSec, endSec) {
      if (startSec == null) { this.loopRegion = null; }
      else this.loopRegion = { start: startSec, end: endSec };
      if (this.src && this.playing && this.loopRegion) { this.src.loopStart = this.loopRegion.start; this.src.loopEnd = this.loopRegion.end; this.src.loop = true; }
      else if (this.src && this.playing && !this.loopRegion) { this.src.loopStart = 0; this.src.loopEnd = this.playLoopSec || (this.last && this.last.plan.loopSec); }
    },
    releaseToOutro() { if (this.src) this.src.loop = false; if (this.stemSources) this.stemSources.forEach((s) => { s.loop = false; }); },   // play through the outro then stop
    // render once and slice into intro / loop / outro region WAVs (sample-accurate)
    async exportRegions() {
      const rate = this.rate || 1, tape = rate !== 1 && this.speedMode === 'tape';
      const r0 = !this._mixIsNeutral() ? await this._renderWithMix() : (this.lastRender || await this.render());
      const r = await this._applyToneOffline(r0);
      const lr = this.loopRegion || { start: 0, end: r.loopSec };
      const sr = r.sr, total = r.channels[0].length;
      const sFix = (sec) => Math.max(0, Math.min(total, Math.round(sec * sr / (tape ? rate : 1))));
      // tape resample first so region boundaries map correctly
      const chans = tape ? this._resample(r.channels, rate) : r.channels;
      const n = chans[0].length;
      const b0 = Math.max(0, Math.min(n, Math.round(lr.start * sr / (tape ? rate : 1))));
      const b1 = Math.max(b0, Math.min(n, Math.round(lr.end * sr / (tape ? rate : 1))));
      const slice = (from, to, loop) => { if (to <= from) return null; const cs = chans.map((d) => d.slice(from, to)); return window.BGMRender.encodeWav(cs, sr, loop ? { loop: { start: 0, end: to - from } } : null); };
      return {
        intro: b0 > 0 ? slice(0, b0) : null,
        loop: slice(b0, b1, true),
        outro: b1 < n ? slice(b1, n) : null
      };
    },
    // live preview: set the per-bus GainNodes (no render). Returns false if no
    // stems-preview graph is currently active.
    setBusGainLive() {
      if (!this.busGains) return false;
      Object.keys(this.busGains).forEach((bus) => { this.busGains[bus].gain.value = this._busGainValue(bus); });
      return true;
    },
    hasStems() { return !!this.stemBuffers; },
    // tiny exponential-decay impulse for the live "space" macro reverb send
    _toneImpulse(ctx) {
      if (this._toneIR) return this._toneIR;
      const len = (ctx.sampleRate * 1.6) | 0, b = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      this._toneIR = b; return b;
    },
    // live tone macros — preview-only, no re-render. brightness 0..1 (1=open),
    // warmth 0..1 (low-shelf boost), space 0..1 (reverb wet).
    setTone(tone) { this.toneState = Object.assign({ brightness: 1, warmth: 0, space: 0 }, this.toneState || {}, tone || {}); this.setToneLive(); },
    setToneLive() {
      const tn = this.toneNodes; if (!tn) return false;
      const ts = this.toneState || { brightness: 1, warmth: 0, space: 0 };
      tn.lpf.frequency.value = 600 * Math.pow(20000 / 600, Math.max(0, Math.min(1, ts.brightness)));
      tn.shelf.gain.value = Math.max(0, Math.min(1, ts.warmth)) * 9;       // up to +9 dB
      tn.verbGain.gain.value = Math.max(0, Math.min(1, ts.space)) * 0.5;   // up to 0.5 wet
      return true;
    },
    _toneIsNeutral() { const ts = this.toneState || {}; return (ts.brightness == null || ts.brightness >= 0.999) && !(ts.warmth > 0.001) && !(ts.space > 0.001); },
    // apply the tone macros to a rendered buffer OFFLINE (for export), matching
    // the live preview chain: brightness LPF → warmth low-shelf → +space reverb.
    async _applyToneOffline(r) {
      if (this._toneIsNeutral()) return r;
      const ts = this.toneState, sr = r.sr, n = r.channels[0].length, ch = r.channels.length;
      const octx = new OfflineAudioContext(ch, n + (sr * 1.6 | 0), sr);
      const buf = octx.createBuffer(ch, n, sr);
      for (let c = 0; c < ch; c++) buf.copyToChannel(r.channels[c], c);
      const src = octx.createBufferSource(); src.buffer = buf;
      const lpf = octx.createBiquadFilter(); lpf.type = 'lowpass';
      lpf.frequency.value = 600 * Math.pow(20000 / 600, Math.max(0, Math.min(1, ts.brightness == null ? 1 : ts.brightness)));
      const shelf = octx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 220; shelf.gain.value = Math.max(0, Math.min(1, ts.warmth || 0)) * 9;
      src.connect(lpf); lpf.connect(shelf); shelf.connect(octx.destination);
      const wet = Math.max(0, Math.min(1, ts.space || 0)) * 0.5;
      if (wet > 0) {
        // deterministic IR (seeded) so exports are reproducible
        const len = (sr * 1.6) | 0, ir = octx.createBuffer(2, len, sr); let s = 0x2f6e2b1;
        for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = ((s / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / len, 3.2); } }
        const verb = octx.createConvolver(); verb.buffer = ir; const vg = octx.createGain(); vg.gain.value = wet;
        shelf.connect(verb); verb.connect(vg); vg.connect(octx.destination);
      }
      src.start();
      const out = await octx.startRendering();
      const chans = []; for (let c = 0; c < ch; c++) chans.push(out.getChannelData(c).slice(0, n));
      return { sr, channels: chans, loopSec: r.loopSec };
    },

    generate(settings) {
      this._lastSettings = Object.assign({}, settings);
      this.sectionVars = {};       // section rerolls reset on a fresh composition
      this.last = this.buildOne(settings);
      this.lastRender = null;      // invalidate cached audio
      this.stemBuffers = null;     // composition changed → stems are stale
      return this.last;
    },

    // ---- per-section reroll (variation splice) -----------------------------
    // Rerolls ONE arrangement section (by name) while keeping everything else
    // byte-identical. Deterministic: result is a pure function of
    // (settings, sectionVars). Splices a salted-seed variant's events over the
    // base only within that section's beat range(s), then re-performs. Never
    // touches buildOne's golden path (sectionVars only set via this API).
    sectionNames() {
      if (!this.last) return [];
      const seen = []; (this.last.plan.sections || []).forEach((s) => { if (s.name !== 'break' && seen.indexOf(s.name) < 0) seen.push(s.name); });
      return seen;
    },
    rerollSection(name) {
      if (!this.last || !this._lastSettings) return;
      this.sectionVars = this.sectionVars || {};
      this.sectionVars[name] = (this.sectionVars[name] || 0) + 1;
      this._applySectionVars();
    },
    resetSection(name) {
      if (!this.sectionVars || !this.sectionVars[name]) return;
      delete this.sectionVars[name];
      this._applySectionVars();
    },
    clearSectionVars() {
      if (!this.sectionVars || !Object.keys(this.sectionVars).length) return;
      this.sectionVars = {};
      this._applySectionVars();
    },
    _hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; },
    _applySectionVars() {
      const base = this.buildOne(this._lastSettings);   // pristine, critic-applied
      const plan = base.plan, bpb = plan.beatsPerBar, barSec = plan.barSec;
      const comp = base.comp;
      let events = base.perf.events.slice();
      let kickTimes = (base.perf.kickTimes || []).slice();
      const vars = this.sectionVars || {};
      Object.keys(vars).forEach((secName) => {
        if (!vars[secName]) return;
        const secs = (plan.sections || []).filter((s) => s.name === secName);
        if (!secs.length) return;
        const beatR = secs.map((s) => [s.startBar * bpb, (s.startBar + s.bars) * bpb]);
        const timeR = secs.map((s) => [s.startBar * barSec, (s.startBar + s.bars) * barSec]);
        const inBeat = (b) => beatR.some((r) => b >= r[0] && b < r[1]);
        const inTime = (t) => timeR.some((r) => t >= r[0] - 1e-4 && t < r[1] - 1e-4);
        const salt = (Math.imul(vars[secName], 2654435761) ^ this._hashStr(secName)) | 0;
        const variant = window.BGMComposition.compose(Object.assign({}, plan, { seed: (plan.seed + salt) | 0 }));
        const vPerf = window.BGMPerformance.perform(plan, variant);
        // comp splice (drives quality + visualizers) — by beat range
        ['chords', 'pad', 'bass', 'lead', 'drums'].forEach((part) => {
          const kept = (comp[part] || []).filter((e) => !inBeat(e.beat));
          const fresh = (variant[part] || []).filter((e) => inBeat(e.beat));
          comp[part] = kept.concat(fresh).sort((a, b) => (a.beat || 0) - (b.beat || 0));
        });
        // perf splice (drives audio) — by time range, so non-rerolled events
        // keep base humanization byte-for-byte (only this section re-randomizes)
        events = events.filter((e) => !inTime(e.tSec)).concat(vPerf.events.filter((e) => inTime(e.tSec)));
        kickTimes = kickTimes.filter((t) => !inTime(t)).concat((vPerf.kickTimes || []).filter((t) => inTime(t)));
      });
      events.sort((a, b) => a.tSec - b.tSec); kickTimes.sort((a, b) => a - b);
      const perf = { events, kickTimes, loopSec: plan.loopSec };
      const quality = window.BGMQuality.analyzeMusic(plan, comp);
      this.last = { plan, comp, perf, quality, critics: base.critics };
      this.lastRender = null; this.stemBuffers = null;
    },

    // render the 5 neutral stems once for live preview mixing (no mute/solo baked)
    async buildStemsPreview() {
      if (!this.last) throw new Error('call generate() first');
      const job = ++this.renderJobId;
      const prev = this._mixApply; this._mixApply = {};
      let stems;
      try { stems = await window.BGMRender.renderStems(this.last.plan, this.last.perf, { crossfade: 0.012, target: this.mixTarget, useRealSamples: this.useRealSamples }); }
      finally { this._mixApply = prev; }
      if (job !== this.renderJobId) return null;   // superseded by a newer job
      this.stemBuffers = stems;
      return stems;
    },
    // play via 5 stem sources → per-bus GainNodes → master (live mixable)
    playStems() {
      if (!this.stemBuffers) return false;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.playCtx = this.playCtx || new Ctx();
      if (this.playCtx.state === 'suspended') this.playCtx.resume();
      this.stop();
      const ctx = this.playCtx, master = ctx.createGain(); master.gain.value = this.vol;
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      // live tone macros (adjustable without re-render): brightness LPF →
      // warmth low-shelf → master out; plus a parallel reverb (space) send.
      const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 20000;
      const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 220; shelf.gain.value = 0;
      const verb = ctx.createConvolver(); verb.buffer = this._toneImpulse(ctx);
      const verbGain = ctx.createGain(); verbGain.gain.value = 0;
      master.connect(lpf); lpf.connect(shelf); shelf.connect(an);
      shelf.connect(verb); verb.connect(verbGain); verbGain.connect(an);
      an.connect(ctx.destination);
      this.toneNodes = { lpf, shelf, verbGain };
      this.busGains = {}; this.stemSources = [];
      Object.keys(this.stemBuffers).forEach((bus) => {
        const sb = this.stemBuffers[bus];
        const buf = ctx.createBuffer(sb.channels.length, sb.length, sb.sr);
        for (let c = 0; c < sb.channels.length; c++) buf.copyToChannel(sb.channels[c], c);
        const src = ctx.createBufferSource(); src.buffer = buf;
        { const lr = this.loopRegion; src.loop = true; src.loopStart = lr ? Math.max(0, lr.start) : 0; src.loopEnd = lr ? Math.min(sb.loopSec, lr.end) : sb.loopSec; }
        const g = ctx.createGain(); g.gain.value = this._busGainValue(bus);
        src.connect(g); g.connect(master);
        this.busGains[bus] = g; this.stemSources.push(src);
      });
      this.setToneLive();
      const t0 = ctx.currentTime + 0.03; this.stemSources.forEach((s) => { s.playbackRate.value = this.rate || 1; s.start(t0, 0); });
      this.master = master; this.gain = master; this.analyser = an;
      this.playing = true; this.previewMode = true; this.startTime = t0; this.seekOffset = 0;
      window.BGM_ACTIVE.analyser = an; window.BGM_ACTIVE.engine = 'studio';
      return true;
    },

    async render(opts) {
      if (!this.last) throw new Error('call generate() first');
      const o = Object.assign({ crossfade: 0.012, target: this.mixTarget, studio: this }, this._loudOpts(), opts || {});
      if (o.useRealSamples == null) o.useRealSamples = this.useRealSamples;
      const sa = this._speedAdjusted();
      const r = await window.BGMRender.render(sa.plan, sa.perf, o);
      this.lastRender = r;
      return r;
    },

    async play(opts) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.playCtx = this.playCtx || new Ctx();
      if (this.playCtx.state === 'suspended') this.playCtx.resume();
      const r = this.lastRender || await this.render(opts);
      this.stop();
      const ctx = this.playCtx;
      const buf = ctx.createBuffer(r.channels.length, r.length, r.sr);
      for (let c = 0; c < r.channels.length; c++) buf.copyToChannel(r.channels[c], c);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const lr = this.loopRegion, ls = lr ? Math.max(0, lr.start) : 0, le = lr ? Math.min(r.loopSec, lr.end) : r.loopSec;
      src.loop = true; src.loopStart = ls; src.loopEnd = le;
      src.playbackRate.value = this.rate || 1;
      const gain = ctx.createGain(); gain.gain.value = this.vol;
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      src.connect(gain); gain.connect(an); an.connect(ctx.destination);
      src.start(ctx.currentTime + 0.02, 0);
      this.src = src; this.gain = gain; this.analyser = an; this.playing = true; this.startTime = ctx.currentTime + 0.02; this.seekOffset = 0;
      this.playBuf = buf; this.playGain = gain; this.playLoopSec = r.loopSec;
      window.BGM_ACTIVE.analyser = an; window.BGM_ACTIVE.engine = 'studio';
      return r;
    },
    stop() {
      if (this.src) { try { this.src.stop(); } catch (e) {} this.src.disconnect(); this.src = null; }
      if (this.stemSources) { this.stemSources.forEach((s) => { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} }); this.stemSources = null; this.busGains = null; this.toneNodes = null; }
      this.playing = false; this.previewMode = false;
      if (window.BGM_ACTIVE.analyser === this.analyser) { window.BGM_ACTIVE.analyser = null; window.BGM_ACTIVE.engine = null; }
    },
    position() {
      if (!this.playing || !this.last) return 0;
      const L = this.last.plan.loopSec, rate = this.rate || 1;
      const off = (this.seekOffset || 0) + (this.playCtx.currentTime - this.startTime) * rate;
      return ((off % L) + L) % L / L;
    },
    // ---- seek + speed (preview: playbackRate, slight pitch shift) ----------
    // recreate playback source(s) at a buffer offset, reusing the live gain graph
    _restartAt(off) {
      const ctx = this.playCtx; if (!ctx) return; const rate = this.rate || 1;
      if (this.previewMode && this.stemBuffers && this.busGains) {
        if (this.stemSources) this.stemSources.forEach((s) => { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} });
        this.stemSources = [];
        Object.keys(this.stemBuffers).forEach((bus) => {
          const sb = this.stemBuffers[bus];
          const buf = ctx.createBuffer(sb.channels.length, sb.length, sb.sr);
          for (let c = 0; c < sb.channels.length; c++) buf.copyToChannel(sb.channels[c], c);
          const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = 0; src.loopEnd = sb.loopSec;
          src.playbackRate.value = rate; src.connect(this.busGains[bus]); this.stemSources.push(src);
        });
        const t0 = ctx.currentTime + 0.02; this.stemSources.forEach((s) => s.start(t0, off));
        this.startTime = t0; this.seekOffset = off;
      } else if (this.playBuf && this.playGain) {
        if (this.src) { try { this.src.stop(); } catch (e) {} try { this.src.disconnect(); } catch (e) {} }
        const src = ctx.createBufferSource(); src.buffer = this.playBuf; src.loop = true; src.loopStart = 0; src.loopEnd = this.playLoopSec;
        src.playbackRate.value = rate; src.connect(this.playGain);
        const t0 = ctx.currentTime + 0.02; src.start(t0, off);
        this.src = src; this.startTime = t0; this.seekOffset = off;
      }
    },
    seek(frac) {
      if (!this.last || !this.playing) return;
      const L = this.last.plan.loopSec;
      frac = Math.max(0, Math.min(0.9999, frac));
      this._restartAt(frac * L);
    },
    setSpeed(rate, mode) {
      rate = Math.max(0.25, Math.min(4, rate || 1));
      this.speedMode = (mode === 'tape') ? 'tape' : 'tempo';
      // tape (nightcore) = instant playbackRate (pitch+speed). tempo = pitch-
      // preserved, needs a re-render at scaled timing → playbackRate stays 1.
      const pr = (this.speedMode === 'tape') ? rate : 1;
      if (this.playing && this.last) {
        const cur = this.position() * this.last.plan.loopSec; // old rate
        this.rate = rate;
        if (this.src) this.src.playbackRate.value = pr;
        if (this.stemSources) this.stemSources.forEach((s) => { s.playbackRate.value = pr; });
        this.startTime = this.playCtx.currentTime; this.seekOffset = cur;
      } else {
        this.rate = rate;
      }
    },
    // tempo-scaled perf for render/export (pitch-preserved time stretch). tape
    // mode renders at base timing (playbackRate/resample handles speed+pitch).
    _speedAdjusted() {
      const rate = this.rate || 1;
      if (rate === 1 || this.speedMode !== 'tempo') return { plan: this.last.plan, perf: this.last.perf };
      const p = this.last.perf;
      const perf = {
        events: p.events.map((e) => Object.assign({}, e, { tSec: e.tSec / rate, durSec: e.durSec / rate })),
        kickTimes: (p.kickTimes || []).map((t) => t / rate),
        loopSec: this.last.plan.loopSec / rate
      };
      const plan = Object.assign({}, this.last.plan, { loopSec: this.last.plan.loopSec / rate, barSec: this.last.plan.barSec / rate, bpm: this.last.plan.bpm * rate });
      return { plan, perf };
    },
    setVol(v) { this.vol = v; if (this.gain) this.gain.gain.value = v; },

    // toggle real multisample packs. Invalidates cached renders so the next
    // play/export re-renders through the chosen instrument source.
    setRealSamples(b) {
      b = !!b;
      if (b === this.useRealSamples) return;
      this.useRealSamples = b;
      this.lastRender = null; this.stemBuffers = null;
    },

    // offline render with the CURRENT mixer state applied (for export). Does not
    // touch the cached neutral lastRender used by preview/visualization.
    async _renderWithMix() {
      const prev = this._mixApply; this._mixApply = this.mixState || {};
      const sa = this._speedAdjusted();
      try { return await window.BGMRender.render(sa.plan, sa.perf, Object.assign({ crossfade: 0.012, target: this.mixTarget, useRealSamples: this.useRealSamples, studio: this }, this._loudOpts())); }
      finally { this._mixApply = prev; }
    },
    // resample channels by `rate` (nightcore: shorter + pitch up). Used by tape-mode export.
    _resample(chans, rate) {
      if (!rate || rate === 1) return chans;
      return chans.map((d) => {
        const n = Math.floor(d.length / rate), out = new Float32Array(n);
        for (let i = 0; i < n; i++) { const x = i * rate, i0 = x | 0, f = x - i0; const a = d[i0] || 0, b = d[i0 + 1] || 0; out[i] = a + (b - a) * f; }
        return out;
      });
    },
    _mixIsNeutral() {
      const ms = this.mixState || {};
      if ((this.intensity == null ? 1 : this.intensity) < 1) return false;   // adaptive layers must bake at export
      return !Object.keys(ms).some((b) => ms[b] && (ms[b].mute || ms[b].solo || (ms[b].gain != null && ms[b].gain !== 1)));
    },

    async exportWav() {
      const rate = this.rate || 1, tape = rate !== 1 && this.speedMode === 'tape', tempo = rate !== 1 && this.speedMode === 'tempo';
      // tempo mode must re-render at scaled timing (cached lastRender is base tempo)
      const r = !this._mixIsNeutral() ? await this._renderWithMix() : (tempo ? await this.render() : (this.lastRender || await this.render()));
      const rt = await this._applyToneOffline(r);
      const channels = tape ? this._resample(rt.channels, rate) : rt.channels;
      return window.BGMRender.encodeWav(channels, rt.sr, { loop: this._loopFrames(channels[0].length) });
    },
    // Loop points for a rendered file of `frames` samples: the loop region if one is set, otherwise
    // the whole file (the render is already a seamless loop). The region is in base-tempo seconds,
    // so it is scaled by the file's length, which covers tape and tempo speed changes alike.
    _loopFrames(frames) {
      const base = this.last && this.last.plan && this.last.plan.loopSec, lr = this.loopRegion;
      if (!lr || !base || !(lr.end > lr.start)) return { start: 0, end: frames };
      const at = (sec) => Math.max(0, Math.min(frames, Math.round(sec / base * frames)));
      const start = at(lr.start), end = at(lr.end);
      return end - start >= 2 ? { start, end } : { start: 0, end: frames };
    },
    async exportStems() {
      const stems = await window.BGMRender.renderStems(this.last.plan, this.last.perf, { crossfade: 0.012, target: this.mixTarget, useRealSamples: this.useRealSamples });
      const out = {};
      for (const k in stems) out[k] = window.BGMRender.encodeWav(stems[k].channels, stems[k].sr);
      return out;
    },
    // Lossless FLAC of the same audio as exportWav (mix, tone and speed applied), about 25–45% smaller
    async exportFlac() {
      const rate = this.rate || 1, tape = rate !== 1 && this.speedMode === 'tape', tempo = rate !== 1 && this.speedMode === 'tempo';
      const r = !this._mixIsNeutral() ? await this._renderWithMix() : (tempo ? await this.render() : (this.lastRender || await this.render()));
      const rt = await this._applyToneOffline(r);
      const channels = tape ? this._resample(rt.channels, rate) : rt.channels;
      return new Blob([window.BGMFlac.encodeFlac(channels, rt.sr)], { type: 'audio/flac' });
    },
    // Ogg Opus of the same audio as exportWav, via the browser's own Opus encoder (about a tenth of the WAV size)
    async exportOgg() {
      if (!window.BGMOgg || !(await window.BGMOgg.supported())) throw new Error('ogg-unavailable');
      const rate = this.rate || 1, tape = rate !== 1 && this.speedMode === 'tape', tempo = rate !== 1 && this.speedMode === 'tempo';
      const r = !this._mixIsNeutral() ? await this._renderWithMix() : (tempo ? await this.render() : (this.lastRender || await this.render()));
      const rt = await this._applyToneOffline(r);
      const channels = tape ? this._resample(rt.channels, rate) : rt.channels;
      return new Blob([await window.BGMOgg.encodeOggOpus(channels, rt.sr, 160)], { type: 'audio/ogg' });
    },
    // Standard MIDI file of the current song (notes only, at the composed tempo)
    async exportMidi() {
      return new Blob([window.BGMMidi.encodeMidi(this.last.plan, this.last.perf)], { type: 'audio/midi' });
    },
    async exportJSON() {
      const r = this.lastRender;
      return window.BGMRender.exportJSON(this.last.plan, this.last.perf, r ? r.qa : null);
    },
    async exportMp3() {
      if (!window.lamejs) throw new Error('mp3-unavailable');
      const rate = this.rate || 1, tape = rate !== 1 && this.speedMode === 'tape', tempo = rate !== 1 && this.speedMode === 'tempo';
      const r0 = !this._mixIsNeutral() ? await this._renderWithMix() : (tempo ? await this.render() : (this.lastRender || await this.render()));
      const rTone = await this._applyToneOffline(r0);
      const r = tape ? { sr: rTone.sr, channels: this._resample(rTone.channels, rate) } : rTone;
      const kbps = [128, 192, 256, 320].includes(this.mp3Kbps) ? this.mp3Kbps : 192;
      const enc = new window.lamejs.Mp3Encoder(r.channels.length, r.sr, kbps);
      const toInt = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? s * 0x8000 : s * 0x7FFF; } return o; };
      const L = toInt(r.channels[0]), R = toInt(r.channels[1] || r.channels[0]);
      const block = 1152, data = [];
      for (let i = 0; i < L.length; i += block) { const mp3 = enc.encodeBuffer(L.subarray(i, i + block), R.subarray(i, i + block)); if (mp3.length) data.push(mp3); }
      const end = enc.flush(); if (end.length) data.push(end);
      return new Blob(data, { type: 'audio/mpeg' });
    },

    // ---- QA test suite ----
    async runTests() {
      const T = []; const add = (name, pass, detail) => T.push({ name, pass: !!pass, detail: detail || '' });
      const base = { preset: 'lofi_cozy', seed: 4242, loopSec: 32 };

      // 1. determinism of SongPlan + events
      const p1 = window.BGMSongPlan.build(base), p2 = window.BGMSongPlan.build(base);
      const c1 = window.BGMComposition.compose(p1), c2 = window.BGMComposition.compose(p2);
      const e1 = window.BGMPerformance.perform(p1, c1).events, e2 = window.BGMPerformance.perform(p2, c2).events;
      add('deterministic plan + events (same seed)',
        JSON.stringify(p1) === JSON.stringify(p2) && e1.length === e2.length && JSON.stringify(e1.slice(0, 20)) === JSON.stringify(e2.slice(0, 20)),
        `${e1.length} events`);

      // 2. arrangement contains required sections
      const need = ['intro', 'A', 'Avar', 'B', 'break', 'build', 'outro'];
      const names = p1.sections.map((s) => s.name);
      const haveAll = need.every((n) => names.includes(n));
      add('arrangement contains required sections', haveAll, names.join(' → '));

      // 3. melody uses motif transforms
      const tr = c1.transformsUsed;
      add('melody uses motif transforms', tr.includes('repeat') && (tr.includes('transpose') || tr.includes('contrast') || tr.includes('cadence')), tr.join(', '));

      // 4. drum fills appear before section transitions
      const fills = c1.drums.filter((d) => d.fill);
      const lastBars = p1.sections.map((s) => s.startBar + s.bars - 1);
      const fillsAtBoundaries = fills.some((f) => lastBars.includes(Math.floor(f.beat / p1.beatsPerBar)));
      add('drum fills before section transitions', fills.length > 0 && fillsAtBoundaries, `${fills.length} fill hits`);

      // 5. no clipping in rendered output
      this.generate(base);
      const r = await this.render({ crossfade: 0, useRealSamples: false });
      add('no clipping in render', r.qa.clippingSamples === 0 && r.qa.peakDbfs <= -0.1, `peak ${r.qa.peakDbfs} dBFS, clip ${r.qa.clippingSamples}`);
      add('seamless loop seam score ≥ 0.6', r.qa.loopSeamScore >= 0.6, `score ${r.qa.loopSeamScore}`);

      // 6. exported metadata contains seed/preset/style/license (build locally
      //    so a concurrent UI re-generate can't clobber this.last mid-test)
      const mo = this.buildOne(base);
      const meta = JSON.parse(await window.BGMRender.exportJSON(mo.plan, mo.perf, null).text());
      add('export metadata has seed/preset/style/license',
        meta.meta.seed === base.seed && !!meta.meta.preset && !!meta.meta.style && !!meta.license,
        `seed=${meta.meta.seed}, preset=${meta.meta.preset}`);

      // 6b. MIDI export reads back: type 1, one note per playable event, every note released, tempo kept
      {
        const midi = window.BGMMidi.parseMidi(window.BGMMidi.encodeMidi(mo.plan, mo.perf));
        const playable = mo.perf.events.filter((e) => e.drumType ? window.BGMMidi.GM_DRUMS[e.drumType] != null : Number.isInteger(e.midi)).length;
        const notes = midi.tracks.reduce((n, tr) => n + tr.notes.length, 0);
        const open = midi.tracks.reduce((n, tr) => n + tr.unclosed + (tr.ended ? 0 : 1), 0);
        const tempoOk = midi.tracks[0].tempo === Math.round(60000000 / mo.plan.bpm);
        add('MIDI export round-trips notes, tempo and track ends',
          midi.format === 1 && notes > 0 && notes <= playable && playable - notes <= playable * 0.05 && open === 0 && tempoOk,
          `${notes}/${playable} notes, ${midi.tracks.length} tracks, open=${open}`);
      }

      // 6c. WAV loop points: the 'smpl' chunk holds the loop, and the RIFF size still covers the file
      {
        const ch = [new Float32Array(1000), new Float32Array(1000)];
        const ab = await window.BGMRender.encodeWav(ch, 44100, { loop: { start: 100, end: 900 } }).arrayBuffer();
        const lp = window.BGMRender.readWavLoop(ab), plain = window.BGMRender.readWavLoop(await window.BGMRender.encodeWav(ch, 44100).arrayBuffer());
        add('WAV export embeds sample-accurate loop points (smpl)',
          !!lp && lp.start === 100 && lp.end === 900 && lp.riffSize === ab.byteLength - 8 && plain === null,
          lp ? `loop ${lp.start}–${lp.end}, ${ab.byteLength} B` : 'no smpl chunk');
      }

      // 6d. FLAC export decodes back to exactly the 16-bit samples a WAV would hold, and is smaller
      {
        const n = 20000, L = new Float32Array(n), R = new Float32Array(n);
        for (let i = 0; i < n; i++) { L[i] = 0.6 * Math.sin(i * 0.031) + 0.2 * Math.sin(i * 0.17); R[i] = 0.5 * Math.sin(i * 0.031 + 0.4); }
        L[123] = 1.5; R[456] = -1.5;   // clipped like the WAV encoder clips
        const flac = window.BGMFlac.encodeFlac([L, R], 44100), back = window.BGMFlac.decodeFlac(flac);
        const a = window.BGMFlac.toInt16(L), b = window.BGMFlac.toInt16(R);
        let diff = 0; for (let i = 0; i < n; i++) if (back.channels[0][i] !== a[i] || back.channels[1][i] !== b[i]) diff++;
        add('FLAC export is lossless and smaller than WAV',
          diff === 0 && back.sampleRate === 44100 && flac.length < n * 4,
          `${diff} differing samples, ${flac.length} B vs ${n * 4} B PCM`);
      }

      // 6e. Ogg Opus export: valid Ogg pages, the right length, and the browser plays it back
      if (window.BGMOgg && await window.BGMOgg.supported()) {
        const n = 88200, L = new Float32Array(n), R = new Float32Array(n);
        for (let i = 0; i < n; i++) { L[i] = 0.4 * Math.sin(i * 2 * Math.PI * 440 / 44100); R[i] = 0.4 * Math.sin(i * 2 * Math.PI * 660 / 44100); }
        const ogg = await window.BGMOgg.encodeOggOpus([L, R], 44100, 160), info = window.BGMOgg.readOgg(ogg);
        const pages = info.pages, last = pages[pages.length - 1];
        const okPages = pages.every((p) => p.crcOk) && pages[0].flags === 2 && last.flags === 4 && pages.every((p, i) => p.seq === i);
        const okLength = last.granule === info.preSkip + 96000 && info.channels === 2 && info.inputRate === 44100;
        let played = 0;
        try {
          const ctx = new OfflineAudioContext(2, 1, 48000);
          const buf = await ctx.decodeAudioData(ogg.buffer.slice(0));
          played = buf.duration;
        } catch (_) { played = -1; }
        add('Ogg Opus export is a valid stream of the right length that the browser decodes',
          okPages && okLength && Math.abs(played - 2) < 0.03 && ogg.length < n * 4 / 5,
          `${pages.length} pages, granule ${last.granule} (pre-skip ${info.preSkip}), decoded ${played.toFixed ? played.toFixed(3) : played} s, ${ogg.length} B`);
      } else {
        add('Ogg Opus export (skipped: this browser has no WebCodecs Opus encoder)', true, 'skipped');
      }

      // ---- v3 quality-control tests ----
      const a = this.buildOne({ preset: 'lofi_cozy', seed: 123, loopSec: 32 });
      const b = this.buildOne({ preset: 'lofi_cozy', seed: 123, loopSec: 32 });
      add('same seed + preset + version → same event JSON',
        JSON.stringify(a.perf.events) === JSON.stringify(b.perf.events) && a.plan.meta.engineVersion === b.plan.meta.engineVersion,
        a.plan.meta.engineVersion);

      add('golden seed deterministic output (hash)', this.hashEvents(a.perf) === this.hashEvents(b.perf), this.hashEvents(a.perf));

      const qf = ['motifScore', 'phraseBalanceScore', 'sectionContrastScore', 'harmonicStabilityScore', 'grooveScore', 'repetitionScore', 'densityCurveScore', 'bassMudRisk', 'loopMusicalityScore', 'commercialReadinessScore'];
      add('MusicQualityReport has stable fields', qf.every((f) => typeof a.quality[f] === 'number'), `${qf.length} fields`);

      // MelodyCritic improves a weak melody (legacy path — under Composer v2
      // the melody is correct by construction and the critic keeps only a
      // register net, so the fixer is exercised via arrange:'legacy')
      const w = this.buildOne({ preset: 'lofi_cozy', seed: 7, loopSec: 32, arrange: 'legacy' }, { autofix: false });
      w.comp.lead.forEach((n, i) => { n.midi = 40 + (i * 11) % 44; }); // scramble: big leaps, wide register
      const mBefore = window.BGMQuality.MelodyCritic.health(w.plan, w.comp);
      window.BGMQuality.MelodyCritic.fix(w.plan, w.comp);
      const mAfter = window.BGMQuality.MelodyCritic.health(w.plan, w.comp);
      add('MelodyCritic improves weak melody score', mAfter > mBefore, `${mBefore} → ${mAfter}`);

      // GrooveCritic adds fills before transitions
      const g = this.buildOne({ preset: 'lofi_cozy', seed: 9, loopSec: 32 }, { autofix: false });
      g.comp.drums = g.comp.drums.filter((d) => !d.fill);
      const gr = window.BGMQuality.GrooveCritic.fix(g.plan, g.comp);
      add('GrooveCritic adds fills before transitions', gr.after > gr.before && gr.after > 0, `${gr.before} → ${gr.after}`);

      // ---- QA v4 (Phase 3): vertical metrics reported + gated on v2 only ----
      const q4f = ['verticalDissonanceScore', 'voiceLeadingCost', 'registerCollisionScore', 'motifFidelityScore'];
      add('QA v4 reports vertical metrics', q4f.every((f) => typeof a.quality[f] === 'number'),
        q4f.map((f) => `${f}=${a.quality[f]}`).join(' '));
      const T4 = window.BGMQuality.THRESH4;
      add('QA v4 gates pass on v2 path (correct by construction)',
        a.quality.verticalDissonanceScore >= T4.verticalDissonanceScore && a.quality.voiceLeadingCost <= T4.voiceLeadingCost &&
        a.quality.registerCollisionScore <= T4.registerCollisionScore && a.quality.motifFidelityScore >= T4.motifFidelityScore,
        a.quality.warnings.join('; ') || 'clean');
      const qLeg = this.buildOne({ preset: 'lofi_cozy', seed: 123, loopSec: 32, arrange: 'legacy' }).quality;
      add('QA v4 never gates the legacy path',
        !qLeg.warnings.some((w) => /vertical|voiceLeading|registerCollision|motifFidelity/.test(w)) && typeof qLeg.verticalDissonanceScore === 'number',
        `legacy vds=${qLeg.verticalDissonanceScore} (report-only)`);

      // ---- Phase 5 (R7): sample coverage — multi-zone must keep resampling
      // within ±7 st, and non-loop non-decaying instruments must never
      // outlast their sample. Render-layer correct-by-construction guard.
      {
        const MAN = window.BGMInstruments.MANIFESTS;
        const DEF_INST = { chords: 'ep', pad: 'pad', bass: 'bass', lead: 'ep' };  // perform() ROUTE defaults (lofi has no feel)
        const covBad = [], durBad = [];
        Object.keys(window.BGM_PRESETS).forEach((p) => {
          const preset = window.BGM_PRESETS[p];
          const r = this.buildOne({ preset: p, seed: 4242, loopSec: 32 });
          const spb = 60 / preset.bpm;
          ['bass', 'chords', 'pad', 'lead'].forEach((trk) => {
            const iid = (preset.feel && preset.feel.inst && preset.feel.inst[trk]) || DEF_INST[trk]; const man = MAN[iid];
            if (!man || !man.zones) return;
            (r.comp[trk] || []).forEach((n) => {
              const z = man.zones.find((zz) => n.midi >= zz.lo && n.midi <= zz.hi) || man.zones[0];
              const d = Math.abs(n.midi - z.root);
              if (d > 7) covBad.push(p + '/' + trk + '(' + iid + ') midi ' + n.midi + ' root ' + z.root);
              if (!man.sustainLoop && !man.decays && man.sampleSec) {
                const avail = man.sampleSec / Math.pow(2, (n.midi - z.root) / 12);
                if (n.durBeats * spb > avail + 0.05) durBad.push(p + '/' + trk + '(' + iid + ') ' + (n.durBeats * spb).toFixed(2) + 's > ' + avail.toFixed(2) + 's');
              }
            });
          });
        });
        add('sample coverage: every note within ±7 st of a zone root', covBad.length === 0, covBad.slice(0, 4).join('; ') || '12 presets clean');
        add('sample coverage: sustained notes never outlast their sample', durBad.length === 0, durBad.slice(0, 4).join('; ') || 'clean (loops + decays exempt)');

        // R9: the low register must BREATHE — no single low note (< midi 48)
        // may be HELD longer than 80% of a bar. This is the true anti-drone
        // invariant: it catches wall-to-wall sustained pedals (the fatiguing
        // shape blind testers flagged) while passing idiomatic dense low
        // parts — a jazz walking bass is ~95% time-covered but each note is a
        // short re-articulated pluck, so its longest single note stays short.
        const droneBad = [];
        Object.keys(window.BGM_PRESETS).forEach((p) => {
          [1011, 2027, 4099].forEach((seed) => {
            const r = this.buildOne({ preset: p, seed, loopSec: 32 });
            const bpb2 = r.plan.beatsPerBar;
            let longest = 0;
            (r.comp.bass || []).forEach((n) => { if (n.midi >= 48) return; if (n.durBeats > longest) longest = n.durBeats; });
            const frac = longest / bpb2;
            if (frac > 0.8) droneBad.push(`${p}@${seed} ${(frac * 100).toFixed(0)}%bar`);
          });
        });
        add('low register breathes: no held low note > 80% of a bar', droneBad.length === 0, droneBad.slice(0, 5).join(', ') || 'all pulsing (walking-bass-safe)');
      }

      // ---- Phase 5b (R8): node-synth timbre backend (default ON) ----
      {
        const missing = [];
        Object.keys(window.BGM_PRESETS).forEach((p) => {
          const r0 = this.buildOne({ preset: p, seed: 4242, loopSec: 32 });
          new Set(r0.perf.events.filter((e) => !e.drumType).map((e) => e.inst)).forEach((iid) => {
            if (!window.BGMSynthVoices.has(iid)) missing.push(p + '/' + iid);
          });
        });
        add('node synth: patch coverage for every melodic instrument in use', missing.length === 0, missing.slice(0, 6).join(', ') || '12 presets covered');
        for (const p of ['cinematic_epic', 'synthwave_drive', 'trap_night']) {
          this.generate({ preset: p, seed: 1011, loopSec: 16 });
          const rr = await this.render({ crossfade: 0.012 });
          add(`node synth render clean: ${p}`, rr.qa.clippingSamples === 0 && rr.qa.peakDbfs <= -0.1, `peak ${rr.qa.peakDbfs}, clip ${rr.qa.clippingSamples}`);
        }
        // repeat-stability: two renders of the same plan+perf must match within
        // float tolerance (bit-identity is not guaranteed by the browser —
        // Chrome's ConvolverNode partitions its FFT work across threads; the
        // symbolic layer is already gated bit-exact by the event hashes)
        this.generate({ preset: 'cinematic_epic', seed: 1011, loopSec: 16 });
        const d1 = await window.BGMRender.render(this.last.plan, this.last.perf, { crossfade: 0, target: 'streaming_preview' });
        const d2 = await window.BGMRender.render(this.last.plan, this.last.perf, { crossfade: 0, target: 'streaming_preview' });
        let maxDiff = 0;
        {
          const c1 = d1.channels[0], c2 = d2.channels[0];
          const n = Math.min(c1.length, c2.length);
          if (c1.length !== c2.length) maxDiff = 1;
          else for (let i = 0; i < n; i += 97) { const dd = Math.abs(c1[i] - c2[i]); if (dd > maxDiff) maxDiff = dd; }
        }
        add('node synth render stable across repeats', maxDiff < 1e-3, `max sampled diff ${maxDiff.toExponential(1)}`);
        // baked fallback still renders (A/B arm of the timbre blind test)
        const db = await window.BGMRender.render(this.last.plan, this.last.perf, { crossfade: 0, target: 'streaming_preview', useNodeSynth: false });
        add('baked fallback path still renders clean', db.qa.clippingSamples === 0, `peak ${db.qa.peakDbfs}`);
        this.generate(base); this.lastRender = null;
      }

      // ReferenceProfile stores no melody/chord data
      const prof = window.BGMReference.profileFromChannels([new Float32Array(44100), new Float32Array(44100)], 44100, 90);
      add('ReferenceProfile stores no melody/chord/note data',
        !('melody' in prof) && !('chords' in prof) && !('notes' in prof) && prof.containsMusicalMaterial === false,
        'curves only');

      // Asset manifest validation
      const badV = window.BGMAssets.validate([{ id: 'x', family: 'keys', rootNote: 60, sampleRate: 44100, peakDbfs: -3 }]);
      add('asset manifest rejects missing license', badV.ok === false && badV.errors.some((e) => /license/.test(e)), badV.errors[0] || '');
      const okV = window.BGMAssets.validate();
      add('built-in asset manifest validates', okV.ok, `${okV.assetCount} assets, ${okV.familyCount} families`);

      // SampleLibrary (real multisample packs): lazy load + determinism + license
      if (window.BGMSamples) {
        const hBefore = this.hashEvents(a.perf);
        await window.BGMSamples.loadPack('grandpiano');
        const ready = window.BGMSamples.stateOf('grandpiano') === 'ready';
        add('SampleLibrary lazy-loads pack to ready', ready, window.BGMSamples.stateOf('grandpiano'));
        const hAfter = this.hashEvents(this.buildOne({ preset: 'lofi_cozy', seed: 123, loopSec: 32 }).perf);
        add('real samples never change event hash', hBefore === hAfter, `${hBefore} = ${hAfter}`);
        add('pack has multisample zones + license', !!window.BGMSamples.packForInst('piano', true) && !!window.BGMSamples.licenseReport().grandpiano, 'piano ← grandpiano');
        const badM = window.BGMSamples.validateManifest({ id: 'x', zones: [{ root: 60, url: 'a.wav' }] });
        add('sample manifest rejects missing license', badM.ok === false && badM.errors.some((e) => /license/.test(e)), badM.errors[0] || '');
        // real-sample render stays clean (no clipping) on a piano-using style
        this.generate({ preset: 'classical_grand', seed: 4242, loopSec: 16 });
        const rr = await this.render({ crossfade: 0.012, useRealSamples: true });
        add('real-sample render: no clipping', rr.qa.clippingSamples === 0 && rr.qa.peakDbfs <= -0.1, `peak ${rr.qa.peakDbfs}, clip ${rr.qa.clippingSamples}`);
        this.generate(base); this.useRealSamples = false; this.lastRender = null;
      }

      // loopMusicality for golden pass seeds
      const gq = this.buildOne({ preset: 'lofi_cozy', seed: window.BGMGolden.SEEDS[0], loopSec: 32 }).quality;
      add('loopMusicalityScore ≥ 0.90 (golden)', gq.loopMusicalityScore >= 0.90, `${gq.loopMusicalityScore}`);

      // ---- visualization framework (read-only) tests ----
      if (window.BGMViz) {
        const h0 = this.hashEvents(a.perf);
        this.generate({ preset: 'lofi_cozy', seed: 123, loopSec: 32 });
        const vs = window.BGMViz.buildState('studio', {});           // reads symbolic data
        window.BGMViz.buildState('live', { bpm: 90 });
        const h1 = this.hashEvents(this.last.perf);
        add('visualization is read-only (event hash unchanged)', h0 === h1, h1);
        add('viz state exposes no melody for reference', !('referenceProfile' in vs) || vs.referenceProfile == null || (!('melody' in vs.referenceProfile) && !('chords' in vs.referenceProfile)), 'no ref or curves only');
        add('viz arrangement exposes all sections', vs.sections && vs.sections.length === this.last.plan.sections.length, `${vs.sections ? vs.sections.length : 0} sections`);
        const liveModes = window.BGMViz.modesFor('live', {}).map((m) => m.id);
        add('live default is spectrum_bars (not waveform label)', liveModes[0] === 'spectrum_bars' && !window.bgmUI('zh', 'vm_spectrum_bars').includes('波形'), window.bgmUI('zh', 'vm_spectrum_bars'));
        const studioDef = window.BGMViz.modesFor('studio', {}).find((m) => m.defaultFor && m.defaultFor.indexOf('studio') >= 0);
        add('studio default is structural (arrangement_view)', studioDef && studioDef.id === 'arrangement_view', studioDef ? studioDef.id : '—');
        add('stem activity tolerates no render (symbolic)', !!vs.stems && Object.keys(vs.stems).length > 0, `${vs.stems ? Object.keys(vs.stems).length : 0} buses`);
        // three-layer monitor model
        const studioBasic = window.BGMViz.modesFor('studio', {}).filter((m) => m.group === 'basic_monitor').map((m) => m.id);
        add('studio has Basic Monitor group', studioBasic.includes('spectrum_bars') && studioBasic.includes('energy_pulse') && studioBasic.includes('mini_waveform') && studioBasic.includes('basic_meter'), studioBasic.join(','));
        const hWrong = window.BGMViz.health('live', 'spectrum_bars', { isPlaying: false, activeEngine: 'studio' });
        // simulate active studio
        const prevEng = (window.BGM_ACTIVE || {}).engine; window.BGM_ACTIVE.engine = 'studio';
        const hLiveIdle = window.BGMViz.health('live', 'spectrum_bars', window.BGMViz.buildState('live', {}));
        window.BGM_ACTIVE.engine = prevEng;
        add('live shows wrong_source/idle when not playing', ['wrong_source', 'idle', 'audio_suspended'].includes(hLiveIdle.status), hLiveIdle.status + ' — ' + hLiveIdle.reason);
        const hBufMode = window.BGMViz.health('studio', 'vectorscope', window.BGMViz.buildState('studio', {}));
        add('buffer mode reports missing_data without render', this.lastRender ? true : hBufMode.status === 'missing_data', hBufMode.status);
        add('VisualizerHealth has reason+hints fields', typeof hWrong.reason === 'string' && Array.isArray(hWrong.hints), hWrong.status);
      }

      // ---- preview mixer: read-only, no re-render, no determinism impact ----
      {
        this.generate({ preset: 'lofi_cozy', seed: 4242, loopSec: 32 });
        const h0 = this.hashEvents(this.last.perf);
        const renderCountBefore = this._mixApply;
        this.setMixState({ BassBus: { mute: true }, MusicBus: { gain: 0.5 } });
        const h1 = this.hashEvents(this.last.perf);
        add('mixer change does not alter event hash', h0 === h1, h1);
        add('mixer change leaves _mixApply neutral (no bake)', Object.keys(this._mixApply).length === 0, 'neutral');
        add('mixer setMixState does not render (lastRender stays null)', this.lastRender === null, 'no render');
        const gBass = this._busGainValue('BassBus'), gMusic = this._busGainValue('MusicBus'), gDrum = this._busGainValue('DrumBus');
        add('mute/solo/trim compute live gains', gBass === 0 && gMusic === 0.5 && gDrum === 1, `bass${gBass} music${gMusic} drum${gDrum}`);
        // solo overrides others
        this.setMixState({ LeadBus: { solo: true } });
        add('solo silences non-soloed buses', this._busGainValue('DrumBus') === 0 && this._busGainValue('LeadBus') === 1, 'solo ok');
        this.setMixState({}); // restore neutral
        add('neutral mixer = all unity gain', this._busGainValue('DrumBus') === 1 && this._busGainValue('BassBus') === 1, 'unity');
      }
      // golden hash must be independent of any leftover mixer state
      this.setMixState({ DrumBus: { mute: true } });
      const gh = window.BGMGolden.snapshot({ preset: 'lofi_cozy', loopSec: 32 }).seeds.map((s) => s.hash).join('|');
      this.setMixState({});
      const gh2 = window.BGMGolden.snapshot({ preset: 'lofi_cozy', loopSec: 32 }).seeds.map((s) => s.hash).join('|');
      add('golden hash independent of mixer state', gh === gh2, 'stable');

      // ---- Phase A: pack registration integrity ----
      if (window.BGMSamples) {
        const packs = Object.keys(window.BGMSamples.PACK_URLS);
        const sp = window.BGMSamples.STYLE_PACKS;
        const referenced = new Set(); Object.values(sp).forEach((arr) => arr.forEach((p) => referenced.add(p)));
        const unreferenced = packs.filter((p) => !referenced.has(p));
        const dangling = []; Object.entries(sp).forEach(([s, arr]) => arr.forEach((p) => { if (!window.BGMSamples.PACK_URLS[p]) dangling.push(s + '→' + p); }));
        add('sample packs: all registered packs referenced by a style', unreferenced.length === 0, unreferenced.join(',') || `${packs.length} packs`);
        add('sample packs: no dangling style→pack refs', dangling.length === 0, dangling.join(',') || `${Object.keys(sp).length} styles`);
      }

      // ---- Phase A: playback layer never pollutes the composition ----
      const baseHash = this.hashEvents(this.buildOne(base).perf);
      this.setIntensity(0.3); const hInt = this.hashEvents(this.buildOne(base).perf); this.setIntensity(1);
      add('intensity does not alter event hash', baseHash === hInt, hInt);
      this.setSpeed(2, 'tape'); const hSpd = this.hashEvents(this.buildOne(base).perf); this.setSpeed(1, 'tempo');
      add('speed does not alter event hash', baseHash === hSpd, hSpd);
      this.useRealSamples = true; const hReal = this.hashEvents(this.buildOne(base).perf); this.useRealSamples = false;
      add('real-samples toggle does not alter event hash', baseHash === hReal, hReal);

      // ---- Phase A: golden hash baseline regression (all 12 styles) ----
      try {
        const baseline = await (await fetch('studio/golden-hashes.json')).json();
        const reg = window.BGMGolden.regressAll(baseline);
        add('golden hash baseline: no unintended composition change (12 styles)',
          reg.changed.length === 0 || reg.versionChanged,
          reg.changed.length ? 'CHANGED: ' + reg.changed.join(', ') + (reg.versionChanged ? ' (version bumped — re-approve baseline)' : '') : 'all 12 match baseline');
      } catch (e) { add('golden hash baseline loads', false, String(e && e.message || e)); }

      // ---- Phase B: AudioQA has LUFS + true-peak (BS.1770) ----
      try {
        const sr = 44100, n = sr * 2, sine = new Float32Array(n);
        for (let i = 0; i < n; i++) sine[i] = 0.5 * Math.sin(2 * Math.PI * 1000 * i / sr);
        const qa = window.BGMQA.analyze({ channels: [sine, sine], sr: sr, length: n }, { sampleRate: sr });
        add('AudioQA reports LUFS (BS.1770)', typeof qa.lufs === 'number' && isFinite(qa.lufs), `${qa.lufs} LUFS`);
        add('AudioQA reports true-peak', typeof qa.truePeakDbfs === 'number' && qa.truePeakDbfs >= -7 && qa.truePeakDbfs <= -5, `${qa.truePeakDbfs} dBTP`);
      } catch (e) { add('AudioQA LUFS/true-peak', false, String(e && e.message || e)); }

      // ---- AudioQA loudness range (EBU Tech 3342): steady tone ≈ 0 LU, a 10 dB step ≈ 10 LU ----
      try {
        const sr = 44100, tone = (secs, amp) => { const a = new Float32Array(sr * secs); for (let i = 0; i < a.length; i++) a[i] = amp * Math.sin(2 * Math.PI * 1000 * i / sr); return a; };
        const flat = tone(8, 0.5), loud = tone(10, 0.5), soft = tone(10, 0.5 * Math.pow(10, -10 / 20));
        const step = new Float32Array(loud.length + soft.length); step.set(loud); step.set(soft, loud.length);
        const a = window.BGMQA.loudnessRange([flat, flat], sr), b = window.BGMQA.loudnessRange([step, step], sr);
        const qa = window.BGMQA.analyze({ channels: [step, step], sr: sr, length: step.length }, { sampleRate: sr });
        add('AudioQA loudness range: steady tone ≈ 0 LU, 10 dB step ≈ 10 LU', a.lra < 0.5 && Math.abs(b.lra - 10) < 1 && qa.lra === b.lra && window.BGMQA.loudnessRange([tone(2, 0.5)], sr) === null,
          `steady ${a.lra} LU, step ${b.lra} LU, ST max ${b.shortTermMax} LUFS`);
      } catch (e) { add('AudioQA loudness range', false, String(e && e.message || e)); }

      // ---- Phase B: i18n key-set consistency across zh/en/ja ----
      if (window.BGM_I18N) {
        const zh = Object.keys(window.BGM_I18N.zh), en = Object.keys(window.BGM_I18N.en), ja = Object.keys(window.BGM_I18N.ja);
        const zset = new Set(zh);
        const missEn = zh.filter((k) => !window.BGM_I18N.en[k]), missJa = zh.filter((k) => !window.BGM_I18N.ja[k]);
        const extraEn = en.filter((k) => !zset.has(k)), extraJa = ja.filter((k) => !zset.has(k));
        add('i18n: en covers all zh keys', missEn.length === 0, missEn.slice(0, 8).join(',') || `${zh.length} keys`);
        add('i18n: ja covers all zh keys', missJa.length === 0, missJa.slice(0, 8).join(',') || `${zh.length} keys`);
        add('i18n: no orphan en/ja keys', extraEn.length === 0 && extraJa.length === 0, [...extraEn, ...extraJa].slice(0, 8).join(',') || 'aligned');
      }

      // ---- Phase B: help registry covers referenced InfoDot ids ----
      if (window.BGM_HELP) {
        const need = ['speed', 'speedStudio', 'instSwap', 'reroll', 'adaptive', 'sequence', 'realSamples', 'purposeStudio', 'mixTarget', 'audioQA'];
        const F = window.BGM_HELP.fields || {};
        const missing = need.filter((id) => !F[id]);
        add('help registry covers key InfoDot ids', missing.length === 0, missing.join(',') || `${need.length} ids`);
      }

      // ---- Phase B+: real-sample render path stays clean (固化 audit) ----
      if (window.BGMSamples) {
        try {
          await window.BGMSamples.preloadForStyle('lofi_cozy');
          this.generate({ preset: 'lofi_cozy', seed: 4242, loopSec: 16 });
          const rr = await this.render({ crossfade: 0.012, useRealSamples: true });
          add('real-sample path: no clipping (lofi full mix)', rr.qa.clippingSamples === 0 && rr.qa.peakDbfs <= -0.1, `peak ${rr.qa.peakDbfs}, clip ${rr.qa.clippingSamples}`);
          this.generate(base); this.useRealSamples = false; this.lastRender = null;
        } catch (e) { add('real-sample path render', false, String(e && e.message || e)); }
      }

      // ---- Phase B+: MixTarget profiles render clean + relative loudness ordering ----
      try {
        this.generate(base);
        const rStream = await this.render({ crossfade: 0, target: 'streaming_preview' });
        const rDialog = await this.render({ crossfade: 0, target: 'dialogue_safe' });
        add('MixTarget: all profiles clip-free', rStream.qa.clippingSamples === 0 && rDialog.qa.clippingSamples === 0, `stream ${rStream.qa.clippingSamples}, dialogue ${rDialog.qa.clippingSamples}`);
        add('MixTarget: dialogue-safe quieter than streaming (LUFS)', rDialog.qa.lufs < rStream.qa.lufs, `${rDialog.qa.lufs} < ${rStream.qa.lufs} LUFS`);
        this.lastRender = null;
      } catch (e) { add('MixTarget loudness ordering', false, String(e && e.message || e)); }

      // ---- Phase B+: export correctness (WAV header + JSON metadata) ----
      try {
        const mo = this.buildOne(base);
        const rr = await this.render({ crossfade: 0 });
        const blob = window.BGMRender.encodeWav(rr.channels, rr.sr);
        const expectedBytes = 44 + rr.channels[0].length * rr.channels.length * 2;
        add('WAV export: valid blob + exact byte length', blob && blob.type === 'audio/wav' && blob.size === expectedBytes, `${blob ? blob.size : 0} = ${expectedBytes}`);
        const hdr = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
        add('WAV export: RIFF header', String.fromCharCode(hdr[0], hdr[1], hdr[2], hdr[3]) === 'RIFF', String.fromCharCode(hdr[0], hdr[1], hdr[2], hdr[3]));
        const durOk = Math.abs(rr.channels[0].length / rr.sr - (window.BGMRender.PRE + mo.plan.loopSec + window.BGMRender.TAIL)) < 0.05 || Math.abs(rr.channels[0].length / rr.sr - mo.plan.loopSec) < 0.5;
        add('export duration ≈ loop length', durOk, `${(rr.channels[0].length / rr.sr).toFixed(2)}s vs ${mo.plan.loopSec}s`);
        this.lastRender = null;
      } catch (e) { add('WAV export correctness', false, String(e && e.message || e)); }

      // ---- Phase B: parameter wiring + re-apply determinism (round-trip core) ----
      // hashEvents covers [tSec,pitch,vel,bus] but NOT inst; use full event JSON
      // (incl inst) so instrument swaps are detected. mood/density reach the plan
      // but shape velocity/energy rather than discrete notes — verified via plan.
      const rt = { preset: 'lofi_cozy', seed: 4242, loopSec: 32 };
      const evJSON = (s) => JSON.stringify(this.buildOne(s).perf.events.map((e) => [+e.tSec.toFixed(3), e.midi || e.drumType, +e.vel.toFixed(2), e.bus, e.inst]));
      const baseRT = evJSON(rt);
      const symbolicVariants = { seed: { seed: 9999 }, bpm: { bpm: 120 }, keyIndex: { keyIndex: 5 }, purpose: { purpose: 'app' }, moodSeeds: { moodSeeds: ['brisk'] }, instSwap: { instSwap: { lead: 'nylon' } } };
      let wiredOk = 0; const wiredFail = []; let detOk = 0;
      Object.keys(symbolicVariants).forEach((k) => {
        const s = Object.assign({}, rt, symbolicVariants[k]);
        const j1 = evJSON(s), j2 = evJSON(s);
        if (j1 !== baseRT) wiredOk++; else wiredFail.push(k);
        if (j1 === j2) detOk++;
      });
      const nV = Object.keys(symbolicVariants).length;
      add('every symbolic param changes output (record/undo captures)', wiredOk === nV, wiredFail.length ? 'no-op: ' + wiredFail.join(',') : `${nV}/${nV} wired`);
      add('re-applying same params is deterministic', detOk === nV, `${detOk}/${nV}`);
      // mood/density thread into the plan (shape dynamics, not discrete notes)
      const pm = this.buildOne(Object.assign({}, rt, { mood: 0.9, density: 0.95 })).plan;
      add('mood/density thread into SongPlan', pm.mood === 0.9 && pm.density === 0.95, `mood=${pm.mood} density=${pm.density}`);

      const passed = T.filter((x) => x.pass).length;
      return { passed, total: T.length, tests: T };
    }
  };

  window.BGMStudio = Studio;
})();
