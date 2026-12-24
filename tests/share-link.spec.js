/**
 * BGM Studio — share links. "Share link" on a history entry copies a URL whose #bgm= hash carries
 * that entry's settings; opening it applies them once and clears the hash; a broken link is refused.
 * Serve the project root first, then:
 * BASE_URL=http://localhost:8080 npx playwright test tests/share-link.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

const entry = {
  id: 'share-1', seq: 7, ts: Date.now() - 1000, engine: 'v1', quality: null,
  snap: {
    st: { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 92, mood: 0.4, density: 0.6,
      reverb: 0.3, drums: true, mode: 'auto', keyIndex: 2, seed: 31337, loopSec: 30, sourceMix: 0, sourceShift: 0 },
    hqPreset: 'lofi_cozy', hqPurpose: 'general', mixTarget: 'streaming_preview', loudnessNorm: true, loudTarget: null,
    instSwap: {}, sectionVars: {}, melodyPreset: 'pleasant', melodyCustom: {}, melodyOn: true, mixState: {}, useRealSmp: false,
    intensity: 1, liveIntensity: 1, loop: null
  }
};

test('a history entry shares as a link that applies its settings once', async ({ browser }) => {
  test.setTimeout(150000);
  const context = await browser.newContext();
  const errors = [];
  await context.addInitScript((item) => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s) => { window.__copied.push(s); return Promise.resolve(); } } });
    if (sessionStorage.getItem('share-seeded')) return;
    sessionStorage.setItem('share-seeded', '1');
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify([item]));
  }, entry);

  // 1. copy the link from the history row
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const row = page.locator('.hist-row').first();
  await row.waitFor({ timeout: 60000 });
  await row.locator('.hist-head').click();
  await row.locator('.hist-share').click();
  await expect(page.locator('.toast')).toHaveText('已複製分享連結');
  const link = (await page.evaluate(() => window.__copied))[0];
  expect(link).toContain('#bgm=');
  const seedBefore = await page.locator('.seed-input').first().inputValue();
  expect(seedBefore).not.toBe('31337');

  // 2. open it in a new tab: settings applied, hash gone, history untouched
  const other = await context.newPage();
  other.on('pageerror', (e) => errors.push(e.message));
  await other.goto(link, { waitUntil: 'load' });
  await expect(other.locator('.seed-input').first()).toHaveValue('31337', { timeout: 60000 });
  await expect(other.locator('.toast')).toHaveText('已套用分享的設定');
  expect(other.url()).not.toContain('#bgm=');
  expect(await other.evaluate(() => JSON.parse(localStorage.getItem('bgm_history')).length)).toBe(1);

  // 3. the decoder drops unknown keys and refuses junk
  const checks = await other.evaluate((l) => {
    const S = window.BGMShare;
    const good = S.fromHash('#bgm=' + l.split('#bgm=')[1]);
    const tampered = S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 5, style: 'no-such-style', bpm: 'fast', extra: '<b>x</b>' } } }));
    return {
      seed: good && good.snap.st.seed,
      tampered,
      junk: S.decode('%%%'),
      noSeed: S.decode(S.encode({ engine: 'v1', snap: { st: { bpm: 90 } } })),
      badEngine: S.decode(S.encode({ engine: 'x', snap: { st: { seed: 1 } } })),
      outOfRange: S.decode(S.encode({ engine: 'v1', snap: {
        st: { seed: 7, loopSec: 1e9, bpm: 5, mood: 3, sourceShift: -40, keyIndex: 99 },
        speed: { liveRate: 1000, hqRate: 0.01 } } })),
      badSeed: S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 1.5 } } }))
    };
  }, link);
  expect(checks.seed).toBe(31337);
  expect(checks.tampered).toEqual({ engine: 'v1', snap: { st: { seed: 5 } } });
  expect(checks.junk).toBeNull();
  expect(checks.noSeed).toBeNull();
  expect(checks.badEngine).toBeNull();
  // values outside the app's own ranges are pulled back in; a key that does not exist is dropped
  expect(checks.outOfRange.snap.st).toEqual({ seed: 7, loopSec: 300, bpm: 40, mood: 1, sourceShift: -12 });
  expect(checks.outOfRange.snap.speed).toEqual({ liveRate: 4, hqRate: 0.25 });
  expect(checks.badSeed).toBeNull();

  // 4. a broken link changes nothing and says so
  const bad = await context.newPage();
  bad.on('pageerror', (e) => errors.push(e.message));
  await bad.goto(BASE_URL + '/#bgm=not-a-real-link', { waitUntil: 'load' });
  await expect(bad.locator('.toast')).toHaveText('分享連結無法讀取', { timeout: 60000 });
  expect(bad.url()).not.toContain('#bgm=');

  expect(errors, errors.join('\n')).toHaveLength(0);
  await context.close();
});
