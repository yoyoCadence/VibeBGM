/* ============================================================================
   BGM Studio — Audio input & remix sampler
   Decodes audio OR video files, extracts the audio track, and slices it into
   grains the engine can retrigger at musical pitches.
   Exposes window.BGMInput.
   ========================================================================== */
(function () {
  'use strict';

  const SUPPORTED = ['mp3','wav','m4a','aac','ogg','oga','flac','opus','webm','weba',
                     'mp4','m4v','mov','mkv','avi','3gp','wma','aiff','aif'];

  function ext(name) { const m = /\.([a-z0-9]+)$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; }

  // Try decodeAudioData first (covers most audio + many video containers in
  // Chromium). Fall back to a media element + MediaRecorder capture for the
  // containers the decoder rejects.
  async function decode(file, ctx) {
    const buf = await file.arrayBuffer();
    try {
      return await ctx.decodeAudioData(buf.slice(0));
    } catch (e) {
      return await captureViaElement(file);
    }
  }

  // Fallback: play the file (audio/video) muted-to-graph, record the audio
  // through a MediaStreamDestination, then decode the recorded blob.
  function captureViaElement(file) {
    return new Promise((resolve, reject) => {
      const isVideo = /video/.test(file.type) || ['mp4','m4v','mov','mkv','avi','webm','3gp'].includes(ext(file.name));
      const el = document.createElement(isVideo ? 'video' : 'audio');
      el.preload = 'auto'; el.muted = false; el.crossOrigin = 'anonymous';
      const url = URL.createObjectURL(file); el.src = url;
      el.addEventListener('error', () => { URL.revokeObjectURL(url); reject(new Error('decode-failed')); });
      el.addEventListener('loadedmetadata', async () => {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          const ac = new Ctx();
          const src = ac.createMediaElementSource(el);
          const dest = ac.createMediaStreamDestination();
          src.connect(dest);
          const rec = new MediaRecorder(dest.stream);
          const chunks = [];
          rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
          rec.onstop = async () => {
            try {
              const blob = new Blob(chunks);
              const ab = await blob.arrayBuffer();
              const decoded = await ac.decodeAudioData(ab);
              URL.revokeObjectURL(url);
              resolve(decoded);
            } catch (err) { reject(err); }
          };
          el.play();
          rec.start();
          const cap = Math.min(el.duration || 30, 30);
          setTimeout(() => { rec.stop(); el.pause(); }, cap * 1000);
        } catch (err) { URL.revokeObjectURL(url); reject(err); }
      });
    });
  }

  // Detect transient onsets to slice on; fall back to even slices.
  function sliceBuffer(buffer, target) {
    const data = buffer.getChannelData(0);
    const sr = buffer.sampleRate;
    const dur = buffer.duration;
    const win = Math.floor(sr * 0.04);
    const slices = [];
    // energy envelope
    let prev = 0; const minGap = sr * 0.12;
    let lastCut = -minGap;
    for (let i = 0; i < data.length; i += win) {
      let e = 0; for (let j = i; j < i + win && j < data.length; j++) e += data[j] * data[j];
      e = Math.sqrt(e / win);
      if (e - prev > 0.06 && i - lastCut > minGap) {
        slices.push(i / sr); lastCut = i;
      }
      prev = e;
    }
    // ensure enough slices: even-fill if onset detection was sparse
    if (slices.length < (target || 8)) {
      slices.length = 0;
      const n = target || 12;
      for (let k = 0; k < n; k++) slices.push((k / n) * dur);
    }
    const out = [];
    for (let i = 0; i < slices.length; i++) {
      const start = slices[i];
      const end = i + 1 < slices.length ? slices[i + 1] : dur;
      const len = Math.max(0.08, Math.min(end - start, 0.9));
      out.push({ start, dur: len });
    }
    return out;
  }

  const BGMInput = {
    SUPPORTED,
    accepts() { return SUPPORTED.map((e) => '.' + e).join(',') + ',audio/*,video/*'; },
    isSupported(name) { return SUPPORTED.includes(ext(name)); },

    async load(file, onProgress) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = window.BGMEngine.ctx || new Ctx();
      if (onProgress) onProgress('decoding');
      const buffer = await decode(file, ctx);
      if (onProgress) onProgress('slicing');
      const slices = sliceBuffer(buffer, 16);
      const info = {
        name: file.name,
        duration: buffer.duration,
        sampleRate: buffer.sampleRate,
        channels: buffer.numberOfChannels,
        slices: slices.length,
        sizeMB: (file.size / 1048576).toFixed(1),
        isVideo: /video/.test(file.type) || ['mp4','m4v','mov','mkv','avi','3gp'].includes(ext(file.name))
      };
      // peaks for waveform display
      const peaks = computePeaks(buffer, 240);
      window.BGMEngine.sampler = { buffer, slices, mix: 1 };
      return { info, peaks, slices };
    },

    clear() { window.BGMEngine.sampler = null; }
  };

  function computePeaks(buffer, n) {
    const data = buffer.getChannelData(0);
    const block = Math.floor(data.length / n);
    const peaks = [];
    for (let i = 0; i < n; i++) {
      let max = 0;
      for (let j = i * block; j < (i + 1) * block && j < data.length; j++) {
        const a = Math.abs(data[j]); if (a > max) max = a;
      }
      peaks.push(max);
    }
    return peaks;
  }

  window.BGMInput = BGMInput;
})();
