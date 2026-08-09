/* ============================================================================
   BGM Studio — AI prompt proxy (Vercel / Netlify Node serverless function)
   The API key lives ONLY in the server env (process.env.ANTHROPIC_API_KEY) —
   never in the browser. Single-purpose endpoint (description → settings); not a
   general LLM passthrough.

   Vercel:
     1. Put this file at  api/prompt.js  in your project.
     2. Project → Settings → Environment Variables:
          ANTHROPIC_API_KEY = sk-ant-...
          ALLOWED_ORIGIN    = https://your-app.com   (optional; comma-sep; "*"=any)
     3. Deploy. Endpoint = https://your-app.com/api/prompt
   Netlify:
     - Put at  netlify/functions/prompt.js  and export `handler` (see bottom).
   Then in BGM Studio → AI 智慧 → 後端代理, paste that URL.
   ========================================================================== */

const STYLES = 'lofi,trap,jazz,classical,ambient,cinematic,synthwave,house,chiptune,bossa,corporate,dnb';
const MOODS = 'brisk,joyful,celebrate,leisure,romantic,dreamy,tense,crisis,mystery,sad,tragic,epic';
const KEYS = 'C,C#,D,D#,E,F,F#,G,G#,A,A#,B';
const MAX_INPUT = 600;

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

function pickOrigin(origin, allow) {
  const list = (allow || '*').split(',').map((s) => s.trim());
  if (list.indexOf('*') !== -1) return '*';
  return list.indexOf(origin) !== -1 ? origin : list[0];
}
function extractJSON(s) {
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

// ---- Vercel-style default export (req, res) ----
export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  res.setHeader('Access-Control-Allow-Origin', pickOrigin(origin, process.env.ALLOWED_ORIGIN));
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  const body = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {});
  const text = (body.text || '').toString().slice(0, MAX_INPUT).trim();
  if (!text) return res.status(400).json({ error: 'empty text' });

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.MODEL || 'claude-3-5-haiku-latest', max_tokens: 400, messages: [{ role: 'user', content: buildPrompt(text) }] })
    });
    if (!r.ok) return res.status(502).json({ error: 'upstream ' + r.status });
    const d = await r.json();
    const settings = extractJSON(d.content && d.content[0] && d.content[0].text || '');
    if (!settings) return res.status(502).json({ error: 'no settings' });
    return res.status(200).json({ settings });
  } catch (e) {
    return res.status(500).json({ error: String(e && e.message || e) });
  }
}
function safeParse(s) { try { return JSON.parse(s); } catch (e) { return {}; } }

// ---- Netlify Functions adapter (uncomment if deploying to Netlify) ----
// export async function handler(event) {
//   const origin = (event.headers && (event.headers.origin || event.headers.Origin)) || '';
//   const cors = { 'Access-Control-Allow-Origin': pickOrigin(origin, process.env.ALLOWED_ORIGIN), 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' };
//   if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors, body: '' };
//   if (event.httpMethod !== 'POST') return { statusCode: 405, headers: cors, body: JSON.stringify({ error: 'method not allowed' }) };
//   const text = (safeParse(event.body || '{}').text || '').toString().slice(0, MAX_INPUT).trim();
//   if (!text) return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'empty text' }) };
//   const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: process.env.MODEL || 'claude-3-5-haiku-latest', max_tokens: 400, messages: [{ role: 'user', content: buildPrompt(text) }] }) });
//   const d = await r.json();
//   const settings = extractJSON(d.content && d.content[0] && d.content[0].text || '');
//   return { statusCode: settings ? 200 : 502, headers: Object.assign({ 'content-type': 'application/json' }, cors), body: JSON.stringify(settings ? { settings } : { error: 'no settings' }) };
// }
