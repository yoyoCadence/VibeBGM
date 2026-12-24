/* BGM Studio — Ogg Opus export, with no dependency.
   The browser's own Opus encoder (WebCodecs AudioEncoder) compresses the audio; this file resamples it to
   48 kHz, wraps the packets in an Ogg stream (RFC 7845) and reads the stream back for the self-test.
   Browsers without WebCodecs Opus encoding (older Safari) get `supported() === false` and no OGG button. */
(function () {
  const SR = 48000, FRAME = 960; // 20 ms Opus frames at 48 kHz

  // ---- Ogg page CRC: polynomial 0x04c11db7, not reflected, initial 0 ----
  const CRC = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i << 24;
    for (let j = 0; j < 8; j++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
    CRC[i] = c >>> 0;
  }
  const crc32 = (b) => { let c = 0; for (let i = 0; i < b.length; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 0xff]) >>> 0; return c; };

  /** One Ogg page holding whole `packets` (each < 255·255 bytes); flags: 2 = first page, 4 = last page. */
  function page(packets, granule, serial, seq, flags) {
    const lacing = [];
    for (const p of packets) { let n = p.length; while (n >= 255) { lacing.push(255); n -= 255; } lacing.push(n); }
    const body = packets.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(27 + lacing.length + body), dv = new DataView(out.buffer);
    out.set([0x4f, 0x67, 0x67, 0x53], 0); // "OggS"
    out[5] = flags;
    dv.setUint32(6, granule % 0x100000000, true);
    dv.setUint32(10, Math.floor(granule / 0x100000000), true);
    dv.setUint32(14, serial, true);
    dv.setUint32(18, seq, true);
    out[26] = lacing.length;
    out.set(lacing, 27);
    let o = 27 + lacing.length;
    for (const p of packets) { out.set(p, o); o += p.length; }
    dv.setUint32(22, crc32(out), true);
    return out;
  }

  function opusHead(channels, preSkip, inputRate) {
    const h = new Uint8Array(19), dv = new DataView(h.buffer);
    h.set(new TextEncoder().encode('OpusHead'), 0);
    h[8] = 1; h[9] = channels;
    dv.setUint16(10, preSkip, true);
    dv.setUint32(12, inputRate, true);
    dv.setInt16(16, 0, true); h[18] = 0; // output gain 0, mapping family 0 (mono / stereo)
    return h;
  }

  function opusTags() {
    const vendor = new TextEncoder().encode('VibeBGM');
    const t = new Uint8Array(8 + 4 + vendor.length + 4), dv = new DataView(t.buffer);
    t.set(new TextEncoder().encode('OpusTags'), 0);
    dv.setUint32(8, vendor.length, true);
    t.set(vendor, 12);
    dv.setUint32(12 + vendor.length, 0, true);
    return t;
  }

  /** Mux Opus packets (20 ms each) into an Ogg stream. `frames` is the real audio length at 48 kHz. */
  function muxOgg(packets, channels, preSkip, frames, inputRate, serial = 0x56424d47) {
    const pages = [page([opusHead(channels, preSkip, inputRate)], 0, serial, 0, 2), page([opusTags()], 0, serial, 1, 0)];
    let seq = 2, granule = preSkip, batch = [], segs = 0;
    const end = preSkip + frames;
    const flush = (last) => {
      pages.push(page(batch, last ? end : granule, serial, seq++, last ? 4 : 0));
      batch = []; segs = 0;
    };
    packets.forEach((p, i) => {
      const need = Math.floor(p.length / 255) + 1;
      if (segs + need > 255) flush(false);
      batch.push(p); segs += need; granule += FRAME;
      if (i === packets.length - 1) flush(true);
    });
    if (!packets.length) pages.push(page([], end, serial, seq, 4));
    const total = pages.reduce((s, p) => s + p.length, 0), out = new Uint8Array(total);
    let o = 0; for (const p of pages) { out.set(p, o); o += p.length; }
    return out;
  }

  /** Read an Ogg Opus stream back: pages with valid CRCs, the head, and the packets (for the self-test). */
  function readOgg(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const pages = [], packets = [];
    let o = 0, pending = [];
    while (o + 27 <= bytes.length) {
      if (dv.getUint32(o, true) !== 0x5367674f) throw new Error('lost Ogg page sync');
      const nseg = bytes[o + 26], lacing = bytes.subarray(o + 27, o + 27 + nseg);
      const bodyLen = lacing.reduce((s, v) => s + v, 0), len = 27 + nseg + bodyLen;
      const copy = bytes.slice(o, o + len), stored = dv.getUint32(o + 22, true);
      copy[22] = copy[23] = copy[24] = copy[25] = 0;
      const granule = dv.getUint32(o + 6, true) + dv.getUint32(o + 10, true) * 0x100000000;
      pages.push({ flags: bytes[o + 5], granule, seq: dv.getUint32(o + 18, true), crcOk: crc32(copy) === stored });
      let b = o + 27 + nseg;
      for (const l of lacing) { pending.push(bytes.subarray(b, b + l)); b += l; if (l < 255) { packets.push(concat(pending)); pending = []; } }
      o += len;
    }
    const head = packets[0], hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    return {
      pages, packets: packets.slice(2), channels: head[9], preSkip: hv.getUint16(10, true), inputRate: hv.getUint32(12, true),
      tags: new TextDecoder().decode(packets[1].subarray(0, 8)),
    };
  }
  const concat = (parts) => { const n = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

  async function to48k(channels, sr) {
    if (sr === SR) return channels;
    const frames = Math.ceil(channels[0].length * SR / sr);
    const ctx = new OfflineAudioContext(channels.length, frames, SR);
    const buf = ctx.createBuffer(channels.length, channels[0].length, sr);
    channels.forEach((c, i) => buf.copyToChannel(c, i));
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start();
    const out = await ctx.startRendering();
    return channels.map((_, i) => out.getChannelData(i));
  }

  const config = (channels, kbps) => ({ codec: 'opus', sampleRate: SR, numberOfChannels: channels, bitrate: kbps * 1000 });

  async function supported() {
    try {
      if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;
      const r = await AudioEncoder.isConfigSupported(config(2, 160));
      return !!r.supported;
    } catch (_) { return false; }
  }

  /** Encode Float32 channels (mono or stereo) at any sample rate to an Ogg Opus file. */
  async function encodeOggOpus(channels, sr, kbps = 160) {
    if (channels.length < 1 || channels.length > 2) throw new Error('Ogg export supports mono or stereo');
    const pcm = await to48k(channels, sr), n = pcm[0].length, nch = pcm.length;
    const packets = []; let head = null, failed = null;
    const enc = new AudioEncoder({
      output: (chunk, meta) => {
        const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); packets.push(d);
        const desc = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (desc && !head) head = new Uint8Array(desc instanceof ArrayBuffer ? desc : desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength));
      },
      error: (e) => { failed = e; }
    });
    enc.configure({ ...config(nch, kbps), opus: { frameDuration: 20000 } });
    const block = FRAME * 50; // 1 s per AudioData
    for (let i = 0; i < n; i += block) {
      const len = Math.min(block, n - i), data = new Float32Array(len * nch);
      for (let c = 0; c < nch; c++) data.set(pcm[c].subarray(i, i + len), c * len);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: len, numberOfChannels: nch, timestamp: Math.round(i / SR * 1e6), data });
      enc.encode(ad); ad.close();
    }
    await enc.flush(); enc.close();
    if (failed) throw failed;
    // the encoder's own OpusHead (when it gives one) carries its exact pre-skip; libopus uses 312 at 48 kHz
    const isHead = head && head.length >= 19 && new TextDecoder().decode(head.subarray(0, 8)) === 'OpusHead';
    const preSkip = isHead ? new DataView(head.buffer, head.byteOffset).getUint16(10, true) : 312;
    return muxOgg(packets, nch, preSkip, n, sr);
  }

  window.BGMOgg = { supported, encodeOggOpus, muxOgg, readOgg, crc32 };
})();
