/* ============================================================================
   BGM Studio — AI prompt proxy (Cloudflare Workers)
   Securely turns a free-form music description into BGM Studio settings.
   The Anthropic/OpenAI key lives ONLY in the Worker's secret env — never in the
   browser. This endpoint does ONE job (music description → settings JSON); it is
   NOT a general LLM passthrough, so a leaked URL can't be abused for arbitrary
   completions.

   Deploy (free tier works):
     1. npm i -g wrangler && wrangler login
     2. wrangler secret put ANTHROPIC_API_KEY      # paste your key
     3. (optional) set ALLOWED_ORIGIN in wrangler.toml [vars], e.g.
          ALLOWED_ORIGIN = "https://your-app.com"   # comma-separated, or "*" for any
     4. wrangler deploy
     5. In BGM Studio → AI 智慧 → 後端代理, paste:  https://<worker>.workers.dev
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

function corsHeaders(origin, allow) {
  const list = (allow || '*').split(',').map((s) => s.trim());
  const ok = list.indexOf('*') !== -1 ? '*' : (list.indexOf(origin) !== -1 ? origin : list[0]);
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Access-Control-Max-Age': '86400'
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin, env.ALLOWED_ORIGIN);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return new Response('method not allowed', { status: 405, headers: cors });

    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'bad json' }, 400, cors); }
    const text = (body && body.text || '').toString().slice(0, MAX_INPUT).trim();
    if (!text) return json({ error: 'empty text' }, 400, cors);

    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({ model: env.MODEL || 'claude-3-5-haiku-latest', max_tokens: 400, messages: [{ role: 'user', content: buildPrompt(text) }] })
      });
      if (!r.ok) return json({ error: 'upstream ' + r.status }, 502, cors);
      const d = await r.json();
      const raw = d.content && d.content[0] && d.content[0].text || '';
      const settings = extractJSON(raw);
      if (!settings) return json({ error: 'no settings' }, 502, cors);
      return json({ settings }, 200, cors);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500, cors);
    }
  }
};

function extractJSON(s) {
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}
function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), { status, headers: Object.assign({ 'content-type': 'application/json' }, cors) });
}
