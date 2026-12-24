/**
 * BGM Studio — favourites in the generation history. A star on a row marks it as a favourite, the ★ button
 * shows only favourites, Clear keeps starred rows, and the star survives a reload. Serve the project root first, then:
 * BASE_URL=http://localhost:8080 npx playwright test tests/history-favorites.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

function entry(n, ts) {
  return {
    id: 'seed-' + n, seq: n, ts, engine: 'v1', quality: null,
    snap: {
      st: { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 70 + n, mood: 0.5, density: 0.55,
        reverb: 0.34, drums: true, mode: 'auto', keyIndex: 0, seed: 1000 + n, loopSec: 30, sourceMix: 0, sourceShift: 0 },
      hqPreset: 'lofi_cozy', hqPurpose: 'general', mixTarget: 'streaming_preview', loudnessNorm: true, loudTarget: null,
      instSwap: {}, sectionVars: {}, melodyPreset: 'pleasant', melodyCustom: {}, melodyOn: true, mixState: {}, useRealSmp: false,
      intensity: 1, liveIntensity: 1, loop: null
    }
  };
}

test('starred history entries can be filtered, survive Clear and survive a reload', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((items) => {
    // seed once per tab, so the reload below keeps what the page saved
    if (sessionStorage.getItem('fav-seeded')) return;
    sessionStorage.setItem('fav-seeded', '1');
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify(items));
  }, [entry(3, Date.now() - 1000), entry(2, Date.now() - 2000), entry(1, Date.now() - 3000)]);
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });

  const rows = page.locator('.hist-row');
  await expect(rows).toHaveCount(3, { timeout: 60000 });

  // star the middle row (#002)
  const star = rows.nth(1).locator('.hist-star');
  await expect(star).toHaveAttribute('aria-pressed', 'false');
  await star.click();
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.hist-row.open')).toHaveCount(0);   // starring does not open the row
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_history')));
  expect(saved.filter((e) => e.fav).map((e) => e.id)).toEqual(['seed-2']);

  // favourites-only filter
  const favBtn = page.locator('.hist-favfilter');
  await expect(favBtn).toHaveText('★ 1');
  await favBtn.click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.hist-seq')).toHaveText('#002');
  await favBtn.click();
  await expect(rows).toHaveCount(3);

  // Clear removes the others and keeps the starred one
  await page.locator('.hist-bar .mini-btn.danger').click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.hist-seq')).toHaveText('#002');
  await expect(page.locator('.hist-bar .mini-btn.danger')).toHaveCount(0);   // nothing left to clear

  // the star is saved
  await page.reload({ waitUntil: 'load' });
  await expect(rows).toHaveCount(1, { timeout: 60000 });
  await expect(rows.first().locator('.hist-star')).toHaveAttribute('aria-pressed', 'true');

  // un-starring brings Clear back
  await rows.first().locator('.hist-star').click();
  await expect(page.locator('.hist-bar .mini-btn.danger')).toHaveCount(1);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('a history entry can be named, the name is saved, and clearing it brings the automatic label back', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((items) => {
    if (sessionStorage.getItem('name-seeded')) return;
    sessionStorage.setItem('name-seeded', '1');
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify(items));
  }, [entry(1, Date.now() - 1000)]);
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });

  const row = page.locator('.hist-row').first();
  await row.waitFor({ timeout: 60000 });
  const auto = (await row.locator('.hist-name').textContent()).trim();
  expect(auto).toContain('71 BPM');
  await row.locator('.hist-head').click();
  const box = row.locator('.hist-rename');
  await expect(box).toHaveAttribute('placeholder', auto);

  await box.fill('  夜雨咖啡廳  ');
  await box.press('Enter');
  await expect(row.locator('.hist-name')).toHaveText('夜雨咖啡廳');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_history'))[0].name);
  expect(saved).toBe('夜雨咖啡廳');

  // Esc throws away an edit
  await box.fill('不要這個');
  await box.press('Escape');
  await expect(row.locator('.hist-name')).toHaveText('夜雨咖啡廳');

  // survives a reload
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('.hist-row').first().locator('.hist-name')).toHaveText('夜雨咖啡廳', { timeout: 60000 });

  // empty → automatic label again, and the field is removed from the saved entry
  await page.locator('.hist-row').first().locator('.hist-head').click();
  const box2 = page.locator('.hist-row').first().locator('.hist-rename');
  await box2.fill('');
  await box2.press('Enter');
  await expect(page.locator('.hist-row').first().locator('.hist-name')).toHaveText(auto);
  expect(await page.evaluate(() => 'name' in JSON.parse(localStorage.getItem('bgm_history'))[0])).toBe(false);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('the history search matches names, seeds and BPM', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const named = { ...entry(3, Date.now() - 1000), name: '夜雨咖啡廳' };
  await page.addInitScript((items) => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify(items));
  }, [named, entry(2, Date.now() - 2000), entry(1, Date.now() - 3000)]);
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const rows = page.locator('.hist-row');
  await expect(rows).toHaveCount(3, { timeout: 60000 });
  const search = page.locator('.hist-search');

  await search.fill('1002');                   // seed #1002
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.hist-seq')).toHaveText('#002');
  await search.fill('71 bpm');                 // every word, any case
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.hist-seq')).toHaveText('#001');
  await search.fill('咖啡');                    // the name
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.hist-name')).toHaveText('夜雨咖啡廳');
  await search.fill('nothing like this');
  await expect(rows).toHaveCount(0);
  await expect(page.locator('.hist-empty')).toHaveText('沒有符合篩選的紀錄');
  await search.fill('');
  await expect(rows).toHaveCount(3);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('history entries can be tagged, filtered by tag and searched by #tag', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((items) => {
    if (sessionStorage.getItem('tag-seeded')) return;
    sessionStorage.setItem('tag-seeded', '1');
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify(items));
  }, [{ ...entry(3, Date.now() - 1000), tags: ['Boss'] }, entry(2, Date.now() - 2000), { ...entry(1, Date.now() - 3000), tags: [42, ''] }]);
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const rows = page.locator('.hist-row');
  await expect(rows).toHaveCount(3, { timeout: 60000 });
  await expect(rows.nth(0).locator('.hist-tag')).toHaveText(['#Boss']);
  await expect(rows.nth(2).locator('.hist-tag')).toHaveCount(0);   // bad tags from an imported file are ignored

  // tag #002: spaces, commas and a leading # all work; duplicates (any case) are dropped
  await rows.nth(1).locator('.hist-head').click();
  const box = rows.nth(1).locator('.hist-tags');
  await box.fill('#boss, 夜景  BOSS ##rain');
  await box.press('Enter');
  await expect(rows.nth(1).locator('.hist-tag')).toHaveText(['#boss', '#夜景', '#rain']);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_history')).find((e) => e.id === 'seed-2').tags);
  expect(saved).toEqual(['boss', '夜景', 'rain']);

  // the tag filter lists every tag in use, most used first
  const filter = page.locator('.hist-tagfilter');
  await expect(filter.locator('option')).toHaveText(['全部 · 標籤', '#Boss (2)', '#rain (1)', '#夜景 (1)']);
  await filter.selectOption('boss');
  await expect(rows).toHaveCount(2);
  await filter.selectOption('all');
  await expect(rows).toHaveCount(3);

  // clicking a tag on a row filters by it, without opening the row
  await rows.nth(0).locator('.hist-tag').click();
  await expect(filter).toHaveValue('boss');
  await expect(rows).toHaveCount(2);
  await filter.selectOption('all');

  // the search finds #tags
  await page.locator('.hist-search').fill('#夜景');
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator('.hist-seq')).toHaveText('#002');
  await page.locator('.hist-search').fill('');

  // survives a reload; an empty field removes the tags and the filter goes back to all
  await page.reload({ waitUntil: 'load' });
  await expect(rows.nth(1).locator('.hist-tag')).toHaveCount(3, { timeout: 60000 });
  await rows.nth(0).locator('.hist-head').click();
  const box0 = rows.nth(0).locator('.hist-tags');
  await expect(box0).toHaveValue('#Boss');
  await box0.fill('');
  await box0.press('Enter');
  await expect(rows.nth(0).locator('.hist-tag')).toHaveCount(0);
  expect(await page.evaluate(() => 'tags' in JSON.parse(localStorage.getItem('bgm_history'))[0])).toBe(false);
  await expect(filter.locator('option')).toHaveText(['全部 · 標籤', '#boss (1)', '#rain (1)', '#夜景 (1)']);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test.describe('file names in Taipei', () => {
  test.use({ timezoneId: 'Asia/Taipei' });

  test('the history export is named by the local date, not the UTC date', async ({ page }) => {
    test.setTimeout(120000);
    // 23:30 UTC on 24 Dec is 07:30 on 25 Dec in Taipei
    await page.clock.setFixedTime(new Date('2026-12-24T23:30:00Z'));
    await page.addInitScript((items) => {
      localStorage.setItem('bgm_lang', 'zh');
      localStorage.setItem('bgm_hist_open', '1');
      localStorage.setItem('bgm_history', JSON.stringify(items));
    }, [entry(1, Date.parse('2026-12-24T23:00:00Z'))]);
    await page.goto(BASE_URL + '/', { waitUntil: 'load' });
    await expect(page.locator('.hist-row')).toHaveCount(1, { timeout: 60000 });
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.locator('.mini-btn', { hasText: '↥' }).click()
    ]);
    expect(download.suggestedFilename()).toBe('BGM_history_2026-12-25.json');
  });
});

test('a damaged history in storage is skipped, the page still opens', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // first run: not an array at all
  await page.addInitScript(() => {
    if (sessionStorage.getItem('damaged-step') === '2') return;
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', sessionStorage.getItem('damaged-step') === '1'
      ? JSON.stringify([null, 5, { id: 'x' }, { id: 'y', engine: 'v1', snap: {} }])
      : JSON.stringify({ items: 'nope' }));
  });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await expect(page.locator('.hist-empty').first()).toBeVisible({ timeout: 60000 });
  // second run: an array of broken entries next to a good one
  await page.evaluate(() => sessionStorage.setItem('damaged-step', '1'));
  await page.addInitScript((good) => {
    if (sessionStorage.getItem('damaged-step') !== '1') return;
    const list = JSON.parse(localStorage.getItem('bgm_history'));
    list.push(good);
    localStorage.setItem('bgm_history', JSON.stringify(list));
  }, entry(1, Date.now()));
  await page.reload({ waitUntil: 'load' });
  await expect(page.locator('.hist-row')).toHaveCount(1, { timeout: 60000 });
  expect(errors, errors.join('\n')).toHaveLength(0);
});
