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
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';

test('BGM Studio self-test: all checks pass', async ({ page }) => {
  test.setTimeout(180000); // runTests renders many styles offline; allow time

  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

  await page.goto(BASE_URL + '/index.html?selftest=1', { waitUntil: 'load' });

  // wait until the self-test runner publishes its report
  await page.waitForFunction(() => !!window.__selftest, null, { timeout: 170000 });

  const report = await page.evaluate(() => window.__selftest);
  console.log(`[selftest] engine ${report.engineVersion}: ${report.passed}/${report.total}`);
  if (report.failed.length) {
    console.log('FAILURES:\n' + report.failed.map((f) => '  ✗ ' + f.name + ' — ' + f.detail).join('\n'));
  }

  expect(report.failed, JSON.stringify(report.failed, null, 2)).toHaveLength(0);
  expect(report.passed).toBe(report.total);
  expect(consoleErrors, consoleErrors.join('\n')).toHaveLength(0);
});
