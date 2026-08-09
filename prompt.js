/* ============================================================================
   BGM Studio — text-prompt → settings parser (window.BGMPrompt)
   Maps a natural-language phrase ("下雨咖啡廳的 lofi", "fast epic battle, no
   drums", "眠れるアンビエント 70bpm") onto the engine's settings patch. Pure +
   deterministic: same text → same patch (no RNG, no network). The patch is fed
   through the normal regen path so it drives BOTH Live and Studio.

   Returns { patch, matches:[{kind,label}], hasMatch, text }.
   patch keys: style, bpm, mood, density, reverb, keyIndex, mode, drums,
   loopSec, moodSeeds.
   ========================================================================== */
(function () {
  'use strict';

  // ---- style keyword tables (zh / en / ja + scene words) -------------------
  // First style whose keywords appear wins; order = priority for ambiguous text.
  const STYLE_KW = {
    lofi:      ['lofi', 'lo-fi', 'lo fi', 'chill', 'chillhop', 'study', 'studying', 'homework', 'relax study', 'cozy', 'café', 'cafe', 'coffee', 'coffee shop', 'rainy', 'rain', '慵懶', '放鬆', '讀書', '念書', '咖啡廳', '咖啡店', '下雨', '雨天', '療癒', 'チル', '勉強', 'カフェ', '雨'],
    jazz:      ['jazz', 'jazzy', 'swing', 'bebop', 'lounge', 'saxophone', 'sax', 'speakeasy', '爵士', '搖擺', '酒吧', 'ジャズ', 'スウィング'],
    classical: ['classical', 'orchestra', 'orchestral', 'piano solo', 'baroque', 'symphony', 'elegant', 'waltz', '古典', '管弦', '交響', '鋼琴獨奏', '優雅', 'クラシック', 'オーケストラ'],
    ambient:   ['ambient', 'meditation', 'meditate', 'spa', 'sleep', 'sleeping', 'drone', 'atmospheric', 'spacey', 'outer space', 'cosmic', 'ethereal', 'calm', 'peaceful', '環境', '冥想', '放空', '睡覺', '助眠', '空靈', '太空', '宇宙', '寧靜', 'アンビエント', '瞑想', '睡眠', '宇宙'],
    cinematic: ['cinematic', 'epic', 'trailer', 'film', 'movie', 'soundtrack', 'dramatic', 'battle', 'boss', 'heroic', 'tension', 'orchestral epic', '電影', '配樂', '史詩', '預告', '預告片', '戰鬥', '宏大', '緊張', 'シネマ', '映画', '壮大', '戦闘'],
    synthwave: ['synthwave', 'synth wave', 'retrowave', 'outrun', 'vaporwave', '80s', 'eighties', 'neon', 'night drive', 'driving', 'cyberpunk', 'retro futuristic', '合成波', '霓虹', '夜', '駕駛', '賽博', '復古未來', 'シンセウェーブ', 'ネオン', 'ドライブ'],
    house:     ['house', 'edm', 'club', 'dance', 'dancefloor', 'party', 'four on the floor', 'deep house', 'groove', '浩室', '舞曲', '夜店', '派對', '跳舞', '律動', 'ハウス', 'クラブ', 'パーティ', 'ダンス'],
    chiptune:  ['chiptune', 'chip tune', '8-bit', '8bit', 'eight bit', 'nes', 'gameboy', 'arcade', 'pixel', 'retro game', 'video game', '芯片', '像素', '復古遊戲', '電玩', '街機', 'チップチューン', 'ピクセル', 'レトロゲーム'],
    bossa:     ['bossa', 'bossa nova', 'samba', 'latin', 'tropical', 'beach', 'brazil', 'brazilian', 'summer', '巴薩諾瓦', '巴薩', '熱帶', '海灘', '夏天', '拉丁', 'ボサノバ', 'トロピカル', '夏'],
    corporate: ['corporate', 'business', 'presentation', 'explainer', 'commercial', 'advertising', 'upbeat positive', 'motivational', 'professional', '企業', '簡報', '商務', '廣告', '宣傳片', '正向', 'コーポレート', 'ビジネス', 'プレゼン'],
    trap:      ['trap', 'hip hop', 'hip-hop', '808', 'drill', 'rap beat', 'dark beat', '陷阱', '嘻哈', '說唱', '暗黑節奏', 'トラップ', 'ヒップホップ'],
    dnb:       ['dnb', 'drum and bass', 'drum & bass', "drum'n'bass", 'jungle', 'breakbeat', 'breakcore', 'liquid', '鼓打貝斯', '碎拍', '叢林', 'ドラムンベース', 'ジャングル']
  };

  // ---- mood-seed keyword tables (map onto BGM_MOODS ids) -------------------
  const MOOD_KW = {
    brisk:     ['brisk', 'light', 'breezy', 'fresh', '輕快', '清新', '輕盈', '爽快', '軽快'],
    joyful:    ['joyful', 'happy', 'cheerful', 'fun', 'playful', 'sunny', '歡樂', '快樂', '開心', '愉快', '陽光', '楽しい', 'ハッピー'],
    celebrate: ['celebrate', 'celebration', 'festive', 'triumphant', 'victory', 'party', '慶祝', '節慶', '勝利', '凱旋', 'お祝い'],
    leisure:   ['leisure', 'laid back', 'laid-back', 'easygoing', 'lazy', 'lounging', '悠閒', '愜意', '懶散', 'のんびり', 'ゆったり'],
    romantic:  ['romantic', 'love', 'tender', 'sweet', 'intimate', 'valentine', '浪漫', '愛', '溫柔', '甜蜜', 'ロマンチック', '恋'],
    dreamy:    ['dreamy', 'dream', 'ethereal', 'floaty', 'nostalgic', 'hazy', 'rainy', 'rain', 'misty', '夢幻', '夢', '飄渺', '懷舊', '朦朧', '下雨', '雨天', '雨', 'ドリーミー', '夢', '雨'],
    tense:     ['tense', 'tension', 'suspense', 'nervous', 'anxious', 'urgent', '緊張', '懸疑', '焦慮', '緊迫', '緊張', 'サスペンス'],
    crisis:    ['crisis', 'danger', 'alarm', 'emergency', 'chase', 'panic', '危機', '危險', '警報', '追逐', '恐慌', '危機'],
    mystery:   ['mystery', 'mysterious', 'enigmatic', 'eerie', 'curious', 'detective', '神秘', '懸念', '詭異', '偵探', 'ミステリー', '神秘'],
    sad:       ['sad', 'melancholy', 'melancholic', 'sorrow', 'lonely', 'blue', 'wistful', '哀傷', '悲傷', '憂鬱', '孤獨', '惆悵', '悲しい', '切ない'],
    tragic:    ['tragic', 'tragedy', 'grief', 'mourning', 'heartbreak', 'despair', '悲情', '悲劇', '哀慟', '絕望', '心碎', '悲劇'],
    epic:      ['epic', 'grand', 'heroic', 'powerful', 'majestic', 'cinematic', 'massive', '史詩', '宏大', '英雄', '磅礴', '壯麗', '壮大', 'エピック']
  };

  // ---- modifier keyword tables --------------------------------------------
  const FAST_KW = ['fast', 'faster', 'quick', 'upbeat', 'energetic', 'driving', 'high energy', 'high-energy', '快', '快節奏', '輕快', '激昂', '熱血', '速い', 'アップビート'];
  const SLOW_KW = ['slow', 'slower', 'relaxed', 'mellow', 'downtempo', 'laid back', 'gentle', '慢', '慢節奏', '舒緩', '緩慢', '低速', '遅い', 'スロー'];
  const SPARSE_KW = ['minimal', 'minimalist', 'sparse', 'simple', 'stripped', 'bare', 'spacious arrangement', '極簡', '簡約', '簡單', '稀疏', '留白', 'ミニマル', 'シンプル'];
  const DENSE_KW = ['busy', 'dense', 'layered', 'rich', 'full', 'complex', 'maximal', 'lush', '豐富', '層次', '飽滿', '複雜', '濃密', 'リッチ', '重厚'];
  const WET_KW = ['spacious', 'reverb', 'roomy', 'cathedral', 'hall', 'cavernous', 'washy', 'big space', 'wide', '空間感', '空間', '大廳', '殘響', '寬廣', '空靈', 'リバーブ', '広い'];
  const DRY_KW = ['dry', 'tight', 'close', 'intimate', 'punchy', 'upfront', '乾', '緊實', '貼近', '無殘響', 'ドライ', 'タイト'];
  const NODRUM_KW = ['no drums', 'no drum', 'without drums', 'drumless', 'no percussion', 'melody only', 'no beat', 'beatless', '無鼓', '沒有鼓', '不要鼓', '純旋律', '無打擊', '無節奏', 'ドラムなし', '打楽器なし'];
  const DRUM_KW = ['with drums', 'add drums', 'strong beat', 'heavy beat', 'punchy drums', '加鼓', '有鼓', '強節奏', '重拍', 'ドラムあり'];

  const KEY_ROOTS = { 'c': 0, 'c#': 1, 'db': 1, 'd': 2, 'd#': 3, 'eb': 3, 'e': 4, 'f': 5, 'f#': 6, 'gb': 6, 'g': 7, 'g#': 8, 'ab': 8, 'a': 9, 'a#': 10, 'bb': 10, 'b': 11 };

  function hit(hay, list) { return list.some((k) => hay.indexOf(k) !== -1); }
  function firstHit(hay, list) { for (const k of list) if (hay.indexOf(k) !== -1) return k; return null; }
  function countHits(hay, list) { let n = 0; for (const k of list) if (hay.indexOf(k) !== -1) n++; return n; }

  function parse(text, lang) {
    const raw = String(text || '');
    const s = ' ' + raw.toLowerCase().replace(/[，。、]/g, ' ') + ' ';
    const matches = [];
    const patch = {};

    // ---- style: pick the style with the most keyword hits (ties → priority
    // order in STYLE_KW). Scoring avoids a greedy substring (e.g. "spacious")
    // hijacking the match over a clearly-named style.
    let styleId = null, best = 0;
    for (const id of Object.keys(STYLE_KW)) {
      const n = countHits(s, STYLE_KW[id]);
      if (n > best) { best = n; styleId = id; }
    }
    if (styleId) {
      const sd = (window.BGM_STYLES || []).find((x) => x.id === styleId);
      if (sd) {
        patch.style = styleId; patch.bpm = sd.bpm; patch.reverb = sd.reverb; patch.mode = 'auto';
        matches.push({ kind: 'style', label: sd.zh + ' / ' + sd.name });
      }
    }

    // ---- mood seeds (multi) ----
    const seeds = [];
    for (const id of Object.keys(MOOD_KW)) {
      if (hit(s, MOOD_KW[id])) seeds.push(id);
    }
    if (seeds.length) {
      patch.moodSeeds = seeds.slice(0, 4);
      const M = window.BGM_MOODS || [];
      patch.moodSeeds.forEach((id) => { const m = M.find((x) => x.id === id); if (m) matches.push({ kind: 'mood', label: (m.emoji || '') + (m.name || id) }); });
    }

    // ---- explicit BPM ("120 bpm", "bpm 90", "90拍") ----
    const bpmM = raw.match(/(\d{2,3})\s*(?:bpm|拍)/i) || raw.match(/bpm\s*(\d{2,3})/i);
    if (bpmM) {
      const v = Math.max(40, Math.min(220, parseInt(bpmM[1], 10)));
      patch.bpm = v; matches.push({ kind: 'bpm', label: v + ' BPM' });
    } else {
      // relative tempo words nudge the style default
      const base = patch.bpm != null ? patch.bpm : 100;
      if (hit(s, FAST_KW)) { patch.bpm = Math.min(220, Math.round(base + 16)); matches.push({ kind: 'tempo', label: '⏩ ' + (firstHitLabel(s, FAST_KW)) }); }
      else if (hit(s, SLOW_KW)) { patch.bpm = Math.max(40, Math.round(base - 16)); matches.push({ kind: 'tempo', label: '⏪ ' + (firstHitLabel(s, SLOW_KW)) }); }
    }

    // ---- density ----
    if (hit(s, SPARSE_KW)) { patch.density = 0.3; matches.push({ kind: 'density', label: '◦ ' + firstHitLabel(s, SPARSE_KW) }); }
    else if (hit(s, DENSE_KW)) { patch.density = 0.8; matches.push({ kind: 'density', label: '● ' + firstHitLabel(s, DENSE_KW) }); }

    // ---- reverb / space ----
    if (hit(s, WET_KW)) { patch.reverb = Math.min(0.85, (patch.reverb != null ? patch.reverb : 0.34) + 0.28); matches.push({ kind: 'space', label: '◖ ' + firstHitLabel(s, WET_KW) }); }
    else if (hit(s, DRY_KW)) { patch.reverb = Math.max(0.05, (patch.reverb != null ? patch.reverb : 0.34) - 0.2); matches.push({ kind: 'space', label: '◗ ' + firstHitLabel(s, DRY_KW) }); }

    // ---- drums ----
    if (hit(s, NODRUM_KW)) { patch.drums = false; matches.push({ kind: 'drums', label: '🚫 ' + firstHitLabel(s, NODRUM_KW) }); }
    else if (hit(s, DRUM_KW)) { patch.drums = true; matches.push({ kind: 'drums', label: '🥁 ' + firstHitLabel(s, DRUM_KW) }); }

    // ---- key + mode ("c minor", "a小調", "F# 大調", "A マイナー") ----
    // Require an explicit mode word so a stray "a"/"e" in prose isn't read as a key.
    const keyM = raw.match(/\b([a-gA-G][#b]?)\s*(maj(?:or)?|min(?:or)?)\b/) ||
                 raw.match(/([a-gA-G][#b]?)\s*(大調|小調|メジャー|マイナー)/);
    if (keyM && KEY_ROOTS[keyM[1].toLowerCase()] != null) {
      patch.keyIndex = KEY_ROOTS[keyM[1].toLowerCase()];
      const mm = (keyM[2] || '').toLowerCase();
      if (/min|小調|マイナー/.test(mm)) patch.mode = 'minor';
      else if (/maj|大調|メジャー/.test(mm)) patch.mode = 'major';
      const roots = window.BGM_KEYS || [];
      matches.push({ kind: 'key', label: '🎹 ' + (roots[patch.keyIndex] || keyM[1]) + (patch.mode && patch.mode !== 'auto' ? (patch.mode === 'minor' ? ' min' : ' maj') : '') });
    }

    return { patch, matches, hasMatch: matches.length > 0, text: raw };
  }

  function firstHitLabel(hay, list) { const k = firstHit(hay, list); return k || ''; }

  // a few ready-made example prompts per language (for the UI placeholder/chips)
  const EXAMPLES = {
    zh: ['下雨咖啡廳的慵懶 lofi，慢一點、無鼓', '史詩電影戰鬥配樂，緊張、空間感', '明亮歡樂的企業簡報，130 bpm', '夜晚霓虹駕駛 synthwave', '助眠環境音，極簡、A 小調'],
    en: ['rainy café lofi, slow, no drums', 'epic cinematic battle, tense, spacious', 'bright joyful corporate, 130 bpm', 'neon night drive synthwave', 'sleepy ambient, minimal, A minor'],
    ja: ['雨のカフェ lofi、スローでドラムなし', '壮大な映画の戦闘、緊張感・広い空間', '明るく楽しいコーポレート 130bpm', 'ネオンの夜のドライブ synthwave', '眠れるアンビエント、ミニマル、Aマイナー']
  };

  window.BGMPrompt = { parse, EXAMPLES };

  // ==========================================================================
  // AI-assisted parsing (optional). Same return shape as parse(), but an LLM
  // does the understanding so free-form / novel wording maps better. Three
  // sources, in order: (1) a user API key (Anthropic or OpenAI — works in a
  // deployed app), (2) the built-in window.claude helper (preview only, no key),
  // (3) fall back to the offline keyword parser. The model is constrained to the
  // engine's real option set and its JSON is validated + clamped before use, so
  // it can never produce an out-of-range or unknown setting.
  // ==========================================================================
  function buildSchemaPrompt(text, lang) {
    const styles = (window.BGM_STYLES || []).map((s) => s.id + ' (' + s.name + '/' + s.zh + ')').join(', ');
    const moods = (window.BGM_MOODS || []).map((m) => m.id + ' (' + m.name + ')').join(', ');
    const keys = (window.BGM_KEYS || []).join(', ');
    return [
      'You translate a free-form music description into BGM Studio settings.',
      'Return ONLY a JSON object — no prose, no code fences.',
      'Fields (include ONLY the ones the description clearly implies):',
      '  style: one of [' + styles + ']',
      '  bpm: integer 40-220',
      '  density: number 0-1 (sparse↔busy)',
      '  reverb: number 0-1 (dry↔spacious)',
      '  drums: boolean (false = no percussion)',
      '  keyIndex: integer 0-11 mapping to [' + keys + ']',
      "  mode: 'major' | 'minor'",
      '  moodSeeds: array (max 4) from [' + moods + ']',
      '  reason: a short (<12 words) note in the user\'s language',
      'Map vibe/scene words to the closest style + moodSeeds. Be decisive.',
      'Description: "' + String(text || '').replace(/"/g, "'") + '"'
    ].join('\n');
  }

  function extractJSON(s) {
    if (!s) return null;
    let t = String(s).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b < 0) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  }

  // validate + clamp the model's JSON into a safe patch, and build match chips
  function sanitize(obj, lang) {
    const patch = {}, matches = [];
    if (!obj || typeof obj !== 'object') return { patch, matches, hasMatch: false };
    const styleIds = (window.BGM_STYLES || []).map((s) => s.id);
    if (obj.style && styleIds.indexOf(obj.style) !== -1) {
      const sd = window.BGM_STYLES.find((x) => x.id === obj.style);
      patch.style = sd.id; patch.bpm = sd.bpm; patch.reverb = sd.reverb; patch.mode = 'auto';
      matches.push({ kind: 'style', label: sd.zh + ' / ' + sd.name });
    }
    if (obj.bpm != null && isFinite(obj.bpm)) { patch.bpm = Math.max(40, Math.min(220, Math.round(obj.bpm))); matches.push({ kind: 'bpm', label: patch.bpm + ' BPM' }); }
    if (obj.density != null && isFinite(obj.density)) { patch.density = Math.max(0, Math.min(1, +obj.density)); matches.push({ kind: 'density', label: '密度 ' + Math.round(patch.density * 100) + '%' }); }
    if (obj.reverb != null && isFinite(obj.reverb)) { patch.reverb = Math.max(0, Math.min(1, +obj.reverb)); matches.push({ kind: 'space', label: '空間 ' + Math.round(patch.reverb * 100) + '%' }); }
    if (typeof obj.drums === 'boolean') { patch.drums = obj.drums; matches.push({ kind: 'drums', label: obj.drums ? '🥁 有鼓' : '🚫 無鼓' }); }
    const M = window.BGM_MOODS || [];
    if (Array.isArray(obj.moodSeeds)) {
      const seeds = obj.moodSeeds.filter((id) => M.some((m) => m.id === id)).slice(0, 4);
      if (seeds.length) { patch.moodSeeds = seeds; seeds.forEach((id) => { const m = M.find((x) => x.id === id); matches.push({ kind: 'mood', label: (m.emoji || '') + m.name }); }); }
    }
    if (obj.keyIndex != null && obj.keyIndex >= 0 && obj.keyIndex <= 11) {
      patch.keyIndex = obj.keyIndex | 0;
      if (obj.mode === 'major' || obj.mode === 'minor') patch.mode = obj.mode;
      const roots = window.BGM_KEYS || [];
      matches.push({ kind: 'key', label: '🎹 ' + (roots[patch.keyIndex] || '') + (patch.mode && patch.mode !== 'auto' ? (patch.mode === 'minor' ? ' min' : ' maj') : '') });
    }
    return { patch, matches, hasMatch: matches.length > 0, reason: obj.reason || '' };
  }

  async function callProvider(prompt, opts) {
    opts = opts || {};
    const key = (opts.apiKey || '').trim();
    const endpoint = (opts.endpoint || '').trim();
    // backend proxy: the SERVER holds the key and builds/validates the prompt.
    // The browser only sends the raw description + lang and gets settings back —
    // no key ever touches the client. This is the recommended production path.
    if (endpoint) {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: opts._text || '', lang: opts._lang || 'en' })
      });
      if (!r.ok) throw new Error('proxy ' + r.status);
      const d = await r.json();
      // accept { settings:{...} } | { result:'<json>' } | raw settings object
      if (d && typeof d.result === 'string') return d.result;
      return JSON.stringify(d && d.settings ? d.settings : d);
    }
    // explicit provider, else detect from key prefix
    const provider = opts.provider || (key.indexOf('sk-ant') === 0 ? 'anthropic' : (key ? 'openai' : 'builtin'));
    if (provider === 'anthropic' && key) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: opts.model || 'claude-3-5-haiku-latest', max_tokens: 400, messages: [{ role: 'user', content: prompt }] })
      });
      if (!r.ok) throw new Error('anthropic ' + r.status);
      const d = await r.json(); return d.content && d.content[0] && d.content[0].text;
    }
    if (provider === 'openai' && key) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + key },
        body: JSON.stringify({ model: opts.model || 'gpt-4o-mini', max_tokens: 400, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] })
      });
      if (!r.ok) throw new Error('openai ' + r.status);
      const d = await r.json(); return d.choices && d.choices[0] && d.choices[0].message.content;
    }
    if (window.claude && typeof window.claude.complete === 'function') {
      return await window.claude.complete({ messages: [{ role: 'user', content: prompt }] });
    }
    throw new Error('no-ai-provider');
  }

  // returns { patch, matches, hasMatch, source:'ai'|'keyword', reason, error? }
  async function parseAI(text, lang, opts) {
    if (!String(text || '').trim()) return { patch: {}, matches: [], hasMatch: false, source: 'keyword' };
    const o = Object.assign({}, opts, { _text: text, _lang: lang });
    try {
      const raw = await callProvider(buildSchemaPrompt(text, lang), o);
      const obj = extractJSON(raw);
      const res = sanitize(obj, lang);
      if (res.hasMatch) return Object.assign(res, { source: 'ai', text: text });
      // model returned nothing usable → fall back
      return Object.assign(parse(text, lang), { source: 'keyword', aiEmpty: true });
    } catch (e) {
      return Object.assign(parse(text, lang), { source: 'keyword', error: String(e && e.message || e) });
    }
  }

  function aiAvailable(opts) {
    if (opts && ((opts.apiKey || '').trim() || (opts.endpoint || '').trim())) return true;
    return !!(window.claude && typeof window.claude.complete === 'function');
  }

  window.BGMPrompt = { parse, parseAI, aiAvailable, EXAMPLES };
})();
