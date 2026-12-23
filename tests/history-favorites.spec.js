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
