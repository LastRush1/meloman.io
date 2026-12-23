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
    this.chunkTimer = null;
    this.chunkRecorder = null;
  }

  hasSpeechApi() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /**
   * Request microphone permission & start live volume meter.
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
      this.stopMicStream();
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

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
   * Capture rolling short audio chunks (~2.2s) via MediaRecorder for local Whisper AI STT!
   * Works in EVERY browser (Chrome, Yandex, Opera, Firefox, iOS Safari, Android Chrome) — zero Google Speech API needed.
   */
  async startChunkedCapture({ chunkMs = 2200, onLevel, onChunk, onError }) {
    this.stopChunkedCapture();
    let peakSinceLastChunk = 0;

    const res = await this.startMicStream((pct) => {
      if (pct > peakSinceLastChunk) peakSinceLastChunk = pct;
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

    const recordOneSlice = () => {
      if (!this.chunkActive || !this.stream) return;
      peakSinceLastChunk = 0;
      const chunks = [];
      let rec;
      try {
        rec = new MediaRecorder(this.stream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: 24000,
        });
      } catch (err) {
        if (onError) onError(`Ошибка записи аудио: ${err.message}`);
        return;
      }
      this.chunkRecorder = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const hadVoice = peakSinceLastChunk >= 4;
        const blob = new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' });
        if (hadVoice && blob.size > 800 && onChunk) {
          onChunk(blob, blob.type);
        }
        if (this.chunkActive) {
          recordOneSlice();
        }
      };
      rec.start();
      this.chunkTimer = setTimeout(() => {
        if (rec.state === 'recording') {
          try { rec.stop(); } catch (_) {}
        }
      }, chunkMs);
    };

    recordOneSlice();
    return true;
  }

  stopChunkedCapture() {
    this.chunkActive = false;
    if (this.chunkTimer) {
      clearTimeout(this.chunkTimer);
      this.chunkTimer = null;
    }
    if (this.chunkRecorder && this.chunkRecorder.state === 'recording') {
      try { this.chunkRecorder.onstop = null; this.chunkRecorder.stop(); } catch (_) {}
    }
    this.chunkRecorder = null;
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
    .replace(/[^a-zа-я0-9]/g, '');
}

// Soft Russian phonetic folding for singing (о/а, е/и/я, voiced->voiceless endings)
function phoneticFold(w) {
  return normalizeWord(w)
    .replace(/[оа]/g, 'а')
    .replace(/[еиыя]/g, 'и')
    .replace(/б/g, 'п')
    .replace(/в/g, 'ф')
    .replace(/г/g, 'к')
    .replace(/д/g, 'т')
    .replace(/ж/g, 'ш')
    .replace(/з/g, 'с');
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

  // Also check glued/concatenated transcript (e.g. "соскалы" or "дедмороз")
  const spokenGlued = spokenTokens.join('');
  const targetGlued = targetTokens.join('');
  if (targetGlued.length >= 4 && spokenGlued.includes(targetGlued)) return true;

  const spokenFolded = spokenTokens.map(phoneticFold);

  // Match if every meaningful token of targetPhrase appears softly in spokenTokens
  return targetTokens.every((t) => {
    const maxDist = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
    const tFold = phoneticFold(t);

    return spokenTokens.some((s, idx) => {
      if (s === t) return true;
      if (t.length >= 4 && s.length >= 4) {
        if (s.includes(t) || (t.includes(s) && s.length >= Math.max(4, t.length - 2))) return true;
        if (Math.abs(s.length - t.length) <= 2 && (s.startsWith(t.slice(0, -1)) || t.startsWith(s.slice(0, -1)))) return true;
      }
      if (levenshtein(s, t) <= maxDist) return true;
      // Phonetic fallback for singing distortions (e.g. "лёт" vs "лёд", "малако" vs "молоко")
      if (tFold.length >= 4 && spokenFolded[idx].length >= 3 && levenshtein(spokenFolded[idx], tFold) <= 1) return true;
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
