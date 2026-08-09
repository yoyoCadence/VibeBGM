/* ============================================================================
   BGM Studio — dynamic pet (Beat Buddy). React component, window.Pet.
   Reacts to app state: walks when idle, sleeps when long-idle, wears headphones
   + grooves to the beat when playing (genre-aware: sway/dance/conduct), and
   shows a "work" state while Studio renders. Beat-synced to BPM.

   Art: five swappable creatures live in pets/<id>/ (otter/fox/cat/corgi/rabbit),
   each a 1024×1024 spritesheet + separate shadow + manifest (see
   pet-asset-spec.md). The active creature is chosen via the `petId` prop; if its
   manifest fails to load, a CSS-drawn placeholder creature is shown instead.
   window.BGM_PETS holds the catalog for the settings picker.
   ========================================================================== */
(function () {
  const { useState, useRef, useEffect } = React;

  const GENRE_STATE = {
    lofi: 'sway', jazz: 'sway', bossa: 'sway', ambient: 'sway', classical: 'conduct',
    house: 'dance', synthwave: 'dance', trap: 'dance', dnb: 'dance', chiptune: 'dance',
    cinematic: 'conduct', corporate: 'conduct',
    // studio preset ids
    lofi_cozy: 'sway', jazz_lounge: 'sway', bossa_cafe: 'sway', ambient_drift: 'sway',
    classical_grand: 'conduct', house_groove: 'dance', synthwave_drive: 'dance',
    trap_night: 'dance', dnb_runner: 'dance', chiptune_8bit: 'dance',
    cinematic_epic: 'conduct', corporate_bright: 'conduct'
  };

  // ---- catalog (for the settings picker) ----
  window.BGM_PETS = [
    { id: 'otter',  name: 'Beat Otter',  label_zh: '水獺',   label_en: 'Otter',  label_ja: 'カワウソ' },
    { id: 'fox',    name: 'Beat Fox',    label_zh: '狐狸',   label_en: 'Fox',    label_ja: 'キツネ' },
    { id: 'cat',    name: 'Beat Tux',    label_zh: '賓士貓', label_en: 'Cat',    label_ja: 'ネコ' },
    { id: 'corgi',  name: 'Beat Corgi',  label_zh: '柯基',   label_en: 'Corgi',  label_ja: 'コーギー' },
    { id: 'rabbit', name: 'Beat Bunny',  label_zh: '垂耳兔', label_en: 'Bunny',  label_ja: 'うさぎ' }
  ];
  window.BGM_PET_ICON = (id) => 'pets/' + id + '/pet_icon.png';

  // ---- saved drag position (persisted; cached so we don't re-read per render) ----
  let _petPos = null;
  function petPos() {
    if (_petPos) return _petPos;
    try { _petPos = JSON.parse(localStorage.getItem('bgm_pet_pos')) || {}; } catch (e) { _petPos = {}; }
    return _petPos;
  }
  function savePetPos(x, yb) {
    _petPos = { x: x, yb: yb };
    try { localStorage.setItem('bgm_pet_pos', JSON.stringify(_petPos)); } catch (e) {}
  }

  // per-pet manifest cache: id -> manifest|null|'loading'
  const _mf = {};
  function loadManifest(id, cb) {
    if (!id) { cb(null); return; }
    const hit = _mf[id];
    if (hit && hit !== 'loading') { cb(hit); return; }
    if (hit === 'loading') { cb(null); return; }
    _mf[id] = 'loading';
    fetch('pets/' + id + '/manifest.json').then((r) => r.ok ? r.json() : null).then((m) => {
      if (m && m.states && m.license) {
        const base = 'pets/' + id + '/';
        m._base = base;
        m._sheet = base + 'pet_sheet.png';
        m._shadow = base + 'pet_shadow.png';
        _mf[id] = m;
      } else { _mf[id] = null; }
      cb(_mf[id]);
    }).catch(() => { _mf[id] = null; cb(null); });
  }

  function Pet({ enabled, playing, engine, style, bpm, busy, petId }) {
    const [m, setM] = useState(null);
    const p0 = petPos();
    const ix = typeof p0.x === 'number' ? p0.x : 40;
    const iyb = typeof p0.yb === 'number' ? p0.yb : 14;
    const [x, setX] = useState(ix);
    const [yb, setYb] = useState(iyb);                 // distance from viewport bottom (px)
    const dirRef = useRef(1), xRef = useRef(ix), rafRef = useRef(0);
    const ybRef = useRef(iyb);
    const [dragging, setDragging] = useState(false);
    const dragRef = useRef(false);
    const [lastInteract, setLastInteract] = useState(Date.now());

    useEffect(() => { loadManifest(petId, setM); }, [petId]);
    useEffect(() => { setLastInteract(Date.now()); }, [playing, style, busy, engine, enabled, petId]);

    // decide current state
    const longIdle = !playing && !busy && (Date.now() - lastInteract > 60000);
    let state = 'walk';
    if (busy === 'render') state = 'work';
    else if (playing) state = GENRE_STATE[style] || 'listen';
    else if (longIdle) state = 'sleep';
    else state = 'walk';

    // fall back to a defined state if this manifest is missing one
    if (m && m.states && !m.states[state]) {
      state = m.states['listen'] ? (playing ? 'listen' : 'idle') : 'walk';
      if (!m.states[state]) state = Object.keys(m.states)[0];
    }

    // walk animation (only when walking AND not being dragged): move x, bounce
    // off edges, flip facing. Vertical position (yb) is left wherever dropped.
    useEffect(() => {
      if (!enabled) return;
      if (dragging || state !== 'walk') { cancelAnimationFrame(rafRef.current); return; }
      let last = performance.now();
      const speed = 28; // px/s
      const step = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        let nx = xRef.current + dirRef.current * speed * dt;
        const max = window.innerWidth - 150;
        if (nx > max) { nx = max; dirRef.current = -1; }
        else if (nx < 12) { nx = 12; dirRef.current = 1; }
        xRef.current = nx; setX(nx);
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
      return () => cancelAnimationFrame(rafRef.current);
    }, [enabled, state, dragging]);

    // ---- drag to reposition (mouse + touch via pointer events) ----
    const onPointerDown = (e) => {
      if (!enabled) return;
      e.preventDefault();
      dragRef.current = true; setDragging(true);
      const startCX = e.clientX, startCY = e.clientY;
      const startX = xRef.current, startYb = ybRef.current;
      cancelAnimationFrame(rafRef.current);
      const move = (ev) => {
        const W = window.innerWidth, H = window.innerHeight;
        let nx = Math.max(4, Math.min(W - 132, startX + (ev.clientX - startCX)));
        let ny = Math.max(4, Math.min(H - 132, startYb - (ev.clientY - startCY)));
        xRef.current = nx; ybRef.current = ny; setX(nx); setYb(ny);
      };
      const up = () => {
        dragRef.current = false; setDragging(false);
        savePetPos(xRef.current, ybRef.current);
        setLastInteract(Date.now());
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    };

    if (!enabled) return null;

    // beat-synced cycle duration (one cycle ≈ one beat); used by groove states
    const beat = bpm ? 60 / bpm : 0.5;
    const grooveDur = (state === 'dance' ? beat : beat * 2).toFixed(3) + 's';
    const facing = dirRef.current < 0 ? -1 : 1;

    const wrapStyle = { left: x + 'px', bottom: yb + 'px', pointerEvents: 'auto', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' };
    const groove = (state === 'sway' || state === 'dance' || state === 'conduct' || state === 'listen');

    // ---- spritesheet renderer (real art) ----
    let inner;
    if (m && m.states && m.states[state]) {
      const stt = m.states[state], fr = stt.frames || 1;
      const dur = (stt.fps === 'bpm' ? beat : fr / (stt.fps || 8)).toFixed(3) + 's';
      const kids = [];
      if (m.shadow === 'separate' && m._shadow) {
        kids.push(React.createElement('img', {
          key: 'sh', className: 'pet-shadow-img', src: m._shadow, alt: '', 'aria-hidden': 'true'
        }));
      }
      kids.push(React.createElement('div', {
        key: 'sp',
        className: 'pet-sprite',
        style: {
          width: m.frameW + 'px', height: m.frameH + 'px',
          backgroundImage: 'url(' + m._sheet + ')',
          backgroundPosition: '0px -' + (stt.row * m.frameH) + 'px',
          transform: 'scaleX(' + facing + ')',
          animation: 'petFrames-' + state + ' ' + dur + ' steps(' + fr + ') infinite'
        }
      }));
      ensureSheetKeyframes(state, fr, m.frameW);
      inner = kids;
    } else {
      // ---- CSS placeholder creature (no manifest / still loading) ----
      inner = React.createElement('div', {
        className: 'pet-ph state-' + state + (groove ? ' grooving' : ''),
        style: { transform: 'scaleX(' + facing + ')', '--beat': grooveDur }
      }, [
        React.createElement('div', { key: 'sh', className: 'pet-ph-shadow' }),
        React.createElement('div', { key: 'bd', className: 'pet-ph-body' }, [
          React.createElement('span', { key: 'e1', className: 'pet-ear l' }),
          React.createElement('span', { key: 'e2', className: 'pet-ear r' }),
          React.createElement('span', { key: 'ey1', className: 'pet-eye l' }),
          React.createElement('span', { key: 'ey2', className: 'pet-eye r' }),
          React.createElement('span', { key: 'tl', className: 'pet-tail' }),
          (groove || state === 'work') ? React.createElement('span', { key: 'hp', className: 'pet-phones' }) : null,
          state === 'sleep' ? React.createElement('span', { key: 'z', className: 'pet-z' }, 'z') : null,
          state === 'work' ? React.createElement('span', { key: 'scr', className: 'pet-screen' }) : null
        ])
      ]);
    }

    return React.createElement('div', {
      className: 'pet-wrap' + (groove ? ' groove' : '') + ' s-' + state + (m ? ' has-art' : '') + (dragging ? ' dragging' : ''),
      style: wrapStyle, title: 'Beat Buddy · ' + state,
      onPointerDown: onPointerDown
    }, inner);
  }

  const _kf = {};
  function ensureSheetKeyframes(state, frames, frameW) {
    if (_kf[state]) return; _kf[state] = true;
    const css = '@keyframes petFrames-' + state + '{from{background-position-x:0}to{background-position-x:-' + (frames * frameW) + 'px}}';
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  }

  window.Pet = Pet;
})();
