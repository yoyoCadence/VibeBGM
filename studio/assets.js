/* ============================================================================
   BGM Studio v3 — Asset Library Contract
   Expanded sample-manifest schema + validation. No copyrighted audio: entries
   describe the internally-synthesized placeholders and are the contract for
   swapping in CC0 / royalty-free / user-owned files (set sourceUrl/localPath).
   Exposes window.BGMAssets.
   ========================================================================== */
(function () {
  'use strict';

  const REQUIRED_FAMILIES = ['keys', 'pad', 'bass', 'kick', 'snare', 'hat'];

  // Expanded asset registry describing each placeholder sample.
  function reg(id, family, rootNote, range, vel, rrGroup, extra) {
    return Object.assign({
      id, family, rootNote, noteRange: range, velocityRange: vel, roundRobinGroup: rrGroup,
      sampleRate: 44100, bitDepth: 32, license: { type: 'placeholder-synth', source: 'internally rendered', usage: 'royalty-free; replace with CC0/owned' },
      sourceUrl: null, localPath: null, loopable: false, peakDbfs: -3.0, noiseFloorDbfs: -90
    }, extra || {});
  }
  const ASSETS = [
    reg('ep_s1', 'keys', 60, [0, 127], [0, 70], 'ep_soft'), reg('ep_s2', 'keys', 60, [0, 127], [0, 70], 'ep_soft'),
    reg('ep_h1', 'keys', 60, [0, 127], [71, 127], 'ep_hard'), reg('ep_h2', 'keys', 60, [0, 127], [71, 127], 'ep_hard'),
    reg('pad_1', 'pad', 60, [0, 127], [0, 127], 'pad', { loopable: true }),
    reg('bass_1', 'bass', 36, [0, 127], [0, 127], 'bass'), reg('bass_2', 'bass', 36, [0, 127], [0, 127], 'bass'),
    reg('kick_1', 'kick', 36, [36, 36], [0, 127], 'kick'), reg('kick_2', 'kick', 36, [36, 36], [0, 127], 'kick'),
    reg('snare_1', 'snare', 38, [38, 38], [0, 127], 'snare'), reg('snare_2', 'snare', 38, [38, 38], [0, 127], 'snare'),
    reg('hat_1', 'hat', 42, [42, 42], [0, 127], 'hat'), reg('hat_2', 'hat', 42, [42, 42], [0, 127], 'hat'), reg('hat_3', 'hat', 46, [46, 46], [0, 127], 'hat'),
    reg('tom_1', 'tom', 45, [45, 45], [0, 127], 'tom'),
    // cinematic instruments
    reg('str_s1', 'strings', 60, [0, 127], [0, 64], 'str_soft', { loopable: true }), reg('str_s2', 'strings', 60, [0, 127], [0, 64], 'str_soft', { loopable: true }),
    reg('str_l1', 'strings', 60, [0, 127], [65, 127], 'str_loud', { loopable: true }), reg('str_l2', 'strings', 60, [0, 127], [65, 127], 'str_loud', { loopable: true }),
    reg('pno_1', 'piano', 60, [0, 127], [0, 127], 'piano'), reg('pno_2', 'piano', 60, [0, 127], [0, 127], 'piano'),
    reg('sub_1', 'subbass', 36, [0, 127], [0, 127], 'subbass', { loopable: true }),
    reg('cine_kick', 'kick', 36, [36, 36], [0, 127], 'cine_kick'),
    reg('timp_1', 'timp', 45, [45, 45], [0, 127], 'timp'), reg('timp_2', 'timp', 47, [47, 47], [0, 127], 'timp'),
    reg('cymbal_1', 'cymbal', 49, [49, 49], [0, 127], 'cymbal'),
    // jazz lounge instruments
    reg('ubass_1', 'bass', 36, [0, 127], [0, 127], 'upright'), reg('ubass_2', 'bass', 36, [0, 127], [0, 127], 'upright'),
    reg('ride_1', 'ride', 51, [51, 51], [0, 127], 'ride'), reg('ride_2', 'ride', 51, [51, 51], [0, 127], 'ride'),
    reg('brush_1', 'snare', 38, [38, 38], [0, 127], 'brush'), reg('brush_2', 'snare', 38, [38, 38], [0, 127], 'brush'),
    // ambient instruments
    reg('apad_1', 'pad', 60, [0, 127], [0, 127], 'apad', { loopable: true }), reg('apad_2', 'pad', 60, [0, 127], [0, 127], 'apad', { loopable: true }),
    reg('bell_1', 'mallet', 60, [0, 127], [0, 127], 'bell'), reg('bell_2', 'mallet', 60, [0, 127], [0, 127], 'bell'),
    reg('adrone_1', 'subbass', 36, [0, 127], [0, 127], 'adrone', { loopable: true }),
    reg('shaker_1', 'shaker', 70, [70, 70], [0, 127], 'shaker'), reg('arim_1', 'rim', 67, [67, 67], [0, 127], 'rim'),
    // house instruments
    reg('hkick_1', 'kick', 36, [36, 36], [0, 127], 'hkick'),
    reg('ohat_1', 'hat', 46, [46, 46], [0, 127], 'ohat'), reg('clap_1', 'clap', 39, [39, 39], [0, 127], 'clap'),
    reg('hbass_1', 'bass', 36, [0, 127], [0, 127], 'hbass'), reg('hbass_2', 'bass', 36, [0, 127], [0, 127], 'hbass'),
    reg('pluck_1', 'synth', 60, [0, 127], [0, 127], 'pluck'), reg('pluck_2', 'synth', 60, [0, 127], [0, 127], 'pluck'),
    // synthwave instruments
    reg('swlead_1', 'synth', 60, [0, 127], [0, 127], 'swlead'), reg('swlead_2', 'synth', 60, [0, 127], [0, 127], 'swlead'),
    reg('swpad_1', 'pad', 60, [0, 127], [0, 127], 'swpad', { loopable: true }), reg('swpad_2', 'pad', 60, [0, 127], [0, 127], 'swpad', { loopable: true }),
    reg('swbass_1', 'bass', 36, [0, 127], [0, 127], 'swbass'), reg('swbass_2', 'bass', 36, [0, 127], [0, 127], 'swbass'),
    reg('swkick_1', 'kick', 36, [36, 36], [0, 127], 'swkick'), reg('swsnare_1', 'snare', 38, [38, 38], [0, 127], 'swsnare'), reg('swtom_1', 'tom', 45, [45, 45], [0, 127], 'swtom'),
    // trap instruments
    reg('sub808_1', 'bass', 36, [0, 127], [0, 127], 'sub808', { loopable: true }), reg('sub808_2', 'bass', 36, [0, 127], [0, 127], 'sub808', { loopable: true }),
    reg('tkick_1', 'kick', 36, [36, 36], [0, 127], 'tkick'), reg('tsnare_1', 'snare', 38, [38, 38], [0, 127], 'tsnare'), reg('tsnare_2', 'snare', 38, [38, 38], [0, 127], 'tsnare'),
    reg('that_1', 'hat', 42, [42, 42], [0, 127], 'that'), reg('that_2', 'hat', 42, [42, 42], [0, 127], 'that'),
    reg('tbell_1', 'mallet', 60, [0, 127], [0, 127], 'tbell'), reg('tbell_2', 'mallet', 60, [0, 127], [0, 127], 'tbell'),
    // drum & bass instruments
    reg('reese_1', 'bass', 36, [0, 127], [0, 127], 'reese'), reg('reese_2', 'bass', 36, [0, 127], [0, 127], 'reese'),
    reg('dsub_1', 'subbass', 36, [0, 127], [0, 127], 'dsub', { loopable: true }),
    reg('bkick_1', 'kick', 36, [36, 36], [0, 127], 'bkick'), reg('bsnare_1', 'snare', 38, [38, 38], [0, 127], 'bsnare'), reg('bsnare_2', 'snare', 38, [38, 38], [0, 127], 'bsnare'),
    reg('dhat_1', 'hat', 42, [42, 42], [0, 127], 'dhat'), reg('dhat_2', 'hat', 46, [46, 46], [0, 127], 'dhat'),
    reg('dstab_1', 'synth', 60, [0, 127], [0, 127], 'dstab'), reg('dstab_2', 'synth', 60, [0, 127], [0, 127], 'dstab'),
    // bossa nova instruments
    reg('nylon_1', 'guitar', 60, [0, 127], [0, 127], 'nylon'), reg('nylon_2', 'guitar', 60, [0, 127], [0, 127], 'nylon'),
    reg('bbass_1', 'bass', 36, [0, 127], [0, 127], 'bbass'), reg('bbass_2', 'bass', 36, [0, 127], [0, 127], 'bbass'),
    reg('brim_1', 'rim', 67, [67, 67], [0, 127], 'brim'), reg('bossh_1', 'shaker', 70, [70, 70], [0, 127], 'bossh'),
    // chiptune instruments
    reg('sqlead_1', 'synth', 60, [0, 127], [0, 127], 'sqlead'), reg('sqlead_2', 'synth', 60, [0, 127], [0, 127], 'sqlead'),
    reg('sqbass_1', 'bass', 36, [0, 127], [0, 127], 'sqbass'),
    reg('ckick_1', 'kick', 36, [36, 36], [0, 127], 'ckick'), reg('csnare_1', 'snare', 38, [38, 38], [0, 127], 'csnare'), reg('chat_1', 'hat', 42, [42, 42], [0, 127], 'chat')
  ];

  function validate(assets) {
    assets = assets || ASSETS;
    const errors = [], warnings = [];
    const families = new Set(); let baseSr = null;
    assets.forEach((a) => {
      families.add(a.family);
      if (!a.license || !a.license.type) errors.push(`asset "${a.id}" missing license`);
      if (a.peakDbfs != null && a.peakDbfs > -1) warnings.push(`asset "${a.id}" peak too hot (${a.peakDbfs} dBFS)`);
      if (baseSr == null) baseSr = a.sampleRate;
      else if (a.sampleRate !== baseSr) warnings.push(`asset "${a.id}" sample rate ${a.sampleRate} ≠ ${baseSr}`);
      if (!a.id || a.rootNote == null || !a.family) errors.push(`asset "${a.id || '?'}" missing required fields`);
    });
    REQUIRED_FAMILIES.forEach((f) => { if (!families.has(f)) errors.push(`required family "${f}" missing`); });
    return { ok: errors.length === 0, errors, warnings, familyCount: families.size, assetCount: assets.length };
  }

  window.BGMAssets = { ASSETS, REQUIRED_FAMILIES, validate, reg };
})();
