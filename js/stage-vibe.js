/* =========================================================
   Новогодний Меломан — Stage Vibe & Dancing Meme Cats Engine
   Articulated SVG meme cats + custom GIF support + beat-reactive
   stage effects, floating notes & meme reaction bubbles.
   ========================================================= */

(() => {
  'use strict';

  const CAT_MODES = [
    {
      id: 'vibing',
      name: 'Вайб-кот',
      emoji: '🎧',
      badge: 'CAT VIBING',
      phrases: ['КАЧАЕМ! 🎧', 'ЧИСТЫЙ ВАЙБ ✨', 'В ТАКТ! 🐾', 'МУР-ХИТ 🎶'],
    },
    {
      id: 'bongo',
      name: 'Бонго-кот',
      emoji: '🥁',
      badge: 'BONGO CAT',
      phrases: ['ТУЦ-ТУЦ! 🥁', 'ДАЙ РИТМА! ⚡', 'ЛАПКИ В ДЕЛЕ 🐾', 'БАРАБАНЬ! 🔥'],
    },
    {
      id: 'disco',
      name: 'Диско-кот',
      emoji: '🕺',
      badge: 'DISCO CAT',
      phrases: ['ТАНЦПОЛ ГОРИТ! 🕺', 'ПОШЛА ЖАРА! 🔥', 'ЗВЕЗДА ВЕЧЕРА ⭐', 'ДИСКО-МУР 🪩'],
    },
    {
      id: 'rock',
      name: 'Рок-кот',
      emoji: '🎤',
      badge: 'ROCK STAR',
      phrases: ['ПОЙ ГРОМЧЕ! 🎤', 'ХИТЯРА! 🎸', 'БИС! БИС! 🔥', 'ГОЛОС ГОДА 🏆'],
    },
  ];

  const HIT_PHRASES = [
    '🎯 В ЯБЛОЧКО!',
    '🔥 КАК ПО НОТАМ!',
    '😻 ЧИСТЫЙ ХИТ!',
    '⚡ МОЩНО!',
    '✨ БРАВО!',
    '🎤 ПРОФИ!',
  ];

  const CHORUS_PHRASES = [
    '🔥 ПРИПЕВ! ПОЁМ ВСЕ!',
    '🎉 ТАНЦПОЛ НА МАКСИМУМ!',
    '🪩 ВЫКРУЧИВАЕМ ВАЙБ!',
    '🎶 ЗАЛ ПОДДЕРЖИВАЕТ!',
  ];

  const FLOATING_ICONS = ['🎵', '🎶', '✨', '⭐', '🔥', '🐾', '💛', '🎄'];

  /* ---------------- Articulated SVG Meme Cats ---------------- */
  const CAT_SVGS = {
    vibing: `
      <svg class="meme-cat-svg cat-vibing" viewBox="0 0 180 180" aria-hidden="true">
        <defs>
          <radialGradient id="catGlowV" cx="50%" cy="52%" r="48%">
            <stop offset="0%" stop-color="#f6d07a" stop-opacity="0.34"/>
            <stop offset="70%" stop-color="#2ec4b6" stop-opacity="0.10"/>
            <stop offset="100%" stop-color="#07131e" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="goldHp" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff1c1"/>
            <stop offset="50%" stop-color="#f6d07a"/>
            <stop offset="100%" stop-color="#c9942c"/>
          </linearGradient>
        </defs>
        <circle cx="90" cy="96" r="76" fill="url(#catGlowV)"/>
        <!-- Body -->
        <g class="cat-body">
          <ellipse cx="90" cy="146" rx="44" ry="26" fill="#f8fafc" stroke="#f6d07a" stroke-width="3.5"/>
          <path d="M56 142 Q90 128 124 142" fill="none" stroke="#e63946" stroke-width="8" stroke-linecap="round"/>
          <path d="M56 142 Q90 128 124 142" fill="none" stroke="#ffe6a3" stroke-width="2" stroke-dasharray="4 6" stroke-linecap="round"/>
        </g>
        <!-- Head (bobs to the beat!) -->
        <g class="cat-head">
          <!-- Headphones band -->
          <path d="M38 92 C38 42, 142 42, 142 92" fill="none" stroke="url(#goldHp)" stroke-width="9" stroke-linecap="round"/>
          <!-- Ears -->
          <polygon points="50,74 44,36 74,56" fill="#ffffff" stroke="#f6d07a" stroke-width="3.2" stroke-linejoin="round"/>
          <polygon points="53,66 50,45 68,57" fill="#fda4af"/>
          <polygon points="130,74 136,36 106,56" fill="#ffffff" stroke="#f6d07a" stroke-width="3.2" stroke-linejoin="round"/>
          <polygon points="127,66 130,45 112,57" fill="#fda4af"/>
          <!-- Face -->
          <ellipse cx="90" cy="94" rx="46" ry="38" fill="#ffffff" stroke="#f6d07a" stroke-width="3.5"/>
          <!-- Santa Hat -->
          <g class="cat-hat">
            <path d="M60 58 C70 24, 118 22, 134 52 C118 54, 102 58, 60 58 Z" fill="#e63946" stroke="#b21f2d" stroke-width="2.5"/>
            <rect x="55" y="52" width="66" height="12" rx="6" fill="#fff7ed" stroke="#f6d07a" stroke-width="2"/>
            <circle cx="136" cy="52" r="9" fill="#fff7ed" stroke="#f6d07a" stroke-width="2"/>
          </g>
          <!-- Headphones earcups -->
          <rect x="31" y="76" width="16" height="34" rx="8" fill="url(#goldHp)" stroke="#1e293b" stroke-width="2"/>
          <rect x="133" y="76" width="16" height="34" rx="8" fill="url(#goldHp)" stroke="#1e293b" stroke-width="2"/>
          <circle cx="39" cy="93" r="4" fill="#38f9d7"/>
          <circle cx="141" cy="93" r="4" fill="#38f9d7"/>
          <!-- Happy vibing closed eyes -->
          <path d="M63 92 Q72 84 81 92" fill="none" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>
          <path d="M99 92 Q108 84 117 92" fill="none" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>
          <!-- Blush -->
          <ellipse cx="60" cy="102" rx="7" ry="4" fill="#fb7185" opacity="0.5"/>
          <ellipse cx="120" cy="102" rx="7" ry="4" fill="#fb7185" opacity="0.5"/>
          <!-- Nose & smile -->
          <polygon points="86,100 94,100 90,105" fill="#fb7185"/>
          <path d="M81 108 Q86 114 90 107 Q94 114 99 108" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
          <!-- Whiskers -->
          <path d="M48 99 L62 101 M47 107 L61 106 M132 99 L118 101 M133 107 L119 106" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"/>
        </g>
      </svg>
    `,
    bongo: `
      <svg class="meme-cat-svg cat-bongo" viewBox="0 0 180 180" aria-hidden="true">
        <defs>
          <radialGradient id="catGlowB" cx="50%" cy="52%" r="48%">
            <stop offset="0%" stop-color="#2ec4b6" stop-opacity="0.34"/>
            <stop offset="70%" stop-color="#f6d07a" stop-opacity="0.12"/>
            <stop offset="100%" stop-color="#07131e" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="90" cy="96" r="76" fill="url(#catGlowB)"/>
        <!-- Head & chubby body -->
        <g class="cat-head">
          <polygon points="56,64 52,32 76,50" fill="#ffffff" stroke="#f6d07a" stroke-width="3.2" stroke-linejoin="round"/>
          <polygon points="58,57 56,40 70,51" fill="#fda4af"/>
          <polygon points="124,64 128,32 104,50" fill="#ffffff" stroke="#f6d07a" stroke-width="3.2" stroke-linejoin="round"/>
          <polygon points="122,57 124,40 110,51" fill="#fda4af"/>
          <path d="M44 128 C44 62, 136 62, 136 128 Z" fill="#ffffff" stroke="#f6d07a" stroke-width="3.5"/>
          <!-- Tiny New Year Crown -->
          <polygon points="75,52 79,34 90,44 101,34 105,52" fill="#ffd166" stroke="#c9942c" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="90" cy="46" r="2.6" fill="#e63946"/>
          <!-- Eyes -->
          <circle cx="72" cy="84" r="5" fill="#1e293b"/>
          <circle cx="70.5" cy="82.5" r="1.6" fill="#ffffff"/>
          <circle cx="108" cy="84" r="5" fill="#1e293b"/>
          <circle cx="106.5" cy="82.5" r="1.6" fill="#ffffff"/>
          <!-- Blush & :3 mouth -->
          <ellipse cx="60" cy="92" rx="6.5" ry="3.5" fill="#fb7185" opacity="0.5"/>
          <ellipse cx="120" cy="92" rx="6.5" ry="3.5" fill="#fb7185" opacity="0.5"/>
          <path d="M82 93 Q86 99 90 92 Q94 99 98 93" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
        </g>
        <!-- DJ Table & Glowing Bongos -->
        <path d="M18 134 L162 122 L166 154 L14 166 Z" fill="#10253a" stroke="#f6d07a" stroke-width="2.5"/>
        <g class="bongo-drum-left">
          <ellipse cx="58" cy="134" rx="24" ry="12" fill="#e63946" stroke="#ffe6a3" stroke-width="2.8"/>
          <ellipse cx="58" cy="134" rx="16" ry="7" fill="#fff7ed" opacity="0.9"/>
        </g>
        <g class="bongo-drum-right">
          <ellipse cx="122" cy="129" rx="24" ry="12" fill="#2ec4b6" stroke="#ffe6a3" stroke-width="2.8"/>
          <ellipse cx="122" cy="129" rx="16" ry="7" fill="#fff7ed" opacity="0.9"/>
        </g>
        <!-- Slapping Paws -->
        <g class="cat-paw-left">
          <ellipse cx="56" cy="116" rx="13" ry="10" fill="#ffffff" stroke="#f6d07a" stroke-width="3"/>
          <circle cx="52" cy="116" r="2.2" fill="#fda4af"/>
          <circle cx="57" cy="119" r="2.2" fill="#fda4af"/>
          <circle cx="62" cy="116" r="2.2" fill="#fda4af"/>
        </g>
        <g class="cat-paw-right">
          <ellipse cx="124" cy="112" rx="13" ry="10" fill="#ffffff" stroke="#f6d07a" stroke-width="3"/>
          <circle cx="120" cy="112" r="2.2" fill="#fda4af"/>
          <circle cx="125" cy="115" r="2.2" fill="#fda4af"/>
          <circle cx="130" cy="112" r="2.2" fill="#fda4af"/>
        </g>
      </svg>
    `,
    disco: `
      <svg class="meme-cat-svg cat-disco" viewBox="0 0 180 180" aria-hidden="true">
        <defs>
          <radialGradient id="catGlowD" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fb7185" stop-opacity="0.34"/>
            <stop offset="65%" stop-color="#38bdf8" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#07131e" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="90" cy="96" r="76" fill="url(#catGlowD)"/>
        <!-- Disco rays -->
        <g class="disco-rays" opacity="0.55">
          <line x1="90" y1="22" x2="36" y2="152" stroke="#ffe6a3" stroke-width="2" stroke-dasharray="5 6"/>
          <line x1="90" y1="22" x2="144" y2="152" stroke="#38bdf8" stroke-width="2" stroke-dasharray="5 6"/>
        </g>
        <!-- Raised dancing paws -->
        <g class="cat-paw-left">
          <path d="M52 126 C32 104, 24 84, 34 66" fill="none" stroke="#1e293b" stroke-width="16" stroke-linecap="round"/>
          <path d="M52 126 C32 104, 24 84, 34 66" fill="none" stroke="#f6d07a" stroke-width="2.5" stroke-linecap="round" opacity="0.7"/>
          <circle cx="34" cy="64" r="10" fill="#ffffff" stroke="#f6d07a" stroke-width="2.5"/>
        </g>
        <g class="cat-paw-right">
          <path d="M128 126 C148 104, 156 84, 146 66" fill="none" stroke="#1e293b" stroke-width="16" stroke-linecap="round"/>
          <path d="M128 126 C148 104, 156 84, 146 66" fill="none" stroke="#f6d07a" stroke-width="2.5" stroke-linecap="round" opacity="0.7"/>
          <circle cx="146" cy="64" r="10" fill="#ffffff" stroke="#f6d07a" stroke-width="2.5"/>
        </g>
        <!-- Tuxedo body -->
        <g class="cat-body">
          <ellipse cx="90" cy="144" rx="40" ry="26" fill="#1e293b" stroke="#f6d07a" stroke-width="3.2"/>
          <polygon points="78,124 102,124 90,156" fill="#ffffff"/>
          <polygon points="82,128 90,134 82,140" fill="#e63946"/>
          <polygon points="98,128 90,134 98,140" fill="#e63946"/>
        </g>
        <!-- Head -->
        <g class="cat-head">
          <polygon points="54,72 48,36 78,56" fill="#1e293b" stroke="#f6d07a" stroke-width="3" stroke-linejoin="round"/>
          <polygon points="126,72 132,36 102,56" fill="#1e293b" stroke="#f6d07a" stroke-width="3" stroke-linejoin="round"/>
          <ellipse cx="90" cy="92" rx="42" ry="35" fill="#1e293b" stroke="#f6d07a" stroke-width="3.2"/>
          <!-- White muzzle -->
          <ellipse cx="90" cy="105" rx="22" ry="15" fill="#ffffff"/>
          <!-- Neon Star Sunglasses -->
          <g class="cat-glasses">
            <polygon points="69,75 73,83 82,84 75,90 77,99 69,94 61,99 63,90 56,84 65,83" fill="#ffd166" stroke="#ffffff" stroke-width="2"/>
            <polygon points="111,75 115,83 124,84 117,90 119,99 111,94 103,99 105,90 98,84 107,83" fill="#38f9d7" stroke="#ffffff" stroke-width="2"/>
            <line x1="80" y1="86" x2="100" y2="86" stroke="#ffffff" stroke-width="3"/>
          </g>
          <!-- Big joyful smile -->
          <path d="M78 106 Q90 118 102 106 Z" fill="#fb7185" stroke="#1e293b" stroke-width="2"/>
          <polygon points="87,100 93,100 90,104" fill="#fb7185"/>
        </g>
      </svg>
    `,
    rock: `
      <svg class="meme-cat-svg cat-rock" viewBox="0 0 180 180" aria-hidden="true">
        <defs>
          <radialGradient id="catGlowR" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#f97316" stop-opacity="0.34"/>
            <stop offset="65%" stop-color="#e63946" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#07131e" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="90" cy="96" r="76" fill="url(#catGlowR)"/>
        <!-- Body -->
        <g class="cat-body">
          <ellipse cx="86" cy="146" rx="42" ry="26" fill="#18181b" stroke="#f6d07a" stroke-width="3.2"/>
          <path d="M62 126 L86 154 L110 126" fill="none" stroke="#f6d07a" stroke-width="3"/>
        </g>
        <!-- Head -->
        <g class="cat-head">
          <polygon points="50,74 44,38 74,56" fill="#fb923c" stroke="#ffe6a3" stroke-width="3" stroke-linejoin="round"/>
          <polygon points="122,74 128,38 98,56" fill="#fb923c" stroke="#ffe6a3" stroke-width="3" stroke-linejoin="round"/>
          <ellipse cx="86" cy="94" rx="42" ry="36" fill="#fb923c" stroke="#ffe6a3" stroke-width="3.2"/>
          <!-- Ginger tabby stripes -->
          <path d="M76 62 L78 72 M86 60 L86 73 M96 62 L94 72" stroke="#c2410c" stroke-width="3.5" stroke-linecap="round"/>
          <!-- Cheek muzzle -->
          <ellipse cx="86" cy="105" rx="22" ry="15" fill="#fff7ed"/>
          <!-- Hyped singing eyes -->
          <path d="M61 88 L76 92 L62 96" fill="none" stroke="#1e293b" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M111 88 L96 92 L110 96" fill="none" stroke="#1e293b" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Singing open mouth -->
          <ellipse cx="86" cy="109" rx="10" ry="8" fill="#e63946" stroke="#1e293b" stroke-width="2.4"/>
          <ellipse cx="86" cy="113" rx="6" ry="3" fill="#fda4af"/>
        </g>
        <!-- Retro Microphone -->
        <g class="cat-mic">
          <line x1="138" y1="168" x2="132" y2="108" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
          <rect x="120" y="76" width="24" height="34" rx="12" fill="#e2e8f0" stroke="#f6d07a" stroke-width="2.8"/>
          <line x1="123" y1="86" x2="141" y2="86" stroke="#475569" stroke-width="2"/>
          <line x1="123" y1="93" x2="141" y2="93" stroke="#475569" stroke-width="2"/>
          <line x1="123" y1="100" x2="141" y2="100" stroke="#475569" stroke-width="2"/>
        </g>
      </svg>
    `,
  };

  /* ---------------- Controller State ---------------- */
  const LS_CAT_MODE_KEY = 'meloman_meme_cat_mode_v1';
  const LS_CAT_ENABLED_KEY = 'meloman_meme_cat_enabled_v1';
  const LS_THEME_KEY = 'meloman_visual_theme_v2';

  const THEME_PALETTES = {
    'meloman-show': ['#ec53d4', '#00c6e6', '#ff8a1f', '#5c28b8'],
    'tv-show': ['#00e5ff', '#ffd166', '#ff2a85'],
    'retro-vinyl': ['#fde6b0', '#f4b942', '#e86a33'],
    'cozy-card': ['#fff3d1', '#f5d896', '#c82333'],
    classic: ['#ffe6a3', '#f6d07a', '#e63946'],
  };

  const MELOMAN_SCREEN_STICKERS = {
    'screen-setup': ['assets/themes/sticker-vinyl.png', 'assets/themes/sticker-mic.png'],
    'screen-round-intro': ['assets/themes/sticker-mic.png', 'assets/themes/sticker-cassette.png'],
    'screen-warmup': ['assets/themes/sticker-cassette.png', 'assets/themes/sticker-vinyl.png'],
    'screen-song-pick': ['assets/themes/sticker-mic.png', 'assets/themes/sticker-cassette.png'],
    'screen-sing': ['assets/themes/sticker-mic.png', 'assets/themes/sticker-vinyl.png'],
    'screen-finale': ['assets/themes/sticker-disco.png', 'assets/themes/sticker-mic.png'],
  };

  let currentTheme = 'tv-show';

  function syncMelomanStickers() {
    const active = document.querySelector('.screen.active');
    const id = active ? active.id : 'screen-setup';
    const pair = MELOMAN_SCREEN_STICKERS[id] || MELOMAN_SCREEN_STICKERS['screen-setup'];
    const leftEl = $('m-sticker-left');
    const rightEl = $('m-sticker-right');
    if (leftEl && pair[0] && !leftEl.src.endsWith(pair[0])) leftEl.src = pair[0];
    if (rightEl && pair[1] && !rightEl.src.endsWith(pair[1])) rightEl.src = pair[1];
  }

  function applyTheme(themeId, persist = true) {
    const valid = Object.prototype.hasOwnProperty.call(THEME_PALETTES, themeId) ? themeId : 'tv-show';
    currentTheme = valid;
    if (valid === 'classic') {
      document.body.removeAttribute('data-theme');
    } else {
      document.body.setAttribute('data-theme', valid);
    }
    document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themePick === valid);
    });
    if (valid === 'meloman-show') syncMelomanStickers();
    if (persist) {
      try { localStorage.setItem(LS_THEME_KEY, valid); } catch (_) {}
    }
  }

  function initThemePicker() {
    let saved = 'tv-show';
    try {
      const s = localStorage.getItem(LS_THEME_KEY);
      if (s && Object.prototype.hasOwnProperty.call(THEME_PALETTES, s)) saved = s;
    } catch (_) {}
    applyTheme(saved, false);

    // Watch active screen changes to swap riso stickers automatically
    const observer = new MutationObserver(() => {
      if (currentTheme === 'meloman-show') syncMelomanStickers();
    });
    document.querySelectorAll('.screen').forEach((sec) => {
      observer.observe(sec, { attributes: true, attributeFilter: ['class'] });
    });
    syncMelomanStickers();

    const btn = $('btn-theme-picker');
    const pop = $('theme-popover');
    if (!btn || !pop) return;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      pop.classList.toggle('hidden');
    });

    document.querySelectorAll('[data-theme-pick]').forEach((opt) => {
      opt.addEventListener('click', () => {
        applyTheme(opt.dataset.themePick, true);
        pop.classList.add('hidden');
        if (window.audioEngine?.playSfx) window.audioEngine.playSfx('tick');
      });
    });

    document.addEventListener('click', (e) => {
      if (!pop.classList.contains('hidden') && !e.target.closest('.theme-picker-wrap')) {
        pop.classList.add('hidden');
      }
    });
  }

  const vibe = {
    mode: 'vibing',
    enabled: true,
    isPlaying: false,
    isChorus: false,
    customGifUrl: null,
    lastEnergy: 0,
    lastParticleTs: 0,
    lastBubbleTs: 0,
    bubbleTimerId: null,
    autoRotateTimerId: null,
    elStage: null,
    elVisual: null,
    elBubble: null,
    elParticles: null,
    elAurora: null,
    elSingCard: null,
    elMobileMini: null,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function loadPrefs() {
    try {
      const savedMode = localStorage.getItem(LS_CAT_MODE_KEY);
      if (savedMode && CAT_MODES.some((m) => m.id === savedMode)) {
        vibe.mode = savedMode;
      }
      const savedEnabled = localStorage.getItem(LS_CAT_ENABLED_KEY);
      if (savedEnabled === '0') vibe.enabled = false;
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(LS_CAT_MODE_KEY, vibe.mode);
      localStorage.setItem(LS_CAT_ENABLED_KEY, vibe.enabled ? '1' : '0');
    } catch (_) {}
  }

  function getModeObj(id = vibe.mode) {
    return CAT_MODES.find((m) => m.id === id) || CAT_MODES[0];
  }

  function renderCatVisual() {
    if (!vibe.elVisual) return;
    if (vibe.customGifUrl) {
      vibe.elVisual.innerHTML = `<img src="${vibe.customGifUrl}" alt="Танцующий мем" class="meme-cat-custom-gif" />`;
    } else {
      vibe.elVisual.innerHTML = CAT_SVGS[vibe.mode] || CAT_SVGS.vibing;
    }

    // Also update mobile spectator mini cat if present
    if (vibe.elMobileMini) {
      vibe.elMobileMini.innerHTML = vibe.customGifUrl
        ? `<img src="${vibe.customGifUrl}" alt="Танцующий мем" class="meme-cat-custom-gif" />`
        : (CAT_SVGS[vibe.mode] || CAT_SVGS.vibing);
    }

    // Update active mode pills
    document.querySelectorAll('[data-cat-mode]').forEach((btn) => {
      btn.classList.toggle('active', !vibe.customGifUrl && btn.dataset.catMode === vibe.mode);
    });

    const badge = $('meme-cat-badge');
    if (badge) {
      badge.textContent = vibe.customGifUrl ? 'СВОЙ GIF' : getModeObj().badge;
    }
  }

  function applyVisibility() {
    if (!vibe.elStage) return;
    vibe.elStage.classList.toggle('cat-minimized', !vibe.enabled);
    const toggleBtn = $('btn-toggle-meme-cat');
    if (toggleBtn) {
      toggleBtn.textContent = vibe.enabled ? '😺 Скрыть' : '😺 Показать котика';
      toggleBtn.classList.toggle('muted', !vibe.enabled);
    }
  }

  function showBubble(text, tone = 'gold', durationMs = 2100) {
    if (!vibe.elBubble || !vibe.enabled) return;
    vibe.elBubble.textContent = text;
    vibe.elBubble.className = `meme-cat-bubble show tone-${tone}`;
    if (vibe.bubbleTimerId) clearTimeout(vibe.bubbleTimerId);
    vibe.bubbleTimerId = setTimeout(() => {
      if (vibe.elBubble) vibe.elBubble.classList.remove('show');
    }, durationMs);
  }

  function spawnParticle(symbol = null, boost = false) {
    if (!vibe.elParticles || !vibe.enabled) return;
    const el = document.createElement('span');
    el.className = `meme-particle${boost ? ' boost' : ''}`;
    el.textContent = symbol || FLOATING_ICONS[Math.floor(Math.random() * FLOATING_ICONS.length)];
    const x = 14 + Math.random() * 72;
    const drift = (Math.random() - 0.5) * 44;
    el.style.left = `${x}%`;
    el.style.setProperty('--p-drift', `${drift.toFixed(0)}px`);
    vibe.elParticles.appendChild(el);
    setTimeout(() => el.remove(), 1450);
  }

  function spawnBurst(count = 6, icons = null) {
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const sym = icons ? icons[i % icons.length] : null;
        spawnParticle(sym, true);
      }, i * 55);
    }
  }

  function setMode(modeId, announce = false) {
    if (!CAT_MODES.some((m) => m.id === modeId)) return;
    vibe.mode = modeId;
    vibe.customGifUrl = null;
    savePrefs();
    renderCatVisual();
    if (announce) {
      const m = getModeObj(modeId);
      showBubble(`${m.emoji} ${m.name} на сцене!`, 'gold', 1700);
      spawnBurst(4);
    }
  }

  function setPlaying(playing, song = null) {
    vibe.isPlaying = Boolean(playing);
    if (!playing) vibe.isChorus = false;

    if (vibe.elStage) {
      vibe.elStage.classList.toggle('is-dancing', vibe.isPlaying);
      vibe.elStage.classList.remove('is-chorus');
    }
    if (vibe.elSingCard) {
      vibe.elSingCard.classList.toggle('is-live-playing', vibe.isPlaying);
    }
    if (vibe.elAurora) {
      vibe.elAurora.classList.toggle('is-live', vibe.isPlaying);
    }
    if (vibe.elMobileMini) {
      vibe.elMobileMini.classList.toggle('is-dancing', vibe.isPlaying);
    }

    if (vibe.autoRotateTimerId) {
      clearInterval(vibe.autoRotateTimerId);
      vibe.autoRotateTimerId = null;
    }

    if (vibe.isPlaying) {
      // Pick a playful tempo CSS variable from song BPM if available
      const bpm = Math.max(85, Math.min(165, Number(song?.bpm) || 120));
      const beatSec = (60 / bpm).toFixed(3);
      if (vibe.elStage) vibe.elStage.style.setProperty('--beat-dur', `${beatSec}s`);
      if (vibe.elMobileMini) vibe.elMobileMini.style.setProperty('--beat-dur', `${beatSec}s`);

      const m = getModeObj();
      showBubble(m.phrases[Math.floor(Math.random() * m.phrases.length)], 'gold', 2200);
      spawnBurst(5);

      // Periodic cheerful encouragement while song plays
      vibe.autoRotateTimerId = setInterval(() => {
        if (!vibe.isPlaying || !vibe.enabled) return;
        const pool = vibe.isChorus ? CHORUS_PHRASES : getModeObj().phrases;
        showBubble(pool[Math.floor(Math.random() * pool.length)], vibe.isChorus ? 'emerald' : 'gold', 2000);
        spawnBurst(vibe.isChorus ? 5 : 3);
      }, 9500);
    } else {
      updateAudioEnergy(0);
    }
  }

  function setChorus(isChorus) {
    const next = Boolean(isChorus) && vibe.isPlaying;
    if (next === vibe.isChorus) return;
    vibe.isChorus = next;
    if (vibe.elStage) vibe.elStage.classList.toggle('is-chorus', next);
    if (vibe.elAurora) vibe.elAurora.classList.toggle('is-chorus', next);
    if (next) {
      showBubble(CHORUS_PHRASES[Math.floor(Math.random() * CHORUS_PHRASES.length)], 'emerald', 2400);
      spawnBurst(8, ['🔥', '🎶', '✨', '⭐', '🪩']);
    }
  }

  function triggerHit() {
    if (!vibe.elStage) return;
    vibe.elStage.classList.remove('is-hyped');
    void vibe.elStage.offsetWidth;
    vibe.elStage.classList.add('is-hyped');
    setTimeout(() => vibe.elStage?.classList.remove('is-hyped'), 650);

    const phrase = HIT_PHRASES[Math.floor(Math.random() * HIT_PHRASES.length)];
    showBubble(phrase, 'emerald', 1900);
    spawnBurst(7, ['✨', '🎯', '🔥', '🎵', '💚']);
  }

  function triggerAward(pts) {
    if (!vibe.elStage) return;
    if (pts >= 200) {
      showBubble(pts >= 300 ? '🏆 ЛЕГЕНДАРНО! +300!' : '👏 ОГОНЬ! +200!', 'gold', 2600);
      spawnBurst(10, ['🏆', '🔥', '✨', '⭐', '🎉']);
    } else if (pts > 0) {
      showBubble('😺 НЕПЛОХО! +100!', 'gold', 2000);
      spawnBurst(4);
    } else {
      showBubble('😼 В СЛЕДУЮЩИЙ РАЗ ПОРВЁМ!', 'crimson', 2200);
    }
  }

  function updateAudioEnergy(energy) {
    const clamped = Math.max(0, Math.min(1, Number(energy) || 0));
    // Smooth attack / gentle release
    vibe.lastEnergy = clamped > vibe.lastEnergy
      ? vibe.lastEnergy * 0.35 + clamped * 0.65
      : vibe.lastEnergy * 0.82 + clamped * 0.18;

    const e = vibe.lastEnergy;
    if (vibe.elStage) {
      vibe.elStage.style.setProperty('--beat-energy', e.toFixed(3));
      vibe.elStage.style.setProperty('--beat-scale', (1 + e * 0.11).toFixed(3));
    }
    if (vibe.elAurora && vibe.isPlaying) {
      vibe.elAurora.style.setProperty('--aurora-boost', (0.35 + e * 0.65).toFixed(3));
    }

    // Spawn occasional floating notes on strong bass peaks
    const now = performance.now();
    if (vibe.isPlaying && e > 0.52 && now - vibe.lastParticleTs > (vibe.isChorus ? 420 : 780)) {
      vibe.lastParticleTs = now;
      spawnParticle();
    }
  }

  function init() {
    initThemePicker();
    loadPrefs();
    vibe.elStage = $('meme-cat-stage');
    vibe.elVisual = $('meme-cat-visual');
    vibe.elBubble = $('meme-cat-bubble');
    vibe.elParticles = $('meme-cat-particles');
    vibe.elAurora = $('stage-aurora');
    vibe.elSingCard = document.querySelector('#screen-sing .sing-main');
    vibe.elMobileMini = $('mobile-spectator-cat');

    if (!vibe.elStage) return;

    renderCatVisual();
    applyVisibility();

    // Character switcher buttons
    document.querySelectorAll('[data-cat-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setMode(btn.dataset.catMode, true);
      });
    });

    // Click on the cat itself -> manual hype jump & next meme phrase!
    if (vibe.elVisual) {
      vibe.elVisual.addEventListener('click', () => {
        if (!vibe.enabled) return;
        const pool = getModeObj().phrases;
        showBubble(pool[Math.floor(Math.random() * pool.length)], 'gold', 1800);
        spawnBurst(5);
        vibe.elStage.classList.remove('is-hyped');
        void vibe.elStage.offsetWidth;
        vibe.elStage.classList.add('is-hyped');
        setTimeout(() => vibe.elStage?.classList.remove('is-hyped'), 650);
      });
    }

    // Hide / Show toggle
    const toggleBtn = $('btn-toggle-meme-cat');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        vibe.enabled = !vibe.enabled;
        savePrefs();
        applyVisibility();
      });
    }

    // Mobile Spectator quick reaction stickers (Quibble-style)
    let reactTimer = null;
    document.querySelectorAll('[data-mreact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pop = $('mobile-react-pop');
        if (pop) {
          pop.textContent = btn.dataset.mreact || '🔥';
          pop.classList.add('show');
          if (reactTimer) clearTimeout(reactTimer);
          reactTimer = setTimeout(() => pop.classList.remove('show'), 1400);
        }
        if (navigator.vibrate) {
          try { navigator.vibrate(25); } catch (_) {}
        }
      });
    });

    // Custom GIF / WebP upload
    const gifInput = $('input-custom-meme-gif');
    if (gifInput) {
      gifInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (vibe.customGifUrl) {
          try { URL.revokeObjectURL(vibe.customGifUrl); } catch (_) {}
        }
        vibe.customGifUrl = URL.createObjectURL(file);
        vibe.enabled = true;
        savePrefs();
        applyVisibility();
        renderCatVisual();
        showBubble('🎉 СВОЙ МЕМ НА СЦЕНЕ!', 'emerald', 2200);
        spawnBurst(8);
        e.target.value = '';
      });
    }
  }

  window.stageVibe = {
    init,
    setMode,
    setPlaying,
    setChorus,
    triggerHit,
    triggerAward,
    updateAudioEnergy,
    setTheme: applyTheme,
    getVisualizerPalette: () => THEME_PALETTES[currentTheme] || THEME_PALETTES.classic,
  };

  document.addEventListener('DOMContentLoaded', init);
})();
