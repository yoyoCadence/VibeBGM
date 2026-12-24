/**
 * BGM Studio — Live A–B loop (tasks.md P4, first part). With a loop region the Live scheduler plays up to the
 * region end once, then repeats the region; the seek bar follows; the region travels with history and share links.
 * Serve the project root first, then: BASE_URL=http://localhost:8080 npx playwright test tests/live-loop.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

test('the scheduler repeats only the loop region after the first pass', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMEngine && !!window.BGMShare, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    // a copy of the engine driven by a fake clock; notes are recorded instead of played
    const eng = Object.create(window.BGMEngine);
    const base = { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80, mood: 0.5, density: 0.55,
      reverb: 0.3, drums: true, mode: 'major', keyIndex: 0, seed: 77, loopSec: 16, sourceMix: 0, sourceShift: 0 };
    const comp = eng.generate(base);
    const fired = [];
    eng._fire = (ctx, bus, ev, abs) => fired.push({ t: ev.t, abs });
    eng.ctx = { currentTime: 0 };
    eng.rate = 1; eng.loop = true; eng.loopBars = { startBar: 1, endBar: 3 };
    eng.events = eng._allEvents(); eng.ptr = 0; eng.loopBase = 0; eng.startedAt = 0; eng.playing = true;
    const bar = comp.barSec, start = bar, end = 3 * bar, len = end - start, until = end + 2 * len;
    const pos = [];
    for (let now = 0; now < until; now += 0.02) {
      eng.ctx.currentTime = now;
      eng._tick({});
      clearTimeout(eng._timer);
      if (Math.abs(now - (end + len / 2)) < 0.011) pos.push(eng.position() * comp.loopSec);
    }
    eng.playing = false;
    const inFirstBar = fired.filter((f) => f.t < start).length;
    const firstBarEvents = eng.events.filter((e) => e.t < start).length;
    // every note plays at its own time plus a whole number of region lengths
    const offsets = fired.map((f) => (f.abs - f.t) / len);
    return {
      bars: comp.bars, beyond: fired.filter((f) => f.t >= end).length, inFirstBar, firstBarEvents,
      whole: offsets.every((k) => Math.abs(k - Math.round(k)) < 1e-6), repeats: Math.max(...offsets.map(Math.round)),
      midPos: pos[0], expectMid: start + len / 2
    };
  });
  expect(r.bars).toBeGreaterThan(3);
  expect(r.beyond).toBe(0);                          // nothing after the region end is played
  expect(r.inFirstBar).toBe(r.firstBarEvents);       // bar 1 (before the region) plays once
  expect(r.whole).toBe(true);
  expect(r.repeats).toBeGreaterThanOrEqual(2);
  expect(Math.abs(r.midPos - r.expectMid)).toBeLessThan(0.05);   // the seek bar shows the place inside the region
});

test('the bar pickers set the region, it is saved with the history and a share link', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('bgm_lang', 'zh'); });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const from = page.locator('.live-ab .live-ab-from');
  const to = page.locator('.live-ab .live-ab-to');
  await expect(from).toBeVisible({ timeout: 60000 });
  await from.selectOption('1');
  await to.selectOption('3');
  expect(await page.evaluate(() => window.BGMEngine.loopBars)).toEqual({ startBar: 1, endBar: 3 });
  await expect(page.locator('.live-ab-clear')).toBeVisible();

  // record a history entry: it keeps the region, and so does its share link
  await page.locator('.transport .btn-primary.big').click();
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('bgm_history') || '[]')).length > 0, null, { timeout: 60000 });
  const saved = await page.evaluate(() => {
    const h = JSON.parse(localStorage.getItem('bgm_history'))[0];
    const S = window.BGMShare;
    return { liveLoop: h.snap.liveLoop, shared: S.decode(S.encode(h)).snap.liveLoop,
      bad: S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 1 }, liveLoop: { startBar: 3, endBar: 2 } } })).snap.liveLoop };
  });
  expect(saved.liveLoop).toEqual({ startBar: 1, endBar: 3 });
  expect(saved.shared).toEqual({ startBar: 1, endBar: 3 });
  expect(saved.bad).toBeUndefined();

  // "whole" clears it
  await page.locator('.live-ab-clear').click();
  expect(await page.evaluate(() => window.BGMEngine.loopBars)).toBeNull();
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('a Live WAV with a loop region stops at its end and marks it as the loop', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMEngine, null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const base = { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80, mood: 0.5, density: 0.55,
      reverb: 0.3, drums: true, mode: 'major', keyIndex: 0, seed: 77, loopSec: 16, sourceMix: 0, sourceShift: 0 };
    const read = async (blob) => {
      const dv = new DataView(await blob.arrayBuffer());
      let p = 12, frames = 0, loop = null;
      while (p + 8 <= dv.byteLength) {
        const id = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3)), size = dv.getUint32(p + 4, true);
        if (id === 'data') frames = size / 4;
        if (id === 'smpl') loop = { start: dv.getUint32(p + 8 + 44, true), end: dv.getUint32(p + 8 + 48, true) + 1 };
        p += 8 + size + (size & 1);
      }
      return { frames, loop };
    };
    const whole = Object.create(window.BGMEngine);
    whole.loopBars = null; whole.rate = 1;
    const comp = whole.generate(base);
    const a = await read(await whole.exportWav());
    const part = Object.create(window.BGMEngine);
    part.loopBars = { startBar: 1, endBar: 3 }; part.rate = 1;
    part.generate(base);
    const b = await read(await part.exportWav());
    return { sr: 44100, bar: comp.barSec, loopSec: comp.loopSec, a, b };
  });
  const lead = Math.round(0.01 * r.sr);
  // whole piece: unchanged (loop = the piece)
  expect(r.a.loop.start).toBe(lead);
  expect(Math.abs(r.a.loop.end - (lead + r.loopSec * r.sr))).toBeLessThanOrEqual(1);
  // region bars 2–3: the loop points are that region and the file ends with it (plus the reverb tail)
  expect(Math.abs(r.b.loop.start - (lead + r.bar * r.sr))).toBeLessThanOrEqual(1);
  expect(Math.abs(r.b.loop.end - (lead + 3 * r.bar * r.sr))).toBeLessThanOrEqual(1);
  expect(r.b.frames).toBeLessThan(r.a.frames);
  expect(Math.abs(r.b.frames - Math.ceil((3 * r.bar + 1.5) * r.sr))).toBeLessThanOrEqual(1);
});
