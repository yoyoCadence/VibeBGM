/**
 * BGM Studio — hit-point sync (tasks.md P3, first part). Cue times → bar/beat and offset on the Live grid,
 * and nearby tempos that put every cue on a beat or bar line. Serve the project root first, then:
 * BASE_URL=http://localhost:8080 npx playwright test tests/hit-sync.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

test('the sync helpers place cues and find tempos', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMSync, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const S = window.BGMSync;
    return {
      parsed: S.parseMarkers('12.5, 1:05.25 90 x 1:75 12.5'),
      onBeat: S.place(2.0, 120, 4),
      late: S.place(2.26, 120, 4),
      beat: S.suggest([10, 20, 30], { setting: 100, beatsPerBar: 4 }),
      bar: S.suggest([10, 20, 30], { setting: 100, beatsPerBar: 4, grid: 'bar' }),
      shifted: S.suggest([10, 20, 30], { setting: 90, shift: 6, beatsPerBar: 4, grid: 'bar' }),
      none: S.suggest([1.01, 2.37, 5.55], { setting: 100, beatsPerBar: 4, grid: 'bar', tolMs: 5 })
    };
  });
  expect(r.parsed).toEqual({ times: [12.5, 65.25, 90], bad: ['x', '1:75'] });
  expect(r.onBeat).toMatchObject({ bar: 2, beat: 1, beatOffsetMs: 0, barOffsetMs: 0 });
  expect(r.late).toMatchObject({ bar: 2, beat: 2, beatOffsetMs: -240, barOffsetMs: 260 });
  expect(r.beat.map((f) => f.setting)).toEqual([102, 96, 108]);       // nearest to 100 first
  expect(r.bar).toEqual([{ setting: 96, played: 96, worstMs: 0 }]);
  expect(r.shifted[0]).toMatchObject({ setting: 90, played: 96 });    // style/mood shift is added before the grid
  expect(r.none).toEqual([]);
});

test('the panel shows each cue on the grid and applies a suggested tempo', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('bgm_lang', 'zh'); });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const live = page.locator('.hitsync.live');
  const toggle = live.locator('.hitsync-toggle');
  await toggle.waitFor({ timeout: 60000 });
  await toggle.click();
  const input = live.locator('.hitsync-input');
  await input.fill('10 20 0:30 oops');
  await expect(live.locator('.hitsync-bad')).toContainText('oops');
  await expect(live.locator('.hitsync-rows li')).toHaveCount(3);
  await expect(live.locator('.hitsync-rows li').first()).toContainText('10s');

  const fit = live.locator('.hitsync-fit:not([disabled])').first();
  await expect(fit).toBeVisible();
  const target = Number((await fit.textContent()).match(/(\d+) BPM/)[1]);
  await fit.click();
  await expect(page.locator('.toast')).toContainText(`已改為 ${target} BPM`);
  // after the switch every cue is on a beat, and the chosen tempo is marked as current
  await expect(live.locator('.hitsync-rows li.hit')).toHaveCount(3, { timeout: 10000 });
  await expect(live.locator('.hitsync-fit', { hasText: `✓ ${target} BPM` })).toBeDisabled();

  // bar grid; the markers and the open state survive a reload
  await live.locator('.hitsync-grid .spm-b').nth(1).click();
  await expect(live.locator('.hitsync-rows li').first()).toContainText('小節開頭');
  await page.reload({ waitUntil: 'load' });
  await expect(live.locator('.hitsync-input')).toHaveValue('10 20 0:30 oops', { timeout: 60000 });
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('Studio has its own panel on the Studio grid', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('bgm_lang', 'zh'); localStorage.setItem('bgm_sync_markers', '8 16'); });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const studio = page.locator('.hitsync.studio');
  await studio.locator('.hitsync-toggle').click({ timeout: 60000 });
  await expect(studio.locator('.hitsync-rows li')).toHaveCount(2);
  // the panel uses the Studio plan's tempo and meter
  const plan = await page.evaluate(() => ({ bpm: window.BGMStudio.last.plan.bpm, bpb: window.BGMStudio.last.plan.beatsPerBar || 4 }));
  await expect(studio.locator('.hitsync-now')).toHaveText(`${Math.round(plan.bpm * 10) / 10} BPM · ${plan.bpb}/4`);
  const fit = studio.locator('.hitsync-fit:not([disabled])').first();
  if (await fit.count()) {
    const target = Number((await fit.textContent()).match(/(\d+) BPM/)[1]);
    await fit.click();
    await expect(studio.locator('.hitsync-rows li.hit')).toHaveCount(2, { timeout: 15000 });
    await expect(studio.locator('.hitsync-fit', { hasText: `✓ ${target} BPM` })).toBeDisabled();
  }
  expect(errors, errors.join('\n')).toHaveLength(0);
});
