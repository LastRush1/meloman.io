/* =========================================================
   Новогодний Меломан — Поиск оригинальных текстов (LRCLIB)
   и автоматический разбор неизвестных песен на пропуски и замены
   ========================================================= */

(() => {
  'use strict';

  const RU_FUNNY_SWAPS = [
    'мандарин', 'холодильник', 'тапочек', 'снеговик', 'пельмень', 'чайник',
    'пингвин', 'диван', 'бутерброд', 'валенок', 'кактус', 'огурец',
    'сковородка', 'пицца', 'компот', 'чебурек', 'самокат', 'пылесос',
  ];

  const EN_FUNNY_SWAPS = [
    'banana', 'penguin', 'pizza', 'potato', 'broccoli', 'pancake',
    'snowman', 'toaster', 'sandwich', 'cookie', 'noodle', 'unicorn',
  ];

  const STOP_WORDS = new Set([
    'чтобы', 'когда', 'потом', 'теперь', 'очень', 'только', 'просто', 'будет', 'этого',
    'меня', 'тебя', 'себя', 'если', 'даже', 'ведь', 'здесь', 'туда', 'сюда', 'через',
    'that', 'this', 'with', 'from', 'they', 'them', 'have', 'will', 'your', 'just', 'like', 'what', 'when', 'know',
  ]);

  /**
   * Fetch lyrics from LRCLIB (open, CORS-enabled, huge RU + EN catalog)
   * with fallback to lyrics.ovh.
   */
  async function fetchOriginalLyrics(artist, title) {
    const q = `${artist || ''} ${title || ''}`.trim();
    if (!q) return null;

    // 1. Try LRCLIB
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const items = await res.json();
        const match = Array.isArray(items)
          ? items.find((it) => it.plainLyrics && it.plainLyrics.trim().length > 40)
          : null;
        if (match) {
          return pickBestFourLines(match.plainLyrics);
        }
      }
    } catch (_) {}

    // 2. Fallback to lyrics.ovh
    if (artist && title) {
      try {
        const res = await fetch(
          `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.lyrics) {
            return pickBestFourLines(data.lyrics);
          }
        }
      } catch (_) {}
    }

    return null;
  }

  /**
   * Picks 4 clean, memorable lines (prefers repeated chorus or middle verse).
   */
  function pickBestFourLines(plainLyrics) {
    const rawLines = String(plainLyrics || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 10 && !/^\[.*\]$/.test(l) && !/^paroles de/i.test(l));

    if (rawLines.length <= 4) return rawLines.join('\n');

    // Look for a line that repeats (often the chorus!)
    const counts = new Map();
    rawLines.forEach((l) => {
      const key = l.toLowerCase().replace(/[^a-zа-яё0-9]/gi, '');
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    let startIdx = Math.min(4, Math.max(0, rawLines.length - 4));
    for (let i = 0; i <= rawLines.length - 4; i++) {
      const key = rawLines[i].toLowerCase().replace(/[^a-zа-яё0-9]/gi, '');
      if ((counts.get(key) || 0) >= 2) {
        startIdx = i;
        break;
      }
    }

    return rawLines.slice(startIdx, startIdx + 4).join('\n');
  }

  /**
   * Converts 2-6 plain lyric lines into Round 1/3/4 gapLines & Round 2 swapLines.
   */
  function buildTasksFromPlainLyrics(rawText) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 6);

    if (lines.length === 0) {
      return {
        gapLines: ['Спойте любимую строчку этой {{песни}}!'],
        swapLines: ['Спойте любимую строчку этой {{пиццы|песни}}!'],
      };
    }

    const joined = lines.join(' ');
    const isEn = (joined.match(/[a-zA-Z]/g) || []).length > (joined.match(/[а-яА-ЯёЁ]/g) || []).length;
    const swapBank = isEn ? [...EN_FUNNY_SWAPS] : [...RU_FUNNY_SWAPS];

    const gapLines = [];
    const swapLines = [];
    const usedWords = new Set();

    lines.forEach((line, idx) => {
      // Never put a blank/swap on a 1-2 word line (no context!)
      const allWords = line.match(/[a-zA-Zа-яА-ЯёЁ]{2,}/g) || [];
      if (allWords.length < 3 || line.trim().length < 14) {
        gapLines.push(line);
        swapLines.push(line);
        return;
      }

      // Find candidate words (length >= 4, not stop words, and NOT already blanked!)
      const wordMatches = [...line.matchAll(/[a-zA-Zа-яА-ЯёЁ]{4,}/g)];
      const candidates = wordMatches.filter(
        (m) => !STOP_WORDS.has(m[0].toLowerCase()) && !usedWords.has(m[0].toLowerCase())
      );
      const chosen = candidates.length > 0
        ? candidates[candidates.length - 1]
        : null;

      if (!chosen) {
        gapLines.push(line);
        swapLines.push(line);
        return;
      }

      const word = chosen[0];
      usedWords.add(word.toLowerCase());
      const start = chosen.index;
      const end = start + word.length;
      const funny = swapBank[(idx * 3 + Math.floor(Math.random() * swapBank.length)) % swapBank.length];

      gapLines.push(`${line.slice(0, start)}{{${word}}}${line.slice(end)}`);
      swapLines.push(`${line.slice(0, start)}{{${funny}|${word}}}${line.slice(end)}`);
    });

    return { gapLines, swapLines };
  }

  /**
   * Match an uploaded MP3 filename to an existing song in SONGS_POOL.
   */
  function matchFilenameToSong(filename, songs) {
    const base = filename
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[_\-]+/g, ' ')
      .replace(/[^a-zа-я0-9\s]/g, ' ')
      .trim();

    if (!base) return null;

    // 1. Exact ID match
    const byId = songs.find((s) => base.replace(/\s+/g, '-') === s.id || base.includes(s.id.replace(/-/g, ' ')));
    if (byId) return byId;

    // 2. Title match
    let best = null;
    let bestScore = 0;
    for (const s of songs) {
      const titleNorm = s.title.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s]/g, ' ').trim();
      const titleWords = titleNorm.split(/\s+/).filter((w) => w.length >= 3);
      if (titleWords.length === 0) continue;
      let hits = 0;
      for (const w of titleWords) {
        if (base.includes(w)) hits++;
      }
      const ratio = hits / titleWords.length;
      if (ratio >= 0.65 && ratio > bestScore) {
        bestScore = ratio;
        best = s;
      }
    }
    return best;
  }

  /**
   * Smart parser for arbitrary MP3 filenames:
   * e.g. "01. Король и Шут - Лесник (минус) [320kbps].mp3" -> { artist: "Король и Шут", title: "Лесник" }
   */
  function parseMp3Filename(filename) {
    let clean = String(filename || '')
      .replace(/\.(mp3|wav|ogg|m4a|flac)$/i, '')
      .replace(/^\d{1,3}[\.\)\-\s_]+/, '')
      .replace(/(?:\(|\[)?\s*(?:минус|минусовка|minus|karaoke|караоке|instrumental|инструментал|back|бэк|320\s*kbps|128\s*kbps|original|оригинал)\s*(?:\)|\])?/gi, '')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!clean) return { artist: '', title: 'Без названия' };

    const sepMatch = clean.match(/\s[-–—]\s/);
    if (sepMatch) {
      const idx = sepMatch.index;
      const artist = clean.slice(0, idx).trim();
      const title = clean.slice(idx + sepMatch[0].length).trim();
      if (artist && title) return { artist, title };
    }

    return { artist: '', title: clean };
  }

  /**
   * Fetch audio file list from a public Google Drive folder using Google Drive API v3 key.
   */
  async function fetchGoogleDriveFolderFiles(folderUrlOrId, apiKey) {
    const raw = String(folderUrlOrId || '').trim();
    const m = raw.match(/folders\/([a-zA-Z0-9_-]+)/);
    const folderId = m ? m[1] : raw;
    if (!folderId || !apiKey) {
      throw new Error('Укажите ссылку/ID папки Google Диска и API-ключ.');
    }

    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const fields = encodeURIComponent('files(id,name,mimeType)');
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&pageSize=200&key=${encodeURIComponent(apiKey.trim())}`;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Google Drive API вернул ошибку ${res.status}. Проверьте ключ и доступ к папке («Все, у кого есть ссылка»).`);
    }
    const data = await res.json();
    return (data.files || [])
      .filter((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f.name) || (f.mimeType || '').startsWith('audio/'))
      .map((f) => ({
        fileName: f.name,
        url: `https://drive.google.com/uc?export=download&id=${f.id}`,
      }));
  }

  /**
   * Parse LRC syncedLyrics string ("[mm:ss.xx] line text") into sorted [{ time, text }].
   */
  function parseLrcText(lrcStr) {
    const entries = [];
    const lines = String(lrcStr || '').split(/\r?\n/);
    for (const raw of lines) {
      const matches = [...raw.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      if (matches.length === 0) continue;
      const text = raw.replace(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, '').trim();
      if (!text) continue;
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const fracRaw = m[3] || '0';
        const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
        entries.push({ time: min * 60 + sec + frac, text });
      }
    }
    entries.sort((a, b) => a.time - b.time);
    return entries;
  }

  const syncedLrcCache = new Map();

  /**
   * Fetch synced LRC lyrics from LRCLIB (cached by artist + title).
   * Returns [{ time, endTime, text }, ...] or null.
   */
  async function fetchSyncedLyrics(artist, title) {
    const cleanTitle = String(title || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const cleanArtist = String(artist || '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/к\/ф|м\/ф|новогодняя классика/gi, '')
      .trim();
    const key = `${cleanArtist.toLowerCase()}|${cleanTitle.toLowerCase()}`;
    if (!cleanTitle) return null;
    if (syncedLrcCache.has(key)) return syncedLrcCache.get(key);

    const q = `${cleanArtist} ${cleanTitle}`.trim();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const items = await res.json();
        const match = Array.isArray(items)
          ? items.find((it) => it.syncedLyrics && it.syncedLyrics.trim().length > 30)
          : null;
        if (match) {
          const parsed = parseLrcText(match.syncedLyrics);
          if (parsed.length >= 2) {
            for (let i = 0; i < parsed.length; i++) {
              const nextTime = i + 1 < parsed.length ? parsed[i + 1].time : parsed[i].time + 4.5;
              parsed[i].endTime = Math.max(parsed[i].time + 1.2, Math.min(parsed[i].time + 9, nextTime));
            }
            syncedLrcCache.set(key, parsed);
            return parsed;
          }
        }
      }
    } catch (_) {}

    syncedLrcCache.set(key, null);
    return null;
  }

  /**
   * Align an array of game lines (gapLines or swapLines) against parsed LRC entries.
   * Returns an array of { startTime, endTime } of the same length as gameLines, or null if no confident match.
   */
  function alignLinesWithLrc(gameLines, lrcEntries) {
    if (!Array.isArray(gameLines) || gameLines.length === 0 || !Array.isArray(lrcEntries) || lrcEntries.length === 0) {
      return null;
    }

    const norm = (s) =>
      String(s || '')
        .replace(/\{\{[^|}]+\|([^}]+)\}\}/g, '$1')
        .replace(/\{\{([^}]+)\}\}/g, '$1')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[^a-zа-я0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const similarity = (a, b) => {
      const wa = new Set(a.split(' ').filter((w) => w.length >= 2));
      const wb = new Set(b.split(' ').filter((w) => w.length >= 2));
      if (wa.size === 0 || wb.size === 0) return 0;
      let hit = 0;
      wa.forEach((w) => { if (wb.has(w)) hit++; });
      return hit / Math.max(wa.size, wb.size);
    };

    const normGame = gameLines.map(norm);
    const normLrc = lrcEntries.map((e) => norm(e.text));

    // Find best contiguous window in LRC matching gameLines
    let bestStart = -1;
    let bestAvg = 0;
    for (let i = 0; i <= normLrc.length - normGame.length; i++) {
      let sum = 0;
      for (let j = 0; j < normGame.length; j++) {
        sum += similarity(normGame[j], normLrc[i + j]);
      }
      const avg = sum / normGame.length;
      if (avg > bestAvg) {
        bestAvg = avg;
        bestStart = i;
      }
    }

    if (bestStart === -1 || bestAvg < 0.35) return null;

    return gameLines.map((_, j) => ({
      startTime: lrcEntries[bestStart + j].time,
      endTime: lrcEntries[bestStart + j].endTime,
    }));
  }

  const fullKaraokeCache = new Map();

  /**
   * Fetch Verse 1 (with gaps/swaps) + Chorus (clean sing-along, no blanks!) from LRCLIB.
   * When targetDurationSec > 0 (from a real full MP3), matches the exact release by duration!
   * Returns { items: [{ text, section: 'verse'|'chorus', startTime?, endTime? }], hasLrcTimings: boolean, matchedDuration?: number } or null.
   */
  async function fetchKaraokeVerseAndChorus(artist, title, fallbackGameLines = [], isSwapRound = false, targetDurationSec = 0) {
    const cleanTitle = String(title || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const cleanArtist = String(artist || '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/к\/ф|м\/ф|новогодняя классика/gi, '')
      .trim();
    const durBucket = targetDurationSec > 10 ? Math.round(targetDurationSec) : 0;
    const cacheKey = `${cleanArtist.toLowerCase()}|${cleanTitle.toLowerCase()}|${durBucket}`;
    if (!cleanTitle) return null;

    let rawRecord = fullKaraokeCache.get(cacheKey);
    if (rawRecord === undefined) {
      rawRecord = null;

      // 1. Exact LRCLIB /api/get by artist + title + exact MP3 duration!
      if (durBucket > 10 && cleanArtist && cleanTitle) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4000);
          const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}&duration=${durBucket}`;
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(timer);
          if (res.ok) {
            const item = await res.json();
            if (item && item.syncedLyrics && item.syncedLyrics.trim().length > 60) {
              rawRecord = item;
            }
          }
        } catch (_) {}
      }

      // 2. Search LRCLIB and pick the candidate whose duration matches our MP3 closest!
      const queries = [`${cleanArtist} ${cleanTitle}`.trim()];
      if (cleanArtist && cleanTitle.length >= 4) {
        queries.push(cleanTitle);
      }
      for (const q of queries) {
        if (!q || rawRecord) break;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4500);
          const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (res.ok) {
            const items = await res.json();
            if (Array.isArray(items) && items.length > 0) {
              const syncedList = items.filter((it) => it.syncedLyrics && it.syncedLyrics.trim().length > 60);
              if (syncedList.length > 0) {
                if (durBucket > 10) {
                  syncedList.sort((a, b) => {
                    const da = Math.abs((a.duration || 9999) - durBucket);
                    const db = Math.abs((b.duration || 9999) - durBucket);
                    return da - db;
                  });
                }
                rawRecord = syncedList[0];
              } else {
                rawRecord = items.find((it) => it.plainLyrics && it.plainLyrics.trim().length > 60) || null;
              }
            }
          }
        } catch (_) {}
      }
      fullKaraokeCache.set(cacheKey, rawRecord);
    }

    if (!rawRecord) return null;

    let allEntries = [];
    let hasLrcTimings = false;

    if (rawRecord.syncedLyrics && rawRecord.syncedLyrics.trim().length > 60) {
      const parsed = parseLrcText(rawRecord.syncedLyrics).filter(
        (e) => e.text.length >= 6 && !/^\[.*\]$/.test(e.text) && !/^♪+$/.test(e.text)
      );
      if (parsed.length >= 6) {
        hasLrcTimings = true;
        for (let i = 0; i < parsed.length; i++) {
          const nextTime = i + 1 < parsed.length ? parsed[i + 1].time : parsed[i].time + 4.2;
          allEntries.push({
            text: parsed[i].text,
            startTime: parsed[i].time,
            endTime: Math.max(parsed[i].time + 1.2, Math.min(parsed[i].time + 8.5, nextTime)),
          });
        }
      }
    }

    if (allEntries.length < 6 && rawRecord.plainLyrics) {
      const plain = String(rawRecord.plainLyrics)
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 6 && !/^\[.*\]$/.test(l) && !/^paroles de/i.test(l));
      if (plain.length >= 6) {
        hasLrcTimings = false;
        allEntries = plain.map((text) => ({ text }));
      }
    }

    if (allEntries.length < 6) return null;

    // Detect where Chorus starts (first repeated line after line 3, else line 4)
    const normKey = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
    const freq = new Map();
    allEntries.forEach((e) => {
      const k = normKey(e.text);
      if (k.length >= 6) freq.set(k, (freq.get(k) || 0) + 1);
    });

    let chorusIdx = Math.min(6, Math.max(4, Math.floor(allEntries.length / 3)));
    for (let i = 3; i < Math.min(allEntries.length - 3, 14); i++) {
      const k = normKey(allEntries[i].text);
      if ((freq.get(k) || 0) >= 2) {
        chorusIdx = i;
        break;
      }
    }

    // Take full Verse 1 (from line 0 up to chorus, max 14 lines) + full Chorus (up to 10 lines)
    const verseEntries = allEntries.slice(0, Math.min(chorusIdx, 14));
    const chorusEntries = allEntries.slice(chorusIdx, Math.min(allEntries.length, chorusIdx + 10));

    if (verseEntries.length < 2 || chorusEntries.length < 2) return null;

    // Build blanks/swaps ONLY for the verse lines (spread 4 tasks evenly across Verse 1)
    const versePlain = verseEntries.map((e) => e.text).join('\n');
    const generated = buildTasksFromPlainLyrics(versePlain);
    const taskLines = isSwapRound ? generated.swapLines : generated.gapLines;

    const maxTasks = Math.min(4, verseEntries.length);
    const taskIndices = new Set();
    if (verseEntries.length <= maxTasks) {
      for (let i = 0; i < verseEntries.length; i++) taskIndices.add(i);
    } else {
      // Spread 4 tasks across Verse 1 (skipping line 0 so singer eases in on line 1!)
      const step = (verseEntries.length - 1) / maxTasks;
      for (let k = 0; k < maxTasks; k++) {
        taskIndices.add(Math.min(verseEntries.length - 1, Math.round(1 + k * step)));
      }
    }

    const items = [];
    verseEntries.forEach((entry, i) => {
      const useTask = taskIndices.has(i) && taskLines[i];
      items.push({
        text: useTask ? taskLines[i] : entry.text,
        section: 'verse',
        startTime: entry.startTime,
        endTime: entry.endTime,
      });
    });

    // Chorus lines are PURE sing-along (no blanks/swaps — чисто кайфануть!)
    chorusEntries.forEach((entry) => {
      items.push({
        text: entry.text,
        section: 'chorus',
        startTime: entry.startTime,
        endTime: entry.endTime,
      });
    });

    return { items, hasLrcTimings };
  }

  /**
   * Convert a single line containing {{word}} gap markers into Round 2 {{funny|word}} swap markers
   * while preserving exact positions (no 6-line cap!).
   */
  function convertGapLineToSwapLine(line, lineIdx = 0) {
    const str = String(line || '');
    if (!/\{\{[^|}]+\}\}/.test(str)) return str;
    const isEn = (str.match(/[a-zA-Z]/g) || []).length > (str.match(/[а-яА-ЯёЁ]/g) || []).length;
    const bank = isEn ? EN_FUNNY_SWAPS : RU_FUNNY_SWAPS;
    let count = 0;
    return str.replace(/\{\{([^|}]+)\}\}/g, (_, word) => {
      const clean = word.trim();
      const pick = bank[(lineIdx * 5 + count * 3 + clean.length) % bank.length];
      count++;
      return `{{${pick}|${clean}}}`;
    });
  }

  window.fetchOriginalLyrics = fetchOriginalLyrics;
  window.fetchSyncedLyrics = fetchSyncedLyrics;
  window.fetchKaraokeVerseAndChorus = fetchKaraokeVerseAndChorus;
  window.convertGapLineToSwapLine = convertGapLineToSwapLine;
  window.parseLrcText = parseLrcText;
  window.alignLinesWithLrc = alignLinesWithLrc;
  window.buildTasksFromPlainLyrics = buildTasksFromPlainLyrics;
  window.matchFilenameToSong = matchFilenameToSong;
  window.parseMp3Filename = parseMp3Filename;
  window.fetchGoogleDriveFolderFiles = fetchGoogleDriveFolderFiles;
})();
