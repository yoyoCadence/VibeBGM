/* ============================================================================
   BGM Studio — VizPanel (shared visualization shell, React)
   Engine-specific defaults & groups, but one component + one state model.
   Canvas modes draw via BGMViz.renderers; quality_dashboard & reference_compare
   are DOM. RAF runs only for live/playhead modes (heavy modes draw once).
   window.VizPanel
   ========================================================================== */
(function () {
  const { useState, useRef, useEffect, useCallback } = React;
  const GROUP_ORDER = { live: ['basic', 'rhythm', 'remix'], studio: ['basic_monitor', 'overview', 'composition', 'mix', 'delivery', 'reference'] };

  function cssVar(n, f) { const v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v || f; }

  // ---------- DOM modes ----------
  function QualityDashboard({ S, t }) {
    const aq = S.audioQA, mq = S.musicQA;
    if (!aq && !mq) return <div className="viz-fallback">{t('viz_no_quality')}</div>;
    const warns = (S.warnings || []).slice().sort((a, b) => ({ danger: 0, warning: 1, info: 2 }[a.level] - { danger: 0, warning: 1, info: 2 }[b.level]));
    const Badge = ({ ok }) => <span className={'viz-badge ' + (ok ? 'ok' : 'no')}>{ok ? 'PASS' : 'CHECK'}</span>;
    return (
      <div className="viz-dash">
        {mq && <div className="viz-dash-col">
          <div className="viz-dash-h">{t('mq_h')} <Badge ok={mq.pass} /></div>
          <div className="viz-kv"><span>{t('q_commercial_s')}</span><b>{mq.commercialReadinessScore}</b></div>
          <div className="viz-kv"><span>Motif</span><b>{mq.motifScore}</b></div>
          <div className="viz-kv"><span>Contrast</span><b>{mq.sectionContrastScore}</b></div>
          <div className="viz-kv"><span>Groove</span><b>{mq.grooveScore}</b></div>
          <div className="viz-kv"><span>Loop</span><b>{mq.loopMusicalityScore}</b></div>
          <div className="viz-kv"><span>Bass mud</span><b>{mq.bassMudRisk}</b></div>
        </div>}
        {aq && <div className="viz-dash-col">
          <div className="viz-dash-h">{t('aq_h')} <Badge ok={aq.pass} /></div>
          <div className="viz-kv"><span>Peak dBFS</span><b>{aq.peakDbfs}</b></div>
          <div className="viz-kv"><span>RMS dBFS</span><b>{aq.rmsDbfs}</b></div>
          <div className="viz-kv"><span>Clipping</span><b className={aq.clippingSamples ? 'bad' : ''}>{aq.clippingSamples}</b></div>
          <div className="viz-kv"><span>Loop seam</span><b>{aq.loopSeamScore}</b></div>
          <div className="viz-kv"><span>LUFS</span><b>{aq.lufs}</b></div>
          {aq.lra != null && <div className="viz-kv"><span>LRA</span><b>{aq.lra} LU</b></div>}
          <div className="viz-kv"><span>True peak</span><b className={aq.truePeakDbfs > -1 ? 'bad' : ''}>{aq.truePeakDbfs}</b></div>
          <div className="viz-kv"><span>DC offset</span><b>{aq.dcOffset}</b></div>
          <div className="viz-kv"><span>Duration</span><b>{aq.durationSec}s</b></div>
        </div>}
        {warns.length > 0 && <div className="viz-warns">{warns.map((w, i) => <div key={i} className={'viz-warn ' + w.level}>{w.level === 'danger' ? '●' : w.level === 'warning' ? '▲' : 'ℹ'} {w.message}</div>)}</div>}
        {!S.hasRender && <div className="viz-note">{t('viz_render_hint')}</div>}
      </div>
    );
  }

  function ReferenceCompare({ S, t }) {
    const r = S.referenceProfile;
    if (!r) return <div className="viz-fallback">{t('viz_no_ref')}</div>;
    const rows = [['BPM', r.bpmMatch], [t('ref_energy'), r.energyCurveMatch], [t('ref_spectral'), r.spectralBalanceMatch], [t('ref_density'), r.densityCurveMatch], [t('ref_width'), r.stereoWidthMatch]];
    return (
      <div className="viz-ref">
        <div className="viz-ref-head">{S.referenceName} <span>{r.refBpm}→{r.genBpm} BPM</span></div>
        {rows.map((row, i) => <div key={i} className="viz-ref-row"><span>{row[0]}</span><span className="viz-ref-bar"><span style={{ width: (row[1] * 100) + '%' }} /></span><b>{row[1]}</b></div>)}
        <div className="viz-ref-overall">{t('viz_overall')} <b>{r.overallReferenceSimilarity}</b></div>
        <div className="viz-note">{t('viz_ref_privacy')}</div>
      </div>
    );
  }

  const DOM_MODES = { quality_dashboard: QualityDashboard, reference_compare: ReferenceCompare };

  // ---------- canvas host ----------
  // health states that block meaningful rendering (show overlay instead of canvas)
  const BLOCKING = { idle: 1, no_signal: 1, missing_data: 1, unsupported: 1, audio_suspended: 1, wrong_source: 1 };
  const HEALTH_ICON = { idle: '⏸', no_signal: '○', missing_data: '∅', unsupported: '⊘', audio_suspended: '▸', wrong_source: '⇄', too_quiet: '▪' };
  function VizHealthOverlay({ h, t }) {
    return (
      <div className={'viz-health ' + h.status}>
        <div className="vh-icon">{HEALTH_ICON[h.status] || 'ℹ'}</div>
        <div className="vh-reason">{h.reason}</div>
        {h.hints && h.hints.length > 0 && <ul className="vh-hints">{h.hints.slice(0, 2).map((x, i) => <li key={i}>{x}</li>)}</ul>}
        {h.sourceEngine && h.sourceEngine !== 'none' && <div className="vh-src">{t('vh_monitoring')}: {h.sourceEngine === 'live' ? 'Live' : 'Studio'}</div>}
      </div>
    );
  }

  function VizCanvas({ mode, engine, getState, t }) {
    const ref = useRef(null), store = useRef({}), raf = useRef(0);
    useEffect(() => { store.current = {}; }, [mode]);
    useEffect(() => {
      const cv = ref.current; if (!cv) return; const ctx = cv.getContext('2d');
      const renderer = window.BGMViz.renderers[mode]; if (!renderer) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      function size() { const r = cv.getBoundingClientRect(); cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr); }
      size();
      const env = { acc: cssVar('--acc', '#00e5a0'), muted: cssVar('--muted', '#8a90a8'), text: cssVar('--text', '#eef0f7'), t, store: store.current, now: 0 };
      function draw() {
        env.acc = cssVar('--acc', '#00e5a0'); env.muted = cssVar('--muted', '#8a90a8'); env.text = cssVar('--text', '#eef0f7'); env.now = performance.now();
        const S = getState(); ctx.save(); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr);
        try { renderer(ctx, cv.width / dpr, cv.height / dpr, S, env); } catch (e) { env.muted && (ctx.fillStyle = env.muted, ctx.fillText('viz error', 8, 16)); }
        ctx.restore();
      }
      const animated = renderer.live || renderer.playhead;
      function loop() { draw(); raf.current = requestAnimationFrame(loop); }
      const onResize = () => { size(); draw(); };
      window.addEventListener('resize', onResize);
      if (animated) loop(); else { size(); draw(); }   // heavy/static: one shot
      return () => { cancelAnimationFrame(raf.current); window.removeEventListener('resize', onResize); };
    }, [mode, engine, getState, t]);
    return <canvas ref={ref} className="viz-canvas" />;
  }

  // ---------- panel ----------
  function VizPanel({ engine, extra, t, lang }) {
    const avail = { remix: !!(extra && extra.remix), referenceProfile: !!(extra && extra.ref && extra.ref.report) };
    const modes = window.BGMViz.modesFor(engine, avail);
    const lsKey = 'bgm_viz_mode_' + engine;
    const [mode, setMode] = useState(() => {
      const saved = localStorage.getItem(lsKey);
      if (saved && modes.some((m) => m.id === saved)) return saved;
      const def = modes.find((m) => m.defaultFor && m.defaultFor.indexOf(engine) >= 0);
      return def ? def.id : modes[0].id;
    });
    useEffect(() => { if (!modes.some((m) => m.id === mode)) { setMode(modes[0].id); } }, [avail.remix, avail.referenceProfile]);
    useEffect(() => { localStorage.setItem(lsKey, mode); }, [mode]);

    const getState = useCallback(() => window.BGMViz.buildState(engine, extra), [engine, extra]);
    const [health, setHealth] = useState(null);
    useEffect(() => {
      let stop = false;
      function poll() { if (stop) return; try { setHealth(window.BGMViz.health(engine, mode, getState())); } catch (e) {} }
      poll(); const iv = setInterval(poll, 300);
      return () => { stop = true; clearInterval(iv); };
    }, [engine, mode, getState]);
    const groups = GROUP_ORDER[engine].filter((g) => modes.some((m) => m.group === g));
    const cur = modes.find((m) => m.id === mode) || modes[0];
    const DomComp = DOM_MODES[mode];
    const blocked = health && BLOCKING[health.status];

    return (
      <div className={'viz-panel ' + engine}>
        <div className="viz-tabs">
          {groups.map((g) => (
            <div key={g} className="viz-group">
              <span className="viz-group-lbl">{t('vg_' + g)}</span>
              <div className="viz-group-modes">
                {modes.filter((m) => m.group === g).map((m) => (
                  <button key={m.id} className={'viz-mode' + (m.id === mode ? ' on' : '') + (m.heavy ? ' heavy' : '')} onClick={() => setMode(m.id)} title={t('vm_' + m.id)}>
                    {t('vm_' + m.id)}{m.heavy ? ' ⚡' : ''}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="viz-stage">
          {blocked ? <VizHealthOverlay h={health} t={t} />
            : DomComp ? <DomComp S={getState()} t={t} />
            : <VizCanvas mode={mode} engine={engine} getState={getState} t={t} />}
          {!blocked && health && health.status === 'too_quiet' && <div className="viz-health-chip">{health.reason}</div>}
        </div>
        <div className="viz-cap-row"><span className="viz-cap-mode">{t('vm_' + cur.id)}</span><span className="viz-cap-desc">{t('vmd_' + cur.id)}</span></div>
      </div>
    );
  }

  window.VizPanel = VizPanel;

  // ---------- Global Now Playing Monitor ----------
  // Watches the ACTIVE source via BGM_ACTIVE.analyser. Engine-banner styling.
  // Three layouts: dock (in-flow) · pin (sticky top) · float (drag + resize,
  // whole monitor scales proportionally). Idle = living "breathing" waveform.
  const GM_MODES = ['spectrum_bars', 'energy_pulse', 'mini_waveform', 'basic_meter'];
  const GM_BASE_W = 380, GM_MIN_SCALE = 0.72, GM_MAX_SCALE = 2.0;
  function GlobalMonitor({ t, idleStyle, lastEngine, controls, undoRedo }) {
    const ur = undoRedo;
    const idleMode = 'idle_' + (idleStyle || localStorage.getItem('bgm_idle_style') || 'breath');
    const [open, setOpen] = useState(() => localStorage.getItem('bgm_gm_open') !== '0');
    const [mode, setMode] = useState(() => localStorage.getItem('bgm_gm_mode') || 'spectrum_bars');
    const [layout, setLayout] = useState(() => localStorage.getItem('bgm_gm_layout') || 'dock');
    const [pos, setPos] = useState(() => { try { return JSON.parse(localStorage.getItem('bgm_gm_pos')) || { x: 80, y: 80 }; } catch (e) { return { x: 80, y: 80 }; } });
    const [scale, setScale] = useState(() => parseFloat(localStorage.getItem('bgm_gm_scale')) || 1);
    const [tick, setTick] = useState(0);
    const drag = useRef(null);
    useEffect(() => { localStorage.setItem('bgm_gm_open', open ? '1' : '0'); }, [open]);
    useEffect(() => { localStorage.setItem('bgm_gm_mode', mode); }, [mode]);
    useEffect(() => { localStorage.setItem('bgm_gm_layout', layout); }, [layout]);
    useEffect(() => { localStorage.setItem('bgm_gm_pos', JSON.stringify(pos)); }, [pos]);
    useEffect(() => { localStorage.setItem('bgm_gm_scale', String(scale)); }, [scale]);
    useEffect(() => { const iv = setInterval(() => setTick((x) => x + 1), 400); return () => clearInterval(iv); }, []);

    const active = (window.BGM_ACTIVE || {}).engine || 'none';
    const getState = useCallback(() => {
      const an = (window.BGM_ACTIVE || {}).analyser;
      const base = { engineType: 'live', isPlaying: !!an, activeEngine: active };
      if (an) Object.assign(base, window.BGMViz.providers.realtime(an));
      if (active === 'live' && window.BGMEngine) { base.bpm = (window.BGMEngine.comp || {}).bpm; }
      return base;
    }, [active, tick]);
    const noSource = active === 'none';

    // ----- floating drag (header) -----
    const onDragStart = (e) => {
      if (layout !== 'float') return;
      const ev = e.touches ? e.touches[0] : e;
      drag.current = { dx: ev.clientX - pos.x, dy: ev.clientY - pos.y };
      const move = (m) => { const mm = m.touches ? m.touches[0] : m; const w = GM_BASE_W * scale;
        setPos({ x: Math.max(4, Math.min(window.innerWidth - 60, mm.clientX - drag.current.dx)), y: Math.max(4, Math.min(window.innerHeight - 40, mm.clientY - drag.current.dy)) }); };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };
    // ----- floating resize (corner) -----
    const onResizeStart = (e) => {
      e.stopPropagation(); e.preventDefault();
      const ev = e.touches ? e.touches[0] : e; const startX = ev.clientX, startW = GM_BASE_W * scale;
      const move = (m) => { const mm = m.touches ? m.touches[0] : m; const w = startW + (mm.clientX - startX);
        setScale(Math.max(GM_MIN_SCALE, Math.min(GM_MAX_SCALE, w / GM_BASE_W))); };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };

    const floating = layout === 'float';
    // ----- contextual transport: controls whichever engine is actually playing, else last-used -----
    const c = controls || {};
    const ctlEngine = (c.studio && c.studio.playing) ? 'studio'
      : (c.live && c.live.playing) ? 'live'
      : (lastEngine || 'live');
    const renderControls = () => {
      if (ctlEngine === 'studio' && c.studio) {
        const s = c.studio; const busy = s.busy;
        const playLabel = busy === 'render' ? ('◼ ' + t('st_cancel'))
          : s.stale ? ('↻ ' + t('regenerate'))
          : s.playing ? ('◼ ' + t('stop')) : '▶ HQ';
        return (
          <div className="gm-ctl studio" onPointerDown={(e) => e.stopPropagation()}>
            {s.playing && s.onSeek && <SeekBar pos={s.pos || 0} durationSec={s.durationSec || 0} onSeek={s.onSeek} compact />}
            <div className="gm-cbtns">
            <button className={'gm-c primary' + (s.playing ? ' on' : '') + (s.stale ? ' stale' : '')} onClick={s.onPlay}>{playLabel}</button>
            <button className="gm-c" onClick={s.onRecord} disabled={!!busy} title={t('record_btn')}>●</button>
            <button className="gm-c" onClick={s.onWav} disabled={!!busy}>{busy === 'wav' ? '…' : '⤓'} WAV</button>
            <button className="gm-c" onClick={s.onStems} disabled={!!busy}>{busy === 'stems' ? '…' : '⤓'} {t('hq_stems')}</button>
            <button className="gm-c" onClick={s.onJson} disabled={!!busy}>{busy === 'json' ? '…' : '⤓'} JSON</button>
            <button className="gm-c" onClick={s.onMp3} disabled={!!busy || !s.mp3Ready}>{busy === 'mp3' ? '…' : '⤓'} MP3</button>
            <button className="gm-c" onClick={s.onTests} disabled={!!busy}>{busy === 'tests' ? '…' : '✓'} {t('hq_tests')}</button>
            <button className={'gm-c' + (s.autoRender ? ' on' : '')} onClick={s.onAuto} title={t('auto_render')}>⟳ {t('auto_render')}</button>
            </div>
          </div>
        );
      }
      if (c.live) {
        const l = c.live;
        return (
          <div className="gm-ctl live" onPointerDown={(e) => e.stopPropagation()}>
            {l.playing && l.onSeek && <SeekBar pos={l.pos || 0} durationSec={l.durationSec || 0} onSeek={l.onSeek} compact />}
            <div className="gm-cbtns">
            <button className="gm-c" onClick={l.onRecord} title={t('record_btn')}>● {t('record_btn')}</button>
            <button className={'gm-c primary' + (l.playing ? ' on' : '')} onClick={l.onPlay}>{l.playing ? '◼ ' + t('stop') : '▶ ' + t('play')}</button>
            <button className={'gm-c' + (l.looping ? ' on' : '')} onClick={l.onLoop}>⟳ {l.looping ? t('loop_on') : t('loop_off')}</button>
            </div>
          </div>
        );
      }
      return null;
    };
    const wrapStyle = floating
      ? { position: 'fixed', left: pos.x, top: pos.y, width: GM_BASE_W, transform: 'scale(' + scale + ')', transformOrigin: 'top left', zIndex: 60 }
      : {};
    const cycleLayout = () => setLayout((l) => l === 'dock' ? 'pin' : l === 'pin' ? 'float' : 'dock');
    const layoutIcon = { dock: '▭', pin: '📌', float: '⤢' }[layout];

    return (
      <div className={'global-monitor engine-banner gm ' + layout + (open ? '' : ' closed')} style={wrapStyle}>
        <div className="gm-head" onPointerDown={onDragStart} style={{ cursor: floating ? 'grab' : 'default' }}>
          <span className="eb-mark gm-mark">{noSource ? '◍' : '◉'}</span>
          <div className="eb-text">
            <div className="eb-name gm-name">{t('gm_title')}
              <span className={'gm-src ' + active}>{noSource ? t('gm_none') : (t('gm_monitoring') + ': ' + (active === 'live' ? 'Live' : 'Studio'))}</span>
            </div>
            {open && <div className="gm-modes">
              {GM_MODES.map((id) => <button key={id} className={'gm-mode' + (id === mode ? ' on' : '')} onClick={(e) => { e.stopPropagation(); setMode(id); }}>{t('vm_' + id)}</button>)}
            </div>}
          </div>
          <div className="gm-head-btns" onPointerDown={(e) => e.stopPropagation()}>
            {ur && <button className="gm-btn" onClick={ur.onUndo} disabled={!ur.canUndo} title={t('undo') + ' (Ctrl/⌘+Z)'}>↶</button>}
            {ur && <button className="gm-btn" onClick={ur.onRedo} disabled={!ur.canRedo} title={t('redo') + ' (Ctrl/⌘+⇧+Z)'}>↷</button>}
            <button className="gm-btn" onClick={cycleLayout} title={t('gm_layout_' + layout)}>{layoutIcon}</button>
            <button className="gm-btn" onClick={() => setOpen((v) => !v)} title="collapse">{open ? '▾' : '▸'}</button>
          </div>
        </div>
        {renderControls()}
        {open && (
          <div className="gm-stage">
            {noSource
              ? <React.Fragment><VizCanvas mode={idleMode} engine="global" getState={getState} t={t} /><div className="gm-idle-note">{t('gm_none')} · {t('vh_press_play')}</div></React.Fragment>
              : <VizCanvas mode={mode} engine="global" getState={getState} t={t} />}
          </div>
        )}
        {floating && open && <div className="gm-resize" onPointerDown={onResizeStart} title="resize" />}
      </div>
    );
  }
  window.GlobalMonitor = GlobalMonitor;
})();
