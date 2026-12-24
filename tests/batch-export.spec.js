/**
 * BGM Studio — batch export of history entries. The ▤ WAV button renders the Live entries listed now
 * (filters apply, Studio entries are skipped) and downloads one ZIP of WAVs. Serve the project root first, then:
 * BASE_URL=http://localhost:8080 npx playwright test tests/batch-export.spec.js
 */
const { test, expect } = require('@playwright/test');
const fs = require('fs');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

function entry(n, ts, engine) {
  return {
    id: 'b-' + n, seq: n, ts, engine, quality: null,
    snap: {
      st: { style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 80 + n, mood: 0.5, density: 0.55,
        reverb: 0.34, drums: true, mode: 'auto', keyIndex: 0, seed: 2000 + n, loopSec: 8, sourceMix: 0, sourceShift: 0 },
      hqPreset: 'lofi_cozy', hqPurpose: 'general', mixTarget: 'streaming_preview', loudnessNorm: true, loudTarget: null,
      instSwap: {}, sectionVars: {}, melodyPreset: 'pleasant', melodyCustom: {}, melodyOn: true, mixState: {}, useRealSmp: false,
      intensity: 1, liveIntensity: 1, loop: null
    }
  };
}

/** The first loop of a WAV's 'smpl' chunk: { start, end (exclusive) } in frames, or null. */
function wavLoop(buf) {
  for (let p = 12; p + 8 <= buf.length;) {
    const id = buf.slice(p, p + 4).toString('latin1'), size = buf.readUInt32LE(p + 4);
    if (id === 'smpl' && size >= 60) return { start: buf.readUInt32LE(p + 8 + 44), end: buf.readUInt32LE(p + 8 + 48) + 1 };
    p += 8 + size + (size & 1);
  }
  return null;
}

/** The entries of a stored (uncompressed) ZIP: name and data, read from the local headers. */
function readZip(buf) {
  const out = [];
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18), nameLen = buf.readUInt16LE(p + 26), extra = buf.readUInt16LE(p + 28);
    const name = buf.slice(p + 30, p + 30 + nameLen).toString('utf8');
    const start = p + 30 + nameLen + extra;
    out.push({ name, data: buf.slice(start, start + size) });
    p = start + size;
  }
  return out;
}

test('batch export renders the listed Live and Studio entries into one ZIP of WAVs', async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const named = { ...entry(3, Date.now() - 1000, 'v1'), name: '夜雨 咖啡/廳', tags: ['boss'] };
  await page.addInitScript((items) => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify(items));
  }, [named, entry(2, Date.now() - 2000, 'pro'), entry(1, Date.now() - 3000, 'v1')]);
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  await expect(page.locator('.hist-row')).toHaveCount(3, { timeout: 60000 });

  const btn = page.locator('.hist-batch');
  await expect(btn).toHaveText('▤ WAV × 3');                 // Live and Studio entries

  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), btn.click()]);
  expect(download.suggestedFilename()).toMatch(/^BGM_batch_\d{4}-\d{2}-\d{2}\.zip$/);
  const zip = readZip(fs.readFileSync(await download.path()));
  expect(zip).toHaveLength(3);
  expect(zip[0].name).toBe('003_夜雨_咖啡_廳_83bpm.wav');      // list order; the name is made file-safe
  expect(zip[1].name).toMatch(/^002_.+_82bpm\.wav$/);        // the Studio entry
  expect(zip[2].name).toMatch(/^001_.+_81bpm\.wav$/);
  // the Studio WAV loops over the whole file (its render is already a seamless loop)
  const studioLoop = wavLoop(zip[1].data);
  expect(studioLoop.start).toBe(0);
  expect(studioLoop.end).toBe((zip[1].data.length - 44 - 68) / 4);
  for (const f of [zip[0], zip[2]]) {
    expect(f.data.slice(0, 4).toString()).toBe('RIFF');
    expect(f.data.slice(8, 12).toString()).toBe('WAVE');
    expect(f.data.length).toBeGreaterThan(44 + 2 * 44100 * 4);   // at least 2 s of 16-bit stereo audio
    // loop points: from the first note (10 ms in) for one loop, ending before the reverb tail
    const loop = wavLoop(f.data);
    expect(loop).not.toBeNull();
    expect(loop.start).toBe(441);
    expect(f.data.readUInt32LE(4)).toBe(f.data.length - 8);          // RIFF size covers the smpl chunk
    const frames = (f.data.length - 44 - 68) / 4;
    expect(frames - loop.end).toBeGreaterThan(1.4 * 44100);          // the 1.5 s tail is outside the loop
  }
  await expect(btn).toHaveText('▤ WAV × 3');                 // back to idle
  await expect(page.locator('.toast')).toContainText('已匯出 3 首 WAV');

  // a single Live WAV export carries the same loop points, scaled by the speed
  const single = await page.evaluate(async () => {
    const eng = Object.create(window.BGMEngine);
    eng.rate = 2;
    const comp = eng.generate({ style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 90, mood: 0.5,
      density: 0.55, reverb: 0.3, drums: true, mode: 'auto', keyIndex: 0, seed: 9, loopSec: 8, sourceMix: 0, sourceShift: 0 });
    const loop = window.BGMRender.readWavLoop(await (await eng.exportWav()).arrayBuffer());
    return { loop, expectEnd: 441 + Math.round(comp.loopSec / 2 * 44100) };
  });
  expect(single.loop.start).toBe(441);
  expect(Math.abs(single.loop.end - single.expectEnd)).toBeLessThanOrEqual(1);

  // filters apply: only the tagged entry
  await page.locator('.hist-search').fill('#boss');
  await expect(btn).toHaveText('▤ WAV × 1');
  // nothing listed → disabled
  await page.locator('.hist-search').fill('nothing like this');
  await expect(btn).toBeDisabled();
  expect(errors, errors.join('\n')).toHaveLength(0);
});

test('a Studio entry in the batch is the same file as applying it and exporting from Studio', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const studio = entry(5, Date.now() - 1000, 'pro');
  // settings that change the audio: mix, intensity, tone, tempo speed, a section reroll and a loop region
  Object.assign(studio.snap, {
    mixState: { LeadBus: { gain: 0.6 }, FXBus: { mute: true } }, intensity: 0.8,
    tone: { brightness: 0.75, warmth: 0.3, space: 0.2 }, sectionVars: { A: 1 }, loop: { startBar: 1, endBar: 3 },
    speed: { liveRate: 1, liveSpMode: 'tempo', hqRate: 1.25, hqSpMode: 'tempo' }
  });
  // a different song is loaded first, so the batch must not lean on what is in Studio now
  const other = entry(4, Date.now() - 2000, 'pro');
  other.snap.st.bpm = 120; other.snap.st.seed = 77;
  await page.addInitScript((items) => {
    localStorage.setItem('bgm_lang', 'zh');
    localStorage.setItem('bgm_hist_open', '1');
    localStorage.setItem('bgm_history', JSON.stringify(items));
  }, [studio, other]);
  await page.goto(BASE_URL + '/', { waitUntil: 'load' });
  const rows = page.locator('.hist-row');
  await expect(rows).toHaveCount(2, { timeout: 60000 });

  // load the other song, then batch-export only the Studio entry under test
  await rows.nth(1).locator('.hist-head, .hist-label').first().click();
  await rows.nth(1).locator('.btn-apply').click();
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => ({ bpm: window.BGMStudio.last.plan.bpm, rate: window.BGMStudio.rate }));
  await page.locator('.hist-search').fill('2005');   // its seed
  const btn = page.locator('.hist-batch');
  await expect(btn).toHaveText('▤ WAV × 1');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), btn.click()]);
  const zip = readZip(fs.readFileSync(await download.path()));
  expect(zip).toHaveLength(1);
  // what was loaded in Studio is untouched
  expect(await page.evaluate(() => ({ bpm: window.BGMStudio.last.plan.bpm, rate: window.BGMStudio.rate }))).toEqual(before);

  // apply the entry and export from Studio: the same WAV. Offline rendering is not bit-exact from one run to the
  // next (two Studio exports of one song differ by up to a few dozen 16-bit steps), so the samples are compared
  // within that; a wrong setting (mix, tone, intensity, speed, reroll) changes them by thousands.
  await page.locator('.hist-search').fill('');
  await rows.nth(0).locator('.hist-head, .hist-label').first().click();
  await rows.nth(0).locator('.btn-apply').click();
  await page.waitForTimeout(800);
  const single = await page.evaluate(async () => Array.from(new Uint8Array(await (await window.BGMStudio.exportWav()).arrayBuffer())));
  const batchWav = zip[0].data;
  const one = Buffer.from(single);
  expect(batchWav.length).toBe(one.length);
  expect(batchWav.slice(0, 44).equals(one.slice(0, 44))).toBe(true);           // same format and length
  expect(wavLoop(batchWav)).toEqual(wavLoop(one));                              // same loop points
  let maxDiff = 0, sumDiff = 0, peak = 0;
  const end = 44 + (one.length - 44 - 68);
  for (let i = 44; i < end; i += 2) {
    const a = one.readInt16LE(i), d = Math.abs(a - batchWav.readInt16LE(i));
    if (d > maxDiff) maxDiff = d;
    sumDiff += d; peak = Math.max(peak, Math.abs(a));
  }
  expect(peak).toBeGreaterThan(3000);                                           // there is music to compare
  expect(maxDiff).toBeLessThanOrEqual(64);
  expect(sumDiff / ((end - 44) / 2)).toBeLessThan(1);
  // the loop region (bars 2–3 at 1.25× speed) is in the file
  const loop = wavLoop(batchWav);
  expect(loop.start).toBeGreaterThan(0);
  expect(errors, errors.join('\n')).toHaveLength(0);
});
