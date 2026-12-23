/* BGM Studio — FLAC export (lossless, 16-bit), written in plain JS with no dependency.
   Each 4096-sample block picks the FIXED predictor (order 0–4) with the smallest residual and
   Rice-codes it with the best partition order. Stereo is coded as left/side when that is smaller.
   decodeFlac reads back exactly what encodeFlac writes; the self-test uses it. */
(function () {
  const BLOCK = 4096;

  // ---- CRCs from the FLAC spec ----
  const CRC8 = new Uint8Array(256), CRC16 = new Uint16Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i; for (let j = 0; j < 8; j++) c = (c & 0x80 ? (c << 1) ^ 0x07 : c << 1) & 0xff; CRC8[i] = c;
    let d = i << 8; for (let j = 0; j < 8; j++) d = (d & 0x8000 ? (d << 1) ^ 0x8005 : d << 1) & 0xffff; CRC16[i] = d;
  }
  const crc8 = (b, from, to) => { let c = 0; for (let i = from; i < to; i++) c = CRC8[c ^ b[i]]; return c; };
  const crc16 = (b, from, to) => { let c = 0; for (let i = from; i < to; i++) c = ((c << 8) ^ CRC16[(c >> 8) ^ b[i]]) & 0xffff; return c; };

  function BitWriter() {
    let buf = new Uint8Array(1 << 16), len = 0, acc = 0, nbits = 0;
    const byte = (v) => { if (len === buf.length) { const nb = new Uint8Array(buf.length * 2); nb.set(buf); buf = nb; } buf[len++] = v; };
    return {
      // n ≤ 24 bits at a time
      write(value, n) {
        for (let i = n - 1; i >= 0; i--) { acc = (acc << 1) | ((value >>> i) & 1); if (++nbits === 8) { byte(acc); acc = 0; nbits = 0; } }
      },
      writeSigned(value, n) { this.write(value & ((1 << n) - 1), n); },
      unary(q) { for (let i = 0; i < q; i++) this.write(0, 1); this.write(1, 1); },
      align() { if (nbits) this.write(0, 8 - nbits); },
      get length() { return len; },
      bytes() { return buf; }
    };
  }

  // Residuals of the FIXED predictor of `order` (spec section 9.2.5).
  function fixedResidual(x, order, out) {
    const n = x.length;
    for (let i = order; i < n; i++) {
      let p = 0;
      if (order === 1) p = x[i - 1];
      else if (order === 2) p = 2 * x[i - 1] - x[i - 2];
      else if (order === 3) p = 3 * x[i - 1] - 3 * x[i - 2] + x[i - 3];
      else if (order === 4) p = 4 * x[i - 1] - 6 * x[i - 2] + 4 * x[i - 3] - x[i - 4];
      out[i - order] = x[i] - p;
    }
    return n - order;
  }

  // Cheapest Rice parameter for a run of zigzagged residuals, and its bit cost.
  function bestRice(u, from, to) {
    let sum = 0; for (let i = from; i < to; i++) sum += u[i];
    const count = to - from; if (!count) return { k: 0, bits: 0 };
    let k = 0; while (k < 14 && (count << (k + 1)) < sum) k++;
    let best = { k, bits: Infinity };
    for (let kk = Math.max(0, k - 1); kk <= Math.min(14, k + 1); kk++) {
      let bits = count * (kk + 1); for (let i = from; i < to; i++) bits += u[i] >>> kk;
      if (bits < best.bits) best = { k: kk, bits };
    }
    return best;
  }

  // Plans one subframe: predictor order, zigzag residuals, partition order and Rice parameters.
  function planSubframe(x, bps) {
    const res = new Int32Array(x.length);
    let best = null;
    for (let order = 0; order <= Math.min(4, x.length - 1); order++) {
      const m = fixedResidual(x, order, res);
      const u = new Uint32Array(m); for (let i = 0; i < m; i++) u[i] = (res[i] << 1) ^ (res[i] >> 31);
      for (let po = 0; po <= 6; po++) {
        if (x.length % (1 << po) || (x.length >> po) <= order) break;
        const size = x.length >> po, ks = []; let bits = 0, from = 0;
        for (let p = 0; p < (1 << po); p++) { const to = from + size - (p === 0 ? order : 0); const r = bestRice(u, from, to); ks.push(r.k); bits += r.bits + 4; from = to; }
        bits += order * bps + 6 + 8;
        if (!best || bits < best.bits) best = { order, po, ks, u, bits };
      }
    }
    return best;
  }

  function writeSubframe(w, x, bps, plan) {
    w.write(0, 1); w.write(0x08 | plan.order, 6); w.write(0, 1);   // FIXED, no wasted bits
    for (let i = 0; i < plan.order; i++) w.writeSigned(x[i], bps);
    w.write(0, 2); w.write(plan.po, 4);                              // Rice, partition order
    const size = x.length >> plan.po; let from = 0;
    for (let p = 0; p < (1 << plan.po); p++) {
      const k = plan.ks[p], to = from + size - (p === 0 ? plan.order : 0);
      w.write(k, 4);
      for (let i = from; i < to; i++) { const v = plan.u[i]; w.unary(v >>> k); if (k) w.write(v & ((1 << k) - 1), k); }
      from = to;
    }
  }

  const utf8Number = (n) => {
    if (n < 0x80) return [n];
    if (n < 0x800) return [0xc0 | (n >> 6), 0x80 | (n & 0x3f)];
    if (n < 0x10000) return [0xe0 | (n >> 12), 0x80 | ((n >> 6) & 0x3f), 0x80 | (n & 0x3f)];
    return [0xf0 | (n >> 18), 0x80 | ((n >> 12) & 0x3f), 0x80 | ((n >> 6) & 0x3f), 0x80 | (n & 0x3f)];
  };
  const RATE_CODES = { 88200: 1, 176400: 2, 192000: 3, 8000: 4, 16000: 5, 22050: 6, 24000: 7, 32000: 8, 44100: 9, 48000: 10, 96000: 11 };

  function toInt16(f) {
    const o = new Int32Array(f.length);
    for (let i = 0; i < f.length; i++) { const s = Math.max(-1, Math.min(1, f[i])); o[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff); }
    return o;
  }

  function encodeFlac(channels, sr) {
    const nch = channels.length, total = channels[0].length;
    if (nch < 1 || nch > 2) throw new Error('FLAC export supports mono or stereo');
    const pcm = channels.map(toInt16);
    const w = BitWriter();
    w.write(0x664c, 16); w.write(0x6143, 16);                         // "fLaC"
    // STREAMINFO (last metadata block). Frame sizes and MD5 are left 0 = unknown, which the spec allows.
    w.write(0x80, 8); w.write(34, 24);
    w.write(BLOCK, 16); w.write(BLOCK, 16); w.write(0, 24); w.write(0, 24);
    w.write(sr, 20); w.write(nch - 1, 3); w.write(15, 5);
    w.write(Math.floor(total / 0x1000000) & 0xfff, 12); w.write(total & 0xffffff, 24);
    for (let i = 0; i < 16; i++) w.write(0, 8);
    for (let frame = 0, start = 0; start < total; frame++, start += BLOCK) {
      const size = Math.min(BLOCK, total - start), at = w.length;
      const blocks = pcm.map((c) => c.subarray(start, start + size));
      // Stereo: left/side when cheaper. Side needs one more bit.
      let assign = nch - 1, subs = blocks.map((x) => ({ x, bps: 16, plan: planSubframe(x, 16) }));
      if (nch === 2) {
        const side = new Int32Array(size); for (let i = 0; i < size; i++) side[i] = blocks[0][i] - blocks[1][i];
        const sidePlan = planSubframe(side, 17);
        if (subs[0].plan.bits + sidePlan.bits < subs[0].plan.bits + subs[1].plan.bits) { assign = 8; subs = [subs[0], { x: side, bps: 17, plan: sidePlan }]; }
      }
      const sizeCode = size === BLOCK ? 12 : 7, rateCode = RATE_CODES[sr] || 0;
      w.write(0x3ffe, 14); w.write(0, 1); w.write(0, 1);              // sync, reserved, fixed block size
      w.write(sizeCode, 4); w.write(rateCode, 4); w.write(assign, 4); w.write(4, 3); w.write(0, 1);
      for (const b of utf8Number(frame)) w.write(b, 8);
      if (sizeCode === 7) w.write(size - 1, 16);
      w.write(crc8(w.bytes(), at, w.length), 8);
      for (const s of subs) writeSubframe(w, s.x, s.bps, s.plan);
      w.align();
      w.write(crc16(w.bytes(), at, w.length), 16);
    }
    return w.bytes().slice(0, w.length);
  }

  // ---- decoder for what encodeFlac writes (FIXED subframes, Rice partitions) ----
  function decodeFlac(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let pos = 0, bit = 0;
    const read = (n) => { let v = 0; for (let i = 0; i < n; i++) { v = v * 2 + ((b[pos] >> (7 - bit)) & 1); if (++bit === 8) { bit = 0; pos++; } } return v; };
    const readSigned = (n) => { const v = read(n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; };
    if (read(32) !== 0x664c6143) throw new Error('not FLAC');
    let sr = 0, nch = 0, total = 0, last = 0;
    do {
      last = read(1); const type = read(7), len = read(24), end = pos + len;
      if (type === 0) { read(16); read(16); read(24); read(24); sr = read(20); nch = read(3) + 1; read(5); total = read(36); }
      pos = end; bit = 0;
    } while (!last);
    const out = Array.from({ length: nch }, () => new Int32Array(total));
    let done = 0;
    while (done < total) {
      const at = pos;
      if (read(14) !== 0x3ffe) throw new Error('lost frame sync');
      read(2); const sizeCode = read(4); read(4); const assign = read(4); read(3); read(1);
      let lead = read(8); while ((lead & 0xc0) === 0xc0) { read(8); lead = (lead << 1) & 0xff; }
      const size = sizeCode === 12 ? BLOCK : read(16) + 1;
      if (read(8) !== crc8(b, at, pos - 1)) throw new Error('header CRC');
      const decoded = [];
      for (let c = 0; c < nch; c++) {
        const bps = assign === 8 && c === 1 ? 17 : 16;
        read(1); const t = read(6); read(1);
        const order = t & 7, x = new Int32Array(size);
        for (let i = 0; i < order; i++) x[i] = readSigned(bps);
        read(2); const po = read(4), psize = size >> po;
        let i = order;
        for (let p = 0; p < (1 << po); p++) {
          const k = read(4), count = psize - (p === 0 ? order : 0);
          for (let j = 0; j < count; j++, i++) {
            let q = 0; while (read(1) === 0) q++;
            const u = q * 2 ** k + (k ? read(k) : 0), r = u % 2 ? -(u + 1) / 2 : u / 2;
            const p1 = x[i - 1], p2 = x[i - 2], p3 = x[i - 3], p4 = x[i - 4];
            const pred = order === 0 ? 0 : order === 1 ? p1 : order === 2 ? 2 * p1 - p2 : order === 3 ? 3 * p1 - 3 * p2 + p3 : 4 * p1 - 6 * p2 + 4 * p3 - p4;
            x[i] = pred + r;
          }
        }
        decoded.push(x);
      }
      if (assign === 8) for (let i = 0; i < size; i++) decoded[1][i] = decoded[0][i] - decoded[1][i];
      if (bit) { bit = 0; pos++; }
      if (read(16) !== crc16(b, at, pos - 2)) throw new Error('frame CRC');
      decoded.forEach((x, c) => out[c].set(x, done));
      done += size;
    }
    return { sampleRate: sr, channels: out };
  }

  window.BGMFlac = { encodeFlac, decodeFlac, toInt16, BLOCK };
})();
