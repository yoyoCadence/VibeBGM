/**
 * BGM Studio — Ogg Opus export (tasks.md P2). The browser's WebCodecs Opus encoder compresses the audio and
 * studio/ogg.js wraps it in Ogg pages; the file must play back at the right length, and Studio shows an OGG button.
 * Serve the project root first, then: BASE_URL=http://localhost:8080 npx playwright test tests/ogg-export.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

test('an Ogg Opus file of the right length that the browser decodes', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMOgg, null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    const supported = await window.BGMOgg.supported();
    if (!supported) return { supported };
    const sr = 44100, n = Math.round(1.5 * sr), L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = 0.5 * Math.sin(i * 2 * Math.PI * 330 / sr);
    const mono = await window.BGMOgg.encodeOggOpus([L], sr, 96);
    const info = window.BGMOgg.readOgg(mono);
    const last = info.pages[info.pages.length - 1];
    const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(mono.buffer.slice(0));
    // the decoded tone should still be a 330 Hz tone: count zero crossings in the middle second
    const d = buf.getChannelData(0); let zc = 0;
    for (let i = 12000; i < 60000; i++) if ((d[i - 1] < 0) !== (d[i] < 0)) zc++;
    return { supported, channels: info.channels, crc: info.pages.every((p) => p.crcOk), granule: last.granule, preSkip: info.preSkip,
      flags: [info.pages[0].flags, last.flags], tags: info.tags, duration: buf.duration, hz: zc / 2, bytes: mono.length };
  });
  expect(r.supported, 'Chromium should have a WebCodecs Opus encoder').toBe(true);
  expect(r.channels).toBe(1);
  expect(r.crc).toBe(true);
  expect(r.flags).toEqual([2, 4]);
  expect(r.tags).toBe('OpusTags');
  expect(r.granule).toBe(r.preSkip + 72000);
  expect(Math.abs(r.duration - 1.5)).toBeLessThan(0.03);
  expect(Math.abs(r.hz - 330)).toBeLessThan(5);
  expect(r.bytes).toBeLessThan(1.5 * 96000 / 8 * 1.3);
});

test('Studio offers an OGG download', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMStudio && !!window.BGMOgg, null, { timeout: 60000 });
  const supported = await page.evaluate(() => window.BGMOgg.supported());
  test.skip(!supported, 'no WebCodecs Opus encoder in this browser');
  await expect(page.locator('.btn-ogg')).toBeVisible({ timeout: 30000 });
});
