/* BGM Studio — main app */
const { useState: uS, useRef: uR, useEffect: uE, useCallback: uC } = React;

const DEFAULTS = {
  style: 'lofi', purpose: 'general', gameGenre: 'action', moodSeeds: [], bpm: 78, mood: 0.5, density: 0.55,
  reverb: 0.34, drums: true, mode: 'auto', keyIndex: 0, seed: 4821, loopSec: 30,
  sourceMix: 0, sourceShift: 0, progression: '', hitBeats: [], hitFill: false
};

function loadSaved() {
  try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('bgm_settings') || '{}')); }
  catch (e) { return Object.assign({}, DEFAULTS); }
}

const HIST_MAX = 500;
const BATCH_MAX = 12;   // WAVs per batch ZIP (each 30 s loop is about 5 MB)

/** YYYY-MM-DD in the user's own time zone, for file names (toISOString gives the UTC date). */
function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Melody rules for the Studio engine: the preset's rules with any custom overrides; null = free (golden-compatible). */
function melodyRulesFor(melody, melodyOn, custom) {
  if (melody === 'free' || !melodyOn || !window.BGMMelodyRules) return null;
  const base = window.BGMMelodyRules.defaultsFor(melody);
  if (!base) return null;
  const c = custom || {}; const r = JSON.parse(JSON.stringify(base));
  if (c.chordToneOnBeat != null) r.chordToneOnBeat = c.chordToneOnBeat;
  if (c.stepBias != null) r.stepBias = c.stepBias;
  if (c.climaxAt != null) r.climaxAt = c.climaxAt;
  if (c.singleClimax != null) r.singleClimax = c.singleClimax;
  if (c.sequenceOn != null) r.sequence = Object.assign({}, r.sequence, { on: c.sequenceOn });
  if (c.periodOn != null) r.period = Object.assign({}, r.period, { on: c.periodOn });
  if (c.canonOn != null) r.canon = Object.assign({}, r.canon, { on: c.canonOn });
  if (c.progressionPreset !== undefined) r.progressionPreset = (c.progressionPreset === '__style' || c.progressionPreset === '__custom') ? null : c.progressionPreset;
  if (c.progressionPreset === '__custom') {
    const parsed = window.BGMProgression.parse(c.progressionText || '');
    if (parsed.chords.length && !parsed.bad.length) r.progressionCustom = parsed.chords.map((x) => x.d);
  }
  return r;
}

/** The Studio engine settings for a song: `st` is the shared parameter set, `o` the Studio-only choices. */
function studioSettings(st, o) {
  return { preset: o.preset, seed: st.seed, bpm: st.bpm, loopSec: st.loopSec, mood: st.mood, density: st.density, reverb: st.reverb, keyIndex: st.keyIndex, drums: st.drums, moodSeeds: (st.moodSeeds || []).slice(), purpose: o.purpose, instSwap: Object.assign({}, o.instSwap), melodyRules: o.melodyRules, hitBeats: (st.hitBeats || []).slice(), hitFill: !!st.hitFill,
    // a church mode picked in the key row replaces the preset's scale; auto/major/minor leave it alone
    ...((window.BGM_MODES || []).indexOf(st.mode) >= 0 ? { scale: st.mode } : {}) };
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function EngineBanner({ kind, name, desc, version, open, onToggle, status }) {
  return (
    <div className={'engine-banner ' + kind + (open ? '' : ' collapsed')} onClick={onToggle} role="button" tabIndex={0}>
      <span className="eb-mark">{kind === 'live' ? '◉' : kind === 'history' ? '≡' : '◐'}</span>
      <div className="eb-text">
        <div className="eb-name">{name}{version && <span className="eb-ver">{version}</span>}</div>
        <div className="eb-desc">{desc}</div>
      </div>
      <div className="eb-right">
        {status}
        <span className="eb-caret">{open ? '▴' : '▾'}</span>
      </div>
    </div>
  );
}

// Manual chord progression for the Live engine (tasks.md P5): saved on Enter or when the field loses focus;
// anything it cannot read is shown and the style's progression is kept.
function ProgressionField({ value, onCommit, t, lang }) {
  const [draft, setDraft] = uS(value);
  uE(() => { setDraft(value); }, [value]);
  const parsed = window.BGMProgression.parse(draft);
  const commit = () => {
    const clean = draft.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!parsed.bad.length && clean !== value) onCommit(clean);
  };
  return (
    <div className="ctl prog-ctl">
      <div className="ctl-top">
        <span className="ctl-label">{t('p_prog')}<InfoDot id="progressionLive" lang={lang} howLabel={t('help_how')} /></span>
        <span className="ctl-val">{value ? `${window.BGMProgression.parse(value).chords.length} ${t('bars')}` : t('prog_style')}</span>
      </div>
      <input className="prog-input" type="text" value={draft} maxLength={80} placeholder={t('prog_ph')} title={t('prog_tip')} aria-label={t('p_prog')}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { setDraft(value); setTimeout(() => e.target.blur(), 0); } }} />
      {parsed.bad.length > 0 && <div className="prog-bad">{t('prog_bad')} {parsed.bad.join(' ')}</div>}
    </div>
  );
}

// short label for the key readout and history chips: '' for auto, maj/min, or the mode's name
function modeLabel(mode) {
  if (!mode || mode === 'auto') return '';
  if (mode === 'major') return 'maj';
  if (mode === 'minor') return 'min';
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function ParamControls({ st, update, dice, t, lang, loopLabel, live }) {
  return (
    <div className="params">
      <Knob label={t('p_tempo')} info="bpm" lang={lang} howLabel={t('help_how')} value={st.bpm} min={40} max={200} step={1} onChange={(v) => update({ bpm: v })} fmt={(v) => v + ' BPM'} />
      <Knob label={t('p_loop')} info="loopSec" lang={lang} howLabel={t('help_how')} value={st.loopSec} min={5} max={300} step={1} onChange={(v) => update({ loopSec: v })} fmt={(v) => v < 60 ? v + 's' : `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`} sub={`${t('actual')} ${loopLabel}`} />
      <Knob label={t('p_mood')} info="mood" lang={lang} howLabel={t('help_how')} value={st.mood} min={0} max={1} step={0.01} onChange={(v) => update({ mood: v })} fmt={(v) => v < 0.4 ? t('v_dark') : v > 0.6 ? t('v_bright') : t('v_neutral')} />
      <Knob label={t('p_density')} info="density" lang={lang} howLabel={t('help_how')} value={st.density} min={0} max={1} step={0.01} onChange={(v) => update({ density: v })} fmt={(v) => Math.round(v * 100) + '%'} />
      <Knob label={t('p_reverb')} info="reverb" lang={lang} howLabel={t('help_how')} value={st.reverb} min={0} max={1} step={0.01} onChange={(v) => update({ reverb: v })} fmt={(v) => Math.round(v * 100) + '%'} />
      <div className="ctl">
        <div className="ctl-top"><span className="ctl-label">{t('p_key')}<InfoDot id="key" lang={lang} howLabel={t('help_how')} /></span><span className="ctl-val">{window.BGM_KEYS[st.keyIndex]} {modeLabel(st.mode)}</span></div>
        <div className="key-row">
          <select className="key-sel" value={st.keyIndex} onChange={(e) => update({ keyIndex: parseInt(e.target.value) }, true)}>
            {window.BGM_KEYS.map((k, i) => <option key={k} value={i}>{k}</option>)}
          </select>
          <Segmented options={[{ v: 'auto', l: t('m_auto') }, { v: 'major', l: t('m_major') }, { v: 'minor', l: t('m_minor') }]} value={st.mode} onChange={(v) => update({ mode: v }, true)} />
          <select className="mode-sel" value={(window.BGM_MODES || []).indexOf(st.mode) >= 0 ? st.mode : ''} title={t('m_modes_tip')} aria-label={t('m_modes')}
            onChange={(e) => update({ mode: e.target.value || 'auto' }, true)}>
            <option value="">{t('m_modes')}</option>
            {(window.BGM_MODES || []).map((m) => <option key={m} value={m}>{t('m_' + m)}</option>)}
          </select>
        </div>
      </div>
      <div className="ctl">
        <div className="ctl-top"><span className="ctl-label">{t('p_seed')}<InfoDot id="seed" lang={lang} howLabel={t('help_how')} /></span><span className="ctl-val">#{st.seed}</span></div>
        <div className="seed-row">
          <input className="seed-input" type="number" value={st.seed} onChange={(e) => update({ seed: parseInt(e.target.value) || 0 }, true)} />
          <button className="seed-dice" onClick={dice} title={t('kbd_dice')}>⚄</button>
        </div>
      </div>
      {live && <ProgressionField value={st.progression || ''} onCommit={(v) => update({ progression: v }, true)} t={t} lang={lang} />}
      <div className="ctl drum-ctl">
        <Toggle label={t('p_drums')} on={st.drums} onChange={(v) => update({ drums: v }, true)} />
        <InfoDot id="drums" lang={lang} howLabel={t('help_how')} />
      </div>
    </div>
  );
}

function PromptBar({ onApply, t, lang }) {
  const [text, setText] = React.useState('');
  const [res, setRes] = React.useState(null);
  const [mode, setMode] = React.useState(() => localStorage.getItem('bgm_pb_mode') || 'keyword');
  const [apiKey, setApiKey] = React.useState(() => localStorage.getItem('bgm_pb_key') || '');
  const [aiProvider, setAiProvider] = React.useState(() => localStorage.getItem('bgm_pb_aiprov') || 'builtin');
  const [proxyUrl, setProxyUrl] = React.useState(() => localStorage.getItem('bgm_pb_proxy') || '');
  const [showCfg, setShowCfg] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { localStorage.setItem('bgm_pb_mode', mode); }, [mode]);
  React.useEffect(() => { localStorage.setItem('bgm_pb_key', apiKey); }, [apiKey]);
  React.useEffect(() => { localStorage.setItem('bgm_pb_aiprov', aiProvider); }, [aiProvider]);
  React.useEffect(() => { localStorage.setItem('bgm_pb_proxy', proxyUrl); }, [proxyUrl]);
  const examples = (window.BGMPrompt && window.BGMPrompt.EXAMPLES[lang]) || (window.BGMPrompt && window.BGMPrompt.EXAMPLES.en) || [];
  const builtin = !!(window.claude && typeof window.claude.complete === 'function');

  // keyword mode parses live as you type; AI mode resolves only on Apply
  const liveParse = (val) => {
    const v = val != null ? val : text;
    if (mode !== 'keyword') { setRes(null); return; }
    if (!v.trim()) { setRes(null); return; }
    setRes(window.BGMPrompt.parse(v, lang));
  };
  const apply = async () => {
    if (!text.trim() || busy) return;
    let r;
    if (mode === 'ai') {
      const aiOpts = aiProvider === 'proxy' ? { endpoint: proxyUrl } : (aiProvider === 'key' ? { apiKey } : {});
      setBusy(true);
      try { r = await window.BGMPrompt.parseAI(text, lang, aiOpts); }
      finally { setBusy(false); }
      setRes(r);
    } else {
      r = window.BGMPrompt.parse(text, lang); setRes(r);
    }
    if (r && r.hasMatch) onApply(r.patch, r);
  };

  return (
    <div className="promptbar">
      <div className="pb-head">
        <span className="pb-spark">✨</span>
        <span className="pb-title">{t('pb_title')}</span>
        <span className="pb-sub">{t('pb_sub')}</span>
        <div className="pb-mode">
          <button className={'pb-mode-btn' + (mode === 'keyword' ? ' on' : '')} onClick={() => { setMode('keyword'); liveParse(); }}>{t('pb_mode_kw')}</button>
          <button className={'pb-mode-btn' + (mode === 'ai' ? ' on' : '')} onClick={() => { setMode('ai'); setRes(null); }}>{t('pb_mode_ai')}</button>
        </div>
      </div>
      <div className="pb-input-row">
        <input
          className="pb-input"
          type="text"
          value={text}
          placeholder={examples[0] || t('pb_placeholder')}
          onChange={(e) => { setText(e.target.value); liveParse(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter') apply(); }}
        />
        <button className="pb-apply" onClick={apply} disabled={busy || !text.trim() || (mode === 'keyword' && (!res || !res.hasMatch))}>
          {busy ? <span className="spinner sm" /> : (mode === 'ai' ? t('pb_generate') : t('pb_apply'))}
        </button>
      </div>

      {mode === 'ai' && (
        <div className="pb-ai-cfg">
          <div className="pb-prov">
            <span className="pb-prov-label">{t('pb_prov')}</span>
            <div className="pb-prov-seg">
              <button className={'pb-prov-btn' + (aiProvider === 'proxy' ? ' on' : '')} onClick={() => setAiProvider('proxy')}>🔒 {t('pb_prov_proxy')}</button>
              <button className={'pb-prov-btn' + (aiProvider === 'key' ? ' on' : '')} onClick={() => setAiProvider('key')}>🔑 {t('pb_prov_key')}</button>
              <button className={'pb-prov-btn' + (aiProvider === 'builtin' ? ' on' : '')} onClick={() => setAiProvider('builtin')} disabled={!builtin}>✨ {t('pb_prov_builtin')}</button>
            </div>
          </div>
          {aiProvider === 'proxy' && (
            <div className="pb-key-row">
              <input className="pb-key-input" type="text" value={proxyUrl} placeholder={t('pb_proxy_ph')}
                onChange={(e) => setProxyUrl(e.target.value)} autoComplete="off" spellCheck={false} />
              <div className="pb-key-note pb-good">✓ {t('pb_proxy_note')}</div>
            </div>
          )}
          {aiProvider === 'key' && (
            <div className="pb-key-row">
              <input className="pb-key-input" type="password" value={apiKey} placeholder={t('pb_key_ph')}
                onChange={(e) => setApiKey(e.target.value)} autoComplete="off" spellCheck={false} />
              {apiKey && <button className="pb-key-clear" onClick={() => setApiKey('')}>{t('pb_key_clear')}</button>}
              <div className="pb-key-note pb-warn">⚠ {t('pb_key_note')}</div>
            </div>
          )}
          {aiProvider === 'builtin' && (
            <div className="pb-key-note">{builtin ? '✓ ' + t('pb_builtin_ok') : '— ' + t('pb_builtin_no')}</div>
          )}
        </div>
      )}

      {res && res.hasMatch && (
        <div className="pb-matches">
          {res.source === 'ai' && <span className="pb-chip k-ai">🤖 AI</span>}
          {res.matches.map((m, i) => (<span key={i} className={'pb-chip k-' + m.kind}>{m.label}</span>))}
          {res.reason && <span className="pb-reason">{res.reason}</span>}
        </div>
      )}
      {res && !res.hasMatch && text.trim() && !busy && (<div className="pb-empty">{res.error ? '⚠ ' + t('pb_ai_err') + ' (' + res.error + ')' : t('pb_nomatch')}</div>)}
      {!text && (
        <div className="pb-examples">
          <span className="pb-ex-label">{t('pb_try')}</span>
          {examples.slice(0, 3).map((ex, i) => (
            <button key={i} className="pb-ex" onClick={() => { setText(ex); liveParse(ex); }}>{ex}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function App() {
  const [st, setSt] = uS(loadSaved);
  const [playing, setPlaying] = uS(false);
  const [looping, setLooping] = uS(true);
  const [lastEngine, setLastEngine] = uS(() => localStorage.getItem('bgm_last_engine') || 'live');
  uE(() => { localStorage.setItem('bgm_last_engine', lastEngine); }, [lastEngine]);
  const [theme, setTheme] = uS(() => localStorage.getItem('bgm_theme') || 'studio');
  const [accent, setAccent] = uS(() => localStorage.getItem('bgm_accent') || '#00e5a0');
  const [idleStyle, setIdleStyle] = uS(() => localStorage.getItem('bgm_idle_style') || 'breath');
  uE(() => { localStorage.setItem('bgm_idle_style', idleStyle); }, [idleStyle]);
  const [lang, setLang] = uS(() => localStorage.getItem('bgm_lang') || 'zh');
  const [vol, setVol] = uS(0.85);
  const [pos, setPos] = uS(0);
  const [liveRate, setLiveRate] = uS(1);
  const [liveSpMode, setLiveSpMode] = uS('tempo');
  const liveSeek = uC((f) => { window.BGMEngine.seek(f); setPos(f); }, []);
  const liveSpeed = uC((r) => { window.BGMEngine.setSpeed(r, liveSpMode); setLiveRate(r); }, [liveSpMode]);
  const liveSpeedMode = uC((mo) => { window.BGMEngine.setSpeed(liveRate, mo); setLiveSpMode(mo); }, [liveRate]);
  const [liveIntensity, setLiveIntensityS] = uS(() => { const v = parseFloat(localStorage.getItem('bgm_live_intensity')); return isNaN(v) ? 1 : v; });
  uE(() => { window.BGMEngine.setIntensity(liveIntensity); localStorage.setItem('bgm_live_intensity', String(liveIntensity)); }, [liveIntensity]);
  const setLiveIntensity = uC((v) => { window.BGMEngine.setIntensity(v); setLiveIntensityS(v); }, []);
  const [info, setInfo] = uS(null);
  const [busy, setBusy] = uS(null);
  const [peaks, setPeaks] = uS(null);
  const [exporting, setExporting] = uS(null);
  const [batch, setBatch] = uS(null);   // { done, total } while a batch export of history entries renders
  const [settingsOpen, setSettingsOpen] = uS(false);
  const [petOn, setPetOn] = uS(() => localStorage.getItem('bgm_pet') === '1');
  uE(() => { localStorage.setItem('bgm_pet', petOn ? '1' : '0'); }, [petOn]);
  const [petId, setPetId] = uS(() => localStorage.getItem('bgm_petId') || 'otter');
  uE(() => { localStorage.setItem('bgm_petId', petId); }, [petId]);
  const [compInfo, setCompInfo] = uS(null);
  const [liveLoop, setLiveLoop] = uS(null);   // Live A–B loop {startBar,endBar} (null = whole piece)
  uE(() => { window.BGMEngine.setLoopBars(liveLoop); }, [liveLoop]);
  const [toast, setToast] = uS(null);
  const [helpTopic, setHelpTopic] = uS(null);
  const [liveOpen, setLiveOpen] = uS(() => localStorage.getItem('bgm_live_open') !== '0');
  const [studioOpen, setStudioOpen] = uS(() => localStorage.getItem('bgm_studio_open') !== '0');
  const [vizInspectorOpen, setVizInspectorOpen] = uS(() => localStorage.getItem('bgm_viz_inspector') === '1');
  const [histOpen, setHistOpen] = uS(() => localStorage.getItem('bgm_hist_open') !== '0');
  // the same check as importing a history file: anything else in storage would stop the page from drawing
  const [history, setHistory] = uS(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bgm_history') || '[]');
      return Array.isArray(saved) ? saved.filter((e) => e && e.snap && e.snap.st && e.engine) : [];
    } catch (e) { return []; }
  });
  const [hq, setHq] = uS({ busy: null, playing: false, plan: null, qa: null, quality: null, tests: null, candidates: null, golden: null, ref: null, stale: false });
  const hqRenderId = uR(0);
  const [autoRender, setAutoRender] = uS(() => localStorage.getItem('bgm_auto_render') === '1');
  // MP3 bitrate for the Studio export (kbps); applied when exporting, nothing to regenerate
  const [mp3Kbps, setMp3Kbps] = uS(() => { const v = parseInt(localStorage.getItem('bgm_mp3_kbps'), 10); return [128, 192, 256, 320].includes(v) ? v : 192; });
  uE(() => { window.BGMStudio.mp3Kbps = mp3Kbps; localStorage.setItem('bgm_mp3_kbps', String(mp3Kbps)); }, [mp3Kbps]);
  const [mixState, setMixState] = uS(() => { try { return JSON.parse(localStorage.getItem('bgm_mixstate')) || {}; } catch (e) { return {}; } });
  const [hqPos, setHqPos] = uS(0);
  const [hqRate, setHqRate] = uS(1);
  const [hqSpMode, setHqSpMode] = uS('tape');
  const hqSeek = uC((f) => { window.BGMStudio.seek(f); setHqPos(f); }, []);
  // tape = instant playbackRate; tempo = needs re-render (mark stale)
  const hqSpeed = uC((r) => { window.BGMStudio.setSpeed(r, hqSpMode); setHqRate(r); if (hqSpMode === 'tempo' && r !== 1) setHq((h) => ({ ...h, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale })); }, [hqSpMode]);
  const hqSpeedMode = uC((mo) => { window.BGMStudio.setSpeed(hqRate, mo); setHqSpMode(mo); if (hqRate !== 1) setHq((h) => ({ ...h, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale })); }, [hqRate]);
  const [mixTarget, setMixTarget] = uS(() => localStorage.getItem('bgm_mixtarget') || 'streaming_preview');
  const [loudnessNorm, setLoudnessNorm] = uS(() => localStorage.getItem('bgm_loudnorm') !== '0');
  uE(() => { window.BGMStudio.setLoudnessNorm(loudnessNorm); localStorage.setItem('bgm_loudnorm', loudnessNorm ? '1' : '0'); }, [loudnessNorm]);
  // custom delivery loudness target ({lufs,tp}) or null = follow MixTarget profile
  const [loudTarget, setLoudTarget] = uS(() => { try { return JSON.parse(localStorage.getItem('bgm_loudtarget') || 'null'); } catch (e) { return null; } });
  uE(() => { window.BGMStudio.setLoudnessTarget(loudTarget); localStorage.setItem('bgm_loudtarget', JSON.stringify(loudTarget)); }, [loudTarget]);
  const [hqPreset, setHqPreset] = uS(() => localStorage.getItem('bgm_hqpreset') || 'lofi_cozy');
  const [hqPurpose, setHqPurpose] = uS(() => localStorage.getItem('bgm_hqpurpose') || 'general');
  uE(() => { localStorage.setItem('bgm_hqpurpose', hqPurpose); }, [hqPurpose]);
  const [hqInstSwap, setHqInstSwap] = uS(() => { try { return JSON.parse(localStorage.getItem('bgm_hqinstswap')) || {}; } catch (e) { return {}; } });
  uE(() => { localStorage.setItem('bgm_hqinstswap', JSON.stringify(hqInstSwap)); }, [hqInstSwap]);
  // melody-rules layer (Studio): preset name + optional flat custom overrides.
  // Default 'pleasant' = out-of-box pleasing melody. 'free' = original random walk.
  const [hqMelody, setHqMelody] = uS(() => { const v = localStorage.getItem('bgm_hqmelody'); return (!v || v === 'free') ? 'pleasant' : v; });
  uE(() => { localStorage.setItem('bgm_hqmelody', hqMelody); }, [hqMelody]);
  // master on/off for the melody-rules layer (A/B against the engine's raw melody)
  const [hqMelodyOn, setHqMelodyOn] = uS(() => { const v = localStorage.getItem('bgm_hqmelodyon'); if (v != null) return v === '1'; return (localStorage.getItem('bgm_hqmelody') || 'pleasant') !== 'free'; });
  uE(() => { localStorage.setItem('bgm_hqmelodyon', hqMelodyOn ? '1' : '0'); }, [hqMelodyOn]);
  const [hqMelodyCustom, setHqMelodyCustom] = uS(() => { try { return JSON.parse(localStorage.getItem('bgm_hqmelodyc')) || {}; } catch (e) { return {}; } });
  uE(() => { localStorage.setItem('bgm_hqmelodyc', JSON.stringify(hqMelodyCustom)); }, [hqMelodyCustom]);
  // Studio panel collapsible groups (persisted). Creation open by default;
  // sound & quality collapsed to cut visual clutter.
  const [grpOpen, setGrpOpen] = uS(() => { try { return Object.assign({ create: true, sound: false, quality: false }, JSON.parse(localStorage.getItem('bgm_grpopen')) || {}); } catch (e) { return { create: true, sound: false, quality: false }; } });
  uE(() => { localStorage.setItem('bgm_grpopen', JSON.stringify(grpOpen)); }, [grpOpen]);
  const toggleGrp = (k) => setGrpOpen((g) => Object.assign({}, g, { [k]: !g[k] }));
  const [hqSectionVars, setHqSectionVars] = uS({});   // section name → reroll count (UI mirror of BGMStudio.sectionVars)
  const [hqIntensity, setHqIntensity] = uS(() => { const v = parseFloat(localStorage.getItem('bgm_intensity')); return isNaN(v) ? 1 : v; });
  uE(() => { window.BGMStudio.setIntensity(hqIntensity); localStorage.setItem('bgm_intensity', String(hqIntensity)); }, [hqIntensity]);
  const setIntensity = (v) => { setHqIntensity(v); ensurePreview(); };
  const [hqLoop, setHqLoop] = uS(null);   // {startBar,endBar} loop region (null = whole piece)
  const loopRegionSec = uC(() => {
    if (!hqLoop || !window.BGMStudio.last) return null;
    const p = window.BGMStudio.last.plan;
    return { start: hqLoop.startBar * p.barSec, end: hqLoop.endBar * p.barSec };
  }, [hqLoop]);
  // also when the song changes: the region is in bars, and a new tempo changes how long a bar is. A new song plays
  // only after its next render, so while the old one is still playing its loop points stay; the next play uses the new.
  const loopPlanRef = uR(null);
  uE(() => {
    const r = loopRegionSec(), S = window.BGMStudio;
    const songChanged = loopPlanRef.current !== hq.plan; loopPlanRef.current = hq.plan;
    if (songChanged && S.playing && hq.stale) { S.loopRegion = r ? { start: r.start, end: r.end } : null; return; }
    S.setLoopRegion(r ? r.start : null, r ? r.end : null);
    /* eslint-disable-next-line */
  }, [hqLoop, hq.plan]);
  const [useRealSmp, setUseRealSmp] = uS(() => localStorage.getItem('bgm_realsmp') === '1');
  const [smpSnap, setSmpSnap] = uS(() => window.BGMSamples ? window.BGMSamples.snapshot() : { packs: {}, stylePacks: {} });
  uE(() => { if (!window.BGMSamples) return; return window.BGMSamples.onChange(setSmpSnap); }, []);
  // restore real-sample mode on load (lazy: only fetches the current style's packs)
  uE(() => { if (useRealSmp && window.BGMSamples) window.BGMSamples.preloadForStyle(hqPreset).then(() => window.BGMStudio.setRealSamples(true)); /* eslint-disable-next-line */ }, []);
  // keep packs for the current style warm while real mode is on
  uE(() => { if (useRealSmp && window.BGMSamples) window.BGMSamples.preloadForStyle(hqPreset); }, [hqPreset, useRealSmp]);
  const toggleReal = uC(async (b) => {
    setUseRealSmp(b); localStorage.setItem('bgm_realsmp', b ? '1' : '0');
    if (b && window.BGMSamples) await window.BGMSamples.preloadForStyle(hqPreset);
    window.BGMStudio.setRealSamples(b);
    setHq((h) => ({ ...h, qa: null, candidates: null, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale }));
  }, [hqPreset]);
  const refInp = uR(null);
  const regenT = uR(null);
  const raf = uR(null);

  const S = window.BGM_STYLES.find((x) => x.id === st.style) || window.BGM_STYLES[0];
  const t = (k) => window.bgmUI(lang, k);
  const lbl = (kind, id, zh) => window.bgmLabel(kind, id, lang, zh);
  uE(() => { localStorage.setItem('bgm_live_open', liveOpen ? '1' : '0'); }, [liveOpen]);
  uE(() => { localStorage.setItem('bgm_studio_open', studioOpen ? '1' : '0'); }, [studioOpen]);
  uE(() => { localStorage.setItem('bgm_viz_inspector', vizInspectorOpen ? '1' : '0'); }, [vizInspectorOpen]);
  uE(() => { localStorage.setItem('bgm_hist_open', histOpen ? '1' : '0'); }, [histOpen]);

  /* theme + accent css vars */
  uE(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--acc', accent);
    localStorage.setItem('bgm_theme', theme);
    localStorage.setItem('bgm_accent', accent);
  }, [theme, accent]);

  uE(() => { localStorage.setItem('bgm_lang', lang); document.documentElement.setAttribute('lang', lang); }, [lang]);
  uE(() => { localStorage.setItem('bgm_settings', JSON.stringify(st)); }, [st]);

  /* regenerate composition (debounced) and keep playing if active */
  const regen = uC((next, immediate) => {
    const apply = () => {
      const comp = window.BGMEngine.generate(next);
      setCompInfo({ bpm: comp.bpm, bars: comp.bars, loopSec: comp.loopSec });
      if (window.BGMEngine.playing) {
        window.BGMEngine.loop = looping;
        window.BGMEngine.play();
      }
    };
    if (immediate) { if (regenT.current) clearTimeout(regenT.current); apply(); }
    else { if (regenT.current) clearTimeout(regenT.current); regenT.current = setTimeout(apply, 140); }
  }, [looping]);

  /* initial generate */
  uE(() => { regen(st, true); /* eslint-disable-next-line */ }, []);

  /* ---- undo / redo: snapshot of editable params, coalesced on settle ---- */
  const undoRef = uR({ undo: [], redo: [], last: null, suppress: false });
  const applyingHistory = uR(false);
  const [histCount, setHistCount] = uS({ u: 0, r: 0 });
  const paramSnap = uC(() => JSON.stringify({ st, hqPreset, hqPurpose, mixTarget, loudnessNorm, loudTarget, hqInstSwap, hqSectionVars, hqMelody, hqMelodyCustom, hqMelodyOn }), [st, hqPreset, hqPurpose, mixTarget, loudnessNorm, loudTarget, hqInstSwap, hqSectionVars, hqMelody, hqMelodyCustom, hqMelodyOn]);
  // record the pre-change snapshot once a burst of edits settles (debounced)
  uE(() => {
    const H = undoRef.current, cur = paramSnap();
    if (H.last === null) { H.last = cur; return; }
    if (H.last === cur) return;
    if (H.suppress) { H.last = cur; H.suppress = false; return; }
    const tm = setTimeout(() => {
      if (H.last === cur) return;
      H.undo.push(H.last); if (H.undo.length > 120) H.undo.shift();
      H.redo = []; H.last = cur;
      setHistCount({ u: H.undo.length, r: H.redo.length });
    }, 380);
    return () => clearTimeout(tm);
  }, [st, hqPreset, hqPurpose, mixTarget, loudnessNorm, loudTarget, hqInstSwap, hqSectionVars, hqMelody, hqMelodyCustom, hqMelodyOn]);
  const applyParams = uC((snap) => {
    const o = JSON.parse(snap);
    const H = undoRef.current; H.suppress = true; H.last = snap;
    const sv = o.hqSectionVars || {};
    applyingHistory.current = true;   // reuse the history guard so param effect won't clear rerolls
    setSt(o.st);
    if (o.hqPreset) setHqPreset(o.hqPreset);
    if (o.hqPurpose) setHqPurpose(o.hqPurpose);
    if (o.mixTarget) setMixTarget(o.mixTarget);
    if (o.loudnessNorm != null) setLoudnessNorm(o.loudnessNorm);
    if (o.loudTarget !== undefined) setLoudTarget(o.loudTarget);
    if (o.hqInstSwap) setHqInstSwap(o.hqInstSwap);
    if (o.hqMelody) setHqMelody(o.hqMelody);
    if (o.hqMelodyOn != null) setHqMelodyOn(o.hqMelodyOn);
    if (o.hqMelodyCustom) setHqMelodyCustom(o.hqMelodyCustom);
    setHqSectionVars(sv);
    regen(o.st, true);
    setTimeout(() => {
      if (window.BGMStudio.last) {
        window.BGMStudio.sectionVars = JSON.parse(JSON.stringify(sv));
        if (Object.keys(sv).length) window.BGMStudio._applySectionVars();
        setHq((h) => ({ ...h, plan: window.BGMStudio.last.plan, quality: window.BGMStudio.last.quality, qa: null }));
      }
      applyingHistory.current = false;
    }, 90);
  }, [regen]);
  const undo = uC(() => {
    const H = undoRef.current; if (!H.undo.length) return;
    const cur = paramSnap(); const prev = H.undo.pop(); H.redo.push(cur);
    setHistCount({ u: H.undo.length, r: H.redo.length });
    applyParams(prev);
  }, [paramSnap, applyParams]);
  const redo = uC(() => {
    const H = undoRef.current; if (!H.redo.length) return;
    const cur = paramSnap(); const next = H.redo.pop(); H.undo.push(cur);
    setHistCount({ u: H.undo.length, r: H.redo.length });
    applyParams(next);
  }, [paramSnap, applyParams]);
  // keyboard: Cmd/Ctrl+Z = undo, Cmd/Ctrl+Shift+Z or Ctrl+Y = redo
  uE(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      const tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  /* position loop */
  uE(() => {
    function f() { setPos(window.BGMEngine.position()); setHqPos(window.BGMStudio.playing ? window.BGMStudio.position() : 0); raf.current = requestAnimationFrame(f); }
    raf.current = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf.current);
  }, []);

  /* ---- Pro engine v2 (HQ) ---- */
  // Resolve the melody-rules object passed to the Studio engine: preset base
  // merged with any flat custom overrides. 'free' (or no rules global) = null →
  // engine uses the original random-walk path (golden-compatible).
  const hqMelodyRules = () => melodyRulesFor(hqMelody, hqMelodyOn, hqMelodyCustom);
  const hqSettings = () => studioSettings(st, { preset: hqPreset, purpose: hqPurpose, instSwap: hqInstSwap, melodyRules: hqMelodyRules() });
  const hqBase = () => ({ preset: hqPreset, bpm: st.bpm, loopSec: st.loopSec, mood: st.mood, density: st.density, reverb: st.reverb, keyIndex: st.keyIndex, drums: st.drums, moodSeeds: (st.moodSeeds || []).slice(), purpose: hqPurpose, instSwap: Object.assign({}, hqInstSwap), melodyRules: hqMelodyRules() });
  uE(() => { window.BGMStudio.setMixTarget(mixTarget); localStorage.setItem('bgm_mixtarget', mixTarget); }, [mixTarget]);
  uE(() => { localStorage.setItem('bgm_hqpreset', hqPreset); }, [hqPreset]);
  uE(() => {
    try {
      const r = window.BGMStudio.generate(hqSettings());
      // params changed: symbolic plan updates instantly, but the rendered audio
      // is now out of date → mark stale so the regenerate button calls attention.
      setHq((h) => ({ ...h, plan: r.plan, quality: r.quality, qa: null, candidates: null, golden: null, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale }));
      if (!applyingHistory.current) setHqSectionVars({});   // a fresh composition clears any section rerolls (but not during a history apply)
    } catch (e) {}
    /* eslint-disable-next-line */
  }, [st.seed, st.bpm, st.loopSec, st.mood, st.density, st.reverb, st.keyIndex, st.drums, st.moodSeeds, st.hitBeats, st.hitFill, st.mode, hqPreset, hqPurpose, hqInstSwap, mixTarget, loudnessNorm, loudTarget, hqMelody, hqMelodyCustom, hqMelodyOn]);
  // auto-render (debounced) — ONLY keeps an already-playing Studio in sync.
  // Shared top controls also drive Live, so we must never let a Live-only edit
  // spontaneously start Studio playback; if Studio is stopped we just leave it
  // stale (the regenerate button pulses) instead of auto-playing.
  uE(() => {
    if (!autoRender || !hq.stale || hq.busy || !window.BGMStudio.playing) return;
    const id = setTimeout(() => { hqRegenerate(); }, 450);
    return () => clearTimeout(id);
    /* eslint-disable-next-line */
  }, [autoRender, hq.stale, hq.busy]);
  uE(() => { localStorage.setItem('bgm_auto_render', autoRender ? '1' : '0'); }, [autoRender]);
  uE(() => {
    // mixer changes are PREVIEW-ONLY: update live bus gains (if a stems preview
    // is active) and persist. Never marks stale / never triggers a re-render.
    window.BGMStudio.setMixState(mixState);
    localStorage.setItem('bgm_mixstate', JSON.stringify(mixState));
    /* eslint-disable-next-line */
  }, [mixState]);
  const MIX_BUSES = ['DrumBus', 'BassBus', 'MusicBus', 'LeadBus', 'FXBus'];
  const setBus = (bus, patch) => setMixState((m) => ({ ...m, [bus]: { ...(m[bus] || {}), ...patch } }));
  const toggleMute = (bus) => { setBus(bus, { mute: !((mixState[bus] || {}).mute) }); ensurePreview(); };
  const toggleSolo = (bus) => { setBus(bus, { solo: !((mixState[bus] || {}).solo) }); ensurePreview(); };
  const setBusGain = (bus, g) => { setBus(bus, { gain: g }); ensurePreview(); };
  const resetMixer = () => setMixState({});
  const bassCleanup = () => setMixState((m) => ({ ...m, BassBus: { ...(m.BassBus || {}), gain: 0.6 } }));
  const [previewOn, setPreviewOn] = uS(false);
  const [tone, setTone] = uS(() => { try { return JSON.parse(localStorage.getItem('bgm_tone')) || { brightness: 1, warmth: 0, space: 0 }; } catch (e) { return { brightness: 1, warmth: 0, space: 0 }; } });
  uE(() => { window.BGMStudio.setTone(tone); localStorage.setItem('bgm_tone', JSON.stringify(tone)); }, [tone]);
  const setToneParam = (k, v) => { setTone((p) => ({ ...p, [k]: v })); ensurePreview(); };
  const resetTone = () => setTone({ brightness: 1, warmth: 0, space: 0 });
  const buildPreview = async () => {
    setHq((h) => ({ ...h, busy: 'stems' }));
    try {
      if (!window.BGMStudio.last) window.BGMStudio.generate(hqSettings());
      await window.BGMStudio.buildStemsPreview();
      window.BGMStudio.setVol(vol);
      window.BGMStudio.playStems();
      setPreviewOn(true);
      setHq((h) => ({ ...h, busy: null, playing: true }));
      flash(t('mixer_preview_ready'));
    } catch (e) { setHq((h) => ({ ...h, busy: null })); flash(t('toast_exportfail'), true); }
  };
  // first time a mixer control is touched, build the live stems graph so the
  // change is actually audible (one-time render, not per-adjust).
  const ensurePreview = () => { if (previewOn || hq.busy === 'stems' || !window.BGMStudio.last) return; buildPreview(); };

  // render + play (or just re-render while playing). Cancellable by discarding
  // the in-flight result: a newer renderId invalidates an older one.
  const hqRenderPlay = async () => {
    setLastEngine('studio');
    const myId = ++hqRenderId.current;
    setHq((h) => ({ ...h, busy: 'render' }));
    try {
      // preserve section rerolls: when sectionVars are active, render the
      // already-spliced this.last instead of regenerating (which would reset them)
      const hasRerolls = window.BGMStudio.sectionVars && Object.keys(window.BGMStudio.sectionVars).length;
      const g = hasRerolls ? window.BGMStudio.last : window.BGMStudio.generate(hqSettings());
      window.BGMStudio.setVol(vol);
      await window.BGMStudio.render();
      if (myId !== hqRenderId.current) return;            // cancelled / superseded
      const r = await window.BGMStudio.play();
      if (myId !== hqRenderId.current) { window.BGMStudio.stop(); return; }
      setHq((h) => ({ ...h, busy: null, playing: true, stale: false, everRendered: true, plan: g.plan, qa: r.qa, quality: g.quality }));
      setPreviewOn(false);
    } catch (e) { if (myId === hqRenderId.current) { setHq((h) => ({ ...h, busy: null })); flash(t('toast_exportfail'), true); } }
  };
  const hqCancelRender = () => { hqRenderId.current++; window.BGMStudio.stop(); setHq((h) => ({ ...h, busy: null, playing: false })); flash(t('st_cancelled')); };
  const hqRegenerate = () => { if (hq.busy === 'render') return; hqRenderPlay(); };
  // ---- per-section reroll (Studio) ----
  const rerollSec = (name) => {
    if (!window.BGMStudio.last) return;
    window.BGMStudio.rerollSection(name);
    setHqSectionVars(Object.assign({}, window.BGMStudio.sectionVars));
    setHq((h) => ({ ...h, plan: window.BGMStudio.last.plan, quality: window.BGMStudio.last.quality, qa: null, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale }));
  };
  const resetSec = (name) => {
    window.BGMStudio.resetSection(name);
    setHqSectionVars(Object.assign({}, window.BGMStudio.sectionVars));
    setHq((h) => ({ ...h, plan: window.BGMStudio.last.plan, quality: window.BGMStudio.last.quality, qa: null, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale }));
  };
  const hqPlayToggle = async () => {
    if (hq.busy === 'render') { hqCancelRender(); return; }
    if (hq.stale) { hqRenderPlay(); return; }   // stale → regenerate takes priority over stop (one press)
    if (window.BGMStudio.playing) { window.BGMStudio.stop(); setHq((h) => ({ ...h, playing: false })); setPreviewOn(false); return; }
    hqRenderPlay();
  };
  const hqExport = async (kind) => {
    setHq((h) => ({ ...h, busy: kind }));
    try {
      if (!window.BGMStudio.last) window.BGMStudio.generate(hqSettings());
      const tag = `HQ_${hqPreset}_${st.seed}_${mixTarget}`;
      if (kind === 'wav') download(await window.BGMStudio.exportWav(), `BGM_${tag}.wav`);
      else if (kind === 'flac') download(await window.BGMStudio.exportFlac(), `BGM_${tag}.flac`);
      else if (kind === 'ogg') download(await window.BGMStudio.exportOgg(), `BGM_${tag}.ogg`);
      else if (kind === 'mp3') download(await window.BGMStudio.exportMp3(), `BGM_${tag}.mp3`);
      else if (kind === 'json') download(await window.BGMStudio.exportJSON(), `BGM_${tag}.json`);
      else if (kind === 'midi') download(await window.BGMStudio.exportMidi(), `BGM_${tag}.mid`);
      else if (kind === 'stems') { const s = await window.BGMStudio.exportStems(); Object.keys(s).forEach((k, i) => setTimeout(() => download(s[k], `BGM_${tag}_${k}.wav`), i * 500)); }
      else if (kind === 'regions') { const s = await window.BGMStudio.exportRegions(); ['intro', 'loop', 'outro'].filter((k) => s[k]).forEach((k, i) => setTimeout(() => download(s[k], `BGM_${tag}_${k}.wav`), i * 500)); }
      flash(`${t('toast_exported')} ${kind.toUpperCase()}`);
    } catch (e) { flash(e.message === 'mp3-unavailable' ? t('toast_mp3fail') : t('toast_exportfail'), true); }
    setHq((h) => ({ ...h, busy: null }));
  };
  const hqRunTests = async () => { setHq((h) => ({ ...h, busy: 'tests' })); try { const res = await window.BGMStudio.runTests(); setHq((h) => ({ ...h, busy: null, tests: res })); } catch (e) { setHq((h) => ({ ...h, busy: null })); } };

  const hqCandidates = () => { setHq((h) => ({ ...h, busy: 'cand' })); setTimeout(() => { const list = window.BGMGolden.candidates(20, hqBase()); setHq((h) => ({ ...h, busy: null, candidates: list })); }, 20); };
  const hqUseSeed = (seed) => { update({ seed }, true); flash(`${t('seed_lbl')} #${seed}`); };
  const hqExportBest = async () => { if (!hq.candidates || !hq.candidates.length) return; const best = hq.candidates[0]; update({ seed: best.seed }, true); window.BGMStudio.generate({ ...hqSettings(), seed: best.seed }); setHq((h) => ({ ...h, busy: 'wav' })); try { download(await window.BGMStudio.exportWav(), `BGM_BEST_${best.seed}.wav`); flash(`${t('cand_best')} #${best.seed}`); } catch (e) { flash(t('toast_exportfail'), true); } setHq((h) => ({ ...h, busy: null })); };
  const hqGolden = () => { setHq((h) => ({ ...h, busy: 'golden' })); setTimeout(() => { let baseline = null; try { baseline = JSON.parse(localStorage.getItem('bgm_golden_baseline_' + hqPreset) || 'null'); } catch (e) {} const res = window.BGMGolden.regression(baseline, hqBase()); setHq((h) => ({ ...h, busy: null, golden: res })); }, 20); };
  const hqSaveBaseline = () => { if (hq.golden) { localStorage.setItem('bgm_golden_baseline_' + hqPreset, JSON.stringify(hq.golden.snapshot)); flash(t('gold_save')); } };
  const hqRefFile = async (file) => {
    if (!file) return; setHq((h) => ({ ...h, busy: 'ref' }));
    try {
      const profile = await window.BGMReference.analyzeFile(file);
      window.BGMStudio.generate(hqSettings());
      const r = await window.BGMStudio.render();
      const gen = window.BGMReference.profileFromChannels(r.channels, r.sr, window.BGMStudio.last.plan.bpm);
      const report = window.BGMReference.compare(profile, gen);
      setHq((h) => ({ ...h, busy: null, ref: { name: profile.name, report } }));
    } catch (e) { setHq((h) => ({ ...h, busy: null })); flash(t('toast_decodefail'), true); }
  };

  const update = (patch, immediate) => {
    setSt((prev) => { const next = { ...prev, ...patch }; regen(next, immediate); return next; });
  };

  const selectStyle = (id) => {
    const ns = window.BGM_STYLES.find((x) => x.id === id);
    update({ style: id, bpm: ns.bpm, reverb: ns.reverb, mode: 'auto' }, true);
  };

  const play = () => {
    setLastEngine('live');
    window.BGMEngine.setMasterVol(vol);
    window.BGMEngine.loop = looping;
    window.BGMEngine.onEnd = () => setPlaying(false);
    window.BGMEngine.generate(st);
    window.BGMEngine.play();
    setPlaying(true);
  };
  const stop = () => { window.BGMEngine.stop(); setPlaying(false); };
  const toggleLoop = () => { const v = !looping; setLooping(v); window.BGMEngine.setLoop(v); };
  // Single-key shortcuts. Space = play/stop whichever engine was used last (Live or Studio),
  // R = record that engine's settings to the history, D = roll a new seed. Skipped while typing, on a
  // focused button (Space already presses it) and with modifier keys, so they never fight another control.
  const keyActions = uR({});
  keyActions.current = {
    Space: () => {
      if (lastEngine === 'studio') hqPlayToggle();
      else if (playing) stop();
      else play();
    },
    KeyR: () => {
      if (lastEngine === 'studio') { if (!hq.busy) recordHistory('pro'); }
      else recordHistory('v1');
    },
    KeyD: () => dice()
  };
  const [kbdOpen, setKbdOpen] = uS(false);
  uE(() => {
    const onKey = (e) => {
      const el = e.target;
      const tag = (el && el.tagName) || '';
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (el && el.isContentEditable);
      // ? (Shift + / on most layouts) opens the shortcut sheet
      if (e.key === '?' && !typing && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault(); setKbdOpen((v) => !v); return;
      }
      const act = keyActions.current[e.code];
      if (!act || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (typing || /^(BUTTON|A)$/.test(tag)) return;
      e.preventDefault(); // Space would scroll the page
      act();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const dice = () => { const seed = Math.floor(Math.random() * 99999); update({ seed }, true); };
  const recordV1 = () => recordHistory('v1');
  const recordPro = () => recordHistory('pro');
  const toggleMood = (id) => {
    setSt((prev) => {
      const cur = prev.moodSeeds || [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      const ns = { ...prev, moodSeeds: next };
      regen(ns, true); return ns;
    });
  };

  uE(() => { window.BGMEngine.setMasterVol(vol); }, [vol]);

  const onFile = async (file) => {
    setBusy('decoding');
    try {
      const res = await window.BGMInput.load(file, (p) => setBusy(p));
      setInfo(res.info); setPeaks(res.peaks);
      setBusy(null);
      const next = { ...st, sourceMix: st.sourceMix > 0 ? st.sourceMix : 0.5 };
      setSt(next); regen(next, true);
      flash(t('toast_loaded'));
    } catch (e) {
      setBusy(null);
      flash(t('toast_decodefail'), true);
    }
  };
  const clearSource = () => { window.BGMInput.clear(); setInfo(null); setPeaks(null); update({ sourceMix: 0 }, true); };

  const flash = (msg, err) => { setToast({ msg, err }); setTimeout(() => setToast(null), 3200); };

  /* ---- generation history (params-only snapshots; no audio stored) ---- */
  uE(() => { try { localStorage.setItem('bgm_history', JSON.stringify(history)); } catch (e) {} }, [history]);
  // cap the list at HIST_MAX, but never drop a starred entry to make room
  const capHistory = (list) => {
    let room = Math.max(0, HIST_MAX - list.filter((e) => e.fav).length);
    return list.filter((e) => e.fav || room-- > 0);
  };
  const nextSeq = () => { let n = parseInt(localStorage.getItem('bgm_seq') || '0', 10) + 1; localStorage.setItem('bgm_seq', String(n)); return n; };
  const recordHistory = (engine, stSnap) => {
    const snapSt = { ...(stSnap || st) };
    const entry = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), seq: nextSeq(), ts: Date.now(), engine,
      snap: { st: snapSt, hqPreset, hqPurpose, mixTarget, loudnessNorm, loudTarget, instSwap: JSON.parse(JSON.stringify(hqInstSwap || {})), sectionVars: JSON.parse(JSON.stringify(hqSectionVars || {})), melodyPreset: hqMelody, melodyCustom: JSON.parse(JSON.stringify(hqMelodyCustom || {})), melodyOn: hqMelodyOn, mixState: JSON.parse(JSON.stringify(mixState || {})), tone: JSON.parse(JSON.stringify(tone || {})), useRealSmp, intensity: hqIntensity, liveIntensity, loop: hqLoop, liveLoop, speed: { liveRate, liveSpMode, hqRate, hqSpMode } },
      quality: (engine === 'pro' && hq.quality) ? { commercial: hq.quality.commercialReadinessScore, pass: hq.quality.pass } : null
    };
    setHistory((prev) => capHistory([entry, ...prev]));
    flash(t('toast_recorded'));
  };
  const applyHistory = (it) => {
    const sv = it.snap.sectionVars || {};
    applyingHistory.current = true;
    setSt(it.snap.st);
    if (it.snap.hqPreset) setHqPreset(it.snap.hqPreset);
    if (it.snap.hqPurpose) setHqPurpose(it.snap.hqPurpose);
    setHqInstSwap(it.snap.instSwap || {});
    if (it.snap.melodyPreset) setHqMelody(it.snap.melodyPreset);
    if (it.snap.melodyOn != null) setHqMelodyOn(it.snap.melodyOn);
    if (it.snap.melodyCustom) setHqMelodyCustom(it.snap.melodyCustom);
    if (it.snap.mixTarget) setMixTarget(it.snap.mixTarget);
    if (it.snap.loudnessNorm != null) setLoudnessNorm(it.snap.loudnessNorm);
    if (it.snap.loudTarget !== undefined) setLoudTarget(it.snap.loudTarget);
    setMixState(it.snap.mixState || {});
    if (it.snap.tone) setTone(Object.assign({ brightness: 1, warmth: 0, space: 0 }, it.snap.tone));
    if (typeof it.snap.intensity === 'number') setHqIntensity(it.snap.intensity);
    if (typeof it.snap.liveIntensity === 'number') setLiveIntensity(it.snap.liveIntensity);
    setHqLoop(it.snap.loop || null);
    setLiveLoop(it.snap.liveLoop || null);
    if (typeof it.snap.useRealSmp === 'boolean' && it.snap.useRealSmp !== useRealSmp) {
      setUseRealSmp(it.snap.useRealSmp); localStorage.setItem('bgm_realsmp', it.snap.useRealSmp ? '1' : '0');
      const pre = it.snap.useRealSmp && window.BGMSamples ? window.BGMSamples.preloadForStyle(it.snap.hqPreset || hqPreset) : Promise.resolve();
      pre.then(() => window.BGMStudio.setRealSamples(it.snap.useRealSmp));
    }
    setHqSectionVars(sv);
    if (it.snap.speed) {
      const sp = it.snap.speed;
      setLiveRate(sp.liveRate || 1); setLiveSpMode(sp.liveSpMode || 'tempo');
      setHqRate(sp.hqRate || 1); setHqSpMode(sp.hqSpMode || 'tape');
      window.BGMEngine.setSpeed(sp.liveRate || 1, sp.liveSpMode || 'tempo');
      window.BGMStudio.setSpeed(sp.hqRate || 1, sp.hqSpMode || 'tape');
    }
    regen(it.snap.st, true);
    // re-apply section rerolls after the param effect regenerates Studio
    // (deterministic: same seed + reroll counts reproduce the exact splice)
    setTimeout(() => {
      if (window.BGMStudio.last && Object.keys(sv).length) {
        window.BGMStudio.sectionVars = JSON.parse(JSON.stringify(sv));
        window.BGMStudio._applySectionVars();
        setHq((h) => ({ ...h, plan: window.BGMStudio.last.plan, quality: window.BGMStudio.last.quality, qa: null }));
      }
      applyingHistory.current = false;
    }, 90);
    flash(t('hist_apply'));
  };
  // share links: the entry's settings in the URL hash (share.js); opening one applies it once
  const shareHistory = (it) => {
    const link = window.BGMShare.linkFor(it);
    const fallback = () => { window.prompt(t('hist_share'), link); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(() => flash(t('toast_share_copied')), fallback);
    } else fallback();
  };
  uE(() => {
    if (!window.BGMShare || !location.hash.startsWith(window.BGMShare.PREFIX)) return;
    const shared = window.BGMShare.fromHash(location.hash);
    // drop the hash either way, so a reload does not apply it again
    window.history.replaceState(null, '', location.pathname + location.search);   // (`history` here is the list state)
    if (!shared) { flash(t('toast_share_bad'), true); return; }
    const t0 = setTimeout(() => {
      applyHistory({ engine: shared.engine, snap: { ...shared.snap, st: { ...DEFAULTS, ...shared.snap.st } } });
      if (shared.engine === 'pro') setLastEngine('studio'); else setLastEngine('live');
      flash(t('toast_share_applied'));
    }, 0);
    return () => clearTimeout(t0);
  }, []);
  const removeHistory = (id) => setHistory((prev) => prev.filter((e) => e.id !== id));
  // a name the user gives an entry (empty clears it, back to the automatic "style · BPM" label)
  const renameHistory = (id, name) => {
    const clean = String(name || '').trim().slice(0, 60);
    setHistory((prev) => prev.map((e) => {
      if (e.id !== id || (e.name || '') === clean) return e;
      const next = { ...e };
      if (clean) next.name = clean; else delete next.name;
      return next;
    }));
  };
  // tags: words starting with # or separated by spaces/commas; at most 8, each at most 20 characters,
  // duplicates dropped regardless of case; an empty field removes the tags
  const tagHistory = (id, text) => {
    const tags = [];
    String(text || '').split(/[\s,，、]+/).forEach((w) => {
      const tag = w.replace(/^#+/, '').slice(0, 20);
      if (tag && tags.length < 8 && !tags.some((x) => x.toLowerCase() === tag.toLowerCase())) tags.push(tag);
    });
    setHistory((prev) => prev.map((e) => {
      if (e.id !== id) return e;
      const before = Array.isArray(e.tags) ? e.tags : [];
      if (before.join('\n') === tags.join('\n')) return e;
      const next = { ...e };
      if (tags.length) next.tags = tags; else delete next.tags;
      return next;
    }));
  };
  const toggleFavHistory = (id) => setHistory((prev) => prev.map((e) => (e.id === id ? { ...e, fav: !e.fav } : e)));
  // Clear keeps starred entries; only remove them one by one
  const clearHistory = () => setHistory((prev) => prev.filter((e) => e.fav));
  const exportHistory = () => {
    const blob = new Blob([JSON.stringify({ schema: 'bgm-studio-history/1', exportedAt: new Date().toISOString(), count: history.length, items: history }, null, 2)], { type: 'application/json' });
    download(blob, `BGM_history_${localDate()}.json`);
  };
  const importHistory = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      const items = Array.isArray(data) ? data : data.items;
      if (!Array.isArray(items)) throw new Error('bad');
      const valid = items.filter((e) => e && e.snap && e.snap.st && e.engine);
      if (!valid.length) throw new Error('empty');
      setHistory((prev) => {
        const byId = {}; prev.forEach((e) => { byId[e.id] = 1; });
        const add = valid.filter((e) => !byId[e.id]);
        return capHistory([...add, ...prev].sort((a, b) => b.ts - a.ts));
      });
      flash(t('toast_imported'));
    } catch (e) { flash(t('toast_importfail'), true); }
  };
  // Batch export: render Live entries (in list order, at most BATCH_MAX) offline into one ZIP of WAVs.
  // Each entry renders on its own copy of the Live engine, so the current track and playback stay untouched.
  // One Studio history entry as a WAV, rendered on a copy of the Studio engine so the song that is loaded
  // or playing stays as it is. What the entry leaves out falls back to the current settings, as applying it would.
  const studioEntryWav = async (snap) => {
    const s = Object.create(window.BGMStudio);
    const sp = snap.speed || {};
    const realSmp = typeof snap.useRealSmp === 'boolean' ? snap.useRealSmp : useRealSmp;
    const preset = snap.hqPreset || hqPreset;
    if (realSmp && window.BGMSamples) await window.BGMSamples.preloadForStyle(preset);
    const lt = snap.loudTarget !== undefined ? snap.loudTarget : loudTarget;
    Object.assign(s, {
      mixTarget: snap.mixTarget || mixTarget,
      loudnessNorm: snap.loudnessNorm != null ? !!snap.loudnessNorm : loudnessNorm,
      loudnessTarget: lt ? { lufs: lt.lufs, tp: lt.tp } : null,
      mixState: JSON.parse(JSON.stringify(snap.mixState || {})), _mixApply: {},
      toneState: Object.assign({ brightness: 1, warmth: 0, space: 0 }, snap.tone || tone),
      intensity: Math.max(0, Math.min(1, typeof snap.intensity === 'number' ? snap.intensity : hqIntensity)),
      useRealSamples: !!realSmp,
      rate: snap.speed ? Math.max(0.25, Math.min(4, sp.hqRate || 1)) : (window.BGMStudio.rate || 1),
      speedMode: snap.speed ? (sp.hqSpMode === 'tempo' ? 'tempo' : 'tape') : window.BGMStudio.speedMode,
      loopRegion: null, lastRender: null, stemBuffers: null, sectionVars: {}
    });
    const melody = snap.melodyPreset || hqMelody;
    const melodyOn = snap.melodyOn != null ? snap.melodyOn : hqMelodyOn;
    const custom = snap.melodyCustom || hqMelodyCustom;
    s.generate(studioSettings({ ...DEFAULTS, ...snap.st }, { preset, purpose: snap.hqPurpose || hqPurpose, instSwap: snap.instSwap || {}, melodyRules: melodyRulesFor(melody, melodyOn, custom) }));
    const sv = snap.sectionVars || {};
    if (Object.keys(sv).length) { s.sectionVars = JSON.parse(JSON.stringify(sv)); s._applySectionVars(); }
    if (snap.loop) { const p = s.last.plan; s.loopRegion = { start: snap.loop.startBar * p.barSec, end: snap.loop.endBar * p.barSec }; }
    return s.exportWav();
  };
  // The listed history entries (Live and Studio, in list order, up to BATCH_MAX) as WAVs in one ZIP
  const batchExport = async (items) => {
    const list = items.filter((it) => it.engine === 'v1' || it.engine === 'pro').slice(0, BATCH_MAX);
    if (!list.length || batch) return;
    setBatch({ done: 0, total: list.length });
    try {
      const files = [];
      for (const it of list) {
        let blob;
        if (it.engine === 'pro') blob = await studioEntryWav(it.snap);
        else {
          const eng = Object.create(window.BGMEngine);
          const sp = it.snap.speed || {};
          eng.rate = sp.liveRate || 1;
          eng.speedMode = sp.liveSpMode === 'tape' ? 'tape' : 'tempo';
          if (typeof it.snap.liveIntensity === 'number') eng.intensity = it.snap.liveIntensity;
          eng.loopBars = it.snap.liveLoop || null;   // the entry's own A–B loop, not the one set on screen now
          eng.generate({ ...DEFAULTS, ...it.snap.st });
          blob = await eng.exportWav();
        }
        const seq = it.seq != null ? String(it.seq).padStart(3, '0') + '_' : '';
        files.push({ name: `${seq}${window.BGMZip.safeName(it.label)}_${it.snap.st.bpm}bpm.wav`, data: new Uint8Array(await blob.arrayBuffer()) });
        setBatch({ done: files.length, total: list.length });
      }
      download(new Blob([window.BGMZip.make(files)], { type: 'application/zip' }), `BGM_batch_${localDate()}.zip`);
      flash(t('toast_batch_done').replace('{n}', String(files.length)));
    } catch (e) {
      flash(t('toast_exportfail'), true);
    }
    setBatch(null);
  };
  const histView = history.map((e) => {
    const sn = e.snap.st, isPro = e.engine === 'pro';
    const sObj = window.BGM_STYLES.find((x) => x.id === sn.style);
    const styleName = isPro ? ((window.BGM_PRESETS[e.snap.hqPreset] || {}).name || e.snap.hqPreset) : (sObj ? sObj.name : sn.style);
    const styleKey = isPro ? 'pro:' + e.snap.hqPreset : 'v1:' + sn.style;
    const keyName = (window.BGM_KEYS[sn.keyIndex] || 'C') + (modeLabel(sn.mode) ? ' ' + modeLabel(sn.mode) : '');
    const chips = [`${sn.bpm} BPM`, `${sn.loopSec}s`, `mood ${Math.round(sn.mood * 100)}%`, `dens ${Math.round(sn.density * 100)}%`, `rev ${Math.round(sn.reverb * 100)}%`, keyName, `#${sn.seed}`, `drums ${sn.drums === false ? 'off' : 'on'}`];
    if (sn.moodSeeds && sn.moodSeeds.length) chips.push('seeds ' + sn.moodSeeds.length);
    if (!isPro && sn.progression) chips.push('♫ ' + sn.progression);
    if (sn.hitBeats && sn.hitBeats.length) chips.push('💥 ' + sn.hitBeats.length + (sn.hitFill ? '+🥁' : ''));
    if (isPro) { chips.push((window.BGMMixTargets.PROFILES[e.snap.mixTarget] || {}).name || e.snap.mixTarget); if (e.quality) chips.push('★ ' + e.quality.commercial); }
    const ms = e.snap.mixState || {}; if (Object.keys(ms).some((b) => ms[b] && (ms[b].mute || ms[b].solo || (ms[b].gain != null && ms[b].gain !== 1)))) chips.push('🎚 ' + t('mixer_h'));
    const autoLabel = styleName + ' · ' + sn.bpm + ' BPM';
    const tags = Array.isArray(e.tags) ? e.tags.filter((x) => typeof x === 'string' && x) : [];   // imported files may carry anything
    return { ...e, label: e.name || autoLabel, autoLabel, chips, styleKey, styleName, tags };
  });

  const doExport = async (fmt) => {
    setExporting(fmt);
    try {
      window.BGMEngine.generate(st);
      const stamp = `${S.id}_${st.bpm}bpm_${Math.round(compInfo ? compInfo.loopSec : st.loopSec)}s`;
      if (fmt === 'wav') { const b = await window.BGMEngine.exportWav(); download(b, `BGM_${stamp}.wav`); }
      else { const b = await window.BGMEngine.exportMp3(); download(b, `BGM_${stamp}.mp3`); }
      flash(`${t('toast_exported')} ${fmt.toUpperCase()}`);
    } catch (e) {
      flash(e.message === 'mp3-unavailable' ? t('toast_mp3fail') : t('toast_exportfail'), true);
    }
    setExporting(null);
  };

  const mp3Ready = !!window.lamejs;
  // Ogg Opus needs the browser's WebCodecs Opus encoder (not in every Safari)
  const [oggReady, setOggReady] = uS(false);
  uE(() => { if (window.BGMOgg) window.BGMOgg.supported().then(setOggReady); }, []);
  const loopLabel = compInfo ? `${compInfo.loopSec.toFixed(1)}s · ${compInfo.bars} ${t('bars')}` : '—';

  const liveStatus = (
    <span className="eb-pill">
      <span className={'viz-dot' + (playing ? ' on' : '')} />
      {playing ? `${S.emoji} ${S.name} · ${st.bpm} BPM` : `${S.emoji} ${S.name} · ${st.bpm} BPM · ${loopLabel}`}
    </span>
  );
  const studioBusyText = hq.busy === 'render' ? t('hq_render') : hq.busy === 'tests' ? t('st_testing')
    : hq.busy === 'cand' ? t('st_cand') : hq.busy === 'golden' ? t('st_golden') : hq.busy === 'ref' ? t('st_ref')
    : (hq.busy === 'wav' || hq.busy === 'flac' || hq.busy === 'ogg' || hq.busy === 'midi' || hq.busy === 'mp3' || hq.busy === 'json' || hq.busy === 'stems') ? t('st_export') : null;
  const studioPresetName = (window.BGM_PRESETS[hqPreset] || {}).name || hqPreset;
  const hqSectionNames = (window.BGMStudio.last && hq.plan) ? window.BGMStudio.sectionNames() : [];
  const studioMix = (window.BGMMixTargets.PROFILES[mixTarget] || {}).name || mixTarget;
  const studioStatus = (
    <span className="eb-pill">
      {studioBusyText ? (
        <React.Fragment><span className="spinner xs" />{studioBusyText}</React.Fragment>
      ) : hq.playing ? (
        <React.Fragment><span className="viz-dot on" />{studioPresetName} · {window.BGMStudio.ENGINE_VERSION}</React.Fragment>
      ) : (
        <React.Fragment><span className="viz-dot" />{studioPresetName} · {studioMix}{hq.quality ? ` · ★${hq.quality.commercialReadinessScore}` : ''}</React.Fragment>
      )}
    </span>
  );

  return (
    <div className="app">
      {window.Pet && <window.Pet enabled={petOn} petId={petId} playing={playing || hq.playing} engine={hq.playing ? 'studio' : 'live'} style={hq.playing ? hqPreset : st.style} bpm={st.bpm} busy={hq.busy} />}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◐</span>
          <div>
            <div className="brand-name">BGM STUDIO</div>
            <div className="brand-sub">{t('brand_sub')}</div>
          </div>
        </div>
        <div className="top-actions">
          <div className="undo-grp">
            <button className="icon-btn" onClick={undo} disabled={!histCount.u} title={t('undo') + ' (Ctrl/⌘+Z)'}>↶</button>
            <button className="icon-btn" onClick={redo} disabled={!histCount.r} title={t('redo') + ' (Ctrl/⌘+⇧+Z)'}>↷</button>
          </div>
          <button className="icon-btn" onClick={() => setSettingsOpen(true)} title={t('set_h')}>⚙</button>
        </div>
      </header>

      <GlobalMonitor t={t} idleStyle={idleStyle} lastEngine={lastEngine} undoRedo={{ onUndo: undo, onRedo: redo, canUndo: !!histCount.u, canRedo: !!histCount.r }} controls={{
        live: { playing, looping, onPlay: () => (playing ? stop() : play()), onRecord: recordV1, onLoop: toggleLoop,
          pos, durationSec: (window.BGMEngine.comp ? window.BGMEngine.comp.loopSec : (st.loopSec || 30)) / liveRate, onSeek: liveSeek, rate: liveRate, onSpeed: liveSpeed },
        studio: { busy: hq.busy, playing: hq.playing, stale: hq.stale, autoRender, mp3Ready,
          onPlay: hqPlayToggle, onRecord: recordPro, onWav: () => hqExport('wav'), onStems: () => hqExport('stems'),
          onJson: () => hqExport('json'), onMp3: () => hqExport('mp3'), onTests: hqRunTests, onAuto: () => setAutoRender((v) => !v),
          pos: hqPos, durationSec: (window.BGMStudio.last ? window.BGMStudio.last.plan.loopSec : (st.loopSec || 30)) / hqRate, onSeek: hqSeek, rate: hqRate, onSpeed: hqSpeed }
      }} />
      {/* idle re-render on style change */}
      <span style={{ display: 'none' }}>{idleStyle}</span>

      <PromptBar t={t} lang={lang} onApply={(patch, r) => {
        update(patch, true);
        flash(t('pb_applied') + ' · ' + r.matches.map((m) => m.label).join(' · '));
      }} />

      <EngineBanner kind="live" name={t('live_name')} desc={t('live_desc')} open={liveOpen} onToggle={() => setLiveOpen((v) => !v)} status={liveStatus} />
      {liveOpen && (<React.Fragment>
      <main className="grid">
        {/* LEFT — styles + purpose */}
        <section className="panel col-left">
          <h2 className="ph">{t('styles_h')} <span className="ph-sub">{t('styles_sub')}</span><InfoDot id="style" lang={lang} howLabel={t('help_how')} /></h2>
          <StyleGrid styles={window.BGM_STYLES} selected={st.style} onSelect={selectStyle} lang={lang} />
          <p className="style-blurb">{window.bgmBlurb(S.id, lang, S.blurb)}</p>
          <h2 className="ph">{t('purpose_h')} <span className="ph-sub">{t('purpose_sub')}</span><InfoDot id="purpose" lang={lang} howLabel={t('help_how')} /></h2>
          <PurposePicker purposes={window.BGM_PURPOSES} value={st.purpose} onChange={(v) => update({ purpose: v }, true)} lang={lang} />
          {st.purpose === 'game' && (
            <div className="game-genres">
              <div className="gg-label">{t('game_type')} <span>{t('game_type_sub')}</span></div>
              <div className="chips">
                {window.BGM_GAME_GENRES.map((g) => (
                  <button key={g.id} className={'chip gg' + (st.gameGenre === g.id ? ' on' : '')} onClick={() => update({ gameGenre: g.id }, true)}>
                    <span>{g.emoji}</span>{lbl('genres', g.id, g.name)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* CENTER — stage + params */}
        <section className="panel col-mid">
          <div className="stage">
            <div className="viz-frame">
              <VizPanel engine="live" t={t} lang={lang}
                extra={{ bpm: st.bpm, styleLabel: S.name, loopSec: compInfo ? compInfo.loopSec : st.loopSec,
                  remix: info ? { name: info.name, slices: info.slices, peaks: peaks, duration: info.duration, mix: st.sourceMix, shift: st.sourceShift } : null }} />
            </div>
            <SeekBar pos={pos} durationSec={(window.BGMEngine.comp ? window.BGMEngine.comp.loopSec : (st.loopSec || 30)) / liveRate} onSeek={liveSeek} disabled={!window.BGMEngine.comp} />
            <div className="transport">
              <button className="btn-primary big" onClick={recordV1} title={t('kbd_record')}>
                <span className="dice">●</span> {t('record_btn')}
              </button>
              <button className={'btn-play' + (playing ? ' on' : '')} onClick={playing ? stop : play} title={t('kbd_space')}>
                {playing ? '◼ ' + t('stop') : '▶ ' + t('play')}
              </button>
              <button className={'btn-loop' + (looping ? ' on' : '')} onClick={toggleLoop}>
                ⟳ {looping ? t('loop_on') : t('loop_off')}
              </button>
            </div>
            {compInfo && compInfo.bars > 1 && (() => {
              const bars = compInfo.bars;
              const a = liveLoop ? Math.min(liveLoop.startBar, bars - 1) : 0;
              const b = liveLoop ? Math.max(a + 1, Math.min(liveLoop.endBar, bars)) : bars;
              // the whole piece is no region at all
              const pick = (x, y) => setLiveLoop(x <= 0 && y >= bars ? null : { startBar: x, endBar: y });
              const nums = Array.from({ length: bars }, (_, i) => i);
              return (
                <div className="seq-ctls live-ab" title={t('live_ab_tip')}>
                  <span className="seq-lbl">{t('live_ab_h')}</span>
                  <label className="seq-lbl">{t('seq_from')}
                    <select className="live-ab-from" value={a} onChange={(e) => { const x = +e.target.value; pick(x, Math.max(b, x + 1)); }}>
                      {nums.map((i) => <option key={i} value={i}>{t('live_ab_bar').replace('{n}', String(i + 1))}</option>)}
                    </select>
                  </label>
                  <label className="seq-lbl">{t('seq_to')}
                    <select className="live-ab-to" value={b} onChange={(e) => { const y = +e.target.value; pick(Math.min(a, y - 1), y); }}>
                      {nums.map((i) => <option key={i} value={i + 1}>{t('live_ab_bar').replace('{n}', String(i + 1))}</option>)}
                    </select>
                  </label>
                  {liveLoop && <button className="ms-clear inline live-ab-clear" onClick={() => setLiveLoop(null)}>{t('seq_whole')}</button>}
                </div>
              );
            })()}
            <SpeedRow rate={liveRate} onSpeed={liveSpeed} mode={liveSpMode} onMode={liveSpeedMode} t={t} label={<span>{t('speed_h')}<InfoDot id="speed" lang={lang} howLabel={t('help_how')} /></span>} />
            <HitSync engine="live" lang={lang} setting={st.bpm} played={compInfo ? compInfo.bpm : st.bpm} beatsPerBar={S.beats || 4} rate={liveRate} t={t}
              onApply={(bpm) => { update({ bpm }, true); flash(t('sync_applied').replace('{bpm}', String(bpm))); }}
              accents={st.hitBeats || []} onAccent={(beats) => update({ hitBeats: beats }, true)}
              fill={!!st.hitFill} onFill={(on) => update({ hitFill: on }, true)} />
            <div className="adaptive">
              <div className="ms-label">{t('layer_h')}<InfoDot id="adaptive" lang={lang} howLabel={t('help_how')} /><span className="tone-live-tag">⚡ {t('tone_live')}</span></div>
              <div className="adaptive-row">
                <input className="adaptive-slider" type="range" min="0" max="1" step="0.01" value={liveIntensity} onChange={(e) => setLiveIntensity(parseFloat(e.target.value))} />
                <span className="adaptive-val">{Math.round(liveIntensity * 100)}%</span>
              </div>
              <div className="adaptive-layers">
                {['harmony', 'bass', 'drums', 'lead'].map((b) => {
                  const g = window.BGMEngine._layerGain ? window.BGMEngine._layerGain(b) : 1;
                  return <span key={b} className={'alayer' + (g > 0.5 ? ' on' : g > 0.02 ? ' partial' : '')}>{t('llayer_' + b)}</span>;
                })}
              </div>
            </div>
          </div>

          <div className="moodseeds">
            <div className="ms-head">
              <span className="ms-title">{t('mood_h')} <span className="ms-sub">{t('mood_sub')}</span></span>
              {st.moodSeeds && st.moodSeeds.length > 0 &&
                <button className="ms-clear" onClick={() => update({ moodSeeds: [] }, true)}>{t('mood_clear')} ({st.moodSeeds.length})</button>}
            </div>
            <div className="ms-chips">
              {window.BGM_MOODS.map((m) => (
                <button key={m.id} className={'ms-chip' + (st.moodSeeds && st.moodSeeds.includes(m.id) ? ' on' : '')} onClick={() => toggleMood(m.id)}>
                  <span className="ms-emo">{m.emoji}</span>{lbl('moods', m.id, m.name)}
                </button>
              ))}
            </div>
            {st.moodSeeds && st.moodSeeds.length > 1 &&
              <div className="ms-blend">🧬 {t('mood_blend')}：{st.moodSeeds.map((id) => lbl('moods', id, window.BGM_MOODS.find((m) => m.id === id).name)).join(' + ')}</div>}
          </div>

          <div className="moodseeds">
            <div className="ms-head">
              <span className="ms-title">{t('inst_h')}<InfoDot id="instSwap" lang={lang} howLabel={t('help_how')} /> <span className="ms-sub">{t('inst_sub')}</span></span>
              {st.instSwap && Object.keys(st.instSwap).length > 0 &&
                <button className="ms-clear" onClick={() => update({ instSwap: {} }, true)}>{t('mood_clear')} ({Object.keys(st.instSwap).length})</button>}
            </div>
            <InstSwap engine="live" value={st.instSwap || {}} onChange={(next) => update({ instSwap: next }, true)} t={t} lang={lang} defaults={(window.BGM_STYLES.find((s) => s.id === st.style) || {}).inst || {}} />
          </div>

          <ParamControls st={st} update={update} dice={dice} t={t} lang={lang} loopLabel={loopLabel} live />
        </section>

        {/* RIGHT — remix + export */}
        <section className="panel col-right">
          <h2 className="ph">{t('remix_h')} <span className="ph-sub">{t('remix_sub')}</span><InfoDot id="sourceMix" lang={lang} howLabel={t('help_how')} /></h2>
          <Dropzone onFile={onFile} busy={busy} info={info} onClear={clearSource} peaks={peaks} t={t} />
          {info && (
            <div className="remix-ctls">
              <Knob label={t('src_mix')} info="sourceMix" lang={lang} howLabel={t('help_how')} value={st.sourceMix} min={0} max={1} step={0.01} onChange={(v) => update({ sourceMix: v })} fmt={(v) => Math.round(v * 100) + '%'} />
              <Knob label={t('src_shift')} info="sourceShift" lang={lang} howLabel={t('help_how')} value={st.sourceShift} min={-12} max={12} step={1} onChange={(v) => update({ sourceShift: v })} fmt={(v) => (v > 0 ? '+' : '') + v + ' ' + t('semi')} sub={t('src_note')} />
            </div>
          )}
          {!info && <p className="hint-text">{t('remix_hint')}</p>}

          <h2 className="ph">{t('output_h')}<InfoDot id="exportWav" lang={lang} howLabel={t('help_how')} /></h2>
          <div className="export-row">
            <button className="btn-export" disabled={exporting} onClick={() => doExport('wav')}>
              {exporting === 'wav' ? <span className="spinner sm" /> : '⤓'} WAV
            </button>
            <button className="btn-export" disabled={exporting || !mp3Ready} onClick={() => doExport('mp3')}>
              {exporting === 'mp3' ? <span className="spinner sm" /> : '⤓'} MP3
            </button>
          </div>
          <p className="hint-text small">{t('export_hint')}</p>
        </section>
      </main>

      {/* generation history — independent of both engine zones */}
      </React.Fragment>)}
      <EngineBanner kind="history" name={t('hist_h')} desc={t('studio_visual_sub')} open={histOpen} onToggle={() => setHistOpen((v) => !v)} status={<span className="eb-pill">{history.length} {t('hist_records') || ''}</span>} />
      {histOpen && (
      <section className="panel hist-panel">
        <HistoryPanel items={histView} lang={lang} t={t} onApply={applyHistory} onRemove={removeHistory} onClear={clearHistory} onToggleFav={toggleFavHistory} onShare={shareHistory} onRename={renameHistory} onTag={tagHistory} onBatchExport={batchExport} batch={batch} batchMax={BATCH_MAX} onExport={exportHistory} onImport={importHistory} />
      </section>
      )}

      {/* Studio engine — HQ */}
      <EngineBanner kind="studio" name={t('studio_name')} desc={t('studio_desc')} version={window.BGMStudio.ENGINE_VERSION} open={studioOpen} onToggle={() => setStudioOpen((v) => !v)} status={studioStatus} />
      {studioOpen && (
      <section className="panel hq-panel">
        <div className="hq-head">
          <div className="hq-title">
            <span className="hq-badge">STUDIO</span>
            <span className="hq-ver">{window.BGMStudio.ENGINE_VERSION}</span>
            <div>
              <div className="hq-name">{t('hq_h')}</div>
              <div className="hq-sub">{t('hq_sub')}</div>
            </div>
            <button className="guide-btn" onClick={() => setHelpTopic('pro')}>? {t('guide_btn')}</button>
          </div>
          <div className="hq-actions">
            <button className={'btn-play' + (hq.playing ? ' on' : '') + (hq.busy === 'render' ? ' cancelling' : '') + (hq.stale && hq.busy !== 'render' ? ' stale-regen' : '')} onClick={hqPlayToggle}>
              {hq.busy === 'render' ? <React.Fragment><span className="spinner sm" /> {t('st_cancel')}</React.Fragment>
                : hq.stale ? '↻ ' + t('regenerate')
                : hq.playing ? '◼ ' + t('stop') : '▶ ' + t('hq_play')}
            </button>
            {hq.stale && hq.playing && hq.busy !== 'render' && (
              <button className="btn-play" onClick={() => { window.BGMStudio.stop(); setHq((h) => ({ ...h, playing: false })); setPreviewOn(false); }} title={t('stop')}>◼ {t('stop')}</button>
            )}
            <InfoDot id="hqRender" lang={lang} howLabel={t('help_how')} />
            <button className="btn-loop" onClick={recordPro} disabled={!!hq.busy} title={t('kbd_record')}>● {t('record_btn')}</button>
            <button className="btn-export" onClick={() => hqExport('wav')} disabled={!!hq.busy}>{hq.busy === 'wav' ? <span className="spinner sm" /> : '⤓'} WAV</button>
            <button className="btn-export" onClick={() => hqExport('flac')} disabled={!!hq.busy}>{hq.busy === 'flac' ? <span className="spinner sm" /> : '⤓'} FLAC</button>
            {oggReady && <button className="btn-export btn-ogg" onClick={() => hqExport('ogg')} disabled={!!hq.busy} title={t('hq_ogg_tip')}>{hq.busy === 'ogg' ? <span className="spinner sm" /> : '⤓'} OGG</button>}
            <InfoDot id="exportFlac" lang={lang} howLabel={t('help_how')} /><span className="tone-live-tag">⚡ {t('tone_live')}</span>
            <button className="btn-export" onClick={() => hqExport('stems')} disabled={!!hq.busy}>{hq.busy === 'stems' ? <span className="spinner sm" /> : '⤓'} {t('hq_stems')}</button>
            <button className="btn-export" onClick={() => hqExport('json')} disabled={!!hq.busy}>{hq.busy === 'json' ? <span className="spinner sm" /> : '⤓'} JSON</button>
            <button className="btn-export" onClick={() => hqExport('midi')} disabled={!!hq.busy} title={t('hq_midi_tip')}>{hq.busy === 'midi' ? <span className="spinner sm" /> : '⤓'} MIDI</button>
            <InfoDot id="exportMidi" lang={lang} howLabel={t('help_how')} /><span className="tone-live-tag">⚡ {t('tone_live')}</span>
            <button className="btn-export" onClick={() => hqExport('mp3')} disabled={!!hq.busy || !mp3Ready}>{hq.busy === 'mp3' ? <span className="spinner sm" /> : '⤓'} MP3</button>
            <select className="mp3-kbps" value={mp3Kbps} onChange={(e) => setMp3Kbps(parseInt(e.target.value, 10))} disabled={!mp3Ready} aria-label={t('mp3_kbps')} title={t('mp3_kbps')}>
              {[128, 192, 256, 320].map((k) => <option key={k} value={k}>{k} kbps</option>)}
            </select>
            <InfoDot id="mp3Kbps" lang={lang} howLabel={t('help_how')} /><span className="tone-live-tag">⚡ {t('tone_live')}</span>
            <button className="btn-loop" onClick={hqRunTests} disabled={!!hq.busy}>{hq.busy === 'tests' ? <span className="spinner sm" /> : '✓'} {t('hq_tests')}</button>
            <button className={'btn-loop' + (autoRender ? ' on' : '')} onClick={() => setAutoRender((v) => !v)} title={t('auto_render')}>⟳ {t('auto_render')}</button>
          </div>
          <SeekBar pos={hqPos} durationSec={(window.BGMStudio.last ? window.BGMStudio.last.plan.loopSec : (st.loopSec || 30)) / hqRate} onSeek={hqSeek} disabled={!hq.playing} />
          <SpeedRow rate={hqRate} onSpeed={hqSpeed} mode={hqSpMode} onMode={hqSpeedMode} t={t} label={<span>{t('speed_h')}<InfoDot id="speedStudio" lang={lang} howLabel={t('help_how')} /></span>} />
          {hq.plan && (
            <HitSync engine="studio" lang={lang} setting={st.bpm} played={hq.plan.bpm} beatsPerBar={hq.plan.beatsPerBar || 4} rate={hqRate} t={t}
              onApply={(bpm) => { update({ bpm }, true); flash(t('sync_applied').replace('{bpm}', String(bpm))); }}
              accents={st.hitBeats || []} onAccent={(beats) => update({ hitBeats: beats }, true)}
              fill={!!st.hitFill} onFill={(on) => update({ hitFill: on }, true)} />
          )}
        </div>

        <StudioGroup icon="🎼" title={t('grp_create')} sub={t('grp_create_sub')} tip={t('grp_create_tip')} open={grpOpen.create} onToggle={() => toggleGrp('create')}>

        <div className="hq-block">
          <div className="hq-label">{t('hq_style')}<InfoDot id="hqStyle" lang={lang} howLabel={t('help_how')} /></div>
          <div className="chips">
            {Object.keys(window.BGM_PRESETS).map((id) => (
              <button key={id} className={'chip' + (hqPreset === id ? ' on' : '')} onClick={() => setHqPreset(id)}>{window.BGM_PRESETS[id].name}</button>
            ))}
          </div>
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('mel_h')}<InfoDot id="melodyRules" lang={lang} howLabel={t('help_how')} /><span className="tone-render-tag">↻ {t('tone_needs_regen')}</span></div>
          <MelodyPanel preset={hqMelody} custom={hqMelodyCustom} on={hqMelodyOn} onPreset={setHqMelody} onCustom={setHqMelodyCustom} onToggle={setHqMelodyOn} t={t} lang={lang} />
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('purpose_h')}<InfoDot id="purposeStudio" lang={lang} howLabel={t('help_how')} /><span className="tone-render-tag">↻ {t('tone_needs_regen')}</span></div>
          <div className="chips">
            {window.BGM_PURPOSES.filter((p) => p.id !== 'game').map((p) => (
              <button key={p.id} className={'chip' + (hqPurpose === p.id ? ' on' : '')} onClick={() => setHqPurpose(p.id)}>{p.emoji} {lbl('purposes', p.id, p.name)}</button>
            ))}
          </div>
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('mt_h')}<InfoDot id="mixTarget" lang={lang} howLabel={t('help_how')} /></div>
          <div className="chips">
            {Object.keys(window.BGMMixTargets.PROFILES).map((id) => (
              <button key={id} className={'chip' + (mixTarget === id ? ' on' : '')} onClick={() => setMixTarget(id)}>{window.BGMMixTargets.PROFILES[id].name}</button>
            ))}
          </div>
          <div className="loudnorm-row">
            <label className="loudnorm-tog">
              <input type="checkbox" checked={loudnessNorm} onChange={(e) => setLoudnessNorm(e.target.checked)} />
              <span>{t('ln_h')}</span>
              <InfoDot id="loudnessNorm" lang={lang} howLabel={t('help_how')} />
            </label>
            {loudnessNorm ? (() => {
              const prof = window.BGMMixTargets.PROFILES[mixTarget] || {};
              const effLufs = loudTarget ? loudTarget.lufs : prof.lufs;
              const effTp = loudTarget ? loudTarget.tp : prof.tpMax;
              return (
                <div className="loudnorm-target">
                  <span className="lt-field">
                    <input type="number" className="lt-num" value={effLufs} min={-36} max={-6} step={1}
                      onChange={(e) => setLoudTarget({ lufs: Math.max(-36, Math.min(-6, parseFloat(e.target.value) || effLufs)), tp: effTp })} />
                    <span className="lt-unit">LUFS</span>
                  </span>
                  <span className="lt-field">
                    <span className="lt-unit">≤</span>
                    <input type="number" className="lt-num" value={effTp} min={-6} max={0} step={0.5}
                      onChange={(e) => setLoudTarget({ lufs: effLufs, tp: Math.max(-6, Math.min(0, parseFloat(e.target.value))) })} />
                    <span className="lt-unit">dBTP</span>
                  </span>
                  {loudTarget && <button className="lt-reset" onClick={() => setLoudTarget(null)} title={t('ln_follow')}>↺</button>}
                </div>
              );
            })() : <span className="loudnorm-target off">{t('ln_off')}</span>}
          </div>
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('smp_h')}<InfoDot id="realSamples" lang={lang} howLabel={t('help_how')} /><span className="tone-render-tag">↻ {t('tone_needs_regen')}</span></div>
          <div className="smp-row">
            <div className="seg">
              <button className={'seg-btn' + (!useRealSmp ? ' on' : '')} onClick={() => toggleReal(false)}>{t('smp_synth')}</button>
              <button className={'seg-btn' + (useRealSmp ? ' on' : '')} onClick={() => toggleReal(true)}>{t('smp_real')}</button>
            </div>
            <div className="smp-status">
              {(smpSnap.stylePacks[hqPreset] || []).map((pid) => {
                const p = smpSnap.packs[pid] || {};
                const lic = p.license ? (p.license.current || p.license.type) : '';
                return (
                  <span key={pid} className={'smp-pill ' + (p.state || 'idle')}
                    onClick={p.state === 'error' ? (() => window.BGMSamples.loadPack(pid)) : undefined}
                    style={p.state === 'error' ? { cursor: 'pointer' } : undefined}
                    title={p.state === 'error' ? t('smp_retry') : undefined}>
                    {p.state === 'loading' ? <span className="spinner sm" /> : <span className="smp-dot" />}
                    {(p.name || pid)} · {t('smp_st_' + (p.state || 'idle'))}{lic ? ' · ' + lic : ''}
                    {p.error ? ' · ' + p.error : ''}{p.state === 'error' ? ' · ' + t('smp_retry') : ''}
                  </span>
                );
              })}
              {(!smpSnap.stylePacks[hqPreset] || !smpSnap.stylePacks[hqPreset].length) && <span className="smp-note">{t('smp_none')}</span>}
            </div>
          </div>
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('shared_ctl')}<span className="shared-tag">{t('shared_tag')}</span></div>
          <ParamControls st={st} update={update} dice={dice} t={t} lang={lang} loopLabel={loopLabel} />
        </div>

        {hq.plan && (
          <div className="hq-block">
            <div className="hq-label">{t('hq_arrangement')} · {hq.plan.bars} {t('bars')} · {hq.plan.loopSec.toFixed(1)}s · {hq.plan.bpm} BPM · {hq.plan.key.name} {hq.plan.scaleName}</div>
            <div className="arr-wrap">
              <div className="arr-bar">
                {hq.plan.sections.map((s, i) => (
                  <div key={i} className="arr-seg" style={{ flex: s.bars, background: `color-mix(in oklch, var(--acc) ${Math.round(s.energy * 70)}%, var(--panel2))` }} title={s.name + ' · ' + s.bars + ' bars'}>
                    <span>{s.name}</span>
                  </div>
                ))}
              </div>
              {hq.playing && <div className="arr-playhead" style={{ left: (hqPos * 100) + '%' }} />}
            </div>
          </div>
        )}

        </StudioGroup>

        <StudioGroup icon="🔊" title={t('grp_sound')} sub={t('grp_sound_sub')} tip={t('grp_sound_tip')} open={grpOpen.sound} onToggle={() => toggleGrp('sound')}>

        <div className="hq-block">
          <button className={'viz-inspector-toggle' + (vizInspectorOpen ? ' on' : '')} onClick={() => setVizInspectorOpen((v) => !v)}>
            <span className="vit-caret">{vizInspectorOpen ? '▾' : '▸'}</span>
            <span className="vit-name">{t('studio_visual_h')}</span>
            <span className="vit-sub">{t('studio_visual_sub')}</span>
          </button>
          {vizInspectorOpen && (
            <div className="viz-frame studio">
              <VizPanel engine="studio" t={t} lang={lang}
                extra={{ quality: hq.quality, qa: hq.qa, ref: hq.ref, mixTarget: mixTarget }} />
            </div>
          )}
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('mixer_h')}<InfoDot id="mixer" lang={lang} howLabel={t('help_how')} />
            <button className="mini-btn" onClick={bassCleanup}>{t('mixer_basscleanup')}</button>
            <button className="mini-btn" onClick={resetMixer}>{t('mixer_reset')}</button>
          </div>
          <div className="mixer">
            {MIX_BUSES.map((bus) => {
              const s = mixState[bus] || {}; const g = s.gain != null ? s.gain : 1;
              return (
                <div key={bus} className={'mix-strip' + (s.solo ? ' solo' : '') + (s.mute ? ' muted' : '')}>
                  <div className="mix-name">{t('bus_' + bus)}</div>
                  <input className="mix-fader" type="range" min="0" max="1.4" step="0.01" value={g} onChange={(e) => setBusGain(bus, parseFloat(e.target.value))} style={{ '--p': (g / 1.4 * 100) + '%' }} />
                  <div className="mix-gain">{Math.round(g * 100)}</div>
                  <div className="mix-btns">
                    <button className={'mix-m' + (s.mute ? ' on' : '')} onClick={() => toggleMute(bus)}>M</button>
                    <button className={'mix-s' + (s.solo ? ' on' : '')} onClick={() => toggleSolo(bus)}>S</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mixer-foot">
            {(previewOn && hq.playing) ? <span className="mix-live">● {t('mixer_preview_active')}</span>
              : <button className="btn-apply mix-build" onClick={buildPreview} disabled={hq.busy === 'stems'}>{hq.busy === 'stems' ? <span className="spinner sm" /> : '◫'} {t('mixer_build_preview')}</button>}
            <span className="mix-note">{t('mixer_note')} · {t('mixer_export_note')}</span>
          </div>
        </div>

        <div className="hq-block">
          <div className="hq-label">{t('tone_h')}<InfoDot id="tone" lang={lang} howLabel={t('help_how')} />
            <span className="tone-live-tag">⚡ {t('tone_live')}</span>
            <button className="mini-btn" onClick={resetTone}>{t('mixer_reset')}</button>
          </div>
          <div className="tone-macros">
            <Knob label={t('tone_brightness')} value={tone.brightness} min={0} max={1} step={0.01} onChange={(v) => setToneParam('brightness', v)} fmt={(v) => Math.round(v * 100) + '%'} />
            <Knob label={t('tone_warmth')} value={tone.warmth} min={0} max={1} step={0.01} onChange={(v) => setToneParam('warmth', v)} fmt={(v) => Math.round(v * 100) + '%'} />
            <Knob label={t('tone_space')} value={tone.space} min={0} max={1} step={0.01} onChange={(v) => setToneParam('space', v)} fmt={(v) => Math.round(v * 100) + '%'} />
          </div>
          <div className="adaptive">
            <div className="ms-label">{t('layer_h')}<InfoDot id="adaptive" lang={lang} howLabel={t('help_how')} /><span className="tone-live-tag">⚡ {t('tone_live')}</span></div>
            <div className="adaptive-row">
              <input className="adaptive-slider" type="range" min="0" max="1" step="0.01" value={hqIntensity} onChange={(e) => setIntensity(parseFloat(e.target.value))} />
              <span className="adaptive-val">{Math.round(hqIntensity * 100)}%</span>
            </div>
            <div className="adaptive-layers">
              {['MusicBus', 'BassBus', 'DrumBus', 'LeadBus', 'FXBus'].map((b) => {
                const g = window.BGMStudio._layerGain ? window.BGMStudio._layerGain(b) : 1;
                return <span key={b} className={'alayer' + (g > 0.5 ? ' on' : g > 0.02 ? ' partial' : '')}>{t('bus_' + b)}</span>;
              })}
            </div>
          </div>
          <div className="mood-studio">
            <div className="ms-label">{t('mood_h')}<InfoDot id="moodSeedsStudio" lang={lang} howLabel={t('help_how')} /><span className="tone-render-tag">↻ {t('tone_needs_regen')}</span></div>
            <div className="ms-chips">
              {window.BGM_MOODS.map((m) => (
                <button key={m.id} className={'ms-chip' + (st.moodSeeds && st.moodSeeds.includes(m.id) ? ' on' : '')} onClick={() => toggleMood(m.id)}>
                  <span className="ms-emo">{m.emoji}</span>{lbl('moods', m.id, m.name)}
                </button>
              ))}
            </div>
          </div>
          <div className="mood-studio">
            <div className="ms-label">{t('inst_h')}<InfoDot id="instSwap" lang={lang} howLabel={t('help_how')} /><span className="tone-render-tag">↻ {t('tone_needs_regen')}</span>
              {hqInstSwap && Object.keys(hqInstSwap).length > 0 &&
                <button className="ms-clear inline" onClick={() => setHqInstSwap({})}>{t('mood_clear')} ({Object.keys(hqInstSwap).length})</button>}
            </div>
            <InstSwap engine="studio" value={hqInstSwap} onChange={setHqInstSwap} t={t} lang={lang} defaults={(() => { const pi = ((window.BGM_PRESETS[hqPreset] || {}).feel || {}).inst || {}; return { lead: pi.lead || 'ep', chord: pi.chords || 'ep', bass: pi.bass || 'bass', pad: pi.pad || 'pad' }; })()} />
          </div>
        </div>

        {hqSectionNames.length > 0 && (
          <div className="hq-block">
            <div className="hq-label">{t('reroll_h')}<InfoDot id="reroll" lang={lang} howLabel={t('help_how')} /><span className="tone-render-tag">↻ {t('tone_needs_regen')}</span>
              {Object.keys(hqSectionVars).length > 0 &&
                <button className="ms-clear inline" onClick={() => { window.BGMStudio.clearSectionVars(); setHqSectionVars({}); setHq((h) => ({ ...h, plan: window.BGMStudio.last.plan, quality: window.BGMStudio.last.quality, qa: null, stale: (h.everRendered || window.BGMStudio.playing) ? true : h.stale })); }}>{t('mood_clear')} ({Object.keys(hqSectionVars).length})</button>}
            </div>
            <div className="reroll-row">
              {hqSectionNames.map((name) => {
                const n = hqSectionVars[name] || 0;
                return (
                  <div className={'reroll-chip' + (n ? ' on' : '')} key={name}>
                    <button className="rr-dice" onClick={() => rerollSec(name)} title={t('reroll_btn')}>🎲 {name}{n ? ' ·' + n : ''}</button>
                    {n > 0 && <button className="rr-reset" onClick={() => resetSec(name)} title={t('role_default')}>↺</button>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {hqSectionNames.length > 0 && hq.plan && window.BGMStudio.last && (
          <div className="hq-block">
            <div className="hq-label">{t('seq_h')}<InfoDot id="sequence" lang={lang} howLabel={t('help_how')} />
              {hqLoop && <button className="ms-clear inline" onClick={() => setHqLoop(null)}>{t('seq_whole')}</button>}
            </div>
            <div className="seq-row">
              {(() => {
                const secs = window.BGMStudio.last.plan.sections;
                const startBar = hqLoop ? hqLoop.startBar : secs[0].startBar;
                const endBar = hqLoop ? hqLoop.endBar : secs[secs.length - 1].startBar + secs[secs.length - 1].bars;
                return (
                  <div className="seq-secs">
                    {secs.map((s, i) => {
                      const inLoop = s.startBar >= startBar && (s.startBar + s.bars) <= endBar;
                      const role = (s.startBar + s.bars) <= startBar ? 'intro' : (s.startBar >= endBar ? 'outro' : 'loop');
                      return <span key={i} className={'seq-sec ' + role} title={role}>{s.name}</span>;
                    })}
                  </div>
                );
              })()}
            </div>
            <div className="seq-ctls">
              {(() => {
                const secs = window.BGMStudio.last.plan.sections;
                const startBar = hqLoop ? hqLoop.startBar : secs[0].startBar;
                const endBar = hqLoop ? hqLoop.endBar : secs[secs.length - 1].startBar + secs[secs.length - 1].bars;
                return (<React.Fragment>
                  <label className="seq-lbl">{t('seq_from')}
                    <select value={startBar} onChange={(e) => setHqLoop({ startBar: +e.target.value, endBar: Math.max(endBar, +e.target.value + secs[0].bars) })}>
                      {secs.map((s, i) => <option key={i} value={s.startBar}>{s.name}</option>)}
                    </select>
                  </label>
                  <label className="seq-lbl">{t('seq_to')}
                    <select value={endBar} onChange={(e) => setHqLoop({ startBar: Math.min(startBar, +e.target.value - secs[0].bars), endBar: +e.target.value })}>
                      {secs.map((s, i) => <option key={i} value={s.startBar + s.bars}>{s.name}</option>)}
                    </select>
                  </label>
                </React.Fragment>);
              })()}
            </div>
            <div className="seq-btns">
              <button className="btn-play" onClick={async () => {
                setLastEngine('studio');
                // reuse the cached render when nothing changed — only re-render if stale or never rendered
                if (hq.stale || !window.BGMStudio.lastRender) { hqRenderPlay(); return; }
                await window.BGMStudio.play();
                setHq((h) => ({ ...h, playing: true }));
              }}>▶ {t('seq_preview')}</button>
              <button className="btn-loop" disabled={!hqLoop} title={t('seq_outro_h')} onClick={async () => {
                const lr = loopRegionSec(); if (!lr) { flash(t('seq_need_loop'), true); return; }
                if (!hq.playing) { setLastEngine('studio'); hqRenderPlay(); await new Promise((r) => setTimeout(r, 500)); }
                const p = window.BGMStudio.last.plan; const lead = Math.min(lr.end - lr.start, 2 * p.barSec); const frac = Math.max(0, (lr.end - lead)) / p.loopSec;
                window.BGMStudio.seek(frac); window.BGMStudio.releaseToOutro(); flash(t('seq_outro_playing'));
              }}>⏭ {t('seq_outro')}</button>
              <button className="btn-export" onClick={() => hqExport('regions')} disabled={!!hq.busy}>{hq.busy === 'regions' ? <span className="spinner sm" /> : '⤓'} {t('seq_export')}</button>
            </div>
          </div>
        )}

        </StudioGroup>

        <StudioGroup icon="📊" title={t('grp_quality')} sub={t('grp_quality_sub')} tip={t('grp_quality_tip')} open={grpOpen.quality} onToggle={() => toggleGrp('quality')}>

        {hq.qa && (
          <div className="hq-block">
            <div className="hq-label">{t('hq_qa')}<InfoDot id="audioQA" lang={lang} howLabel={t('help_how')} /> {hq.qa.pass ? <span className="qa-pass">PASS</span> : <span className="qa-fail">CHECK</span>}</div>
            <div className="qa-grid">
              <div><b>{hq.qa.peakDbfs}</b><span>Peak dBFS</span></div>
              <div><b>{hq.qa.rmsDbfs}</b><span>RMS dBFS</span></div>
              <div><b>{hq.qa.clippingSamples}</b><span>Clipping</span></div>
              <div><b>{hq.qa.dcOffset}</b><span>DC offset</span></div>
              <div><b>{hq.qa.loopSeamScore}</b><span>Loop seam</span></div>
              <div><b>{hq.qa.lufs}</b><span>LUFS{loudnessNorm ? ' → ' + (loudTarget ? loudTarget.lufs : (window.BGMMixTargets.PROFILES[mixTarget] || {}).lufs) : ''}</span></div>
              <div><b>{hq.qa.truePeakDbfs}</b><span>True peak dBTP</span></div>
              <div><b>{hq.qa.durationSec}s</b><span>Duration</span></div>
            </div>
            {hq.qa.warnings.length > 0 && <div className="qa-warn">⚠ {hq.qa.warnings.join(' · ')}</div>}
          </div>
        )}

        {hq.quality && (
          <div className="hq-block">
            <div className="hq-label">{t('mq_h')}<InfoDot id="q_commercial" lang={lang} howLabel={t('help_improve')} /> {hq.quality.pass ? <span className="qa-pass">PASS</span> : <span className="qa-fail">CHECK</span>}</div>
            <div className="qa-grid">
              <div><b>{hq.quality.motifScore}</b><span>Motif<InfoDot id="q_motif" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.sectionContrastScore}</b><span>Contrast<InfoDot id="q_contrast" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.grooveScore}</b><span>Groove<InfoDot id="q_groove" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.harmonicStabilityScore}</b><span>Harmonic<InfoDot id="q_harmonic" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.densityCurveScore}</b><span>Density<InfoDot id="q_density" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.loopMusicalityScore}</b><span>Loop music<InfoDot id="q_loop" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.repetitionScore}</b><span>Repetition<InfoDot id="q_repetition" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.phraseBalanceScore}</b><span>Phrase<InfoDot id="q_phrase" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div><b>{hq.quality.bassMudRisk}</b><span>Bass mud risk<InfoDot id="q_bassmud" lang={lang} howLabel={t('help_improve')} /></span></div>
              <div className="qa-hero"><b>{hq.quality.commercialReadinessScore}</b><span>Commercial<InfoDot id="q_commercial" lang={lang} howLabel={t('help_improve')} /></span></div>
            </div>
            {hq.quality.warnings.length > 0 && <div className="qa-warn">⚠ {hq.quality.warnings.join(' · ')}</div>}
          </div>
        )}

        {hq.tests && (
          <div className="hq-block">
            <div className="hq-label">{t('hq_tests_h')} <span className={hq.tests.passed === hq.tests.total ? 'qa-pass' : 'qa-fail'}>{hq.tests.passed}/{hq.tests.total} {t('hq_pass')}</span></div>
            <div className="test-list">
              {hq.tests.tests.map((x, i) => (
                <div key={i} className={'test-row ' + (x.pass ? 'ok' : 'no')}>
                  <span className="test-mark">{x.pass ? '✓' : '✗'}</span><b>{x.name}</b><i>{x.detail}</i>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="hq-v3">
          <div className="hq-v3-head">{t('v3_h')}</div>

          <div className="hq-block">
            <div className="hq-label">{t('cand_h')}<InfoDot id="candidates" lang={lang} howLabel={t('help_how')} />
              <button className="mini-btn" onClick={hqCandidates} disabled={!!hq.busy}>{hq.busy === 'cand' ? '…' : t('cand_gen')}</button>
              {hq.candidates && <button className="mini-btn" onClick={hqExportBest} disabled={!!hq.busy}>{t('cand_best')}</button>}
            </div>
            {hq.candidates && (
              <div className="cand-list">
                {hq.candidates.slice(0, 8).map((c) => (
                  <div key={c.seed} className={'cand-row' + (c.rank === 1 ? ' top' : '')}>
                    <span className="cand-rank">#{c.rank}</span>
                    <span className="cand-seed">{t('seed_lbl')} {c.seed}</span>
                    <span className="cand-bar"><span style={{ width: (c.score.commercial * 100) + '%' }} /></span>
                    <b>{c.score.commercial}</b>
                    <button className="mini-btn" onClick={() => hqUseSeed(c.seed)}>{t('cand_use')}</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hq-block">
            <div className="hq-label">{t('gold_h')}<InfoDot id="golden" lang={lang} howLabel={t('help_how')} />
              <button className="mini-btn" onClick={hqGolden} disabled={!!hq.busy}>{hq.busy === 'golden' ? '…' : t('gold_run')}</button>
              {hq.golden && <button className="mini-btn" onClick={hqSaveBaseline}>{t('gold_save')}</button>}
            </div>
            {hq.golden && (
              <div>
                <div className="gold-summary">pass <b>{hq.golden.passCount}/{hq.golden.total}</b> · changed {hq.golden.changed} · regressed {hq.golden.regressed}{hq.golden.versionChanged ? ' · new baseline' : ''}</div>
                <div className="gold-list">
                  {hq.golden.rows.map((r) => (
                    <div key={r.seed} className={'gold-row' + (r.hashChanged ? ' changed' : '') + (r.pass ? '' : ' fail')}>
                      <span className="cand-seed">{r.seed}</span>
                      <b>{r.commercial}</b>
                      <i>{r.dCommercial == null ? 'new' : (r.dCommercial > 0 ? '+' : '') + r.dCommercial}</i>
                      <button className="mini-btn" onClick={() => hqUseSeed(r.seed)}>{t('gold_replay')}</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="hq-block">
            <div className="hq-label">{t('ref_h')}<InfoDot id="reference" lang={lang} howLabel={t('help_how')} />
              <button className="mini-btn" onClick={() => refInp.current.click()} disabled={!!hq.busy}>{hq.busy === 'ref' ? '…' : t('ref_import')}</button>
              <input ref={refInp} type="file" hidden accept="audio/*,video/*" onChange={(e) => hqRefFile(e.target.files[0])} />
            </div>
            <div className="ref-note">{t('ref_note')}</div>
            {hq.ref && (
              <div>
                <div className="hq-label2">{hq.ref.name}</div>
                <div className="qa-grid">
                  <div><b>{hq.ref.report.bpmMatch}</b><span>BPM {hq.ref.report.refBpm}→{hq.ref.report.genBpm}</span></div>
                  <div><b>{hq.ref.report.energyCurveMatch}</b><span>Energy</span></div>
                  <div><b>{hq.ref.report.spectralBalanceMatch}</b><span>Spectral</span></div>
                  <div><b>{hq.ref.report.densityCurveMatch}</b><span>Density</span></div>
                  <div><b>{hq.ref.report.stereoWidthMatch}</b><span>Width</span></div>
                  <div className="qa-hero"><b>{hq.ref.report.overallReferenceSimilarity}</b><span>Overall</span></div>
                </div>
              </div>
            )}
          </div>
        </div>

        </StudioGroup>

        <div className="hq-note">{t('hq_note')}</div>
      </section>
      )}

      {settingsOpen && (
        <Settings
          theme={theme} setTheme={setTheme} accent={accent} setAccent={setAccent}
          idleStyle={idleStyle} setIdleStyle={setIdleStyle}
          petOn={petOn} setPetOn={setPetOn} petId={petId} setPetId={setPetId}
          vol={vol} setVol={setVol} lang={lang} setLang={setLang} t={t}
          onGuide={() => { setSettingsOpen(false); setHelpTopic('app'); }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {kbdOpen && <ShortcutSheet t={t} onClose={() => setKbdOpen(false)} />}
      {helpTopic && <HelpModal topic={helpTopic} lang={lang} t={t} onClose={() => setHelpTopic(null)} />}
      {toast && <div className={'toast' + (toast.err ? ' err' : '')}>{toast.msg}</div>}
    </div>
  );
}

const THEME_IDS = ['studio', 'minimal', 'retro', 'future'];
const ACCENTS = ['#00e5a0', '#6d8cff', '#ff5d73', '#ffb020', '#c77dff', '#22d3ee'];

function Settings({ theme, setTheme, accent, setAccent, idleStyle, setIdleStyle, petOn, setPetOn, petId, setPetId, vol, setVol, lang, setLang, t, onGuide, onClose }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="settings" onClick={(e) => e.stopPropagation()}>
        <div className="set-head"><h2>{t('set_h')}</h2><button className="icon-btn" onClick={onClose}>✕</button></div>
        <button className="guide-cta" onClick={onGuide}><span className="guide-cta-ic">?</span>{t('guide_btn')}</button>
        <div className="set-block">
          <div className="set-label">{t('set_lang')}</div>
          <div className="lang-row">
            {window.BGM_LANGS.map((l) => (
              <button key={l.id} className={'lang-btn' + (lang === l.id ? ' on' : '')} onClick={() => setLang(l.id)}>{l.name}</button>
            ))}
          </div>
        </div>
        <div className="set-block">
          <div className="set-label">{t('set_theme')}</div>
          <div className="theme-grid">
            {THEME_IDS.map((id) => (
              <button key={id} className={'theme-card t-' + id + (theme === id ? ' on' : '')} onClick={() => setTheme(id)}>
                <span className="theme-swatch" />
                <span className="theme-name">{t('th_' + id + '_n')}</span>
                <span className="theme-desc">{t('th_' + id + '_d')}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="set-block">
          <div className="set-label">{t('set_accent')}</div>
          <div className="acc-row">
            {ACCENTS.map((a) => (
              <button key={a} className={'acc-dot' + (accent === a ? ' on' : '')} style={{ background: a }} onClick={() => setAccent(a)} />
            ))}
          </div>
        </div>
        <div className="set-block">
          <div className="set-label">{t('eng_diff_h')}</div>
          <div className="eng-diff">
            <div className="eng-col live">
              <div className="eng-name"><span className="eb-mark">◉</span> Live</div>
              <div className="eng-tag">{t('eng_live_tag')}</div>
              <ul>{[1,2,3,4].map((i) => <li key={i}>{t('eng_live_' + i)}</li>)}</ul>
            </div>
            <div className="eng-col studio">
              <div className="eng-name"><span className="eb-mark">◐</span> Studio</div>
              <div className="eng-tag">{t('eng_studio_tag')}</div>
              <ul>{[1,2,3,4].map((i) => <li key={i}>{t('eng_studio_' + i)}</li>)}</ul>
            </div>
          </div>
          <div className="eng-note">{t('eng_shared')}</div>
          <div className="eng-note">{t('eng_parallel')}</div>
        </div>
        <div className="set-block">
          <div className="set-label">{t('set_idle')}</div>
          <div className="idle-row">
            {['breath', 'orbit', 'aurora', 'bars'].map((s) => (
              <button key={s} className={'idle-opt' + (idleStyle === s ? ' on' : '')} onClick={() => setIdleStyle(s)}>{t('idle_' + s)}</button>
            ))}
          </div>
        </div>
        <div className="set-block">
          <div className="set-label">{t('set_pet')}</div>
          <div className="idle-row">
            <button className={'idle-opt' + (petOn ? ' on' : '')} onClick={() => setPetOn(true)}>{t('pet_on')}</button>
            <button className={'idle-opt' + (!petOn ? ' on' : '')} onClick={() => setPetOn(false)}>{t('pet_off')}</button>
          </div>
          {petOn && window.BGM_PETS && (
            <div className="pet-pick">
              {window.BGM_PETS.map((p) => (
                <button key={p.id} className={'pet-card' + (petId === p.id ? ' on' : '')} onClick={() => setPetId(p.id)} title={p.name}>
                  <img className="pet-card-ic" src={window.BGM_PET_ICON(p.id)} alt={p.name} />
                  <span className="pet-card-name">{p['label_' + (lang || 'zh')] || p.label_en}</span>
                </button>
              ))}
            </div>
          )}
          <div className="eng-note">{t('pet_desc')}</div>
        </div>
        <div className="set-block">
          <div className="set-label">{t('set_vol')} <span className="set-val">{Math.round(vol * 100)}%</span></div>
          <input className="slider" type="range" min="0" max="1" step="0.01" value={vol} onChange={(e) => setVol(parseFloat(e.target.value))} style={{ '--p': (vol * 100) + '%' }} />
        </div>
        <div className="set-block">
          <div className="set-label">{t('set_fmt')}</div>
          <div className="fmt-list">mp3 · wav · m4a · aac · ogg · flac · opus · mp4 · m4v · mov · mkv · avi · webm · 3gp · wma · aiff</div>
        </div>
        <div className="set-foot">{t('set_foot')}</div>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
