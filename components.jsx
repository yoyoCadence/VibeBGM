/* BGM Studio — UI components (React). Exported to window for app.jsx. */
const { useState, useRef, useEffect, useCallback } = React;

/* ---- small primitives ---- */
function InfoDot({ id, lang, howLabel }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const info = window.bgmField ? window.bgmField(id, lang) : null;
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); document.removeEventListener('keydown', onKey); };
  }, [open]);
  if (!info) return null;
  const toggle = (e) => {
    e.stopPropagation(); e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const W = 268, H = 150, pad = 10;
    let left = r.left + r.width / 2 - W / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - W - pad));
    let top = r.bottom + 8; let flip = false;
    if (top + H > window.innerHeight - pad && r.top - 8 - H > pad) { top = r.top - 8; flip = true; }
    setPos({ left, top, flip, W });
    setOpen((o) => !o);
  };
  const pop = open && pos && ReactDOM.createPortal(
    <React.Fragment>
      <div className="infopop-scrim" onClick={(e) => { e.stopPropagation(); setOpen(false); }} />
      <div className={'infopop' + (pos.flip ? ' flip' : '')} style={{ left: pos.left, top: pos.top, width: pos.W, transform: pos.flip ? 'translateY(-100%)' : 'none' }} onClick={(e) => e.stopPropagation()}>
        <div className="infopop-title">{info.t}</div>
        <div className="infopop-what">{info.what}</div>
        <div className="infopop-how"><b>{howLabel || 'How'}</b> {info.how}</div>
      </div>
    </React.Fragment>, document.body);
  return (
    <span className="infowrap">
      <button type="button" className="infodot" onClick={toggle} aria-label="info">i</button>
      {pop}
    </span>
  );
}

function Knob({ label, sub, value, min, max, step, onChange, fmt, accent, info, lang, howLabel }) {
  return (
    <div className="ctl">
      <div className="ctl-top">
        <span className="ctl-label">{label}{info && <InfoDot id={info} lang={lang} howLabel={howLabel} />}</span>
        <span className="ctl-val">{fmt ? fmt(value) : value}</span>
      </div>
      <input
        className="slider" type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ '--p': ((value - min) / (max - min) * 100) + '%' }}
      />
      {sub && <div className="ctl-sub">{sub}</div>}
    </div>
  );
}

function Segmented({ options, value, onChange }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.v} className={'seg-btn' + (value === o.v ? ' on' : '')} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, on, onChange }) {
  return (
    <button className={'toggle' + (on ? ' on' : '')} onClick={() => onChange(!on)}>
      <span className="toggle-track"><span className="toggle-knob" /></span>
      <span className="toggle-label">{label}</span>
    </button>
  );
}

/* ---- style grid ---- */
function StyleGrid({ styles, selected, onSelect, lang }) {
  return (
    <div className="style-grid">
      {styles.map((s) => (
        <button
          key={s.id}
          className={'style-card' + (selected === s.id ? ' on' : '')}
          style={{ '--h': s.hue }}
          onClick={() => onSelect(s.id)}
        >
          <span className="style-emoji">{s.emoji}</span>
          <span className="style-name">{s.name}</span>
          <span className="style-zh">{window.bgmLabel('styles', s.id, lang, s.zh)}</span>
        </button>
      ))}
    </div>
  );
}

/* ---- purpose chips ---- */
function PurposePicker({ purposes, value, onChange, lang }) {
  return (
    <div className="chips">
      {purposes.map((p) => (
        <button key={p.id} className={'chip' + (value === p.id ? ' on' : '')} onClick={() => onChange(p.id)}>
          <span>{p.emoji}</span>{window.bgmLabel('purposes', p.id, lang, p.name)}
        </button>
      ))}
    </div>
  );
}

/* ---- visualizer ---- */
function Visualizer({ playing, accent }) {
  const cv = useRef(null);
  useEffect(() => {
    let raf; const c = cv.current; if (!c) return;
    const ctx = c.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    function resize() { c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; }
    resize(); window.addEventListener('resize', resize);
    const data = new Uint8Array(1024);
    function draw() {
      raf = requestAnimationFrame(draw);
      const W = c.width, H = c.height;
      ctx.clearRect(0, 0, W, H);
      const an = (window.BGM_ACTIVE && window.BGM_ACTIVE.analyser) || window.BGMEngine.analyser;
      const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#00e5a0';
      if (an && playing) {
        an.getByteFrequencyData(data);
        const bars = 64, step = Math.floor(data.length / 2 / bars);
        const bw = W / bars;
        for (let i = 0; i < bars; i++) {
          let v = 0; for (let j = 0; j < step; j++) v += data[i * step + j];
          v = v / step / 255;
          const h = Math.pow(v, 1.4) * H * 0.92;
          const x = i * bw;
          const g = ctx.createLinearGradient(0, H, 0, H - h);
          g.addColorStop(0, acc + '22'); g.addColorStop(1, acc);
          ctx.fillStyle = g;
          ctx.fillRect(x + bw * 0.15, H - h, bw * 0.7, h);
        }
      } else {
        // idle line
        ctx.strokeStyle = acc + '44'; ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        const t = Date.now() / 600;
        for (let x = 0; x <= W; x += 6) {
          const y = H / 2 + Math.sin(x / 60 + t) * H * 0.06 * Math.sin(t * 0.5);
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    draw();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [playing]);
  return <canvas ref={cv} className="viz" />;
}

/* ---- waveform of loaded source ---- */
function Waveform({ peaks, progress }) {
  const cv = useRef(null);
  useEffect(() => {
    const c = cv.current; if (!c || !peaks) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
    const ctx = c.getContext('2d');
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#00e5a0';
    const W = c.width, H = c.height, n = peaks.length, bw = W / n;
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const h = Math.max(2 * dpr, peaks[i] * H * 0.9);
      ctx.fillStyle = acc + '66';
      ctx.fillRect(i * bw, (H - h) / 2, Math.max(1, bw * 0.6), h);
    }
  }, [peaks]);
  return <canvas ref={cv} className="wave" />;
}

/* ---- dropzone for audio/video ---- */
function Dropzone({ onFile, busy, info, onClear, peaks, t }) {
  const inp = useRef(null);
  const [drag, setDrag] = useState(false);
  const handle = (files) => { if (files && files[0]) onFile(files[0]); };
  return (
    <div>
      <div
        className={'dropzone' + (drag ? ' drag' : '') + (info ? ' has' : '')}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files); }}
        onClick={() => !info && inp.current.click()}
      >
        <input ref={inp} type="file" hidden accept={window.BGMInput.accepts()} onChange={(e) => handle(e.target.files)} />
        {busy ? (
          <div className="dz-busy"><div className="spinner" />{busy === 'decoding' ? t('dz_decoding') : t('dz_slicing')}</div>
        ) : info ? (
          <div className="dz-info">
            <Waveform peaks={peaks} />
            <div className="dz-meta">
              <span className="dz-name">{info.isVideo ? '🎬' : '🎵'} {info.name}</span>
              <span className="dz-stats">{info.duration.toFixed(1)}s · {info.channels}ch · {info.slices} {t('dz_slices')} · {info.sizeMB}MB</span>
            </div>
            <button className="dz-clear" onClick={(e) => { e.stopPropagation(); onClear(); }}>{t('dz_clear')}</button>
          </div>
        ) : (
          <div className="dz-empty">
            <div className="dz-icon">⤓</div>
            <div className="dz-title">{t('dz_title')}</div>
            <div className="dz-hint">mp3 · wav · m4a · flac · ogg · mp4 · mov · webm…</div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---- transport: seekable progress bar + speed multiplier ---- */
function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return m + ':' + (sec < 10 ? '0' : '') + sec;
}
// Seekable progress bar. pos 0..1 (live), durationSec = full loop length at
// current speed. onSeek(frac) jumps playback. Drag or click anywhere.
function SeekBar({ pos, durationSec, onSeek, disabled, compact }) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(null); // fraction while scrubbing
  const fracAt = (clientX) => {
    const el = ref.current; if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  };
  const down = (e) => {
    if (disabled) return;
    e.preventDefault();
    const f = fracAt(e.clientX); setDrag(f);
    const move = (ev) => setDrag(fracAt(ev.clientX));
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const ff = fracAt(ev.clientX); setDrag(null); onSeek && onSeek(ff);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const shown = drag != null ? drag : pos;
  const cur = (durationSec || 0) * shown;
  return (
    <div className={'seekbar' + (compact ? ' compact' : '') + (disabled ? ' disabled' : '')}>
      <span className="seek-t cur">{fmtTime(cur)}</span>
      <div className="seek-track" ref={ref} onPointerDown={down}>
        <div className="seek-fill" style={{ width: (shown * 100) + '%' }} />
        <div className="seek-knob" style={{ left: (shown * 100) + '%' }} />
      </div>
      <span className="seek-t dur">{fmtTime(durationSec || 0)}</span>
    </div>
  );
}
// Speed multiplier buttons. rate = current, onSpeed(r). Tempo (pitch-preserved)
// for Live; playback-rate preview for Studio (caller decides labelling).
const SPEED_STEPS = [0.5, 0.75, 1, 1.1, 1.3, 1.5, 2, 3];
function SpeedRow({ rate, onSpeed, mode, onMode, label, t }) {
  const m = mode || 'tempo';
  return (
    <div className="speedrow">
      {label && <span className="speed-label">{label}</span>}
      {onMode && (
        <div className="speed-mode">
          <button className={'spm-b' + (m === 'tempo' ? ' on' : '')} onClick={() => onMode('tempo')} title={t ? t('speed_tempo_h') : ''}>{t ? t('speed_tempo') : 'tempo'}</button>
          <button className={'spm-b' + (m === 'tape' ? ' on' : '')} onClick={() => onMode('tape')} title={t ? t('speed_tape_h') : ''}>{t ? t('speed_tape') : 'nightcore'}</button>
        </div>
      )}
      <div className="speed-btns">
        {SPEED_STEPS.map((r) => (
          <button key={r} className={'speed-b' + (Math.abs((rate || 1) - r) < 0.001 ? ' on' : '')} onClick={() => onSpeed(r)}>
            {r === 1 ? '×1' : '×' + r}
          </button>
        ))}
      </div>
    </div>
  );
}

// Hit-point sync (tasks.md P3): cue times from a video or game → where each lands on the beat grid,
// for Live or Studio (both grids start at 0 s in the exported file),
// plus nearby tempo settings at which every cue falls on a beat (or a bar line). Logic in sync.js.
function HitSync({ engine, setting, played, beatsPerBar, rate, t, lang, onApply, accents, onAccent, fill, onFill }) {
  const openKey = 'bgm_sync_open' + (engine === 'studio' ? '_studio' : '');
  const [open, setOpen] = useState(() => localStorage.getItem(openKey) === '1');
  const [text, setText] = useState(() => localStorage.getItem('bgm_sync_markers') || '');
  const [grid, setGrid] = useState('beat');
  useEffect(() => { localStorage.setItem(openKey, open ? '1' : '0'); }, [open]);
  useEffect(() => { localStorage.setItem('bgm_sync_markers', text); }, [text]);
  const S = window.BGMSync;
  const { times, bad } = S.parseMarkers(text);
  const bpm = played * rate;
  const rows = times.map((time) => S.place(time, bpm, beatsPerBar));
  const fits = S.suggest(times, { setting, shift: played - setting, rate, beatsPerBar, grid });
  const fmtMs = (ms) => (ms > 0 ? '+' : ms < 0 ? '−' : '±') + Math.abs(ms) + ' ms';
  return (
    <div className={'hitsync ' + (engine || 'live') + (open ? ' open' : '')}>
      <div className="hitsync-head">
        <button className="hitsync-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>🎯 {t('sync_h')} {open ? '▴' : '▾'}</button>
        <InfoDot id="hitSync" lang={lang} howLabel={t('help_how')} />
      </div>
      {open && (
        <div className="hitsync-body">
          <input className="hitsync-input" type="text" value={text} onChange={(e) => setText(e.target.value)}
            placeholder={t('sync_ph')} aria-label={t('sync_h')} title={t('sync_tip')} />
          <div className="hitsync-grid">
            <button className={'spm-b' + (grid === 'beat' ? ' on' : '')} onClick={() => setGrid('beat')}>{t('sync_grid_beat')}</button>
            <button className={'spm-b' + (grid === 'bar' ? ' on' : '')} onClick={() => setGrid('bar')}>{t('sync_grid_bar')}</button>
            <span className="hitsync-now">{Math.round(bpm * 10) / 10} BPM · {beatsPerBar}/4</span>
          </div>
          {bad.length > 0 && <div className="hitsync-bad">{t('sync_bad')} {bad.join(' ')}</div>}
          {rows.length > 0 && (
            <ul className="hitsync-rows">
              {rows.map((r) => {
                const off = grid === 'bar' ? r.barOffsetMs : r.beatOffsetMs;
                return (
                  <li key={r.time} className={Math.abs(off) <= 25 ? 'hit' : ''}>
                    <span className="hs-time">{r.time}s</span>
                    <span className="hs-pos">{grid === 'bar' ? t('sync_bar_n').replace('{bar}', r.downbeatBar) : t('sync_pos').replace('{bar}', r.bar).replace('{beat}', r.beat)}</span>
                    <span className="hs-off">{fmtMs(off)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {onAccent && (
            <div className="hitsync-accent">
              {rows.length > 0 && (
                <button className="mini-btn hitsync-accent-add" title={t('sync_accent_tip')}
                  onClick={() => onAccent([...new Set(rows.map((r) => grid === 'bar' ? (r.downbeatBar - 1) * beatsPerBar : (r.bar - 1) * beatsPerBar + (r.beat - 1)))].sort((a, b) => a - b).slice(0, 32))}>
                  💥 {t('sync_accent_add')}
                </button>
              )}
              {accents && accents.length > 0 && (
                <span className="hitsync-accent-on">{t('sync_accent_on').replace('{n}', String(accents.length))}
                  <button className="ms-clear inline hitsync-accent-clear" onClick={() => onAccent([])}>{t('sync_accent_clear')}</button>
                </span>
              )}
              {onFill && accents && accents.length > 0 && (
                <label className="hitsync-fill" title={t('sync_fill_tip')}>
                  <input type="checkbox" checked={!!fill} onChange={(e) => onFill(e.target.checked)} /> 🥁 {t('sync_fill')}
                </label>
              )}
            </div>
          )}
          {rows.length > 0 && (
            <div className="hitsync-fits">
              {fits.length ? fits.map((f) => (
                <button key={f.setting} className="mini-btn hitsync-fit" onClick={() => onApply(f.setting)} disabled={f.setting === setting}
                  title={t('sync_fit_tip').replace('{ms}', f.worstMs)}>
                  {f.setting === setting ? '✓ ' : ''}{f.setting} BPM <small>≤{f.worstMs} ms</small>
                </button>
              )) : <span className="hitsync-none">{t('sync_none')}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Per-role instrument swap: 4 dropdowns (lead/chord/bass/pad). value = swap map
// ({} = all default). engine = 'live'|'studio' picks the instrument palette.
function InstSwap({ engine, value, onChange, t, lang, defaults }) {
  const roles = ['lead', 'chord', 'bass', 'pad'];
  const opts = (window.BGM_ROLE_INSTS || {})[engine] || {};
  const nm = (id) => { const n = (window.BGM_INST_NAMES || {})[id]; return n ? (n[lang] || n.en) : id; };
  const set = (role, v) => { const next = Object.assign({}, value); if (v) next[role] = v; else delete next[role]; onChange(next); };
  return (
    <div className="instswap">
      {roles.map((role) => {
        const def = defaults && defaults[role];
        return (
          <div className="iswap-row" key={role}>
            <span className="iswap-role">{t('role_' + role)}</span>
            <select className="iswap-sel" value={(value && value[role]) || ''} onChange={(e) => set(role, e.target.value)}>
              <option value="">{t('role_default')}{def ? ' (' + nm(def) + ')' : ''}</option>
              {(opts[role] || []).map((id) => <option key={id} value={id}>{nm(id)}</option>)}
            </select>
          </div>
        );
      })}
    </div>
  );
}

// Melody-rules picker: a preset selector (out-of-box = Pleasant) plus an
// optional advanced panel. `preset` = name string; `custom` = flat override map
// merged onto the preset in app.jsx. Reports changes up via onPreset / onCustom.
function MelodyPanel({ preset, custom, on, onPreset, onCustom, onToggle, t, lang }) {
  const [open, setOpen] = useState(false);
  const PRESETS = ['pleasant', 'classical', 'pop', 'epic', 'canon'];
  const base = (window.BGMMelodyRules && window.BGMMelodyRules.defaultsFor(preset)) ||
    (window.BGMMelodyRules && window.BGMMelodyRules.DEFAULTS) || {};
  const c = custom || {};
  // master on/off lets the user A/B the rules against the engine's raw melody
  const isFree = !on;
  // effective value = custom override ?? preset base
  const ctOnBeat = c.chordToneOnBeat != null ? c.chordToneOnBeat : (base.chordToneOnBeat != null ? base.chordToneOnBeat : 0.85);
  const stepB = c.stepBias != null ? c.stepBias : (base.stepBias != null ? base.stepBias : 0.75);
  const climax = c.climaxAt != null ? c.climaxAt : (base.climaxAt != null ? base.climaxAt : 0.618);
  const single = c.singleClimax != null ? c.singleClimax : !!base.singleClimax;
  const seqOn = c.sequenceOn != null ? c.sequenceOn : !!(base.sequence && base.sequence.on);
  const perOn = c.periodOn != null ? c.periodOn : !!(base.period && base.period.on);
  const canOn = c.canonOn != null ? c.canonOn : !!(base.canon && base.canon.on);
  const prog = c.progressionPreset !== undefined ? c.progressionPreset : (base.progressionPreset || '__style');
  const setC = (patch) => onCustom(Object.assign({}, c, patch));
  const PROG_OPTS = [
    { v: '__style', l: t('mel_prog_style') }, { v: 'axis', l: '★ Axis I–V–vi–IV' },
    { v: 'fifties', l: '50s I–vi–IV–V' }, { v: 'pachelbel', l: t('mel_prog_pachelbel') },
    { v: 'royalRoad', l: t('mel_prog_royal') }, { v: 'andalusian', l: t('mel_prog_anda') },
    { v: 'minorLoop', l: t('mel_prog_minor') }, { v: '__custom', l: '✎ ' + t('mel_prog_custom') }
  ];
  const progText = c.progressionText || '';
  const progParsed = window.BGMProgression.parse(progText);
  const progInfo = (window.BGM_PROG_INFO || {})[prog];
  const progIL = progInfo ? (progInfo[lang] || progInfo.zh) : null;
  const onOff = [{ v: 'on', l: t('mel_on') }, { v: 'off', l: t('mel_off') }];
  const hasCustom = c && Object.keys(c).length > 0;
  return (
    <div className="melody-panel">
      <div className="mel-master">
        <span className="mel-rlabel">{t('mel_apply')}</span>
        <Segmented options={[{ v: 'on', l: t('mel_on') }, { v: 'off', l: t('mel_off') }]} value={on ? 'on' : 'off'} onChange={(v) => onToggle(v === 'on')} />
      </div>
      {!on && <div className="mel-off-hint">{t('mel_off_hint')}</div>}
      {on && (
      <div className="chips">
        {PRESETS.map((id) => (
          <button key={id} className={'chip' + (preset === id ? ' on' : '')} onClick={() => onPreset(id)}>{t('mel_' + id)}</button>
        ))}
      </div>)}
      {on && (
        <div className="melody-adv-wrap">
          <button className="melody-adv-toggle" onClick={() => setOpen((v) => !v)}>{open ? '▾' : '▸'} {t('mel_adv')}
            {hasCustom && <span className="melody-custom-dot" title={t('mel_custom_on')}>●</span>}
          </button>
          {open && (
            <div className="melody-adv">
              <div className="mel-prog-block">
                <div className="mel-row"><span className="mel-rlabel">{t('mel_prog')}<InfoDot id="progression" lang={lang} howLabel={t('help_how')} /></span>
                  <select className="key-sel mel-sel" value={prog} onChange={(e) => setC({ progressionPreset: e.target.value })}>
                    {PROG_OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                  </select>
                </div>
                {prog === '__custom' && (
                  <div className="mel-prog-custom">
                    <input className="prog-input mel-prog-text" type="text" maxLength={64} defaultValue={progText}
                      placeholder={t('prog_ph')} aria-label={t('mel_prog_custom')} title={t('mel_prog_custom_tip')}
                      onBlur={(e) => { if (e.target.value !== progText) setC({ progressionText: e.target.value.trim().replace(/\s+/g, ' ') }); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                    {progParsed.bad.length > 0 && <div className="prog-bad">{t('prog_bad')} {progParsed.bad.join(' ')}</div>}
                    {!progText && <div className="mel-off-hint">{t('mel_prog_custom_empty')}</div>}
                  </div>
                )}
                {progIL && (
                  <div className="mel-prog-info">
                    {progInfo.degrees && <span className="mpi-deg">{progInfo.degrees}</span>}
                    <span className="mpi-vibe">{progIL.vibe}</span>
                    <span className={'mpi-use' + (progInfo.rec ? ' rec' : '')}>{progInfo.rec ? '★ ' : ''}{progIL.use}</span>
                  </div>
                )}
              </div>
              <div className="mel-knobs">
                <Knob label={t('mel_chordtone')} value={ctOnBeat} min={0} max={1} step={0.05} onChange={(v) => setC({ chordToneOnBeat: v })} fmt={(v) => Math.round(v * 100) + '%'} />
                <Knob label={t('mel_step')} value={stepB} min={0} max={1} step={0.05} onChange={(v) => setC({ stepBias: v })} fmt={(v) => Math.round(v * 100) + '%'} />
                <Knob label={t('mel_climax')} value={climax} min={0.3} max={0.8} step={0.01} onChange={(v) => setC({ climaxAt: v })} fmt={(v) => Math.round(v * 100) + '%'} />
              </div>
              <div className="mel-row"><span className="mel-rlabel">{t('mel_singleclimax')}</span><Segmented options={onOff} value={single ? 'on' : 'off'} onChange={(v) => setC({ singleClimax: v === 'on' })} /></div>
              <div className="mel-row"><span className="mel-rlabel">{t('mel_sequence')}</span><Segmented options={onOff} value={seqOn ? 'on' : 'off'} onChange={(v) => setC({ sequenceOn: v === 'on' })} /></div>
              <div className="mel-row"><span className="mel-rlabel">{t('mel_period')}</span><Segmented options={onOff} value={perOn ? 'on' : 'off'} onChange={(v) => setC({ periodOn: v === 'on' })} /></div>
              <div className="mel-row"><span className="mel-rlabel">{t('mel_canon_t')}</span><Segmented options={onOff} value={canOn ? 'on' : 'off'} onChange={(v) => setC({ canonOn: v === 'on' })} /></div>
              {hasCustom && <button className="ms-clear inline" onClick={() => onCustom({})}>{t('mel_reset')}</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Collapsible group wrapper for the Studio panel — a header row (icon + title +
// caret) that toggles a body. `open`/`onToggle` are controlled by the app so the
// open/closed state can persist. `tip` shows a short hover description.
// The body is conditionally mounted: collapsed groups render nothing (genuinely
// zero height — cannot break or clip, and survives the Studio panel's frequent
// re-renders), open groups mount with a gentle CSS fade/slide-in. This trades a
// height-collapse tween for guaranteed correctness.
function StudioGroup({ icon, title, sub, tip, open, onToggle, children }) {
  return (
    <div className={'studio-group' + (open ? ' open' : '')}>
      <button className="sg-head" onClick={onToggle} aria-expanded={open}>
        <span className="sg-caret">{'\u25b8'}</span>
        {icon && <span className="sg-icon">{icon}</span>}
        <span className="sg-title">{title}</span>
        {sub && <span className="sg-sub">{sub}</span>}
        {tip && <span className="sg-tip" role="tooltip">{tip}</span>}
      </button>
      {open && <div className="sg-body">{children}</div>}
    </div>
  );
}

Object.assign(window, { HitSync, Knob, InfoDot, Segmented, Toggle, StyleGrid, PurposePicker, Visualizer, Waveform, Dropzone, HelpModal, HistoryPanel, ShortcutSheet, SeekBar, SpeedRow, InstSwap, MelodyPanel, StudioGroup });

/* ---- help modal (beginner / pro tabs) ---- */
function HelpModal({ topic, lang, t, onClose }) {
  const [level, setLevel] = useState('beginner');
  const g = window.bgmGuide ? window.bgmGuide(topic, level, lang) : null;
  if (!g) return null;
  return (
    <div className="overlay" onClick={onClose}>
      <div className="helpmodal" onClick={(e) => e.stopPropagation()}>
        <div className="set-head"><h2>{g.title}</h2><button className="icon-btn" onClick={onClose}>✕</button></div>
        <div className="help-tabs">
          <button className={'help-tab' + (level === 'beginner' ? ' on' : '')} onClick={() => setLevel('beginner')}>{t('help_beginner')}</button>
          <button className={'help-tab' + (level === 'pro' ? ' on' : '')} onClick={() => setLevel('pro')}>{t('help_pro')}</button>
        </div>
        <div className="help-body">
          {g.sections.map((s, i) => (
            <div key={i} className="help-sec"><div className="help-h">{s.h}</div><div className="help-p">{s.p}</div></div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---- keyboard shortcut sheet (opened with ?) ---- */
function ShortcutSheet({ t, onClose }) {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl';
  const rows = [
    ['Space', t('kbd_row_play')],
    ['R', t('kbd_row_record')],
    ['D', t('kbd_row_dice')],
    [mod + ' + Z', t('undo')],
    [mod + ' + Shift + Z', t('redo')],
    ['?', t('kbd_row_sheet')],
    ['Esc', t('kbd_row_close')]
  ];
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="settings kbd-sheet" role="dialog" aria-label={t('kbd_sheet_h')} onClick={(e) => e.stopPropagation()}>
        <div className="set-head"><h2>{t('kbd_sheet_h')}</h2><button className="icon-btn" onClick={onClose} aria-label="✕">✕</button></div>
        <table className="kbd-table"><tbody>
          {rows.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}
        </tbody></table>
        <p className="kbd-note">{t('kbd_sheet_note')}</p>
      </div>
    </div>
  );
}

/* ---- generation history ---- */
function histDayKey(ts) { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function histDayLabel(ts, lang, t) {
  const now = new Date(); const d = new Date(ts);
  const k = histDayKey(ts), today = histDayKey(now.getTime()), yest = histDayKey(now.getTime() - 86400000);
  if (k === today) return t('hist_today');
  if (k === yest) return t('hist_yesterday');
  return d.toLocaleDateString(lang === 'zh' ? 'zh-TW' : lang === 'ja' ? 'ja-JP' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
function histTimeAgo(ts, lang) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return lang === 'en' ? 'just now' : (lang === 'ja' ? 'たった今' : '剛剛');
  if (s < 3600) return Math.floor(s / 60) + (lang === 'en' ? 'm' : (lang === 'ja' ? '分前' : '分前'));
  const d = new Date(ts); return d.toLocaleTimeString(lang === 'en' ? 'en-US' : lang === 'ja' ? 'ja-JP' : 'zh-TW', { hour: '2-digit', minute: '2-digit' });
}
function HistoryPanel({ items, lang, t, onApply, onRemove, onClear, onToggleFav, onShare, onRename, onTag, onBatchExport, batch, batchMax, onExport, onImport }) {
  const [open, setOpen] = useState(null);
  const [fEngine, setFEngine] = useState('all');
  const [fStyle, setFStyle] = useState('all');
  const [favOnly, setFavOnly] = useState(false);
  const [fTag, setFTag] = useState('all');
  const [query, setQuery] = useState('');
  // every word must appear in the name, the automatic label, a chip (seed, key, BPM…) or a tag (as #tag), any case
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (it) => {
    if (!words.length) return true;
    const hay = [it.label, it.autoLabel, ...(it.chips || []), ...(it.tags || []).map((g) => '#' + g)].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  };
  const fileRef = useRef(null);
  const styleOpts = [];
  const seen = {};
  items.forEach((it) => { if (!seen[it.styleKey]) { seen[it.styleKey] = 1; styleOpts.push({ k: it.styleKey, n: it.styleName }); } });
  // every tag in use, with how many entries carry it (case-insensitive; the first spelling seen is shown)
  const tagOpts = [];
  items.forEach((it) => (it.tags || []).forEach((g) => {
    const k = g.toLowerCase(); const o = tagOpts.find((x) => x.k === k);
    if (o) o.n++; else tagOpts.push({ k, label: g, n: 1 });
  }));
  tagOpts.sort((a, b) => b.n - a.n || a.k.localeCompare(b.k));
  const tagSel = fTag !== 'all' && tagOpts.some((o) => o.k === fTag) ? fTag : 'all';   // a tag that is gone resets the filter
  const hasTag = (it) => tagSel === 'all' || (it.tags || []).some((g) => g.toLowerCase() === tagSel);
  const filtered = items.filter((it) => (fEngine === 'all' || it.engine === fEngine) && (fStyle === 'all' || it.styleKey === fStyle) && (!favOnly || it.fav) && hasTag(it) && matches(it));
  const favCount = items.filter((it) => it.fav).length;
  const batchShown = filtered.filter((it) => it.engine === 'v1' || it.engine === 'pro').length;   // Live and Studio entries

  // group by day (items already newest-first)
  const groups = []; let cur = null;
  filtered.forEach((it) => { const key = histDayKey(it.ts); if (!cur || cur.key !== key) { cur = { key, label: histDayLabel(it.ts, lang, t), rows: [] }; groups.push(cur); } cur.rows.push(it); });

  return (
    <div>
      <div className="hist-bar">
        <span className="hist-count">{filtered.length}{filtered.length !== items.length ? ' / ' + items.length : ''}</span>
        <select className="hist-filter" value={fEngine} onChange={(e) => setFEngine(e.target.value)}>
          <option value="all">{t('hist_all')} · Live+Studio</option>
          <option value="v1">Live</option>
          <option value="pro">Studio</option>
        </select>
        <select className="hist-filter" value={fStyle} onChange={(e) => setFStyle(e.target.value)}>
          <option value="all">{t('hist_all')} · {t('styles_h')}</option>
          {styleOpts.map((o) => <option key={o.k} value={o.k}>{o.n}</option>)}
        </select>
        {tagOpts.length > 0 && (
          <select className="hist-filter hist-tagfilter" value={tagSel} onChange={(e) => setFTag(e.target.value)} aria-label={t('hist_tags_lbl')}>
            <option value="all">{t('hist_all')} · {t('hist_tags_lbl')}</option>
            {tagOpts.map((o) => <option key={o.k} value={o.k}>#{o.label} ({o.n})</option>)}
          </select>
        )}
        <button className={'mini-btn hist-favfilter' + (favOnly ? ' on' : '')} aria-pressed={favOnly} onClick={() => setFavOnly((v) => !v)} title={t('hist_fav_only')}>★ {favCount}</button>
        <input className="hist-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={t('hist_search_ph')} aria-label={t('hist_search_ph')} />
        <span className="hist-bar-sp" />
        <button className="mini-btn hist-batch" onClick={() => onBatchExport(filtered)} disabled={!batchShown || !!batch}
          title={t('hist_batch_tip').replace('{max}', String(batchMax))}>
          {batch ? `${t('hist_batch_busy')} ${batch.done}/${batch.total}` : `▤ WAV × ${Math.min(batchShown, batchMax)}`}
        </button>
        <button className="mini-btn" onClick={onExport} disabled={!items.length}>↥ {t('hist_export')}</button>
        <button className="mini-btn" onClick={() => fileRef.current.click()}>↧ {t('hist_import')}</button>
        <input ref={fileRef} type="file" hidden accept="application/json,.json" onChange={(e) => { if (e.target.files[0]) onImport(e.target.files[0]); e.target.value = ''; }} />
        {items.length > favCount && <button className="mini-btn danger" onClick={onClear} title={favCount ? t('hist_clear_keeps') : undefined}>{t('hist_clear')}</button>}
      </div>
      {!items.length && <div className="hist-empty">{t('hist_empty')}</div>}
      {items.length > 0 && !filtered.length && <div className="hist-empty">{t('hist_nofilter')}</div>}
      <div className="hist-list">
        {groups.map((g) => (
          <div key={g.key} className="hist-group">
            <div className="hist-daysep">{g.label}<span>{g.rows.length}</span></div>
            {g.rows.map((it) => (
              <div key={it.id} className={'hist-row' + (open === it.id ? ' open' : '')}>
                <div className="hist-head" onClick={() => setOpen(open === it.id ? null : it.id)}>
                  <button className={'hist-star' + (it.fav ? ' on' : '')} aria-pressed={!!it.fav} title={it.fav ? t('hist_unfav') : t('hist_fav')}
                    onClick={(e) => { e.stopPropagation(); onToggleFav(it.id); }}>{it.fav ? '★' : '☆'}</button>
                  <span className="hist-seq">{it.seq != null ? '#' + String(it.seq).padStart(3, '0') : ''}</span>
                  <span className={'hist-eng ' + it.engine}>{it.engine === 'pro' ? 'Studio' : 'Live'}</span>
                  <span className="hist-name">{it.label}</span>
                  {(it.tags || []).map((g) => (
                    <button key={g} className="hist-tag" title={t('hist_tag_filter')}
                      onClick={(e) => { e.stopPropagation(); setFTag(g.toLowerCase()); }}>#{g}</button>
                  ))}
                  <span className="hist-time">{histTimeAgo(it.ts, lang)}</span>
                  <span className="hist-caret">{open === it.id ? '▴' : '▾'}</span>
                </div>
                {open === it.id && (
                  <div className="hist-detail">
                    <input className="hist-rename" type="text" maxLength={60} defaultValue={it.name || ''} placeholder={it.autoLabel}
                      aria-label={t('hist_name_lbl')} title={t('hist_name_tip')}
                      onBlur={(e) => onRename(it.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                        else if (e.key === 'Escape') { e.currentTarget.value = it.name || ''; e.currentTarget.blur(); }
                      }} />
                    <input className="hist-tags" type="text" maxLength={200} defaultValue={(it.tags || []).map((g) => '#' + g).join(' ')}
                      placeholder={t('hist_tags_ph')} aria-label={t('hist_tags_lbl')} title={t('hist_tags_tip')}
                      onBlur={(e) => onTag(it.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                        else if (e.key === 'Escape') { e.currentTarget.value = (it.tags || []).map((g) => '#' + g).join(' '); e.currentTarget.blur(); }
                      }} />
                    <div className="hist-params">
                      {it.chips.map((c, k) => <span key={k} className="hist-chip">{c}</span>)}
                    </div>
                    <div className="hist-actions">
                      <button className="btn-apply" onClick={() => onApply(it)}>{t('hist_apply')}</button>
                      <button className="mini-btn hist-share" onClick={() => onShare(it)} title={t('hist_share_tip')}>🔗 {t('hist_share')}</button>
                      <button className="mini-btn" onClick={() => onRemove(it.id)}>{t('hist_remove')}</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
