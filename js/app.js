/* =========================================================
   Новогодний Меломан — Логика игры для пар
   Разминка (AI-картинки/видео -> очерёдность)
   -> Тур 1: Пропуск слова (1-й участник)
   -> Тур 2: Замена слова (2-й участник)
   -> Финал и салют
   ========================================================= */

(() => {
  'use strict';

  const DEFAULT_PAIRS = [
    { name: 'Снежинки', p1: 'Участник 1', p2: 'Участник 2', emoji: '❄️', color: '#38bdf8', key: '1' },
    { name: 'Мандаринки', p1: 'Участник 1', p2: 'Участник 2', emoji: '🍊', color: '#fb7185', key: '2' },
    { name: 'Бенгальские огни', p1: 'Участник 1', p2: 'Участник 2', emoji: '✨', color: '#fbbf24', key: '3' },
    { name: 'Ёлочки', p1: 'Участник 1', p2: 'Участник 2', emoji: '🎄', color: '#34d399', key: '4' },
  ];

  const EMOJI_CHOICES = ['❄️', '🍊', '✨', '🎄', '⛄', '🥂', '🎅', '🦌', '🎁', '🔔', '🌟', '🧣'];

  const FINALE_AWARDS = [
    '🏆 Главные Меломаны Нового года',
    '🥈 Золотые голоса праздника',
    '🥉 Мастера новогоднего драйва',
    '🎉 Душа новогодней компании',
  ];

  const ROUND_META = {
    warmup: {
      tag: 'РАЗМИНКА • ОЧЕРЁДНОСТЬ',
      emoji: '🎨',
      title: 'Новогодняя разминка от нейросети',
      desc: 'Угадывайте новогодние песни по картинкам от нейросети (или загрузите своё фото/видео). Кто наберёт больше баллов в разминке — тот поёт первым!',
      rules: [
        '4 новогодние загадки-картинки (можно загрузить своё фото или видео)',
        'Нажимайте кнопку своей пары или клавиши 1–4, как только узнали песню',
        'По итогам разминки выстраивается очерёдность выступлений в 1 и 2 турах!',
      ],
    },
    round1: {
      tag: 'ТУР 1 • ПОЁТ 1-Й УЧАСТНИК ПАРЫ',
      emoji: '🎤',
      title: 'Тур 1: Пропуск слова',
      desc: 'Каждой паре выпадает своя случайная песня (от новогодних хитов до Lady Gaga и КиШа). 1-й участник пары поёт и вставляет пропущенные слова!',
      rules: [
        'У каждой пары своя уникальная случайная песня',
        'На сцене только 1-й участник пары',
        'Когда участник закончил — ведущий жмёт большую кнопку ⏹ СТОП, и тогда открывается проверка ответа!',
      ],
    },
    round2: {
      tag: 'ТУР 2 • ПОЁТ 2-Й УЧАСТНИК ПАРЫ',
      emoji: '🤪',
      title: 'Тур 2: Замена слова на неверное',
      desc: 'Теперь очередь 2-го участника каждой пары! В тексте песни несколько слов специально заменены на смешные и неверные — нужно спеть и исправить их на лету!',
      rules: [
        'Каждой паре выпадает новая случайная песня без повторов',
        'Поёт 2-й участник пары — нельзя сбиться и спеть смешную подмену!',
        'Нажмите ⏹ СТОП, чтобы открыть правильный текст и оценить выступление!',
      ],
    },
    round3: {
      tag: 'ТУР 3 • ТЕЛЕПАТИЯ ВСЛЕПУЮ',
      emoji: '🙈',
      title: 'Тур 3: Одна песня по одному (вслепую!)',
      desc: 'Сначала 🔴 1-й участник сам включает музыку и поёт всю песню с пропусками, пока 🔵 2-му закрывают глаза и уши. Затем возвращаем 2-го — он поёт ТУ ЖЕ песню с ТЕМИ ЖЕ пропусками. Засчитываются слова, которые ОБА спели верно!',
      rules: [
        'Закрываем глаза и уши 🔵 2-му участнику (чтобы не слышал и не видел текст)',
        '🔴 1-й участник сам включает музыку и поёт всю песню с пропусками',
        'Возвращаем 🔵 2-го — он поёт ту же песню с теми же пропусками. Засчитываются общие верные слова!',
      ],
    },
    round4: {
      tag: 'ТУР 4 • ФИНАЛЬНЫЙ ДУЭТ',
      emoji: '🎶',
      title: 'Тур 4: Песня для двоих',
      desc: 'Финальный тур! Пара поёт вдвоём или по очереди, вставляя пропущенные слова в песню. Повышенные финальные баллы!',
      rules: [
        'Финальная случайная песня для каждой пары',
        'Пойте вдвоём дуэтом или по очереди, заполняя пропуски',
        'После выступления всех пар — награждение победителей и новогодний салют!',
      ],
    },
  };

  /* ================= Application State ================= */
  const state = {
    isTestMode: false,
    isSongSandbox: false,
    round4Slot: 0, // 0 = duet, 1 = p1, 2 = p2
    round3Attempt: 1, // 1 = P1 blind solo, 2 = P2 blind solo
    round3WaitingForP2: false,
    round3P1Hits: new Set(),
    round3P1Words: {},
    round3P2Hits: new Set(),
    round3P2Words: {},
    langMode: 'ru', // 'ru' (только русские) | 'all' (русские + зарубежные)
    customPoolIds: new Set(), // IDs loaded from user's MP3 folder / Google Drive
    customPoolOnly: false,
    pairCount: 4,
    teams: [],
    singOrder: [], // array of team indices sorted after warmup
    currentRound: 'setup', // setup | warmup | round1 | round2 | finale
    pendingRound: null,

    // Used song IDs across the whole game (no repeats!)
    usedSongIds: new Set(),

    // Warmup state
    warmupMode: 'mix', // mix | antonym | official | rewrite | emoji | image
    warmupRiddles: [],
    warmupIndex: 0,
    warmupPlaced: [], // team indices that already locked their spot in singOrder
    warmupBuzzedTeam: null,
    warmupLockedTeams: new Set(),
    warmupResolved: false,
    warmupStopped: false,

    // Round 1-4 song pool & performance state
    roundSongs: [], // [{ song, takenBy: teamIdx | null }]
    singTurnIdx: 0, // index into state.singOrder
    currentSong: null,
    singStopped: false,
    singRevealed: false,
    singAwarded: false,
    showFullRevealLyrics: false,
    currentTargetWords: [],
    currentTargetLineIndices: [],
    matchedFieldIndices: new Set(),
    sungFieldWords: {},
    singBloopers: [],
    allGameBloopers: [],
    rouletteTimerId: null,
    autoPlayTimerId: null,
    buzzToastTimerId: null,

    // Effects
    snowEnabled: true,
  };

  /* ================= DOM Helpers ================= */
  const $ = (id) => document.getElementById(id);

  function showScreen(screenId) {
    clearAutoPlay();
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $(screenId).classList.add('active');
    const showScore = !['screen-setup', 'screen-finale', 'screen-mobile'].includes(screenId);
    $('scoreboard-bar').classList.toggle('hidden', !showScore);
  }

  function clearAutoPlay() {
    if (state.autoPlayTimerId) {
      clearInterval(state.autoPlayTimerId);
      state.autoPlayTimerId = null;
    }
    const wNote = $('warmup-autoplay-note');
    const sNote = $('sing-autoplay-note');
    if (wNote) wNote.classList.add('hidden');
    if (sNote) sNote.classList.add('hidden');
  }

  function scheduleAutoPlay(noteElId, playFn, seconds = 3) {
    clearAutoPlay();
    const noteEl = $(noteElId);
    let left = seconds;
    const prefix = noteElId === 'warmup-autoplay-note' ? '🎵 Мелодия-подсказка включится через' : '🎵 Музыка включится через';
    if (noteEl) {
      noteEl.textContent = `${prefix} ${left}...`;
      noteEl.classList.remove('hidden');
    }
    state.autoPlayTimerId = setInterval(() => {
      left--;
      if (left > 0) {
        if (noteEl) noteEl.textContent = `${prefix} ${left}...`;
      } else {
        clearAutoPlay();
        playFn();
      }
    }, 1000);
  }

  function showTvBuzzToast(title, subtitle) {
    const toast = $('tv-buzz-toast');
    $('tv-buzz-title').textContent = title;
    $('tv-buzz-sub').textContent = subtitle;
    toast.classList.remove('hidden');
    if (state.buzzToastTimerId) clearTimeout(state.buzzToastTimerId);
    state.buzzToastTimerId = setTimeout(() => {
      toast.classList.add('hidden');
    }, 2600);
  }

  function setRoundBadge(text) {
    const prefix = state.isTestMode && state.currentRound !== 'setup' ? '🧪 ТЕСТ • ' : '';
    $('round-indicator').innerHTML = `<span class="round-badge">${prefix}${text}</span>`;
  }

  function getActiveSongsPool() {
    if (state.isTestMode) {
      const base = TEST_SONGS_POOL;
      if (state.langMode === 'ru') {
        const ruOnly = base.filter((s) => detectSongLang(s.gapLines) === 'ru-RU');
        if (ruOnly.length >= state.teams.length) return ruOnly;
      }
      return base;
    }

    let pool = SONGS_POOL;
    if (state.customPoolOnly && state.customPoolIds.size > 0) {
      pool = SONGS_POOL.filter((s) => state.customPoolIds.has(s.id));
    }
    if (state.langMode === 'ru') {
      const ruOnly = pool.filter((s) => detectSongLang(s.gapLines) === 'ru-RU');
      if (ruOnly.length >= state.teams.length) return ruOnly;
    }
    return pool;
  }

  function buildDynamicRewriteWarmupRiddles() {
    const out = [];
    const pool = shuffleArray([...SONGS_POOL]);
    for (const song of pool) {
      if (out.length >= 24) break;
      const saved = getSavedKaraokeSync(song.id);
      const rawItems = saved && Array.isArray(saved.items) && saved.items.length >= 3
        ? saved.items.filter((x) => (x.section || 'verse') !== 'chorus')
        : (song.gapLines || []).map((t) => ({ text: t, plainText: stripMarkup(t) }));
      const goodLines = rawItems
        .map((it) => ({
          text: String(it.text || ''),
          swapText: String(it.swapText || ''),
          plain: String(it.plainText || stripMarkup(it.text || '')).trim(),
        }))
        .filter((it) => it.plain.length >= 12);
      if (goodLines.length < 3) continue;

      // Prefer a 4-line slice that already has smart LLM swaps in swapText
      let bestStart = 0;
      let bestSmartCount = -1;
      for (let sIdx = 0; sIdx <= Math.max(0, goodLines.length - 4); sIdx++) {
        const cnt = goodLines.slice(sIdx, sIdx + 4).filter((x) => /\{\{[^|}]+\|[^}]+\}\}/.test(x.swapText)).length;
        if (cnt > bestSmartCount) {
          bestSmartCount = cnt;
          bestStart = sIdx;
        }
      }
      const slice = goodLines.slice(bestStart, bestStart + 4);
      const swappedLines = [];
      let swapsCount = 0;
      const usedLlmSwaps = bestSmartCount > 0;
      slice.forEach((it, idx) => {
        if (/\{\{[^|}]+\|[^}]+\}\}/.test(it.swapText)) {
          swapsCount++;
          swappedLines.push(it.swapText);
          return;
        }
        if (usedLlmSwaps) {
          swappedLines.push(it.plain);
          return;
        }
        let src = it.text;
        // If line has no {{gap}} markup yet, wrap a long word so convertGapLineToSwapLine can replace it
        if (!/\{\{[^}]+\}\}/.test(src)) {
          src = it.plain.replace(/([а-яА-ЯёЁa-zA-Z]{5,})(?![а-яА-ЯёЁa-zA-Z]*[а-яА-ЯёЁa-zA-Z]{5,})/, '{{$1}}');
        }
        const swapped = typeof window.convertGapLineToSwapLine === 'function'
          ? window.convertGapLineToSwapLine(src, idx + out.length)
          : src;
        if (/\{\{([^|}]+)\|([^}]+)\}\}/.test(swapped)) swapsCount++;
        swappedLines.push(swapped);
      });
      if (swapsCount === 0) continue;

      out.push({
        id: `txt-rw-${song.id}`,
        style: 'rewrite',
        badge: usedLlmSwaps ? '🧠 УМНАЯ ПОДМЕНА (ИЗ ВАШЕЙ БАЗЫ)' : '🤪 РЕРАЙТ (ИЗ ВАШЕЙ БАЗЫ)',
        mediaType: 'text',
        lines: swappedLines,
        originalText: slice.map((x) => x.plain).join(' / '),
        title: song.title,
        artist: song.artist,
        hint: `Исполнитель: ${song.artist}. Подсвеченные слова заменены по смыслу!`,
        songId: song.id,
      });
    }
    return out;
  }

  function getActiveWarmupRiddles(modeOverride = null) {
    if (state.isTestMode) return TEST_WARMUP_RIDDLES;
    const mode = modeOverride || state.warmupMode || 'mix';
    const textPool = Array.isArray(window.WARMUP_TEXT_RIDDLES) ? window.WARMUP_TEXT_RIDDLES : [];
    const imgPool = Array.isArray(WARMUP_RIDDLES) ? WARMUP_RIDDLES : [];

    if (mode === 'image') return imgPool;
    if (mode === 'antonym') return textPool.filter((r) => r.style === 'antonym');
    if (mode === 'official') return textPool.filter((r) => r.style === 'official');
    if (mode === 'emoji') return textPool.filter((r) => r.style === 'emoji');
    if (mode === 'rewrite') {
      const rw = buildDynamicRewriteWarmupRiddles();
      return rw.length > 0 ? rw : textPool;
    }

    // 'mix' — balanced variety of Antonyms + Official + Dynamic Rewrites + Emoji + AI Pictures!
    const rw = buildDynamicRewriteWarmupRiddles().slice(0, 8);
    return [...textPool, ...rw, ...imgPool];
  }

  function clearBotTimers() {
    if (typeof window._clearBotTimers === 'function') window._clearBotTimers();
  }
  function scheduleBotWarmupAction() {
    if (typeof window._scheduleBotWarmupAction === 'function') window._scheduleBotWarmupAction();
  }
  function scheduleBotSongPick(teamIdx) {
    if (typeof window._scheduleBotSongPick === 'function') window._scheduleBotSongPick(teamIdx);
  }
  function scheduleBotSingTurn() {
    if (typeof window._scheduleBotSingTurn === 'function') window._scheduleBotSingTurn();
  }

  /* ================= Screen Wake Lock (Prevent Phone & TV Sleep) ================= */
  let screenWakeLock = null;

  async function requestScreenWakeLock() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    try {
      if (screenWakeLock && !screenWakeLock.released) return;
      screenWakeLock = await navigator.wakeLock.request('screen');
    } catch (_) {}
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestScreenWakeLock();
    }
  });
  window.addEventListener('pointerdown', () => requestScreenWakeLock(), { passive: true });

  /* ================= Initialization ================= */
  function init() {
    loadSavedCustomData();
    loadSavedKaraokeSyncs();
    loadBundledMusicManifest();
    initLocalServerBridge();
    initVolumeControl();
    initSyncStudio();
    buildGarland();
    initSnow();
    initFireworks();
    initVisualizer();
    initSeekBar();
    initSetupScreen();
    initLobbyAndMobile();
    bindGlobalEvents();
    renderSoundbank();
    checkSavedSession();

    // If opened with ?room=XXXX on a phone, jump straight into mobile controller!
    // Otherwise (TV / PC main screen), immediately create a live lobby with QR code so phones can scan right away!
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const brokerParam = parseInt(params.get('b') || '0', 10) || 0;
    if (roomParam) {
      openMobileController(roomParam, brokerParam);
    } else if (typeof window._openTvLobby === 'function') {
      window._openTvLobby(true);
    }
  }

  /* ================= Volume & MP3 Seek Bar ================= */
  const LS_VOLUME_KEY = 'meloman_volume_v1';
  const LS_SESSION_KEY = 'meloman_session_v1';

  function initVolumeControl() {
    const slider = $('input-volume');
    if (!slider) return;
    try {
      const saved = localStorage.getItem(LS_VOLUME_KEY);
      if (saved !== null) slider.value = saved;
    } catch (_) {}
    window.audioEngine.setVolume(parseInt(slider.value, 10) / 100);

    slider.addEventListener('input', () => {
      const val = parseInt(slider.value, 10);
      window.audioEngine.setVolume(val / 100);
      try { localStorage.setItem(LS_VOLUME_KEY, String(val)); } catch (_) {}
    });
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function initSeekBar() {
    const wrap = $('sing-seek-wrap');
    const range = $('sing-seek-range');
    const timeEl = $('sing-seek-time');
    let isDragging = false;

    range.addEventListener('pointerdown', () => { isDragging = true; });
    range.addEventListener('pointerup', () => { isDragging = false; });
    range.addEventListener('input', () => {
      window.audioEngine.seekToRatio(parseInt(range.value, 10) / 1000);
    });

    $('btn-seek-back').addEventListener('click', () => window.audioEngine.seekBy(-10));
    $('btn-seek-fwd').addEventListener('click', () => window.audioEngine.seekBy(10));

    setInterval(() => {
      if (!$('screen-sing').classList.contains('active')) {
        wrap.classList.add('hidden');
        return;
      }
      const info = window.audioEngine.getPlaybackTime();
      if (info.isHtmlAudio && info.duration > 0) {
        wrap.classList.remove('hidden');
        if (!isDragging) {
          range.value = String(Math.round((info.current / info.duration) * 1000));
        }
        timeEl.textContent = `${formatSec(info.current)} / ${formatSec(info.duration)}`;
      } else {
        wrap.classList.add('hidden');
      }
    }, 250);
  }

  /* ================= F5 Auto-Save & Session Resume ================= */
  function saveGameSession() {
    if (state.currentRound === 'setup' || state.currentRound === 'finale' || state.teams.length === 0) return;
    try {
      const payload = {
        timestamp: Date.now(),
        isTestMode: state.isTestMode,
        langMode: state.langMode,
        pairCount: state.pairCount,
        teams: state.teams,
        singOrder: state.singOrder,
        currentRound: state.currentRound,
        singTurnIdx: state.singTurnIdx,
        usedSongIds: [...state.usedSongIds],
      };
      localStorage.setItem(LS_SESSION_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function clearSavedSession() {
    try { localStorage.removeItem(LS_SESSION_KEY); } catch (_) {}
    $('resume-session-banner').classList.add('hidden');
  }

  function checkSavedSession() {
    try {
      const raw = localStorage.getItem(LS_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      // Ignore sessions older than 12 hours
      if (!saved || !saved.teams || Date.now() - saved.timestamp > 12 * 3600 * 1000) {
        clearSavedSession();
        return;
      }
      const roundNames = {
        warmup: 'Разминка',
        round1: 'Тур 1 (Пропуск слова)',
        round2: 'Тур 2 (Замена слова)',
        round3: 'Тур 3 (Совпадения)',
        round4: 'Тур 4 (Финал)',
      };
      const label = roundNames[saved.currentRound] || saved.currentRound;
      $('resume-session-text').textContent = `💾 Найдена незавершённая игра: ${label} • ${saved.teams.length} пары`;
      $('resume-session-banner').classList.remove('hidden');
    } catch (_) {}
  }

  function resumeSavedSession() {
    try {
      const raw = localStorage.getItem(LS_SESSION_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      state.isTestMode = Boolean(saved.isTestMode);
      state.langMode = saved.langMode || 'ru';
      state.pairCount = saved.pairCount || saved.teams.length;
      state.teams = saved.teams;
      state.singOrder = saved.singOrder && saved.singOrder.length ? saved.singOrder : saved.teams.map((_, i) => i);
      state.usedSongIds = new Set(saved.usedSongIds || []);
      renderScoreboard();
      window.audioEngine.ensureContext();

      if (saved.currentRound === 'warmup') {
        showRoundIntro('warmup');
      } else if (['round1', 'round2', 'round3', 'round4'].includes(saved.currentRound)) {
        showRoundIntro(saved.currentRound);
      } else {
        showRoundIntro('round1');
      }

      // Let players reconnect seamlessly right after resuming a saved session!
      if (window.lobbyManager && window.lobbyManager.mode === 'host') {
        window.lobbyManager.broadcastTeams();
        const connectedCount = window.lobbyManager.getJoinedPlayers().length;
        if (connectedCount < 2) {
          $('modal-lobby-qr')?.classList.remove('hidden');
        }
      }
    } catch (_) {
      clearSavedSession();
    }
  }

  /* ================= Custom Songs & Google Drive Persistence ================= */
  const LS_URLS_KEY = 'meloman_remote_urls_v1';
  const LS_SONGS_KEY = 'meloman_custom_songs_v1';

  function loadSavedCustomData() {
    try {
      const savedSongs = JSON.parse(localStorage.getItem(LS_SONGS_KEY) || '[]');
      if (Array.isArray(savedSongs)) {
        savedSongs.forEach((s) => {
          if (s && s.id && !SONGS_POOL.some((x) => x.id === s.id)) {
            SONGS_POOL.push(s);
          }
        });
      }
      const savedUrls = JSON.parse(localStorage.getItem(LS_URLS_KEY) || '{}');
      if (savedUrls && typeof savedUrls === 'object') {
        Object.entries(savedUrls).forEach(([id, rawUrl]) => {
          if (rawUrl) window.audioEngine.setRemoteTrackUrl(id, rawUrl);
        });
      }
    } catch (_) {}
    updateSongsCountLabel();
  }

  function saveRemoteUrlToStorage(songId, rawUrl) {
    try {
      const map = JSON.parse(localStorage.getItem(LS_URLS_KEY) || '{}');
      if (rawUrl) map[songId] = rawUrl;
      else delete map[songId];
      localStorage.setItem(LS_URLS_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function addCustomSongToPool(songObj, rawAudioUrl) {
    if (!songObj || !songObj.title) return null;
    const id = songObj.id || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry = {
      id,
      genre: songObj.genre || 'ruspop',
      title: songObj.title.trim(),
      artist: (songObj.artist || 'Своя песня').trim(),
      bpm: 120,
      instrument: 'piano',
      sleighBells: false,
      gapLines: songObj.gapLines,
      swapLines: songObj.swapLines,
      notes: songObj.notes || [['C5', 1], ['E5', 1], ['G5', 1], ['C6', 1]],
      bass: songObj.bass || [['C3', 2], ['G2', 2]],
    };

    if (!SONGS_POOL.some((x) => x.id === id)) {
      SONGS_POOL.push(entry);
      try {
        const saved = JSON.parse(localStorage.getItem(LS_SONGS_KEY) || '[]');
        saved.push(entry);
        localStorage.setItem(LS_SONGS_KEY, JSON.stringify(saved));
      } catch (_) {}
    }

    if (rawAudioUrl) {
      window.audioEngine.setRemoteTrackUrl(id, rawAudioUrl);
      saveRemoteUrlToStorage(id, rawAudioUrl);
    }

    updateSongsCountLabel();
    return entry;
  }

  function updateSongsCountLabel() {
    const btnSpan = document.querySelector('#btn-soundbank span');
    if (btnSpan) btnSpan.textContent = `Песни (${SONGS_POOL.length})`;
  }

  function buildGarland() {
    const garland = $('garland');
    const count = Math.max(16, Math.floor(window.innerWidth / 54));
    garland.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const bulb = document.createElement('span');
      bulb.className = `bulb c${i % 4}`;
      garland.appendChild(bulb);
    }
  }

  /* ================= Setup Screen ================= */
  function initSetupScreen() {
    function applyPairCount(cnt) {
      const safeCnt = [1, 2, 3, 4].includes(Number(cnt)) ? Number(cnt) : 4;
      state.pairCount = safeCnt;
      document.querySelectorAll('.count-btn').forEach((b) => {
        b.classList.toggle('active', parseInt(b.dataset.count, 10) === safeCnt);
      });
      renderPairInputs();
      if (window.lobbyManager) {
        window.lobbyManager.pruneTeamsBeyond(state.pairCount);
        window.lobbyManager.broadcastTeams();
        window.lobbyManager.broadcastStatus({ pairCount: state.pairCount });
        if (window.lobbyManager.hasBots()) {
          const firstCard = document.querySelector('#pairs-setup-grid .pair-input-card');
          const humanName = firstCard?.querySelector('.member-1-input')?.value.trim() || 'Вы';
          window.lobbyManager.addBotPlayers(state.pairCount, humanName.startsWith('🤖') ? 'Вы' : humanName);
        }
      }
    }

    function applyLangMode(lang) {
      const safeLang = lang === 'all' ? 'all' : 'ru';
      state.langMode = safeLang;
      document.querySelectorAll('.lang-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.lang === safeLang);
      });
      if (window.lobbyManager) {
        window.lobbyManager.broadcastStatus({ langMode: state.langMode });
      }
    }

    window._applyPairCount = applyPairCount;
    window._applyLangMode = applyLangMode;

    document.querySelectorAll('.count-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPairCount(parseInt(btn.dataset.count, 10));
      });
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyLangMode(btn.dataset.lang);
      });
    });

    renderPairInputs();

    function launchGame(testMode, fromRemote = false) {
      const lobby = window.lobbyManager;
      if (lobby.mode === 'host' && !fromRemote) {
        const joined = lobby.getJoinedPlayers();
        if (joined.length === 0) {
          if (!confirm('Ни один телефон ещё не выбрал пару в лобби. Начать игру без телефонов?')) return;
        } else if (!lobby.areAllPlayersReady()) {
          const readyCnt = joined.filter((p) => p.isReady).length;
          if (!confirm(`Не все игроки нажали «ГОТОВ» (${readyCnt} из ${joined.length}). Всё равно начать?`)) return;
        }
      }

      state.isTestMode = testMode;
      state.isSongSandbox = false;
      $('sing-sandbox-bar').classList.add('hidden');
      readTeamsFromInputs();
      state.usedSongIds = new Set();
      state.singOrder = state.teams.map((_, i) => i);
      window.audioEngine.ensureContext();
      window.audioEngine.playSfx('fanfare');
      // 1-pair dev test mode: skip Warmup and jump straight to Round 1 song picking so 2 mics can test immediately!
      if (state.teams.length === 1) {
        startSingRound('round1');
        return;
      }
      lobby.broadcastStatus({
        phase: 'warmup',
        buttonMode: 'know',
        text: '🎨 Игра началась! Готовимся к разминке — жмите «Я ЗНАЮ!»',
      });
      showRoundIntro('warmup');
    }

    window._launchGame = launchGame;
    $('btn-start-game').addEventListener('click', () => launchGame(false));
    $('btn-start-test').addEventListener('click', () => launchGame(true));
    $('btn-resume-session').addEventListener('click', resumeSavedSession);
    $('btn-clear-session').addEventListener('click', clearSavedSession);

    // Developer Mode toggle (OFF by default for clean party gameplay; remembered in localStorage)
    const devChk = $('chk-dev-mode');
    const applyDevMode = (enabled) => {
      document.body.classList.toggle('dev-mode', Boolean(enabled));
      if (devChk) devChk.checked = Boolean(enabled);
      try { localStorage.setItem('meloman_dev_mode_v1', enabled ? '1' : '0'); } catch (_) {}
      if (!enabled && state.pairCount === 1) {
        applyPairCount(2);
      }
      if (window.lobbyManager) {
        window.lobbyManager.broadcastStatus({ devMode: Boolean(enabled) });
      }
    };
    try {
      applyDevMode(localStorage.getItem('meloman_dev_mode_v1') === '1');
    } catch (_) {
      applyDevMode(false);
    }
    if (devChk) {
      devChk.addEventListener('change', () => applyDevMode(devChk.checked));
    }
  }

  function renderPairInputs() {
    const grid = $('pairs-setup-grid');
    const existing = {};
    grid.querySelectorAll('.pair-input-card').forEach((card, idx) => {
      existing[idx] = {
        name: card.querySelector('.pair-name-input')?.value,
        p1: card.querySelector('.member-1-input')?.value,
        p2: card.querySelector('.member-2-input')?.value,
        emoji: card.querySelector('.pair-emoji-pick')?.textContent,
      };
    });

    grid.innerHTML = '';
    for (let i = 0; i < state.pairCount; i++) {
      const def = DEFAULT_PAIRS[i];
      const nameVal = existing[i]?.name ?? def.name;
      const p1Val = existing[i]?.p1 ?? def.p1;
      const p2Val = existing[i]?.p2 ?? def.p2;
      const emojiVal = existing[i]?.emoji ?? def.emoji;

      const card = document.createElement('div');
      card.className = 'pair-input-card';
      card.style.setProperty('--team-color', def.color);
      card.innerHTML = `
        <div class="pair-card-head">
          <span>Пара ${i + 1}</span>
          <span class="key-pill">Клавиша ${def.key}</span>
        </div>
        <div class="pair-input-row">
          <button type="button" class="pair-emoji-pick" title="Сменить значок">${emojiVal}</button>
          <input type="text" class="pair-name-input" maxlength="22" value="${escapeHtml(nameVal)}" placeholder="Название пары" />
        </div>
        <div class="pair-members-row">
          <input type="text" class="pair-member-input member-1-input" maxlength="16" value="${escapeHtml(p1Val)}" placeholder="🔵 Синий (Игрок 1)" title="🔵 Синий — поёт в 1 туре" />
          <input type="text" class="pair-member-input member-2-input" maxlength="16" value="${escapeHtml(p2Val)}" placeholder="🔴 Красный (Игрок 2)" title="🔴 Красный — поёт во 2 туре" />
        </div>
      `;

      const emojiBtn = card.querySelector('.pair-emoji-pick');
      emojiBtn.addEventListener('click', () => {
        const curIdx = EMOJI_CHOICES.indexOf(emojiBtn.textContent);
        emojiBtn.textContent = EMOJI_CHOICES[(curIdx + 1) % EMOJI_CHOICES.length];
        window.lobbyManager.broadcastTeams();
      });

      card.querySelector('.pair-name-input').addEventListener('input', () => {
        window.lobbyManager.broadcastTeams();
      });

      grid.appendChild(card);
    }
    window.lobbyManager.broadcastTeams();
  }

  function readTeamsFromInputs() {
    const activeCountBtn = document.querySelector('.count-btn.active');
    if (activeCountBtn && activeCountBtn.dataset.count) {
      state.pairCount = parseInt(activeCountBtn.dataset.count, 10) || state.pairCount;
    }
    const cards = Array.from(document.querySelectorAll('#pairs-setup-grid .pair-input-card')).slice(0, state.pairCount);
    state.teams = cards.map((card, i) => {
      const def = DEFAULT_PAIRS[i];
      return {
        id: i,
        name: card.querySelector('.pair-name-input').value.trim() || def.name,
        p1: card.querySelector('.member-1-input').value.trim() || 'Участник 1',
        p2: card.querySelector('.member-2-input').value.trim() || 'Участник 2',
        emoji: card.querySelector('.pair-emoji-pick').textContent,
        color: def.color,
        key: def.key,
        score: 0,
        warmupScore: 0,
      };
    });
    renderScoreboard();
  }

  /* ================= Scoreboard ================= */
  function renderScoreboard() {
    const grid = $('scoreboard-grid');
    grid.innerHTML = '';

    const activeTeamIdx =
      ['round1', 'round2', 'round3', 'round4'].includes(state.currentRound)
        ? state.singOrder[state.singTurnIdx]
        : null;

    state.teams.forEach((team, idx) => {
      const card = document.createElement('div');
      card.className = 'score-card';
      card.style.setProperty('--team-color', team.color);

      if (activeTeamIdx === idx) card.classList.add('active-turn');
      if (state.warmupBuzzedTeam === idx) card.classList.add('buzzed');

      card.innerHTML = `
        <div class="score-left">
          <span class="score-emoji">${team.emoji}</span>
          <div>
            <div class="score-name">${escapeHtml(team.name)}</div>
            <div class="score-key">${escapeHtml(team.p1)} &amp; ${escapeHtml(team.p2)}</div>
          </div>
        </div>
        <div class="score-right">
          <div class="score-val">${team.score}</div>
          <div class="score-adjust">
            <button class="adj-btn" data-team="${idx}" data-delta="50" title="+50 баллов">+</button>
            <button class="adj-btn" data-team="${idx}" data-delta="-50" title="−50 баллов">−</button>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });

    grid.querySelectorAll('.adj-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.team, 10);
        const delta = parseInt(btn.dataset.delta, 10);
        state.teams[idx].score = Math.max(0, state.teams[idx].score + delta);
        renderScoreboard();
      });
    });
  }

  function addScore(teamIdx, pts, isWarmup = false) {
    state.teams[teamIdx].score += pts;
    if (isWarmup) state.teams[teamIdx].warmupScore += pts;
    renderScoreboard();
    saveGameSession();
  }

  /* ================= Round Intro & Order Reveal ================= */
  function showRoundIntro(roundKey) {
    window.audioEngine.stop();
    state.pendingRound = roundKey;
    const meta = ROUND_META[roundKey];

    $('intro-emoji').textContent = meta.emoji;
    $('intro-tag').textContent = meta.tag;
    $('intro-title').textContent = meta.title;
    $('intro-desc').textContent = meta.desc;
    if (roundKey === 'warmup') {
      const stages = Math.max(1, state.teams.length - 1);
      const word = stages === 1 ? 'раунд' : (stages < 5 ? 'раунда' : 'раундов');
      $('intro-rules').innerHTML = [
        `Для ${state.teams.length} пар играем <strong>${stages} ${word} разминки</strong> — каждый раунд определяет следующее место в очереди!`,
        'Угадавшая пара занимает место в очереди и больше не мешает остальным разыгрывать следующие места',
        'Можно угадывать по <strong>перевёртышам (антонимам)</strong>, <strong>умному переводу</strong>, <strong>смешному рерайту из вашей базы песен</strong>, <strong>эмодзи</strong> или <strong>нейро-картинкам</strong>!',
      ].map((r) => `<li>${r}</li>`).join('');
    } else {
      $('intro-rules').innerHTML = meta.rules.map((r) => `<li>${r}</li>`).join('');
    }

    const modePicker = $('warmup-mode-picker');
    if (modePicker) {
      modePicker.classList.toggle('hidden', roundKey !== 'warmup' || state.isTestMode);
      modePicker.querySelectorAll('.warmup-mode-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.wmode === (state.warmupMode || 'mix'));
      });
    }

    const orderBox = $('intro-order-box');
    const wheelStage = $('order-wheel-stage');
    const wheelWinner = $('order-wheel-winner');
    const skipWheelBtn = $('btn-skip-warmup-wheel');
    if (wheelStage) wheelStage.classList.add('hidden');
    if (wheelWinner) wheelWinner.classList.add('hidden');
    if (skipWheelBtn) skipWheelBtn.classList.toggle('hidden', roundKey !== 'warmup');

    if (['round1', 'round2', 'round3', 'round4'].includes(roundKey)) {
      if (roundKey === 'round1') finalizeSingingOrder();
      orderBox.classList.remove('hidden');
      renderIntroOrderList(roundKey);
    } else {
      orderBox.classList.add('hidden');
    }

    setRoundBadge(meta.title);
    showScreen('screen-round-intro');

    window.lobbyManager.broadcastStatus({
      phase: 'intro',
      pendingRound: roundKey,
      warmupMode: state.warmupMode || 'mix',
      isTestMode: Boolean(state.isTestMode),
      buttonMode: 'know',
      isSinging: false,
      text: roundKey === 'warmup'
        ? '🎭 Ведущий выбирает формат разминки...'
        : `🎤 Скоро старт: ${meta.title}!`,
    });
  }

  function renderIntroOrderList(roundKey) {
    const list = $('intro-order-list');
    if (!list) return;
    list.innerHTML = '';
    state.singOrder.forEach((teamIdx, pos) => {
      const team = state.teams[teamIdx];
      if (!team) return;
      let singer = 'Случайный певец (жребий)';
      if (roundKey === 'round1') singer = team.p1;
      else if (roundKey === 'round2') singer = team.p2;
      else if (roundKey === 'round3') singer = `${team.p1} → ${team.p2}`;
      const pill = document.createElement('div');
      pill.className = 'order-pill';
      pill.style.setProperty('--team-color', team.color);
      const medal = pos === 0 ? '🥇' : pos === 1 ? '🥈' : pos === 2 ? '🥉' : `${pos + 1}`;
      pill.innerHTML = `
        <span class="order-num">${medal}</span>
        <span>${team.emoji} ${escapeHtml(team.name)} <small>(${escapeHtml(singer)})</small></span>
      `;
      list.appendChild(pill);
    });
  }

  /* ================= Wheel of Fortune (Who goes first!) ================= */
  let orderWheelSpinning = false;
  let orderWheelAngle = 0;

  function drawOrderWheel(angleRad) {
    const canvas = $('order-wheel-canvas');
    if (!canvas || state.teams.length === 0) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const r = W / 2 - 14;
    const n = state.teams.length;
    const slice = (Math.PI * 2) / n;

    ctx.clearRect(0, 0, W, H);

    // Outer golden rim
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
    ctx.fillStyle = '#1b2838';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f6d07a';
    ctx.stroke();

    // Draw team slices
    state.teams.forEach((team, i) => {
      const start = angleRad + i * slice;
      const end = start + slice;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, end);
      ctx.closePath();
      ctx.fillStyle = team.color || '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.stroke();

      // Label inside slice
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + slice / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 4;
      ctx.font = 'bold 15px system-ui, sans-serif';
      const shortName = team.name.length > 13 ? team.name.slice(0, 12) + '…' : team.name;
      ctx.fillText(`${team.emoji} ${shortName}`, r - 18, 5);
      ctx.restore();
    });

    // Rim lights
    const bulbs = Math.max(12, n * 4);
    for (let b = 0; b < bulbs; b++) {
      const a = angleRad + (b / bulbs) * Math.PI * 2;
      const bx = cx + Math.cos(a) * (r + 5);
      const by = cy + Math.sin(a) * (r + 5);
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fillStyle = b % 2 === 0 ? '#ffe66d' : '#ffffff';
      ctx.fill();
    }

    // Center festive hub
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#0f1c2e';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f6d07a';
    ctx.stroke();

    ctx.font = '22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎄', cx, cy + 1);
  }

  function spinOrderWheel() {
    if (orderWheelSpinning || state.teams.length < 2) return;
    orderWheelSpinning = true;

    const stage = $('order-wheel-stage');
    const winnerBanner = $('order-wheel-winner');
    const spinBtn = $('btn-spin-order-wheel');
    if (stage) stage.classList.remove('hidden');
    if (winnerBanner) winnerBanner.classList.add('hidden');
    if (spinBtn) {
      spinBtn.disabled = true;
      spinBtn.textContent = '🎡 Крутим...';
    }

    window.audioEngine.ensureContext();
    const n = state.teams.length;
    const slice = (Math.PI * 2) / n;
    const winnerIdx = Math.floor(Math.random() * n);

    // Top pointer is at -PI/2 (270 deg). Land near center of winnerIdx's slice!
    const pointerAngle = -Math.PI / 2;
    const jitter = (Math.random() - 0.5) * slice * 0.55;
    const targetMod = pointerAngle - (winnerIdx * slice + slice / 2) + jitter;
    const fullSpins = (6 + Math.floor(Math.random() * 3)) * Math.PI * 2;
    const startAngle = orderWheelAngle;
    const deltaMod = ((targetMod - startAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const totalDelta = fullSpins + deltaMod;

    const durationMs = 4200;
    const t0 = performance.now();
    let lastSliceIdx = -1;

    function frame(now) {
      const p = Math.min(1, (now - t0) / durationMs);
      // Smooth quartic ease-out for dramatic slowdown
      const eased = 1 - Math.pow(1 - p, 4);
      orderWheelAngle = startAngle + totalDelta * eased;
      drawOrderWheel(orderWheelAngle);

      // Tick sound each time a segment passes the top pointer
      const rel = (((pointerAngle - orderWheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const curSlice = Math.floor(rel / slice) % n;
      if (curSlice !== lastSliceIdx) {
        lastSliceIdx = curSlice;
        if (p < 0.98) window.audioEngine.playSfx('tick');
      }

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        orderWheelSpinning = false;
        const rest = shuffleArray(state.teams.map((_, i) => i).filter((i) => i !== winnerIdx));
        state.singOrder = [winnerIdx, ...rest];
        const winTeam = state.teams[winnerIdx];

        renderIntroOrderList(state.pendingRound || 'round1');
        if (winnerBanner && winTeam) {
          winnerBanner.textContent = `🥇 Первыми выходят: ${winTeam.emoji} ${winTeam.name}!`;
          winnerBanner.classList.remove('hidden');
        }
        if (spinBtn) {
          spinBtn.disabled = false;
          spinBtn.textContent = '🎡 Крутить ещё раз';
        }
        window.audioEngine.playSfx('fanfare');
        launchFireworksBurst(4);
        showTvBuzzToast(`🥇 Первыми идут ${winTeam.emoji} ${winTeam.name}!`, 'Колесо Фортуны выбрало очерёдность!');
      }
    }
    requestAnimationFrame(frame);
  }

  function finalizeSingingOrder() {
    // Keep already placed teams from warmup in exact order, fill any unplaced randomly
    const placed = [...state.warmupPlaced];
    const unplaced = shuffleArray(
      state.teams.map((_, i) => i).filter((i) => !placed.includes(i))
    );
    state.singOrder = [...placed, ...unplaced];
  }

  /* ================= WARMUP (AI IMAGE / VIDEO RIDDLES) ================= */
  function startWarmup() {
    state.currentRound = 'warmup';
    const maxStages = Math.max(1, state.teams.length - 1);
    state.warmupRiddles = shuffleArray(getActiveWarmupRiddles().map((r) => ({ ...r }))).slice(0, maxStages);
    state.warmupIndex = 0;
    state.warmupPlaced = [];

    setRoundBadge('🎨 Разминка (Очерёдность)');
    showScreen('screen-warmup');
    loadWarmupRiddle();
    saveGameSession();
  }

  function renderWarmupOrderBar() {
    const bar = $('warmup-order-bar');
    bar.innerHTML = '';
    const nextSpot = state.warmupPlaced.length;
    for (let pos = 0; pos < state.teams.length; pos++) {
      const slot = document.createElement('div');
      slot.className = 'queue-slot';
      const teamIdx = state.warmupPlaced[pos];
      if (teamIdx !== undefined) {
        const team = state.teams[teamIdx];
        slot.classList.add('filled');
        slot.style.setProperty('--team-color', team.color);
        slot.textContent = `${pos + 1}-е: ${team.emoji} ${team.name}`;
      } else if (pos === nextSpot && pos < state.teams.length - 1) {
        slot.classList.add('current');
        slot.textContent = `${pos + 1}-е место: разыгрывается сейчас`;
      } else if (pos === state.teams.length - 1) {
        slot.textContent = `${pos + 1}-е место: оставшаяся пара`;
      } else {
        slot.textContent = `${pos + 1}-е место: ?`;
      }
      bar.appendChild(slot);
    }
  }

  function loadWarmupRiddle() {
    window.audioEngine.stop();
    const riddle = state.warmupRiddles[state.warmupIndex];
    state.warmupBuzzedTeam = null;
    state.warmupLockedTeams = new Set();
    state.warmupResolved = false;
    state.warmupStopped = false;

    const totalStages = state.warmupRiddles.length;
    const currentSpot = state.warmupIndex + 1;
    $('warmup-progress').textContent = totalStages === 1
      ? 'Разминка • Разыгрываем 1-е место'
      : `Этап ${currentSpot} из ${totalStages} • Разыгрываем ${currentSpot}-е место`;
    renderWarmupOrderBar();

    // Render Image, Video, or Twisted Text Card
    const imgEl = $('warmup-image');
    const vidEl = $('warmup-video');
    const txtCard = $('warmup-text-card');
    const txtBadge = $('warmup-text-badge');
    const txtBody = $('warmup-text-body');
    const pointsBadge = $('warmup-points-badge');
    vidEl.pause();

    if (riddle.mediaType === 'text') {
      imgEl.classList.add('hidden');
      vidEl.classList.add('hidden');
      vidEl.removeAttribute('src');
      if (txtCard) {
        txtCard.classList.remove('hidden');
        txtCard.classList.toggle('is-emoji', riddle.style === 'emoji');
      }
      if (txtBadge) txtBadge.textContent = riddle.badge || '🔤 ИЗМЕНЁННЫЙ ТЕКСТ';
      if (txtBody) {
        txtBody.innerHTML = (riddle.lines || [])
          .map((line) => {
            const html = escapeHtml(String(line || '')).replace(
              /\{\{([^|}]+)\|([^}]+)\}\}/g,
              '<span class="warmup-text-swap">$1</span>'
            );
            return `<div class="warmup-text-line">${html}</div>`;
          })
          .join('');
      }
      if (pointsBadge) pointsBadge.textContent = `${riddle.badge || '🔤 Изменённый текст'} • +100 баллов`;
    } else if (riddle.mediaType === 'video') {
      if (txtCard) txtCard.classList.add('hidden');
      imgEl.classList.add('hidden');
      vidEl.classList.remove('hidden');
      vidEl.src = riddle.mediaSrc;
      if (pointsBadge) pointsBadge.textContent = '🎬 Видео-загадка • +100 баллов';
    } else {
      if (txtCard) txtCard.classList.add('hidden');
      vidEl.classList.add('hidden');
      vidEl.removeAttribute('src');
      imgEl.classList.remove('hidden');
      imgEl.src = riddle.mediaSrc;
      if (pointsBadge) pointsBadge.textContent = '🎨 Нейро-загадка • +100 баллов';
    }

    $('warmup-hint-box').classList.add('hidden');
    $('warmup-answer-box').classList.add('hidden');
    $('warmup-judge-box').classList.add('hidden');

    // Keep Reveal Answer button always accessible for the host
    $('btn-warmup-reveal').classList.remove('hidden');
    $('btn-warmup-next').classList.add('hidden');

    const status = $('warmup-status');
    status.classList.remove('highlight');
    status.textContent = `Разыгрываем ${currentSpot}-е место в очереди! Какая песня загадана?`;

    renderWarmupBuzzers();
    renderScoreboard();

    window.lobbyManager.broadcastStatus({
      phase: 'warmup',
      buttonMode: 'know',
      text: `🎨 Разминка: разыгрываем ${currentSpot}-е место! Жмите «Я ЗНАЮ!»`,
      hostAnswer: `${riddle.title} — ${riddle.artist}`,
    });

    // Only auto-start warmup melody if a real MP3 track is attached (avoid noisy synth beep over AI riddles!)
    const r0 = state.warmupRiddles[state.warmupIndex];
    if (r0 && window.audioEngine.hasCustomTrack(r0.songId)) {
      scheduleAutoPlay('warmup-autoplay-note', () => {
        const r = state.warmupRiddles[state.warmupIndex];
        const song = r && getSongById(r.songId);
        if (song && !state.warmupResolved && state.warmupBuzzedTeam === null) {
          window.audioEngine.playSong(song);
        }
      }, 3);
    }

    scheduleBotWarmupAction();
  }

  function renderWarmupBuzzers() {
    const container = $('warmup-buzzers');
    container.innerHTML = '';
    state.teams.forEach((team, idx) => {
      const placedPos = state.warmupPlaced.indexOf(idx);
      const alreadyPlaced = placedPos !== -1;

      const btn = document.createElement('button');
      btn.className = 'buzzer-btn';
      btn.style.setProperty('--team-color', team.color);
      if (alreadyPlaced) {
        btn.classList.add('locked');
        btn.disabled = true;
      } else if (state.warmupLockedTeams.has(idx)) {
        btn.classList.add('locked');
        btn.disabled = true;
      }
      if (state.warmupBuzzedTeam === idx) btn.classList.add('selected');
      if (state.warmupResolved || (state.warmupBuzzedTeam !== null && state.warmupBuzzedTeam !== idx)) {
        btn.disabled = true;
      }

      const rightBadge = alreadyPlaced
        ? `<span class="key-pill">✅ ${placedPos + 1}-е место</span>`
        : `<span class="key-pill">${team.key}</span>`;

      btn.innerHTML = `
        <span class="buzzer-left">
          <span>${team.emoji}</span>
          <span>${escapeHtml(team.name)}</span>
        </span>
        ${rightBadge}
      `;
      btn.addEventListener('click', () => handleWarmupBuzz(idx));
      container.appendChild(btn);
    });
  }

  function handleWarmupBuzz(teamIdx) {
    if (
      state.warmupResolved ||
      state.warmupBuzzedTeam !== null ||
      state.warmupLockedTeams.has(teamIdx) ||
      state.warmupPlaced.includes(teamIdx)
    ) return;
    clearAutoPlay();
    clearBotTimers();
    window.audioEngine.stop();
    $('warmup-video').pause();
    window.audioEngine.playSfx('buzz');

    state.warmupBuzzedTeam = teamIdx;
    const team = state.teams[teamIdx];

    const status = $('warmup-status');
    status.classList.add('highlight');
    status.textContent = `🔔 Отвечает пара «${team.name}»!`;

    $('warmup-judge-team').textContent = `${team.emoji} ${team.name} — ответ верный?`;
    $('warmup-judge-box').classList.remove('hidden');

    renderWarmupBuzzers();
    renderScoreboard();

    const curRiddle = state.warmupRiddles[state.warmupIndex];
    window.lobbyManager.broadcastStatus({
      phase: 'warmup',
      buttonMode: 'know',
      text: `🔔 Отвечает пара «${team.name}»!`,
      hostAnswer: curRiddle ? `${curRiddle.title} — ${curRiddle.artist}` : '',
    });
  }

  function stopWarmup() {
    clearAutoPlay();
    clearBotTimers();
    window.audioEngine.stop();
    $('warmup-video').pause();
    state.warmupStopped = true;
    if (!state.warmupResolved) {
      $('btn-warmup-reveal').classList.remove('hidden');
      $('warmup-status').textContent = '⏹ Остановлено! Теперь можно открыть ответ или принять ответ пары.';
    }
  }

  function judgeWarmupAnswer(isCorrect) {
    if (state.warmupBuzzedTeam === null) return;
    const teamIdx = state.warmupBuzzedTeam;
    const team = state.teams[teamIdx];

    if (isCorrect) {
      window.audioEngine.playSfx('correct');
      addScore(teamIdx, 100, true);
      state.warmupPlaced.push(teamIdx);
      const spotNum = state.warmupPlaced.length;

      // If only 1 team remains unplaced, auto-assign it the last spot!
      const remaining = state.teams.map((_, i) => i).filter((i) => !state.warmupPlaced.includes(i));
      if (remaining.length === 1) {
        state.warmupPlaced.push(remaining[0]);
      }

      state.warmupResolved = true;
      state.warmupBuzzedTeam = null;
      $('warmup-judge-box').classList.add('hidden');
      $('warmup-status').textContent = `🎉 Верно! Пара «${team.name}» занимает ${spotNum}-е место в очереди и получает +100!`;
      renderWarmupOrderBar();
      revealWarmupAnswer();
    } else {
      window.audioEngine.playSfx('wrong');
      state.warmupLockedTeams.add(teamIdx);
      state.warmupBuzzedTeam = null;
      $('warmup-judge-box').classList.add('hidden');

      const answerAlreadyShown = !$('warmup-answer-box').classList.contains('hidden');
      const eligibleLeft = state.teams
        .map((_, i) => i)
        .filter((i) => !state.warmupPlaced.includes(i) && !state.warmupLockedTeams.has(i));

      if (eligibleLeft.length === 0 || answerAlreadyShown) {
        state.warmupResolved = true;
        $('warmup-status').textContent = answerAlreadyShown
          ? 'Ответ уже открыт — переходим дальше!'
          : 'Никто не угадал эту загадку — смотрим ответ!';
        revealWarmupAnswer();
      } else {
        $('warmup-status').classList.remove('highlight');
        $('warmup-status').textContent = '❌ Мимо! Другие пары могут перехватить!';
      }
    }

    renderWarmupBuzzers();
    renderScoreboard();

    const curRiddle = state.warmupRiddles[state.warmupIndex];
    window.lobbyManager.broadcastStatus({
      phase: 'warmup',
      buttonMode: 'know',
      text: `🔔 Отвечает пара «${team.name}»!`,
      hostAnswer: curRiddle ? `${curRiddle.title} — ${curRiddle.artist}` : '',
    });
  }

  function revealWarmupAnswer() {
    const riddle = state.warmupRiddles[state.warmupIndex];
    $('btn-warmup-reveal').classList.add('hidden');

    $('warmup-answer-title').textContent = riddle.title;
    $('warmup-answer-artist').textContent = riddle.artist;
    const origEl = $('warmup-answer-original');
    if (origEl) {
      if (riddle.originalText) {
        origEl.textContent = `Оригинал: «${riddle.originalText}»`;
        origEl.classList.remove('hidden');
      } else {
        origEl.textContent = '';
        origEl.classList.add('hidden');
      }
    }
    $('warmup-answer-box').classList.remove('hidden');

    // If a team currently buzzed and is awaiting judgment, KEEP the ✅ Верно / ❌ Мимо buttons visible!
    if (state.warmupBuzzedTeam === null) {
      state.warmupResolved = true;
      $('warmup-judge-box').classList.add('hidden');
      const allPlaced = state.warmupPlaced.length >= state.teams.length;
      const noMoreRiddles = state.warmupIndex >= state.warmupRiddles.length - 1;
      const nextBtn = $('btn-warmup-next');
      nextBtn.textContent = (allPlaced || noMoreRiddles)
        ? 'Очерёдность готова! Перейти к Туру 1 🎤'
        : `Разыграть ${state.warmupPlaced.length + 1}-е место →`;
      nextBtn.classList.remove('hidden');
    } else {
      $('warmup-status').textContent = '👁 Ответ открыт! Теперь нажмите «✅ ВЕРНО» или «❌ МИМО» ниже.';
    }
    renderWarmupBuzzers();
  }

  /* ================= SONG PICK & PERFORMANCE STAGE (ROUNDS 1-4) ================= */
  function startSingRound(roundKey) {
    state.currentRound = roundKey;
    state.singTurnIdx = 0;

    // Deal N random unused songs (1 per pair, or 3 choices for 1-pair solo test mode)
    const dealCount = state.teams.length === 1 ? 3 : state.teams.length;
    state.roundSongs = Array.from({ length: dealCount }, () => ({
      song: pickRandomUnusedSong(),
      takenBy: null,
    }));

    const badges = {
      round1: '🎤 Тур 1: Пропуск слова',
      round2: '🤪 Тур 2: Замена слова',
      round3: '🙈 Тур 3: Телепатия вслепую',
      round4: '🎶 Тур 4: Финал (Случайный певец)',
    };
    setRoundBadge(badges[roundKey] || '🎤 Выступление');
    showSongPickScreen();
    saveGameSession();
  }

  function showSongPickScreen() {
    window.audioEngine.stop();
    const round = state.currentRound;
    const teamIdx = state.singOrder[state.singTurnIdx];
    const team = state.teams[teamIdx];
    const remainingCount = state.roundSongs.filter((item) => item.takenBy === null).length;

    const tagNames = {
      round1: 'ТУР 1 • ВЫБОР ПЕСНИ (ПОЁТ 1-Й УЧАСТНИК)',
      round2: 'ТУР 2 • ВЫБОР ПЕСНИ (ПОЁТ 2-Й УЧАСТНИК)',
      round3: 'ТУР 3 • ВЫБОР ПЕСНИ (ТЕЛЕПАТИЯ ПО ОДНОМУ)',
      round4: 'ТУР 4 • ВЫБОР ПЕСНИ (СЛУЧАЙНЫЙ ПЕВЕЦ)',
    };

    $('pick-round-tag').textContent = tagNames[round] || 'ВЫБОР ПЕСНИ';

    if (remainingCount === 1) {
      $('pick-title').textContent = `${team.emoji} Пара «${team.name}» — ваша оставшаяся песня!`;
      $('pick-subtitle').textContent = 'Нажмите на оставшуюся карточку, чтобы выйти на сцену!';
    } else {
      $('pick-title').textContent = `Выбирает пара: ${team.emoji} ${team.name}`;
      $('pick-subtitle').textContent = `Выберите любую свободную песню (${remainingCount} из ${state.roundSongs.length}). Последней паре достанется оставшаяся!`;
    }

    const grid = $('song-cards-grid');
    grid.innerHTML = '';

    state.roundSongs.forEach((item, idx) => {
      const genre = GENRE_LABELS[item.song.genre] || { name: 'Хит', emoji: '🎵' };
      const card = document.createElement('button');
      card.className = 'song-pick-card';

      if (item.takenBy !== null) {
        const owner = state.teams[item.takenBy];
        card.classList.add('taken');
        card.disabled = true;
        card.innerHTML = `
          <div>
            <div class="pick-card-genre">${genre.emoji} ${genre.name}</div>
            <div class="pick-card-title">${escapeHtml(item.song.title)}</div>
            <div class="pick-card-artist">${escapeHtml(item.song.artist)}</div>
          </div>
          <div class="pick-card-footer">✅ Уже выбрала: ${owner.emoji} ${escapeHtml(owner.name)}</div>
        `;
      } else {
        if (remainingCount === 1) card.classList.add('auto-last');
        card.innerHTML = `
          <div>
            <div class="pick-card-genre">${genre.emoji} ${genre.name}</div>
            <div class="pick-card-title">${escapeHtml(item.song.title)}</div>
            <div class="pick-card-artist">${escapeHtml(item.song.artist)}</div>
          </div>
          <div class="pick-card-footer">${remainingCount === 1 ? '🎤 Забрать и выйти на сцену →' : '👆 Выбрать эту песню →'}</div>
        `;
        card.addEventListener('click', () => {
          window.audioEngine.playSfx('tick');
          item.takenBy = teamIdx;
          state.currentSong = item.song;
          openSingStage();
        });
      }
      grid.appendChild(card);
    });

    showScreen('screen-song-pick');
    renderScoreboard();
    window.lobbyManager.broadcastStatus({
      phase: 'pick',
      buttonMode: 'stop',
      activeTeamIdx: teamIdx,
      activeSlot: 0,
      isSinging: false,
      pickSongs: state.roundSongs.map((item, idx) => ({
        idx,
        title: item.song.title,
        artist: item.song.artist,
        taken: item.takenBy !== null,
      })),
      text: `🎯 Выбирает песню пара: ${team.emoji} ${team.name}`,
    });
    scheduleBotSongPick(teamIdx);
  }

  function reshuffleUntakenRoundSongs() {
    state.roundSongs.forEach((item) => {
      if (item.takenBy === null) {
        item.song = pickRandomUnusedSong();
      }
    });
    window.audioEngine.playSfx('tick');
    showSongPickScreen();
  }

  function pickRandomUnusedSong() {
    const pool = getActiveSongsPool();
    let available = pool.filter((s) => !state.usedSongIds.has(s.id));
    if (available.length === 0) {
      state.usedSongIds.clear();
      available = pool.filter((s) => s.id !== state.currentSong?.id);
    }

    // When local server is active with ready AI-minuses, prefer songs with AI-minus + LRC sync first!
    if (localServer.connected && !state.isTestMode) {
      const syncedMinuses = available.filter((s) => {
        const srv = localServer.songs[s.id];
        return srv && srv.hasMinus && Boolean(getSavedKaraokeSync(s.id)?.items?.length);
      });
      if (syncedMinuses.length > 0) {
        available = syncedMinuses;
      } else {
        const anyMinuses = available.filter((s) => localServer.songs[s.id]?.hasMinus);
        if (anyMinuses.length > 0) available = anyMinuses;
      }
    }

    const chosen = available[Math.floor(Math.random() * available.length)];
    state.usedSongIds.add(chosen.id);
    return chosen;
  }

  function openSingStage(reroll = false) {
    clearBotTimers();
    window.audioEngine.stop();
    $('screen-sing')?.classList.remove('is-singing-live');
    $('sing-vinyl').classList.remove('playing');
    if (state.rouletteTimerId) {
      clearInterval(state.rouletteTimerId);
      state.rouletteTimerId = null;
    }

    const round = state.currentRound;
    const teamIdx = state.singOrder[state.singTurnIdx];
    const team = state.teams[teamIdx];

    if (reroll || !state.currentSong) {
      state.currentSong = pickRandomUnusedSong();
      // Update taken entry for display consistency
      const entry = state.roundSongs.find((it) => it.takenBy === teamIdx);
      if (entry) entry.song = state.currentSong;
    }

    state.singStopped = false;
    state.singRevealed = false;
    state.singAwarded = false;
    state.showFullRevealLyrics = false;
    state.matchedFieldIndices = new Set();
    state.sungFieldWords = {};
    state.singBloopers = [];
    state.round3Attempt = 1;
    state.round3WaitingForP2 = false;
    state.round3P1Hits = new Set();
    state.round3P1Words = {};
    state.round3P2Hits = new Set();
    state.round3P2Words = {};
    lastSpokenTranscriptChunk = '';
    const bloopBox = $('sing-bloopers-box');
    if (bloopBox) bloopBox.classList.add('hidden');

    const song = state.currentSong;
    const genre = GENRE_LABELS[song.genre] || { name: 'Хит', emoji: '🎵' };
    const isSwapRound = round === 'round2';
    const activeLines = isSwapRound ? song.swapLines : song.gapLines;
    state.currentTargetWords = extractTargetWords(activeLines, isSwapRound);
    const songLang = detectSongLang(activeLines);

    // Show TV voice & manual override bar right away so host can click any field to credit it!
    $('sing-voice-bar').classList.remove('hidden');
    $('sing-voice-text').textContent = 'Микрофон ждёт пения • Ведущий может кликнуть по любому полю в тексте, чтобы засчитать вручную';
    updateFieldMatchesCounter();

    // Performer Banner
    $('sing-performer-banner').style.setProperty('--team-color', team.color);
    $('sing-team-emoji').textContent = team.emoji;
    $('sing-team-name').textContent = `Пара «${team.name}»`;

    let activeSlot = 1;
    const rouletteBox = $('sing-roulette-box');
    if (round === 'round1') {
      activeSlot = 1; // Start listening ONLY to 🔴 Player 1 (switches automatically to 🔵 Player 2 on Part 2!)
      rouletteBox.classList.add('hidden');
      $('sing-singer-role').textContent = `🔴 ${team.p1} (1-й куплет + припев) → 🔵 ${team.p2} (2-й куплет + припев)`;
      $('sing-instruction').textContent = '🎤 Вся песня для пары! 🔴 1-й игрок поёт 1-ю половину, 🔵 2-й игрок подхватывает 2-ю. Вставляйте пропущенные слова!';
    } else if (round === 'round2') {
      activeSlot = 1;
      rouletteBox.classList.add('hidden');
      $('sing-singer-role').textContent = `🤪 ШОУ-ЗАМЕНЫ: 🔴 ${team.p1} (1-я часть) → 🔵 ${team.p2} (2-я часть)`;
      $('sing-instruction').textContent = '🤪 Поём ВСЮ песню с угарными заменами (как в шоу)! Пойте смешные подсвеченные слова вслух и не сбивайтесь на оригинал!';
    } else if (round === 'round3') {
      activeSlot = 1;
      rouletteBox.classList.add('hidden');
      $('sing-singer-role').textContent = `🙈 ПОПЫТКА 1 из 2 — 🔴 ${team.p1} поёт ВСЮ песню (🔵 ${team.p2} не слышит!)`;
      $('sing-instruction').textContent = `🙈 Закройте глаза и уши 🔵 ${team.p2}! Когда готовы — 🔴 ${team.p1} сам включает музыку и поёт всю песню с пропусками!`;
    } else {
      activeSlot = 0;
      rouletteBox.classList.remove('hidden');
      $('sing-instruction').textContent = '🎶 Финальный 4 тур! Жребий выбрал, кто поёт — зажигайте на сцене!';
      spinRound4Roulette(team, teamIdx, song, songLang);
    }
    karaoke.liveActiveSlot = activeSlot;
    karaoke.prevActiveSlot = activeSlot;
    karaoke.lastSlotSwitchAtSec = -10;

    $('sing-genre-pill').textContent = `${genre.emoji} ${genre.name}`;
    $('sing-turn-counter').textContent = `Выступление ${state.singTurnIdx + 1} из ${state.singOrder.length}`;

    // Song Info
    $('sing-song-title').textContent = song.title;
    $('sing-song-artist').textContent = song.artist;

    renderAwardButtons(round);

    // Hide Post-Stop Panel (Reveal Answer is NOT shown upfront!)
    $('sing-post-stop').classList.add('hidden');
    $('btn-sing-reveal').classList.remove('hidden');
    $('sing-award-box').classList.remove('hidden');
    $('sing-next-row').classList.add('hidden');
    $('btn-sing-reroll').disabled = false;

    renderSingLyrics(false);
    prepareKaraokeForSong(song, activeLines);
    showScreen('screen-sing');
    renderScoreboard();

    $('screen-sing')?.classList.remove('is-singing-live');
    const playBtnEl = $('btn-sing-play');
    if (playBtnEl) {
      playBtnEl.textContent = round === 'round3'
        ? `▶ ВКЛЮЧИТЬ МУЗЫКУ (🔴 ${team.p1})`
        : '▶ ВКЛЮЧИТЬ МУЗЫКУ';
    }
    if (round === 'round3') {
      clearAutoPlay();
      const noteEl = $('sing-autoplay-note');
      if (noteEl) {
        noteEl.textContent = `🙈 Попытка 1: закройте уши 🔵 ${team.p2} — 🔴 ${team.p1} включает музыку сам (с телефона или ТВ)!`;
        noteEl.classList.remove('hidden');
      }
      window.lobbyManager.broadcastStatus({
        phase: 'sing',
        buttonMode: 'stop',
        text: `🙈 Тур 3 (Попытка 1): закройте уши 🔵 ${team.p2}! 🔴 ${team.p1} включает музыку сам!`,
        activeTeamIdx: teamIdx,
        activeSlot: 1,
        lang: songLang,
        isSinging: false,
        round3CanSelfStart: true,
        round3Attempt: 1,
        serverStt: Boolean(localServer.connected && localServer.sttReady),
      });
    } else if (round !== 'round4') {
      window.lobbyManager.broadcastStatus({
        phase: 'sing',
        buttonMode: 'stop',
        text: `🎤 На сцене: ${team.emoji} ${team.name} — «${song.title}». Пойте в телефон!`,
        activeTeamIdx: teamIdx,
        activeSlot,
        lang: songLang,
        isSinging: true,
        round3CanSelfStart: false,
        round3Attempt: 0,
        serverStt: Boolean(localServer.connected && localServer.sttReady),
      });
    }

    // Auto-start song melody after 3 seconds (skip auto-start in Round 3 blind mode & Song Test Sandbox!)
    if (!state.isSongSandbox && round !== 'round3') {
      scheduleAutoPlay('sing-autoplay-note', () => {
        if (!state.singStopped && $('screen-sing').classList.contains('active')) {
          playSingMusic();
        }
      }, 3);
    } else if (round !== 'round3') {
      clearAutoPlay();
      $('sing-autoplay-note').classList.add('hidden');
    }

    if (reroll) {
      window.audioEngine.playSfx('tick');
    }
  }

  function extractTargetWords(lines, isSwapRound) {
    const words = [];
    (lines || []).forEach((line) => {
      if (isSwapRound) {
        for (const m of line.matchAll(/\{\{[^|}]+\|([^}]+)\}\}/g)) {
          words.push(m[1].trim());
        }
      } else {
        for (const m of line.matchAll(/\{\{([^}]+)\}\}/g)) {
          words.push(m[1].trim());
        }
      }
    });
    return words;
  }

  function spinRound4Roulette(team, teamIdx, song, songLang) {
    if (state.rouletteTimerId) clearInterval(state.rouletteTimerId);
    const options = [
      { slot: 1, label: `🎤 Поёт 1-й участник (🔴 Красный): ${team.p1}` },
      { slot: 2, label: `🎤 Поёт 2-й участник (🔵 Синий): ${team.p2}` },
      { slot: 0, label: `🎶 Поют ВДВОЁМ (Дуэт): 🔴 ${team.p1} и 🔵 ${team.p2}` },
    ];
    let ticks = 0;
    const totalTicks = 9;
    const finalChoice = options[Math.floor(Math.random() * options.length)];

    state.rouletteTimerId = setInterval(() => {
      ticks++;
      const cur = ticks >= totalTicks ? finalChoice : options[ticks % options.length];
      $('sing-roulette-result').textContent = cur.label;
      $('sing-singer-role').textContent = cur.label;
      window.audioEngine.playSfx(ticks >= totalTicks ? 'bonus' : 'tick');

      if (ticks >= totalTicks) {
        clearInterval(state.rouletteTimerId);
        state.rouletteTimerId = null;
        state.round4Slot = cur.slot;
        renderSingLyrics(state.singRevealed);
        window.lobbyManager.broadcastStatus({
          phase: 'sing',
          buttonMode: 'stop',
          text: `🎶 Финал: ${team.emoji} ${team.name} — «${song?.title || ''}». ${cur.label}`,
          activeTeamIdx: teamIdx,
          activeSlot: cur.slot,
          lang: songLang || 'ru-RU',
          isSinging: true,
          round3CanSelfStart: false,
          round3Attempt: 0,
        });
      }
    }, 90);
  }

  function calculateWordScore(round = state.currentRound) {
    const hits = state.matchedFieldIndices.size;
    const total = state.currentTargetWords.length;
    if (hits <= 0) return 0;
    const perWord = round === 'round4' ? 100 : 50;
    const perfectBonus = total > 0 && hits >= total ? perWord : 0;
    return hits * perWord + perfectBonus;
  }

  function syncSingWordsToHost() {
    if (!window.lobbyManager || window.lobbyManager.mode !== 'host') return;
    if (!$('screen-sing')?.classList.contains('active')) return;
    window.lobbyManager.broadcastStatus({
      targetWords: [...(state.currentTargetWords || [])],
      matchedIndices: [...state.matchedFieldIndices],
      autoPts: calculateWordScore(),
    });
  }

  function renderAwardButtons(round) {
    const labelEl = $('sing-award-label');
    const wrap = $('sing-award-buttons');
    if (!labelEl || !wrap) return;

    const hits = state.matchedFieldIndices.size;
    const total = state.currentTargetWords.length;
    const autoPts = calculateWordScore(round);
    const perWord = round === 'round4' ? 100 : 50;

    labelEl.textContent = `Баллы за угаданные слова (+${perWord} за слово, 100% = бонус +${perWord}) — кликайте слова в тексте или с пульта ведущего:`;

    wrap.innerHTML = '';

    // Primary auto-calculated word score button!
    const autoBtn = document.createElement('button');
    autoBtn.id = 'btn-award-by-words';
    autoBtn.className = 'btn-success btn-award-auto';
    autoBtn.textContent = `🎯 Засчитать по словам: ${hits} из ${total} (+${autoPts} б.)`;
    autoBtn.addEventListener('click', () => awardSingPoints(calculateWordScore(round)));
    wrap.appendChild(autoBtn);

    // Optional manual quick overrides underneath
    const presets = round === 'round4'
      ? [
          { pts: 500, cls: 'btn-gold btn-sm', text: '🏆 Вручную +500' },
          { pts: 300, cls: 'btn-secondary btn-sm', text: '👏 +300' },
          { pts: 0, cls: 'btn-danger btn-sm', text: '😅 0' },
        ]
      : [
          { pts: 300, cls: 'btn-gold btn-sm', text: '🔥 Вручную +300' },
          { pts: 200, cls: 'btn-secondary btn-sm', text: '👏 +200' },
          { pts: 100, cls: 'btn-secondary btn-sm', text: '🙂 +100' },
          { pts: 0, cls: 'btn-danger btn-sm', text: '😅 0' },
        ];

    presets.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = p.cls;
      btn.textContent = p.text;
      btn.addEventListener('click', () => awardSingPoints(p.pts));
      wrap.appendChild(btn);
    });
  }

  function updateFieldMatchesCounter() {
    const hits = state.matchedFieldIndices.size;
    const total = state.currentTargetWords.length;
    const autoPts = calculateWordScore();
    const isSwapRound = state.currentRound === 'round2';
    const hideSpoiler = !isSwapRound && !state.singRevealed && !state.singStopped && !state.isSongSandbox;
    if (hideSpoiler) {
      const filledSet = new Set([...state.matchedFieldIndices, ...Object.keys(state.sungFieldWords).map(Number)]);
      $('sing-voice-matches').textContent = `🎤 Записано слов: ${filledSet.size} из ${total}`;
    } else {
      $('sing-voice-matches').textContent = `🎯 Засчитано: ${hits} из ${total} (+${autoPts} б.)`;
    }
    const autoBtn = $('btn-award-by-words');
    if (autoBtn) {
      autoBtn.textContent = `🎯 Засчитать по словам: ${hits} из ${total} (+${autoPts} б.)`;
    }
    if (state.isSongSandbox) {
      renderSandboxTargetPills();
      renderSandboxBreakdown();
    }
    syncSingWordsToHost();
  }

  function renderSandboxBreakdown() {
    const panel = $('sandbox-breakdown-panel');
    const song = state.currentSong;
    if (!panel || !song) return;

    const saved = getSavedKaraokeSync(song.id);
    const hasSynced = Boolean(saved && Array.isArray(saved.items) && saved.items.length >= 2);
    const baseItems = hasSynced
      ? saved.items
      : (song.gapLines || []).map((t) => ({ text: t, plainText: stripMarkup(t), section: 'verse' }));

    const r1Lines = baseItems.map((it) => {
      const pTag = it.part === 2 ? '🔵 ' : '🔴 ';
      return {
        section: it.section || 'verse',
        html: pTag + escapeHtml(it.text).replace(/\{\{([^|}]+)\}\}/g, '<span class="sandbox-bd-gap">[$1]</span>'),
      };
    });

    const r2Lines = baseItems.map((it, idx) => {
      let src = it.swapText || it.text;
      if (!it.swapText) {
        if (hasSynced && typeof window.convertGapLineToSwapLine === 'function') {
          src = window.convertGapLineToSwapLine(it.text, idx);
        } else if (!hasSynced && song.swapLines?.[idx]) {
          src = song.swapLines[idx];
        }
      }
      const pTag = it.part === 2 ? '🔵 ' : '🔴 ';
      return {
        section: it.section || 'verse',
        html: pTag + escapeHtml(src).replace(
          /\{\{([^|}]+)\|([^}]+)\}\}/g,
          '<span class="sandbox-bd-swap">$1</span> → <span class="sandbox-bd-right">$2</span>'
        ),
      };
    });

    const verseTotal = baseItems.filter((it) => (it.section || 'verse') !== 'chorus').length;
    const verseHalf = Math.ceil(verseTotal / 2);
    const r3Lines = baseItems.map((it, idx) => {
      const sec = it.section || 'verse';
      const prefix = sec === 'chorus'
        ? '🎶 '
        : (idx < verseHalf ? '🔵 ' : '🔴 ');
      return {
        section: sec,
        html: prefix + escapeHtml(it.text).replace(/\{\{([^|}]+)\}\}/g, '<span class="sandbox-bd-gap">[$1]</span>'),
      };
    });

    const renderCard = (title, lines) => `
      <div class="sandbox-round-card">
        <div class="sandbox-round-card-title">${title}</div>
        ${lines.map((l) => `<div class="sandbox-bd-line ${l.section === 'chorus' ? 'chorus' : ''}">${l.html}</div>`).join('')}
      </div>
    `;

    panel.innerHTML =
      renderCard('🎤 Тур 1 (🔵 Пропуски)', r1Lines) +
      renderCard('🤪 Тур 2 (🔴 Замены)', r2Lines) +
      renderCard('🤝 Тур 3 / 🎶 Тур 4 (1-я часть 🔵 → 2-я часть 🔴 + Припев)', r3Lines);
  }

  function renderSandboxTargetPills() {
    const wrap = $('sandbox-targets-wrap');
    if (!wrap) return;
    wrap.innerHTML = '';
    if (!state.currentTargetWords.length) {
      wrap.innerHTML = '<span class="sandbox-target-pill">Нет пропусков</span>';
      return;
    }
    state.currentTargetWords.forEach((word, idx) => {
      const hit = state.matchedFieldIndices.has(idx);
      const pill = document.createElement('span');
      pill.className = `sandbox-target-pill ${hit ? 'hit' : ''}`;
      pill.textContent = `${hit ? '✅ ' : ''}${word}`;
      wrap.appendChild(pill);
    });
  }

  function appendSandboxSttLog(msg, cls = '') {
    const box = $('sandbox-stt-history');
    if (!box) return;
    const now = new Date();
    const ts = `${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const line = document.createElement('div');
    if (cls) line.className = cls;
    line.textContent = `[${ts}] ${msg}`;
    box.appendChild(line);
    while (box.children.length > 30) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }

  let lastSpokenTranscriptChunk = '';

  function pickBestSungWordForBlank(rawChunk, targetLineIdx) {
    const tokens = String(rawChunk || '').match(/[a-zA-Zа-яА-ЯёЁ0-9-]+/g) || [];
    const cleanTokens = tokens.filter((w) => w.length >= 2);
    if (!cleanTokens.length) return '';
    const normW = (w) => w.toLowerCase().replace(/ё/g, 'е');
    const curRaw = (karaoke.lines && karaoke.lines[targetLineIdx]) ? String(karaoke.lines[targetLineIdx]) : '';
    const nextRaw = (karaoke.lines && karaoke.lines[targetLineIdx + 1]) ? String(karaoke.lines[targetLineIdx + 1]) : '';
    const curVisible = new Set((curRaw.replace(/\{\{[^}]+\}\}/g, ' ').match(/[a-zA-Zа-яА-ЯёЁ0-9-]+/g) || []).map(normW));
    const nextVisible = new Set((nextRaw.replace(/\{\{[^}]+\}\}/g, ' ').match(/[a-zA-Zа-яА-ЯёЁ0-9-]+/g) || []).map(normW));

    // 1. Prefer word not visibly in current OR next line
    const strictlyNovel = cleanTokens.filter((w) => !curVisible.has(normW(w)) && !nextVisible.has(normW(w)));
    if (strictlyNovel.length > 0) return strictlyNovel[strictlyNovel.length - 1];
    // 2. Fallback: word not visibly in current line (handles repeated words in choruses)
    const curNovel = cleanTokens.filter((w) => !curVisible.has(normW(w)));
    if (curNovel.length > 0) return curNovel[curNovel.length - 1];
    return '';
  }

  function renderSingleFieldInPlace(fIdx) {
    const card = $('sing-lyrics-card');
    const el = card?.querySelector(`[data-field-idx="${fIdx}"]`);
    if (!el) return;
    const hit = state.matchedFieldIndices.has(fIdx);
    const sung = state.sungFieldWords[fIdx] || '';
    const word = state.currentTargetWords[fIdx] || '';
    if (state.isSongSandbox && hit) {
      el.className = 'gap-blank clickable-field k-token field-checked gap-filled';
      el.textContent = `✅ ${word}`;
    } else {
      const disp = sung || (hit ? word : '');
      if (disp) {
        el.className = 'gap-blank gap-pending clickable-field k-token';
        el.textContent = disp;
      }
    }
  }

  function processSpokenTranscriptOnTv(displayLabel, primaryText, matchText) {
    const rawChunk = String(matchText || primaryText || '').trim();
    if (!rawChunk) return 0;
    const textToMatch = rawChunk;
    lastSpokenTranscriptChunk = rawChunk;
    $('sing-voice-bar').classList.remove('hidden');
    $('sing-voice-text').textContent = `${displayLabel}: «${primaryText}»`;

    const cleanHeard = String(primaryText || '').trim();
    const isNoise = /^(спокойная музыка|музыка|субтитры|продолжение следует|аплодисменты|\.+)$/i.test(cleanHeard);
    const isSwapRound = state.currentRound === 'round2';

    let hitsNow = 0;
    let insertedNow = 0;
    const matchedWordsNow = [];
    const timings = getActiveKaraokeTimings();
    const nowSec = getKaraokeClockSec();
    const filterByTimeWindow = karaoke.active && Array.isArray(timings) && timings.length > 0 && Array.isArray(state.currentTargetLineIndices) && state.currentTargetLineIndices.length === state.currentTargetWords.length;
    const updatedFieldIndices = [];
    state.currentTargetWords.forEach((word, idx) => {
      if (state.matchedFieldIndices.has(idx)) return;
      const targetLineIdx = state.currentTargetLineIndices[idx];
      const seg = filterByTimeWindow ? timings[targetLineIdx] : null;
      if (seg) {
        // Time window around the line: -0.5s before start .. +2.2s after end (covers 1.1s chunk + Whisper latency)
        if (nowSec < seg.startTime - 0.5 || nowSec > seg.endTime + 2.2) return;
      }
      if (isWordMatchedInTranscript(word, textToMatch)) {
        state.matchedFieldIndices.add(idx);
        state.sungFieldWords[idx] = word;
        matchedWordsNow.push(word);
        updatedFieldIndices.push(idx);
        hitsNow++;
      } else if (!isSwapRound && !state.singRevealed && filterByTimeWindow && !isNoise && cleanHeard.length >= 2) {
        // Only capture fallback word after line actually starts (+0.3s) so previous line's tail never pollutes it;
        // once recorded after seg.endTime, lock it so next line's words never overwrite it!
        const inFallbackWindow = !seg || (nowSec >= seg.startTime + 0.3 && nowSec <= seg.endTime + 1.8);
        const alreadyLocked = Boolean(state.sungFieldWords[idx]) && seg && nowSec > seg.endTime + 0.8;
        if (inFallbackWindow && !alreadyLocked) {
          const picked = pickBestSungWordForBlank(rawChunk, targetLineIdx);
          if (picked && state.sungFieldWords[idx] !== picked) {
            state.sungFieldWords[idx] = picked;
            updatedFieldIndices.push(idx);
            insertedNow++;
          }
        }
      }
    });

    updateFieldMatchesCounter();
    if (hitsNow > 0 || insertedNow > 0) {
      // Only play positive hit feedback when spoilers are allowed (sandbox, revealed, or Round 2)
      if (hitsNow > 0 && (state.singRevealed || state.isSongSandbox || isSwapRound)) {
        window.audioEngine.playSfx('tick');
        window.stageVibe?.triggerHit();
      }
      if (!state.singRevealed && isSwapRound && karaoke.active) {
        // Round 2 stealth mode: never rebuild the karaoke DOM mid-song (nothing changes visually until reveal!)
      } else if (!state.singRevealed && !isSwapRound && karaoke.active && updatedFieldIndices.length > 0) {
        // Visually fill once the line reaches its end (or in sandbox) so early guesses don't distract the singer!
        updatedFieldIndices.forEach((fIdx) => {
          const targetLineIdx = state.currentTargetLineIndices[fIdx];
          const seg = timings[targetLineIdx];
          if (state.isSongSandbox || !seg || nowSec >= seg.endTime - 0.2) {
            renderSingleFieldInPlace(fIdx);
          }
        });
      } else {
        renderSingLyrics(state.singRevealed);
      }
    }
    if (hitsNow === 0) {
      // Save funny/misheard sung phrases (skip Whisper boilerplate like "Субтитры" / "Спокойная музыка")
      if (cleanHeard.length >= 3 && !isNoise) {
        let expectedWord = '';
        if (filterByTimeWindow) {
          const nearIdx = state.currentTargetWords.findIndex(
            (_, idx) =>
              !state.matchedFieldIndices.has(idx) &&
              state.currentTargetLineIndices[idx] >= karaoke.activeLineIdx - 2 &&
              state.currentTargetLineIndices[idx] <= karaoke.activeLineIdx + 1
          );
          if (nearIdx !== -1) expectedWord = state.currentTargetWords[nearIdx];
        }
        const prev = state.singBloopers[state.singBloopers.length - 1];
        if (!prev || prev.sung.toLowerCase() !== cleanHeard.toLowerCase()) {
          const item = {
            who: displayLabel,
            sung: cleanHeard,
            expected: expectedWord,
            songTitle: state.currentSong?.title || '',
          };
          state.singBloopers.push(item);
          if (state.singBloopers.length > 15) state.singBloopers.shift();
          state.allGameBloopers.push(item);
          if (state.allGameBloopers.length > 40) state.allGameBloopers.shift();
        }
      }
    }
    if (state.isSongSandbox) {
      if ($('sandbox-diag-log')) {
        $('sandbox-diag-log').textContent = hitsNow > 0
          ? `✅ СОВПАЛО (${matchedWordsNow.join(', ')})! Услышано: «${primaryText}»`
          : `🎙️ Услышано: «${primaryText}» (нет среди: ${state.currentTargetWords.join(', ')})`;
      }
      appendSandboxSttLog(
        hitsNow > 0
          ? `✅ +${hitsNow} [${matchedWordsNow.join(', ')}] ← «${primaryText}»`
          : `🎙️ «${primaryText}» (искали: ${state.currentTargetWords.join(', ')})`,
        hitsNow > 0 ? 'stt-log-hit' : ''
      );
    }
    return hitsNow;
  }

  function toggleFieldChecked(idx) {
    if (idx < 0 || idx >= state.currentTargetWords.length) return;
    if (state.matchedFieldIndices.has(idx)) {
      state.matchedFieldIndices.delete(idx);
    } else {
      state.matchedFieldIndices.add(idx);
      window.audioEngine.playSfx('tick');
      window.stageVibe?.triggerHit();
    }
    updateFieldMatchesCounter();
    renderSingLyrics(state.singRevealed);
  }

  /* ================= Karaoke Sync Storage (LocalStorage + Bundled Manifest + LRC + JSON) ================= */
  const LS_KARAOKE_SYNC_KEY = 'meloman_karaoke_sync_v1';
  let savedKaraokeSyncs = {};
  let bundledKaraokeSyncs = {};

  function loadBundledMusicManifest() {
    fetch(`assets/music/manifest.json?v=${Date.now()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.tracks || typeof data.tracks !== 'object') return;
        Object.entries(data.tracks).forEach(([songId, entry]) => {
          if (!entry || !entry.url) return;
          if (!window.audioEngine.hasCustomTrack(songId)) {
            window.audioEngine.setRemoteTrackUrl(songId, entry.url);
          }
          if (entry.sync && Array.isArray(entry.sync.items) && entry.sync.items.length >= 2) {
            bundledKaraokeSyncs[songId] = entry.sync;
          }
        });
        renderSoundbank();
        if (state.isSongSandbox && typeof window._refreshSandboxSelect === 'function') {
          window._refreshSandboxSelect(state.currentSong?.id);
        }
      })
      .catch(() => {});
  }

  function loadSavedKaraokeSyncs() {
    try {
      const raw = localStorage.getItem(LS_KARAOKE_SYNC_KEY);
      savedKaraokeSyncs = raw ? JSON.parse(raw) : {};
      if (!savedKaraokeSyncs || typeof savedKaraokeSyncs !== 'object') savedKaraokeSyncs = {};
    } catch (_) {
      savedKaraokeSyncs = {};
    }
  }

  function persistKaraokeSyncs() {
    try {
      localStorage.setItem(LS_KARAOKE_SYNC_KEY, JSON.stringify(savedKaraokeSyncs));
    } catch (_) {}
  }

  function getSavedKaraokeSync(songId) {
    if (!songId) return null;
    return savedKaraokeSyncs[songId] || bundledKaraokeSyncs[songId] || null;
  }

  function saveSongKaraokeSync(songId, payload) {
    if (!songId) return;
    const merged = {
      ...(savedKaraokeSyncs[songId] || {}),
      ...payload,
      updatedAt: Date.now(),
    };
    savedKaraokeSyncs[songId] = merged;
    persistKaraokeSyncs();
    if (localServer.connected) {
      fetch(`/api/songs/${encodeURIComponent(songId)}/sync`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(merged),
      }).catch(() => {});
    }
  }

  /* ================= Local PC Server Bridge (FastAPI + AI Minus) ================= */
  const localServer = {
    connected: false,
    aiReady: false,
    sttReady: false,
    gpu: '',
    aiEngine: '',
    songs: {},
  };

  async function transcribeAudioBlobOnServer(blob, mime, lang = 'ru-RU') {
    if (!localServer.connected || !localServer.sttReady || !blob) return { text: '', error: '' };
    try {
      // NEVER send target words as X-Prompt: Whisper hallucinates initial_prompt verbatim on "бла-бла"/music!
      const res = await fetch('/api/stt', {
        method: 'POST',
        headers: {
          'Content-Type': mime || blob.type || 'audio/webm',
          'X-Lang': lang || 'ru-RU',
        },
        body: blob,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        return { text: '', error: data.error || `HTTP ${res.status}` };
      }
      return { text: data.text ? String(data.text).trim() : '', error: '' };
    } catch (err) {
      return { text: '', error: String(err) };
    }
  }

  async function syncSongsFromLocalServer() {
    if (!localServer.connected) return;
    try {
      const res = await fetch('/api/songs');
      if (!res.ok) return;
      const data = await res.json();
      localServer.songs = data.songs || {};
      const normSongKey = (a, t) =>
        String(`${a || ''}${t || ''}`)
          .toLowerCase()
          .replace(/ё/g, 'е')
          .replace(/[^a-zа-я0-9]/g, '');

      Object.entries(localServer.songs).forEach(([songId, entry]) => {
        // Deduplicate against SONGS_POOL by both ID and normalized (artist + title)
        const targetKey = normSongKey(entry.artist, entry.title);
        const existingSong =
          getSongById(songId) ||
          (targetKey ? SONGS_POOL.find((s) => normSongKey(s.artist, s.title) === targetKey) : null);
        const targetId = existingSong ? existingSong.id : songId;

        if (entry.audioUrl) {
          window.audioEngine.setRemoteTrackUrl(targetId, entry.audioUrl);
        }
        if (entry.sync && Array.isArray(entry.sync.items) && entry.sync.items.length >= 2) {
          bundledKaraokeSyncs[targetId] = entry.sync;
        }
        if (targetId !== songId) {
          localServer.songs[targetId] = entry;
        }
        // Only add to SONGS_POOL if no matching song exists!
        if (!existingSong && entry.title) {
          const lines = (entry.sync?.items || []).filter((x) => x.section !== 'chorus').map((x) => x.text);
          SONGS_POOL.unshift({
            id: songId,
            genre: 'ruspop',
            title: entry.title,
            artist: entry.artist || 'Локальный сервер',
            bpm: 120,
            instrument: 'synth',
            sleighBells: false,
            gapLines: lines.length ? lines : [`Спойте песню «{{${entry.title}}}»!`],
            swapLines: lines.length ? lines : [`Спойте песню «{{пицца|${entry.title}}}»!`],
            notes: [],
            bass: [],
          });
        }
      });
      renderSoundbank();
      if (state.isSongSandbox && typeof window._refreshSandboxSelect === 'function') {
        window._refreshSandboxSelect(state.currentSong?.id);
      }
    } catch (_) {}
  }

  async function uploadFileToLocalServer(song, file, makeMinus = false) {
    if (!localServer.connected || !file) return null;
    try {
      const res = await fetch('/api/songs/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
          'X-Song-Id': encodeURIComponent(song?.id || ''),
          'X-Artist': encodeURIComponent(song?.artist || ''),
          'X-Title': encodeURIComponent(song?.title || ''),
          'X-Make-Minus': makeMinus ? '1' : '0',
        },
        body: file,
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.audioUrl && song?.id) {
        window.audioEngine.setRemoteTrackUrl(song.id, data.audioUrl);
      }
      if (data.sync && song?.id) {
        bundledKaraokeSyncs[song.id] = data.sync;
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  async function triggerServerAiMinus(song) {
    if (!localServer.connected || !song) return;
    const btn = $('btn-server-make-minus');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ AI вырезает вокал...';
    }
    try {
      const res = await fetch(`/api/songs/${encodeURIComponent(song.id)}/make-minus`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showTvBuzzToast('⚠️ AI-минус', data.message || data.detail || 'Не удалось запустить обработку');
        if (btn) { btn.disabled = false; btn.textContent = '🤖 AI-минус'; }
        return;
      }
      showTvBuzzToast('🤖 AI-минус запущен!', `Обрабатываем «${song.title}» на ${localServer.gpu || 'ПК'}...`);
      const poll = setInterval(async () => {
        try {
          const jr = await fetch(`/api/jobs/${encodeURIComponent(song.id)}`);
          const jd = await jr.json();
          const job = jd.job || {};
          if (job.status === 'done') {
            clearInterval(poll);
            if (job.audioUrl) {
              window.audioEngine.setRemoteTrackUrl(song.id, job.audioUrl + `?t=${Date.now()}`);
            }
            if (btn) { btn.disabled = false; btn.textContent = '✅ AI-минус готов'; }
            showTvBuzzToast('✅ Чистый AI-минус готов!', `«${song.title}» теперь без вокала!`);
            await syncSongsFromLocalServer();
          } else if (job.status === 'error') {
            clearInterval(poll);
            if (btn) { btn.disabled = false; btn.textContent = '🤖 AI-минус'; }
            showTvBuzzToast('❌ Ошибка AI-минуса', job.message || 'Ошибка');
          }
        } catch (_) {
          clearInterval(poll);
          if (btn) { btn.disabled = false; btn.textContent = '🤖 AI-минус'; }
        }
      }, 1500);
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = '🤖 AI-минус'; }
      showTvBuzzToast('❌ Ошибка сервера', String(err));
    }
  }

  function updateServerHealthUi(info) {
    if (!info || !info.ok) return;
    const prevActive = localServer.inboxActive;
    localServer.connected = true;
    localServer.aiReady = Boolean(info.aiReady);
    localServer.sttReady = Boolean(info.sttReady);
    localServer.gpu = info.gpu || '';
    localServer.aiEngine = info.aiEngine || '';
    localServer.inboxActive = Boolean(info.inboxStatus && info.inboxStatus.active);
    if (window.lobbyManager && window.lobbyManager.mode === 'host') {
      window.lobbyManager.currentSingMeta.serverStt = localServer.sttReady;
    }

    const pill = $('btn-server-pill');
    const txt = $('server-pill-text');
    if (pill && txt) {
      pill.classList.remove('hidden');
      const st = info.inboxStatus || {};
      if (st.active && st.total > 0) {
        const shortName = st.currentTitle ? ` • ${st.currentTitle.slice(0, 22)}` : '';
        txt.textContent = `⏳ ${st.stage || 'AI'} ${st.current}/${st.total}${shortName}`;
        pill.style.borderColor = '#f6d07a';
        pill.style.color = '#ffe6a3';
        pill.title = `Идёт обработка папки server/inbox: ${st.current} из ${st.total} (${st.currentTitle})`;
      } else if (info.pendingInbox > 0) {
        txt.textContent = `⏳ Очередь: ${info.pendingInbox}`;
        pill.style.borderColor = '#f6d07a';
        pill.title = `В папке server/inbox найдено новых файлов: ${info.pendingInbox}`;
      } else {
        txt.textContent = info.aiReady ? `Сервер + AI (${info.songsCount || 0})` : `Сервер (${info.songsCount || 0})`;
        pill.style.borderColor = '';
        pill.style.color = '';
        pill.title = `Локальный сервер подключён • Песен на сервере: ${info.songsCount || 0} • GPU: ${info.gpu || 'CPU'} • AI: ${info.aiEngine || 'не установлен'}`;
      }
    }

    const aiBtn = $('btn-server-make-minus');
    if (aiBtn) aiBtn.classList.remove('hidden');

    // Auto-refresh song list right when a background batch finishes!
    if (prevActive && !localServer.inboxActive) {
      syncSongsFromLocalServer();
      showTvBuzzToast('🎉 Обработка папки завершена!', `На сервере готово песен: ${info.songsCount || 0}`);
    }
  }

  function initLocalServerBridge() {
    if (window.location.protocol === 'file:') return;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (!info || !info.ok) return;
        updateServerHealthUi(info);
        syncSongsFromLocalServer();

        // Live poll every 4s so the user always sees what the server is doing!
        setInterval(() => {
          fetch('/api/health')
            .then((r) => (r.ok ? r.json() : null))
            .then((nextInfo) => {
              if (nextInfo && nextInfo.ok) updateServerHealthUi(nextInfo);
            })
            .catch(() => {});
        }, 4000);
      })
      .catch(() => {});
  }

  function saveSongOffset(songId, offset) {
    if (!songId || !isFinite(offset)) return;
    const prev = savedKaraokeSyncs[songId] || {};
    savedKaraokeSyncs[songId] = {
      ...prev,
      offset: Math.round(offset * 100) / 100,
      updatedAt: Date.now(),
    };
    persistKaraokeSyncs();
  }

  function deleteSongKaraokeSync(songId) {
    if (!songId) return;
    delete savedKaraokeSyncs[songId];
    persistKaraokeSyncs();
  }

  function buildSyncItemsFromLrcText(lrcText, isSwapRound = false) {
    if (typeof window.parseLrcText !== 'function') return null;
    const parsed = window.parseLrcText(lrcText).filter(
      (e) => e.text.length >= 4 && !/^\[.*\]$/.test(e.text) && !/^♪+$/.test(e.text)
    );
    if (parsed.length < 2) return null;
    for (let i = 0; i < parsed.length; i++) {
      const nextTime = i + 1 < parsed.length ? parsed[i + 1].time : parsed[i].time + 4.2;
      parsed[i].endTime = Math.max(parsed[i].time + 1.0, Math.min(parsed[i].time + 9.0, nextTime));
    }
    const verseEnd = Math.min(parsed.length, Math.max(4, Math.min(8, Math.floor(parsed.length * 0.6))));
    const chorusEnd = Math.min(parsed.length, verseEnd + 5);
    const slice = parsed.slice(0, chorusEnd);
    const versePlain = slice.slice(0, verseEnd).map((e) => e.text).join('\n');
    const tasks = typeof window.buildTasksFromPlainLyrics === 'function'
      ? window.buildTasksFromPlainLyrics(versePlain)
      : { gapLines: [], swapLines: [] };
    const taskLines = isSwapRound ? tasks.swapLines : tasks.gapLines;
    return slice.map((e, i) => ({
      text: i < verseEnd && taskLines[i] ? taskLines[i] : e.text,
      plainText: e.text,
      section: i < verseEnd ? 'verse' : 'chorus',
      startTime: e.time,
      endTime: e.endTime,
    }));
  }

  /* ================= Karaoke Engine & Real Music UI ================= */
  const karaoke = {
    rafId: null,
    active: false,
    songId: null,
    hasCustomSync: false,
    lines: [],
    sections: [], // 'verse' | 'chorus' per line
    timings: [],
    lrcTimings: null,
    wordTimings: [], // per-line array of [startSec, endSec] acoustic word timings from stable-ts forced alignment
    speed: 1.0,
    timeOffset: 0,
    activeLineIdx: -1,
    startedWallTime: 0,
  };

  function updateMusicSourcePill(info) {
    const el = $('sing-music-source');
    if (!el) return;
    el.classList.remove('source-loading', 'source-synth');
    if (!info || info.type === 'loading') {
      el.classList.add('source-loading');
      el.textContent = '🔍 Ищем минусовку / реальный трек...';
    } else if (info.type === 'custom') {
      const lrcTag = karaoke.lrcTimings ? ' • LRC-синхро' : '';
      const rawUrl = window.audioEngine.getCustomTrackInfo(state.currentSong?.id)?.rawUrl || '';
      const isServerMinus = rawUrl.includes('/api/audio/minuses/');
      const isServerOrig = rawUrl.includes('/api/audio/originals/');
      const isBundled = rawUrl.startsWith('assets/');
      const label = isServerMinus
        ? '🎹 AI-минус (Сервер)'
        : isServerOrig
          ? '🖥️ MP3 на сервере'
          : isBundled
            ? '🎵 Встроенный MP3'
            : (info.meta?.isRemote ? '☁️ Ваш MP3 (Google Диск)' : '📂 Ваш MP3-трек');
      el.textContent = label + lrcTag;
    } else if (info.type === 'itunes' || info.type === 'deezer') {
      const srcName = info.type === 'itunes' ? 'iTunes' : 'Deezer';
      if (info.meta?.isInstrumental) {
        el.textContent = `🎹 Минусовка (без слов) • ${srcName}`;
      } else {
        el.textContent = `🎵 Оригинал (с вокалом • ${srcName}) — для минуса загрузите MP3`;
      }
    } else if (info.type === 'synth') {
      el.classList.add('source-synth');
      el.textContent = '🎹 Синтезатор (минус) • Для реальных минусов выберите папку MP3';
    }
  }

  function updateKaraokeSpeedLabel() {
    const el = $('karaoke-speed-label');
    if (!el) return;
    if (karaoke.lrcTimings) {
      const sign = karaoke.timeOffset >= 0 ? '+' : '';
      el.textContent = `${sign}${karaoke.timeOffset.toFixed(1)}с`;
    } else {
      el.textContent = `${karaoke.speed.toFixed(1)}×`;
    }
  }

  function buildAutoKaraokeTimings(lines, song, preferredDuration = 0) {
    const cleanLengths = (lines || []).map((line) => {
      const plain = String(line || '')
        .replace(/\{\{[^|}]+\|([^}]+)\}\}/g, '$1')
        .replace(/\{\{([^}]+)\}\}/g, '$1')
        .trim();
      return Math.max(10, plain.length);
    });
    const totalChars = cleanLengths.reduce((a, b) => a + b, 0) || 1;
    const bpm = Math.max(70, Math.min(170, song?.bpm || 115));
    // Natural singing pace: ~3.2s - 5.2s per line depending on BPM
    const baseTotal = Math.max(
      lines.length * 3.0,
      Math.min(lines.length * 5.6, (lines.length * 4.4) * (115 / bpm))
    );
    const totalSingSpan = preferredDuration > 8
      ? Math.min(preferredDuration - 2.2, Math.max(baseTotal, preferredDuration * 0.72))
      : baseTotal;

    const leadIn = 0.2;
    let cursor = leadIn;
    return cleanLengths.map((len) => {
      const dur = Math.max(2.2, (len / totalChars) * totalSingSpan);
      const startTime = cursor;
      const endTime = cursor + dur;
      cursor = endTime + 0.18;
      return { startTime, endTime };
    });
  }

  function prepareKaraokeForSong(song, activeLines) {
    stopKaraokeLoop(false);
    const isSwapRound = state.currentRound === 'round2';
    karaoke.songId = song.id;
    karaoke.hasCustomSync = false;
    karaoke.lines = activeLines || [];
    karaoke.sections = (activeLines || []).map(() => 'verse');
    karaoke.parts = (activeLines || []).map((_, i, arr) => (i < Math.ceil(arr.length / 2) ? 1 : 2));
    const hasRealMp3 = window.audioEngine.hasCustomTrack(song.id);
    // For built-in synth (no MP3 attached), compute exact synth melody duration so the 3-4 lines match it!
    const synthDurSec = !hasRealMp3 && Array.isArray(song.notes) && song.notes.length > 0
      ? song.notes.reduce((sum, [, beats]) => sum + (beats || 1) * (60 / (song.bpm || 120)), 0)
      : 0;
    karaoke.timings = buildAutoKaraokeTimings(karaoke.lines, song, synthDurSec);
    karaoke.lrcTimings = null;
    karaoke.wordTimings = [];
    karaoke.speed = 1.0;
    karaoke.timeOffset = 0;
    karaoke.activeLineIdx = -1;

    // Priority 1: Saved custom Tap-to-Sync, bundled manifest sync, or .lrc sidecar timings!
    const saved = hasRealMp3 ? getSavedKaraokeSync(song.id) : null;
    if (saved && isFinite(saved.offset)) {
      karaoke.timeOffset = saved.offset;
    }
    if (saved && Array.isArray(saved.items) && saved.items.length >= 2) {
      karaoke.hasCustomSync = true;
      const hasSwapText = saved.items.some((it) => it.swapText && /\{\{[^|}]+\|[^}]+\}\}/.test(it.swapText));
      const hasTemplates = saved.items.some((it) => /\{\{/.test(it.text || ''));
      if (isSwapRound && hasSwapText) {
        karaoke.lines = saved.items.map((it) => it.swapText || it.plainText || it.text);
      } else if (hasTemplates && !isSwapRound) {
        karaoke.lines = saved.items.map((it) => it.text);
      } else if (hasTemplates && isSwapRound && typeof window.convertGapLineToSwapLine === 'function') {
        karaoke.lines = saved.items.map((it, idx) =>
          window.convertGapLineToSwapLine(it.text, idx)
        );
      } else if (saved.items.some((it) => it.plainText)) {
        const verseItems = saved.items.filter((it) => it.section !== 'chorus');
        const generated = buildTasksFromPlainLyrics(verseItems.map((it) => it.plainText || it.text).join('\n'));
        const taskLines = isSwapRound ? generated.swapLines : generated.gapLines;
        let vIdx = 0;
        karaoke.lines = saved.items.map((it) => {
          if (it.section !== 'chorus') {
            const line = taskLines[vIdx] || it.plainText || it.text;
            vIdx++;
            return line;
          }
          return it.plainText || it.text;
        });
      } else {
        karaoke.lines = saved.items.map((it) => it.text);
      }
      karaoke.sections = saved.items.map((it) => it.section || 'verse');
      const hasExplicitParts = saved.items.some((it) => it.part === 2);
      karaoke.parts = hasExplicitParts
        ? saved.items.map((it) => (it.part === 2 ? 2 : 1))
        : saved.items.map((_, i, arr) => (i < Math.ceil(arr.length / 2) ? 1 : 2));

      // Final Chorus 2 Duet Finale: in Round 1 & Round 2, strip blanks/swaps from the final Chorus 2
      // so both singers belt out the full closing chorus together with zero tricks!
      karaoke.finalDuetStartIdx = -1;
      if (state.currentRound !== 'round3' && state.currentRound !== 'round4') {
        let fcStart = karaoke.lines.length;
        while (fcStart > 0 && karaoke.parts[fcStart - 1] === 2 && karaoke.sections[fcStart - 1] === 'chorus') {
          fcStart--;
        }
        if (fcStart < karaoke.lines.length && fcStart >= 4) {
          const preWords = extractTargetWords(karaoke.lines.slice(0, fcStart), isSwapRound);
          if (preWords.length >= 2) {
            karaoke.finalDuetStartIdx = fcStart;
            for (let i = fcStart; i < karaoke.lines.length; i++) {
              const plain = saved.items[i]?.plainText
                || String(karaoke.lines[i] || '').replace(/\{\{[^|}]+\|([^}]+)\}\}/g, '$1').replace(/\{\{([^}]+)\}\}/g, '$1');
              karaoke.lines[i] = plain;
            }
          }
        }
      }
      karaoke.lrcTimings = saved.items.map((it) => ({
        startTime: Number(it.startTime) || 0,
        endTime: Number(it.endTime) || ((Number(it.startTime) || 0) + 3.5),
      }));
      karaoke.timings = karaoke.lrcTimings;
      karaoke.wordTimings = saved.items.map((it) => (Array.isArray(it.words) && it.words.length > 0 ? it.words : null));
      const newTargetWords = extractTargetWords(karaoke.lines, isSwapRound);
      if (newTargetWords.length > 0) {
        state.currentTargetWords = newTargetWords;
        updateFieldMatchesCounter();
      }
      renderSingLyrics(state.singRevealed);
    }

    updateKaraokeSpeedLabel();

    const songIdSnapshot = song.id;
    const roundSnapshot = state.currentRound;

    // Priority 2: Only fetch full 14-line Verse 1 + Chorus from LRCLIB when a real full MP3 is attached!
    // (For short built-in synth, keep the 3-4 short lines matched to synth duration.)
    if (hasRealMp3 && !karaoke.hasCustomSync && typeof window.fetchKaraokeVerseAndChorus === 'function') {
      const durPromise = window.audioEngine.hasCustomTrack(song.id)
        ? window.audioEngine.getCustomTrackDuration(song.id)
        : Promise.resolve(0);

      durPromise.then((mp3Dur) =>
        window.fetchKaraokeVerseAndChorus(song.artist, song.title, activeLines, isSwapRound, mp3Dur)
      ).then((res) => {
        if (
          !res ||
          !res.items ||
          res.items.length === 0 ||
          state.currentSong?.id !== songIdSnapshot ||
          state.currentRound !== roundSnapshot ||
          state.singStopped ||
          state.singRevealed ||
          state.matchedFieldIndices.size > 0
        ) {
          return;
        }

        const newLines = res.items.map((it) => it.text);
        const newSections = res.items.map((it) => it.section || 'verse');
        const newTargetWords = extractTargetWords(newLines, isSwapRound);
        if (newTargetWords.length === 0) return;

        karaoke.lines = newLines;
        karaoke.sections = newSections;
        karaoke.timings = buildAutoKaraokeTimings(newLines, song, 0);
        if (res.hasLrcTimings) {
          karaoke.lrcTimings = res.items.map((it) => ({
            startTime: it.startTime,
            endTime: it.endTime,
          }));
        }

        state.currentTargetWords = newTargetWords;
        updateFieldMatchesCounter();
        updateKaraokeSpeedLabel();
        renderSingLyrics(state.singRevealed);

        if (window.audioEngine.hasCustomTrack(song.id)) {
          const info = window.audioEngine.getCustomTrackInfo(song.id);
          updateMusicSourcePill({ type: 'custom', meta: { isRemote: !!info?.isRemote } });
        }
      }).catch(() => {});
    }

    if (window.audioEngine.hasCustomTrack(song.id)) {
      const info = window.audioEngine.getCustomTrackInfo(song.id);
      updateMusicSourcePill({ type: 'custom', meta: { isRemote: !!info?.isRemote } });
    } else {
      updateMusicSourcePill({ type: 'synth' });
    }
  }

  function getActiveKaraokeTimings() {
    if (karaoke.lrcTimings && (karaoke.hasCustomSync || window.audioEngine.currentSourceType === 'custom')) {
      return karaoke.lrcTimings;
    }
    return karaoke.timings;
  }

  function getKaraokeClockSec() {
    const pb = window.audioEngine.getPlaybackTime();
    let rawTime = 0;
    if (pb.duration > 0) {
      rawTime = pb.current;
    } else if (karaoke.startedWallTime > 0) {
      rawTime = (performance.now() - karaoke.startedWallTime) / 1000;
    }
    if (karaoke.lrcTimings && (karaoke.hasCustomSync || pb.sourceType === 'custom')) {
      return rawTime + karaoke.timeOffset;
    }
    return rawTime * karaoke.speed + karaoke.timeOffset;
  }

  function anchorKaraokeToLineNow(lineIdx = 0, persist = true) {
    const timings = getActiveKaraokeTimings();
    if (!timings || timings.length === 0) return;
    const clamped = Math.max(0, Math.min(timings.length - 1, lineIdx));
    const targetStart = timings[clamped].startTime + 0.02;
    const pb = window.audioEngine.getPlaybackTime();
    const rawTime = pb.duration > 0
      ? pb.current
      : (karaoke.startedWallTime > 0 ? (performance.now() - karaoke.startedWallTime) / 1000 : 0);

    if (karaoke.lrcTimings) {
      karaoke.timeOffset = targetStart - rawTime;
    } else {
      karaoke.timeOffset = targetStart - rawTime * karaoke.speed;
    }
    if (persist && state.currentSong?.id) {
      saveSongOffset(state.currentSong.id, karaoke.timeOffset);
    }
    updateKaraokeSpeedLabel();
    if (!karaoke.active && window.audioEngine.isPlaying) {
      startKaraokeLoop();
    } else {
      updateKaraokeFrame();
    }
  }

  function jumpKaraokeToLine(lineIdx) {
    anchorKaraokeToLineNow(lineIdx, false);
  }

  function stepKaraokeLine(delta) {
    const cur = karaoke.activeLineIdx < 0 ? 0 : karaoke.activeLineIdx;
    jumpKaraokeToLine(cur + delta);
  }

  function adjustKaraokeTempo(delta) {
    const pb = window.audioEngine.getPlaybackTime();
    if (karaoke.lrcTimings) {
      karaoke.timeOffset = Math.max(-180, Math.min(180, Math.round((karaoke.timeOffset + delta * 0.5) * 10) / 10));
      if (state.currentSong?.id) saveSongOffset(state.currentSong.id, karaoke.timeOffset);
    } else {
      const currentPos = getKaraokeClockSec();
      const rawTime = pb.duration > 0
        ? pb.current
        : (karaoke.startedWallTime > 0 ? (performance.now() - karaoke.startedWallTime) / 1000 : 0);
      karaoke.speed = Math.max(0.6, Math.min(1.6, Math.round((karaoke.speed + delta * 0.1) * 10) / 10));
      karaoke.timeOffset = currentPos - rawTime * karaoke.speed;
    }
    updateKaraokeSpeedLabel();
  }

  function updateKaraokeFrame() {
    const card = $('sing-lyrics-card');
    const track = card ? card.querySelector('.karaoke-track') : null;
    if (!card || !track) return;

    const timings = getActiveKaraokeTimings();
    if (!timings || timings.length === 0) return;

    const t = getKaraokeClockSec();
    const pbNow = window.audioEngine.getPlaybackTime();
    const clockEl = $('karaoke-sync-clock');
    if (clockEl) {
      const sign = karaoke.timeOffset >= 0 ? '+' : '';
      clockEl.textContent = `${formatSec(pbNow.current)} • ${sign}${karaoke.timeOffset.toFixed(1)}с`;
    }
    const leadinEl = $('karaoke-leadin');
    const introBanner = $('karaoke-intro-banner');
    const introText = $('karaoke-intro-text');
    const introBarFill = $('karaoke-intro-bar-fill');

    // Waiting through instrumental intro before line 0 starts!
    const firstStart = timings[0].startTime;
    const isIntroWait = t < firstStart && firstStart > 0.35;

    if (introBanner) {
      if (isIntroWait) {
        introBanner.classList.remove('hidden');
        const remain = Math.max(0, firstStart - t);
        const introBase = Math.min(karaoke.introSeekSec || 0, Math.max(0, firstStart - 0.5));
        const introSpan = Math.max(0.5, firstStart - introBase);
        const pct = Math.max(0, Math.min(100, ((t - introBase) / introSpan) * 100));
        if (introBarFill) introBarFill.style.width = `${pct.toFixed(1)}%`;
        if (introText) {
          introText.textContent = remain <= 3.1
            ? `🎤 Приготовились! Начинаем через ${Math.ceil(remain)}...`
            : `🎹 Проигрыш... Ждём вступления (${Math.ceil(remain)}с)`;
        }
      } else {
        introBanner.classList.add('hidden');
      }
    }

    if (leadinEl) {
      if (isIntroWait && (firstStart - t) <= 3.2) {
        leadinEl.classList.remove('hidden');
        const remain = firstStart - t;
        const dots = leadinEl.querySelectorAll('.leadin-dot');
        dots.forEach((d, i) => {
          d.classList.toggle('lit', remain <= (3 - i));
        });
      } else {
        leadinEl.classList.add('hidden');
      }
    }

    // Auto-finish right after the final Chorus ends (require >= 8s real playback so seek-from-end in Round 3 Attempt 2 NEVER false-triggers!)
    const lastTiming = timings[timings.length - 1];
    const playedWallMs = performance.now() - (karaoke.startedWallTime || 0);
    if (
      karaoke.sections.includes('chorus') &&
      lastTiming &&
      playedWallMs > 8000 &&
      t >= lastTiming.endTime + 2.8 &&
      !state.singStopped &&
      window.audioEngine.isPlaying
    ) {
      if (state.currentRound === 'round3' && state.round3Attempt === 1) {
        showTvBuzzToast('✅ Попытка 1 спета!', 'Ответы скрыты — возвращайте 2-го участника!');
      } else {
        showTvBuzzToast('🎉 Припев спет!', 'Отличное выступление — переходим к оценке жюри!');
      }
      stopSingMusic();
      return;
    }

    // Determine active line index (-1 during intro wait so lyrics stay still!)
    let activeIdx = isIntroWait ? -1 : 0;
    if (!isIntroWait) {
      for (let i = 0; i < timings.length; i++) {
        if (t >= timings[i].startTime) {
          activeIdx = i;
        }
      }
    }
    karaoke.activeLineIdx = activeIdx;
    window.stageVibe?.setChorus(activeIdx >= 0 && karaoke.sections[activeIdx] === 'chorus');

    const lineEls = track.querySelectorAll('.lyric-line');
    lineEls.forEach((lineEl, idx) => {
      lineEl.classList.remove('karaoke-past', 'karaoke-active', 'karaoke-next', 'karaoke-upcoming');
      if (activeIdx === -1) {
        lineEl.classList.add(idx === 0 ? 'karaoke-next' : 'karaoke-upcoming');
      } else if (idx < activeIdx) {
        lineEl.classList.add('karaoke-past');
      } else if (idx === activeIdx) {
        lineEl.classList.add('karaoke-active');
      } else if (idx === activeIdx + 1) {
        lineEl.classList.add('karaoke-next');
      } else {
        lineEl.classList.add('karaoke-upcoming');
      }

      const barFill = lineEl.querySelector('.karaoke-line-bar-fill');
      const tokens = lineEl.querySelectorAll('.k-word, .k-token');

      if (activeIdx === -1 || idx > activeIdx) {
        if (barFill) barFill.style.width = '0%';
        tokens.forEach((tk) => {
          tk.classList.remove('k-sung', 'k-now', 'k-cue-now');
          tk.style.removeProperty('--w-fill');
        });
      } else if (idx < activeIdx) {
        if (barFill) barFill.style.width = '100%';
        tokens.forEach((tk) => {
          tk.classList.add('k-sung');
          tk.classList.remove('k-now', 'k-cue-now');
          // Once a line has finished, visually show whatever word Whisper recorded for its blank (in-place, neutral)
          if (!state.singRevealed && state.currentRound !== 'round2' && tk.dataset.fieldIdx !== undefined && tk.textContent === '______') {
            renderSingleFieldInPlace(Number(tk.dataset.fieldIdx));
          }
        });
      } else {
        const seg = timings[idx];
        const dur = Math.max(0.4, seg.endTime - seg.startTime);
        const progress = Math.max(0, Math.min(1, (t - seg.startTime) / dur));
        if (barFill) barFill.style.width = `${(progress * 100).toFixed(1)}%`;

        const useLetterSweep = karaoke.sweepMode !== 'line';
        tokens.forEach((tk) => {
          const isField = tk.classList.contains('k-token');

          if (!useLetterSweep) {
            // Line-focus mode (Apple Music Sing style): highlight whole active line cleanly
            // without misleading robotic linear letter-by-letter painting.
            tk.classList.remove('k-sung', 'k-now');
            tk.style.removeProperty('--w-fill');
            tk.classList.toggle('k-cue-now', isField);
            return;
          }

          const hasWordClock = tk.dataset.tStart !== undefined && tk.dataset.tEnd !== undefined;
          if (hasWordClock) {
            const ts = Math.max(seg.startTime, parseFloat(tk.dataset.tStart));
            const te = Math.max(ts + 0.06, parseFloat(tk.dataset.tEnd));
            if (t >= te) {
              tk.classList.add('k-sung');
              tk.classList.remove('k-now', 'k-cue-now');
              tk.style.removeProperty('--w-fill');
            } else if (t >= ts && t < te) {
              tk.classList.remove('k-sung');
              if (isField) {
                tk.classList.add('k-cue-now');
              } else {
                tk.classList.add('k-now');
                const pct = Math.max(0, Math.min(100, ((t - ts) / Math.max(0.04, te - ts)) * 100));
                tk.style.setProperty('--w-fill', `${pct.toFixed(1)}%`);
              }
            } else {
              tk.classList.remove('k-sung', 'k-now', 'k-cue-now');
              tk.style.removeProperty('--w-fill');
            }
            return;
          }

          const ws = parseFloat(tk.dataset.wStart || '0');
          const we = parseFloat(tk.dataset.wEnd || '1');

          if (progress >= we) {
            tk.classList.add('k-sung');
            tk.classList.remove('k-now', 'k-cue-now');
            tk.style.removeProperty('--w-fill');
          } else if (progress >= ws && progress < we) {
            tk.classList.remove('k-sung');
            if (isField) {
              tk.classList.add('k-cue-now');
            } else {
              tk.classList.add('k-now');
              const pct = Math.max(0, Math.min(100, ((progress - ws) / Math.max(0.01, we - ws)) * 100));
              tk.style.setProperty('--w-fill', `${pct.toFixed(1)}%`);
            }
          } else {
            tk.classList.remove('k-sung', 'k-now', 'k-cue-now');
            tk.style.removeProperty('--w-fill');
          }
        });
      }
    });

    // Smoothly center the active line (or line 0 during intro wait) inside the karaoke viewport
    const focusEl = lineEls[activeIdx < 0 ? 0 : activeIdx];
    if (focusEl) {
      const cardH = card.clientHeight || 295;
      const lineMid = focusEl.offsetTop + focusEl.offsetHeight / 2;
      const offsetY = Math.round(cardH / 2 - lineMid);
      if (karaoke.lastOffsetY !== offsetY) {
        karaoke.lastOffsetY = offsetY;
        track.style.transform = `translateY(${offsetY}px)`;
      }
    }

    // Live TV-Show Red (P1) / Blue (P2) Singer & Handoff Banner
    const liveBanner = $('karaoke-singer-live-banner');
    const liveText = $('karaoke-singer-live-text');
    if (liveBanner && liveText) {
      const team = state.teams[state.singOrder[state.singTurnIdx]];
      const p1Name = team?.p1 || 'Игрок 1';
      const p2Name = team?.p2 || 'Игрок 2';
      const curIdx = activeIdx < 0 ? 0 : activeIdx;
      const curEl = lineEls[curIdx];
      const curPart = curEl ? Number(curEl.dataset.part || '1') : 1;
      const isDuetLine = curEl && curEl.classList.contains('part-duet');

      // Check if Part 2 starts within the next 4 seconds (handoff alert!)
      const part2Idx = (karaoke.parts || []).indexOf(2);
      const part2Start = part2Idx > 0 && timings[part2Idx] ? timings[part2Idx].startTime : -1;
      const untilPart2 = part2Start > 0 ? part2Start - t : 999;

      liveBanner.classList.remove('hidden', 'live-p1', 'live-p2', 'live-handoff');
      if (state.currentRound === 'round3') {
        if (state.round3Attempt === 2) {
          liveBanner.classList.add('live-p2');
          liveText.textContent = `🔵 ПОПЫТКА 2 из 2 — ПОЁТ: ${p2Name} (та же песня, те же пропуски!)`;
        } else {
          liveBanner.classList.add('live-p1');
          liveText.textContent = `🔴 ПОПЫТКА 1 из 2 — ПОЁТ: ${p1Name} (${p2Name} не слышит!)`;
        }
      } else if (curPart === 1 && untilPart2 > 0 && untilPart2 <= 4.0) {
        liveBanner.classList.add('live-handoff');
        liveText.textContent = `⚡ ПЕРЕДАЧА МИКРОФОНА → 🔵 ${p2Name} через ${Math.ceil(untilPart2)}...`;
      } else if (isDuetLine) {
        liveBanner.classList.add('live-handoff');
        liveText.textContent = `🎶 ПОЁМ ВДВОЁМ ХОРОМ: 🔴 ${p1Name} + 🔵 ${p2Name}!`;
      } else if (curPart === 2) {
        liveBanner.classList.add('live-p2');
        liveText.textContent = `🔵 ПОЁТ: ${p2Name} (2-я половина песни)`;
      } else {
        liveBanner.classList.add('live-p1');
        liveText.textContent = `🔴 ПОЁТ: ${p1Name} (1-я половина песни)`;
      }

      // Dynamically switch phone microphones between 🔴 Player 1 (slot 1) and 🔵 Player 2 (slot 2) — never listen to the non-singing partner!
      const desiredSlot =
        state.currentRound === 'round3'
          ? (state.round3Attempt === 2 ? 2 : 1)
          : (state.currentRound === 'round4' && (state.round4Slot === 1 || state.round4Slot === 2)
              ? state.round4Slot
              : (isDuetLine ? 0 : (curPart === 2 ? 2 : 1)));
      if (!state.singStopped && desiredSlot !== karaoke.liveActiveSlot) {
        karaoke.prevActiveSlot = karaoke.liveActiveSlot;
        karaoke.liveActiveSlot = desiredSlot;
        karaoke.lastSlotSwitchAtSec = t;
        window.lobbyManager.broadcastStatus({ activeSlot: desiredSlot });
      }
    }
  }

  function startKaraokeLoop() {
    if (karaoke.rafId) cancelAnimationFrame(karaoke.rafId);
    karaoke.active = true;
    karaoke.startedWallTime = performance.now();

    const card = $('sing-lyrics-card');
    if (card && !state.singStopped && !state.singRevealed) {
      card.classList.add('karaoke-playing');
    }

    const tick = () => {
      if (!karaoke.active) return;
      if (!$('screen-sing').classList.contains('active') || state.singStopped || state.singRevealed) {
        stopKaraokeLoop(true);
        return;
      }
      updateKaraokeFrame();
      karaoke.rafId = requestAnimationFrame(tick);
    };
    karaoke.rafId = requestAnimationFrame(tick);
  }

  function stopKaraokeLoop(resetView = true) {
    karaoke.active = false;
    karaoke.lastOffsetY = null;
    if (karaoke.rafId) {
      cancelAnimationFrame(karaoke.rafId);
      karaoke.rafId = null;
    }
    const leadinEl = $('karaoke-leadin');
    if (leadinEl) leadinEl.classList.add('hidden');
    const introBanner = $('karaoke-intro-banner');
    if (introBanner) introBanner.classList.add('hidden');
    const liveBanner = $('karaoke-singer-live-banner');
    if (liveBanner) liveBanner.classList.add('hidden');

    if (resetView) {
      const card = $('sing-lyrics-card');
      if (card) {
        card.classList.remove('karaoke-playing');
        const track = card.querySelector('.karaoke-track');
        if (track) track.style.transform = 'translateY(0px)';
        card.querySelectorAll('.lyric-line').forEach((el) => {
          el.classList.remove('karaoke-past', 'karaoke-active', 'karaoke-next', 'karaoke-upcoming');
        });
        card.querySelectorAll('.k-word, .k-token').forEach((tk) => {
          tk.classList.remove('k-sung', 'k-now', 'k-cue-now');
          tk.style.removeProperty('--w-fill');
        });
      }
    }
  }

  /**
   * Tokenize a lyric line into word spans and interactive gap/swap fields with character-weighted timings (0..1).
   */
  function buildKaraokeLineHtml(line, isSwapRound, revealed, getNextFieldIdx, lineWordTimings = null) {
    const parts = [];
    const regex = isSwapRound ? /\{\{([^|}]+)\|([^}]+)\}\}/g : /\{\{([^}]+)\}\}/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', raw: line.slice(lastIndex, match.index) });
      }
      if (isSwapRound) {
        parts.push({ type: 'field', wrong: match[1], right: match[2] });
      } else {
        parts.push({ type: 'field', word: match[1] });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      parts.push({ type: 'text', raw: line.slice(lastIndex) });
    }

    // Expand text chunks into word + whitespace tokens so we can assign exact 0..1 weights & acoustic word timings
    const tokens = [];
    parts.forEach((p) => {
      if (p.type === 'field') {
        const weight = Math.max(4, (p.word || p.right || p.wrong || '').length + 1);
        tokens.push({ ...p, weight });
      } else {
        const chunks = p.raw.split(/(\s+)/);
        chunks.forEach((ch) => {
          if (!ch) return;
          if (/^\s+$/.test(ch)) {
            tokens.push({ type: 'space', raw: ch, weight: 0.4 });
          } else {
            tokens.push({ type: 'word', raw: ch, weight: Math.max(1, ch.length) });
          }
        });
      }
    });

    const totalWeight = tokens.reduce((s, tk) => s + tk.weight, 0) || 1;
    let acc = 0;
    const hasWordTimings = Array.isArray(lineWordTimings) && lineWordTimings.length > 0;
    let wordTimeCursor = 0;

    const getTimeAttrs = (tkText) => {
      if (!hasWordTimings) return '';
      const isAlphaNum = /[a-zA-Zа-яА-ЯёЁ0-9]/.test(tkText || '');
      let pair;
      if (isAlphaNum) {
        const idx = Math.min(wordTimeCursor, lineWordTimings.length - 1);
        pair = lineWordTimings[idx];
        wordTimeCursor++;
      } else {
        // Standalone punctuation inherits timing of the preceding (or first) word
        const idx = Math.max(0, Math.min(wordTimeCursor - 1, lineWordTimings.length - 1));
        pair = lineWordTimings[idx];
      }
      if (!pair || pair.length < 2) return '';
      return ` data-t-start="${Number(pair[0]).toFixed(2)}" data-t-end="${Number(pair[1]).toFixed(2)}"`;
    };

    return tokens.map((tk) => {
      const ws = (acc / totalWeight).toFixed(4);
      acc += tk.weight;
      const we = (acc / totalWeight).toFixed(4);

      if (tk.type === 'space') {
        return tk.raw;
      }
      if (tk.type === 'word') {
        const tAttrs = getTimeAttrs(tk.raw);
        return `<span class="k-word" data-w-start="${ws}" data-w-end="${we}"${tAttrs}>${escapeHtml(tk.raw)}</span>`;
      }

      const fIdx = getNextFieldIdx();
      const hit = state.matchedFieldIndices.has(fIdx);
      const sungRaw = state.sungFieldWords[fIdx] || '';
      const tAttrs = getTimeAttrs(tk.word || tk.right || tk.wrong || '');
      if (!isSwapRound) {
        const wordEsc = escapeHtml(tk.word);
        if (revealed) {
          if (hit) {
            return `<span class="gap-revealed clickable-field k-token gap-voice-hit" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы засчитать или снять поле">✅ ${wordEsc}</span>`;
          }
          if (sungRaw) {
            return `<span class="gap-revealed gap-missed clickable-field k-token" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы засчитать вручную"><span class="gap-sung-wrong">❌ ${escapeHtml(sungRaw)}</span> → <span class="gap-right-ans">${wordEsc}</span></span>`;
          }
          return `<span class="gap-revealed gap-missed clickable-field k-token" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы засчитать вручную">❌ ${wordEsc}</span>`;
        }
        if (state.isSongSandbox) {
          if (hit) {
            return `<span class="gap-blank clickable-field k-token field-checked gap-filled" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы снять поле">✅ ${wordEsc}</span>`;
          }
          if (sungRaw) {
            return `<span class="gap-blank gap-pending clickable-field k-token" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Напетое слово (проверка после СТОП)">${escapeHtml(sungRaw)}</span>`;
          }
          return `<span class="gap-blank clickable-field k-token" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы вручную засчитать поле (ведущему)">______</span>`;
        }
        // Live game: insert whatever the player sang in NEUTRAL style (no right/wrong spoiler until reveal!)
        const liveDisplay = sungRaw || (hit ? tk.word : '');
        if (liveDisplay) {
          return `<span class="gap-blank gap-pending clickable-field k-token" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Слово записано — проверка после СТОП">${escapeHtml(liveDisplay)}</span>`;
        }
        return `<span class="gap-blank clickable-field k-token" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы вручную засчитать поле (ведущему)">______</span>`;
      } else {
        const wrongEsc = escapeHtml(tk.wrong);
        const rightEsc = escapeHtml(tk.right);
        if (revealed) {
          return `<span class="swap-revealed clickable-field k-token ${hit ? 'gap-voice-hit' : ''}" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы засчитать или снять поле"><span class="swap-wrong">${wrongEsc}</span> → <span class="swap-right">${hit ? '✅ ' : ''}${rightEsc}</span></span>`;
        }
        // Round 2 Stealth Mode: render the funny replacement word identically to normal karaoke words (no yellow highlight!)
        return `<span class="k-word swap-stealth clickable-field" data-field-idx="${fIdx}" data-w-start="${ws}" data-w-end="${we}"${tAttrs} title="Кликните, чтобы вручную засчитать поле (ведущему)">${wrongEsc}</span>`;
      }
    }).join('');
  }

  function renderSingLyrics(revealed) {
    const card = $('sing-lyrics-card');
    const song = state.currentSong;
    const round = state.currentRound;
    const isSwapRound = round === 'round2';
    const team = state.teams[state.singOrder[state.singTurnIdx]];
    card.innerHTML = '';
    karaoke.lastOffsetY = null;

    const track = document.createElement('div');
    track.className = 'karaoke-track';

    let fieldCounter = 0;
    state.currentTargetLineIndices = [];
    const useExtended = karaoke.songId === song.id && karaoke.lines.length > 0;
    const lines = useExtended ? karaoke.lines : (isSwapRound ? song.swapLines : song.gapLines);
    const sections = useExtended ? karaoke.sections : lines.map(() => 'verse');
    const parts = useExtended && Array.isArray(karaoke.parts) && karaoke.parts.length === lines.length
      ? karaoke.parts
      : lines.map((_, i, arr) => (i < Math.ceil(arr.length / 2) ? 1 : 2));
    const fieldRegex = isSwapRound ? /\{\{[^|}]+\|[^}]+\}\}/ : /\{\{[^}]+\}\}/;

    // Round 3 Between Attempt 1 and Attempt 2: hide lyrics so returning Player 2 gets zero spoilers!
    if (round === 'round3' && state.round3WaitingForP2 && !revealed) {
      card.classList.remove('karaoke-playing', 'reveal-summary-mode');
      const box = document.createElement('div');
      box.className = 'round3-handoff-card';
      box.innerHTML = `
        <div class="round3-handoff-badge">✅ Попытка 1 записана (🔴 ${escapeHtml(team.p1)})</div>
        <div class="round3-handoff-title">🔵 Возвращайте ${escapeHtml(team.p2)}!</div>
        <p class="round3-handoff-desc">
          Ответы скрыты! Теперь <strong>🔵 ${escapeHtml(team.p2)}</strong> поёт <strong>ту же песню с теми же пропусками</strong>.
          В конце сравним оба выступления и засчитаем слова, которые <strong>ОБА</strong> спели верно!
        </p>
        <button type="button" class="btn-primary round3-handoff-btn" id="btn-round3-start-p2">
          ▶ ПОПЫТКА 2: ВКЛЮЧИТЬ МУЗЫКУ (🔵 ${escapeHtml(team.p2)})
        </button>
      `;
      card.appendChild(box);
      box.querySelector('#btn-round3-start-p2')?.addEventListener('click', () => {
        startRound3Attempt2();
      });
      return;
    }

    // Compact Single-Screen TV Results Summary on Reveal (shows ONLY lines with target words so all fit on 1 screen!)
    if (revealed && !state.showFullRevealLyrics) {
      card.classList.remove('karaoke-playing');
      card.classList.add('reveal-summary-mode');

      const summaryRows = [];
      lines.forEach((line, idx) => {
        if (!fieldRegex.test(line)) return;
        const part = parts[idx] === 2 ? 2 : 1;
        const rowFieldIndices = [];
        const lineBody = buildKaraokeLineHtml(line, isSwapRound, true, () => {
          const fIdx = fieldCounter++;
          state.currentTargetLineIndices[fIdx] = idx;
          rowFieldIndices.push(fIdx);
          return fIdx;
        });
        summaryRows.push({ idx, part, lineBody, rowFieldIndices });
      });

      const hits = state.matchedFieldIndices.size;
      const total = state.currentTargetWords.length;
      const autoPts = calculateWordScore();

      const head = document.createElement('div');
      head.className = 'reveal-summary-head';
      const titleText = round === 'round3'
        ? `🙈 Итог 3 тура (оба спели верно): <strong>${hits} из ${total}</strong> (+${autoPts} б.)`
        : `🎯 Итог проверки слов: <strong>${hits} из ${total}</strong> (+${autoPts} б.)`;
      head.innerHTML = `
        <div class="reveal-summary-title">${titleText}</div>
        <div class="reveal-summary-actions">
          <span class="reveal-summary-hint">Нажмите на слово (на ТВ или пульте ведущего), чтобы засчитать</span>
          <button type="button" class="btn-ghost btn-xs" id="btn-reveal-toggle-full">📜 Весь текст</button>
        </div>
      `;
      card.appendChild(head);

      const grid = document.createElement('div');
      grid.className = `reveal-summary-grid ${summaryRows.length > 8 ? 'two-col' : ''}`;
      summaryRows.forEach((r) => {
        const allHit = r.rowFieldIndices.length > 0 && r.rowFieldIndices.every((fi) => state.matchedFieldIndices.has(fi));
        const rowEl = document.createElement('div');
        rowEl.className = `reveal-row ${allHit ? 'reveal-row-hit' : 'reveal-row-miss'}`;
        const whoDot = round === 'round3' ? '🤝' : (r.part === 2 ? '🔵' : '🔴');
        const statusIcon = allHit ? '✅' : '❌';
        let r3CompareHtml = '';
        if (round === 'round3' && r.rowFieldIndices.length > 0) {
          const fi = r.rowFieldIndices[0];
          const p1Ok = state.round3P1Hits.has(fi);
          const p2Ok = state.round3P2Hits.has(fi);
          const p1W = state.round3P1Words[fi] || '';
          const p2W = state.round3P2Words[fi] || '';
          const p1Lbl = p1Ok ? '🔴 ✓' : (p1W ? `🔴 ${escapeHtml(p1W)}` : '🔴 ✕');
          const p2Lbl = p2Ok ? '🔵 ✓' : (p2W ? `🔵 ${escapeHtml(p2W)}` : '🔵 ✕');
          r3CompareHtml = `<span class="r3-compare-pills"><span class="r3-pill ${p1Ok ? 'hit' : 'miss'}">${p1Lbl}</span><span class="r3-pill ${p2Ok ? 'hit' : 'miss'}">${p2Lbl}</span></span>`;
        }
        rowEl.innerHTML = `
          <span class="reveal-row-dot" title="${round === 'round3' ? 'Сравнение обоих участников' : (r.part === 2 ? '2-я часть' : '1-я часть')}">${whoDot}</span>
          <span class="reveal-row-text">${r.lineBody}${r3CompareHtml}</span>
          <span class="reveal-row-status">${statusIcon}</span>
        `;
        rowEl.addEventListener('click', (e) => {
          const fieldEl = e.target.closest('[data-field-idx]');
          if (fieldEl) {
            e.stopPropagation();
            toggleFieldChecked(parseInt(fieldEl.dataset.fieldIdx, 10));
            return;
          }
          if (r.rowFieldIndices.length === 1) {
            toggleFieldChecked(r.rowFieldIndices[0]);
          }
        });
        grid.appendChild(rowEl);
      });
      card.appendChild(grid);

      const toggleFullBtn = head.querySelector('#btn-reveal-toggle-full');
      if (toggleFullBtn) {
        toggleFullBtn.addEventListener('click', () => {
          state.showFullRevealLyrics = true;
          renderSingLyrics(true);
        });
      }
      return;
    }

    card.classList.remove('reveal-summary-mode');
    if (revealed && state.showFullRevealLyrics) {
      const backBar = document.createElement('div');
      backBar.className = 'reveal-summary-head';
      backBar.innerHTML = `
        <div class="reveal-summary-title">📜 Полный текст песни</div>
        <button type="button" class="btn-secondary btn-xs" id="btn-reveal-back-compact">🎯 Только строки со словами</button>
      `;
      card.appendChild(backBar);
      backBar.querySelector('#btn-reveal-back-compact')?.addEventListener('click', () => {
        state.showFullRevealLyrics = false;
        renderSingLyrics(true);
      });
    }

    let prevPart = null;
    let prevSection = null;

    lines.forEach((line, idx) => {
      const sec = sections[idx] || 'verse';
      const part = parts[idx] === 2 ? 2 : 1;
      const isBlindSoloRound3 = round === 'round3';
      const isSingleSoloRound4 = round === 'round4' && (state.round4Slot === 1 || state.round4Slot === 2);

      const isFinalDuet = !isBlindSoloRound3 && !isSingleSoloRound4 && karaoke.finalDuetStartIdx >= 0 && idx >= karaoke.finalDuetStartIdx;

      // Show big Red/Blue Part divider badges (skip in Round 3 blind solo & Round 4 solo where 1 player sings the whole song!)
      if (isFinalDuet && idx === karaoke.finalDuetStartIdx) {
        const badge = document.createElement('div');
        badge.className = 'karaoke-section-badge chorus-badge';
        badge.textContent = '🎶 ФИНАЛЬНЫЙ ПРИПЕВ — ПОЁМ ВДВОЁМ БЕЗ ЗАМЕН И ПОДВОХОВ!';
        track.appendChild(badge);
        prevPart = part;
        prevSection = 'chorus';
      } else if (!isBlindSoloRound3 && !isSingleSoloRound4 && part !== prevPart) {
        const badge = document.createElement('div');
        badge.className = `karaoke-section-badge ${part === 2 ? 'chorus-badge' : ''}`;
        badge.textContent = part === 1
          ? `🔴 1-Я ЧАСТЬ (1-й куплет + припев) — ПОЁТ ${team.p1.toUpperCase()}`
          : `🔵 2-Я ЧАСТЬ (2-й куплет + припев) — ПОЁТ ${team.p2.toUpperCase()}`;
        track.appendChild(badge);
        prevPart = part;
        prevSection = sec;
      } else if (!isFinalDuet && sec === 'chorus' && prevSection !== 'chorus') {
        const badge = document.createElement('div');
        badge.className = 'karaoke-section-badge chorus-badge';
        badge.textContent = isSwapRound
          ? '🔥 ПРИПЕВ — НЕ СБИВАЙТЕСЬ СО СМЕШНЫХ ЗАМЕН!'
          : '🎉 ПРИПЕВ — ПОЁМ В КАЙФ!';
        track.appendChild(badge);
        prevSection = sec;
      } else {
        prevSection = sec;
      }

      const div = document.createElement('div');
      let singerCls = '';
      let effectivePart = part;
      const prefix = '';

      if (isFinalDuet) {
        effectivePart = 0;
        singerCls = 'karaoke-chorus part-duet singer-duet';
      } else if (isBlindSoloRound3) {
        effectivePart = state.round3Attempt === 2 ? 2 : 1;
        singerCls = effectivePart === 2 ? 'part-p2 singer-p2' : 'part-p1 singer-p1';
        if (sec === 'chorus') singerCls += ' karaoke-chorus';
      } else if (isSingleSoloRound4) {
        effectivePart = state.round4Slot === 2 ? 2 : 1;
        singerCls = effectivePart === 2 ? 'part-p2 singer-p2' : 'part-p1 singer-p1';
      } else {
        singerCls = part === 2 ? 'part-p2 singer-p2' : 'part-p1 singer-p1';
        if (sec === 'chorus') singerCls += ' karaoke-chorus';
      }

      div.className = `lyric-line ${singerCls}`;
      div.dataset.lineIdx = String(idx);
      div.dataset.part = String(effectivePart);

      const lineBody = buildKaraokeLineHtml(line, isSwapRound, revealed, () => {
        const fIdx = fieldCounter++;
        state.currentTargetLineIndices[fIdx] = idx;
        return fIdx;
      }, useExtended ? (karaoke.wordTimings[idx] || null) : null);
      div.innerHTML = `${prefix}<span class="lyric-words">${lineBody}</span><div class="karaoke-line-bar"><div class="karaoke-line-bar-fill"></div></div>`;

      // Clicking on a line (not on a gap/swap field) jumps karaoke to that line
      div.addEventListener('click', (e) => {
        if (e.target.closest('[data-field-idx]')) return;
        if (karaoke.active) jumpKaraokeToLine(idx);
      });

      track.appendChild(div);
    });

    card.appendChild(track);

    // Bind host manual click-to-credit on every gap/swap field
    card.querySelectorAll('[data-field-idx]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const fIdx = parseInt(el.dataset.fieldIdx, 10);
        toggleFieldChecked(fIdx);
      });
    });

    if (karaoke.active && !revealed && !state.singStopped) {
      card.classList.add('karaoke-playing');
      updateKaraokeFrame();
    } else {
      card.classList.remove('karaoke-playing');
    }
  }

  function startRound3Attempt2() {
    if (!state.currentSong || state.currentRound !== 'round3') return;
    const teamIdx = state.singOrder[state.singTurnIdx];
    const team = state.teams[teamIdx];
    const song = state.currentSong;

    state.round3Attempt = 2;
    state.round3WaitingForP2 = false;
    state.singStopped = false;
    state.singRevealed = false;
    state.showFullRevealLyrics = false;
    state.matchedFieldIndices = new Set();
    state.sungFieldWords = {};
    lastSpokenTranscriptChunk = '';

    karaoke.liveActiveSlot = 2;
    karaoke.prevActiveSlot = 2;
    karaoke.lastSlotSwitchAtSec = -10;
    karaoke.lastOffsetY = null;

    $('sing-singer-role').textContent = `🔵 ПОПЫТКА 2 из 2 — ${team.p2} поёт ТУ ЖЕ песню с теми же пропусками!`;
    $('sing-instruction').textContent = `🔵 Попытка 2: ${team.p2} поёт с теми же пропусками! В конце засчитаем слова, где ОБА спели верно!`;
    $('sing-voice-text').textContent = `🎙️ Слушаем 🔵 ${team.p2} (Попытка 2)...`;
    const playBtnEl = $('btn-sing-play');
    if (playBtnEl) playBtnEl.textContent = `▶ ВКЛЮЧИТЬ МУЗЫКУ (🔵 ${team.p2})`;
    $('sing-autoplay-note')?.classList.add('hidden');
    $('sing-post-stop')?.classList.add('hidden');

    updateFieldMatchesCounter();
    renderSingLyrics(false);
    playSingMusic();
  }

  function playSingMusic() {
    if (!state.currentSong) return;
    if (state.singRevealed) return;
    if (state.currentRound === 'round3' && state.round3WaitingForP2) {
      startRound3Attempt2();
      return;
    }
    clearAutoPlay();
    state.singStopped = false;
    karaoke.startedWallTime = performance.now();
    karaoke.lastOffsetY = null;
    $('screen-sing')?.classList.add('is-singing-live');
    $('sing-vinyl').classList.add('playing');
    window.stageVibe?.setPlaying(true, state.currentSong);
    if (state.currentRound === 'round3') {
      const teamIdx = state.singOrder[state.singTurnIdx];
      const team = state.teams[teamIdx];
      const activeSlot = state.round3Attempt === 2 ? 2 : 1;
      const singerName = activeSlot === 2 ? team?.p2 : team?.p1;
      karaoke.liveActiveSlot = activeSlot;
      karaoke.prevActiveSlot = activeSlot;
      window.lobbyManager.broadcastStatus({
        phase: 'sing',
        activeTeamIdx: teamIdx,
        activeSlot,
        isSinging: true,
        round3CanSelfStart: false,
        round3Attempt: state.round3Attempt,
        text: `🎤 Тур 3 (Попытка ${state.round3Attempt} из 2): поёт ${singerName || ''}!`,
      });
    }
    const saved = getSavedKaraokeSync(state.currentSong.id);
    karaoke.timeOffset = (saved && isFinite(saved.offset)) ? saved.offset : 0;
    updateKaraokeSpeedLabel();

    // Auto-skip long instrumental intros (> 8s) so singers get a crisp 5s lead-in instead of waiting 20-50s!
    const timings = getActiveKaraokeTimings();
    const firstLineTime = timings && timings.length > 0 ? Number(timings[0].startTime || 0) : 0;
    const rawFirstAudioTime = firstLineTime - karaoke.timeOffset;
    const startAtSec = rawFirstAudioTime > 8.0 ? Math.max(0, rawFirstAudioTime - 5.0) : 0;
    karaoke.introSeekSec = startAtSec + karaoke.timeOffset;

    window.audioEngine.playSong(state.currentSong, {
      startAtSec,
      onSourceChange: (info) => {
        updateMusicSourcePill(info);
        updateKaraokeSpeedLabel();
      },
      onPlaying: () => {
        if (!state.singStopped && $('screen-sing').classList.contains('active')) {
          startKaraokeLoop();
          scheduleBotSingTurn();
        }
      },
      onEnd: () => {
        $('sing-vinyl').classList.remove('playing');
        window.stageVibe?.setPlaying(false);
        stopKaraokeLoop(true);
        const playedMs = performance.now() - (karaoke.startedWallTime || 0);
        if (playedMs > 5000 && !state.singStopped && $('screen-sing').classList.contains('active')) {
          stopSingMusic();
        }
      },
    });
  }

  function renderSingBloopers() {
    const box = $('sing-bloopers-box');
    if (box) box.classList.add('hidden');
  }

  function stopSingMusic() {
    if (state.singStopped) return;
    clearAutoPlay();
    clearBotTimers();
    stopKaraokeLoop(true);
    window.audioEngine.stop();
    $('screen-sing')?.classList.remove('is-singing-live');
    $('sing-vinyl').classList.remove('playing');
    window.stageVibe?.setPlaying(false);
    window.audioEngine.playSfx('buzz');
    state.singStopped = true;

    // Round 3 Attempt 1 finished -> save P1's words secretly & invite P2 without revealing answers!
    if (state.currentRound === 'round3' && state.round3Attempt === 1 && !state.round3WaitingForP2) {
      state.round3P1Hits = new Set(state.matchedFieldIndices);
      state.round3P1Words = { ...state.sungFieldWords };
      state.round3WaitingForP2 = true;
      state.singRevealed = false;
      const teamIdx = state.singOrder[state.singTurnIdx];
      const team = state.teams[teamIdx];
      const playBtnEl = $('btn-sing-play');
      if (playBtnEl) playBtnEl.textContent = `▶ ПОПЫТКА 2 (🔵 ${team.p2})`;
      $('sing-singer-role').textContent = `✅ Попытка 1 записана! Возвращайте 🔵 ${team.p2}`;
      $('sing-instruction').textContent = `🔵 Возвращайте ${team.p2}! Нажмите «▶ Попытка 2» (на телефоне 2-го игрока, у ведущего или на ТВ).`;
      $('sing-post-stop').classList.add('hidden');
      $('btn-sing-reveal').classList.add('hidden');
      renderSingLyrics(false);
      window.lobbyManager.broadcastStatus({
        phase: 'sing',
        activeTeamIdx: teamIdx,
        activeSlot: 2,
        isSinging: false,
        round3CanSelfStart: true,
        round3Attempt: 2,
        text: `✅ Попытка 1 записана! Возвращайте 🔵 ${team.p2} — жмите «▶ Включить музыку»!`,
      });
      return;
    }

    // Round 3 Attempt 2 finished -> compute BOTH-CORRECT intersection!
    if (state.currentRound === 'round3' && state.round3Attempt === 2) {
      state.round3P2Hits = new Set(state.matchedFieldIndices);
      state.round3P2Words = { ...state.sungFieldWords };
      const bothHits = new Set();
      state.currentTargetWords.forEach((_, idx) => {
        if (state.round3P1Hits.has(idx) && state.round3P2Hits.has(idx)) {
          bothHits.add(idx);
        }
      });
      state.matchedFieldIndices = bothHits;
      state.sungFieldWords = {};
    }

    state.singRevealed = true;
    state.showFullRevealLyrics = false;
    // Turn off singer's phone mic automatically on STOP
    window.lobbyManager.broadcastStatus({ isSinging: false, round3CanSelfStart: false });
    updateFieldMatchesCounter();
    // Immediately switch TV to the compact single-screen results summary (green ✅ / red ❌)
    renderSingLyrics(true);
    renderSingBloopers();
    $('btn-sing-reveal').classList.add('hidden');
    $('sing-post-stop').classList.remove('hidden');
  }

  function revealSingAnswer() {
    state.singRevealed = true;
    stopKaraokeLoop(true);
    renderSingLyrics(true);
    renderSingBloopers();
    $('btn-sing-reveal').classList.add('hidden');
    $('sing-post-stop').classList.remove('hidden');
    window.audioEngine.playSfx('tick');
  }

  function awardSingPoints(pts) {
    if (state.singAwarded) return;
    state.singAwarded = true;
    const teamIdx = state.singOrder[state.singTurnIdx];
    if (pts > 0) {
      addScore(teamIdx, pts);
      window.audioEngine.playSfx('correct');
    } else {
      window.audioEngine.playSfx('wrong');
    }
    window.stageVibe?.triggerAward(pts);

    if (!state.singRevealed) revealSingAnswer();
    $('sing-award-box').classList.add('hidden');
    $('btn-sing-reroll').disabled = true;

    const isLastTurn = state.singTurnIdx >= state.singOrder.length - 1;
    const nextBtn = $('btn-sing-next');
    if (isLastTurn) {
      const nextLabels = {
        round1: 'Перейти ко 2 туру (Замена слова) →',
        round2: 'Перейти к 3 туру (По очереди: совпадения) →',
        round3: 'Перейти к 4 туру (Песня для двоих) →',
        round4: 'К финалу и награждению! 👑',
      };
      nextBtn.textContent = nextLabels[state.currentRound] || 'Далее →';
    } else {
      const nextTeam = state.teams[state.singOrder[state.singTurnIdx + 1]];
      nextBtn.textContent = `Следующая пара: ${nextTeam.emoji} ${nextTeam.name} →`;
    }
    $('sing-next-row').classList.remove('hidden');
  }

  function nextSingTurn() {
    window.audioEngine.stop();
    if (state.singTurnIdx < state.singOrder.length - 1) {
      state.singTurnIdx++;
      showSongPickScreen();
    } else if (state.currentRound === 'round1') {
      showRoundIntro('round2');
    } else if (state.currentRound === 'round2') {
      showRoundIntro('round3');
    } else if (state.currentRound === 'round3') {
      showRoundIntro('round4');
    } else {
      showFinale();
    }
  }

  /* ================= FINALE & PODIUM ================= */
  function showFinale() {
    window.audioEngine.stop();
    clearSavedSession();
    state.currentRound = 'finale';
    setRoundBadge('👑 Награждение');
    showScreen('screen-finale');

    const sorted = [...state.teams].sort((a, b) => b.score - a.score);
    const topScore = sorted[0]?.score ?? 0;
    const winners = sorted.filter((t) => t.score === topScore);

    $('finale-winner-text').textContent = winners.length > 1
      ? `Новогодняя ничья! Победили: ${winners.map((w) => `${w.emoji} ${w.name}`).join(' и ')}!`
      : `Победители новогоднего «Меломана» — ${winners[0].emoji} ${winners[0].name}!`;

    const medals = ['🥇', '🥈', '🥉', '🎁'];
    const podium = $('podium-grid');
    podium.innerHTML = '';

    sorted.forEach((team, idx) => {
      const card = document.createElement('div');
      card.className = `podium-card ${idx === 0 ? 'place-1' : ''}`;
      card.innerHTML = `
        <div class="podium-medal">${medals[idx] || '⭐'}</div>
        <div class="podium-name">${team.emoji} ${escapeHtml(team.name)}</div>
        <div class="podium-score">${team.score}</div>
        <div class="podium-award">${FINALE_AWARDS[idx] || '🎉 Новогодние звёзды'}</div>
      `;
      podium.appendChild(card);
    });

    window.audioEngine.playSfx('fanfare');
    launchFireworksBurst(8);
  }

  /* ================= Soundbank / Custom MP3 Modal ================= */
  function renderSoundbank() {
    const list = $('soundbank-list');
    const hasRealServerSongs = Object.keys(localServer.songs || {}).length > 0;
    const rawAll = getAllSongsList();
    const seenIds = new Set();
    const all = rawAll.filter((s) => {
      if (!s || seenIds.has(s.id)) return false;
      if (hasRealServerSongs && !window.audioEngine.hasCustomTrack(s.id)) return false;
      seenIds.add(s.id);
      return true;
    });
    all.sort((a, b) => (a.artist || '').localeCompare(b.artist || '', 'ru') || (a.title || '').localeCompare(b.title || '', 'ru'));

    const sbBtn = $('btn-soundbank');
    if (sbBtn) sbBtn.textContent = `🎵 Песни (${all.length})`;

    list.innerHTML = '';

    all.forEach((song) => {
      const wrap = document.createElement('div');
      wrap.className = 'sb-item-wrap';

      const row = document.createElement('div');
      row.className = 'sb-item';
      const trackInfo = window.audioEngine.getCustomTrackInfo(song.id);
      const hasFile = Boolean(trackInfo && !trackInfo.isRemote);
      const hasUrl = Boolean(trackInfo && trackInfo.isRemote);

      const savedSync = getSavedKaraokeSync(song.id);
      const hasSavedSync = Boolean(savedSync?.items?.length);
      row.innerHTML = `
        <div class="sb-info">
          <div class="sb-title">${escapeHtml(song.title)}</div>
          <div class="sb-meta">${escapeHtml(song.artist)}${hasSavedSync ? ` • ${savedSync.items.length} строк` : ''}</div>
        </div>
        <div class="sb-actions">
          <button class="btn-secondary btn-sm sb-play-btn">▶ Тест</button>
          <button class="btn-ghost btn-sm sb-lyrics-btn" title="Открыть полный текст песни (пропуски, замены, оригинал)">📝 Текст</button>
          <button class="btn-ghost btn-sm sb-sync-btn ${hasSavedSync ? 'loaded' : ''}" title="Настроить точные таймкоды караоке (Tap-to-Sync)">
            ${hasSavedSync ? '✅ Синхро' : '🎯 Синхро'}
          </button>
          <label class="sb-file-label ${hasFile ? 'loaded' : ''}">
            ${hasFile ? '✅ MP3' : '📁 MP3'}
            <input type="file" accept="audio/*" class="sb-file-input" />
          </label>
          <button class="btn-danger btn-sm sb-del-btn" title="Удалить эту песню из базы">🗑</button>
        </div>
      `;

      const drawer = document.createElement('div');
      drawer.className = 'sb-lyrics-drawer hidden';

      const renderDrawerContent = (mode = 'gaps') => {
        const items = savedSync?.items?.length
          ? savedSync.items
          : (song.gapLines || []).map((t, i) => ({
              text: t,
              swapText: song.swapLines?.[i] || t,
              plainText: stripMarkup(t),
              part: i < Math.ceil((song.gapLines || []).length / 2) ? 1 : 2,
              section: 'verse',
            }));

        const linesHtml = items.map((it, idx) => {
          const pTag = it.part === 2 ? '🔵 ' : '🔴 ';
          let body = '';
          if (mode === 'plain') {
            body = escapeHtml(it.plainText || stripMarkup(it.text || ''));
          } else if (mode === 'swaps') {
            let src = it.swapText || it.text || '';
            if (!it.swapText && typeof window.convertGapLineToSwapLine === 'function') {
              src = window.convertGapLineToSwapLine(src, idx);
            }
            body = escapeHtml(src).replace(
              /\{\{([^|}]+)\|([^}]+)\}\}/g,
              '<span class="sandbox-bd-swap">$1</span> → <span class="sandbox-bd-right">$2</span>'
            );
          } else {
            body = escapeHtml(it.text || '').replace(
              /\{\{([^|}]+)\}\}/g,
              '<span class="sandbox-bd-gap">[$1]</span>'
            );
          }
          return `<div class="sb-lyrics-line ${it.section === 'chorus' ? 'chorus' : ''}">${pTag}${body}</div>`;
        }).join('');

        drawer.innerHTML = `
          <div class="sb-lyrics-tabs">
            <button type="button" class="sb-lyrics-tab ${mode === 'gaps' ? 'active' : ''}" data-lmode="gaps">🎤 Пропуски (Тур 1)</button>
            <button type="button" class="sb-lyrics-tab ${mode === 'swaps' ? 'active' : ''}" data-lmode="swaps">🤪 Замены (Тур 2)</button>
            <button type="button" class="sb-lyrics-tab ${mode === 'plain' ? 'active' : ''}" data-lmode="plain">📄 Оригинал</button>
          </div>
          <div class="sb-lyrics-lines">${linesHtml || '<div class="sb-lyrics-line">Текст пока не загружен</div>'}</div>
        `;
        drawer.querySelectorAll('.sb-lyrics-tab').forEach((tb) => {
          tb.addEventListener('click', () => renderDrawerContent(tb.dataset.lmode));
        });
      };

      const lyricsBtn = row.querySelector('.sb-lyrics-btn');
      lyricsBtn.addEventListener('click', () => {
        const willOpen = drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', !willOpen);
        lyricsBtn.classList.toggle('loaded', willOpen);
        if (willOpen && !drawer.innerHTML) {
          renderDrawerContent('gaps');
        }
      });

      const syncBtn = row.querySelector('.sb-sync-btn');
      syncBtn.addEventListener('click', () => {
        openSyncStudio(song);
      });

      const delBtn = row.querySelector('.sb-del-btn');
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Удалить трек «${song.artist} — ${song.title}» из базы?`)) return;
        delBtn.disabled = true;
        try {
          if (localServer.connected) {
            const res = await fetch(`/api/songs/${encodeURIComponent(song.id)}`, { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (data && typeof data.songsCount === 'number' && $('server-pill-text')) {
              $('server-pill-text').textContent = `Сервер + AI (${data.songsCount})`;
            }
          }
        } catch (_) {}
        delete localServer.songs[song.id];
        delete bundledKaraokeSyncs[song.id];
        delete savedKaraokeSyncs[song.id];
        state.customPoolIds.delete(song.id);
        state.usedSongIds.add(song.id);
        persistKaraokeSyncs();
        window.audioEngine.setRemoteTrackUrl(song.id, '');
        const idxPool = SONGS_POOL.findIndex((s) => s.id === song.id);
        if (idxPool !== -1) SONGS_POOL.splice(idxPool, 1);
        renderSoundbank();
        if (typeof window._refreshSandboxSelect === 'function') {
          window._refreshSandboxSelect();
        }
      });

      const playBtn = row.querySelector('.sb-play-btn');
      playBtn.addEventListener('click', () => {
        if (playBtn.dataset.playing === '1') {
          window.audioEngine.stop();
          playBtn.dataset.playing = '0';
          playBtn.textContent = '▶ Тест';
        } else {
          document.querySelectorAll('.sb-play-btn').forEach((b) => {
            b.dataset.playing = '0';
            b.textContent = '▶ Тест';
          });
          playBtn.dataset.playing = '1';
          playBtn.textContent = '⏹ Стоп';
          window.audioEngine.playSong(song, {
            onEnd: () => {
              playBtn.dataset.playing = '0';
              playBtn.textContent = '▶ Тест';
            },
          });
        }
      });

      const fileInput = row.querySelector('.sb-file-input');
      const label = row.querySelector('.sb-file-label');
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        window.audioEngine.setCustomTrack(song.id, file);
        label.classList.add('loaded');
        label.childNodes[0].textContent = '✅ MP3 загружен ';
      });

      wrap.appendChild(row);
      wrap.appendChild(drawer);
      list.appendChild(wrap);
    });
  }

  /* ================= Global & Button Events ================= */
  function bindGlobalEvents() {
    $('brand-home').addEventListener('click', () => {
      if (state.currentRound !== 'setup') {
        if (!confirm('Вернуться на экран настройки и начать новую игру?')) return;
      }
      window.audioEngine.stop();
      $('warmup-video').pause();
      state.currentRound = 'setup';
      setRoundBadge('Подготовка');
      window.lobbyManager.broadcastStatus({
        phase: 'lobby',
        buttonMode: 'know',
        text: 'Возврат в лобби — нажмите «ГОТОВ»!',
      });
      showScreen('screen-setup');
    });

    $('btn-rules').addEventListener('click', () => $('modal-rules').classList.remove('hidden'));
    $('btn-soundbank').addEventListener('click', () => {
      $('soundbank-spoiler-shield').classList.remove('hidden');
      $('soundbank-unlocked').classList.add('hidden');
      $('modal-soundbank').classList.remove('hidden');
    });
    $('btn-unlock-soundbank').addEventListener('click', () => {
      renderSoundbank();
      $('soundbank-spoiler-shield').classList.add('hidden');
      $('soundbank-unlocked').classList.remove('hidden');
    });

    // Setup screen: 1-Click MP3 Folder & Google Drive Pool Loader
    async function ingestAudioEntries(entries, statusEl) {
      if (!entries.length) {
        statusEl.textContent = 'Аудиофайлы (.mp3 / .wav / .m4a / .ogg) не найдены.';
        statusEl.classList.remove('hidden');
        return;
      }

      statusEl.classList.remove('hidden');
      let matchedExisting = 0;
      let createdNew = 0;
      let lyricsFound = 0;

      for (let i = 0; i < entries.length; i++) {
        const item = entries[i];
        statusEl.textContent = `🔍 Обрабатываем ${i + 1} из ${entries.length}: «${item.fileName}» (ищем текст)...`;

        // Try matching an existing song first (keeps handcrafted lyrics!)
        const existing = matchFilenameToSong(item.fileName, SONGS_POOL);
        if (existing) {
          if (item.file) window.audioEngine.setCustomTrack(existing.id, item.file);
          else if (item.url) {
            window.audioEngine.setRemoteTrackUrl(existing.id, item.url);
            saveRemoteUrlToStorage(existing.id, item.url);
          }
          state.customPoolIds.add(existing.id);
          matchedExisting++;
          continue;
        }

        // Brand new / unknown song -> parse filename & auto-fetch original lyrics!
        const parsed = parseMp3Filename(item.fileName);
        let plainLyrics = item.lyrics || '';
        if (!plainLyrics) {
          const fetched = await fetchOriginalLyrics(parsed.artist, parsed.title);
          if (fetched) {
            plainLyrics = fetched;
            lyricsFound++;
          }
        } else {
          lyricsFound++;
        }

        const { gapLines, swapLines } = buildTasksFromPlainLyrics(plainLyrics || parsed.title);
        const added = addCustomSongToPool(
          {
            title: parsed.title,
            artist: parsed.artist || 'Из моей папки',
            gapLines,
            swapLines,
          },
          item.url || ''
        );

        if (added) {
          if (item.file) window.audioEngine.setCustomTrack(added.id, item.file);
          state.customPoolIds.add(added.id);
          createdNew++;
        }
      }

      const totalLoaded = state.customPoolIds.size;
      if (totalLoaded >= 2) {
        $('chk-custom-pool-only').checked = true;
      }
      state.customPoolOnly = $('chk-custom-pool-only').checked;
      $('setup-pool-only-wrap').classList.remove('hidden');
      statusEl.textContent = `✅ Готово! Подключено ${totalLoaded} песен (совпало с базой: ${matchedExisting}, новых разобрано: ${createdNew}, текстов найдено: ${lyricsFound}).`;
      renderSoundbank();
      window.audioEngine.playSfx('correct');
    }

    $('chk-custom-pool-only').addEventListener('change', (e) => {
      state.customPoolOnly = e.target.checked;
    });

    async function ingestSidecarLrcFiles(allFiles) {
      const lrcFiles = allFiles.filter((f) => /\.lrc$/i.test(f.name));
      let lrcMatched = 0;
      for (const lrcFile of lrcFiles) {
        const song = matchFilenameToSong(lrcFile.name, SONGS_POOL);
        if (!song) continue;
        try {
          const text = await lrcFile.text();
          const items = buildSyncItemsFromLrcText(text, false);
          if (items && items.length >= 2) {
            saveSongKaraokeSync(song.id, { items, offset: 0 });
            lrcMatched++;
          }
        } catch (_) {}
      }
      return lrcMatched;
    }

    $('input-setup-mp3-folder').addEventListener('change', async (e) => {
      const allFiles = Array.from(e.target.files || []);
      const files = allFiles.filter((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f.name));
      const entries = files.map((file) => ({ fileName: file.name, file }));
      await ingestAudioEntries(entries, $('setup-pool-status'));
      const lrcMatched = await ingestSidecarLrcFiles(allFiles);
      if (lrcMatched > 0 && $('setup-pool-status')) {
        $('setup-pool-status').textContent += ` • Подхвачено .lrc таймкодов: ${lrcMatched}`;
      }
      e.target.value = '';
    });

    $('btn-open-gdrive-panel').addEventListener('click', () => {
      $('setup-gdrive-panel').classList.toggle('hidden');
    });

    $('btn-import-gdrive-json').addEventListener('click', async () => {
      const raw = $('setup-gdrive-json').value.trim();
      const statusEl = $('setup-pool-status');
      statusEl.classList.remove('hidden');
      if (!raw) {
        statusEl.textContent = 'Вставьте JSON-список из Google Apps Script!';
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error('Ожидается JSON-массив [...]');
        const entries = parsed
          .filter((x) => x && (x.fileName || x.title) && x.url)
          .map((x) => ({
            fileName: x.fileName || `${x.artist || ''} - ${x.title}`.trim(),
            url: x.url,
            lyrics: x.lyrics || '',
          }));
        await ingestAudioEntries(entries, statusEl);
      } catch (err) {
        statusEl.textContent = `❌ Ошибка JSON: ${err.message}`;
      }
    });

    $('btn-load-gdrive-api').addEventListener('click', async () => {
      const folderUrl = $('setup-gdrive-folder-url').value.trim();
      const apiKey = $('setup-gdrive-api-key').value.trim();
      const statusEl = $('setup-pool-status');
      statusEl.classList.remove('hidden');
      statusEl.textContent = '☁️ Загружаем список файлов из папки Google Диска...';
      try {
        const entries = await fetchGoogleDriveFolderFiles(folderUrl, apiKey);
        await ingestAudioEntries(entries, statusEl);
      } catch (err) {
        statusEl.textContent = `❌ ${err.message}`;
      }
    });

    // Batch MP3 + LRC Folder Upload (auto-match by filename!)
    $('input-mp3-folder').addEventListener('change', async (e) => {
      const allFiles = Array.from(e.target.files || []);
      const files = allFiles.filter((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f.name));
      let matched = 0;
      files.forEach((file) => {
        const song = matchFilenameToSong(file.name, SONGS_POOL);
        if (song) {
          window.audioEngine.setCustomTrack(song.id, file);
          matched++;
        }
      });
      const lrcMatched = await ingestSidecarLrcFiles(allFiles);
      const lrcNote = lrcMatched > 0 ? ` • Подхвачено .lrc: ${lrcMatched}` : '';
      $('sb-folder-status').textContent = files.length || lrcMatched
        ? `✅ Подхвачено ${matched} из ${files.length} аудиофайлов${lrcNote}!`
        : 'В выбранной папке не найдено MP3/WAV/LRC файлов.';
      renderSoundbank();
      e.target.value = '';
    });

    // Export / Import all saved karaoke syncs as JSON
    $('btn-export-sync-json').addEventListener('click', () => {
      const count = Object.keys(savedKaraokeSyncs).length;
      if (count === 0) {
        $('sb-folder-status').textContent = 'Пока нет сохранённых таймкодов для экспорта. Откройте «🎯 Синхро» у любой песни!';
        return;
      }
      const blob = new Blob([JSON.stringify(savedKaraokeSyncs, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'meloman-karaoke-sync.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('sb-folder-status').textContent = `💾 Экспортировано таймкодов песен: ${count}`;
    });

    $('input-import-sync-json').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== 'object') throw new Error('Неверный формат JSON');
        savedKaraokeSyncs = { ...savedKaraokeSyncs, ...parsed };
        persistKaraokeSyncs();
        renderSoundbank();
        $('sb-folder-status').textContent = `✅ Импортировано таймкодов песен: ${Object.keys(parsed).length}`;
        window.audioEngine.playSfx('correct');
      } catch (err) {
        $('sb-folder-status').textContent = `❌ Ошибка импорта JSON: ${err.message}`;
      }
      e.target.value = '';
    });

    // Bulk Google Drive Links Importer
    $('btn-toggle-bulk-gdrive').addEventListener('click', () => {
      $('sb-bulk-gdrive-form').classList.toggle('hidden');
    });

    $('btn-export-song-names').addEventListener('click', () => {
      const template = SONGS_POOL.map((s) => `${s.title} = `).join('\n');
      navigator.clipboard?.writeText(template).catch(() => {});
      $('sb-bulk-gdrive-text').value = template;
      $('sb-folder-status').textContent = '📄 Шаблон всех песен скопирован и вставлен в поле — просто допишите ссылки Google Диска после знака «=»!';
    });

    $('btn-apply-bulk-gdrive').addEventListener('click', () => {
      const lines = $('sb-bulk-gdrive-text').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let linked = 0;
      lines.forEach((line) => {
        const sepIdx = line.indexOf('=');
        if (sepIdx === -1) return;
        const namePart = line.slice(0, sepIdx).trim();
        const urlPart = line.slice(sepIdx + 1).trim();
        if (!namePart || !urlPart) return;

        const song = matchFilenameToSong(namePart, SONGS_POOL);
        if (song) {
          window.audioEngine.setRemoteTrackUrl(song.id, urlPart);
          saveRemoteUrlToStorage(song.id, urlPart);
          linked++;
        }
      });
      $('sb-folder-status').textContent = `✅ Подключено ссылок Google Диска: ${linked} из ${lines.length} строк!`;
      renderSoundbank();
    });

    // Add Custom Song on TV/PC
    $('btn-toggle-add-song').addEventListener('click', () => {
      $('sb-add-song-form').classList.toggle('hidden');
    });

    $('btn-tvsug-find-lyrics').addEventListener('click', async () => {
      const artist = $('tvsug-artist').value.trim();
      const title = $('tvsug-title').value.trim();
      if (!title) {
        $('tvsug-status').textContent = 'Введите название песни!';
        return;
      }
      $('tvsug-status').textContent = '🔍 Ищем оригинальный текст...';
      const found = await fetchOriginalLyrics(artist, title);
      if (found) {
        $('tvsug-lyrics').value = found;
        $('tvsug-status').textContent = '✅ Текст найден! Можно подправить 4 строчки и сохранить.';
      } else {
        $('tvsug-status').textContent = 'Не нашли автоматически — вставьте 4 строчки вручную!';
      }
    });

    $('btn-tvsug-save').addEventListener('click', () => {
      const artist = $('tvsug-artist').value.trim();
      const title = $('tvsug-title').value.trim();
      const rawUrl = $('tvsug-url').value.trim();
      const plainLyrics = $('tvsug-lyrics').value.trim();
      if (!title) {
        $('tvsug-status').textContent = 'Введите название песни!';
        return;
      }
      const { gapLines, swapLines } = buildTasksFromPlainLyrics(plainLyrics || title);
      addCustomSongToPool({ title, artist, gapLines, swapLines }, rawUrl);
      $('tvsug-artist').value = '';
      $('tvsug-title').value = '';
      $('tvsug-url').value = '';
      $('tvsug-lyrics').value = '';
      $('tvsug-status').textContent = `✅ Песня «${title}» добавлена в пул!`;
      renderSoundbank();
    });

    $('btn-toggle-snow').addEventListener('click', (e) => {
      state.snowEnabled = !state.snowEnabled;
      e.currentTarget.classList.toggle('muted', !state.snowEnabled);
      $('snow-canvas').style.display = state.snowEnabled ? 'block' : 'none';
    });

    $('btn-toggle-sfx').addEventListener('click', (e) => {
      window.audioEngine.sfxEnabled = !window.audioEngine.sfxEnabled;
      e.currentTarget.textContent = window.audioEngine.sfxEnabled ? '🔊' : '🔇';
      e.currentTarget.classList.toggle('muted', !window.audioEngine.sfxEnabled);
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.audioEngine.stop();
        $(btn.dataset.close).classList.add('hidden');
      });
    });

    // Round Intro controls
    $('btn-begin-round').addEventListener('click', () => {
      const r = state.pendingRound;
      if (r === 'warmup') startWarmup();
      else if (['round1', 'round2', 'round3', 'round4'].includes(r)) startSingRound(r);
    });

    $('btn-skip-round').addEventListener('click', () => {
      const r = state.pendingRound;
      if (r === 'warmup') showRoundIntro('round1');
      else if (r === 'round1') showRoundIntro('round2');
      else if (r === 'round2') showRoundIntro('round3');
      else if (r === 'round3') showRoundIntro('round4');
      else showFinale();
    });

    // Warmup format mode selector pills on Intro screen
    const modePickerEl = $('warmup-mode-picker');
    if (modePickerEl) {
      modePickerEl.addEventListener('click', (e) => {
        const pill = e.target.closest('.warmup-mode-pill');
        if (!pill || !pill.dataset.wmode) return;
        state.warmupMode = pill.dataset.wmode;
        modePickerEl.querySelectorAll('.warmup-mode-pill').forEach((b) => {
          b.classList.toggle('active', b === pill);
        });
        window.lobbyManager.broadcastStatus({ warmupMode: state.warmupMode });
      });
    }

    // Warmup controls
    $('btn-warmup-stop').addEventListener('click', stopWarmup);
    $('btn-warmup-play-hint').addEventListener('click', () => {
      clearAutoPlay();
      const riddle = state.warmupRiddles[state.warmupIndex];
      const song = getSongById(riddle.songId);
      if (song) window.audioEngine.playSong(song);
    });
    $('btn-warmup-hint').addEventListener('click', () => {
      const riddle = state.warmupRiddles[state.warmupIndex];
      $('warmup-hint-text').textContent = riddle.hint;
      $('warmup-hint-box').classList.remove('hidden');
    });
    const rerollWarmupBtn = $('btn-warmup-reroll');
    if (rerollWarmupBtn) {
      rerollWarmupBtn.addEventListener('click', () => {
        const usedIds = new Set(state.warmupRiddles.map((r) => r.id));
        const pool = shuffleArray(getActiveWarmupRiddles().map((r) => ({ ...r })));
        const fresh = pool.find((r) => !usedIds.has(r.id)) || pool[0];
        if (!fresh) return;
        state.warmupRiddles[state.warmupIndex] = fresh;
        loadWarmupRiddle();
      });
    }
    $('btn-warmup-reveal').addEventListener('click', revealWarmupAnswer);
    $('btn-warmup-correct').addEventListener('click', () => judgeWarmupAnswer(true));
    $('btn-warmup-wrong').addEventListener('click', () => judgeWarmupAnswer(false));
    $('btn-warmup-next').addEventListener('click', () => {
      window.audioEngine.stop();
      const allPlaced = state.warmupPlaced.length >= state.teams.length;
      if (!allPlaced && state.warmupIndex < state.warmupRiddles.length - 1) {
        state.warmupIndex++;
        loadWarmupRiddle();
      } else {
        showRoundIntro('round1');
      }
    });

    // Upload custom Image or Video for current Warmup Riddle
    $('input-warmup-media').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const isVideo = file.type.startsWith('video/');
      const riddle = state.warmupRiddles[state.warmupIndex];
      riddle.mediaType = isVideo ? 'video' : 'image';
      riddle.mediaSrc = url;
      const imgEl = $('warmup-image');
      const vidEl = $('warmup-video');
      const txtCard = $('warmup-text-card');
      if (txtCard) txtCard.classList.add('hidden');
      if (isVideo) {
        imgEl.classList.add('hidden');
        vidEl.classList.remove('hidden');
        vidEl.src = url;
      } else {
        vidEl.pause();
        vidEl.classList.add('hidden');
        imgEl.classList.remove('hidden');
        imgEl.src = url;
      }
      e.target.value = '';
    });

    /* ================= Song Test Sandbox (Direct Song & Round Tester) ================= */
    function populateSandboxSongSelect(selectedId = null) {
      const sel = $('sandbox-song-select');
      if (!sel) return;
      const seenIds = new Set();
      const seenKeys = new Set();
      const allSongs = [];
      const hasRealServerSongs = Object.keys(localServer.songs || {}).length > 0;
      const sourceList = hasRealServerSongs ? [...SONGS_POOL] : [...SONGS_POOL, ...TEST_SONGS_POOL];
      sourceList.forEach((s) => {
        if (!s || seenIds.has(s.id)) return;
        // When real MP3/AI-minus tracks are loaded from the server, hide old 4-line synth-only stubs (🎹)!
        if (hasRealServerSongs && !window.audioEngine.hasCustomTrack(s.id)) return;
        const k = `${s.artist || ''}${s.title || ''}`.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
        if (k && seenKeys.has(k)) return;
        seenIds.add(s.id);
        if (k) seenKeys.add(k);
        allSongs.push(s);
      });

      // Put songs with real MP3 tracks at the top so user can test them immediately!
      allSongs.sort((a, b) => {
        const ha = window.audioEngine.hasCustomTrack(a.id) ? 1 : 0;
        const hb = window.audioEngine.hasCustomTrack(b.id) ? 1 : 0;
        if (ha !== hb) return hb - ha;
        return a.title.localeCompare(b.title, 'ru');
      });

      sel.innerHTML = '';
      allSongs.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        const hasMp3 = window.audioEngine.hasCustomTrack(s.id);
        const hasSync = Boolean(getSavedKaraokeSync(s.id)?.items?.length);
        const prefix = hasMp3 ? (hasSync ? '📂✅ ' : '📂 ') : '🎹 ';
        opt.textContent = `${prefix}${s.artist} — ${s.title}`;
        sel.appendChild(opt);
      });

      if (selectedId && allSongs.some((s) => s.id === selectedId)) {
        sel.value = selectedId;
      } else if (allSongs.length > 0) {
        sel.value = allSongs[0].id;
      }
    }
    window._refreshSandboxSelect = populateSandboxSongSelect;

    function openSongSandbox(preferredSongId = null, preferredRound = 'round1') {
      clearAutoPlay();
      clearBotTimers();
      window.audioEngine.stop();
      stopKaraokeLoop(true);

      state.isSongSandbox = true;
      state.currentRound = preferredRound;
      if (state.teams.length === 0) {
        state.teams = [
          {
            id: 0,
            name: 'Тест-пара',
            emoji: '🎄',
            color: DEFAULT_PAIRS[0].color,
            key: '1',
            p1: 'Вы (Синий)',
            p2: 'Напарник (Красный)',
            score: 0,
          },
        ];
      }
      state.singOrder = [0];
      state.singTurnIdx = 0;

      populateSandboxSongSelect(preferredSongId);
      const sel = $('sandbox-song-select');
      const chosenId = preferredSongId || sel.value;
      const song = getSongById(chosenId) || SONGS_POOL[0];
      state.currentSong = song;
      if (sel && song) sel.value = song.id;

      $('sing-sandbox-bar').classList.remove('hidden');
      $('scoreboard-bar').classList.add('hidden');
      setRoundBadge('🎚️ Тест-сцена песен');

      document.querySelectorAll('[data-sandbox-round]').forEach((b) => {
        b.classList.toggle('active', b.dataset.sandboxRound === state.currentRound);
      });

      openSingStage(false);
    }

    $('btn-song-sandbox').addEventListener('click', () => openSongSandbox());
    $('btn-setup-sandbox').addEventListener('click', () => openSongSandbox());

    $('sandbox-song-select').addEventListener('change', (e) => {
      const song = getSongById(e.target.value);
      if (!song) return;
      state.currentSong = song;
      openSingStage(false);
    });

    document.querySelectorAll('[data-sandbox-round]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextRound = btn.dataset.sandboxRound;
        if (!nextRound) return;
        state.currentRound = nextRound;
        document.querySelectorAll('[data-sandbox-round]').forEach((b) => {
          b.classList.toggle('active', b.dataset.sandboxRound === nextRound);
        });
        openSingStage(false);
      });
    });

    $('btn-sandbox-breakdown').addEventListener('click', () => {
      const panel = $('sandbox-breakdown-panel');
      if (!panel) return;
      panel.classList.toggle('hidden');
      if (!panel.classList.contains('hidden')) renderSandboxBreakdown();
    });

    $('btn-sandbox-delete-song').addEventListener('click', async () => {
      const song = state.currentSong;
      if (!song) return;
      const ok = confirm(`Удалить трек «${song.artist} — ${song.title}» из базы локального сервера (включая AI-минус)?`);
      if (!ok) return;

      window.audioEngine.stop();
      stopKaraokeLoop(true);

      if (localServer.connected) {
        try {
          await fetch(`/api/songs/${encodeURIComponent(song.id)}`, { method: 'DELETE' });
          delete localServer.songs[song.id];
        } catch (_) {}
      }

      delete savedKaraokeSyncs[song.id];
      delete bundledKaraokeSyncs[song.id];
      persistKaraokeSyncs();
      window.audioEngine.customTracks.delete(song.id);

      const poolIdx = SONGS_POOL.findIndex((s) => s.id === song.id);
      if (poolIdx !== -1) SONGS_POOL.splice(poolIdx, 1);
      const testIdx = TEST_SONGS_POOL.findIndex((s) => s.id === song.id);
      if (testIdx !== -1) TEST_SONGS_POOL.splice(testIdx, 1);

      renderSoundbank();
      populateSandboxSongSelect(null);
      const sel = $('sandbox-song-select');
      const nextSong = (sel && getSongById(sel.value)) || SONGS_POOL[0];
      if (nextSong) {
        state.currentSong = nextSong;
        if (sel) sel.value = nextSong.id;
        openSingStage(false);
      }
      window.audioEngine.playSfx('tick');
      showTvBuzzToast('🗑 Трек удалён из базы', `${song.artist} — ${song.title}`);
    });

    $('btn-sandbox-exit').addEventListener('click', () => {
      clearAutoPlay();
      stopKaraokeLoop(true);
      window.audioEngine.stop();
      state.isSongSandbox = false;
      state.currentRound = 'setup';
      $('sing-sandbox-bar').classList.add('hidden');
      setRoundBadge('Подготовка');
      showScreen('screen-setup');
    });

    $('btn-spin-order-wheel').addEventListener('click', spinOrderWheel);
    $('btn-skip-warmup-wheel').addEventListener('click', () => {
      showRoundIntro('round1');
      setTimeout(() => spinOrderWheel(), 180);
    });

    // Song Pick & Performance Stage (Rounds 1-4) controls
    $('btn-pick-reshuffle').addEventListener('click', reshuffleUntakenRoundSongs);
    let tvLocalMicOn = false;
    function stopTvLocalMic() {
      tvLocalMicOn = false;
      window.voiceMic.stopAll();
      const b = $('btn-tv-local-mic');
      if (b) b.textContent = '🎙️ Микрофон ПК';
      const sb = $('btn-sandbox-mic');
      if (sb) sb.textContent = '🎙️ Тест микрофона (ПК)';
      const lv = $('sandbox-mic-level');
      if (lv) lv.style.width = '0%';
    }
    async function toggleTvLocalMic() {
      if (tvLocalMicOn) {
        stopTvLocalMic();
        return;
      }
      if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = '⏳ Запрашиваем разрешение на микрофон...';
      const lang = detectSongLang(karaoke.lines.length ? karaoke.lines : (state.currentSong?.gapLines || []));

      // Prefer local Whisper AI STT on our RTX 5070 server (works in EVERY browser without Google!)
      if (localServer.connected && localServer.sttReady) {
        lastSpokenTranscriptChunk = '';
        const ok = await window.voiceMic.startChunkedCapture({
          chunkMs: 2200,
          onLevel: (pct) => {
            const lv = $('sandbox-mic-level');
            if (lv) lv.style.width = `${pct}%`;
          },
          onChunk: async (blob, mime) => {
            if (!tvLocalMicOn || !$('screen-sing').classList.contains('active')) return;
            const kb = (blob.size / 1024).toFixed(1);
            if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `🤖 Отправлено ${kb} КБ в Whisper AI...`;
            const res = await transcribeAudioBlobOnServer(blob, mime, lang);
            if (res.error) {
              $('sing-voice-text').textContent = `❌ Ошибка Whisper: ${res.error}`;
              if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `❌ Ошибка Whisper: ${res.error}`;
              appendSandboxSttLog(`❌ Ошибка (${kb}КБ): ${res.error}`, 'stt-log-err');
            } else if (res.text) {
              processSpokenTranscriptOnTv('🤖 Whisper (ПК)', res.text, res.text);
            } else {
              if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `🤖 Whisper (${kb}КБ): тишина / неразборчиво`;
              appendSandboxSttLog(`… (${kb}КБ, ${mime}) → пусто (тишина/шум)`);
            }
          },
          onError: (err) => {
            $('sing-voice-text').textContent = `❌ ${err}`;
            if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `❌ ${err}`;
          },
        });
        if (!ok) return;
        tvLocalMicOn = true;
        $('btn-tv-local-mic').textContent = '🔴 Whisper слушает...';
        if ($('btn-sandbox-mic')) $('btn-sandbox-mic').textContent = '🔴 Стоп Whisper';
        if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `🤖 Whisper AI активен (${lang}) — говорите или пойте любое слово!`;
        return;
      }

      // Fallback to browser Web Speech API when no local server is running
      const streamRes = await window.voiceMic.startMicStream((pct) => {
        const lv = $('sandbox-mic-level');
        if (lv) lv.style.width = `${pct}%`;
      });
      if (!streamRes.ok) {
        $('sing-voice-text').textContent = `❌ ${streamRes.message}`;
        if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `❌ ${streamRes.message}`;
        return;
      }
      tvLocalMicOn = true;
      $('btn-tv-local-mic').textContent = '🔴 Слушаю ПК...';
      if ($('btn-sandbox-mic')) $('btn-sandbox-mic').textContent = '🔴 Стоп микрофона';

      if (!window.voiceMic.hasSpeechApi()) {
        const msg = '⚠️ Микрофон работает (индикатор уровня активен), но распознавание речи не поддерживается в этом браузере.';
        $('sing-voice-text').textContent = msg;
        if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = msg;
        return;
      }

      if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `🎙️ Микрофон подключён! Слушаю (${lang})... Проговорите или спойте целевое слово!`;
      window.voiceMic.startRecognition({
        lang,
        continuous: true,
        onStatus: (st) => {
          if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = st;
        },
        onTranscript: (primary, _isFinal, allAlts) => {
          if (!$('screen-sing').classList.contains('active')) {
            stopTvLocalMic();
            return;
          }
          processSpokenTranscriptOnTv('🎙️ ПК', primary, allAlts || primary);
        },
        onError: (err) => {
          $('sing-voice-text').textContent = `⚠️ ${err}`;
          if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = `⚠️ ${err}`;
        },
      });
    }
    $('btn-tv-local-mic').addEventListener('click', toggleTvLocalMic);
    $('btn-sandbox-mic').addEventListener('click', toggleTvLocalMic);

    const runSandboxPhraseTest = () => {
      const inp = $('sandbox-speech-input');
      const val = inp?.value.trim();
      if (!val) return;
      processSpokenTranscriptOnTv('⌨️ Тест', val, val);
      inp.value = '';
    };
    $('btn-sandbox-test-phrase').addEventListener('click', runSandboxPhraseTest);
    $('sandbox-speech-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSandboxPhraseTest();
      }
    });
    $('btn-sandbox-reset-hits').addEventListener('click', () => {
      state.matchedFieldIndices.clear();
      state.sungFieldWords = {};
      updateFieldMatchesCounter();
      renderSingLyrics(state.singRevealed);
      if ($('sandbox-diag-log')) $('sandbox-diag-log').textContent = '🔄 Пропуски сброшены — можно тестировать заново!';
    });

    $('btn-sing-play').addEventListener('click', playSingMusic);
    $('btn-sing-stop').addEventListener('click', () => {
      if (tvLocalMicOn) stopTvLocalMic();
      stopSingMusic();
    });
    $('btn-sing-reveal').addEventListener('click', revealSingAnswer);
    $('btn-sing-reroll').addEventListener('click', () => openSingStage(true));
    $('btn-sing-next').addEventListener('click', nextSingTurn);
    $('input-stage-mp3').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !state.currentSong) return;
      window.audioEngine.setCustomTrack(state.currentSong.id, file);
      if (localServer.connected) {
        uploadFileToLocalServer(state.currentSong, file, false);
      }
      renderSoundbank();
      const isSwap = state.currentRound === 'round2';
      prepareKaraokeForSong(state.currentSong, isSwap ? state.currentSong.swapLines : state.currentSong.gapLines);
      showTvBuzzToast('📂 Полный MP3 подключён!', `${file.name} — подбираем LRC по длительности трека...`);
      setTimeout(() => playSingMusic(), 600);
      e.target.value = '';
    });
    $('btn-server-make-minus').addEventListener('click', () => {
      if (state.currentSong) triggerServerAiMinus(state.currentSong);
    });
    $('btn-karaoke-sync-now').addEventListener('click', () => {
      anchorKaraokeToLineNow(0, true);
      window.audioEngine.playSfx('tick');
      showTvBuzzToast('🎯 Текст привязан!', 'Сдвиг запомнен для этой песни');
    });
    $('btn-open-sync-studio').addEventListener('click', () => {
      if (state.currentSong) openSyncStudio(state.currentSong);
    });
    $('btn-karaoke-prev').addEventListener('click', () => stepKaraokeLine(-1));
    $('btn-karaoke-next').addEventListener('click', () => stepKaraokeLine(1));
    $('btn-karaoke-slower').addEventListener('click', () => adjustKaraokeTempo(-1));
    $('btn-karaoke-faster').addEventListener('click', () => adjustKaraokeTempo(1));
    $('btn-roulette-reroll').addEventListener('click', () => {
      const teamIdx = state.singOrder[state.singTurnIdx];
      const team = state.teams[teamIdx];
      const lang = detectSongLang(state.currentSong?.gapLines || []);
      if (team) spinRound4Roulette(team, teamIdx, state.currentSong, lang);
    });

    // Finale controls
    $('btn-play-again').addEventListener('click', () => {
      window.audioEngine.stop();
      state.currentRound = 'setup';
      setRoundBadge('Подготовка');
      window.lobbyManager.broadcastStatus({
        phase: 'lobby',
        buttonMode: 'know',
        text: 'Новая игра! Нажмите «ГОТОВ» в лобби!',
      });
      showScreen('screen-setup');
    });
    $('btn-more-fireworks').addEventListener('click', () => {
      window.audioEngine.playSfx('bonus');
      launchFireworksBurst(7);
    });

    // Keyboard shortcuts: 1-4 for warmup buzzers, Space for Big STOP!
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.code === 'Space' || e.code === 'Enter') {
        if (!$('modal-sync-studio').classList.contains('hidden')) {
          e.preventDefault();
          handleSyncStudioTap();
          return;
        }
      }

      if (e.code === 'Space') {
        if ($('screen-warmup').classList.contains('active')) {
          e.preventDefault();
          stopWarmup();
        } else if ($('screen-sing').classList.contains('active')) {
          e.preventDefault();
          stopSingMusic();
        }
        return;
      }

      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= state.teams.length && state.currentRound === 'warmup') {
        handleWarmupBuzz(num - 1);
      }
    });

    window.addEventListener('resize', buildGarland);
  }

  /* ================= Tap-to-Sync Karaoke Studio ================= */
  const syncStudio = {
    song: null,
    items: [], // [{ text, plainText, section, startTime: number|null, endTime: number|null }]
    cursor: 0,
    rafId: null,
    isDraggingSeek: false,
  };

  function formatSecTenths(sec) {
    if (sec === null || sec === undefined || !isFinite(sec)) return '--:--.-';
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    const whole = Math.floor(r);
    const tenth = Math.floor((r - whole) * 10);
    return `${m}:${whole < 10 ? '0' : ''}${whole}.${tenth}`;
  }

  function stripMarkup(line) {
    return String(line || '')
      .replace(/\{\{[^|}]+\|([^}]+)\}\}/g, '$1')
      .replace(/\{\{([^}]+)\}\}/g, '$1');
  }

  function renderSyncStudioLines() {
    const list = $('sync-lines-list');
    if (!list) return;
    list.innerHTML = '';

    syncStudio.items.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'sync-line-row';
      if (it.startTime !== null) row.classList.add('sync-done');
      if (idx === syncStudio.cursor) row.classList.add('sync-current');

      const secTag = it.section === 'chorus'
        ? '<span class="sync-sec-tag chorus">Припев</span>'
        : '<span class="sync-sec-tag">Куплет</span>';
      const tsStr = it.startTime !== null ? formatSecTenths(it.startTime) : '—:—';

      row.innerHTML = `
        <span class="sync-ts-pill">${tsStr}</span>
        ${secTag}
        <span class="sync-line-text">${escapeHtml(stripMarkup(it.text))}</span>
      `;
      row.addEventListener('click', () => {
        syncStudio.cursor = idx;
        if (it.startTime !== null && window.audioEngine.currentHtmlAudio && isFinite(window.audioEngine.currentHtmlAudio.duration)) {
          window.audioEngine.currentHtmlAudio.currentTime = Math.max(0, it.startTime - 1.5);
        }
        renderSyncStudioLines();
      });
      list.appendChild(row);
    });

    const curRow = list.children[syncStudio.cursor];
    if (curRow) curRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    const tapBtn = $('btn-sync-tap');
    const badge = $('sync-status-badge');
    const doneCount = syncStudio.items.filter((x) => x.startTime !== null).length;
    if (syncStudio.cursor >= syncStudio.items.length) {
      if (tapBtn) tapBtn.textContent = '🏁 НАЖМИТЕ В КОНЦЕ ПРИПЕВА (Завершить)';
      if (badge) badge.textContent = `✅ Размечено строк: ${doneCount}/${syncStudio.items.length} — нажмите ещё раз в конце припева`;
    } else {
      const nextText = stripMarkup(syncStudio.items[syncStudio.cursor]?.text || '');
      const short = nextText.length > 42 ? nextText.slice(0, 42) + '…' : nextText;
      if (tapBtn) tapBtn.textContent = `👇 СТРОКА ${syncStudio.cursor + 1}: «${short}» (Пробел)`;
      if (badge) badge.textContent = `Размечено: ${doneCount} из ${syncStudio.items.length}`;
    }
  }

  function startSyncStudioClock() {
    if (syncStudio.rafId) cancelAnimationFrame(syncStudio.rafId);
    const loop = () => {
      if ($('modal-sync-studio').classList.contains('hidden')) {
        syncStudio.rafId = null;
        return;
      }
      const pb = window.audioEngine.getPlaybackTime();
      const readout = $('sync-time-readout');
      if (readout) readout.textContent = formatSecTenths(pb.current);
      const slider = $('sync-seek-range');
      if (slider && !syncStudio.isDraggingSeek && pb.duration > 0) {
        slider.value = String(Math.round((pb.current / pb.duration) * 1000));
      }
      syncStudio.rafId = requestAnimationFrame(loop);
    };
    syncStudio.rafId = requestAnimationFrame(loop);
  }

  function startSyncStudioPlayback() {
    if (!syncStudio.song) return;
    window.audioEngine.playSong(syncStudio.song, {
      startAtSec: 0,
      onSourceChange: (info) => {
        const badge = $('sync-status-badge');
        if (!badge) return;
        if (info.type === 'custom') badge.textContent = '📂 Играет ваш MP3 — жмите Пробел на начале каждой строки';
        else if (info.type === 'itunes' || info.type === 'deezer') badge.textContent = '🎵 Играет онлайн-трек — жмите Пробел на начале каждой строки';
        else if (info.type === 'synth') badge.textContent = '🎹 Играет синтезатор — прикрепите MP3 или включите онлайн-превью';
      },
    });
  }

  function handleSyncStudioTap() {
    if (!syncStudio.song || syncStudio.items.length === 0) return;
    if (!window.audioEngine.isPlaying) {
      startSyncStudioPlayback();
      return;
    }

    const pb = window.audioEngine.getPlaybackTime();
    const nowSec = Math.round(pb.current * 100) / 100;

    if (syncStudio.cursor < syncStudio.items.length) {
      const idx = syncStudio.cursor;
      syncStudio.items[idx].startTime = nowSec;
      if (idx > 0 && syncStudio.items[idx - 1].startTime !== null) {
        syncStudio.items[idx - 1].endTime = Math.max(syncStudio.items[idx - 1].startTime + 0.5, nowSec);
      }
      syncStudio.items[idx].endTime = nowSec + 4.0;
      syncStudio.cursor++;
      window.audioEngine.playSfx('tick');
    } else {
      // Final tap marks end of the last chorus line
      const last = syncStudio.items[syncStudio.items.length - 1];
      if (last && last.startTime !== null) {
        last.endTime = Math.max(last.startTime + 0.8, nowSec);
      }
      window.audioEngine.stop();
      window.audioEngine.playSfx('correct');
      $('sync-status-badge').textContent = '🎉 Готово! Нажмите «💾 Сохранить таймкоды»';
    }
    renderSyncStudioLines();
  }

  async function openSyncStudio(song) {
    if (!song) return;
    stopKaraokeLoop(true);
    window.audioEngine.stop();

    syncStudio.song = song;
    syncStudio.cursor = 0;

    $('sync-studio-title').textContent = `🎯 Синхронизация: ${song.title}`;
    $('sync-studio-sub').textContent = `${song.artist} • Запустите трек и жмите Пробел в момент начала каждой строки`;

    // Load existing items: saved sync -> currently loaded karaoke -> LRCLIB -> song.gapLines
    const saved = getSavedKaraokeSync(song.id);
    if (saved && Array.isArray(saved.items) && saved.items.length >= 2) {
      syncStudio.items = saved.items.map((it) => ({
        text: it.text,
        plainText: it.plainText || stripMarkup(it.text),
        section: it.section || 'verse',
        startTime: isFinite(it.startTime) ? it.startTime : null,
        endTime: isFinite(it.endTime) ? it.endTime : null,
      }));
    } else if (karaoke.songId === song.id && karaoke.lines.length >= 2) {
      syncStudio.items = karaoke.lines.map((line, i) => ({
        text: line,
        plainText: stripMarkup(line),
        section: karaoke.sections[i] || 'verse',
        startTime: karaoke.lrcTimings?.[i]?.startTime ?? null,
        endTime: karaoke.lrcTimings?.[i]?.endTime ?? null,
      }));
    } else {
      syncStudio.items = (song.gapLines || []).map((line) => ({
        text: line,
        plainText: stripMarkup(line),
        section: 'verse',
        startTime: null,
        endTime: null,
      }));
      // Try fetching full Verse 1 + Chorus from LRCLIB in background if not loaded yet
      if (typeof window.fetchKaraokeVerseAndChorus === 'function') {
        const songIdSnap = song.id;
        window.fetchKaraokeVerseAndChorus(song.artist, song.title, song.gapLines, false).then((res) => {
          if (!res?.items?.length || syncStudio.song?.id !== songIdSnap || syncStudio.cursor > 0) return;
          syncStudio.items = res.items.map((it) => ({
            text: it.text,
            plainText: stripMarkup(it.text),
            section: it.section || 'verse',
            startTime: res.hasLrcTimings ? it.startTime : null,
            endTime: res.hasLrcTimings ? it.endTime : null,
          }));
          renderSyncStudioLines();
        }).catch(() => {});
      }
    }

    renderSyncStudioLines();
    $('modal-sync-studio').classList.remove('hidden');
    startSyncStudioClock();
  }

  function initSyncStudio() {
    $('btn-sync-play').addEventListener('click', startSyncStudioPlayback);
    $('btn-sync-stop').addEventListener('click', () => window.audioEngine.stop());
    $('btn-sync-tap').addEventListener('click', handleSyncStudioTap);

    const slider = $('sync-seek-range');
    slider.addEventListener('pointerdown', () => { syncStudio.isDraggingSeek = true; });
    slider.addEventListener('pointerup', () => { syncStudio.isDraggingSeek = false; });
    slider.addEventListener('input', () => {
      window.audioEngine.seekToRatio(parseInt(slider.value, 10) / 1000);
    });

    $('input-sync-mp3').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file || !syncStudio.song) return;
      window.audioEngine.setCustomTrack(syncStudio.song.id, file);
      $('sync-status-badge').textContent = `✅ Прикреплён MP3: ${file.name}`;
      renderSoundbank();
      e.target.value = '';
    });

    $('input-sync-lrc').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !syncStudio.song) return;
      try {
        const text = await file.text();
        const items = buildSyncItemsFromLrcText(text, false);
        if (items && items.length >= 2) {
          syncStudio.items = items;
          syncStudio.cursor = items.length;
          renderSyncStudioLines();
          $('sync-status-badge').textContent = `✅ Загружено строк из .LRC: ${items.length}`;
          window.audioEngine.playSfx('correct');
        } else {
          $('sync-status-badge').textContent = '❌ Не удалось прочитать таймкоды из .lrc файла';
        }
      } catch (_) {}
      e.target.value = '';
    });

    $('btn-sync-undo').addEventListener('click', () => {
      if (syncStudio.cursor <= 0) return;
      syncStudio.cursor--;
      syncStudio.items[syncStudio.cursor].startTime = null;
      syncStudio.items[syncStudio.cursor].endTime = null;
      window.audioEngine.seekBy(-3);
      renderSyncStudioLines();
    });

    $('btn-sync-restart').addEventListener('click', () => {
      syncStudio.cursor = 0;
      syncStudio.items.forEach((it) => { it.startTime = null; it.endTime = null; });
      renderSyncStudioLines();
      startSyncStudioPlayback();
    });

    $('btn-sync-reset-saved').addEventListener('click', () => {
      if (!syncStudio.song) return;
      deleteSongKaraokeSync(syncStudio.song.id);
      syncStudio.cursor = 0;
      syncStudio.items.forEach((it) => { it.startTime = null; it.endTime = null; });
      renderSyncStudioLines();
      renderSoundbank();
      $('sync-status-badge').textContent = '🗑 Сохранённая синхронизация сброшена';
    });

    $('btn-sync-save').addEventListener('click', () => {
      if (!syncStudio.song) return;
      const stamped = syncStudio.items.filter((it) => it.startTime !== null);
      if (stamped.length < 2) {
        $('sync-status-badge').textContent = '⚠️ Разметьте хотя бы 2 строки (нажимайте Пробел под музыку)!';
        return;
      }
      // Ensure every stamped line has a sane endTime
      for (let i = 0; i < stamped.length; i++) {
        if (i + 1 < stamped.length) {
          stamped[i].endTime = Math.max(stamped[i].startTime + 0.5, stamped[i + 1].startTime);
        } else if (!stamped[i].endTime || stamped[i].endTime <= stamped[i].startTime) {
          stamped[i].endTime = stamped[i].startTime + 4.0;
        }
      }
      saveSongKaraokeSync(syncStudio.song.id, { items: stamped, offset: 0 });
      window.audioEngine.stop();
      $('modal-sync-studio').classList.add('hidden');
      renderSoundbank();
      window.audioEngine.playSfx('bonus');
      showTvBuzzToast('💾 Таймкоды сохранены!', `«${syncStudio.song.title}» — размечено строк: ${stamped.length}`);

      // Immediately refresh active sing stage if this is the current song!
      if ($('screen-sing').classList.contains('active') && state.currentSong?.id === syncStudio.song.id) {
        const isSwap = state.currentRound === 'round2';
        prepareKaraokeForSong(state.currentSong, isSwap ? state.currentSong.swapLines : state.currentSong.gapLines);
      }
    });
  }

  /* ================= Audio Visualizer ================= */
  function initVisualizer() {
    const canvas = $('visualizer-canvas');
    const ctx = canvas.getContext('2d');
    const bars = 30;

    function draw() {
      requestAnimationFrame(draw);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const data = window.audioEngine.getFrequencyData();
      const barW = (canvas.width - 24) / bars;
      let hasSignal = false;
      if (data && window.audioEngine.isPlaying) {
        for (let k = 0; k < data.length; k++) {
          if (data[k] > 3) { hasSignal = true; break; }
        }
      }

      const tNow = Date.now() * 0.001;
      let energySum = 0;
      for (let i = 0; i < bars; i++) {
        let val = 0.08;
        if (hasSignal) {
          const idx = Math.floor((i / bars) * (data.length * 0.75));
          val = Math.max(0.08, data[idx] / 255);
        } else if (window.audioEngine.isPlaying) {
          // Animated beat-synced visualizer for remote real music (iTunes / Deezer / Google Drive)
          const wave = Math.sin(tNow * 6.5 + i * 0.55) * 0.25 + Math.cos(tNow * 11.2 - i * 0.35) * 0.18;
          const centerBoost = 1 - Math.abs((i - bars / 2) / (bars / 2)) * 0.45;
          val = Math.max(0.12, Math.min(0.95, (0.42 + wave) * centerBoost));
        } else {
          val = 0.08 + 0.05 * Math.sin(tNow * 3 + i * 0.45);
        }
        if (i < 10) energySum += val;

        const h = val * (canvas.height - 16);
        const x = 12 + i * barW;
        const y = canvas.height - 8 - h;

        const palette = window.stageVibe?.getVisualizerPalette
          ? window.stageVibe.getVisualizerPalette()
          : ['#ffe6a3', '#f6d07a', '#e63946'];
        const grad = ctx.createLinearGradient(0, y, 0, canvas.height);
        grad.addColorStop(0, palette[0]);
        grad.addColorStop(0.55, palette[1]);
        grad.addColorStop(1, palette[2]);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x + 2, y, Math.max(4, barW - 5), h, 4);
        ctx.fill();
      }

      if (window.stageVibe) {
        const bassEnergy = window.audioEngine.isPlaying ? Math.min(1, (energySum / 10) * 1.15) : 0;
        window.stageVibe.updateAudioEnergy(bassEnergy);
      }
    }
    draw();
  }

  /* ================= Snowfall Canvas (Low-CPU 30fps Batched) ================= */
  function initSnow() {
    const canvas = $('snow-canvas');
    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ALPHA_BUCKETS = [0.28, 0.48, 0.72];
    let flakes = [];
    let lastFrame = 0;

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = window.innerWidth < 768 ? 26 : 52;
      flakes = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2.2 + 0.9,
        vy: Math.random() * 1.1 + 0.45,
        vx: (Math.random() - 0.5) * 0.5,
        bucket: idx % ALPHA_BUCKETS.length,
      }));
    }

    resize();
    window.addEventListener('resize', resize);

    function loop(now) {
      requestAnimationFrame(loop);
      if (reducedMotion || document.hidden || !state.snowEnabled) return;
      if (now - lastFrame < 32) return; // ~30fps cap for crisp, lag-free snow
      lastFrame = now;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let b = 0; b < ALPHA_BUCKETS.length; b++) {
        ctx.beginPath();
        ctx.fillStyle = `rgba(235, 248, 255, ${ALPHA_BUCKETS[b]})`;
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          if (f.bucket !== b) continue;
          f.y += f.vy;
          f.x += f.vx + Math.sin(f.y * 0.01) * 0.25;
          if (f.y > canvas.height + 5) {
            f.y = -5;
            f.x = Math.random() * canvas.width;
          }
          if (f.x > canvas.width + 5) f.x = -5;
          if (f.x < -5) f.x = canvas.width + 5;

          ctx.moveTo(f.x + f.r, f.y);
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
    requestAnimationFrame(loop);
  }

  /* ================= Fireworks Canvas (On-Demand rAF) ================= */
  let fwParticles = [];
  let fwRafId = null;
  let fwCtx = null;
  let fwCanvas = null;

  function ensureFireworksLoop() {
    if (fwRafId || !fwCtx || !fwCanvas) return;
    function loop() {
      if (fwParticles.length === 0) {
        fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
        fwRafId = null;
        return;
      }
      fwRafId = requestAnimationFrame(loop);
      fwCtx.clearRect(0, 0, fwCanvas.width, fwCanvas.height);
      fwParticles = fwParticles.filter((p) => p.alpha > 0.02);
      for (let i = 0; i < fwParticles.length; i++) {
        const p = fwParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045;
        p.alpha *= 0.972;

        fwCtx.beginPath();
        fwCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        fwCtx.fillStyle = p.color;
        fwCtx.globalAlpha = p.alpha;
        fwCtx.fill();
      }
      fwCtx.globalAlpha = 1;
    }
    fwRafId = requestAnimationFrame(loop);
  }

  function initFireworks() {
    fwCanvas = $('fireworks-canvas');
    fwCtx = fwCanvas.getContext('2d');

    function resize() {
      fwCanvas.width = window.innerWidth;
      fwCanvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);
  }

  function launchFireworksBurst(count = 5) {
    const colors = ['#ffe6a3', '#ff5c77', '#4cc9f0', '#52e5a8', '#f6d07a', '#c77dff'];
    for (let b = 0; b < count; b++) {
      setTimeout(() => {
        const cx = window.innerWidth * (0.18 + Math.random() * 0.64);
        const cy = window.innerHeight * (0.15 + Math.random() * 0.42);
        const color = colors[Math.floor(Math.random() * colors.length)];
        for (let i = 0; i < 42; i++) {
          const angle = (Math.PI * 2 * i) / 42 + Math.random() * 0.15;
          const speed = 1.8 + Math.random() * 4.2;
          fwParticles.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 2 + Math.random() * 2,
            color,
            alpha: 1,
          });
        }
        ensureFireworksLoop();
      }, b * 360);
    }
  }

  /* ================= TV LOBBY + MOBILE PHONE CONTROLLER ================= */
  function getSetupTeamsPreview() {
    if (state.teams.length > 0 && state.currentRound !== 'setup') {
      return state.teams.map((t) => ({ name: t.name, emoji: t.emoji, color: t.color }));
    }
    const cards = document.querySelectorAll('#pairs-setup-grid .pair-input-card');
    return Array.from(cards).map((card, i) => {
      const def = DEFAULT_PAIRS[i];
      return {
        name: card.querySelector('.pair-name-input')?.value.trim() || def.name,
        emoji: card.querySelector('.pair-emoji-pick')?.textContent || def.emoji,
        color: def.color,
      };
    });
  }

  let mobileSelectedSlot = 1; // 1 = Blue, 2 = Red
  let mobileButtonMode = 'know'; // 'know' | 'stop'
  let prevAllReady = false;

  function applyMobileButtonMode(mode) {
    mobileButtonMode = mode === 'stop' ? 'stop' : 'know';
    const btn = $('btn-mobile-stop');
    const icon = $('mobile-giant-icon');
    const text = $('mobile-giant-text');
    const sub = $('mobile-giant-sub');

    if (mobileButtonMode === 'know') {
      btn.classList.add('mode-know');
      icon.textContent = '🙋';
      text.textContent = 'Я ЗНАЮ!';
      sub.textContent = 'Нажми, чтобы ответить первым';
    } else {
      btn.classList.remove('mode-know');
      icon.textContent = '⏹';
      text.textContent = 'СТОП!';
      sub.textContent = 'Нажми, чтобы остановить';
    }
  }

  function initLobbyAndMobile() {
    const lobby = window.lobbyManager;
    lobby.getHostTeams = getSetupTeamsPreview;

    // Live sync of team name & Blue/Red player names edited from phones!
    lobby.onRemoteTeamRename = (teamIdx, slot, playerName, teamName) => {
      const cards = document.querySelectorAll('#pairs-setup-grid .pair-input-card');
      const card = cards[teamIdx];
      if (!card) return;
      if (teamName) {
        const tnInp = card.querySelector('.pair-name-input');
        if (tnInp) tnInp.value = teamName;
      }
      if (playerName) {
        const mInp = card.querySelector(slot === 2 ? '.member-2-input' : '.member-1-input');
        if (mInp) mInp.value = playerName;
      }
    };

    lobby.onPlayersChanged = (players, totalConnections) => {
      const teams = getSetupTeamsPreview();
      const readyCount = players.filter((p) => p.isReady).length;
      const allReady = players.length > 0 && readyCount === players.length;

      const countText = `Подключено игроков: ${players.length}${totalConnections > players.length ? ` (выбирают пару: ${totalConnections - players.length})` : ''}`;
      $('lobby-players-count').textContent = countText;
      $('modal-players-summary').textContent = countText;
      $('room-pill-text').textContent = `Код: ${lobby.roomCode} (${players.length})`;

      const banner = $('lobby-ready-banner');
      if (players.length === 0) {
        banner.classList.remove('all-ready');
        banner.textContent = '⏳ Ждём подключения игроков с телефонов...';
      } else if (allReady) {
        banner.classList.add('all-ready');
        banner.textContent = `🎉 ВСЕ ГОТОВЫ (${readyCount} из ${players.length})! Можно начинать игру!`;
        if (!prevAllReady) window.audioEngine.playSfx('correct');
      } else {
        banner.classList.remove('all-ready');
        banner.textContent = `⏳ Ждём готовности всех игроков: готовы ${readyCount} из ${players.length}`;
      }
      prevAllReady = allReady;

      const clearBotsBtn = $('btn-clear-bots');
      if (clearBotsBtn) {
        clearBotsBtn.classList.toggle('hidden', !lobby.hasBots());
      }

      const list = $('lobby-players-list');
      list.innerHTML = '';
      players.forEach((p) => {
        const team = teams[p.teamIdx];
        if (!team) return;
        const slotDot = p.slot === 2 ? '🔵' : '🔴';
        const readyMark = p.isReady ? '✅' : '⏳';
        const micMark = p.micOk ? ' 🎙️' : '';
        const chip = document.createElement('span');
        chip.className = 'player-chip';
        chip.style.setProperty('--team-color', p.slot === 2 ? '#38bdf8' : '#fb7185');
        const namePart = p.playerName || (p.slot === 2 ? 'Игрок 2' : 'Игрок 1');
        chip.textContent = `${readyMark} ${slotDot} ${namePart}${micMark} • ${team.emoji} ${team.name}`;
        list.appendChild(chip);
      });
    };

    function isSenderSlotAllowedToSing(teamIdx, slot) {
      if (state.singStopped || state.singRevealed) return false;
      const curTeamIdx = state.singOrder[state.singTurnIdx];
      if (curTeamIdx !== undefined && teamIdx !== undefined && teamIdx !== curTeamIdx) return false;
      const allowed = karaoke.active
        ? karaoke.liveActiveSlot
        : (lobby.currentSingMeta?.activeSlot ?? 0);
      if (allowed === 0 || slot === allowed) return true;
      // Allow up to 2.0s grace tail after handoff so Player 1's final syllable from Part 1 isn't dropped
      if (karaoke.active && slot === karaoke.prevActiveSlot && (getKaraokeClockSec() - (karaoke.lastSlotSwitchAtSec || -10)) <= 2.0) {
        return true;
      }
      return false;
    }

    lobby.onRemoteSpeech = (teamIdx, slot, playerName, text) => {
      if (!$('screen-sing').classList.contains('active') || !text) return;
      if (!isSenderSlotAllowedToSing(teamIdx, slot)) return;
      const slotIcon = slot === 2 ? '🔵' : '🔴';
      const who = playerName ? `${slotIcon} ${playerName}` : slotIcon;
      processSpokenTranscriptOnTv(who, text, text);
    };

    // Receive short audio chunks from player phones over MQTT and transcribe via local Whisper AI!
    lobby.onRemoteAudioChunk = async (teamIdx, slot, playerName, b64, mime, lang) => {
      if (!$('screen-sing').classList.contains('active') || !b64 || !localServer.connected || !localServer.sttReady) return;
      if (!isSenderSlotAllowedToSing(teamIdx, slot)) return;
      const slotIcon = slot === 2 ? '🔵' : '🔴';
      const who = playerName ? `${slotIcon} ${playerName}` : slotIcon;
      try {
        const binStr = atob(b64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const blob = new Blob([bytes], { type: mime || 'audio/webm' });
        const kb = (bytes.length / 1024).toFixed(1);
        $('sing-voice-bar').classList.remove('hidden');
        $('sing-voice-text').textContent = `📡 ${who} (${kb} КБ) → Whisper распознаёт...`;
        const res = await transcribeAudioBlobOnServer(blob, mime, lang);
        if (!$('screen-sing').classList.contains('active')) return;
        if (res.text) {
          processSpokenTranscriptOnTv(`🤖 ${who}`, res.text, res.text);
        } else if (res.error) {
          $('sing-voice-text').textContent = `⚠️ ${who}: ошибка STT (${res.error})`;
        } else {
          $('sing-voice-text').textContent = `🎙️ ${who} (${kb} КБ): тишина / не разобрано`;
        }
      } catch (err) {
        $('sing-voice-text').textContent = `⚠️ ${who}: ошибка декодирования (${err.message || err})`;
      }
    };

    // Receive custom song proposed from any player's phone!
    lobby.onRemoteAddSong = (songData, playerName) => {
      const added = addCustomSongToPool(songData, songData.rawUrl || '');
      if (added) {
        window.audioEngine.playSfx('bonus');
        showTvBuzzToast(
          `🎵 Добавлена песня «${added.title}»!`,
          playerName ? `Предложил(а) с телефона: ${playerName}` : 'Предложена с телефона игрока'
        );
      }
    };

    lobby.onRemoteAction = (teamIdx, slot, playerName, actionType) => {
      const teams = state.teams.length ? state.teams : getSetupTeamsPreview();
      const team = teams[teamIdx];
      const teamLabel = team ? `${team.emoji} ${team.name}` : 'Пара';
      const slotIcon = slot === 2 ? '🔵' : '🔴';
      const slotName = slot === 2 ? 'Синий (Игрок 2)' : 'Красный (Игрок 1)';
      const who = playerName ? `${slotIcon} ${playerName}` : `${slotIcon} ${slotName}`;
      const verb = actionType === 'know' ? '🙋 Я ЗНАЮ!' : '⏹ СТОП!';

      showTvBuzzToast(`${verb} — ${teamLabel}`, `Нажал(а): ${who}`);

      if ($('screen-warmup').classList.contains('active') && teamIdx !== null && teamIdx < state.teams.length) {
        handleWarmupBuzz(teamIdx);
        lobby.broadcastStatus({ text: `🙋 Отвечает: ${who} (${teamLabel})!` });
      } else if ($('screen-sing').classList.contains('active')) {
        const curSingTeam = state.singOrder[state.singTurnIdx];
        if (teamIdx !== null && curSingTeam !== undefined && teamIdx !== curSingTeam) {
          return; // Ignore accidental STOP from spectators!
        }
        stopSingMusic();
        lobby.broadcastStatus({ text: `⏹ Остановил(а): ${who} (${teamLabel})!` });
      } else {
        window.audioEngine.playSfx('buzz');
        lobby.broadcastStatus({ text: `${verb} от ${who} (${teamLabel})` });
      }
    };

    // Live Exploding Jury / Spectator Reactions on TV!
    let lastTvReactSfxTs = 0;
    lobby.onRemoteReaction = (ev) => {
      if (!ev || !ev.text) return;
      const slotIcon = ev.slot === 2 ? '🔵' : '🔴';
      const author = ev.playerName ? `${slotIcon} ${ev.playerName}` : '';
      window.stageVibe?.spawnTvReaction(ev.text, author, ev.tone || 'pink');
      const now = Date.now();
      if (now - lastTvReactSfxTs > 350 && window.audioEngine?.playSfx) {
        lastTvReactSfxTs = now;
        window.audioEngine.playSfx('tick');
      }
    };

    // Receive Host-Player Remote Control commands from phone!
    lobby.onRemoteHostCmd = (cmd, payload) => {
      if (cmd === 'start-game') {
        if ($('screen-setup').classList.contains('active') && window._launchGame) window._launchGame(false, true);
      } else if (cmd === 'start-test') {
        if ($('screen-setup').classList.contains('active') && window._launchGame) window._launchGame(true, true);
      } else if (cmd === 'set-pair-count') {
        if ($('screen-setup').classList.contains('active') && window._applyPairCount) {
          window._applyPairCount(payload.count);
          window.audioEngine.playSfx('tick');
        }
      } else if (cmd === 'set-lang-mode') {
        if ($('screen-setup').classList.contains('active') && window._applyLangMode) {
          window._applyLangMode(payload.lang);
          window.audioEngine.playSfx('tick');
        }
      } else if (cmd === 'pick-song') {
        if ($('screen-song-pick').classList.contains('active')) {
          const idx = parseInt(payload.idx, 10);
          const item = state.roundSongs[idx];
          if (item && item.takenBy === null) {
            const curTeamIdx = state.singOrder[state.singTurnIdx];
            window.audioEngine.playSfx('tick');
            item.takenBy = curTeamIdx;
            state.currentSong = item.song;
            openSingStage();
          }
        }
      } else if (cmd === 'begin-round') {
        if ($('screen-round-intro').classList.contains('active')) $('btn-begin-round').click();
      } else if (cmd === 'set-warmup-mode') {
        if (payload?.mode) {
          state.warmupMode = String(payload.mode);
          const picker = $('warmup-mode-picker');
          if (picker) {
            picker.querySelectorAll('.warmup-mode-pill').forEach((b) => {
              b.classList.toggle('active', b.dataset.wmode === state.warmupMode);
            });
          }
          window.audioEngine.playSfx('tick');
          window.lobbyManager.broadcastStatus({ warmupMode: state.warmupMode });
        }
      } else if (cmd === 'skip-warmup-wheel') {
        if ($('screen-round-intro').classList.contains('active')) $('btn-skip-warmup-wheel').click();
      } else if (cmd === 'spin-wheel') {
        if ($('screen-round-intro').classList.contains('active')) $('btn-spin-order-wheel').click();
      } else if (cmd === 'skip-round') {
        if ($('screen-round-intro').classList.contains('active')) $('btn-skip-round').click();
      } else if (cmd === 'warmup-hint') {
        if ($('screen-warmup').classList.contains('active')) $('btn-warmup-hint').click();
      } else if (cmd === 'warmup-reroll') {
        if ($('screen-warmup').classList.contains('active')) $('btn-warmup-reroll').click();
      } else if (cmd === 'set-cat-mode') {
        if (payload?.mode && window.stageVibe) window.stageVibe.setMode(String(payload.mode), true);
      } else if (cmd === 'play-music') {
        if ($('screen-warmup').classList.contains('active')) $('btn-warmup-play-hint').click();
        else if ($('screen-sing').classList.contains('active')) playSingMusic();
      } else if (cmd === 'self-play') {
        if ($('screen-sing').classList.contains('active') && (state.round3WaitingForP2 || !window.audioEngine.isPlaying)) {
          playSingMusic();
        }
      } else if (cmd === 'stop') {
        if ($('screen-warmup').classList.contains('active')) stopWarmup();
        else if ($('screen-sing').classList.contains('active')) stopSingMusic();
      } else if (cmd === 'restart-song') {
        if ($('screen-sing').classList.contains('active') && state.currentSong) {
          showTvBuzzToast('🔄 Перезапуск песни!', `Начинаем «${state.currentSong.title}» сначала!`);
          openSingStage(false);
        }
      } else if (cmd === 'seek') {
        window.audioEngine.seekBy(Number(payload.delta) || 0);
      } else if (cmd === 'reveal') {
        if ($('screen-warmup').classList.contains('active')) revealWarmupAnswer();
        else if ($('screen-sing').classList.contains('active')) revealSingAnswer();
      } else if (cmd === 'judge-yes') {
        if ($('screen-warmup').classList.contains('active')) judgeWarmupAnswer(true);
      } else if (cmd === 'judge-no') {
        if ($('screen-warmup').classList.contains('active')) judgeWarmupAnswer(false);
      } else if (cmd === 'toggle-field') {
        if ($('screen-sing').classList.contains('active')) {
          const fIdx = Number(payload.idx);
          if (Number.isInteger(fIdx)) toggleFieldChecked(fIdx);
        }
      } else if (cmd === 'award-auto') {
        if ($('screen-sing').classList.contains('active')) {
          awardSingPoints(calculateWordScore());
        }
      } else if (cmd === 'field-add') {
        if ($('screen-sing').classList.contains('active')) {
          const nextIdx = state.currentTargetWords.findIndex((_, i) => !state.matchedFieldIndices.has(i));
          if (nextIdx !== -1) toggleFieldChecked(nextIdx);
        }
      } else if (cmd === 'field-remove') {
        if ($('screen-sing').classList.contains('active') && state.matchedFieldIndices.size > 0) {
          const last = [...state.matchedFieldIndices].pop();
          toggleFieldChecked(last);
        }
      } else if (cmd === 'award') {
        if ($('screen-sing').classList.contains('active')) awardSingPoints(Number(payload.pts) || 0);
      } else if (cmd === 'reroll') {
        if ($('screen-song-pick').classList.contains('active')) reshuffleUntakenRoundSongs();
        else if ($('screen-sing').classList.contains('active')) openSingStage(true);
      } else if (cmd === 'next') {
        if ($('screen-warmup').classList.contains('active') && !$('btn-warmup-next').classList.contains('hidden')) {
          $('btn-warmup-next').click();
        } else if ($('screen-sing').classList.contains('active') && !$('sing-next-row').classList.contains('hidden')) {
          $('btn-sing-next').click();
        } else if ($('screen-round-intro').classList.contains('active')) {
          $('btn-begin-round').click();
        }
      }
    };

    /* ================= Solo + Bots Test Lobby & AI Automation ================= */
    let botTimers = [];

    function clearBotTimers() {
      botTimers.forEach((id) => clearTimeout(id));
      botTimers = [];
    }
    window._clearBotTimers = clearBotTimers;

    function addBotTimer(fn, ms) {
      const id = setTimeout(fn, ms);
      botTimers.push(id);
      return id;
    }

    function getLocalHumanName() {
      const firstCard = document.querySelector('#pairs-setup-grid .pair-input-card');
      const val = firstCard?.querySelector('.member-1-input')?.value.trim();
      return val && !val.startsWith('🤖') ? val : 'Вы';
    }

    function openBotLobby() {
      const errEl = $('lobby-error-msg');
      errEl.classList.add('hidden');

      // If lobby is already open as host, just fill bots immediately!
      if (lobby.mode === 'host' && lobby.roomCode) {
        lobby.addBotPlayers(state.pairCount, getLocalHumanName());
        window.audioEngine.playSfx('bonus');
        showTvBuzzToast('🤖 Боты добавлены в лобби!', 'Вы в Паре 1 (Синий) — можно нажимать «Начать» или подключить 1 свой телефон по QR');
        return;
      }

      const botBtn = $('btn-bot-lobby');
      botBtn.disabled = true;
      botBtn.textContent = '⏳ Запускаем тест-лобби...';
      prevAllReady = false;

      const getPhoneShareBaseUrl = () => {
        const h = window.location.hostname || '';
        const isLocal = h === 'localhost' || h === '127.0.0.1' || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(h);
        if (isLocal) return 'https://lastrush1.github.io/meloman.io/';
        return `${window.location.origin}${window.location.pathname}`;
      };

      const finishBotLobbyUi = (code, brokerIdx, isOfflineFallback = false) => {
        const base = getPhoneShareBaseUrl();
        const shareUrl = isOfflineFallback ? base : `${base}?room=${code}&b=${brokerIdx}`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(shareUrl)}`;

        $('lobby-code-display').textContent = code;
        $('modal-code-display').textContent = code;
        $('lobby-share-url').value = shareUrl;
        $('lobby-qr-img').src = qrUrl;
        $('modal-qr-img').src = qrUrl;

        $('lobby-active-box').classList.remove('hidden');
        $('btn-room-pill').classList.remove('hidden');
        $('btn-create-lobby').textContent = '🔄 Новый код комнаты';
        botBtn.disabled = false;
        botBtn.textContent = '🤖 Обновить ботов';

        lobby.addBotPlayers(state.pairCount, getLocalHumanName());
        window.audioEngine.playSfx('bonus');
        showTvBuzzToast(
          '🤖 Тест-лобби готово!',
          'Вы играете за Пару 1 (Синий), остальные места заняли боты. Можно стартовать или подключить свой телефон!'
        );
      };

      lobby.startHost(
        (code, brokerIdx = 0) => finishBotLobbyUi(code, brokerIdx, false),
        () => {
          // Offline fallback: still let user test locally with bots!
          lobby.mode = 'host';
          lobby.roomCode = 'BOTS';
          finishBotLobbyUi('BOTS', 0, true);
        }
      );
    }

    function scheduleBotWarmupAction() {
      clearBotTimers();
      if (!lobby.hasBots() || state.warmupResolved || state.warmupBuzzedTeam !== null) return;

      const eligibleBotTeams = state.teams
        .map((_, idx) => idx)
        .filter((idx) =>
          lobby.isBotTeam(idx) &&
          !state.warmupPlaced.includes(idx) &&
          !state.warmupLockedTeams.has(idx)
        );
      if (eligibleBotTeams.length === 0) return;

      // If the user's team already got placed, bots buzz quickly (1.8-3.2s) so user doesn't have to wait!
      const humanAlreadyPlaced = state.warmupPlaced.includes(0);
      const delayMs = humanAlreadyPlaced
        ? 1800 + Math.floor(Math.random() * 1400)
        : 5000 + Math.floor(Math.random() * 3000);
      addBotTimer(() => {
        if (!$('screen-warmup').classList.contains('active') || state.warmupResolved || state.warmupBuzzedTeam !== null) return;
        const botTeamIdx = eligibleBotTeams[Math.floor(Math.random() * eligibleBotTeams.length)];
        const bot = lobby.getBotPlayer(botTeamIdx, 1);
        const team = state.teams[botTeamIdx];
        if (!team) return;

        showTvBuzzToast(`🙋 Я ЗНАЮ! — ${team.emoji} ${team.name}`, `Нажал: ${bot?.playerName || '🤖 Бот'}`);
        handleWarmupBuzz(botTeamIdx);

        // Bot answers after 1.5s
        addBotTimer(() => {
          if (!$('screen-warmup').classList.contains('active') || state.warmupBuzzedTeam !== botTeamIdx) return;
          const isRight = Math.random() < 0.78;
          judgeWarmupAnswer(isRight);
          if (!isRight && !state.warmupResolved) {
            scheduleBotWarmupAction();
          }
        }, 1500);
      }, delayMs);
    }
    window._scheduleBotWarmupAction = scheduleBotWarmupAction;

    function scheduleBotSongPick(teamIdx) {
      clearBotTimers();
      if (!lobby.hasBots() || !lobby.isBotTeam(teamIdx)) return;

      const untaken = state.roundSongs
        .map((item, idx) => ({ item, idx }))
        .filter((x) => x.item.takenBy === null);
      if (untaken.length === 0) return;

      addBotTimer(() => {
        if (!$('screen-song-pick').classList.contains('active')) return;
        const pick = untaken[Math.floor(Math.random() * untaken.length)];
        const team = state.teams[teamIdx];
        window.audioEngine.playSfx('tick');
        showTvBuzzToast(
          `🤖 ${team.emoji} ${team.name} выбирает песню`,
          `«${pick.item.song.title}» — ${pick.item.song.artist}`
        );
        pick.item.takenBy = teamIdx;
        state.currentSong = pick.item.song;
        openSingStage();
      }, 1350);
    }
    window._scheduleBotSongPick = scheduleBotSongPick;

    function scheduleBotSingTurn() {
      clearBotTimers();
      if (!lobby.hasBots()) return;
      const teamIdx = state.singOrder[state.singTurnIdx];
      const round = state.currentRound;
      const isFullBotTeam = lobby.isBotTeam(teamIdx);
      // Also help sing if it's Round 2 and Pair 1's Red slot is a bot partner
      const isBotPartnerRound2 = !isFullBotTeam && round === 'round2' && !!lobby.getBotPlayer(teamIdx, 2);
      if (!isFullBotTeam && !isBotPartnerRound2) return;

      const bot = lobby.getBotPlayer(teamIdx, round === 'round2' ? 2 : 1);
      const botName = bot?.playerName || '🤖 Бот';
      const targetWords = state.currentTargetWords || [];
      const timings = getActiveKaraokeTimings();

      $('sing-voice-bar').classList.remove('hidden');
      $('sing-voice-text').textContent = `${botName} готовится петь... (вы можете нажать ⏹ СТОП в любой момент)`;

      // Schedule simulated bot voice hits synced to karaoke line timings
      targetWords.forEach((word, fIdx) => {
        const seg = timings[Math.min(fIdx, Math.max(0, timings.length - 1))];
        const hitSec = seg ? (seg.startTime + seg.endTime) * 0.52 : 2.5 + fIdx * 3.0;
        addBotTimer(() => {
          if (!$('screen-sing').classList.contains('active') || state.singStopped) return;
          const willHit = Math.random() < 0.78;
          if (willHit) {
            $('sing-voice-text').textContent = `${botName} поёт: «...${word}...»`;
            if (!state.matchedFieldIndices.has(fIdx)) {
              state.matchedFieldIndices.add(fIdx);
              window.audioEngine.playSfx('tick');
              updateFieldMatchesCounter();
              renderSingLyrics(state.singRevealed);
            }
          } else {
            $('sing-voice-text').textContent = `${botName} поёт: «эм-м... ла-ла-ла...» 😅`;
          }
        }, Math.max(1200, Math.round(hitSec * 1000)));
      });

      // Auto-press STOP after all lines finish, reveal answer, and score
      const lastEnd = timings.length > 0 ? timings[timings.length - 1].endTime : 10;
      const stopDelayMs = Math.min(18000, Math.max(8500, Math.round((lastEnd + 0.9) * 1000)));
      addBotTimer(() => {
        if (!$('screen-sing').classList.contains('active') || state.singStopped) return;
        const team = state.teams[teamIdx];
        showTvBuzzToast(`⏹ СТОП! — ${team.emoji} ${team.name}`, `Нажал: ${botName}`);
        stopSingMusic();

        // Reveal & auto-score for bot team so user can inspect and click "Следующая пара →"
        addBotTimer(() => {
          if (!$('screen-sing').classList.contains('active') || state.singAwarded) return;
          revealSingAnswer();
          addBotTimer(() => {
            if (!$('screen-sing').classList.contains('active') || state.singAwarded) return;
            const hits = state.matchedFieldIndices.size;
            const total = Math.max(1, targetWords.length);
            const ratio = hits / total;
            let pts = 0;
            if (round === 'round4') {
              pts = ratio >= 0.85 ? 500 : ratio >= 0.5 ? 350 : ratio > 0 ? 200 : 0;
            } else if (round === 'round3') {
              pts = Math.min(4, hits) * 100;
            } else {
              pts = ratio >= 0.85 ? 300 : ratio >= 0.5 ? 200 : ratio > 0 ? 100 : 0;
            }
            awardSingPoints(pts);
          }, 1100);
        }, 900);
      }, stopDelayMs);
    }
    window._scheduleBotSingTurn = scheduleBotSingTurn;

    $('btn-bot-lobby').addEventListener('click', openBotLobby);
    $('btn-fill-bots').addEventListener('click', () => {
      lobby.addBotPlayers(state.pairCount, getLocalHumanName());
      window.audioEngine.playSfx('bonus');
    });
    $('btn-clear-bots').addEventListener('click', () => {
      lobby.removeBotPlayers();
      window.audioEngine.playSfx('tick');
    });

    // Host: Open Lobby (called automatically on TV startup AND on manual button click)
    function openTvLobby(silent = false) {
      const errEl = $('lobby-error-msg');
      errEl.classList.add('hidden');
      $('btn-create-lobby').disabled = true;
      $('btn-create-lobby').textContent = '⏳ Создаём комнату...';
      prevAllReady = false;

      lobby.startHost(
        (code, brokerIdx = 0) => {
          const h = window.location.hostname || '';
          const isLocal = h === 'localhost' || h === '127.0.0.1' || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(h);
          const base = isLocal ? 'https://lastrush1.github.io/meloman.io/' : `${window.location.origin}${window.location.pathname}`;
          const shareUrl = `${base}?room=${code}&b=${brokerIdx}`;
          const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(shareUrl)}`;

          $('lobby-code-display').textContent = code;
          $('modal-code-display').textContent = code;
          $('lobby-share-url').value = shareUrl;
          $('lobby-qr-img').src = qrUrl;
          $('modal-qr-img').src = qrUrl;

          $('lobby-active-box').classList.remove('hidden');
          $('btn-room-pill').classList.remove('hidden');
          $('room-pill-text').textContent = `Код: ${code} (0)`;

          $('btn-create-lobby').disabled = false;
          $('btn-create-lobby').textContent = '🔄 Новый код комнаты';
          lobby.broadcastStatus({ pairCount: state.pairCount, langMode: state.langMode, devMode: document.body.classList.contains('dev-mode') });
          if (!silent) window.audioEngine.playSfx('correct');
        },
        (msg) => {
          errEl.textContent = msg;
          errEl.classList.remove('hidden');
          $('btn-create-lobby').disabled = false;
          $('btn-create-lobby').textContent = '📺 Открыть лобби для телефонов';
        },
        !silent
      );
    }
    window._openTvLobby = openTvLobby;
    $('btn-create-lobby').addEventListener('click', () => openTvLobby(false));

    $('btn-copy-lobby-url').addEventListener('click', () => {
      const inp = $('lobby-share-url');
      inp.select();
      navigator.clipboard?.writeText(inp.value).catch(() => {});
      const btn = $('btn-copy-lobby-url');
      btn.textContent = '✅ Скопировано!';
      setTimeout(() => (btn.textContent = '📋 Копировать'), 1800);
    });

    $('btn-room-pill').addEventListener('click', () => {
      $('modal-lobby-qr').classList.remove('hidden');
    });

    // Switch to Mobile Phone Controller mode manually
    $('btn-join-phone-mode').addEventListener('click', () => openMobileController(''));
    $('btn-mobile-back-tv').addEventListener('click', () => {
      lobby.destroy();
      state.currentRound = 'setup';
      setRoundBadge('Подготовка');
      showScreen('screen-setup');
    });

    // Mobile: Blue / Red Slot Selector
    [$('btn-slot-1'), $('btn-slot-2')].forEach((btn) => {
      btn.addEventListener('click', () => {
        $('btn-slot-1').classList.remove('active');
        $('btn-slot-2').classList.remove('active');
        btn.classList.add('active');
        mobileSelectedSlot = parseInt(btn.dataset.slot, 10);
      });
    });

    // Mobile: Connect button
    $('btn-mobile-connect').addEventListener('click', () => {
      const code = $('mobile-code-input').value.trim();
      if (code.length < 4) {
        $('mobile-error-msg').textContent = 'Введите 4 цифры кода с главного экрана!';
        $('mobile-error-msg').classList.remove('hidden');
        return;
      }
      connectMobileToRoom(code);
    });

    // Mobile: Ready Toggle button (also pre-warms mic stream inside a real tap so auto-start on stage works 100% on iOS/Android!)
    $('btn-mobile-ready').addEventListener('click', () => {
      const nextReady = !lobby.clientIsReady;
      if (nextReady && !window.voiceMic.hasLiveStream()) {
        window.voiceMic.startMicStream(null).then((r) => {
          if (r && r.ok) {
            lobby.sendMicStatus(true);
            if (!micTesterActive && !mobileSingMicOn) window.voiceMic.pauseMicStream();
          }
        });
      }
      lobby.setReady(nextReady);
      const btn = $('btn-mobile-ready');
      btn.classList.toggle('is-ready', nextReady);
      $('btn-mobile-ready-text').textContent = nextReady ? '✅ ГОТОВ! Ждём остальных...' : 'Я ГОТОВ!';
      if (navigator.vibrate) {
        try { navigator.vibrate(50); } catch (_) {}
      }
    });

    // Mobile: Change team/slot
    $('btn-mobile-change-team').addEventListener('click', () => {
      stopMobileMicTester();
      lobby.setReady(false);
      $('btn-mobile-ready').classList.remove('is-ready');
      $('btn-mobile-ready-text').textContent = 'Я ГОТОВ!';
      $('mobile-step-ready').classList.add('hidden');
      $('mobile-step-team').classList.remove('hidden');
    });

    // Mobile: Lobby Microphone Tester (pure getUserMedia volume meter — NO SpeechRecognition hardware lock!)
    let micTesterActive = false;
    let micTestAutoStopTimer = null;
    function stopMobileMicTester(keepStream = true) {
      if (micTestAutoStopTimer) {
        clearTimeout(micTestAutoStopTimer);
        micTestAutoStopTimer = null;
      }
      if (!micTesterActive) return;
      micTesterActive = false;
      if (keepStream) {
        window.voiceMic.stopAllKeepStream();
      } else {
        window.voiceMic.stopAll();
      }
      $('mic-test-bar-fill').style.width = '0%';
      const badge = $('mic-test-badge');
      $('btn-mic-test').textContent = badge && badge.classList.contains('ok')
        ? '✅ Микрофон готов (проверить ещё раз)'
        : '🎙️ Проверить микрофон';
    }

    $('btn-mic-test').addEventListener('click', async () => {
      if (micTesterActive) {
        stopMobileMicTester(true);
        return;
      }

      const badge = $('mic-test-badge');
      const status = $('mic-test-status');
      const heard = $('mic-test-heard');
      if (heard) heard.classList.add('hidden');

      status.textContent = 'Запрашиваем доступ к микрофону...';
      const res = await window.voiceMic.startMicStream((pct) => {
        $('mic-test-bar-fill').style.width = `${pct}%`;
        if (pct >= 12 && !badge.classList.contains('ok')) {
          badge.className = 'mic-badge ok';
          badge.textContent = '✅ Звук есть!';
          status.textContent = 'Отлично! Микрофон слышит голос и готов к пению — жмите «Я ГОТОВ!».';
          lobby.sendMicStatus(true);
          // Auto-finish the test cleanly after 0.9s (keeps stream pre-authorized & muted for 0ms start on stage!)
          if (!micTestAutoStopTimer) {
            micTestAutoStopTimer = setTimeout(() => {
              micTestAutoStopTimer = null;
              stopMobileMicTester(true);
            }, 900);
          }
        }
      });

      if (!res.ok) {
        badge.className = 'mic-badge err';
        badge.textContent = '❌ Нет доступа';
        status.textContent = res.message;
        lobby.sendMicStatus(false);
        return;
      }

      micTesterActive = true;
      $('btn-mic-test').textContent = '⏹ Завершить тест микрофона';
      status.textContent = 'Говорите в телефон (например: «Раз-два-три!») — тест завершится сам';
    });

    // Mobile: Live Singing Mic toggle during Rounds 1-4
    let mobileSingLang = 'ru-RU';
    let mobileSingMicOn = false;
    let cachedDirectStt = null; // null = not checked yet; boolean once checked (avoids 300ms fetch delay on every song!)

    function stopMobileSingMic(keepStream = false) {
      mobileSingMicOn = false;
      if (keepStream) {
        window.voiceMic.stopAllKeepStream();
      } else {
        window.voiceMic.stopAll();
      }
      $('mobile-sing-level').style.width = '0%';
      const btn = $('btn-mobile-sing-mic');
      btn.classList.remove('active');
      btn.textContent = '🎙️ Включить микрофон и петь';
    }

    let mobileSingMicStarting = false;

    async function startMobileSingMic() {
      if (mobileSingMicOn || mobileSingMicStarting) return;
      mobileSingMicStarting = true;
      try {
        requestScreenWakeLock();
        const btn = $('btn-mobile-sing-mic');
        const heard = $('mobile-sing-heard');

        // Check direct HTTPS /api/stt once and cache it (zero delay on subsequent songs!)
        let mobileChunkCounter = 0;
        if (cachedDirectStt === null) {
          cachedDirectStt = false;
          try {
            const hRes = await fetch('/api/health', { cache: 'no-store' });
            if (hRes.ok) {
              const hData = await hRes.json();
              cachedDirectStt = Boolean(hData && hData.ok && hData.sttReady);
            }
          } catch (_) {}
        }
        const directSttAvailable = cachedDirectStt;

        if (directSttAvailable || window._mobileUseServerStt) {
          heard.textContent = directSttAvailable
            ? '⏳ Подключаем микрофон напрямую к Whisper AI...'
            : '⏳ Подключаем микрофон к Whisper AI на ТВ...';
          const ok = await window.voiceMic.startChunkedCapture({
            chunkMs: 2200,
            onLevel: (pct) => {
              $('mobile-sing-level').style.width = `${pct}%`;
            },
            onChunk: async (blob, mime) => {
              if (!mobileSingMicOn) return;
              mobileChunkCounter++;
              const n = mobileChunkCounter;
              const kb = (blob.size / 1024).toFixed(1);
              if (directSttAvailable) {
                heard.textContent = `📡 #${n} (${kb} КБ) → Whisper...`;
                try {
                  const sttRes = await fetch('/api/stt', {
                    method: 'POST',
                    headers: {
                      'Content-Type': mime || blob.type || 'audio/webm',
                      'X-Lang': mobileSingLang || 'ru-RU',
                    },
                    body: blob,
                  });
                  const sttData = await sttRes.json().catch(() => ({}));
                  if (!mobileSingMicOn) return;
                  const txt = sttData && sttData.text ? String(sttData.text).trim() : '';
                  if (txt) {
                    heard.textContent = `✅ #${n}: «${txt}»`;
                    lobby.sendSpeech(txt, true);
                  } else if (sttData && sttData.error) {
                    heard.textContent = `⚠️ #${n}: ${sttData.error}`;
                  } else {
                    heard.textContent = `🎙️ #${n} (${kb} КБ): тишина / не разобрано`;
                  }
                } catch (err) {
                  heard.textContent = `❌ #${n}: ошибка сети (${err.message || err})`;
                }
              } else {
                heard.textContent = `📡 #${n} (${kb} КБ) → отправлено на ТВ...`;
                const reader = new FileReader();
                reader.onloadend = () => {
                  const resStr = String(reader.result || '');
                  const comma = resStr.indexOf(',');
                  if (comma !== -1) {
                    lobby.sendAudioChunk(resStr.slice(comma + 1), mime, mobileSingLang);
                  }
                };
                reader.readAsDataURL(blob);
              }
            },
            onError: (err) => {
              heard.textContent = `❌ ${err}`;
            },
          });
          if (!ok) return;
          mobileSingMicOn = true;
          btn.classList.add('active');
          btn.textContent = '🔴 Микрофон слушает (AI)...';
          heard.textContent = directSttAvailable
            ? '🤖 Прямая связь с Whisper AI активна — пойте!'
            : '🤖 Пойте — Whisper AI на ТВ заполняет пропуски!';
          return;
        }

        // Request real microphone permission first, then release stream before Web Speech API!
        heard.textContent = '⏳ Запрашиваем доступ к микрофону...';
        const perm = await window.voiceMic.ensureMicPermission();
        if (!perm.ok) {
          heard.textContent = `❌ ${perm.message}`;
          return;
        }

        mobileSingMicOn = true;
        btn.classList.add('active');
        btn.textContent = '🔴 Микрофон слушает...';

        if (window.voiceMic.hasSpeechApi()) {
          heard.textContent = '🎙️ Пойте — пропуски на ТВ заполнятся сами!';
          window.voiceMic.startRecognition({
            lang: mobileSingLang,
            continuous: true,
            onStatus: (st) => {
              heard.textContent = st;
            },
            onTranscript: (txt, isFinal) => {
              heard.textContent = `🎙️ «${txt}»`;
              lobby.sendSpeech(txt, isFinal);
            },
            onError: (err) => {
              heard.textContent = `⚠️ ${err}`;
            },
          });
        } else {
          heard.textContent = '⚠️ Этот браузер не поддерживает распознавание речи (откройте в Chrome/Safari).';
        }
      } finally {
        mobileSingMicStarting = false;
      }
    }

    $('btn-mobile-sing-mic').addEventListener('click', async () => {
      if (mobileSingMicOn) {
        stopMobileSingMic();
        return;
      }
      await startMobileSingMic();
    });

    window._startMobileSingMic = startMobileSingMic;
    window._isMobileSingMicOn = () => mobileSingMicOn || mobileSingMicStarting;
    window._stopMobileMics = (keepStream = true) => {
      stopMobileMicTester(keepStream);
      stopMobileSingMic(keepStream);
    };
    window._setMobileSingLang = (lang) => {
      mobileSingLang = lang || 'ru-RU';
    };

    // Mobile: Propose a custom song (with Google Drive URL + auto-lyrics!) from phone to TV
    $('btn-mobile-suggest-toggle').addEventListener('click', () => {
      $('mobile-suggest-form').classList.toggle('hidden');
    });

    $('btn-msug-find-lyrics').addEventListener('click', async () => {
      const artist = $('msug-artist').value.trim();
      const title = $('msug-title').value.trim();
      if (!title) {
        $('msug-status').textContent = 'Сначала введите название песни!';
        return;
      }
      $('msug-status').textContent = '🔍 Ищем оригинальный текст в базе...';
      const found = await fetchOriginalLyrics(artist, title);
      if (found) {
        $('msug-lyrics').value = found;
        $('msug-status').textContent = '✅ Текст найден! Пропуски и замены сделаются автоматически.';
      } else {
        $('msug-status').textContent = 'Текст не найден — вставьте 4 строчки вручную!';
      }
    });

    $('btn-msug-send').addEventListener('click', () => {
      const artist = $('msug-artist').value.trim();
      const title = $('msug-title').value.trim();
      const rawUrl = $('msug-url').value.trim();
      const plainLyrics = $('msug-lyrics').value.trim();
      if (!title) {
        $('msug-status').textContent = 'Введите название песни!';
        return;
      }
      const { gapLines, swapLines } = buildTasksFromPlainLyrics(plainLyrics || title);
      const sent = lobby.sendProposedSong({
        title,
        artist: artist || 'Предложено с телефона',
        rawUrl,
        gapLines,
        swapLines,
      });
      if (sent) {
        $('msug-status').textContent = `✅ Песня «${title}» отправлена на главный экран ТВ!`;
        $('msug-artist').value = '';
        $('msug-title').value = '';
        $('msug-url').value = '';
        $('msug-lyrics').value = '';
      }
    });

    // Mobile: Host secret answer peek toggle
    $('btn-host-peek-answer').addEventListener('click', () => {
      $('host-secret-answer').classList.toggle('hidden');
    });

    // Mobile: Host-Player Mode toggle (play in your pair AND control TV from sofa!)
    $('chk-mobile-host-mode').addEventListener('change', (e) => {
      const want = e.target.checked;
      // Ask TV host to grant exclusive control (only 1 phone can hold the Host Remote at a time!)
      lobby.claimHostRemote(want);
      if (!want) {
        lobby.clientIsHostMode = false;
        $('mobile-host-lobby-panel').classList.add('hidden');
        $('mobile-host-game-panel').classList.add('hidden');
      }
    });

    document.querySelectorAll('[data-hcmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.hcmd;
        const payload = {};
        if (btn.dataset.delta) payload.delta = parseInt(btn.dataset.delta, 10);
        if (btn.dataset.pts !== undefined) payload.pts = parseInt(btn.dataset.pts, 10);
        lobby.sendHostCommand(cmd, payload);
      });
    });

    // Mobile Host: Pair count & song language selectors (work right from Step 1 & Ready screen!)
    document.querySelectorAll('[data-hpair]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const count = parseInt(btn.dataset.hpair, 10);
        if (!count) return;
        document.querySelectorAll('[data-hpair]').forEach((b) => {
          b.classList.toggle('active', parseInt(b.dataset.hpair, 10) === count);
        });
        lobby.sendHostCommand('set-pair-count', { count });
      });
    });
    document.querySelectorAll('[data-hlang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.hlang === 'all' ? 'all' : 'ru';
        document.querySelectorAll('[data-hlang]').forEach((b) => {
          b.classList.toggle('active', b.dataset.hlang === lang);
        });
        lobby.sendHostCommand('set-lang-mode', { lang });
      });
    });

    // Mobile Host: Warmup Format Picker pills
    document.querySelectorAll('[data-hwmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.hwmode;
        if (!mode) return;
        document.querySelectorAll('[data-hwmode]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        lobby.sendHostCommand('set-warmup-mode', { mode });
      });
    });

    // Mobile Host: Meme Cat switcher on TV
    document.querySelectorAll('[data-hcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.hcat;
        if (!mode) return;
        document.querySelectorAll('[data-hcat]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        lobby.sendHostCommand('set-cat-mode', { mode });
      });
    });

    // Mobile: Round 3 Active Singer Self-Start button (pre-warms mic inside tap gesture & starts TV song!)
    $('btn-mobile-self-play')?.addEventListener('click', () => {
      if (!window.voiceMic.hasLiveStream()) {
        window.voiceMic.startMicStream(null).then((r) => {
          if (r && r.ok) window.voiceMic.pauseMicStream();
        });
      }
      lobby.sendHostCommand('self-play', {});
      $('mobile-round3-start-box')?.classList.add('hidden');
    });

    // Mobile: Safe unlock button if host really wants to open remote while singing
    $('btn-host-unlock-while-singing')?.addEventListener('click', () => {
      mobileHostUnlockedWhileSinging = true;
      $('mobile-host-game-panel')?.classList.remove('hidden');
      $('btn-host-unlock-while-singing')?.classList.add('hidden');
    });

    // Mobile: Giant Game Button (Я ЗНАЮ! / СТОП!)
    $('btn-mobile-stop').addEventListener('click', () => {
      if (mobileSingMicOn) stopMobileSingMic();
      const ok = lobby.sendAction(mobileButtonMode);
      if (ok) {
        $('mobile-live-status').textContent =
          mobileButtonMode === 'know'
            ? '✅ Отправлено «Я ЗНАЮ!» на главный экран!'
            : '✅ Сигнал «СТОП!» отправлен на главный экран!';
      }
    });
  }

  function openMobileController(prefillCode, brokerIdx = 0) {
    setRoundBadge('📱 Пульт игрока');
    showScreen('screen-mobile');
    $('mobile-step-code').classList.remove('hidden');
    $('mobile-step-team').classList.add('hidden');
    $('mobile-step-ready').classList.add('hidden');
    $('mobile-step-buzzer').classList.add('hidden');
    $('mobile-error-msg').classList.add('hidden');

    if (prefillCode) {
      $('mobile-code-input').value = prefillCode;
      connectMobileToRoom(prefillCode, brokerIdx);
    }
  }

  function updateMobileSlotBadges(slot, playerName) {
    const isRed = slot !== 2;
    const text = isRed
      ? `🔴 Игрок 1 (Красный)${playerName ? ` • ${playerName}` : ''}`
      : `🔵 Игрок 2 (Синий)${playerName ? ` • ${playerName}` : ''}`;

    [$('mobile-ready-slot'), $('mobile-buzzer-slot')].forEach((el) => {
      el.textContent = text;
      el.classList.toggle('red', isRed);
    });
  }

  let mobileHostUnlockedWhileSinging = false;
  let mobileLastHostSingKey = '';

  function syncMobileHostControls(msg) {
    if (!msg) return;
    const lobby = window.lobbyManager;
    if (msg.devMode !== undefined) {
      document.body.classList.toggle('dev-mode', Boolean(msg.devMode));
    }
    if (msg.pairCount !== undefined) {
      document.querySelectorAll('[data-hpair]').forEach((b) => {
        b.classList.toggle('active', parseInt(b.dataset.hpair, 10) === Number(msg.pairCount));
      });
    }
    if (msg.langMode !== undefined) {
      document.querySelectorAll('[data-hlang]').forEach((b) => {
        b.classList.toggle('active', b.dataset.hlang === msg.langMode);
      });
    }
    if (msg.hostControllerId !== undefined) {
      const holderId = msg.hostControllerId;
      const holderName = msg.hostControllerName || 'другим игроком';
      const chkHost = $('chk-mobile-host-mode');
      const lblHost = $('lbl-mobile-host-mode');
      const isMeHost = Boolean(holderId && holderId === lobby.clientId);
      const takenByOther = Boolean(holderId && holderId !== lobby.clientId);

      lobby.clientIsHostMode = isMeHost;
      if (chkHost) {
        chkHost.checked = isMeHost;
        chkHost.disabled = takenByOther;
      }
      if (lblHost) {
        lblHost.textContent = takenByOther
          ? `🔒 Пульт ведущего уже занят (${holderName})`
          : isMeHost
            ? '🎩 Вы ведущий (пульт активен)'
            : '🎩 Режим ведущего (управлять ТВ с этого телефона)';
      }
      $('mobile-host-setup-bar')?.classList.toggle('hidden', !isMeHost);
      $('mobile-host-lobby-panel')?.classList.toggle('hidden', !isMeHost);
      $('mobile-host-game-panel')?.classList.toggle('hidden', !isMeHost);
    }
  }

  function syncMobilePhase(msg) {
    if (!msg) return;
    const { phase, buttonMode, text, activeTeamIdx, activeSlot, lang, isSinging, hostAnswer } = msg;
    if (buttonMode) applyMobileButtonMode(buttonMode);
    if (text) $('mobile-live-status').textContent = text;
    if (lang && window._setMobileSingLang) window._setMobileSingLang(lang);
    if (hostAnswer !== undefined) {
      $('host-secret-answer').textContent = `🤫 Ответ: ${hostAnswer}`;
      $('host-secret-answer').classList.add('hidden');
    }

    // Always sync host controls & pair count even before player selects a team!
    syncMobileHostControls(msg);

    const lobby = window.lobbyManager;
    if (lobby.clientTeamIdx === null) return;

    if (msg && msg.serverStt !== undefined) {
      window._mobileUseServerStt = Boolean(msg.serverStt);
    }

    if (phase === 'lobby') {
      if (window._stopMobileMics) window._stopMobileMics();
      $('mobile-sing-mic-panel').classList.add('hidden');
      $('mobile-step-buzzer').classList.add('hidden');
      $('mobile-step-ready').classList.remove('hidden');
    } else if (phase) {
      // Stop lobby mic tester when entering game
      if ($('mobile-step-buzzer').classList.contains('hidden') && window._stopMobileMics) {
        window._stopMobileMics();
      }
      $('mobile-step-ready').classList.add('hidden');
      $('mobile-step-buzzer').classList.remove('hidden');

      // Show Live Singing Mic & STOP button ONLY for the active singer(s) on stage!
      const isMyTeam = activeTeamIdx !== null && activeTeamIdx === lobby.clientTeamIdx;
      const isMySlot = activeSlot === 0 || activeSlot === lobby.clientSlot;
      const isHostPhone = Boolean(lobby.clientIsHostMode);
      const showSingMic = Boolean(phase === 'sing' && isSinging && isMyTeam && isMySlot);

      const pickPanel = $('mobile-pick-panel');
      const pickList = $('mobile-pick-list');
      const specBox = $('mobile-spectator-box');
      const specText = $('mobile-spectator-text');
      const giantBtn = $('btn-mobile-stop');
      const r3StartBox = $('mobile-round3-start-box');
      const r3StartTitle = $('mobile-round3-start-title');
      const r3StartHint = $('mobile-round3-start-hint');

      if (msg.warmupMode) {
        document.querySelectorAll('[data-hwmode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.hwmode === msg.warmupMode);
        });
      }

      // Context-aware Host Remote sections
      const secIntro = $('host-sec-intro');
      const secWarmup = $('host-sec-warmup');
      const secSing = $('host-sec-sing');
      const secSecret = $('host-secret-wrap');
      const wmodeWrap = $('host-warmup-mode-wrap');
      const btnSkipWheel = $('btn-host-skip-warmup-wheel');
      const btnSpinWheel = $('btn-host-spin-wheel');

      if (secIntro) secIntro.classList.toggle('hidden', phase !== 'intro');
      if (secWarmup) secWarmup.classList.toggle('hidden', phase !== 'warmup');
      if (secSing) secSing.classList.toggle('hidden', phase !== 'sing' && phase !== 'pick');
      if (secSecret) secSecret.classList.toggle('hidden', phase === 'intro' || phase === 'pick');

      // Render interactive target-words checklist & live auto-score on Host's phone!
      const hostWordsPanel = $('host-words-panel');
      const hostWordsList = $('host-words-list');
      const hostAutoAwardBtn = $('btn-host-award-auto');
      if (hostWordsPanel && hostWordsList) {
        const wordsArr = Array.isArray(msg.targetWords) ? msg.targetWords : [];
        const matchedSet = new Set(Array.isArray(msg.matchedIndices) ? msg.matchedIndices : []);
        const showWords = isHostPhone && phase === 'sing' && wordsArr.length > 0;
        hostWordsPanel.classList.toggle('hidden', !showWords);
        if (showWords) {
          hostWordsList.innerHTML = '';
          wordsArr.forEach((w, idx) => {
            const isHit = matchedSet.has(idx);
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = `host-word-chip ${isHit ? 'checked' : ''}`;
            chip.textContent = `${isHit ? '✅' : '⬜'} ${idx + 1}. ${w}`;
            chip.addEventListener('click', () => {
              lobby.sendHostCommand('toggle-field', { idx });
            });
            hostWordsList.appendChild(chip);
          });
        }
        if (hostAutoAwardBtn) {
          const ptsVal = typeof msg.autoPts === 'number' ? msg.autoPts : 0;
          hostAutoAwardBtn.textContent = `🎯 Засчитать по словам: ${matchedSet.size} из ${wordsArr.length} (+${ptsVal} б.)`;
        }
      }

      if (phase === 'intro') {
        const isWarmupIntro = msg.pendingRound === 'warmup';
        if (wmodeWrap) wmodeWrap.classList.toggle('hidden', !isWarmupIntro || Boolean(msg.isTestMode));
        if (btnSkipWheel) btnSkipWheel.classList.toggle('hidden', !isWarmupIntro);
        if (btnSpinWheel) btnSpinWheel.classList.toggle('hidden', isWarmupIntro);
      }

      if (phase === 'intro') {
        if (pickPanel) pickPanel.classList.add('hidden');
        if (giantBtn) giantBtn.classList.add('hidden');
        if (specBox) {
          specBox.classList.remove('hidden');
          const specCat = $('mobile-spectator-cat');
          if (specCat) specCat.classList.remove('is-dancing');
          if (specText) specText.textContent = msg.text || '🎭 Скоро начинаем тур!';
        }
      } else if (phase === 'pick') {
        if (giantBtn) giantBtn.classList.add('hidden');
        const canPick = (isMyTeam || isHostPhone) && Array.isArray(msg.pickSongs) && msg.pickSongs.length > 0;
        if (pickPanel && pickList) {
          pickPanel.classList.toggle('hidden', !canPick);
          if (canPick) {
            $('mobile-pick-title').textContent = isMyTeam
              ? '🎯 Ваш выбор! Нажмите на песню:'
              : '🎩 Ведущий: выберите песню за текущую пару:';
            pickList.innerHTML = '';
            msg.pickSongs.forEach((s) => {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = `mobile-pick-btn ${s.taken ? 'taken' : ''}`;
              b.disabled = Boolean(s.taken);
              b.innerHTML = `<strong>${escapeHtml(s.title)}</strong><small>${escapeHtml(s.artist)}${s.taken ? ' • уже выбрана' : ''}</small>`;
              if (!s.taken) {
                b.addEventListener('click', () => {
                  // Pre-warm mic stream inside song-pick tap so Song 1 starts listening with 0ms delay!
                  if (!window.voiceMic.hasLiveStream()) {
                    window.voiceMic.startMicStream(null).then((r) => {
                      if (r && r.ok) window.voiceMic.pauseMicStream();
                    });
                  }
                  lobby.sendHostCommand('pick-song', { idx: s.idx });
                  b.disabled = true;
                });
              }
              pickList.appendChild(b);
            });
          }
        }
        if (specBox) {
          specBox.classList.toggle('hidden', canPick);
          if (!canPick && specText) specText.textContent = msg.text || '🎯 Сейчас другая пара выбирает песню...';
        }
      } else if (phase === 'sing') {
        if (pickPanel) pickPanel.classList.add('hidden');
        // Never show the giant red STOP button on singer phones while singing!
        // Only the Host Remote controls Stop / Restart (and even that hides while the Host sings).
        if (giantBtn) giantBtn.classList.add('hidden');
        const isMyTurnToSing = Boolean(isMyTeam && isMySlot && isSinging);
        const canSelfStartR3 = Boolean(msg.round3CanSelfStart && !isSinging && isMyTeam && isMySlot);
        if (r3StartBox) {
          r3StartBox.classList.toggle('hidden', !canSelfStartR3);
          if (canSelfStartR3) {
            const att = Number(msg.round3Attempt) || 1;
            if (r3StartTitle) r3StartTitle.textContent = `🙈 Тур 3 — Попытка ${att} из 2 (Ваш выход!)`;
            if (r3StartHint) {
              r3StartHint.textContent = att === 1
                ? 'Убедитесь, что второму участнику закрыли глаза и уши — нажмите кнопку, чтобы запустить музыку!'
                : 'Теперь ваша очередь спеть ту же песню с теми же пропусками — жмите старт!';
            }
          }
        }
        if (specBox) {
          specBox.classList.toggle('hidden', isMyTurnToSing || canSelfStartR3);
          const specCat = $('mobile-spectator-cat');
          if (specCat) specCat.classList.toggle('is-dancing', Boolean(isSinging && !isMyTurnToSing));
          if (!isMyTurnToSing && !canSelfStartR3 && specText) {
            specText.textContent = isSinging
              ? (msg.text || '👀 Сейчас выступает другая пара — слушаем и болеем!')
              : (msg.text || '⏳ Ждём старт песни или оценку жюри...');
          }
        }
      } else {
        // Warmup or other phases: show giant Я ЗНАЮ! button
        if (pickPanel) pickPanel.classList.add('hidden');
        if (r3StartBox) r3StartBox.classList.add('hidden');
        if (specBox) specBox.classList.add('hidden');
        if (giantBtn) giantBtn.classList.remove('hidden');
      }

      // Auto-hide Host Remote panel while the Host himself is singing so he can't accidentally tap Stop/Restart!
      const isHostActivelySinging = Boolean(isHostPhone && phase === 'sing' && isSinging && isMyTeam && isMySlot);
      const hostSingKey = `${phase}|${activeTeamIdx}|${activeSlot}|${isSinging ? 1 : 0}`;
      if (hostSingKey !== mobileLastHostSingKey) {
        mobileLastHostSingKey = hostSingKey;
        mobileHostUnlockedWhileSinging = false;
      }
      const hostGamePanel = $('mobile-host-game-panel');
      const hostUnlockBtn = $('btn-host-unlock-while-singing');
      if (isHostPhone) {
        const hideHostPanel = isHostActivelySinging && !mobileHostUnlockedWhileSinging;
        if (hostGamePanel) hostGamePanel.classList.toggle('hidden', hideHostPanel);
        if (hostUnlockBtn) hostUnlockBtn.classList.toggle('hidden', !hideHostPanel);
      } else {
        if (hostUnlockBtn) hostUnlockBtn.classList.add('hidden');
      }

      $('mobile-sing-mic-panel').classList.toggle('hidden', !showSingMic);
      $('mobile-step-buzzer').classList.toggle('singer-focus-mode', showSingMic);
      if (showSingMic) {
        requestScreenWakeLock();
        // Auto-start singing mic when player's turn starts (since mic permission was already granted in lobby!)
        if (window._startMobileSingMic && (!window._isMobileSingMicOn || !window._isMobileSingMicOn())) {
          window._startMobileSingMic();
        }
      }
      if (!showSingMic && window._stopMobileMics) {
        window._stopMobileMics();
      }
    }
  }

  function connectMobileToRoom(code, brokerIdx = 0) {
    const errEl = $('mobile-error-msg');
    errEl.classList.add('hidden');
    $('btn-mobile-connect').disabled = true;
    $('btn-mobile-connect').textContent = '⏳ Подключаемся...';

    window.lobbyManager.connectAsClient(code, {
      onConnected: (roomCode, msg) => {
        $('mobile-room-tag').textContent = `Комната: ${roomCode}`;
        $('mobile-step-code').classList.add('hidden');
        $('mobile-step-team').classList.remove('hidden');
        $('btn-mobile-connect').disabled = false;
        $('btn-mobile-connect').textContent = '🔗 Подключиться';
        if (msg?.buttonMode) applyMobileButtonMode(msg.buttonMode);
        syncMobileHostControls(msg);
      },
      onTeams: (teams) => {
        const list = $('mobile-teams-list');
        list.innerHTML = '';
        teams.forEach((team, idx) => {
          const btn = document.createElement('button');
          btn.className = 'buzzer-btn';
          btn.style.setProperty('--team-color', team.color);
          btn.innerHTML = `
            <span class="buzzer-left">
              <span>${team.emoji}</span>
              <span>${escapeHtml(team.name)}</span>
            </span>
            <span class="key-pill">Войти</span>
          `;
          btn.addEventListener('click', () => {
            const pName = $('mobile-name-input').value.trim();
            const customTeamName = $('mobile-team-name-input').value.trim();
            const displayTeam = customTeamName || team.name;

            window.lobbyManager.joinTeam(idx, mobileSelectedSlot, pName, customTeamName);

            $('mobile-ready-team').textContent = `${team.emoji} ${displayTeam}`;
            $('mobile-my-team').textContent = `${team.emoji} ${displayTeam}`;
            updateMobileSlotBadges(mobileSelectedSlot, pName);

            $('btn-mobile-ready').classList.remove('is-ready');
            $('btn-mobile-ready-text').textContent = 'Я ГОТОВ!';
            $('mobile-step-team').classList.add('hidden');
            $('mobile-step-ready').classList.remove('hidden');
          });
          list.appendChild(btn);
        });
      },
      onJoined: (msg) => {
        syncMobilePhase(msg);
      },
      onStatus: (msg) => {
        syncMobilePhase(msg);
      },
      onDisconnected: () => {
        $('mobile-live-status').textContent = '⚠️ Связь с главным экраном прервана.';
      },
      onError: (msg) => {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
        $('btn-mobile-connect').disabled = false;
        $('btn-mobile-connect').textContent = '🔗 Подключиться';
      },
    }, brokerIdx);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
