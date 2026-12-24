/**
 * BGM Studio — manual chord progression for the Live engine (tasks.md P5, first part).
 * Serve the project root first, then: BASE_URL=http://localhost:8080 npx playwright test tests/progression.spec.js
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

test('the parser reads numerals and digits and the engine follows the progression', async ({ page }) => {
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMProgression && !!window.BGMEngine, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const P = window.BGMProgression.parse;
    const base = { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80, mood: 0.5, density: 0.55,
      reverb: 0.3, drums: true, mode: 'major', keyIndex: 0, seed: 77, loopSec: 16, sourceMix: 0, sourceShift: 0 };
    const eng = Object.create(window.BGMEngine);
    // the lowest chord note in each bar, as a MIDI number (chords are stacked thirds on the degree, so this is the root)
    const midi = (f) => Math.round(69 + 12 * Math.log2(f / 440));
    const roots = (comp) => Array.from({ length: comp.bars }, (_, bar) => {
      const notes = comp.tracks.chord.filter((e) => e.t >= bar * comp.barSec - 0.02 && e.t < (bar + 1) * comp.barSec - 0.02);
      return notes.length ? Math.min(...notes.map((e) => midi(e.f))) : null;
    });
    const a = eng.generate({ ...base, progression: 'I IV' });
    const ra = roots(a);
    const b = eng.generate({ ...base, progression: '1 4' });
    const c = eng.generate({ ...base, progression: 'I x' });   // unreadable → the style's own
    const d = eng.generate({ ...base });
    return {
      parse: [P('I V vi IV'), P('ii7-V7-I'), P('1 5 6 4 x VIII'), P('')],
      ra, rb: roots(b), rc: roots(c), rd: roots(d)
    };
  });
  expect(r.parse[0].chords.map((c) => c.d)).toEqual([0, 4, 5, 3]);
  expect(r.parse[1].chords).toEqual([{ d: 1, s: true }, { d: 4, s: true }, { d: 0, s: false }]);
  expect(r.parse[2].bad).toEqual(['x', 'VIII']);
  expect(r.parse[3].chords).toEqual([]);
  expect(r.ra).toEqual(r.rb);                                       // numerals and digits mean the same
  expect(r.rc).toEqual(r.rd);                                       // a bad progression is ignored
  // I IV alternates two roots a perfect fourth apart (C major: C and F)
  const distinct = [...new Set(r.ra.filter((x) => x != null))];
  expect(distinct).toHaveLength(2);
  expect(Math.abs(distinct[0] - distinct[1]) % 12).toBe(5);
});

test('the Live field saves a progression, reports bad tokens and is kept in history and share links', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('bgm_lang', 'zh'); });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const field = page.locator('.prog-input');
  await expect(field).toHaveCount(1, { timeout: 60000 });        // Live only, not in the shared Studio controls
  await field.fill('I V oops');
  await expect(page.locator('.prog-bad')).toContainText('oops');
  await field.press('Enter');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings') || '{}').progression || '')).toBe('');
  await field.fill('  vi   IV I V ');
  await field.press('Enter');
  await expect(page.locator('.prog-ctl .ctl-val')).toHaveText('4 小節');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings') || '{}').progression)).toBe('vi IV I V');
  await expect.poll(() => page.evaluate(() => window.BGMEngine.settings && window.BGMEngine.settings.progression)).toBe('vi IV I V');
  // a share link keeps it; a too-long one is dropped
  const kept = await page.evaluate(() => {
    const S = window.BGMShare;
    const snap = { st: { seed: 5, progression: 'vi IV I V' } };
    return [S.decode(S.encode({ engine: 'v1', snap })).snap.st.progression,
      S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 5, progression: 'I '.repeat(50) } } })).snap.st.progression];
  });
  expect(kept).toEqual(['vi IV I V', undefined]);
  // Esc throws an edit away; an empty field goes back to the style
  await field.fill('I I I');
  await field.press('Escape');
  await expect(field).toHaveValue('vi IV I V');
  await field.fill('');
  await field.press('Enter');
  await expect(page.locator('.prog-ctl .ctl-val')).toHaveText('風格預設');
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('Studio takes a custom progression from the melody panel', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hqmelodyon', '1');
    localStorage.setItem('bgm_hqmelody', 'pleasant');
    localStorage.setItem('bgm_hqmelodyc', JSON.stringify({ progressionPreset: '__custom', progressionText: 'IV I' }));
  });
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const degs = () => page.evaluate(() => window.BGMStudio.last && window.BGMStudio.last.plan.prog.map((c) => c.d));
  await expect.poll(degs, { timeout: 60000 }).toEqual([3, 0]);       // saved custom text is used on load

  await page.locator('.melody-adv-toggle').click();
  await expect(page.locator('.mel-sel')).toHaveValue('__custom');
  const box = page.locator('.mel-prog-text');
  await box.fill('vi IV I V');
  await box.press('Enter');
  await expect.poll(degs).toEqual([5, 3, 0, 4]);
  // a bad token is shown and nothing custom is applied (the style's progression is used)
  await box.fill('vi nope');
  await box.press('Enter');
  await expect(page.locator('.mel-prog-custom .prog-bad')).toContainText('nope');
  await expect.poll(degs).not.toEqual([5, 3]);
  // back to a named preset
  await page.locator('.mel-sel').selectOption('axis');
  await expect.poll(degs).toEqual([0, 4, 5, 3]);
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('Live modes use their own scale, reach the panel, and bad modes are dropped from share links', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('bgm_lang', 'zh'));
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.BGMEngine && !!window.BGMShare && !!window.BGM_MODES, null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const base = { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80, mood: 0.5, density: 0.55,
      reverb: 0.3, drums: true, keyIndex: 0, seed: 77, loopSec: 16, sourceMix: 0, sourceShift: 0 };
    const pcs = (mode) => {
      const comp = Object.create(window.BGMEngine).generate({ ...base, mode });
      const set = new Set();
      ['pad', 'chord', 'lead'].forEach((k) => comp.tracks[k].forEach((e) => set.add(((Math.round(69 + 12 * Math.log2(e.f / 440)) % 12) + 12) % 12)));
      return [...set].sort((a, b) => a - b);
    };
    const S = window.BGMShare;
    const mode = (m) => (S.decode(S.encode({ engine: 'v1', snap: { st: { seed: 1, mode: m } } })) || { snap: { st: {} } }).snap.st.mode;
    return { modes: window.BGM_MODES, lydian: pcs('lydian'), phrygian: pcs('phrygian'), mixolydian: pcs('mixolydian'), keep: mode('lydian'), drop: mode('locrian-ish') };
  });
  expect(r.modes).toEqual(['dorian', 'mixolydian', 'lydian', 'phrygian']);
  expect(r.lydian).toEqual([0, 2, 4, 6, 7, 9, 11]);
  expect(r.phrygian).toEqual([0, 1, 3, 5, 7, 8, 10]);
  expect(r.mixolydian).toEqual([0, 2, 4, 5, 7, 9, 10]);
  expect(r.keep).toBe('lydian');
  expect(r.drop).toBeUndefined();

  // the preset alone does not pick lydian, so a lydian plan below comes from the menu
  const presetScale = await page.evaluate(() => window.BGMStudio.generate({ preset: 'lofi_cozy', seed: 3, bpm: 80, loopSec: 12, keyIndex: 0 }).plan.scaleName);
  expect(presetScale).not.toBe('lydian');
  const sel = page.locator('.mode-sel').first();
  await sel.selectOption('lydian', { timeout: 60000 });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings')).mode)).toBe('lydian');
  await expect(page.locator('.ctl-val', { hasText: 'Lydian' }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.BGMStudio.last && window.BGMStudio.last.plan.scaleName), { timeout: 60000 }).toBe('lydian');   // Studio follows
  await sel.selectOption('');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('bgm_settings')).mode)).toBe('auto');
  await expect.poll(() => page.evaluate(() => window.BGMStudio.last.plan.scaleName)).not.toBe('lydian');
  expect(errors, errors.join('\n')).toHaveLength(0);
});
