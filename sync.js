/* BGM Studio — hit-point sync (tasks.md P3, first part). Given the times of cues in a video or a game
 * (a cut, an explosion, a door), show where each lands on the beat grid of the Live track and find
 * nearby tempos at which every cue falls on a beat or on a bar line.
 * Pure functions, no DOM: BGMSync.parseMarkers / place / suggest. */
(function () {
  const MAX_MARKERS = 20;

  /** "12.5, 1:05.25 90" → { times: [12.5, 65.25, 90], bad: [] }. Seconds or m:ss(.ms); sorted, duplicates dropped. */
  function parseMarkers(text) {
    const times = [], bad = [];
    String(text || '').split(/[\s,，、;；]+/).filter(Boolean).forEach((tok) => {
      const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(tok);
      const secs = m ? (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]) : NaN;
      if (!m || !isFinite(secs) || (m[1] && Number(m[2]) >= 60)) bad.push(tok);
      else times.push(Math.round(secs * 1000) / 1000);
    });
    const unique = [...new Set(times)].sort((a, b) => a - b).slice(0, MAX_MARKERS);
    return { times: unique, bad };
  }

  /** Where a time falls on the grid: 1-based bar and beat of the nearest beat, and the signed offsets (ms)
   *  to that beat and to the nearest bar line. Positive = the cue comes after the beat. */
  function place(time, bpm, beatsPerBar) {
    const beatSec = 60 / bpm, barSec = beatSec * beatsPerBar;
    const beatIdx = Math.round(time / beatSec), barIdx = Math.round(time / barSec);
    return {
      time,
      bar: Math.floor(beatIdx / beatsPerBar) + 1,
      beat: (beatIdx % beatsPerBar) + 1,
      beatOffsetMs: Math.round((time - beatIdx * beatSec) * 1000),
      barOffsetMs: Math.round((time - barIdx * barSec) * 1000),
      downbeatBar: barIdx + 1
    };
  }

  /** Tempo settings near the current one at which every cue lands within tolMs of a beat (or a bar line).
   *  setting → played tempo is (setting + shift) × rate: shift is what style / purpose / mood seeds add.
   *  Returns up to `limit` options, nearest to the current setting first. */
  function suggest(times, opts) {
    const o = Object.assign({ shift: 0, rate: 1, beatsPerBar: 4, tolMs: 25, grid: 'beat', min: 40, max: 200, span: 0.15, limit: 3 }, opts);
    if (!times.length) return [];
    const lo = Math.max(o.min, Math.ceil(o.setting * (1 - o.span))), hi = Math.min(o.max, Math.floor(o.setting * (1 + o.span)));
    const out = [];
    for (let s = lo; s <= hi; s++) {
      const played = (s + o.shift) * o.rate;
      if (!(played > 0)) continue;
      const worst = Math.max(...times.map((t) => {
        const p = place(t, played, o.beatsPerBar);
        return Math.abs(o.grid === 'bar' ? p.barOffsetMs : p.beatOffsetMs);
      }));
      if (worst <= o.tolMs) out.push({ setting: s, played: Math.round(played * 100) / 100, worstMs: worst });
    }
    out.sort((a, b) => Math.abs(a.setting - o.setting) - Math.abs(b.setting - o.setting) || a.worstMs - b.worstMs);
    return out.slice(0, o.limit);
  }

  const api = { parseMarkers, place, suggest, MAX_MARKERS };
  if (typeof window !== 'undefined') window.BGMSync = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
