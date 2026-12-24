/* BGM Studio — share links.
 * A link carries one settings snapshot (the same shape a history entry stores; no audio) in the URL
 * hash: #bgm=<base64url JSON>. The engines are deterministic, so the same settings give the same
 * music on the other side. Everything read from a link is checked against the known settings
 * before it is applied: unknown keys are dropped and a value of the wrong type falls back.
 */
(function () {
  'use strict';

  const PREFIX = '#bgm=';
  const MAX_CODE = 8000;   // characters of the encoded part; a normal snapshot is ~1–2 KB

  const ST_TYPES = {
    style: 'string', purpose: 'string', gameGenre: 'string', moodSeeds: 'array', bpm: 'number', mood: 'number',
    density: 'number', reverb: 'number', drums: 'boolean', mode: 'string', keyIndex: 'number', seed: 'number',
    loopSec: 'number', sourceMix: 'number', sourceShift: 'number', progression: 'string', hitBeats: 'ints', hitFill: 'boolean'
  };

  // the knob ranges in the app; a link value outside them is pulled back in (a 1e9-second loop
  // would otherwise ask the engine to render days of audio and freeze the tab)
  const RANGES = {
    bpm: [40, 200], mood: [0, 1], density: [0, 1], reverb: [0, 1], loopSec: [5, 300],
    sourceMix: [0, 1], sourceShift: [-12, 12]
  };
  const KEYS = 12;

  function b64urlEncode(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(code) {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const has = (map, k) => typeof k === 'string' && !!map && Object.prototype.hasOwnProperty.call(map, k);

  // a flat object whose values are numbers, booleans or short strings (mixer, tone, melody tweaks)
  function flat(v, depth) {
    if (!isObj(v)) return undefined;
    const out = {};
    Object.keys(v).slice(0, 64).forEach((k) => {
      const x = v[k];
      if (num(x) || typeof x === 'boolean' || (typeof x === 'string' && x.length <= 64)) out[k] = x;
      else if (depth > 0 && isObj(x)) out[k] = flat(x, depth - 1);
    });
    return out;
  }

  function cleanSt(st) {
    if (!isObj(st)) return null;
    const out = {};
    Object.keys(ST_TYPES).forEach((k) => {
      const want = ST_TYPES[k], v = st[k];
      if (want === 'array') { if (Array.isArray(v)) out[k] = v.filter((s) => typeof s === 'string' && s.length <= 40).slice(0, 12); }
      else if (want === 'ints') { if (Array.isArray(v)) out[k] = v.filter((n) => Number.isInteger(n) && n >= 0 && n <= 100000).slice(0, 32); }
      else if (want === 'number' ? num(v) : typeof v === want) out[k] = v;
    });
    Object.keys(RANGES).forEach((k) => {
      if (k in out) out[k] = Math.max(RANGES[k][0], Math.min(RANGES[k][1], out[k]));
    });
    if ('keyIndex' in out && !(Number.isInteger(out.keyIndex) && out.keyIndex >= 0 && out.keyIndex < KEYS)) delete out.keyIndex;
    if ('seed' in out && !Number.isSafeInteger(out.seed)) delete out.seed;
    const styles = window.BGM_STYLES || [];
    if (out.style && !styles.some((s) => s.id === out.style)) delete out.style;
    if (typeof out.progression === 'string' && out.progression.length > 80) delete out.progression;
    if (out.mode && ['auto', 'major', 'minor'].concat(window.BGM_MODES || []).indexOf(out.mode) < 0) delete out.mode;
    if (typeof out.seed !== 'number') return null;   // a link without a seed cannot reproduce anything
    return out;
  }

  /** Validated {engine, snap} or null. Missing fields are left out so the app keeps its own. */
  function clean(data) {
    if (!isObj(data) || data.v !== 1 || (data.engine !== 'v1' && data.engine !== 'pro') || !isObj(data.snap)) return null;
    const s = data.snap, out = {};
    const st = cleanSt(s.st);
    if (!st) return null;
    out.st = st;
    if (has(window.BGM_PRESETS, s.hqPreset)) out.hqPreset = s.hqPreset;
    if (typeof s.hqPurpose === 'string' && s.hqPurpose.length <= 40) out.hqPurpose = s.hqPurpose;
    if (window.BGMMixTargets && has(window.BGMMixTargets.PROFILES, s.mixTarget)) out.mixTarget = s.mixTarget;
    if (typeof s.loudnessNorm === 'boolean') out.loudnessNorm = s.loudnessNorm;
    if (s.loudTarget === null || (isObj(s.loudTarget) && num(s.loudTarget.lufs) && num(s.loudTarget.tp))) {
      out.loudTarget = s.loudTarget && { lufs: s.loudTarget.lufs, tp: s.loudTarget.tp };
    }
    ['instSwap', 'melodyCustom', 'tone'].forEach((k) => { const f = flat(s[k], 0); if (f) out[k] = f; });
    const ms = flat(s.mixState, 1); if (ms) out.mixState = ms;
    if (isObj(s.sectionVars)) {
      out.sectionVars = {};
      Object.keys(s.sectionVars).slice(0, 32).forEach((k) => {
        const n = s.sectionVars[k];
        if (Number.isInteger(n) && n >= 0 && n < 1000) out.sectionVars[k] = n;
      });
    }
    if (typeof s.melodyPreset === 'string' && (s.melodyPreset === 'free' || (window.BGMMelodyRules && window.BGMMelodyRules.defaultsFor(s.melodyPreset)))) out.melodyPreset = s.melodyPreset;
    if (typeof s.melodyOn === 'boolean') out.melodyOn = s.melodyOn;
    if (typeof s.useRealSmp === 'boolean') out.useRealSmp = s.useRealSmp;
    if (num(s.intensity)) out.intensity = s.intensity;
    if (num(s.liveIntensity)) out.liveIntensity = s.liveIntensity;
    ['loop', 'liveLoop'].forEach((k) => {
      const lp = s[k];
      if (isObj(lp) && Number.isInteger(lp.startBar) && Number.isInteger(lp.endBar) && lp.endBar > lp.startBar && lp.startBar >= 0 && lp.endBar <= 10000) {
        out[k] = { startBar: lp.startBar, endBar: lp.endBar };
      }
    });
    if (isObj(s.speed)) {
      const sp = s.speed, o = {};
      if (num(sp.liveRate) && sp.liveRate > 0) o.liveRate = Math.max(0.25, Math.min(4, sp.liveRate));
      if (sp.liveSpMode === 'tempo' || sp.liveSpMode === 'tape') o.liveSpMode = sp.liveSpMode;
      if (num(sp.hqRate) && sp.hqRate > 0) o.hqRate = Math.max(0.25, Math.min(4, sp.hqRate));
      if (sp.hqSpMode === 'tempo' || sp.hqSpMode === 'tape') o.hqSpMode = sp.hqSpMode;
      out.speed = o;
    }
    return { engine: data.engine, snap: out };
  }

  function encode(entry) {
    return b64urlEncode(JSON.stringify({ v: 1, engine: entry.engine, snap: entry.snap }));
  }

  function decode(code) {
    if (typeof code !== 'string' || !code || code.length > MAX_CODE || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
    try { return clean(JSON.parse(b64urlDecode(code))); } catch (e) { return null; }
  }

  /** Link to this page with the snapshot in the hash (any existing hash is replaced). */
  function linkFor(entry, href) {
    const base = String(href || location.href).split('#')[0];
    return base + PREFIX + encode(entry);
  }

  /** The shared snapshot in a location hash, or null. */
  function fromHash(hash) {
    return typeof hash === 'string' && hash.startsWith(PREFIX) ? decode(hash.slice(PREFIX.length)) : null;
  }

  window.BGMShare = { encode, decode, linkFor, fromHash, PREFIX };
})();
