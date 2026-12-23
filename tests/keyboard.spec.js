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

test('D rolls a new seed and R records the settings, but not while typing', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_last_engine', 'live');
    localStorage.setItem('bgm_history', '[]');
  });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const seedBox = page.locator('.seed-input').first();
  await seedBox.waitFor({ timeout: 60000 });
  await expect(page.locator('.seed-dice').first()).toHaveAttribute('title', 'D 鍵：換一個種子');
  const histLen = () => page.evaluate(() => JSON.parse(localStorage.getItem('bgm_history') || '[]').length);

  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());

  // D: new seed (retry once in the unlikely case the random seed repeats)
  const before = await seedBox.inputValue();
  await page.keyboard.press('d');
  if ((await seedBox.inputValue()) === before) await page.keyboard.press('d');
  await expect(seedBox).not.toHaveValue(before);

  // R: one new Live entry in the history, with the current seed
  await page.keyboard.press('r');
  await expect.poll(histLen).toBe(1);
  const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_history'))[0]);
  expect(rec.engine).toBe('v1');
  expect(String(rec.snap.st.seed)).toBe(await seedBox.inputValue());

  // typing in the seed box neither records nor rolls
  const typed = await seedBox.inputValue();
  await seedBox.focus();
  await page.keyboard.press('r');
  await page.keyboard.press('d');
  await page.waitForTimeout(400);
  expect(await histLen()).toBe(1);
  await expect(seedBox).toHaveValue(typed);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('? opens the shortcut sheet and Esc closes it', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('bgm_lang', 'zh'); });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.locator('.seed-input').first().waitFor({ timeout: 60000 });
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());

  const sheet = page.getByRole('dialog', { name: '鍵盤快捷鍵' });
  await page.keyboard.press('?');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('記錄新曲到生成紀錄');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  // typing ? in a box does not open it
  await page.locator('.seed-input').first().focus();
  await page.keyboard.press('?');
  await page.waitForTimeout(300);
  await expect(sheet).toHaveCount(0);
  expect(errors, errors.join('\n')).toHaveLength(0);
});
