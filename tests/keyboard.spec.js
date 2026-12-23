/**
 * BGM Studio — Space bar shortcut. Space plays/stops the engine used last, but not while a text box or a
 * button has focus. Serve the project root first, then:
 * BASE_URL=http://localhost:8080 npx playwright test tests/keyboard.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

test('Space starts and stops Live playback, and is ignored while typing', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_last_engine', 'live');
  });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const play = page.locator('button.btn-play', { hasText: '▶ 播放' }).first();
  await play.waitFor({ timeout: 60000 });
  await expect(play).toHaveAttribute('title', '空白鍵：播放／停止');

  // focus the page body, not a button, then press Space
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await page.keyboard.press('Space');
  await expect(page.locator('button.btn-play', { hasText: '◼ 停止' }).first()).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1000);
  await page.keyboard.press('Space');
  await expect(page.locator('button.btn-play', { hasText: '▶ 播放' }).first()).toBeVisible({ timeout: 15000 });

  // typing a space in a text box must not start playback
  const box = page.locator('textarea, input[type="text"]').first();
  if (await box.count()) {
    await box.click();
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    await expect(page.locator('button.btn-play', { hasText: '▶ 播放' }).first()).toBeVisible();
  }
  expect(errors, errors.join('\n')).toHaveLength(0);
});
