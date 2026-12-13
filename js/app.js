/* =========================================================
   Новогодний Меломан — Основная логика игры и анимации
   ========================================================= */

(() => {
  'use strict';

  const DEFAULT_PAIRS = [
    { name: 'Снежинки', emoji: '❄️', color: '#38bdf8', key: '1' },
    { name: 'Мандаринки', emoji: '🍊', color: '#fb7185', key: '2' },
    { name: 'Бенгальские огни', emoji: '✨', color: '#fbbf24', key: '3' },
    { name: 'Ёлочки', emoji: '🎄', color: '#34d399', key: '4' },
  ];

  const EMOJI_CHOICES = ['❄️', '🍊', '✨', '🎄', '⛄', '🥂', '🎅', '🦌', '🎁', '🔔', '🌟', '🧣'];

  const FINALE_AWARDS = [
    '🏆 Главные Меломаны Нового года',
    '🥈 Мастера новогоднего ритма',
    '🥉 Хранители мандаринов и хитов',
    '🎉 Душа новогодней компании',
  ];

  const ROUND_META = {
    warmup: {
      tag: 'РАУНД 0 • РАЗМИНКА',
      emoji: '🔥',
      title: 'Новогодняя разминка',
      desc: 'Разогреваем уши и праздничное настроение! Узнавайте самые известные новогодние мелодии быстрее соперников.',
      rules: [
        '6 классических хитов — играют на встроенном новогоднем синтезаторе',
        'Нажимайте кнопку своей пары (или клавиши 1, 2, 3, 4), как только узнали песню',
        '+100 баллов за верный ответ, без штрафов за ошибку!',
      ],
    },
    matrix: {
      tag: 'РАУНД 1 • МАТРИЦА ХИТОВ',
      emoji: '🎁',
      title: 'Новогодняя матрица',
      desc: '4 праздничные категории по 4 мелодии разной сложности. Выбирайте тему и номинал по очереди!',
      rules: [
        'Пары по очереди выбирают категорию и цену вопроса (100–400 баллов)',
        'Ответить может любая пара, которая быстрее нажмёт кнопку',
        'На поле спрятан «Счастливый мандарин» — он удваивает баллы за ячейку!',
      ],
    },
    bidding: {
      tag: 'РАУНД 2 • АУКЦИОН',
      emoji: '🎹',
      title: 'Угадай с N нот',
      desc: 'Классические торги! Кто из пар рискнёт угадать новогоднюю мелодию с минимального количества нот?',
      rules: [
        'Ведущий читает описание мелодии. Начальная ставка — 8 нот',
        'Пары по очереди снижают ставку (вплоть до 3 нот)',
        'Победитель торгов слушает ровно столько нот и получает +500 баллов за верный ответ!',
      ],
    },
    blitz: {
      tag: 'РАУНД 3 • ФИНАЛ',
      emoji: '🥂',
      title: 'Бой курантов: Супер-блиц',
      desc: 'Финальная гонка перед полуночью! 6 динамичных мелодий по 15 секунд — шанс вырвать победу в последний момент!',
      rules: [
        'На каждую песню даётся 15 секунд',
        '+300 баллов за каждую угаданную мелодию',
        'Последняя 6-я песня приносит двойные баллы (×2 = +600)!',
      ],
    },
  };

  /* ================= Application State ================= */
  const state = {
    pairCount: 4,
    teams: [],
    currentRound: 'setup', // setup | warmup | matrix | bidding | blitz | finale
    pendingRound: null,

    // Warmup & Blitz shared stage state
    stageSongs: [],
    stageIndex: 0,
    stagePoints: 100,
    stageBuzzedTeam: null,
    stageLockedTeams: new Set(),
    stageResolved: false,
    stageTimerId: null,
    stageSecondsLeft: 15,

    // Matrix state
    matrixUsed: new Set(),
    matrixTurnIndex: 0,
    matrixBonusSongId: null,
    activeMatrixSong: null,
    activeMatrixCategory: null,
    msBuzzedTeam: null,
    msLockedTeams: new Set(),

    // Bidding state
    bidIndex: 0,
    bidNotes: 8,
    bidTeamIndex: null,
    bidLocked: false,

    // Effects
    snowEnabled: true,
    fireworksActive: false,
  };

  /* ================= DOM Helpers ================= */
  const $ = (id) => document.getElementById(id);

  function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $(screenId).classList.add('active');
    const showScore = !['screen-setup', 'screen-finale'].includes(screenId);
    $('scoreboard-bar').classList.toggle('hidden', !showScore);
  }

  function setRoundBadge(text) {
    $('round-indicator').innerHTML = `<span class="round-badge">${text}</span>`;
  }

  /* ================= Initialization ================= */
  function init() {
    buildGarland();
    initSnow();
    initFireworks();
    initVisualizer();
    initSetupScreen();
    bindGlobalEvents();
    renderSoundbank();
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
    document.querySelectorAll('.count-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.count-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.pairCount = parseInt(btn.dataset.count, 10);
        renderPairInputs();
      });
    });

    renderPairInputs();

    $('btn-start-game').addEventListener('click', () => {
      readTeamsFromInputs();
      window.audioEngine.ensureContext();
      window.audioEngine.playSfx('fanfare');
      showRoundIntro('warmup');
    });
  }

  function renderPairInputs() {
    const grid = $('pairs-setup-grid');
    // Save existing typed names if switching count
    const existing = {};
    grid.querySelectorAll('.pair-input-card').forEach((card, idx) => {
      const inp = card.querySelector('.pair-name-input');
      const em = card.querySelector('.pair-emoji-pick');
      if (inp && em) existing[idx] = { name: inp.value, emoji: em.textContent };
    });

    grid.innerHTML = '';
    for (let i = 0; i < state.pairCount; i++) {
      const def = DEFAULT_PAIRS[i];
      const nameVal = existing[i]?.name ?? def.name;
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
      `;

      const emojiBtn = card.querySelector('.pair-emoji-pick');
      emojiBtn.addEventListener('click', () => {
        const curIdx = EMOJI_CHOICES.indexOf(emojiBtn.textContent);
        emojiBtn.textContent = EMOJI_CHOICES[(curIdx + 1) % EMOJI_CHOICES.length];
      });

      grid.appendChild(card);
    }
  }

  function readTeamsFromInputs() {
    const cards = document.querySelectorAll('#pairs-setup-grid .pair-input-card');
    state.teams = Array.from(cards).map((card, i) => {
      const def = DEFAULT_PAIRS[i];
      const rawName = card.querySelector('.pair-name-input').value.trim();
      const emoji = card.querySelector('.pair-emoji-pick').textContent;
      return {
        id: i,
        name: rawName || def.name,
        emoji,
        color: def.color,
        key: def.key,
        score: 0,
      };
    });
    renderScoreboard();
  }

  /* ================= Scoreboard ================= */
  function renderScoreboard() {
    const grid = $('scoreboard-grid');
    grid.innerHTML = '';
    state.teams.forEach((team, idx) => {
      const card = document.createElement('div');
      card.className = 'score-card';
      card.id = `score-card-${idx}`;
      card.style.setProperty('--team-color', team.color);

      if (state.currentRound === 'matrix' && state.matrixTurnIndex === idx) {
        card.classList.add('active-turn');
      }
      if (state.stageBuzzedTeam === idx || state.msBuzzedTeam === idx) {
        card.classList.add('buzzed');
      }

      card.innerHTML = `
        <div class="score-left">
          <span class="score-emoji">${team.emoji}</span>
          <div>
            <div class="score-name">${escapeHtml(team.name)}</div>
            <div class="score-key">Клавиша [${team.key}]</div>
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

  function addScore(teamIdx, pts) {
    state.teams[teamIdx].score += pts;
    renderScoreboard();
  }

  /* ================= Round Intro ================= */
  function showRoundIntro(roundKey) {
    window.audioEngine.stop();
    clearStageTimer();
    state.pendingRound = roundKey;
    const meta = ROUND_META[roundKey];

    $('intro-emoji').textContent = meta.emoji;
    $('intro-tag').textContent = meta.tag;
    $('intro-title').textContent = meta.title;
    $('intro-desc').textContent = meta.desc;
    $('intro-rules').innerHTML = meta.rules.map((r) => `<li>${r}</li>`).join('');

    setRoundBadge(meta.title);
    showScreen('screen-round-intro');
  }

  function getNextRound(roundKey) {
    const order = ['warmup', 'matrix', 'bidding', 'blitz', 'finale'];
    const idx = order.indexOf(roundKey);
    return order[idx + 1] || 'finale';
  }

  /* ================= STAGE: WARMUP & BLITZ ================= */
  function startStageRound(mode) {
    state.currentRound = mode;
    state.stageSongs = mode === 'warmup' ? SONGS_DATA.warmup : SONGS_DATA.blitz;
    state.stageIndex = 0;

    setRoundBadge(mode === 'warmup' ? '🔥 Разминка' : '🥂 Финальный блиц');
    showScreen('screen-stage');
    loadStageSong();
  }

  function loadStageSong() {
    window.audioEngine.stop();
    clearStageTimer();

    const song = state.stageSongs[state.stageIndex];
    const isBlitz = state.currentRound === 'blitz';
    const basePts = isBlitz ? 300 : 100;
    state.stagePoints = song.doublePoints ? basePts * 2 : basePts;
    state.stageBuzzedTeam = null;
    state.stageLockedTeams = new Set();
    state.stageResolved = false;

    $('stage-progress').textContent = `Песня ${state.stageIndex + 1} из ${state.stageSongs.length}`;
    $('stage-points-badge').textContent = song.doublePoints
      ? `🔥 ФИНАЛ ×2: +${state.stagePoints} баллов`
      : `+${state.stagePoints} баллов`;

    $('vinyl-wrap').classList.remove('playing');
    $('vinyl-emoji').textContent = isBlitz ? '🥂' : '🎄';

    $('stage-hint-box').classList.add('hidden');
    $('stage-answer-box').classList.add('hidden');
    $('stage-judge-box').classList.add('hidden');
    $('btn-stage-next').classList.add('hidden');
    $('btn-stage-play').disabled = false;

    const status = $('stage-status');
    status.classList.remove('highlight');
    status.textContent = 'Нажмите «Включить мелодию», и пары могут жать кнопки!';

    // Timer for Blitz
    if (isBlitz) {
      state.stageSecondsLeft = 15;
      $('stage-timer-wrap').classList.remove('hidden');
      updateTimerUI();
    } else {
      $('stage-timer-wrap').classList.add('hidden');
    }

    renderStageBuzzers();
    renderScoreboard();
  }

  function renderStageBuzzers() {
    const container = $('stage-buzzers');
    container.innerHTML = '';
    state.teams.forEach((team, idx) => {
      const btn = document.createElement('button');
      btn.className = 'buzzer-btn';
      btn.style.setProperty('--team-color', team.color);
      if (state.stageLockedTeams.has(idx)) {
        btn.classList.add('locked');
        btn.disabled = true;
      }
      if (state.stageBuzzedTeam === idx) {
        btn.classList.add('selected');
      }
      if (state.stageResolved || (state.stageBuzzedTeam !== null && state.stageBuzzedTeam !== idx)) {
        btn.disabled = true;
      }

      btn.innerHTML = `
        <span class="buzzer-left">
          <span>${team.emoji}</span>
          <span>${escapeHtml(team.name)}</span>
        </span>
        <span class="key-pill">${team.key}</span>
      `;
      btn.addEventListener('click', () => handleStageBuzz(idx));
      container.appendChild(btn);
    });
  }

  function playStageSong() {
    const song = state.stageSongs[state.stageIndex];
    $('vinyl-wrap').classList.add('playing');
    $('stage-status').textContent = '🎶 Мелодия звучит! Кто угадает первым?';

    window.audioEngine.playSong(song, {
      onEnd: () => {
        $('vinyl-wrap').classList.remove('playing');
      },
    });

    if (state.currentRound === 'blitz' && !state.stageTimerId && !state.stageResolved) {
      startBlitzTimer();
    }
  }

  function startBlitzTimer() {
    clearStageTimer();
    state.stageTimerId = setInterval(() => {
      state.stageSecondsLeft--;
      updateTimerUI();
      if (state.stageSecondsLeft <= 5 && state.stageSecondsLeft > 0) {
        window.audioEngine.playSfx('tick');
      }
      if (state.stageSecondsLeft <= 0) {
        clearStageTimer();
        window.audioEngine.stop();
        window.audioEngine.playSfx('wrong');
        $('stage-status').textContent = '⏰ Время вышло! Откройте ответ или переходите к следующей песне.';
        revealStageAnswer();
      }
    }, 1000);
  }

  function clearStageTimer() {
    if (state.stageTimerId) {
      clearInterval(state.stageTimerId);
      state.stageTimerId = null;
    }
  }

  function updateTimerUI() {
    const pct = Math.max(0, (state.stageSecondsLeft / 15) * 100);
    $('stage-timer-fill').style.width = `${pct}%`;
    $('stage-timer-text').textContent = `${state.stageSecondsLeft}с`;
  }

  function handleStageBuzz(teamIdx) {
    if (state.stageResolved || state.stageBuzzedTeam !== null || state.stageLockedTeams.has(teamIdx)) return;

    window.audioEngine.stop();
    clearStageTimer();
    window.audioEngine.playSfx('buzz');

    state.stageBuzzedTeam = teamIdx;
    const team = state.teams[teamIdx];

    const status = $('stage-status');
    status.classList.add('highlight');
    status.textContent = `🔔 Отвечает пара «${team.name}»!`;

    $('stage-judge-team').textContent = `${team.emoji} ${team.name} — ответ верный?`;
    $('stage-judge-box').classList.remove('hidden');

    renderStageBuzzers();
    renderScoreboard();
  }

  function judgeStageAnswer(isCorrect) {
    if (state.stageBuzzedTeam === null) return;
    const teamIdx = state.stageBuzzedTeam;
    const team = state.teams[teamIdx];

    if (isCorrect) {
      window.audioEngine.playSfx('correct');
      addScore(teamIdx, state.stagePoints);
      state.stageResolved = true;
      $('stage-judge-box').classList.add('hidden');
      $('stage-status').textContent = `🎉 Браво! Пара «${team.name}» получает +${state.stagePoints} баллов!`;
      revealStageAnswer();
    } else {
      window.audioEngine.playSfx('wrong');
      state.stageLockedTeams.add(teamIdx);
      state.stageBuzzedTeam = null;
      $('stage-judge-box').classList.add('hidden');

      if (state.stageLockedTeams.size >= state.teams.length) {
        state.stageResolved = true;
        $('stage-status').textContent = 'Никто не угадал эту мелодию. Смотрим ответ!';
        revealStageAnswer();
      } else {
        $('stage-status').classList.remove('highlight');
        $('stage-status').textContent = `❌ Мимо! Другие пары могут перехватить — включайте мелодию снова!`;
      }
    }

    renderStageBuzzers();
    renderScoreboard();
  }

  function revealStageAnswer() {
    const song = state.stageSongs[state.stageIndex];
    state.stageResolved = true;
    clearStageTimer();
    $('stage-judge-box').classList.add('hidden');
    $('stage-answer-title').textContent = song.title;
    $('stage-answer-artist').textContent = song.artist;
    $('stage-answer-fact').textContent = song.fact;
    $('stage-answer-box').classList.remove('hidden');

    const nextBtn = $('btn-stage-next');
    const isLast = state.stageIndex >= state.stageSongs.length - 1;
    nextBtn.textContent = isLast
      ? (state.currentRound === 'warmup' ? 'К Раунду 1: Матрица →' : 'К награждению и салюту! 👑')
      : 'Следующая песня →';
    nextBtn.classList.remove('hidden');
    renderStageBuzzers();
  }

  function nextStageSong() {
    window.audioEngine.stop();
    if (state.stageIndex < state.stageSongs.length - 1) {
      state.stageIndex++;
      loadStageSong();
    } else if (state.currentRound === 'warmup') {
      showRoundIntro('matrix');
    } else {
      showFinale();
    }
  }

  /* ================= ROUND 1: MATRIX ================= */
  function startMatrixRound() {
    state.currentRound = 'matrix';
    state.matrixUsed = new Set();
    state.matrixTurnIndex = 0;

    // Pick a random hidden "Счастливый мандарин ×2" cell
    const allMatrixIds = [];
    SONGS_DATA.matrix.forEach((c) => c.songs.forEach((s) => allMatrixIds.push(s.id)));
    state.matrixBonusSongId = allMatrixIds[Math.floor(Math.random() * allMatrixIds.length)];

    setRoundBadge('🎁 Раунд 1: Матрица');
    showScreen('screen-matrix');
    renderMatrixBoard();
    renderScoreboard();
  }

  function renderMatrixBoard() {
    const board = $('matrix-board');
    board.innerHTML = '';

    const activeTeam = state.teams[state.matrixTurnIndex];
    $('matrix-active-team').textContent = `${activeTeam.emoji} ${activeTeam.name}`;
    const total = SONGS_DATA.matrix.reduce((acc, c) => acc + c.songs.length, 0);
    const left = total - state.matrixUsed.size;
    $('matrix-remaining').textContent = `Осталось мелодий: ${left}`;

    SONGS_DATA.matrix.forEach((cat) => {
      const col = document.createElement('div');
      col.className = 'matrix-col';

      const head = document.createElement('div');
      head.className = 'matrix-cat-header';
      head.innerHTML = `<span class="matrix-cat-emoji">${cat.emoji}</span><span>${cat.name}</span>`;
      col.appendChild(head);

      cat.songs.forEach((song) => {
        const btn = document.createElement('button');
        btn.className = 'matrix-cell';
        const used = state.matrixUsed.has(song.id);
        if (used) {
          btn.classList.add('used');
          btn.disabled = true;
          btn.textContent = song.title;
        } else {
          btn.textContent = song.points;
          btn.addEventListener('click', () => openMatrixSong(cat, song));
        }
        col.appendChild(btn);
      });

      board.appendChild(col);
    });

    if (left === 0) {
      setTimeout(() => showRoundIntro('bidding'), 600);
    }
  }

  function openMatrixSong(cat, song) {
    state.activeMatrixCategory = cat;
    state.activeMatrixSong = song;
    state.msBuzzedTeam = null;
    state.msLockedTeams = new Set();

    const isBonus = song.id === state.matrixBonusSongId;
    const pts = isBonus ? song.points * 2 : song.points;

    $('ms-category').textContent = `${cat.emoji} ${cat.name}`;
    $('ms-points').textContent = `${pts} баллов`;
    $('ms-bonus-pill').classList.toggle('hidden', !isBonus);

    if (isBonus) {
      window.audioEngine.playSfx('bonus');
    }

    $('ms-vinyl').classList.remove('playing');
    $('ms-hint-box').classList.add('hidden');
    $('ms-answer-box').classList.add('hidden');
    $('ms-judge').classList.add('hidden');

    renderMatrixBuzzers();
    $('modal-matrix-song').classList.remove('hidden');
  }

  function renderMatrixBuzzers() {
    const grid = $('ms-buzzers');
    grid.innerHTML = '';
    state.teams.forEach((team, idx) => {
      const btn = document.createElement('button');
      btn.className = 'buzzer-btn';
      btn.style.setProperty('--team-color', team.color);
      if (state.msLockedTeams.has(idx)) {
        btn.classList.add('locked');
        btn.disabled = true;
      }
      if (state.msBuzzedTeam === idx) {
        btn.classList.add('selected');
      }
      btn.innerHTML = `
        <span class="buzzer-left">
          <span>${team.emoji}</span>
          <span>${escapeHtml(team.name)}</span>
        </span>
        <span class="key-pill">${team.key}</span>
      `;
      btn.addEventListener('click', () => handleMatrixBuzz(idx));
      grid.appendChild(btn);
    });
  }

  function handleMatrixBuzz(teamIdx) {
    if (state.msBuzzedTeam !== null || state.msLockedTeams.has(teamIdx)) return;
    window.audioEngine.stop();
    $('ms-vinyl').classList.remove('playing');
    window.audioEngine.playSfx('buzz');

    state.msBuzzedTeam = teamIdx;
    const team = state.teams[teamIdx];
    $('ms-judge-text').textContent = `Отвечает пара: ${team.emoji} ${team.name}`;
    $('ms-judge').classList.remove('hidden');
    renderMatrixBuzzers();
    renderScoreboard();
  }

  function judgeMatrixAnswer(isCorrect) {
    if (state.msBuzzedTeam === null || !state.activeMatrixSong) return;
    const teamIdx = state.msBuzzedTeam;
    const song = state.activeMatrixSong;
    const isBonus = song.id === state.matrixBonusSongId;
    const pts = isBonus ? song.points * 2 : song.points;

    if (isCorrect) {
      window.audioEngine.playSfx('correct');
      addScore(teamIdx, pts);
      state.matrixUsed.add(song.id);
      state.matrixTurnIndex = teamIdx; // Winner picks next cell
      revealMatrixAnswer();
      setTimeout(() => closeMatrixModal(), 1500);
    } else {
      window.audioEngine.playSfx('wrong');
      state.msLockedTeams.add(teamIdx);
      state.msBuzzedTeam = null;
      $('ms-judge').classList.add('hidden');
      renderMatrixBuzzers();
      renderScoreboard();
    }
  }

  function revealMatrixAnswer() {
    const song = state.activeMatrixSong;
    if (!song) return;
    $('ms-answer-title').textContent = song.title;
    $('ms-answer-artist').textContent = song.artist;
    $('ms-answer-fact').textContent = song.fact;
    $('ms-answer-box').classList.remove('hidden');
  }

  function closeMatrixModal(markUsed = false) {
    window.audioEngine.stop();
    $('ms-vinyl').classList.remove('playing');
    if (markUsed && state.activeMatrixSong) {
      state.matrixUsed.add(state.activeMatrixSong.id);
      state.matrixTurnIndex = (state.matrixTurnIndex + 1) % state.teams.length;
    }
    state.activeMatrixSong = null;
    state.msBuzzedTeam = null;
    $('modal-matrix-song').classList.add('hidden');
    renderMatrixBoard();
    renderScoreboard();
  }

  /* ================= ROUND 2: BIDDING (УГАДАЙ С N НОТ) ================= */
  function startBiddingRound() {
    state.currentRound = 'bidding';
    state.bidIndex = 0;
    setRoundBadge('🎹 Раунд 2: Угадай с N нот');
    showScreen('screen-bid');
    loadBidLot();
  }

  function loadBidLot() {
    window.audioEngine.stop();
    const song = SONGS_DATA.bidding[state.bidIndex];
    state.bidNotes = 8;
    state.bidTeamIndex = null;
    state.bidLocked = false;

    $('bid-progress').textContent = `Лот ${state.bidIndex + 1} из ${SONGS_DATA.bidding.length}`;
    $('bid-clue-text').textContent = song.clue;
    $('bid-current-notes').textContent = state.bidNotes;
    $('bid-leader-text').textContent = 'Выберите пару, которая открывает торги';

    $('bid-auction-phase').classList.remove('hidden');
    $('bid-play-phase').classList.add('hidden');
    $('bid-answer-box').classList.add('hidden');
    $('btn-bid-win').classList.remove('hidden');
    $('btn-bid-lose').classList.remove('hidden');
    $('btn-bid-next').classList.add('hidden');
    $('btn-bid-lock').disabled = true;

    renderBidTeams();
    renderScoreboard();
  }

  function renderBidTeams() {
    const row = $('bid-teams-row');
    row.innerHTML = '';
    state.teams.forEach((team, idx) => {
      const btn = document.createElement('button');
      btn.className = 'bid-team-btn';
      btn.style.setProperty('--team-color', team.color);
      if (state.bidTeamIndex === idx) btn.classList.add('selected');
      btn.textContent = `${team.emoji} ${team.name}`;
      btn.addEventListener('click', () => {
        // Selecting a different team during auction automatically lowers bid by 1 if already started
        if (state.bidTeamIndex !== null && state.bidTeamIndex !== idx && state.bidNotes > 3) {
          state.bidNotes--;
          $('bid-current-notes').textContent = state.bidNotes;
        }
        state.bidTeamIndex = idx;
        $('bid-leader-text').textContent = `Текущий лидер торгов: ${team.emoji} ${team.name} — ${state.bidNotes} нот`;
        $('btn-bid-lock').disabled = false;
        window.audioEngine.playSfx('tick');
        renderBidTeams();
      });
      row.appendChild(btn);
    });
  }

  function lockBidAndPlayPhase() {
    if (state.bidTeamIndex === null) return;
    state.bidLocked = true;
    const team = state.teams[state.bidTeamIndex];

    $('bid-auction-phase').classList.add('hidden');
    $('bid-play-phase').classList.remove('hidden');
    $('bid-playing-info').textContent = `${team.emoji} ${team.name} угадывает с ${state.bidNotes} нот!`;

    const dots = $('bid-note-dots');
    dots.innerHTML = '';
    for (let i = 0; i < state.bidNotes; i++) {
      const dot = document.createElement('div');
      dot.className = 'note-dot';
      dot.id = `note-dot-${i}`;
      dot.textContent = i + 1;
      dots.appendChild(dot);
    }
  }

  function playBidNotes(full = false) {
    const song = SONGS_DATA.bidding[state.bidIndex];
    document.querySelectorAll('.note-dot').forEach((d) => d.classList.remove('lit'));

    window.audioEngine.playSong(song, {
      maxNotes: full ? undefined : state.bidNotes,
      forceSynth: !full,
      onNotePlay: (noteIdx) => {
        const dot = $(`note-dot-${noteIdx}`);
        if (dot) dot.classList.add('lit');
      },
    });
  }

  function resolveBid(won) {
    window.audioEngine.stop();
    const song = SONGS_DATA.bidding[state.bidIndex];
    if (won && state.bidTeamIndex !== null) {
      window.audioEngine.playSfx('correct');
      addScore(state.bidTeamIndex, 500);
    } else {
      window.audioEngine.playSfx('wrong');
    }

    $('bid-answer-title').textContent = song.title;
    $('bid-answer-artist').textContent = song.artist;
    $('bid-answer-fact').textContent = song.fact;
    $('bid-answer-box').classList.remove('hidden');

    $('btn-bid-win').classList.add('hidden');
    $('btn-bid-lose').classList.add('hidden');
    const nextBtn = $('btn-bid-next');
    nextBtn.textContent = state.bidIndex < SONGS_DATA.bidding.length - 1
      ? 'Следующий лот →'
      : 'К Финальному блицу! 🥂';
    nextBtn.classList.remove('hidden');
  }

  /* ================= FINALE & PODIUM ================= */
  function showFinale() {
    window.audioEngine.stop();
    clearStageTimer();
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
    launchFireworksBurst(7);
  }

  /* ================= Soundbank / Custom MP3 Modal ================= */
  function renderSoundbank() {
    const list = $('soundbank-list');
    const all = getAllSongsList();
    list.innerHTML = '';

    all.forEach((song) => {
      const row = document.createElement('div');
      row.className = 'sb-item';
      const hasCustom = window.audioEngine.hasCustomTrack(song.id);

      row.innerHTML = `
        <div class="sb-info">
          <div class="sb-title">${escapeHtml(song.title)}</div>
          <div class="sb-meta">${escapeHtml(song.section)} • ${escapeHtml(song.artist)}</div>
        </div>
        <div class="sb-actions">
          <button class="btn-secondary btn-sm sb-play-btn">▶ Тест</button>
          <label class="sb-file-label ${hasCustom ? 'loaded' : ''}">
            ${hasCustom ? '✅ MP3 загружен' : '📁 Свой MP3'}
            <input type="file" accept="audio/*" class="sb-file-input" />
          </label>
        </div>
      `;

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

      list.appendChild(row);
    });
  }

  /* ================= Global & Button Events ================= */
  function bindGlobalEvents() {
    // Brand home
    $('brand-home').addEventListener('click', () => {
      if (state.currentRound !== 'setup') {
        if (!confirm('Вернуться на экран настройки и начать новую игру?')) return;
      }
      window.audioEngine.stop();
      clearStageTimer();
      state.currentRound = 'setup';
      setRoundBadge('Подготовка');
      showScreen('screen-setup');
    });

    // Header buttons
    $('btn-rules').addEventListener('click', () => $('modal-rules').classList.remove('hidden'));
    $('btn-soundbank').addEventListener('click', () => {
      renderSoundbank();
      $('modal-soundbank').classList.remove('hidden');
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

    // Generic modal close
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.audioEngine.stop();
        $(btn.dataset.close).classList.add('hidden');
      });
    });

    // Round Intro controls
    $('btn-begin-round').addEventListener('click', () => {
      const r = state.pendingRound;
      if (r === 'warmup' || r === 'blitz') startStageRound(r);
      else if (r === 'matrix') startMatrixRound();
      else if (r === 'bidding') startBiddingRound();
    });

    $('btn-skip-round').addEventListener('click', () => {
      const next = getNextRound(state.pendingRound);
      if (next === 'finale') showFinale();
      else showRoundIntro(next);
    });

    // Stage controls
    $('btn-stage-play').addEventListener('click', playStageSong);
    $('btn-stage-stop').addEventListener('click', () => {
      window.audioEngine.stop();
      $('vinyl-wrap').classList.remove('playing');
    });
    $('btn-stage-hint').addEventListener('click', () => {
      const song = state.stageSongs[state.stageIndex];
      $('stage-hint-text').textContent = song.hint;
      $('stage-hint-box').classList.remove('hidden');
    });
    $('btn-stage-reveal').addEventListener('click', revealStageAnswer);
    $('btn-stage-next').addEventListener('click', nextStageSong);
    $('btn-judge-correct').addEventListener('click', () => judgeStageAnswer(true));
    $('btn-judge-wrong').addEventListener('click', () => judgeStageAnswer(false));

    // Matrix controls
    $('btn-matrix-finish').addEventListener('click', () => showRoundIntro('bidding'));
    $('btn-ms-close').addEventListener('click', () => closeMatrixModal(false));
    $('btn-ms-nobody').addEventListener('click', () => closeMatrixModal(true));
    $('btn-ms-play').addEventListener('click', () => {
      if (!state.activeMatrixSong) return;
      $('ms-vinyl').classList.add('playing');
      window.audioEngine.playSong(state.activeMatrixSong, {
        onEnd: () => $('ms-vinyl').classList.remove('playing'),
      });
    });
    $('btn-ms-stop').addEventListener('click', () => {
      window.audioEngine.stop();
      $('ms-vinyl').classList.remove('playing');
    });
    $('btn-ms-hint').addEventListener('click', () => {
      if (!state.activeMatrixSong) return;
      $('ms-hint-text').textContent = state.activeMatrixSong.hint;
      $('ms-hint-box').classList.remove('hidden');
    });
    $('btn-ms-reveal').addEventListener('click', revealMatrixAnswer);
    $('btn-ms-correct').addEventListener('click', () => judgeMatrixAnswer(true));
    $('btn-ms-wrong').addEventListener('click', () => judgeMatrixAnswer(false));

    // Bidding controls
    $('btn-bid-minus').addEventListener('click', () => {
      if (state.bidNotes > 3) {
        state.bidNotes--;
        $('bid-current-notes').textContent = state.bidNotes;
        if (state.bidTeamIndex !== null) {
          const t = state.teams[state.bidTeamIndex];
          $('bid-leader-text').textContent = `Текущий лидер торгов: ${t.emoji} ${t.name} — ${state.bidNotes} нот`;
        }
        window.audioEngine.playSfx('tick');
      }
    });
    $('btn-bid-lock').addEventListener('click', lockBidAndPlayPhase);
    $('btn-bid-play-notes').addEventListener('click', () => playBidNotes(false));
    $('btn-bid-play-full').addEventListener('click', () => playBidNotes(true));
    $('btn-bid-reveal').addEventListener('click', () => {
      const song = SONGS_DATA.bidding[state.bidIndex];
      $('bid-answer-title').textContent = song.title;
      $('bid-answer-artist').textContent = song.artist;
      $('bid-answer-fact').textContent = song.fact;
      $('bid-answer-box').classList.remove('hidden');
    });
    $('btn-bid-win').addEventListener('click', () => resolveBid(true));
    $('btn-bid-lose').addEventListener('click', () => resolveBid(false));
    $('btn-bid-next').addEventListener('click', () => {
      window.audioEngine.stop();
      if (state.bidIndex < SONGS_DATA.bidding.length - 1) {
        state.bidIndex++;
        loadBidLot();
      } else {
        showRoundIntro('blitz');
      }
    });

    // Finale controls
    $('btn-play-again').addEventListener('click', () => {
      window.audioEngine.stop();
      state.currentRound = 'setup';
      setRoundBadge('Подготовка');
      showScreen('screen-setup');
    });
    $('btn-more-fireworks').addEventListener('click', () => {
      window.audioEngine.playSfx('bonus');
      launchFireworksBurst(6);
    });

    // Keyboard shortcuts for team buzzers (1, 2, 3, 4)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= state.teams.length) {
        const teamIdx = num - 1;
        if (!$('modal-matrix-song').classList.contains('hidden')) {
          handleMatrixBuzz(teamIdx);
        } else if (state.currentRound === 'warmup' || state.currentRound === 'blitz') {
          handleStageBuzz(teamIdx);
        }
      }
    });

    window.addEventListener('resize', buildGarland);
  }

  /* ================= Audio Visualizer ================= */
  function initVisualizer() {
    const canvas = $('visualizer-canvas');
    const ctx = canvas.getContext('2d');
    const bars = 28;

    function draw() {
      requestAnimationFrame(draw);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const data = window.audioEngine.getFrequencyData();
      const barW = (canvas.width - 24) / bars;

      for (let i = 0; i < bars; i++) {
        let val = 0.08;
        if (data && window.audioEngine.isPlaying) {
          const idx = Math.floor((i / bars) * (data.length * 0.75));
          val = Math.max(0.08, data[idx] / 255);
        } else {
          // Gentle idle wave
          val = 0.08 + 0.05 * Math.sin(Date.now() * 0.003 + i * 0.45);
        }

        const h = val * (canvas.height - 20);
        const x = 12 + i * barW;
        const y = canvas.height - 10 - h;

        const grad = ctx.createLinearGradient(0, y, 0, canvas.height);
        grad.addColorStop(0, '#ffe6a3');
        grad.addColorStop(0.55, '#f6d07a');
        grad.addColorStop(1, '#e63946');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x + 2, y, Math.max(4, barW - 5), h, 4);
        ctx.fill();
      }
    }
    draw();
  }

  /* ================= Snowfall Canvas ================= */
  function initSnow() {
    const canvas = $('snow-canvas');
    const ctx = canvas.getContext('2d');
    let flakes = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      flakes = Array.from({ length: 75 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 2.6 + 0.9,
        vy: Math.random() * 0.9 + 0.35,
        vx: (Math.random() - 0.5) * 0.45,
        a: Math.random() * 0.55 + 0.25,
      }));
    }

    resize();
    window.addEventListener('resize', resize);

    function loop() {
      requestAnimationFrame(loop);
      if (!state.snowEnabled) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      flakes.forEach((f) => {
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.y * 0.01) * 0.25;
        if (f.y > canvas.height + 5) {
          f.y = -5;
          f.x = Math.random() * canvas.width;
        }
        if (f.x > canvas.width + 5) f.x = -5;
        if (f.x < -5) f.x = canvas.width + 5;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(235, 248, 255, ${f.a})`;
        ctx.fill();
      });
    }
    loop();
  }

  /* ================= Fireworks Canvas ================= */
  let fwParticles = [];
  function initFireworks() {
    const canvas = $('fireworks-canvas');
    const ctx = canvas.getContext('2d');

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    function loop() {
      requestAnimationFrame(loop);
      if (fwParticles.length === 0) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      fwParticles = fwParticles.filter((p) => p.alpha > 0.02);
      fwParticles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045;
        p.alpha *= 0.972;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    loop();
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
      }, b * 360);
    }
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
