/* BGM Studio — Standard MIDI File export (type 1).
   One track per instrument part, so a DAW opens the song as separate lanes.
   Times come from the performed events (seconds, with swing and humanize) and are
   converted to ticks at the plan's tempo, so the file sounds like the render.
   Drums go to channel 10 with the General MIDI drum map. */
(function () {
  const PPQ = 480;

  // General MIDI percussion keys for the engine's drum types.
  const GM_DRUMS = {
    kick: 36, snare: 38, rim: 37, clap: 39, hat: 42, ohat: 46,
    ride: 51, cymbal: 49, tom: 45, shaker: 70, timp: 41
  };

  // Closest General MIDI program (0-based) for each engine instrument.
  const GM_PROGRAM = {
    ep: 4, piano: 0, strings: 48, pad: 89, apad: 89, swpad: 90, adrone: 94,
    bell: 14, tbell: 14, pluck: 45, nylon: 24, dstab: 61, swlead: 81, sqlead: 80,
    bass: 33, upright: 32, subbass: 38, hbass: 38, swbass: 38, sub808: 38,
    reese: 39, dsub: 38, bbass: 32, sqbass: 38
  };

  const BUS_ORDER = { LeadBus: 0, MusicBus: 1, BassBus: 2 };
  const BUS_LABEL = { LeadBus: 'Lead', MusicBus: 'Music', BassBus: 'Bass', DrumBus: 'Drums' };

  function varLen(n) {
    const bytes = [n & 0x7f];
    while ((n >>= 7) > 0) bytes.unshift((n & 0x7f) | 0x80);
    return bytes;
  }
  const u16 = (n) => [(n >> 8) & 0xff, n & 0xff];
  const u32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  const ascii = (s) => Array.from(String(s), (c) => c.charCodeAt(0) & 0x7f);
  const chunk = (id, data) => ascii(id).concat(u32(data.length), data);
  const textMeta = (type, s) => { const b = ascii(s); return [0xff, type].concat(varLen(b.length), b); };

  // Absolute-time messages → delta-encoded track bytes, note-offs before note-ons at the same tick.
  function trackBytes(name, messages) {
    messages.sort((a, b) => a.tick - b.tick || a.order - b.order);
    // Appended in place: copying the whole track per message made long songs freeze the page.
    const out = [0x00, ...textMeta(0x03, name)];
    let last = 0;
    for (const m of messages) {
      for (const byte of varLen(m.tick - last)) out.push(byte);
      for (const byte of m.bytes) out.push(byte);
      last = m.tick;
    }
    out.push(0x00, 0xff, 0x2f, 0x00);
    return chunk('MTrk', out);
  }

  function encodeMidi(plan, perf) {
    const bpm = plan.bpm || 120, beatsPerBar = plan.beatsPerBar || 4;
    const tick = (sec) => Math.max(0, Math.round(sec * bpm / 60 * PPQ));
    const velocity = (v) => Math.max(1, Math.min(127, Math.round((v || 0) * 127)));

    // Tempo track: name, tempo, time signature, and a marker at the start of each section.
    const usPerBeat = Math.round(60000000 / bpm);
    const conductor = [
      { tick: 0, order: 0, bytes: [0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff] },
      { tick: 0, order: 0, bytes: [0xff, 0x58, 0x04, beatsPerBar, 2, 24, 8] }
    ];
    let bar = 0;
    for (const s of plan.sections || []) {
      if (s && s.name) conductor.push({ tick: bar * beatsPerBar * PPQ, order: 1, bytes: textMeta(0x06, s.name) });
      bar += (s && s.bars) || 0;
    }
    const title = `BGM Studio ${plan.preset || plan.style || ''} #${plan.seed}`.trim();

    // Group the notes into parts by bus and instrument.
    const parts = new Map();
    for (const e of perf.events) {
      const drum = !!e.drumType;
      const key = drum ? 'DrumBus' : `${e.bus}/${e.inst}`;
      if (!parts.has(key)) parts.set(key, { drum, bus: drum ? 'DrumBus' : e.bus, inst: e.inst, events: [] });
      parts.get(key).events.push(e);
    }
    const ordered = Array.from(parts.values()).sort((a, b) =>
      (a.drum - b.drum) || ((BUS_ORDER[a.bus] ?? 9) - (BUS_ORDER[b.bus] ?? 9)) || String(a.inst).localeCompare(String(b.inst)));

    let nextChannel = 0;
    const tracks = [trackBytes(title, conductor)];
    for (const part of ordered) {
      let channel = 9;
      if (!part.drum) { if (nextChannel === 9) nextChannel++; channel = Math.min(15, nextChannel++); }
      const messages = [];
      if (!part.drum) messages.push({ tick: 0, order: 0, bytes: [0xc0 | channel, GM_PROGRAM[part.inst] ?? 0] });
      // A key struck again before it was released is released first, so no note is cut short by another's off.
      const byKey = new Map();
      for (const e of part.events) {
        const key = part.drum ? GM_DRUMS[e.drumType] : e.midi;
        if (!Number.isInteger(key) || key < 0 || key > 127) continue;
        const on = tick(e.tSec);
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push({ on, off: Math.max(on + 1, tick(e.tSec + (e.durSec || 0))), vel: velocity(e.vel) });
      }
      for (const [key, notes] of byKey) {
        notes.sort((a, b) => a.on - b.on);
        notes.forEach((n, i) => {
          const next = notes[i + 1];
          const off = next && next.on < n.off ? Math.max(n.on + 1, next.on) : n.off;
          if (next && next.on === n.on) return; // the same key struck twice at once sounds once
          messages.push({ tick: n.on, order: 2, bytes: [0x90 | channel, key, n.vel] });
          messages.push({ tick: off, order: 1, bytes: [0x80 | channel, key, 0] });
        });
      }
      const label = part.drum ? 'Drums' : `${BUS_LABEL[part.bus] || part.bus} - ${part.inst}`;
      tracks.push(trackBytes(label, messages));
    }

    const header = chunk('MThd', u16(1).concat(u16(tracks.length), u16(PPQ)));
    return new Uint8Array(header.concat(...tracks));
  }

  // Reads back what encodeMidi wrote (format, tracks, notes); used by the self-test.
  function parseMidi(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let p = 0;
    const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(b[p++]); return s; };
    const r32 = () => ((b[p++] << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++]) >>> 0;
    const r16 = () => (b[p++] << 8) | b[p++];
    const rVar = () => { let n = 0, c; do { c = b[p++]; n = (n << 7) | (c & 0x7f); } while (c & 0x80); return n; };
    if (str(4) !== 'MThd' || r32() !== 6) throw new Error('not a MIDI file');
    const format = r16(), count = r16(), ppq = r16(), tracks = [];
    for (let t = 0; t < count; t++) {
      if (str(4) !== 'MTrk') throw new Error('bad track');
      const end = r32() + p, track = { name: '', notes: [], tempo: null, ended: false };
      let tickAt = 0; const open = new Map();
      while (p < end) {
        tickAt += rVar();
        const status = b[p++];
        if (status === 0xff) {
          const type = b[p++], len = rVar(), data = b.slice(p, p + len); p += len;
          if (type === 0x03) track.name = String.fromCharCode(...data);
          if (type === 0x51) track.tempo = (data[0] << 16) | (data[1] << 8) | data[2];
          if (type === 0x2f) track.ended = true;
        } else if ((status & 0xf0) === 0xc0) { p += 1; }
        else if ((status & 0xf0) === 0x90 || (status & 0xf0) === 0x80) {
          const key = b[p++], vel = b[p++], ch = status & 0x0f, k = ch * 128 + key;
          if ((status & 0xf0) === 0x90 && vel > 0) open.set(k, (open.get(k) || []).concat([{ tick: tickAt, vel }]));
          else { const q = open.get(k); const st = q && q.shift(); if (st) track.notes.push({ channel: ch, key, tick: st.tick, len: tickAt - st.tick, vel: st.vel }); }
        } else throw new Error('unexpected status ' + status);
      }
      track.unclosed = Array.from(open.values()).reduce((n, q) => n + q.length, 0);
      tracks.push(track);
    }
    return { format, ppq, tracks };
  }

  window.BGMMidi = { encodeMidi, parseMidi, PPQ, GM_DRUMS, GM_PROGRAM };
})();
