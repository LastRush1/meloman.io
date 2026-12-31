/* =========================================================
   Новогодний Меломан — Stage Vibe & Dancing Meme Cats Engine
   Articulated SVG meme cats + custom GIF support + beat-reactive
   stage effects, floating notes & meme reaction bubbles.
   ========================================================= */

(() => {
  'use strict';

  const CAT_MODES = [
    {
      id: 'djcat',
      name: 'DJ Кот',
      emoji: '🎧',
      badge: 'DJ CAT',
      gif: 'assets/memes/djcat.gif',
      phrases: ['КАЧАЕМ! 🎧', 'ПОШЁЛ ДИДЖЕЙ-СЕТ! 🎛️', 'ЛАЗЕРЫ НА МАКСИМУМ! ✨', 'МУР-ХИТ 🎶'],
    },
    {
      id: 'dance',
      name: 'Котята Дэнс',
      emoji: '🕺',
      badge: 'DANCE CATS',
      gif: 'assets/memes/dance.gif',
      phrases: ['ТАНЦПОЛ ГОРИТ! 🕺', 'ПОШЛА ЖАРА! 🔥', 'ДВА КОТА В ДЕЛЕ! 🐾', 'ДИСКО-МУР 🪩'],
    },
    {
      id: 'happy',
      name: 'Хэппи Кот',
      emoji: '😻',
      badge: 'HAPPY CAT',
      gif: 'assets/memes/happy.gif',
      phrases: ['ХЭППИ ХЭППИ ХЭППИ! 😻', 'ПРЫГАЕМ ОТ РАДОСТИ! ✨', 'ЛУЧШАЯ ПЕСНЯ! 🎉', 'УРААА! 🐾'],
    },
    {
      id: 'rave',
      name: 'Рейв-кот',
      emoji: '🔥',
      badge: 'CAT RAVE',
      gif: 'assets/memes/rave.gif',
      phrases: ['ПОЙ ГРОМЧЕ! 🎤', 'РЕЙВ НА ПОЛНУЮ! ⚡', 'БИС! БИС! 🔥', 'РАЗНОС ЗАЛА! 🏆'],
    },
    {
      id: 'bongo',
      name: 'Бонго-кот',
      emoji: '🥁',
      badge: 'BONGO CAT',
      gif: 'assets/memes/bongo.gif',
      phrases: ['ТУЦ-ТУЦ! 🥁', 'ДАЙ РИТМА! ⚡', 'ЛАПКИ В ДЕЛЕ 🐾', 'БАРАБАНЬ! 🔥'],
    },
    {
      id: 'disco',
      name: 'Тусовка',
      emoji: '🎉',
      badge: 'PARTY CATS',
      gif: 'assets/memes/cat2.gif',
      phrases: ['ПРИПЕВ! ПОЁМ ВСЕ! 🎶', 'ЗВЕЗДА ВЕЧЕРА ⭐', 'ЧИСТЫЙ ВАЙБ ✨', 'ЗАЖИГАЕМ! 🔥'],
    },
    {
      id: 'maxwell',
      name: 'Максвелл',
      emoji: '🌀',
      badge: 'MAXWELL CAT',
      gif: 'assets/memes/maxwell.gif',
      phrases: ['КРУТИМСЯ ПОД БИТ! 🌀', 'МАКСВЕЛЛ ОДОБРЯЕТ 🐾', 'В ТАКТ! 🎶', 'ГИПНО-ВАЙБ ✨'],
    },
    {
      id: 'popcat',
      name: 'Поп-кот',
      emoji: '😮',
      badge: 'POP CAT',
      gif: 'assets/memes/popcat.gif',
      phrases: ['ПОП-ПОП-ПОП! 😮', 'ПОДПЕВАЮ! 🎤', 'ВОТ ЭТО НОТА! 🎵', 'ОГОНЬ! 🔥'],
    },
    {
      id: 'banana',
      name: 'Банан-кот',
      emoji: '🍌',
      badge: 'BANANA CAT',
      gif: 'assets/memes/banana.gif',
      phrases: ['БАНАН-ВАЙБ! 🍌', 'НЕ ПЛАЧЬ, ПОЙ! 🎤', 'ХИТЯРА! 🎶', 'СЛАДКИЙ ГОЛОС ✨'],
    },
    {
      id: 'vibing',
      name: 'Вайб-кот',
      emoji: '🎶',
      badge: 'CAT VIBING',
      gif: 'assets/memes/vibing.gif',
      phrases: ['ЧИСТЫЙ ВАЙБ ✨', 'КАЧАЕМ ГОЛОВОЙ! 🎧', 'В САМЫЙ РИТМ 🐾', 'КАЙФ! 🎶'],
    },
    {
      id: 'keyboard',
      name: 'Пианино-кот',
      emoji: '🎹',
      badge: 'KEYBOARD CAT',
      gif: 'assets/memes/keyboard.gif',
      phrases: ['МАЭСТРО ЗА КЛАВИШАМИ! 🎹', 'КЛАССИКА ЖАНРА! 🎶', 'ИГРАЙ, КОТЯ! ✨', 'ВИРТУОЗ! 🏆'],
    },
    {
      id: 'crazycat',
      name: 'Хакер-кот',
      emoji: '💻',
      badge: 'TURBO CAT',
      gif: 'assets/memes/crazycat.gif',
      phrases: ['БЫСТРЕЕ БИТА! ⚡', 'ТУРБО-РЕЖИМ! 💻', 'НЕ ОСТАНАВЛИВАЙСЯ! 🔥', 'ЛАПКИ-МОЛНИИ 🐾'],
    },
    {
      id: 'clapping',
      name: 'Аплодисменты',
      emoji: '👏',
      badge: 'CLAP CAT',
      gif: 'assets/memes/clapping.gif',
      phrases: ['БРАВО! 👏', 'ЗАЛ АПЛОДИРУЕТ! 🎉', 'ШИКАРНО СПЕТО! ✨', 'БИС! БИС! 🏆'],
    },
    {
      id: 'coolcat',
      name: 'Крутой кот',
      emoji: '😎',
      badge: 'COOL CAT',
      gif: 'assets/memes/coolcat.gif',
      phrases: ['ЧИСТЫЙ СТИЛЬ! 😎', 'КРУЧЕ НЕКУДА! 🔥', 'НА РАССЛАБОНЕ ✨', 'ТОП-УРОВЕНЬ 🎶'],
    },
    {
      id: 'screamcat',
      name: 'Вокал-кот',
      emoji: '🗣️',
      badge: 'HIGH NOTE',
      gif: 'assets/memes/screamcat.gif',
      phrases: ['ВОТ ЭТО НОТА!! 🎤', 'ПОЙ ГРОМЧЕ! 🗣️', 'С ДУШОЙ! 🔥', 'НА ВСЮ КОМНАТУ! 🎶'],
    },
    {
      id: 'champagne',
      name: 'Кошка с шампанским',
      emoji: '🥂',
      badge: '🥂 ЧИН-ЧИН!',
      gif: 'assets/memes/champagne-cat.gif?v=3',
      phrases: ['🥂 ЗА ВАШИ БАЛЛЫ!', '🥂 ЧИН-ЧИН!', '🥂 ДИ КАПРИО ОДОБРЯЕТ!', '🥂 ЗА КРАСИВЫЙ ГОЛОС!'],
    },
    {
      id: 'greyjudge',
      name: 'Кот-жюри',
      emoji: '🧐',
      badge: '🧐 ЖЮРИ СЧИТАЕТ',
      gif: 'assets/memes/grey-judge-cat.gif',
      phrases: ['🧐 СЧИТАЮ БАЛЛЫ...', '🧐 ХМ... +300 ИЛИ +200?', '🧐 СТРОГОЕ ЖЮРИ ДУМАЕТ...', '🧐 10 ИЗ 10!'],
    },
    {
      id: 'rock',
      name: 'Новогодний DJ',
      emoji: '🎄',
      badge: 'NEW YEAR DJ',
      svg: 'vibing',
      phrases: ['С НОВЫМ ГОДОМ! 🎄', 'ГОЛОС ГОДА 🏆', 'ХИТ ВЕЧЕРА! ✨', 'ПОЁМ ВСЕМ ЗАЛОМ! 🎤'],
    },
  ];

  const CHORUS_PARTY_IDS = ['djcat', 'rave', 'disco', 'dance', 'happy', 'keyboard', 'clapping', 'screamcat'];
  const CALM_SCORING_CATS = [
    {
      gif: 'assets/memes/grey-judge-cat.gif',
      alt: 'Серый кот-жюри подсчитывает баллы',
      badge: '🧐 ЖЮРИ СЧИТАЕТ',
      phrases: ['🧐 СЧИТАЮ БАЛЛЫ...', '🧐 ХМ... +300 ИЛИ +200?', '🧐 СТРОГОЕ ЖЮРИ НА МЕСТЕ!', '🧐 10 ИЗ 10!'],
    },
    {
      gif: 'assets/memes/champagne-cat.gif?v=3',
      alt: 'Кошка в смокинге с бокалом шампанского как Ди Каприо',
      badge: '🥂 ЗА БАЛЛЫ!',
      phrases: ['🥂 ЗА ВАШИ БАЛЛЫ!', '🥂 ЧИН-ЧИН!', '🥂 ДИ КАПРИО ОДОБРЯЕТ!', '🥂 ЗА ТАЛАНТ И ВАЙБ!'],
    },
  ];
  let calmScoringIdx = 0;
  const AUTO_SWITCH_MIN_MS = 15000;
  const AUTO_SWITCH_MAX_MS = 20000;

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
      <svg class="meme-cat-svg cat-vibing" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <radialGradient id="catHaloV" cx="50%" cy="54%" r="48%">
            <stop offset="0%" stop-color="#f6d07a" stop-opacity="0.38"/>
            <stop offset="55%" stop-color="#2ec4b6" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#07131e" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="furCream" cx="42%" cy="32%" r="68%">
            <stop offset="0%" stop-color="#fffdf8"/>
            <stop offset="65%" stop-color="#fef1dc"/>
            <stop offset="100%" stop-color="#e8c89e"/>
          </radialGradient>
          <linearGradient id="furGinger" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffb86c"/>
            <stop offset="55%" stop-color="#f28c45"/>
            <stop offset="100%" stop-color="#c96024"/>
          </linearGradient>
          <linearGradient id="furEarIn" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#fda4af"/>
            <stop offset="100%" stop-color="#fb7185"/>
          </linearGradient>
          <linearGradient id="goldMetal" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff6cc"/>
            <stop offset="45%" stop-color="#f6d07a"/>
            <stop offset="100%" stop-color="#b9831e"/>
          </linearGradient>
          <linearGradient id="velvetRed" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ff4d6d"/>
            <stop offset="55%" stop-color="#d62839"/>
            <stop offset="100%" stop-color="#8b1424"/>
          </linearGradient>
          <radialGradient id="eyeIris" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stop-color="#38f9d7"/>
            <stop offset="55%" stop-color="#0ea5a4"/>
            <stop offset="100%" stop-color="#0b2538"/>
          </radialGradient>
          <filter id="softDrop" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="3.5" flood-color="#030a12" flood-opacity="0.45"/>
          </filter>
        </defs>

        <!-- Warm Concert Halo -->
        <circle cx="100" cy="108" r="88" fill="url(#catHaloV)"/>

        <!-- Animated Swishing Fluffy Tail -->
        <g class="cat-tail">
          <path d="M138 158 C166 154, 182 132, 174 108 C170 96, 158 98, 160 112 C162 126, 152 140, 134 146 Z" fill="url(#furGinger)" stroke="#8c3b12" stroke-width="2.4" stroke-linejoin="round"/>
          <path d="M168 112 C171 114, 173 118, 172 121" stroke="#fff3db" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M162 126 C166 129, 167 132, 165 136" stroke="#fff3db" stroke-width="3.2" stroke-linecap="round"/>
        </g>

        <!-- Plump Body + Festive Scarf -->
        <g class="cat-body" filter="url(#softDrop)">
          <ellipse cx="100" cy="158" rx="44" ry="30" fill="url(#furCream)" stroke="#c79558" stroke-width="2.6"/>
          <!-- Soft ginger shoulder patches -->
          <path d="M62 144 C70 132, 82 132, 86 142 C76 148, 68 152, 62 144 Z" fill="url(#furGinger)" opacity="0.85"/>
          <path d="M138 144 C130 132, 118 132, 114 142 C124 148, 132 152, 138 144 Z" fill="url(#furGinger)" opacity="0.85"/>
          <!-- Fluffy cream chest tuft -->
          <path d="M84 146 Q92 162 100 154 Q108 162 116 146" fill="#fffdf8" opacity="0.9"/>
          <!-- Cozy Velvet Scarf -->
          <path d="M62 140 Q100 158 138 140 Q142 150 135 154 Q100 172 65 154 Q58 150 62 140 Z" fill="url(#velvetRed)" stroke="#7a1120" stroke-width="2"/>
          <path d="M72 148 Q100 161 128 148" fill="none" stroke="#ffe6a3" stroke-width="2.2" stroke-dasharray="5 5" stroke-linecap="round"/>
          <!-- Scarf tail -->
          <path d="M114 152 L126 176 L114 179 L105 156 Z" fill="url(#velvetRed)" stroke="#7a1120" stroke-width="1.8" stroke-linejoin="round"/>
          <line x1="115" y1="175" x2="124" y2="173" stroke="#ffe6a3" stroke-width="2.4" stroke-linecap="round"/>
        </g>

        <!-- Head Group (bobs & tilts to the beat!) -->
        <g class="cat-head" filter="url(#softDrop)">
          <!-- Golden Headphone Band -->
          <path d="M44 102 C44 40, 156 40, 156 102" fill="none" stroke="url(#goldMetal)" stroke-width="10" stroke-linecap="round"/>
          <path d="M48 98 C48 47, 152 47, 152 98" fill="none" stroke="#fff8d6" stroke-width="2.5" stroke-linecap="round" opacity="0.7"/>

          <!-- Left & Right Expressive Ears -->
          <g class="cat-ear-left">
            <path d="M54 84 C44 62, 46 38, 56 36 C66 34, 80 50, 84 64 Z" fill="url(#furGinger)" stroke="#8c3b12" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M58 74 C53 60, 54 46, 59 45 C65 44, 74 55, 76 64 Z" fill="url(#furEarIn)"/>
            <path d="M59 68 Q64 62 69 65" fill="none" stroke="#fff5eb" stroke-width="2.2" stroke-linecap="round"/>
          </g>
          <g class="cat-ear-right">
            <path d="M146 84 C156 62, 154 38, 144 36 C134 34, 120 50, 116 64 Z" fill="url(#furGinger)" stroke="#8c3b12" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M142 74 C147 60, 146 46, 141 45 C135 44, 126 55, 124 64 Z" fill="url(#furEarIn)"/>
            <path d="M141 68 Q136 62 131 65" fill="none" stroke="#fff5eb" stroke-width="2.2" stroke-linecap="round"/>
          </g>

          <!-- Fluffy Head Silhouette (cheeks + crown) -->
          <path d="M50 104 C48 72, 70 54, 100 54 C130 54, 152 72, 150 104 C152 128, 130 144, 100 144 C70 144, 48 128, 50 104 Z" fill="url(#furCream)" stroke="#c79558" stroke-width="2.6"/>

          <!-- Ginger Forehead Patch & Tabby Stripes -->
          <path d="M64 64 C76 54, 124 54, 136 64 C128 80, 112 74, 100 80 C88 74, 72 80, 64 64 Z" fill="url(#furGinger)" opacity="0.92"/>
          <path d="M92 58 L95 72 M100 56 L100 73 M108 58 L105 72" stroke="#b44f1a" stroke-width="2.8" stroke-linecap="round" opacity="0.7"/>

          <!-- Velvet Santa Hat with Swinging Pom-Pom -->
          <g class="cat-hat">
            <path d="M64 64 C76 22, 134 18, 152 54 C134 56, 112 64, 64 64 Z" fill="url(#velvetRed)" stroke="#7a1120" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M78 52 C88 34, 116 32, 132 45" fill="none" stroke="#ff8fa3" stroke-width="2.5" stroke-linecap="round" opacity="0.55"/>
            <!-- Fluffy scalloped trim -->
            <rect x="60" y="55" width="76" height="14" rx="7" fill="#fffaf0" stroke="#e5c799" stroke-width="2"/>
            <g class="cat-hat-pom">
              <circle cx="154" cy="54" r="11" fill="#fffaf0" stroke="#e5c799" stroke-width="2"/>
              <circle cx="151" cy="50" r="3" fill="#ffffff"/>
            </g>
          </g>

          <!-- Studio DJ Earcups with Pulsing Equalizer LED -->
          <rect x="33" y="82" width="18" height="38" rx="9" fill="url(#goldMetal)" stroke="#1e293b" stroke-width="2.2"/>
          <rect x="149" y="82" width="18" height="38" rx="9" fill="url(#goldMetal)" stroke="#1e293b" stroke-width="2.2"/>
          <rect x="39" y="90" width="6" height="22" rx="3" fill="#07131e"/>
          <rect x="155" y="90" width="6" height="22" rx="3" fill="#07131e"/>
          <circle class="cat-led" cx="42" cy="101" r="4.2" fill="#38f9d7"/>
          <circle class="cat-led" cx="158" cy="101" r="4.2" fill="#38f9d7"/>

          <!-- Eyes: Sparkling Open (Idle) & Joyful Curved (Dancing) -->
          <g class="cat-eyes-open">
            <ellipse cx="77" cy="102" rx="9.5" ry="10.5" fill="#132234"/>
            <ellipse cx="77" cy="103" rx="7.2" ry="8" fill="url(#eyeIris)"/>
            <ellipse cx="77" cy="103" rx="4.2" ry="5.2" fill="#07111c"/>
            <circle cx="73.5" cy="98.5" r="3.1" fill="#ffffff"/>
            <circle cx="80.5" cy="106.5" r="1.4" fill="#ffffff" opacity="0.85"/>

            <ellipse cx="123" cy="102" rx="9.5" ry="10.5" fill="#132234"/>
            <ellipse cx="123" cy="103" rx="7.2" ry="8" fill="url(#eyeIris)"/>
            <ellipse cx="123" cy="103" rx="4.2" ry="5.2" fill="#07111c"/>
            <circle cx="119.5" cy="98.5" r="3.1" fill="#ffffff"/>
            <circle cx="126.5" cy="106.5" r="1.4" fill="#ffffff" opacity="0.85"/>
          </g>
          <g class="cat-eyes-happy">
            <path d="M67 104 Q77 92 87 104" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"/>
            <path d="M113 104 Q123 92 133 104" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"/>
          </g>

          <!-- Chorus Party Sunglasses (drop in during Chorus!) -->
          <g class="cat-chorus-shades">
            <rect x="60" y="92" width="34" height="20" rx="8" fill="#0b1526" stroke="#f6d07a" stroke-width="2.6"/>
            <rect x="106" y="92" width="34" height="20" rx="8" fill="#0b1526" stroke="#f6d07a" stroke-width="2.6"/>
            <line x1="94" y1="100" x2="106" y2="100" stroke="#f6d07a" stroke-width="3"/>
            <path d="M66 98 L75 96 L69 107 Z" fill="#38f9d7" opacity="0.55"/>
            <path d="M112 98 L121 96 L115 107 Z" fill="#ff4d6d" opacity="0.55"/>
          </g>

          <!-- Rosy Cheeks -->
          <ellipse cx="64" cy="115" rx="8.5" ry="4.5" fill="#fb7185" opacity="0.45"/>
          <ellipse cx="136" cy="115" rx="8.5" ry="4.5" fill="#fb7185" opacity="0.45"/>

          <!-- Cute Nose & Expressive :3 Smile -->
          <path d="M95 111 Q100 109 105 111 Q102 116 100 117 Q98 116 95 111 Z" fill="#fb7185"/>
          <path d="M89 120 Q95 127 100 119 Q105 127 111 120" fill="none" stroke="#3b2616" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Whiskers -->
          <path d="M51 112 L66 114 M49 120 L65 119 M149 112 L134 114 M151 120 L135 119" stroke="#b08b63" stroke-width="2.1" stroke-linecap="round"/>
        </g>

        <!-- Left Paw holding Golden Retro Mic -->
        <g class="cat-paw-left" filter="url(#softDrop)">
          <g class="cat-mic">
            <rect x="44" y="138" width="7" height="22" rx="3.5" fill="#1e293b" stroke="#f6d07a" stroke-width="1.5" transform="rotate(-18 47 149)"/>
            <ellipse cx="42" cy="129" rx="9" ry="11" fill="url(#goldMetal)" stroke="#1e293b" stroke-width="2" transform="rotate(-18 42 129)"/>
            <line x1="35" y1="128" x2="49" y2="124" stroke="#7c5210" stroke-width="1.6"/>
            <line x1="36" y1="133" x2="50" y2="129" stroke="#7c5210" stroke-width="1.6"/>
          </g>
          <ellipse cx="56" cy="156" rx="14" ry="11" fill="url(#furCream)" stroke="#c79558" stroke-width="2.4"/>
          <circle cx="52" cy="154" r="2.4" fill="#fda4af"/>
          <circle cx="57" cy="152" r="2.4" fill="#fda4af"/>
          <circle cx="62" cy="154" r="2.4" fill="#fda4af"/>
          <ellipse cx="57" cy="158" rx="4.5" ry="3" fill="#fda4af"/>
        </g>

        <!-- Right Paw waving to the beat -->
        <g class="cat-paw-right" filter="url(#softDrop)">
          <ellipse cx="144" cy="152" rx="14" ry="11" fill="url(#furCream)" stroke="#c79558" stroke-width="2.4" transform="rotate(-18 144 152)"/>
          <circle cx="139" cy="148" r="2.4" fill="#fda4af"/>
          <circle cx="144" cy="146" r="2.4" fill="#fda4af"/>
          <circle cx="149" cy="148" r="2.4" fill="#fda4af"/>
          <ellipse cx="144" cy="153" rx="4.5" ry="3" fill="#fda4af"/>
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
    mode: 'djcat',
    enabled: true,
    autoCycle: true,
    isPlaying: false,
    isChorus: false,
    customGifUrl: null,
    lastEnergy: 0,
    lastParticleTs: 0,
    lastBubbleTs: 0,
    bubbleTimerId: null,
    autoRotateTimerId: null,
    catSwitchTimerId: null,
    recentModeIds: [],
    elStage: null,
    elVisual: null,
    elBubble: null,
    elParticles: null,
    elAurora: null,
    elSingCard: null,
    elMobileMini: null,
  };

  function pickNextRandomModeId(preferredPool = null) {
    const allIds = Array.isArray(preferredPool) && preferredPool.length > 0
      ? preferredPool
      : CAT_MODES.map((m) => m.id);
    // Avoid repeating the current cat or recently shown cats until the deck cycles
    let candidates = allIds.filter((id) => id !== vibe.mode && !vibe.recentModeIds.includes(id));
    if (candidates.length === 0) {
      vibe.recentModeIds = [vibe.mode];
      candidates = allIds.filter((id) => id !== vibe.mode);
    }
    if (candidates.length === 0) return allIds[0];
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    vibe.recentModeIds.push(picked);
    if (vibe.recentModeIds.length > Math.max(4, allIds.length - 2)) {
      vibe.recentModeIds.shift();
    }
    return picked;
  }

  function clearCatSwitchTimer() {
    if (vibe.catSwitchTimerId) {
      clearTimeout(vibe.catSwitchTimerId);
      vibe.catSwitchTimerId = null;
    }
  }

  function scheduleNextCatSwitch() {
    clearCatSwitchTimer();
    if (!vibe.isPlaying || !vibe.autoCycle || vibe.customGifUrl) return;
    const delayMs = AUTO_SWITCH_MIN_MS + Math.floor(Math.random() * (AUTO_SWITCH_MAX_MS - AUTO_SWITCH_MIN_MS));
    vibe.catSwitchTimerId = setTimeout(() => {
      if (!vibe.isPlaying || !vibe.autoCycle || vibe.customGifUrl) return;
      const pool = vibe.isChorus ? CHORUS_PARTY_IDS : null;
      const nextId = pickNextRandomModeId(pool);
      vibe.mode = nextId;
      renderCatVisual(null, true);
      if (vibe.enabled) {
        const m = getModeObj(nextId);
        const phrases = vibe.isChorus ? CHORUS_PHRASES : m.phrases;
        showBubble(phrases[Math.floor(Math.random() * phrases.length)], vibe.isChorus ? 'emerald' : 'gold', 2100);
        spawnBurst(vibe.isChorus ? 6 : 4);
      }
      scheduleNextCatSwitch();
    }, delayMs);
  }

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

  function renderCatVisual(emotionOverride = null, animateSwap = false) {
    if (!vibe.elVisual) return;
    const modeObj = getModeObj();
    const renderMarkup = () => {
      if (vibe.customGifUrl) {
        return `<img src="${vibe.customGifUrl}" alt="Танцующий мем" class="meme-cat-custom-gif" />`;
      }
      if (emotionOverride === 'calm') {
        const calmCat = CALM_SCORING_CATS[calmScoringIdx % CALM_SCORING_CATS.length];
        return `<img src="${calmCat.gif}" alt="${calmCat.alt}" class="meme-cat-gif-box" />`;
      }
      if (emotionOverride === 'confused') {
        return `<img src="assets/memes/huh.gif" alt="Озадаченный кот" class="meme-cat-gif-box" />`;
      }
      if (emotionOverride === 'celebrate') {
        return `<img src="assets/memes/happy.gif" alt="Радостный кот" class="meme-cat-gif-box" />`;
      }
      if (emotionOverride === 'chorus-party') {
        const partyMode = getModeObj(CHORUS_PARTY_IDS.includes(vibe.mode) ? vibe.mode : pickNextRandomModeId(CHORUS_PARTY_IDS));
        return `<img src="${partyMode.gif || 'assets/memes/djcat.gif'}" alt="${partyMode.name}" class="meme-cat-gif-box" />`;
      }
      if (modeObj.gif) {
        return `<img src="${modeObj.gif}" alt="${modeObj.name}" class="meme-cat-gif-box" />`;
      }
      return CAT_SVGS[modeObj.svg || vibe.mode] || CAT_SVGS.vibing;
    };
    const html = renderMarkup();
    vibe.elVisual.innerHTML = html;

    if (animateSwap) {
      vibe.elVisual.classList.remove('cat-swap-pop');
      void vibe.elVisual.offsetWidth;
      vibe.elVisual.classList.add('cat-swap-pop');
    }

    // Also update mobile spectator mini cat if present
    if (vibe.elMobileMini) {
      vibe.elMobileMini.innerHTML = html;
    }

    // Update active mode pills
    document.querySelectorAll('[data-cat-mode]').forEach((btn) => {
      btn.classList.toggle('active', !vibe.customGifUrl && btn.dataset.catMode === vibe.mode);
    });

    const badge = $('meme-cat-badge');
    if (badge) {
      if (vibe.customGifUrl) badge.textContent = 'СВОЙ GIF';
      else if (emotionOverride === 'calm') badge.textContent = CALM_SCORING_CATS[calmScoringIdx % CALM_SCORING_CATS.length].badge;
      else if (emotionOverride === 'confused') badge.textContent = 'ЧТО ЭТО БЫЛО?!';
      else if (emotionOverride === 'celebrate') badge.textContent = 'ХЭППИ КОТ!';
      else badge.textContent = modeObj.badge;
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
    if (modeId === 'next') {
      modeId = pickNextRandomModeId();
    }
    if (!CAT_MODES.some((m) => m.id === modeId)) return;
    vibe.mode = modeId;
    vibe.customGifUrl = null;
    savePrefs();
    renderCatVisual(null, true);
    if (vibe.isPlaying && vibe.autoCycle) {
      scheduleNextCatSwitch();
    }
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
      vibe.elStage.classList.toggle('is-calm', !vibe.isPlaying);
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
    clearCatSwitchTimer();

    if (vibe.isPlaying) {
      // Pick a playful tempo CSS variable from song BPM if available
      const bpm = Math.max(85, Math.min(165, Number(song?.bpm) || 120));
      const beatSec = (60 / bpm).toFixed(3);
      if (vibe.elStage) vibe.elStage.style.setProperty('--beat-dur', `${beatSec}s`);
      if (vibe.elMobileMini) vibe.elMobileMini.style.setProperty('--beat-dur', `${beatSec}s`);

      // Start each new song with a fresh meme cat if auto-cycle is enabled
      if (vibe.autoCycle && !vibe.customGifUrl) {
        vibe.mode = pickNextRandomModeId();
        renderCatVisual(null, true);
      }

      const m = getModeObj();
      showBubble(m.phrases[Math.floor(Math.random() * m.phrases.length)], 'gold', 2200);
      spawnBurst(5);

      // Auto-rotate meme cats every 15-20 seconds during playback!
      scheduleNextCatSwitch();

      // Periodic cheerful encouragement while song plays
      vibe.autoRotateTimerId = setInterval(() => {
        if (!vibe.isPlaying || !vibe.enabled) return;
        const pool = vibe.isChorus ? CHORUS_PHRASES : getModeObj().phrases;
        showBubble(pool[Math.floor(Math.random() * pool.length)], vibe.isChorus ? 'emerald' : 'gold', 2000);
        spawnBurst(vibe.isChorus ? 5 : 3);
      }, 9500);
    } else {
      updateAudioEnergy(0);
      // Alternate calmly between Grey Jury Judge Cat & White Gatsby Champagne Cat during score counting!
      calmScoringIdx = (calmScoringIdx + 1) % CALM_SCORING_CATS.length;
      const calmCat = CALM_SCORING_CATS[calmScoringIdx];
      if (!vibe.customGifUrl) {
        renderCatVisual('calm', true);
      }
      showBubble(calmCat.phrases[Math.floor(Math.random() * calmCat.phrases.length)], 'gold', 3000);
    }
  }

  function setChorus(isChorus) {
    const next = Boolean(isChorus) && vibe.isPlaying;
    if (next === vibe.isChorus) return;
    vibe.isChorus = next;
    if (vibe.elStage) vibe.elStage.classList.toggle('is-chorus', next);
    if (vibe.elAurora) vibe.elAurora.classList.toggle('is-chorus', next);
    if (!vibe.customGifUrl) {
      renderCatVisual(next ? 'chorus-party' : null);
    }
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
      if (!vibe.customGifUrl) {
        renderCatVisual('celebrate', true);
        setTimeout(() => { if (!vibe.isPlaying) renderCatVisual('calm', false); }, 3200);
      }
      showBubble(pts >= 300 ? '🏆 ЛЕГЕНДАРНО! +300!' : '👏 ОГОНЬ! +200!', 'gold', 2400);
      spawnBurst(6, ['🏆', '✨', '⭐']);
    } else if (pts > 0) {
      showBubble('😺 НЕПЛОХО! +100!', 'gold', 1900);
      spawnBurst(3);
    } else {
      if (!vibe.customGifUrl) {
        renderCatVisual('confused', true);
        setTimeout(() => { if (!vibe.isPlaying) renderCatVisual('calm', false); }, 3400);
      }
      showBubble('👀 ЧТО ЭТО БЫЛО?! 0 БАЛЛОВ!', 'crimson', 2400);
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

    // Click on the cat itself -> switch to the next funny meme cat + hype jump!
    if (vibe.elVisual) {
      vibe.elVisual.addEventListener('click', () => {
        if (!vibe.enabled) return;
        if (!vibe.customGifUrl) {
          vibe.mode = pickNextRandomModeId();
          renderCatVisual(null, true);
          if (vibe.isPlaying && vibe.autoCycle) scheduleNextCatSwitch();
        }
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

    // Mobile Spectator / Jury quick reaction stickers -> explode LIVE on TV!
    let reactTimer = null;
    document.querySelectorAll('[data-mreact]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.dataset.mreact || '🔥 ОГОНЬ!';
        const tone = btn.dataset.mtone || 'pink';
        if (window.lobbyManager?.sendReaction) {
          window.lobbyManager.sendReaction(text, tone);
        }
        const pop = $('mobile-react-pop');
        if (pop) {
          pop.textContent = `${text} → на ТВ!`;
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

  /* ---------------- Exploding Live TV Jury / Spectator Reactions ---------------- */
  let tvReactCount = 0;
  function spawnTvReaction(text, authorName = '', tone = 'pink') {
    const layer = $('tv-reactions-layer');
    if (!layer || !text) return;
    // Cap simultaneous active bursts so TV stays crisp 60fps even during reaction storms
    if (layer.children.length > 24) {
      layer.firstElementChild?.remove();
    }

    const burst = document.createElement('div');
    const cleanTone = ['pink', 'purple', 'yellow', 'green', 'gold', 'crimson'].includes(tone) ? tone : 'pink';
    burst.className = `tv-react-burst tone-${cleanTone}`;

    // Place dynamically along left/right/upper-lower zones so reactions explode dramatically across TV without blocking center line!
    tvReactCount++;
    const lane = tvReactCount % 4;
    let leftPct = 10 + Math.random() * 20;
    let topPct = 16 + Math.random() * 62;
    if (lane === 1) {
      leftPct = 66 + Math.random() * 22;
      topPct = 14 + Math.random() * 64;
    } else if (lane === 2) {
      leftPct = 24 + Math.random() * 48;
      topPct = 10 + Math.random() * 14;
    } else if (lane === 3) {
      leftPct = 20 + Math.random() * 52;
      topPct = 74 + Math.random() * 12;
    }
    const tiltDeg = ((Math.random() - 0.5) * 18).toFixed(1);
    burst.style.left = `${leftPct.toFixed(1)}%`;
    burst.style.top = `${topPct.toFixed(1)}%`;
    burst.style.setProperty('--r-tilt', `${tiltDeg}deg`);

    const badge = document.createElement('div');
    badge.className = 'tv-react-badge';
    badge.textContent = String(text).slice(0, 26);
    burst.appendChild(badge);

    if (authorName) {
      const auth = document.createElement('div');
      auth.className = 'tv-react-author';
      auth.textContent = String(authorName).slice(0, 18);
      burst.appendChild(auth);
    }

    // 10 outward exploding spark emojis / confetti dots!
    const sparkIcons = cleanTone === 'pink'
      ? ['🔥', '💥', '✨', '⚡']
      : cleanTone === 'purple'
        ? ['🎉', '⭐', '✨', '💜']
        : cleanTone === 'yellow'
          ? ['😂', '🤣', '✨', '💥']
          : cleanTone === 'green'
            ? ['👏', '🌟', '✨', '💚']
            : cleanTone === 'gold'
              ? ['🥂', '✨', '💛', '🎆']
              : ['❤️', '🔥', '✨', '💥'];

    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('span');
      sp.className = 'tv-react-spark';
      sp.textContent = sparkIcons[i % sparkIcons.length];
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
      const dist = 62 + Math.random() * 68;
      sp.style.setProperty('--sx', `${(Math.cos(angle) * dist).toFixed(0)}px`);
      sp.style.setProperty('--sy', `${(Math.sin(angle) * dist).toFixed(0)}px`);
      burst.appendChild(sp);
    }

    layer.appendChild(burst);
    setTimeout(() => burst.remove(), 2350);
  }

  window.stageVibe = {
    init,
    setMode,
    setPlaying,
    setChorus,
    triggerHit,
    triggerAward,
    updateAudioEnergy,
    spawnTvReaction,
    setTheme: applyTheme,
    getVisualizerPalette: () => THEME_PALETTES[currentTheme] || THEME_PALETTES.classic,
  };

  document.addEventListener('DOMContentLoaded', init);
})();
