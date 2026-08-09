/* ============================================================================
   BGM Studio — AI prompt proxy (plain Node.js, zero dependencies)
   Runs on any server / VM / container. The API key lives ONLY in the process
   env — never in the browser. Single-purpose endpoint (description → settings).

   Run:
     ANTHROPIC_API_KEY=sk-ant-... ALLOWED_ORIGIN=https://your-app.com PORT=8787 \
       node server/node-server.js
   Behind nginx/caddy, proxy a public HTTPS path (e.g. /api/prompt) to this.
   Then in BGM Studio → AI 智慧 → 後端代理, paste the public URL.

   Requires Node 18+ (global fetch). For older Node, add a fetch polyfill.
   ========================================================================== */

const http = require('http');

const STYLES = 'lofi,trap,jazz,classical,ambient,cinematic,synthwave,house,chiptune,bossa,corporate,dnb';
const MOODS = 'brisk,joyful,celebrate,leisure,romantic,dreamy,tense,crisis,mystery,sad,tragic,epic';
const KEYS = 'C,C#,D,D#,E,F,F#,G,G#,A,A#,B';
const MAX_INPUT = 600;
const PORT = process.env.PORT || 8787;

function buildPrompt(text) {
  return [
    'You translate a free-form music description into BGM Studio settings.',
    'Return ONLY a JSON object — no prose, no code fences.',
    'Fields (include ONLY the ones the description clearly implies):',
    '  style: one of [' + STYLES + ']',
    '  bpm: integer 40-220',
    '  density: number 0-1 (sparse..busy)',
    '  reverb: number 0-1 (dry..spacious)',
    '  drums: boolean (false = no percussion)',
    '  keyIndex: integer 0-11 mapping to [' + KEYS + ']',
    "  mode: 'major' | 'minor'",
    '  moodSeeds: array (max 4) from [' + MOODS + ']',
    '  reason: short note (<12 words) in the user\u2019s language',
    'Map vibe/scene words to the closest style + moodSeeds. Be decisive.',
    'Description: "' + String(text || '').slice(0, MAX_INPUT).replace(/"/g, "'") + '"'
  ].join('\n');
}
function pickOrigin(origin) {
  const list = (process.env.ALLOWED_ORIGIN || '*').split(',').map((s) => s.trim());
  if (list.indexOf('*') !== -1) return '*';
  return list.indexOf(origin) !== -1 ? origin : list[0];
}
function extractJSON(s) {
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

// very light per-IP rate limit (in-memory; swap for Redis in a real cluster)
const hits = new Map();
function limited(ip) {
  const now = Date.now(), win = 60000, max = 30;
  const a = (hits.get(ip) || []).filter((t) => now - t < win);
  a.push(now); hits.set(ip, a);
  return a.length > max;
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin || '';
  const cors = {
    'Access-Control-Allow-Origin': pickOrigin(origin),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type'
  };
  const send = (code, obj) => { res.writeHead(code, Object.assign({ 'content-type': 'application/json' }, cors)); res.end(JSON.stringify(obj)); };

  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return send(429, { error: 'rate limited' });

  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > 4000) req.destroy(); });
  req.on('end', async () => {
    let body; try { body = JSON.parse(raw || '{}'); } catch (e) { return send(400, { error: 'bad json' }); }
    const text = (body.text || '').toString().slice(0, MAX_INPUT).trim();
    if (!text) return send(400, { error: 'empty text' });
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: process.env.MODEL || 'claude-3-5-haiku-latest', max_tokens: 400, messages: [{ role: 'user', content: buildPrompt(text) }] })
      });
      if (!r.ok) return send(502, { error: 'upstream ' + r.status });
      const d = await r.json();
      const settings = extractJSON(d.content && d.content[0] && d.content[0].text || '');
      if (!settings) return send(502, { error: 'no settings' });
      send(200, { settings });
    } catch (e) { send(500, { error: String(e && e.message || e) }); }
  });
});

server.listen(PORT, () => console.log('BGM prompt proxy on :' + PORT));
