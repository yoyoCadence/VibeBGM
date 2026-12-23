/**
 * BGM Studio — playback smoke test (tasks.md B1).
 * Plays the Live engine for a few seconds and fails on any console error, such as React's
 * "Maximum update depth exceeded" that used to appear on every play. Serve the project root
 * first, as for selftest.spec.js, then: BASE_URL=http://localhost:8080 npx playwright test tests/play.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

const SETUPS = [
  { name: 'defaults', viewport: { width: 1280, height: 800 }, storage: {} },
  { name: 'pet, viz inspector and global monitor on', viewport: { width: 1280, height: 800 },
    storage: { bgm_pet: '1', bgm_viz_inspector: '1', bgm_gm_open: '1' } },
  { name: 'phone width', viewport: { width: 390, height: 844 }, storage: { bgm_pet: '1' } },
];

for (const setup of SETUPS) {
  test(`Live playback (${setup.name}): play, stop — no console errors`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize(setup.viewport);
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

    await page.addInitScript((storage) => {
      localStorage.setItem('bgm_lang', 'zh');
      for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
    }, setup.storage);
    await page.goto(BASE_URL + '/', { waitUntil: 'load' });
    const play = page.locator('button.btn-play', { hasText: '▶ 播放' }).first();
    await play.waitFor({ timeout: 60000 });
    const before = errors.length;

    await play.click();
    const stop = page.locator('button.btn-play', { hasText: '◼ 停止' }).first();
    await stop.waitFor({ timeout: 15000 });
    await page.waitForTimeout(8000);
    await stop.click();
    await page.waitForTimeout(1500);

    const during = errors.slice(before);
    console.log(`[play:${setup.name}] console errors during playback: ${during.length}`);
    for (const e of during) console.log('  ✗ ' + e.slice(0, 300));
    expect(during, during.join('\n\n')).toHaveLength(0);
  });
}
