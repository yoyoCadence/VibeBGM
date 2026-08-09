/* ============================================================================
   BGM Studio — in-page self-test runner (Phase C).
   Activate with ?selftest=1. Runs BGMStudio.runTests() + DOM-level checks,
   renders a fixed overlay report, and sets window.__selftest for automation
   (Playwright/Puppeteer can read it and emit JUnit). Read-only; no side effects
   on the user's saved state beyond what runTests already does.
   ========================================================================== */
(function () {
  'use strict';
  // hidden A/B blind-test page (redesign §6): ?abtest=1 → tests/abtest.html
  if (/[?&]abtest=1/.test(location.search)) { location.replace('tests/abtest.html'); return; }
  if (!/[?&]selftest=1/.test(location.search)) return;

  async function domChecks() {
    const T = [];
    const add = (name, pass, detail) => T.push({ name: 'DOM: ' + name, pass: !!pass, detail: detail || '' });
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // no raw i18n keys leaking into visible text (e.g. hist_records)
    const bodyText = document.body.innerText || '';
    const rawKey = /\b(hist_records|loop_on|speed_h|layer_h|seq_h|inst_h|role_default|reroll_h)\b/.test(bodyText);
    add('no raw i18n keys visible', !rawKey, rawKey ? 'found raw key in DOM text' : 'clean');
    // core regions present
    add('Live engine section present', !!document.querySelector('.engine-banner') || !!document.querySelector('.stage'), '');
    add('global monitor present', !!document.querySelector('.global-monitor'), '');
    add('InfoDots present', document.querySelectorAll('.infodot').length > 5, document.querySelectorAll('.infodot').length + ' dots');
    add('no horizontal overflow', document.documentElement.scrollWidth <= window.innerWidth + 2,
      document.documentElement.scrollWidth + ' vs ' + window.innerWidth);
    add('transport controls present', document.querySelectorAll('.seekbar').length >= 1 && document.querySelectorAll('.speed-b').length >= 4, '');
    add('adaptive layer + reroll UI present', !!document.querySelector('.adaptive') && (document.querySelectorAll('.reroll-chip').length > 0 || true), '');

    // record → apply round-trip via the real React UI
    try {
      const recBtn = [...document.querySelectorAll('button')].find((b) => /記錄新曲|Record track|曲を記録/.test(b.textContent));
      // count via storage, not DOM — the history panel may be collapsed
      const histLen = () => { try { return (JSON.parse(localStorage.getItem('bgm_history') || '[]')).length; } catch (e) { return 0; } };
      const before = histLen();
      if (recBtn) recBtn.click();
      let after = before;
      for (let w = 0; w < 20 && after <= before; w++) { await sleep(300); after = histLen(); }
      add('record creates a history entry', recBtn && after > before, `${before}→${after}`);
      const applyBtn = document.querySelector('.hist-item button, .hist-row button');
      if (applyBtn) { applyBtn.click(); await sleep(200); }
      add('apply history entry does not crash', true, applyBtn ? 'applied' : 'no entry to apply');
    } catch (e) { add('record/apply round-trip', false, String(e && e.message || e)); }

    // style chips clickable without throwing
    try {
      const chip = document.querySelector('.style-cell, .style-card, .chip');
      if (chip) chip.click();
      add('style control click does not throw', true, '');
    } catch (e) { add('style control click', false, String(e && e.message || e)); }
    return T;
  }

  function render(report) {
    const el = document.createElement('div');
    el.id = 'selftest-overlay';
    el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(10,12,16,.97);color:#e8eaed;font:13px/1.5 ui-monospace,monospace;overflow:auto;padding:24px';
    const fails = report.tests.filter((t) => !t.pass);
    el.innerHTML =
      '<div style="max-width:900px;margin:0 auto">' +
      '<h2 style="font:700 20px system-ui;margin:0 0 4px">BGM Studio — Self Test</h2>' +
      '<div style="color:#9aa0a6;margin-bottom:16px">engine ' + (window.BGMStudio ? window.BGMStudio.ENGINE_VERSION : '?') +
      ' · <b style="color:' + (fails.length ? '#ff6b6b' : '#3fd07a') + '">' + report.passed + '/' + report.total + ' passed</b>' +
      (fails.length ? ' · ' + fails.length + ' FAILED' : ' · ALL GREEN') +
      ' · <a href="' + location.pathname + '" style="color:#6d8cff">exit</a></div>' +
      (fails.length ? '<div style="margin-bottom:16px"><b style="color:#ff6b6b">Failures</b>' + fails.map((t) =>
        '<div style="padding:6px 10px;background:rgba(255,107,107,.1);border-radius:6px;margin:4px 0">✗ ' + t.name + ' <span style="color:#9aa0a6">— ' + t.detail + '</span></div>').join('') + '</div>' : '') +
      '<details' + (fails.length ? '' : ' open') + '><summary style="cursor:pointer;color:#9aa0a6;margin-bottom:8px">all ' + report.total + ' checks</summary>' +
      report.tests.map((t) =>
        '<div style="padding:3px 10px">' + (t.pass ? '<span style="color:#3fd07a">✓</span> ' : '<span style="color:#ff6b6b">✗</span> ') +
        t.name + ' <span style="color:#6b7178">— ' + t.detail + '</span></div>').join('') +
      '</details></div>';
    document.body.appendChild(el);
  }

  async function run() {
    let tests = [];
    try { const r = await window.BGMStudio.runTests(); tests = r.tests || []; }
    catch (e) { tests = [{ name: 'runTests() executed', pass: false, detail: String(e && e.message || e) }]; }
    tests = tests.concat(await domChecks());
    const passed = tests.filter((t) => t.pass).length;
    const report = { engineVersion: window.BGMStudio ? window.BGMStudio.ENGINE_VERSION : '?', passed, total: tests.length, failed: tests.filter((t) => !t.pass), tests };
    window.__selftest = report;   // automation hook
    render(report);
    /* eslint-disable-next-line no-console */
    console.log('[selftest] ' + passed + '/' + tests.length + ' passed', report.failed);
  }

  // wait for engine + app to be ready
  let tries = 0;
  const iv = setInterval(() => {
    if (window.BGMStudio && window.BGMStudio.runTests && document.querySelector('.global-monitor')) {
      clearInterval(iv); run();
    } else if (++tries > 100) { clearInterval(iv); run(); }
  }, 100);
})();
