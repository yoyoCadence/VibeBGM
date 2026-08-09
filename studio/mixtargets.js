/* ============================================================================
   BGM Studio v3 — MixTarget profiles
   Delivery-target mix adjustments applied inside MixEngine. Each profile tunes
   loudness, lead/bass level, reverb, stereo width, midrange masking reduction
   and limiter ceiling for a specific playback context.
   Exposes window.BGMMixTargets.
   ========================================================================== */
(function () {
  'use strict';
  // loudness = master makeup gain · lead/bass = bus gain mult · reverb = send mult
  // width = stereo M/S width (1 = neutral) · midDip = dB cut around 500Hz on MusicBus
  // ceiling = limiter output ceiling (linear)
  // lufs = integrated-loudness delivery target (ITU-R BS.1770), tpMax = true-peak
  // ceiling (dBTP). Used by the optional loudness-normalization pass at render so
  // exports land on each platform's expected loudness instead of "as-mixed".
  const PROFILES = {
    streaming_preview: { name: 'Streaming preview', loudness: 1.0, lead: 1.0, bass: 1.0, reverb: 1.0, width: 1.0, midDip: 0, ceiling: 0.82, lufs: -14, tpMax: -1.0 },
    game_background:   { name: 'Game background',   loudness: 0.85, lead: 0.82, bass: 0.95, reverb: 1.15, width: 1.15, midDip: 2.5, ceiling: 0.8, lufs: -18, tpMax: -1.5 },
    dialogue_safe:     { name: 'Dialogue-safe',     loudness: 0.7, lead: 0.7, bass: 0.85, reverb: 0.85, width: 0.95, midDip: 4.0, ceiling: 0.75, lufs: -23, tpMax: -2.0 },
    mobile_speaker:    { name: 'Mobile speaker',    loudness: 1.0, lead: 1.1, bass: 0.6, reverb: 0.7, width: 0.7, midDip: 0, ceiling: 0.85, lufs: -14, tpMax: -1.0 },
    cinematic_trailer: { name: 'Cinematic trailer', loudness: 1.05, lead: 0.95, bass: 1.1, reverb: 1.35, width: 1.35, midDip: 1.5, ceiling: 0.86, lufs: -16, tpMax: -1.0 }
  };
  const DEFAULT = 'streaming_preview';
  window.BGMMixTargets = { PROFILES, DEFAULT, get: (id) => PROFILES[id] || PROFILES[DEFAULT] };
})();
