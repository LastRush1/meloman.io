/* =========================================================
   Новогодний Меломан — Web Audio Synthesizer & SFX Engine
   ========================================================= */

class FestiveAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.sfxEnabled = true;
    this.volume = 0.8;

    this.isPlaying = false;
    this.activeTimers = [];
    this.activeNodes = [];
    this.customTracks = new Map(); // songId -> { url, isRemote, duration? }
    this.currentHtmlAudio = null;
    this.currentSourceType = 'none'; // 'custom' | 'synth' | 'none'
    this.currentTrackMeta = null;
    this.vocalRemoverEnabled = false;
    this.vocalRemoverNodes = null;
    this.synthStartCtxTime = 0;
    this.synthDuration = 0;
    this.playbackGeneration = 0;
    this.onStopCallback = null;

    this.noteFreqCache = {};
    this._buildNoteMap();
  }

  _buildNoteMap() {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const flats = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
    for (let oct = 1; oct <= 7; oct++) {
      names.forEach((n, idx) => {
        const midi = (oct + 1) * 12 + idx;
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        this.noteFreqCache[n + oct] = freq;
      });
    }
    Object.entries(flats).forEach(([flat, sharp]) => {
      for (let oct = 1; oct <= 7; oct++) {
        this.noteFreqCache[flat + oct] = this.noteFreqCache[sharp + oct];
      }
    });
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.8;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setCustomTrack(songId, file) {
    const prev = this.customTracks.get(songId);
    if (prev && !prev.isRemote && prev.url) {
      URL.revokeObjectURL(prev.url);
    }
    const url = URL.createObjectURL(file);
    this.customTracks.set(songId, { url, isRemote: false });
    return url;
  }

  setRemoteTrackUrl(songId, rawUrl) {
    const prev = this.customTracks.get(songId);
    if (prev && !prev.isRemote && prev.url) {
      URL.revokeObjectURL(prev.url);
    }
    const converted = FestiveAudioEngine.convertDriveUrl(rawUrl);
    if (!converted) {
      this.customTracks.delete(songId);
      return null;
    }
    this.customTracks.set(songId, { url: converted, isRemote: true, rawUrl });
    return converted;
  }

  static convertDriveUrl(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    // Google Drive share link: https://drive.google.com/file/d/FILE_ID/view...
    const m1 = str.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) return `https://drive.google.com/uc?export=download&id=${m1[1]}`;
    // Google Drive open?id=FILE_ID or uc?id=FILE_ID
    const m2 = str.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
    if (m2) return `https://drive.google.com/uc?export=download&id=${m2[1]}`;
    // Dropbox share link -> raw audio
    if (str.includes('dropbox.com') && !str.includes('raw=1')) {
      return str.replace(/[?&]dl=0/, '') + (str.includes('?') ? '&raw=1' : '?raw=1');
    }
    return str;
  }

  hasCustomTrack(songId) {
    return this.customTracks.has(songId);
  }

  getCustomTrackInfo(songId) {
    return this.customTracks.get(songId) || null;
  }

  setVolume(val) {
    const v = Math.max(0, Math.min(1, Number(val)));
    this.volume = v;
    if (this.masterGain) {
      this.masterGain.gain.value = v;
    }
    if (this.currentHtmlAudio) {
      this.currentHtmlAudio.volume = v;
    }
  }

  seekBy(deltaSec) {
    if (!this.currentHtmlAudio || !isFinite(this.currentHtmlAudio.duration)) return false;
    const next = Math.max(
      0,
      Math.min(this.currentHtmlAudio.duration - 0.2, this.currentHtmlAudio.currentTime + deltaSec)
    );
    this.currentHtmlAudio.currentTime = next;
    return true;
  }

  seekToRatio(ratio) {
    if (!this.currentHtmlAudio || !isFinite(this.currentHtmlAudio.duration)) return false;
    const r = Math.max(0, Math.min(1, Number(ratio)));
    this.currentHtmlAudio.currentTime = r * this.currentHtmlAudio.duration;
    return true;
  }

  getPlaybackTime() {
    if (this.currentHtmlAudio && isFinite(this.currentHtmlAudio.duration) && this.currentHtmlAudio.duration > 0) {
      return {
        current: this.currentHtmlAudio.currentTime || 0,
        duration: this.currentHtmlAudio.duration,
        isHtmlAudio: true,
        sourceType: this.currentSourceType,
        isPreview: !!(this.currentTrackMeta && this.currentTrackMeta.isPreview),
      };
    }
    if (this.isPlaying && this.currentSourceType === 'synth' && this.ctx && this.synthDuration > 0) {
      return {
        current: Math.max(0, Math.min(this.synthDuration, this.ctx.currentTime - this.synthStartCtxTime)),
        duration: this.synthDuration,
        isHtmlAudio: false,
        sourceType: 'synth',
        isPreview: false,
      };
    }
    return { current: 0, duration: 0, isHtmlAudio: false, sourceType: this.currentSourceType, isPreview: false };
  }

  /**
   * Read the exact duration (in seconds) of a loaded custom MP3 track so LRCLIB
   * can match the exact audio release/edit by duration!
   */
  getCustomTrackDuration(songId) {
    const info = this.customTracks.get(songId);
    if (!info || !info.url) return Promise.resolve(0);
    if (info.duration && info.duration > 0) return Promise.resolve(info.duration);

    return new Promise((resolve) => {
      const probe = new Audio();
      probe.preload = 'metadata';
      const finish = (dur) => {
        const clean = isFinite(dur) && dur > 5 ? Math.round(dur) : 0;
        if (clean > 0) info.duration = clean;
        probe.src = '';
        resolve(clean);
      };
      const timer = setTimeout(() => finish(0), 3000);
      probe.onloadedmetadata = () => {
        clearTimeout(timer);
        finish(probe.duration);
      };
      probe.onerror = () => {
        clearTimeout(timer);
        finish(0);
      };
      probe.src = info.url;
    });
  }

  stop() {
    this.playbackGeneration++;
    this.isPlaying = false;
    this.currentSourceType = 'none';
    this.currentTrackMeta = null;
    this.synthStartCtxTime = 0;
    this.synthDuration = 0;
    this.activeTimers.forEach((id) => clearTimeout(id));
    this.activeTimers = [];

    this.activeNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch (_) {}
    });
    this.activeNodes = [];

    if (this.currentHtmlAudio) {
      this.currentHtmlAudio.onended = null;
      this.currentHtmlAudio.onerror = null;
      this.currentHtmlAudio.pause();
      this.currentHtmlAudio.currentTime = 0;
      this.currentHtmlAudio = null;
    }

    if (this.onStopCallback) {
      const cb = this.onStopCallback;
      this.onStopCallback = null;
      cb();
    }
  }

  setVocalRemover(enabled) {
    this.vocalRemoverEnabled = Boolean(enabled);
    if (this.vocalRemoverNodes) {
      const { directGain, karaokeGain } = this.vocalRemoverNodes;
      directGain.gain.value = this.vocalRemoverEnabled ? 0 : 1;
      karaokeGain.gain.value = this.vocalRemoverEnabled ? 1.15 : 0;
    }
  }

  _attachLocalAudioGraph(audio) {
    try {
      const ctx = this.ctx;
      const src = ctx.createMediaElementSource(audio);

      // Direct path (normal stereo)
      const directGain = ctx.createGain();
      directGain.gain.value = this.vocalRemoverEnabled ? 0 : 1;
      src.connect(directGain);
      directGain.connect(this.masterGain);

      // Karaoke vocal-suppressor path: (L - R) cancels center-panned lead vocals,
      // while lowpass < 150Hz preserves kick & bass!
      const splitter = ctx.createChannelSplitter(2);
      const invR = ctx.createGain();
      invR.gain.value = -1;
      const diffSum = ctx.createGain();
      diffSum.gain.value = 0.85;

      const bassLP = ctx.createBiquadFilter();
      bassLP.type = 'lowpass';
      bassLP.frequency.value = 150;
      const bassGain = ctx.createGain();
      bassGain.gain.value = 0.65;

      const karaokeGain = ctx.createGain();
      karaokeGain.gain.value = this.vocalRemoverEnabled ? 1.15 : 0;

      src.connect(splitter);
      splitter.connect(diffSum, 0); // L
      splitter.connect(invR, 1);    // R -> -R
      invR.connect(diffSum);
      diffSum.connect(karaokeGain);

      src.connect(bassLP);
      bassLP.connect(bassGain);
      bassGain.connect(karaokeGain);

      karaokeGain.connect(this.masterGain);
      this.vocalRemoverNodes = { directGain, karaokeGain };
    } catch (_) {
      this.vocalRemoverNodes = null;
    }
  }

  _playHtmlAudioUrl(url, { isLocalBlob = false, sourceType = 'custom', trackMeta = null, song, options, gen }) {
    if (gen !== this.playbackGeneration || !this.isPlaying) return;

    const audio = new Audio(url);
    audio.volume = this.volume;
    this.currentHtmlAudio = audio;
    this.currentSourceType = sourceType;
    this.currentTrackMeta = trackMeta;
    this.vocalRemoverNodes = null;

    // Only attach Web Audio graph for local Blob URLs (remote URLs may lack CORS headers)
    if (isLocalBlob) {
      this._attachLocalAudioGraph(audio);
    }

    // Optional auto-seek (e.g. jump directly to LRC chorus timestamp on full MP3s!)
    const startAtSec = Number(options.startAtSec || 0);
    if (startAtSec > 0.5 && sourceType === 'custom') {
      audio.addEventListener('loadedmetadata', () => {
        if (gen !== this.playbackGeneration) return;
        if (isFinite(audio.duration) && startAtSec < audio.duration - 2) {
          audio.currentTime = startAtSec;
        }
      }, { once: true });
    }

    let playingFired = false;
    audio.addEventListener('playing', () => {
      if (playingFired || gen !== this.playbackGeneration) return;
      playingFired = true;
      if (options.onPlaying) options.onPlaying({ sourceType, trackMeta });
    });

    const fallbackToSynth = () => {
      if (gen !== this.playbackGeneration || !this.isPlaying) return;
      this.currentHtmlAudio = null;
      if (song.notes && song.notes.length > 0) {
        this._playSynth(song, options, gen);
      } else {
        this.stop();
      }
    };

    audio.onended = () => {
      if (gen === this.playbackGeneration) this.stop();
    };
    audio.onerror = fallbackToSynth;

    if (options.onSourceChange) {
      options.onSourceChange({ type: sourceType, meta: trackMeta });
    }

    audio.play().catch(fallbackToSynth);
  }

  /**
   * Play a song from the song library.
   * Priority: 1) Full MP3 / Google Drive track from 0:00  2) Built-in synth fallback (no 30s previews!)
   * @param {Object} song - Song definition from SONGS
   * @param {Object} options - { maxNotes, onNotePlay, onEnd, forceSynth, onSourceChange, onPlaying }
   */
  playSong(song, options = {}) {
    this.stop();
    this.ensureContext();
    this.isPlaying = true;
    this.onStopCallback = options.onEnd || null;
    const gen = this.playbackGeneration;

    const customTrack = !options.forceSynth && !options.maxNotes
      ? this.customTracks.get(song.id)
      : null;

    if (customTrack && customTrack.url) {
      const isSameOriginAsset = /^assets\//i.test(customTrack.url);
      this._playHtmlAudioUrl(customTrack.url, {
        isLocalBlob: !customTrack.isRemote || isSameOriginAsset,
        sourceType: 'custom',
        trackMeta: { isPreview: false, isRemote: !!customTrack.isRemote && !isSameOriginAsset, isBundled: isSameOriginAsset },
        song,
        options,
        gen,
      });
      return;
    }

    this._playSynth(song, options, gen);
  }

  _playSynth(song, options, gen) {
    if (gen !== this.playbackGeneration || !this.isPlaying) return;
    this.currentSourceType = 'synth';
    this.currentTrackMeta = null;
    if (options.onSourceChange) {
      options.onSourceChange({ type: 'synth', meta: null });
    }

    const bpm = song.bpm || 120;
    const beatSec = 60 / bpm;
    const preset = song.instrument || 'bells';
    const notes = song.notes || [];
    const bass = song.bass || [];

    const maxNotes = options.maxNotes || Infinity;
    let playableCount = 0;
    let timeOffset = 0.06;
    const now = this.ctx.currentTime;

    // Schedule melody
    for (let i = 0; i < notes.length; i++) {
      const [pitch, beats] = notes[i];
      const dur = beats * beatSec;

      if (pitch && pitch !== 'R') {
        if (playableCount >= maxNotes) break;
        const noteIdx = playableCount;
        playableCount++;

        const freq = this.noteFreqCache[pitch];
        if (freq) {
          this._scheduleVoice(freq, now + timeOffset, Math.max(0.08, dur * 0.92), preset, 0.34);
          if (options.onNotePlay) {
            const delayMs = Math.max(0, timeOffset * 1000);
            const tId = setTimeout(() => {
              if (this.isPlaying && gen === this.playbackGeneration) options.onNotePlay(noteIdx);
            }, delayMs);
            this.activeTimers.push(tId);
          }
        }
      }
      timeOffset += dur;
    }

    this.synthStartCtxTime = now;
    this.synthDuration = Math.max(1, timeOffset);
    if (options.onPlaying) {
      options.onPlaying({ sourceType: 'synth', trackMeta: null });
    }

    // Schedule bass accompaniment (only when not in strict N-notes mode)
    if (!options.maxNotes && bass.length > 0) {
      let bassOffset = 0.06;
      for (let i = 0; i < bass.length; i++) {
        const [pitch, beats] = bass[i];
        const dur = beats * beatSec;
        if (bassOffset >= timeOffset) break;
        if (pitch && pitch !== 'R') {
          const freq = this.noteFreqCache[pitch];
          if (freq) {
            this._scheduleBass(freq, now + bassOffset, Math.max(0.1, dur * 0.88), 0.16);
          }
        }
        bassOffset += dur;
      }
    }

    // Subtle festive sleigh-bell pulse for full playback
    if (!options.maxNotes && song.sleighBells !== false) {
      for (let t = 0.06; t < timeOffset; t += beatSec) {
        this._scheduleSleighTick(now + t, 0.035);
      }
    }

    // Auto-stop when finished
    const endTimer = setTimeout(() => {
      if (this.isPlaying && gen === this.playbackGeneration) {
        this.stop();
      }
    }, (timeOffset + 0.5) * 1000);
    this.activeTimers.push(endTimer);
  }

  _scheduleVoice(freq, startTime, duration, preset, volume) {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    const osc1 = ctx.createOscillator();
    let osc2 = null;

    if (preset === 'bells') {
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      filter.frequency.setValueAtTime(4200, startTime);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.22, startTime);
      osc2.connect(g2);
      g2.connect(filter);
    } else if (preset === 'piano') {
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      filter.frequency.setValueAtTime(2600, startTime);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.15, startTime);
      osc2.connect(g2);
      g2.connect(filter);
    } else if (preset === 'synth') {
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(freq * 1.004, startTime);
      filter.frequency.setValueAtTime(1900, startTime);
      filter.frequency.exponentialRampToValueAtTime(750, startTime + duration);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.25, startTime);
      osc2.connect(g2);
      g2.connect(filter);
    } else {
      // brass / warm lead
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      filter.frequency.setValueAtTime(1500, startTime);
      filter.frequency.linearRampToValueAtTime(2400, startTime + Math.min(0.08, duration * 0.3));
    }

    // ADSR Envelope
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.018);
    gain.gain.exponentialRampToValueAtTime(volume * 0.55, startTime + Math.min(0.14, duration * 0.5));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.08);

    osc1.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(startTime);
    osc1.stop(startTime + duration + 0.1);
    this.activeNodes.push(osc1);

    if (osc2) {
      osc2.start(startTime);
      osc2.stop(startTime + duration + 0.1);
      this.activeNodes.push(osc2);
    }
  }

  _scheduleBass(freq, startTime, duration, volume) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.05);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.08);
    this.activeNodes.push(osc);
  }

  _scheduleSleighTick(startTime, volume) {
    const ctx = this.ctx;
    const bufferSize = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(7200, startTime);
    hp.Q.setValueAtTime(3.2, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);

    noise.start(startTime);
    this.activeNodes.push(noise);
  }

  /* ================= Sound Effects ================= */

  playSfx(type) {
    if (!this.sfxEnabled) return;
    this.ensureContext();
    const now = this.ctx.currentTime;

    if (type === 'buzz') {
      this._sfxTone(587.33, now, 0.08, 'triangle', 0.25);
      this._sfxTone(880, now + 0.06, 0.14, 'triangle', 0.25);
    } else if (type === 'correct') {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, i) => {
        this._sfxTone(f, now + i * 0.07, 0.35, 'sine', 0.22);
      });
    } else if (type === 'wrong') {
      this._sfxTone(220, now, 0.18, 'sawtooth', 0.16);
      this._sfxTone(175, now + 0.15, 0.28, 'sawtooth', 0.16);
    } else if (type === 'bonus') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        this._sfxTone(f, now + i * 0.06, 0.28, 'triangle', 0.22);
      });
    } else if (type === 'fanfare') {
      const seq = [
        [523.25, 0, 0.14],
        [523.25, 0.15, 0.14],
        [523.25, 0.3, 0.14],
        [659.25, 0.45, 0.28],
        [587.33, 0.75, 0.14],
        [659.25, 0.9, 0.16],
        [783.99, 1.08, 0.55],
      ];
      seq.forEach(([f, t, d]) => this._sfxTone(f, now + t, d, 'triangle', 0.26));
    } else if (type === 'tick') {
      this._sfxTone(980, now, 0.04, 'sine', 0.12);
    }
  }

  _sfxTone(freq, start, dur, type, vol) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  getFrequencyData() {
    if (!this.analyser) return null;
    const arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    return arr;
  }
}

window.audioEngine = new FestiveAudioEngine();
