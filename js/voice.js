/* =========================================================
   Новогодний Меломан — Модуль микрофона и распознавания речи
   - Проверка доступа к микрофону + живой индикатор громкости
   - Распознавание речи (Web Speech API) на ru-RU и en-US
   - Мягкое сравнение спетых слов (ё -> е, Левенштейн <= 1)
   ========================================================= */

class VoiceMicController {
  constructor() {
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.meterRaf = null;

    this.recognition = null;
    this.isListening = false;
    this.keepAlive = false;
    this.currentLang = 'ru-RU';
    this.onTranscript = null;
    this.onLevel = null;
    this.onError = null;
    this.onStateChange = null;
    this.chunkActive = false;
    this.chunkTimers = [];
    this.chunkRecorders = new Set();
  }

  hasSpeechApi() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  hasLiveStream() {
    return Boolean(
      this.stream &&
      this.stream.active &&
      this.stream.getAudioTracks().some((t) => t.readyState === 'live')
    );
  }

  /**
   * Request microphone permission & start live volume meter.
   * Reuses an already-authorized live MediaStream (unmuting it instantly with zero gesture/permission delay on iOS/Android!).
   * Returns { ok: boolean, message: string }
   */
  async startMicStream(onLevel) {
    this.onLevel = onLevel || null;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return {
        ok: false,
        message: 'Браузер не даёт доступ к микрофону (нужен HTTPS или современный Chrome/Safari).',
      };
    }

    try {
      if (this.hasLiveStream()) {
        // Unmute already-authorized stream instantly — works inside async MQTT callbacks on iOS Safari & Android Chrome!
        this.stream.getAudioTracks().forEach((t) => { t.enabled = true; });
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
      } else {
        this.stopMicStream();
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: false, // Keep singing vocals natural (noiseSuppression mutes sustained notes!)
            autoGainControl: true,
          },
        });
      }

      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioCtx();
        if (this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        const source = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        source.connect(this.analyser);
      }

      if (this.meterRaf) cancelAnimationFrame(this.meterRaf);
      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const pct = Math.min(100, Math.round(rms * 360));
        if (this.onLevel) this.onLevel(pct);
        this.meterRaf = requestAnimationFrame(tick);
      };
      tick();

      return { ok: true, message: 'Микрофон подключён! Скажите что-нибудь.' };
    } catch (err) {
      let msg = 'Не удалось включить микрофон.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Доступ к микрофону запрещён! Разрешите микрофон в настройках браузера (значок замка в адресной строке).';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'Микрофон не найден на этом устройстве.';
      } else if (err.name === 'NotReadableError') {
        msg = 'Микрофон занят другим приложением.';
      }
      return { ok: false, message: msg };
    }
  }

  pauseMicStream() {
    if (this.meterRaf) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
    if (this.stream) {
      this.stream.getAudioTracks().forEach((t) => { t.enabled = false; });
    }
    if (this.onLevel) this.onLevel(0);
  }

  stopMicStream() {
    if (this.meterRaf) {
      cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      try { this.audioCtx.close(); } catch (_) {}
      this.audioCtx = null;
    }
    this.analyser = null;
    if (this.onLevel) this.onLevel(0);
  }

  /**
   * Request microphone permission via getUserMedia and immediately release the stream
   * so SpeechRecognition gets exclusive hardware access on Android/iOS/Windows!
   */
  async ensureMicPermission() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return {
        ok: false,
        message: 'Браузер не даёт доступ к микрофону (нужен localhost или HTTPS).',
      };
    }
    try {
      this.stopMicStream();
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach((t) => t.stop());
      return { ok: true };
    } catch (err) {
      let msg = `Нет доступа к микрофону (${err.name || 'ошибка'}).`;
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Доступ к микрофону запрещён! Разрешите микрофон по значку замка в адресной строке браузера.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'Микрофон не найден — проверьте, подключён ли микрофон к ПК/телефону.';
      }
      return { ok: false, message: msg };
    }
  }

  /**
   * Start Web Speech API recognition.
   */
  startRecognition({ lang = 'ru-RU', continuous = true, onTranscript, onError, onStateChange, onStatus }) {
    this.stopRecognition();
    this.currentLang = lang;
    this.onTranscript = onTranscript || null;
    this.onError = onError || null;
    this.onStateChange = onStateChange || null;
    this.onStatus = onStatus || null;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (this.onError) {
        this.onError('Распознавание речи не поддерживается этим браузером (работает в Chrome / Android / Safari).');
      }
      return false;
    }

    this.keepAlive = continuous;
    this._spawnRecognition(SpeechRec);
    return true;
  }

  _spawnRecognition(SpeechRec) {
    const rec = new SpeechRec();
    rec.lang = this.currentLang;
    rec.interimResults = true;
    rec.continuous = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      this.isListening = true;
      if (this.onStateChange) this.onStateChange(true);
      if (this.onStatus) this.onStatus('🎙️ Распознавание запущено — говорите или пойте!');
    };

    rec.onaudiostart = () => {
      if (this.onStatus) this.onStatus('🎙️ Микрофон слышит звук — говорите целевое слово!');
    };

    rec.onspeechstart = () => {
      if (this.onStatus) this.onStatus('🗣️ Речь обнаружена — распознаём слова...');
    };

    rec.onresult = (event) => {
      let primaryText = '';
      let allAltsText = '';
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        primaryText += res[0].transcript + ' ';
        for (let a = 0; a < res.length; a++) {
          allAltsText += res[a].transcript + ' ';
        }
        if (res.isFinal) isFinal = true;
      }
      const cleanedPrimary = primaryText.trim();
      const cleanedAll = allAltsText.trim();
      if (cleanedPrimary && this.onTranscript) {
        this.onTranscript(cleanedPrimary, isFinal, cleanedAll);
      }
    };

    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.keepAlive = false;
        if (this.onError) this.onError('Нет доступа к микрофону для распознавания речи.');
      } else if (this.onError) {
        this.onError(`Ошибка распознавания: ${event.error}`);
      }
    };

    rec.onend = () => {
      this.isListening = false;
      if (this.keepAlive) {
        setTimeout(() => {
          if (this.keepAlive) {
            try { this._spawnRecognition(SpeechRec); } catch (_) {}
          }
        }, 250);
      } else if (this.onStateChange) {
        this.onStateChange(false);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch (_) {
      this.keepAlive = false;
    }
  }

  stopRecognition() {
    this.keepAlive = false;
    this.isListening = false;
    if (this.recognition) {
      try { this.recognition.onend = null; } catch (_) {}
      try { this.recognition.stop(); } catch (_) {}
      this.recognition = null;
    }
    if (this.onStateChange) this.onStateChange(false);
  }

  /**
   * Capture overlapping short audio chunks (~2.6s, staggered by 50%) via MediaRecorder
   * for local Whisper AI STT so words sung across chunk boundaries are never cut in half!
   */
  async startChunkedCapture({ chunkMs = 2600, onLevel, onChunk, onError }) {
    this.stopChunkedCapture();
    let liveLevel = 0;

    const res = await this.startMicStream((pct) => {
      liveLevel = pct;
      if (onLevel) onLevel(pct);
    });
    if (!res.ok) {
      if (onError) onError(res.message);
      return false;
    }

    if (typeof MediaRecorder === 'undefined') {
      if (onError) onError('MediaRecorder не поддерживается в этом браузере.');
      return false;
    }

    const mimeCandidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    this.chunkActive = true;

    const launchLane = () => {
      if (!this.chunkActive || !this.stream) return;
      let lanePeak = liveLevel;
      const peakSampler = setInterval(() => {
        if (liveLevel > lanePeak) lanePeak = liveLevel;
      }, 120);

      const chunks = [];
      let rec;
      try {
        rec = new MediaRecorder(this.stream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: 48000,
        });
      } catch (err) {
        clearInterval(peakSampler);
        if (onError) onError(`Ошибка записи аудио: ${err.message}`);
        return;
      }
      this.chunkRecorders.add(rec);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        clearInterval(peakSampler);
        this.chunkRecorders.delete(rec);
        // If AudioContext is suspended (e.g. auto-started mic without a tap on iOS/Android),
        // analyser reads 0 even while MediaRecorder captures real voice! Never drop chunks when ctx isn't running!
        const ctxRunning = Boolean(this.audioCtx && this.audioCtx.state === 'running');
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        const hadVoice = !ctxRunning || lanePeak >= 1;
        const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
        if (hadVoice && blob.size > 800 && onChunk) {
          onChunk(blob, blob.type);
        }
        if (this.chunkActive) {
          launchLane();
        }
      };
      rec.start();
      const stopTimer = setTimeout(() => {
        if (rec.state === 'recording') {
          try { rec.stop(); } catch (_) {}
        }
      }, chunkMs);
      this.chunkTimers.push(stopTimer);
    };

    // Two overlapping lanes offset by 50% -> half latency + zero chopped words
    launchLane();
    const staggerTimer = setTimeout(() => {
      if (this.chunkActive) launchLane();
    }, Math.round(chunkMs * 0.5));
    this.chunkTimers.push(staggerTimer);
    return true;
  }

  stopChunkedCapture() {
    this.chunkActive = false;
    if (Array.isArray(this.chunkTimers)) {
      this.chunkTimers.forEach((id) => clearTimeout(id));
      this.chunkTimers = [];
    }
    if (this.chunkRecorders) {
      this.chunkRecorders.forEach((rec) => {
        if (rec.state === 'recording') {
          try { rec.onstop = null; rec.stop(); } catch (_) {}
        }
      });
      this.chunkRecorders.clear();
    }
  }

  stopAllKeepStream() {
    this.stopChunkedCapture();
    this.stopRecognition();
    this.pauseMicStream();
  }

  stopAll() {
    this.stopChunkedCapture();
    this.stopRecognition();
    this.stopMicStream();
  }
}

/* ================= Fuzzy Word Matching Helpers ================= */

function normalizeWord(w) {
  return String(w || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]/g, '')
    .replace(/(.)\1{2,}/g, '$1'); // Collapse stretched singing vowels (e.g. "одинооооки" -> "одиноки")
}

// Russian vowel reduction ONLY (о/а, е/и/я) — keeps ALL consonants 100% strict
// so "плахая" matches "плохая" and "павел" matches clipped "повелитель", while "стол" NEVER matches "слов"!
function softVowelFold(w) {
  return normalizeWord(w)
    .replace(/[оа]/g, 'а')
    .replace(/[еиыя]/g, 'и');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function isWordMatchedInTranscript(targetPhrase, transcript) {
  const spokenTokens = String(transcript || '')
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);
  if (spokenTokens.length === 0) return false;

  const targetTokens = String(targetPhrase || '')
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);
  if (targetTokens.length === 0) return false;

  // Glued/concatenated match only for multi-word targets (e.g. "дед мороз" vs "дедмороз")
  if (targetTokens.length > 1) {
    const spokenGlued = softVowelFold(spokenTokens.join(''));
    const targetGlued = softVowelFold(targetTokens.join(''));
    if (targetGlued.length >= 6 && spokenGlued.includes(targetGlued)) return true;
  }

  // Strict consonants + Russian akanie/vowel reduction tuned for singing on Whisper AI
  return targetTokens.every((t) => {
    const tf = softVowelFold(t);
    return spokenTokens.some((s) => {
      if (s === t) return true;
      const sf = softVowelFold(s);
      // Exact match after vowel reduction (e.g. "плахая" == "плохая", "акно" == "окно", "тибя" == "тебя")
      if (sf === tf) return true;
      // Short words (<= 4 chars like "слов", "бред", "глаз"): only exact or vowel-folded exact (never "стол"=="слов"!)
      if (t.length <= 4) {
        return false;
      }
      // 5+ letter words: allow minor inflection/ending difference with identical first letter (vowel-folded)
      if (s.length >= 5 && sf[0] === tf[0] && Math.abs(s.length - t.length) <= 2) {
        const cut = t.length >= 7 ? 2 : 1;
        if (t.length - cut >= 4 && sf.startsWith(tf.slice(0, -cut)) && Math.abs(s.length - t.length) <= cut) {
          return true;
        }
        // Single-character typo/distortion for 6+ letter words (e.g. "сводят" vs "сводит")
        if (t.length >= 6 && levenshtein(sf, tf) <= 1) {
          return true;
        }
      }
      // Chunk-clipped long words (e.g. "повелитель" clipped to "павел" -> "павилитиль".startsWith("павил"))
      if (t.length >= 8 && s.length >= 5 && sf[0] === tf[0] && tf.startsWith(sf)) {
        return true;
      }
      return false;
    });
  });
}

function detectSongLang(lines) {
  const joined = (lines || []).join(' ');
  const latinCount = (joined.match(/[a-zA-Z]/g) || []).length;
  const cyrCount = (joined.match(/[а-яА-ЯёЁ]/g) || []).length;
  return latinCount > cyrCount ? 'en-US' : 'ru-RU';
}

window.voiceMic = new VoiceMicController();
window.isWordMatchedInTranscript = isWordMatchedInTranscript;
window.detectSongLang = detectSongLang;
