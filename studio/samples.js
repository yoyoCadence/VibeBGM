/* ============================================================================
   BGM Studio v3 — SampleLibrary (real WAV loading · lazy · multisample zones)
   Loads real .wav assets, decodes once, caches per (url, sampleRate), and
   exposes multisample packs the InstrumentEngine can prefer over its synth
   placeholders. Lazy: only the packs needed for the current style are fetched.
   READ-ONLY w.r.t. music generation — never touches SongPlan / events / RNG /
   golden hashes. Audio content only.
   Exposes window.BGMSamples.
   ========================================================================== */
(function () {
  'use strict';

  // ---- pack registry ------------------------------------------------------
  // packId -> manifest (loaded from JSON). engineInst maps a pack onto an
  // existing InstrumentEngine instrument id (e.g. 'piano'), so a loaded pack
  // transparently upgrades that instrument's audio.
  const PACK_URLS = {
    grandpiano: 'samples/grandpiano/MANIFEST.json',
    strings: 'samples/strings/MANIFEST.json',
    swpad: 'samples/swpad/MANIFEST.json',
    apad: 'samples/apad/MANIFEST.json',
    swlead: 'samples/swlead/MANIFEST.json',
    ep: 'samples/ep/MANIFEST.json',
    pad: 'samples/pad/MANIFEST.json',
    bell: 'samples/bell/MANIFEST.json',
    nylon: 'samples/nylon/MANIFEST.json',
    tbell: 'samples/tbell/MANIFEST.json',
    pluck: 'samples/pluck/MANIFEST.json',
    dstab: 'samples/dstab/MANIFEST.json',
    sqlead: 'samples/sqlead/MANIFEST.json',
    subbass: 'samples/subbass/MANIFEST.json',
    bass: 'samples/bass/MANIFEST.json',
    upright: 'samples/upright/MANIFEST.json',
    hbass: 'samples/hbass/MANIFEST.json',
    swbass: 'samples/swbass/MANIFEST.json',
    sub808: 'samples/sub808/MANIFEST.json',
    reese: 'samples/reese/MANIFEST.json',
    dsub: 'samples/dsub/MANIFEST.json',
    bbass: 'samples/bbass/MANIFEST.json',
    sqbass: 'samples/sqbass/MANIFEST.json',
    adrone: 'samples/adrone/MANIFEST.json',
    kit: 'samples/drumkits/kit/MANIFEST.json',
    cinekit: 'samples/drumkits/cinekit/MANIFEST.json',
    jazzkit: 'samples/drumkits/jazzkit/MANIFEST.json',
    ambientkit: 'samples/drumkits/ambientkit/MANIFEST.json',
    housekit: 'samples/drumkits/housekit/MANIFEST.json',
    swkit: 'samples/drumkits/swkit/MANIFEST.json',
    trapkit: 'samples/drumkits/trapkit/MANIFEST.json',
    dnbkit: 'samples/drumkits/dnbkit/MANIFEST.json',
    bossakit: 'samples/drumkits/bossakit/MANIFEST.json',
    chipkit: 'samples/drumkits/chipkit/MANIFEST.json'
  };
  // which engine instrument ids each style would upgrade if a pack is loaded.
  // grandpiano upgrades the 'piano' instrument → only styles that USE 'piano'
  // (lofi uses an electric piano 'ep', so it is intentionally excluded).
  const STYLE_PACKS = {
    lofi_cozy: ['ep', 'pad', 'bell', 'bass', 'kit'],
    cinematic_epic: ['strings', 'subbass', 'cinekit'],
    jazz_lounge: ['grandpiano', 'upright', 'jazzkit'],
    ambient_drift: ['apad', 'bell', 'adrone', 'ambientkit'],
    house_groove: ['pluck', 'hbass', 'housekit'],
    synthwave_drive: ['swpad', 'swlead', 'swbass', 'swkit'],
    trap_night: ['tbell', 'sub808', 'trapkit'],
    dnb_runner: ['dstab', 'reese', 'dsub', 'dnbkit'],
    bossa_cafe: ['nylon', 'bbass', 'bossakit'],
    classical_grand: ['grandpiano', 'strings', 'subbass'],
    corporate_bright: ['grandpiano'],
    chiptune_8bit: ['sqlead', 'sqbass', 'chipkit']
  };

  const manifests = {};        // packId -> manifest object
  const decoded = {};          // url -> AudioBuffer (decoded at decodeCtx rate)
  const rawPCM = {};           // url -> { data:Float32Array, sr:number } (ctx-independent)
  const loadState = {};        // packId -> 'idle'|'loading'|'ready'|'error'
  const listeners = new Set();
  let decodeCtx = null;

  function emit() { listeners.forEach((fn) => { try { fn(snapshot()); } catch (e) {} }); }
  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  function ctx() {
    if (!decodeCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      decodeCtx = new AC();
    }
    return decodeCtx;
  }

  // ---- license / manifest validation -------------------------------------
  function validateManifest(m) {
    const errors = [], warnings = [];
    if (!m) { errors.push('manifest missing'); return { ok: false, errors, warnings }; }
    if (!m.license || !m.license.type) errors.push('pack ' + (m.id || '?') + ' missing license');
    if (m.drums) {
      // drum pack: one-shot url per drumType
      const keys = Object.keys(m.drums);
      if (!keys.length) errors.push('pack ' + (m.id || '?') + ' has no drum pieces');
      keys.forEach((k) => { if (!m.drums[k]) errors.push('drum ' + k + ' missing url'); });
    } else {
      if (!m.zones || !m.zones.length) errors.push('pack ' + (m.id || '?') + ' has no zones');
      (m.zones || []).forEach((z, i) => {
        if (z.root == null) errors.push('zone ' + i + ' missing root');
        if (!z.url) errors.push('zone ' + i + ' missing url');
        if (z.peakDbfs != null && z.peakDbfs > -0.5) warnings.push('zone ' + i + ' peak hot (' + z.peakDbfs + ' dBFS)');
      });
    }
    if (m.sampleRate && m.sampleRate < 22050) warnings.push('low sample rate ' + m.sampleRate + 'Hz');
    return { ok: errors.length === 0, errors, warnings };
  }

  // fetch with retry + backoff: the very first fetch after page load can race
  // resource-serving initialization and fail with a transient 'Failed to fetch'
  // (reported as "the first pack of a style errors"). 3 tries × growing delay
  // absorbs that; a real 404/offline still errors out.
  async function fetchRetry(url, tries) {
    let last = null;
    for (let i = 0; i < (tries || 3); i++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
        return r;
      } catch (e) { last = e; await new Promise((res) => setTimeout(res, 300 * (i + 1))); }
    }
    throw last;
  }

  // ---- lazy load ----------------------------------------------------------
  const _autoRetried = {};     // packId -> auto-retry count (max 2)
  async function loadPack(packId) {
    if (loadState[packId] === 'ready') return manifests[packId];
    if (loadState[packId] === 'loading') return null;
    const url = PACK_URLS[packId];
    if (!url) { loadState[packId] = 'error'; return null; }
    loadState[packId] = 'loading'; emit();
    try {
      const m = await (await fetchRetry(url)).json();
      const v = validateManifest(m);
      if (!v.ok) throw new Error(v.errors.join('; '));
      m._warnings = v.warnings;
      // fetch + decode each sample (pitched zones or drum one-shots)
      const urls = m.drums ? Object.keys(m.drums).map((k) => m.drums[k]) : m.zones.map((z) => z.url);
      for (const u of urls) {
        if (!decoded[u]) {
          const arr = await (await fetchRetry(u)).arrayBuffer();
          const buf = await ctx().decodeAudioData(arr.slice(0));
          decoded[u] = buf;
          rawPCM[u] = { data: buf.getChannelData(0).slice(), sr: buf.sampleRate };
        }
      }
      manifests[packId] = m;
      loadState[packId] = 'ready';
      emit();
      return m;
    } catch (e) {
      loadState[packId] = 'error';
      manifests[packId] = { _error: String(e && e.message || e) };
      emit();
      // one delayed auto-retry (twice max): heals load-order races without
      // any user action; state transitions re-emit so the UI pill updates.
      if ((_autoRetried[packId] || 0) < 2) {
        _autoRetried[packId] = (_autoRetried[packId] || 0) + 1;
        setTimeout(() => { if (loadState[packId] === 'error') loadPack(packId); }, 1600 * _autoRetried[packId]);
      }
      return null;
    }
  }

  // load all packs a style needs (lazy, deduped). Returns when done.
  async function preloadForStyle(presetId) {
    const ids = STYLE_PACKS[presetId] || [];
    await Promise.all(ids.map((id) => loadPack(id)));
    return ids.map((id) => ({ id, state: loadState[id] }));
  }

  // ---- accessors used by the InstrumentEngine -----------------------------
  // Return a ready multisample pack for an engine instrument id, or null.
  function packForInst(instId, enabled) {
    if (!enabled) return null;
    for (const pid in manifests) {
      const m = manifests[pid];
      if (m && !m._error && m.engineInst === instId && loadState[pid] === 'ready') return m;
    }
    return null;
  }

  // Bake decoded PCM into a buffer for an arbitrary (offline) ctx, resampling
  // by linear interpolation when sample rates differ. Cached per (url@sr).
  const _bufCache = {};
  function bufferForZone(targetCtx, url) {
    const sr = targetCtx.sampleRate;
    const key = url + '@' + sr;
    if (_bufCache[key]) return _bufCache[key];
    const raw = rawPCM[url];
    if (!raw) return null;
    let data = raw.data;
    if (raw.sr !== sr) {
      const ratio = sr / raw.sr;
      const n = Math.floor(data.length * ratio);
      const res = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = i / ratio, i0 = x | 0, frac = x - i0;
        const a = data[i0] || 0, b = data[i0 + 1] || 0;
        res[i] = a + (b - a) * frac;
      }
      data = res;
    }
    const buf = targetCtx.createBuffer(1, data.length, sr);
    buf.copyToChannel(data, 0);
    _bufCache[key] = buf;
    return buf;
  }

  function licenseReport() {
    const out = {};
    for (const pid in manifests) {
      const m = manifests[pid];
      out[pid] = m && m.license ? m.license : { type: 'unknown' };
    }
    return out;
  }

  function snapshot() {
    const packs = {};
    for (const pid in PACK_URLS) {
      packs[pid] = {
        state: loadState[pid] || 'idle',
        name: manifests[pid] && manifests[pid].name || pid,
        engineInst: manifests[pid] && manifests[pid].engineInst || null,
        zones: manifests[pid] && manifests[pid].zones ? manifests[pid].zones.length : 0,
        license: manifests[pid] && manifests[pid].license || null,
        warnings: manifests[pid] && manifests[pid]._warnings || [],
        error: manifests[pid] && manifests[pid]._error || null
      };
    }
    return { packs, stylePacks: STYLE_PACKS };
  }

  window.BGMSamples = {
    PACK_URLS, STYLE_PACKS,
    loadPack, preloadForStyle, packForInst, bufferForZone,
    validateManifest, licenseReport, snapshot, onChange,
    stateOf: (pid) => loadState[pid] || 'idle'
  };
})();
