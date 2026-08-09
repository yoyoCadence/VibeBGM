/**
 * BGM Studio — Playwright self-test spec.
 * Loads index.html?selftest=1 in a headless browser, waits for window.__selftest,
 * and asserts all checks pass. Emit JUnit with:  npx playwright test --reporter=junit
 *
 * Setup (in your dev repo):
 *   npm i -D @playwright/test && npx playwright install chromium
 *   npx playwright test tests/selftest.spec.js
 *
 * Serve the project root first (selftest needs same-origin fetch of manifests):
 *   npx serve .    # or: python3 -m http.server 8080
 * then set BASE_URL, e.g.  BASE_URL=http://localhost:8080 npx playwright test
 *
 * The run renders 12 styles offline and takes minutes, not seconds (~260s on a
 * fast dev machine, longer on 2-core CI runners). Override the ceiling with
 * SELFTEST_TIMEOUT_MS if a slower machine still hits it.
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';
const WAIT_MS = parseInt(process.env.SELFTEST_TIMEOUT_MS || '900000', 10);

test('BGM Studio self-test: all checks pass', async ({ page }) => {
  test.setTimeout(WAIT_MS + 60000);

  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  await page.goto(BASE_URL + '/index.html?selftest=1', { waitUntil: 'load' });

  // wait until the self-test runner publishes its report, with a heartbeat so a
  // slow run is distinguishable from a hung one in CI logs
  const t0 = Date.now();
  const beat = setInterval(() => {
    console.log(`[selftest] running… ${Math.round((Date.now() - t0) / 1000)}s elapsed`);
  }, 30000);
  try {
    await page.waitForFunction(() => !!window.__selftest, null, { timeout: WAIT_MS });
  } finally {
    clearInterval(beat);
  }
  console.log(`[selftest] report published after ${Math.round((Date.now() - t0) / 1000)}s`);

  const report = await page.evaluate(() => window.__selftest);
  console.log(`[selftest] engine ${report.engineVersion}: ${report.passed}/${report.total}`);
  if (report.failed.length) {
    console.log('FAILURES:\n' + report.failed.map((f) => '  ✗ ' + f.name + ' — ' + f.detail).join('\n'));
  }

  expect(report.failed, JSON.stringify(report.failed, null, 2)).toHaveLength(0);
  expect(report.passed).toBe(report.total);
  expect(consoleErrors, consoleErrors.join('\n')).toHaveLength(0);
});
