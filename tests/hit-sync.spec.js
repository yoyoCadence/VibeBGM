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

test('accents land on the chosen beats and leave the rest of the track alone', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMEngine && !!window.BGMShare, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const eng = Object.create(window.BGMEngine);
    const base = { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80, mood: 0.5, density: 0.55,
      reverb: 0.3, drums: true, mode: 'major', keyIndex: 0, seed: 77, loopSec: 16, sourceMix: 0, sourceShift: 0 };
    const plain = JSON.stringify(eng.generate(base).tracks);
    const comp = eng.generate({ ...base, hitBeats: [3, 8, 9999, -1, 2.5] });
    const accents = comp.tracks.drums.filter((e) => e.accent);
    const rest = JSON.stringify({ ...comp.tracks, drums: comp.tracks.drums.filter((e) => !e.accent) });
    const S = window.BGMShare;
    const shared = S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 1, hitBeats: [4, 'x', -2, 1.5, 12] } } })).snap.st.hitBeats;
    return { times: accents.map((e) => Math.round(e.t * 1000)), drums: accents.map((e) => e.drum), beatMs: Math.round(comp.barSec / 4 * 1000), same: rest === plain, shared };
  });
  expect(r.drums).toEqual(['k', 'ho', 'c', 'k', 'ho', 'c']);             // beats 3 and 8; past-the-loop and bad values ignored
  expect(r.times).toEqual([3, 3, 3, 8, 8, 8].map((b) => b * r.beatMs));
  expect(r.same).toBe(true);
  expect(r.shared).toEqual([4, 12]);
});

test('the optional fill leads into each accent without touching the rest', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMEngine && !!window.BGMShare, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const eng = Object.create(window.BGMEngine);
    const base = { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80, mood: 0.5, density: 0.55,
      reverb: 0.3, drums: true, mode: 'major', keyIndex: 0, seed: 77, loopSec: 16, sourceMix: 0, sourceShift: 0, hitBeats: [0, 5, 6, 9999] };
    const off = JSON.stringify(eng.generate(base).tracks);
    const comp = eng.generate({ ...base, hitFill: true });
    const fills = comp.tracks.drums.filter((e) => e.fill);
    const rest = JSON.stringify({ ...comp.tracks, drums: comp.tracks.drums.filter((e) => !e.fill) });
    const S = window.BGMShare;
    const shared = S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 1, hitFill: true } } })).snap.st.hitFill;
    return { beats: fills.map((e) => Math.round(e.t / (comp.barSec / 4) * 4) / 4), drums: [...new Set(fills.map((e) => e.drum))], vs: fills.map((e) => e.v), same: rest === off, shared };
  });
  // beat 0 has no beat before it, beat 6 follows the accent on 5, and 9999 is past the loop: only beat 5 gets a fill
  expect(r.beats).toEqual([4, 4.25, 4.5, 4.75]);
  expect(r.drums).toEqual(['s']);
  expect(r.vs).toEqual([0.4, 0.55, 0.7, 0.85]);
  expect(r.same).toBe(true);
  expect(r.shared).toBe(true);
});

test('the Live panel adds accents on the cues and clears them', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_sync_open', '1');
    localStorage.setItem('bgm_sync_markers', '0 1.5 1.5');
  });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const live = page.locator('.hitsync.live');
  await live.locator('.hitsync-accent-add').click({ timeout: 60000 });
  await expect(live.locator('.hitsync-accent-on')).toContainText('已加 2 個重音');
  const beats = await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings')).hitBeats);
  expect(beats[0]).toBe(0);
  expect(beats).toHaveLength(2);
  await expect.poll(() => page.evaluate(() => window.BGMEngine.comp.tracks.drums.filter((e) => e.accent).length)).toBe(6);
  await expect(page.locator('.hitsync.studio .hitsync-accent-add')).toHaveCount(0);   // Live only
  await live.locator('.hitsync-fill input').check();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings')).hitFill)).toBe(true);
  // beat 0 never gets a fill; the second cue's beat gets one unless it sits right after beat 0
  const want = beats[1] > 1 ? 4 : 0;
  await expect.poll(() => page.evaluate(() => window.BGMEngine.comp.tracks.drums.filter((e) => e.fill).length)).toBe(want);
  await live.locator('.hitsync-accent-clear').click();
  await expect(live.locator('.hitsync-fill')).toHaveCount(0);
  await expect(live.locator('.hitsync-accent-on')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings')).hitBeats)).toEqual([]);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('Studio accents add a kick and a crash on the chosen beats only', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_sync_open_studio', '1');
    localStorage.setItem('bgm_sync_markers', '0');
  });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.BGMStudio && window.BGMStudio.last, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const S = window.BGMStudio, base = { preset: 'lofi_cozy', seed: 21, bpm: 80, loopSec: 20, mood: 0.5, density: 0.55, reverb: 0.3, keyIndex: 0, drums: true, moodSeeds: [], purpose: 'general', instSwap: {}, melodyRules: null };
    const strip = (evs) => JSON.stringify(evs.filter((e) => !e.accent));
    S.generate(base); const plain = S.last.perf.events.slice(); const planKeys = Object.keys(S.last.plan).join(',');
    S.generate({ ...base, hitBeats: [] }); const emptyKeys = Object.keys(S.last.plan).join(',');
    S.generate({ ...base, hitBeats: [4, 99999] });
    const acc = S.last.perf.events.filter((e) => e.accent);
    const accEvents = JSON.stringify(S.last.perf.events), same = strip(S.last.perf.events) === strip(plain);
    S.generate({ ...base, hitBeats: [4, 99999], hitFill: false }); const fillOffSame = JSON.stringify(S.last.perf.events) === accEvents;
    S.generate({ ...base, hitBeats: [0, 4, 5, 99999], hitFill: true });
    const fills = S.last.perf.events.filter((e) => e.hitFill);
    const fillRest = JSON.stringify(S.last.perf.events.filter((e) => !e.hitFill && !e.accent));
    return { same, types: acc.map((e) => e.drumType), t: acc.map((e) => Math.round(e.tSec * 1000)),
      beatMs: Math.round(60 / S.last.plan.bpm * 1000), keysSame: planKeys === emptyKeys, fillOffSame,
      fillBeats: fills.map((e) => Math.round(e.tSec / (60 / S.last.plan.bpm) * 4) / 4), fillTypes: [...new Set(fills.map((e) => e.drumType))],
      fillRestSame: fillRest === strip(plain) };
  });
  // fill: only beat 4 gets one (beat 0 has nothing before it, beat 5 follows an accent, 99999 is past the loop)
  expect(r.fillOffSame).toBe(true);
  expect(r.fillBeats).toEqual([3, 3.25, 3.5, 3.75]);
  expect(r.fillTypes).toEqual(['snare']);
  expect(r.fillRestSame).toBe(true);
  expect(r.same).toBe(true);                       // the rest of the performance is unchanged
  expect(r.keysSame).toBe(true);                   // no hitBeats → the plan is exactly as before
  expect(r.types).toEqual(['kick', 'cymbal']);     // the beat past the loop is ignored
  expect(r.t).toEqual([4 * r.beatMs, 4 * r.beatMs]);

  const studio = page.locator('.hitsync.studio');
  await studio.locator('.hitsync-accent-add').click({ timeout: 60000 });
  await expect(studio.locator('.hitsync-accent-on')).toContainText('已加 1 個重音');
  await expect.poll(() => page.evaluate(() => window.BGMStudio.last.perf.events.filter((e) => e.accent).length)).toBe(2);
  await expect(page.locator('.hitsync.live .hitsync-accent-on')).toHaveCount(0);   // live panel closed, but the accents are shared
  await studio.locator('.hitsync-fill input').check();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings')).hitFill)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.BGMStudio.last.plan.hitFill)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.BGMStudio.last.perf.events.filter((e) => e.hitFill).length)).toBe(0);  // the only accent is on beat 0
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('the new controls have help in every language', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.bgmField, null, { timeout: 60000 });
  const missing = await page.evaluate(() => ['hitSync', 'progressionLive'].flatMap((id) => ['zh', 'en', 'ja']
    .filter((lang) => { const f = window.bgmField(id, lang); return !(f && f.t && f.what && f.how); }).map((lang) => id + ':' + lang)));
  expect(missing).toEqual([]);
  await page.locator('.hitsync.live .hitsync-head .infodot').click({ timeout: 60000 });
  await expect(page.locator('.infopop-title')).toBeVisible();
});
