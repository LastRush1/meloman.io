"""
Новогодний Меломан — Локальный сервер (FastAPI + AI-минусовки + LRC-синхронизация)
Запуск: uvicorn server.main:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import quote, unquote

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

ROOT_DIR = Path(__file__).resolve().parent.parent
SERVER_DIR = Path(__file__).resolve().parent
STORAGE_DIR = SERVER_DIR / "storage"
ORIGINALS_DIR = STORAGE_DIR / "originals"
MINUSES_DIR = STORAGE_DIR / "minuses"
DB_PATH = STORAGE_DIR / "db.json"
MANIFEST_PATH = ROOT_DIR / "assets" / "music" / "manifest.json"

for d in (STORAGE_DIR, ORIGINALS_DIR, MINUSES_DIR):
    d.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Meloman Local Server", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Runtime state
jobs: Dict[str, Dict[str, Any]] = {}
inbox_status: Dict[str, Any] = {
    "active": False,
    "current": 0,
    "total": 0,
    "currentTitle": "",
    "stage": "",
}


def _detect_gpu() -> str:
    try:
        out = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            stderr=subprocess.DEVNULL,
            timeout=3,
            text=True,
        ).strip()
        return out.splitlines()[0] if out else ""
    except Exception:
        return ""


def _detect_ai_engine() -> Optional[str]:
    if shutil.which("audio-separator"):
        return "audio-separator"
    try:
        import demucs  # type: ignore # noqa: F401
        return "demucs"
    except Exception:
        pass
    if shutil.which("demucs"):
        return "demucs"
    return None


def _detect_stt_available() -> bool:
    try:
        import faster_whisper  # type: ignore # noqa: F401
        return True
    except Exception:
        return False


_whisper_model = None
_whisper_device = "none"
_whisper_lock = asyncio.Lock()


def _get_whisper_model(force_cpu: bool = False):
    global _whisper_model, _whisper_device
    if _whisper_model is not None and (not force_cpu or _whisper_device == "cpu"):
        return _whisper_model, _whisper_device
    from faster_whisper import WhisperModel  # type: ignore

    # Add torch/lib to DLL search path so ctranslate2 finds cublas64_12.dll if present
    if not force_cpu and sys.platform == "win32":
        try:
            import torch  # type: ignore
            torch_lib = Path(torch.__file__).resolve().parent / "lib"
            if torch_lib.exists():
                os.add_dll_directory(str(torch_lib))
                os.environ["PATH"] = str(torch_lib) + os.pathsep + os.environ.get("PATH", "")
        except Exception:
            pass

    if not force_cpu:
        try:
            m = WhisperModel("small", device="cuda", compute_type="float16")
            _whisper_model = m
            _whisper_device = "cuda"
            print("[Meloman STT] Loaded faster-whisper 'small' on CUDA GPU!")
            return _whisper_model, _whisper_device
        except Exception as exc:
            print(f"[Meloman STT] CUDA init skipped ({exc}), loading 'small' on CPU int8...")

    m = WhisperModel("small", device="cpu", compute_type="int8")
    _whisper_model = m
    _whisper_device = "cpu"
    print("[Meloman STT] Loaded faster-whisper 'small' on CPU int8!")
    return _whisper_model, _whisper_device


GPU_NAME = _detect_gpu()


def load_db() -> Dict[str, Any]:
    if not DB_PATH.exists():
        return {"songs": {}}
    try:
        data = json.loads(DB_PATH.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("songs"), dict):
            return data
    except Exception:
        pass
    return {"songs": {}}


def save_db(data: Dict[str, Any]) -> None:
    tmp = DB_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(DB_PATH)


def slugify_id(text: str) -> str:
    tr = {
        "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
        "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
        "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
        "ф": "f", "х": "h", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sch",
        "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    }
    s = "".join(tr.get(c, c) for c in text.lower())
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:64] or f"song-{int(time.time())}"


def parse_filename_meta(filename: str) -> Dict[str, str]:
    clean = re.sub(r"\.(mp3|wav|ogg|oga|m4a|flac)$", "", filename or "", flags=re.I)
    clean = re.sub(r"^\d{1,3}[\.\)\-\s_]+", "", clean)
    clean = re.sub(
        r"(?:\(|\[)?\s*(?:минус|минусовка|minus|karaoke|караоке|instrumental|инструментал|drivemusic\.club|zaycev\.net|mp3party\.net|muzmo\.ru|hitmo|320\s*kbps|128\s*kbps|original|оригинал)\s*(?:\)|\])?",
        "",
        clean,
        flags=re.I,
    )
    clean = re.sub(r"[_\s]+", " ", clean).strip()
    m = re.search(r"\s[-–—]\s", clean)
    if m:
        return {
            "artist": clean[: m.start()].strip(),
            "title": clean[m.end() :].strip(),
        }
    return {"artist": "", "title": clean or "Без названия"}


def _clean_tag_str(val: str) -> str:
    s = str(val or "").strip()
    s = re.sub(
        r"(?:\(|\[)\s*(?:drivemusic\.[a-z]+|zaycev\.net|mp3party\.net|muzmo\.ru|hitmo[^\)\]]*|www\.[^\)\]]+)\s*(?:\)|\])",
        "",
        s,
        flags=re.I,
    )
    s = re.sub(r"\s+", " ", s).strip(" -–—")
    return s


def probe_audio_meta(path: Path) -> Dict[str, Any]:
    """Read real Cyrillic ID3 Artist, Title, and exact duration (sec) natively on Windows."""
    meta: Dict[str, Any] = {"artist": "", "title": "", "duration": 0}
    if sys.platform == "win32":
        try:
            ps = (
                '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; '
                f'$s = New-Object -ComObject Shell.Application; '
                f'$f = $s.Namespace("{str(path.parent)}"); '
                f'$i = $f.ParseName("{path.name}"); '
                '@{ artist=$f.GetDetailsOf($i,13); title=$f.GetDetailsOf($i,21); dur=$f.GetDetailsOf($i,27) } | ConvertTo-Json -Compress'
            )
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", ps],
                stderr=subprocess.DEVNULL,
                timeout=6,
            ).decode("utf-8", errors="ignore").strip()
            if out.startswith("{"):
                parsed = json.loads(out)
                meta["artist"] = _clean_tag_str(parsed.get("artist", ""))
                meta["title"] = _clean_tag_str(parsed.get("title", ""))
                dur_str = str(parsed.get("dur", "")).strip()
                parts = dur_str.split(":")
                if len(parts) == 3:
                    meta["duration"] = int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        except Exception:
            pass
    if not meta["duration"]:
        meta["duration"] = probe_duration_sec(path)
    return meta


def probe_duration_sec(path: Path) -> int:
    # Try ffprobe if present
    if shutil.which("ffprobe"):
        try:
            out = subprocess.check_output(
                [
                    "ffprobe",
                    "-v", "error",
                    "-show_entries", "format=duration",
                    "-of", "default=noprint_wrappers=1:nokey=1",
                    str(path),
                ],
                stderr=subprocess.DEVNULL,
                timeout=5,
                text=True,
            ).strip()
            val = float(out)
            if val > 5:
                return int(round(val))
        except Exception:
            pass
    # Try Windows Shell metadata for MP3/WAV
    if sys.platform == "win32":
        try:
            ps = (
                f'$s = New-Object -ComObject Shell.Application; '
                f'$f = $s.Namespace("{str(path.parent)}"); '
                f'$i = $f.ParseName("{path.name}"); '
                f'Write-Output $f.GetDetailsOf($i, 27)'
            )
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", ps],
                stderr=subprocess.DEVNULL,
                timeout=5,
                text=True,
            ).strip()
            parts = out.split(":")
            if len(parts) == 3:
                return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        except Exception:
            pass
    return 0


def parse_lrc_entries(lrc_str: str) -> List[Dict[str, Any]]:
    entries: List[Dict[str, Any]] = []
    for raw in (lrc_str or "").splitlines():
        matches = list(re.finditer(r"\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]", raw))
        if not matches:
            continue
        text = re.sub(r"\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]", "", raw).strip()
        if len(text) < 4 or re.match(r"^\[.*\]$", text):
            continue
        for m in matches:
            mins = int(m.group(1))
            secs = int(m.group(2))
            frac_raw = m.group(3) or "0"
            frac = int(frac_raw) / (10 ** len(frac_raw))
            entries.append({"time": round(mins * 60 + secs + frac, 2), "text": text})
    entries.sort(key=lambda x: x["time"])
    for i, e in enumerate(entries):
        nxt = entries[i + 1]["time"] if i + 1 < len(entries) else e["time"] + 4.2
        e["endTime"] = round(max(e["time"] + 1.1, min(e["time"] + 8.5, nxt)), 2)
    return entries


async def fetch_lrclib_sync(artist: str, title: str, duration_sec: int = 0) -> Optional[Dict[str, Any]]:
    clean_title = re.sub(r"\s*\([^)]*\)\s*", " ", title or "").strip()
    clean_artist = re.sub(r"\s*\([^)]*\)\s*", " ", artist or "").strip()
    if not clean_title:
        return None

    wants_cyrillic = bool(re.search(r"[а-яА-ЯёЁ]", clean_title))

    def _has_cyrillic_lyrics(rec: Dict[str, Any]) -> bool:
        return len(re.findall(r"[а-яА-ЯёЁ]", rec.get("syncedLyrics") or "")) >= 30

    def _norm_meta(s: str) -> str:
        return re.sub(r"[^a-zа-я0-9 ]", " ", (s or "").lower().replace("ё", "е")).strip()

    def _artist_matches(rec_artist: str, want_artist: str) -> bool:
        if not want_artist:
            return True
        na = _norm_meta(rec_artist)
        nw = _norm_meta(want_artist)
        if not na or not nw:
            return False
        if nw in na or na in nw:
            return True
        wa_tokens = {t for t in nw.split() if len(t) >= 3}
        ra_tokens = {t for t in na.split() if len(t) >= 3}
        return bool(wa_tokens and ra_tokens and (wa_tokens & ra_tokens))

    record = None
    async with httpx.AsyncClient(timeout=8.0) as client:
        if duration_sec > 10 and clean_artist:
            try:
                r = await client.get(
                    "https://lrclib.net/api/get",
                    params={"artist_name": clean_artist, "track_name": clean_title, "duration": duration_sec},
                )
                if r.status_code == 200:
                    data = r.json()
                    if (
                        data
                        and data.get("syncedLyrics")
                        and (not wants_cyrillic or _has_cyrillic_lyrics(data))
                        and _artist_matches(data.get("artistName", ""), clean_artist)
                    ):
                        record = data
            except Exception:
                pass

        if not record:
            # Try ё/е variants too (e.g. "Режиссер" vs "Режиссёр")
            alt_title = clean_title.replace("е", "ё") if "е" in clean_title.lower() and "ё" not in clean_title.lower() else ""
            queries = [f"{clean_artist} {clean_title}".strip()]
            if alt_title:
                queries.append(f"{clean_artist} {alt_title}".strip())
            if clean_title and clean_title not in queries:
                queries.append(clean_title)

            for q in queries:
                if not q or record:
                    break
                try:
                    r = await client.get("https://lrclib.net/api/search", params={"q": q})
                    if r.status_code == 200:
                        items = r.json() or []
                        synced = [
                            it for it in items
                            if it.get("syncedLyrics")
                            and len(it["syncedLyrics"]) > 60
                            and _artist_matches(it.get("artistName", ""), clean_artist)
                        ]
                        if synced:
                            synced.sort(
                                key=lambda it: (
                                    0 if (not wants_cyrillic or _has_cyrillic_lyrics(it)) else 1,
                                    abs((it.get("duration") or 9999) - duration_sec) if duration_sec > 10 else 0,
                                )
                            )
                            record = synced[0]
                except Exception:
                    pass

    if not record or not record.get("syncedLyrics"):
        return None

    parsed = parse_lrc_entries(record["syncedLyrics"])
    if len(parsed) < 6:
        return None

    from server.funny_swaps import STOP_WORDS, build_swap_line

    def norm_k(s: str) -> str:
        return re.sub(r"[^a-zа-я0-9]", "", s.lower().replace("ё", "е"))

    def is_rich_line(s: str) -> bool:
        return len(re.findall(r"[a-zA-Zа-яА-ЯёЁ]{2,}", s)) >= 3 and len(s.strip()) >= 12

    freq: Dict[str, int] = {}
    for e in parsed:
        k = norm_k(e["text"])
        if len(k) >= 6:
            freq[k] = freq.get(k, 0) + 1

    # Find Chorus 1 start (first repeated line after at least 3 opening lines)
    chorus1_start = -1
    for i in range(3, min(len(parsed) - 3, 22)):
        if freq.get(norm_k(parsed[i]["text"]), 0) >= 2:
            chorus1_start = i
            break

    # Determine end of Chorus 1 -> start of Part 2 (Verse 2 for Blue player!)
    part2_start = -1
    chorus1_end = -1
    if chorus1_start != -1:
        c_end = min(len(parsed), chorus1_start + 8)
        for j in range(chorus1_start + 3, min(len(parsed) - 1, chorus1_start + 12)):
            gap = parsed[j + 1]["time"] - parsed[j]["endTime"]
            if gap >= 3.2:
                c_end = j + 1
                break
        chorus1_end = c_end
        if c_end < len(parsed) - 3:
            part2_start = c_end

    # Fallback split for Part 2: biggest pause in the middle 35%-65% of the song, or midpoint
    first_t = parsed[0]["time"]
    # Keep full song up to ~135s from first vocal line or 48 lines (covers V1+C1+V2+C2 cleanly!)
    selected = []
    for idx_p, e in enumerate(parsed):
        selected.append(e)
        if len(selected) >= 48:
            break
        if len(selected) >= 24 and (e["endTime"] - first_t) >= 125.0:
            # Stop right after a natural pause if we already have V1+C1+V2+C2
            if idx_p + 1 < len(parsed) and (parsed[idx_p + 1]["time"] - e["endTime"]) >= 3.5:
                break

    if len(selected) < 6:
        return None

    if part2_start == -1 or part2_start >= len(selected) - 3 or part2_start < 4:
        lo = max(4, int(len(selected) * 0.35))
        hi = min(len(selected) - 4, int(len(selected) * 0.65))
        best_idx = len(selected) // 2
        best_gap = -1.0
        for idx_g in range(lo, hi):
            gap = selected[idx_g]["time"] - selected[idx_g - 1]["endTime"]
            if gap > best_gap:
                best_gap = gap
                best_idx = idx_g
        part2_start = best_idx

    # Detect Chorus 2 inside Part 2 (mark ONLY the ~6-8 chorus lines, not the rest of the song!)
    chorus1_keys = (
        {norm_k(selected[i]["text"]) for i in range(chorus1_start, min(chorus1_end, len(selected)))}
        if chorus1_start != -1 and chorus1_end != -1
        else set()
    )
    chorus2_start = -1
    chorus2_end = -1
    for i in range(part2_start + 4, len(selected)):
        k = norm_k(selected[i]["text"])
        if (chorus1_keys and k in chorus1_keys) or freq.get(k, 0) >= 2:
            chorus2_start = i
            chorus2_end = min(len(selected), i + max(4, (chorus1_end - chorus1_start) if chorus1_end > chorus1_start else 6))
            break

    # Assign section & part (1 = Red Player: V1+C1, 2 = Blue Player: V2+C2)
    meta_rows = []
    for i, e in enumerate(selected):
        part = 1 if i < part2_start else 2
        if part == 1:
            sec = "chorus" if (chorus1_start != -1 and chorus1_start <= i < chorus1_end) else "verse"
        else:
            sec = "chorus" if (chorus2_start != -1 and chorus2_start <= i < chorus2_end) else "verse"
        meta_rows.append((i, e, part, sec))

    # Balance Part 1 vs Part 2 (~50/50) — stop cleanly after Chorus 2 instead of dragging through Chorus 3-4!
    p1_len = sum(1 for _, _, p, _ in meta_rows if p == 1)
    p2_len = len(meta_rows) - p1_len
    max_p2 = max(10, int(round(p1_len * 1.2)) + 2)
    if p1_len > 0 and p2_len > max_p2:
        min_ok = max(8, int(p1_len * 0.75))
        if chorus2_end != -1 and min_ok <= (chorus2_end - p1_len) <= max_p2 + 2:
            meta_rows = meta_rows[:chorus2_end]
        else:
            meta_rows = meta_rows[: p1_len + max_p2]

    # Pick EXACTLY 6 evenly-spaced Round 1 gaps per song (3 in Part 1 + 3 in Part 2) for 100% fair gameplay!
    # For Part 2, strictly prefer fresh Verse 2 lines that NEVER appeared in Part 1 (no spoiler blanks in repeated Chorus 2!)
    gap_indices = set()
    used_blank_words: set = set()
    p1_lines_norm = {norm_k(e["text"]) for _, e, part, _ in meta_rows if part == 1}
    p1_visible_words = {
        w.lower().replace("ё", "е")
        for _, e, part, _ in meta_rows if part == 1
        for w in re.findall(r"[a-zA-Zа-яА-ЯёЁ]{4,}", e["text"])
    }

    def _pick_gap_word(line_text: str, avoid_words: set = None):
        words = list(re.finditer(r"[a-zA-Zа-яА-ЯёЁ]{4,}", line_text))
        lows = [w.group(0).lower().replace("ё", "е") for w in words]
        avoid = avoid_words or set()
        cands = [
            w for w in words
            if w.group(0).lower() not in STOP_WORDS
            and w.group(0).lower().replace("ё", "е") not in used_blank_words
            and w.group(0).lower().replace("ё", "е") not in avoid
            and lows.count(w.group(0).lower().replace("ё", "е")) == 1
        ]
        if not cands:
            cands = [
                w for w in words
                if w.group(0).lower() not in STOP_WORDS
                and w.group(0).lower().replace("ё", "е") not in used_blank_words
                and lows.count(w.group(0).lower().replace("ё", "е")) == 1
            ]
        if not cands:
            cands = [w for w in words if w.group(0).lower().replace("ё", "е") not in used_blank_words]
        return cands[-1] if cands else (words[-1] if words else None)

    for target_part in (1, 2):
        part_rows = [(i, e, sec) for i, e, part, sec in meta_rows if part == target_part]
        fresh_verse = []
        fresh_any = []
        fallback_elig = []
        seen_lk = set()
        for i, e, sec in part_rows:
            lk = norm_k(e["text"])
            if is_rich_line(e["text"]) and lk not in seen_lk and _pick_gap_word(e["text"]):
                seen_lk.add(lk)
                if target_part == 2:
                    if sec != "chorus" and lk not in p1_lines_norm:
                        fresh_verse.append(i)
                    elif lk not in p1_lines_norm:
                        fresh_any.append(i)
                    else:
                        fallback_elig.append(i)
                else:
                    fresh_verse.append(i)
        all_elig = fresh_verse if len(fresh_verse) >= 3 else (fresh_verse + fresh_any)
        if len(all_elig) < 3:
            for cand_i in fallback_elig:
                if cand_i not in all_elig:
                    all_elig.append(cand_i)
        if len(all_elig) < 3:
            for i, e, sec in part_rows:
                if i not in all_elig and _pick_gap_word(e["text"]):
                    all_elig.append(i)
            all_elig.sort()
        pool = all_elig[1:] if len(all_elig) > 4 else all_elig
        chosen_part = []
        if len(pool) >= 3:
            step = (len(pool) - 1) / 2.0
            for k in range(3):
                idx_c = pool[round(k * step)]
                if idx_c not in chosen_part:
                    chosen_part.append(idx_c)
        for cand_i in pool:
            if len(chosen_part) >= 3:
                break
            if cand_i not in chosen_part:
                chosen_part.append(cand_i)
        gap_indices.update(chosen_part[:3])

    # Pick dense, super-fun Round 2 swap indices across the WHOLE song (Part 1, Part 2, AND Chorus!)
    swap_indices = set()
    last_swap_i = -2
    for i, e, part, sec in meta_rows:
        if not is_rich_line(e["text"]):
            continue
        if i == 0:
            continue
        if i - last_swap_i >= 2:
            swap_indices.add(i)
            last_swap_i = i

    items: List[Dict[str, Any]] = []
    used_swap_words: set = set()
    for i, e, part, sec in meta_rows:
        line = e["text"]
        gap_rendered = line
        if i in gap_indices:
            chosen = _pick_gap_word(line, avoid_words=p1_visible_words if part == 2 else None)
            if chosen:
                used_blank_words.add(chosen.group(0).lower().replace("ё", "е"))
                gap_rendered = f"{line[:chosen.start()]}{{{{{chosen.group(0)}}}}}{line[chosen.end():]}"

        swap_rendered = build_swap_line(line, used_swap_words, seed=i * 7 + len(line)) if i in swap_indices else line

        items.append({
            "text": gap_rendered,
            "swapText": swap_rendered,
            "plainText": line,
            "section": sec,
            "part": part,
            "startTime": e["time"],
            "endTime": e["endTime"],
        })

    # Upgrade Round-2 swaps with local Ollama LLM (contextual, grammatically natural traps)
    try:
        from server.smart_swaps_llm import process_song as _llm_upgrade_swaps
        _tmp_song = {"artist": artist, "title": title, "sync": {"items": items}}
        _llm_upgrade_swaps(_tmp_song, model=os.environ.get("MELOMAN_SWAP_MODEL", "gemma4:26b"))
    except Exception:
        pass  # Silently keep fallback funny_swaps if Ollama is offline

    return {"offset": 0, "fullSong": True, "items": items}


def _resolve_source_audio_path(song_id: str) -> Optional[Path]:
    db = load_db()
    entry = db["songs"].get(song_id)
    if entry and entry.get("originalFile"):
        p = ORIGINALS_DIR / entry["originalFile"]
        if p.exists():
            return p
    # Check bundled assets/music/manifest.json
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            track = manifest.get("tracks", {}).get(song_id)
            if track and track.get("url"):
                p = ROOT_DIR / track["url"]
                if p.exists():
                    return p
        except Exception:
            pass
    return None


async def run_ai_separation(song_id: str) -> None:
    engine = _detect_ai_engine()
    src_path = _resolve_source_audio_path(song_id)
    if not src_path or not src_path.exists():
        jobs[song_id] = {"status": "error", "message": "Исходный MP3-файл не найден на сервере."}
        return
    if not engine:
        jobs[song_id] = {
            "status": "error",
            "message": "AI-движок (demucs) не установлен. Запустите install-ai-minus.bat один раз!",
        }
        return

    jobs[song_id] = {"status": "processing", "message": f"🤖 Вырезаем вокал через {engine} ({GPU_NAME or 'CPU'})..."}

    def _blocking_separate() -> Path:
        out_root = STORAGE_DIR / "tmp_sep" / song_id
        if out_root.exists():
            shutil.rmtree(out_root, ignore_errors=True)
        out_root.mkdir(parents=True, exist_ok=True)

        if engine == "demucs":
            cmd = [
                sys.executable, "-m", "demucs",
                "--two-stems=vocals",
                "-n", "htdemucs",
                "-o", str(out_root),
                str(src_path),
            ]
            # Use mp3 output if lameenc or ffmpeg is available, else wav
            has_mp3_enc = bool(shutil.which("ffmpeg"))
            if not has_mp3_enc:
                try:
                    import lameenc  # type: ignore # noqa: F401
                    has_mp3_enc = True
                except Exception:
                    pass
            if has_mp3_enc:
                cmd.insert(3, "--mp3")
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                raise RuntimeError((proc.stderr or proc.stdout or "Demucs error")[-300:])

            # Find no_vocals.mp3 or no_vocals.wav
            found = list(out_root.rglob("no_vocals.*"))
            if not found:
                raise RuntimeError("Demucs не создал файл no_vocals")
            ext = found[0].suffix.lower()
            dest = MINUSES_DIR / f"{song_id}{ext}"
            shutil.move(str(found[0]), str(dest))
            shutil.rmtree(out_root, ignore_errors=True)
            return dest
        else:
            cmd = [
                "audio-separator",
                str(src_path),
                "--output_dir", str(out_root),
                "--single_stem", "Instrumental",
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                raise RuntimeError((proc.stderr or proc.stdout or "audio-separator error")[-300:])
            found = [p for p in out_root.rglob("*") if p.is_file() and p.suffix.lower() in (".mp3", ".wav", ".flac")]
            if not found:
                raise RuntimeError("audio-separator не создал инструментальный файл")
            dest = MINUSES_DIR / f"{song_id}{found[0].suffix.lower()}"
            shutil.move(str(found[0]), str(dest))
            shutil.rmtree(out_root, ignore_errors=True)
            return dest

    try:
        dest_path = await asyncio.to_thread(_blocking_separate)
        db = load_db()
        entry = db["songs"].setdefault(song_id, {"id": song_id})
        entry["minusFile"] = dest_path.name
        entry["updatedAt"] = int(time.time())
        save_db(db)
        jobs[song_id] = {
            "status": "done",
            "message": "✅ Готов чистый AI-минус!",
            "hasMinus": True,
            "audioUrl": f"/api/audio/minuses/{quote(dest_path.name)}",
        }
    except Exception as exc:
        jobs[song_id] = {"status": "error", "message": f"Ошибка AI-обработки: {exc}"}


@app.get("/api/health")
async def api_health() -> Dict[str, Any]:
    db = load_db()
    engine = _detect_ai_engine()
    pending_inbox = 0
    if INBOX_WATCH_DIR.exists():
        pending_inbox = sum(
            1 for p in INBOX_WATCH_DIR.iterdir()
            if p.is_file() and p.suffix.lower() in {".mp3", ".wav", ".ogg", ".oga", ".m4a", ".flac"}
        )
    return {
        "ok": True,
        "gpu": GPU_NAME,
        "aiEngine": engine,
        "aiReady": bool(engine),
        "sttReady": _detect_stt_available(),
        "sttDevice": _whisper_device,
        "songsCount": len(db.get("songs", {})),
        "pendingInbox": pending_inbox,
        "inboxStatus": inbox_status,
    }


@app.post("/api/stt")
async def api_stt(request: Request) -> Dict[str, Any]:
    if not _detect_stt_available():
        return JSONResponse(status_code=400, content={"ok": False, "error": "faster-whisper не установлен"})

    body = await request.body()
    if not body or len(body) < 800:
        return {"ok": True, "text": ""}

    lang_raw = (request.headers.get("x-lang") or "ru").lower()
    lang = "en" if lang_raw.startswith("en") else "ru"
    prompt = unquote(request.headers.get("x-prompt") or "").strip()
    mime = (request.headers.get("content-type") or "audio/webm").lower()
    ext = ".mp4" if "mp4" in mime else (".ogg" if "ogg" in mime else (".wav" if "wav" in mime else ".webm"))

    tmp_dir = STORAGE_DIR / "tmp_stt"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    tmp_path = tmp_dir / f"chunk_{int(time.time() * 1000)}_{os.getpid()}{ext}"

    def _decode_audio_to_16k_float32(raw_bytes: bytes):
        import io
        import av  # type: ignore
        import numpy as np  # type: ignore

        container = av.open(io.BytesIO(raw_bytes))
        try:
            resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
            chunks = []
            for frame in container.decode(audio=0):
                for out_frame in resampler.resample(frame):
                    arr = out_frame.to_ndarray()
                    chunks.append(arr.reshape(-1))
            for out_frame in resampler.resample(None):
                arr = out_frame.to_ndarray()
                chunks.append(arr.reshape(-1))
        finally:
            container.close()

        if not chunks:
            return np.zeros(0, dtype=np.float32)
        pcm16 = np.concatenate(chunks)
        return pcm16.astype(np.float32) / 32768.0

    def _run_transcribe() -> Dict[str, Any]:
        audio_np = _decode_audio_to_16k_float32(body)
        if audio_np.size < 1600:
            return {"ok": True, "text": "", "device": _whisper_device}
        model, dev = _get_whisper_model(force_cpu=False)
        try:
            segments, _info = model.transcribe(
                audio_np,
                language=lang,
                beam_size=1,
                vad_filter=False,
                initial_prompt=None,
                condition_on_previous_text=False,
            )
            text = " ".join(
                seg.text.strip()
                for seg in segments
                if seg.text and getattr(seg, "no_speech_prob", 0.0) < 0.72
            ).strip()
            print(f"[STT {dev}] {len(body)}B ({audio_np.size/16000:.1f}s) -> {text!r}", flush=True)
            return {"ok": True, "text": text, "device": dev, "bytes": len(body), "sec": round(audio_np.size / 16000, 2)}
        except Exception as exc:
            if dev == "cuda":
                print(f"[Meloman STT] CUDA transcribe failed ({exc}), switching to CPU int8...")
                model, dev = _get_whisper_model(force_cpu=True)
                segments, _info = model.transcribe(
                    audio_np,
                    language=lang,
                    beam_size=1,
                    vad_filter=False,
                    initial_prompt=prompt or None,
                    condition_on_previous_text=False,
                )
                text = " ".join(seg.text.strip() for seg in segments if seg.text).strip()
                return {"ok": True, "text": text, "device": dev}
            raise

    async with _whisper_lock:
        try:
            return await asyncio.to_thread(_run_transcribe)
        except Exception as exc:
            return {"ok": False, "text": "", "error": str(exc)}


@app.get("/api/songs")
async def api_list_songs() -> Dict[str, Any]:
    db = load_db()
    result: Dict[str, Any] = {}
    for song_id, entry in db.get("songs", {}).items():
        minus_file = entry.get("minusFile")
        orig_file = entry.get("originalFile")
        has_minus = bool(minus_file and (MINUSES_DIR / minus_file).exists())
        has_orig = bool(orig_file and (ORIGINALS_DIR / orig_file).exists())
        audio_url = None
        if has_minus:
            audio_url = f"/api/audio/minuses/{quote(minus_file)}"
        elif has_orig:
            audio_url = f"/api/audio/originals/{quote(orig_file)}"
        result[song_id] = {
            "id": song_id,
            "title": entry.get("title", ""),
            "artist": entry.get("artist", ""),
            "duration": entry.get("duration", 0),
            "hasMinus": has_minus,
            "hasOriginal": has_orig,
            "audioUrl": audio_url,
            "sync": entry.get("sync"),
            "job": jobs.get(song_id),
        }
    return {"songs": result}


@app.post("/api/songs/upload")
async def api_upload_song(request: Request) -> Dict[str, Any]:
    raw_name = unquote(request.headers.get("x-file-name", "track.mp3"))
    req_song_id = unquote(request.headers.get("x-song-id", "")).strip()
    req_artist = unquote(request.headers.get("x-artist", "")).strip()
    req_title = unquote(request.headers.get("x-title", "")).strip()
    make_minus = request.headers.get("x-make-minus", "0") == "1"

    body = await request.body()
    if not body or len(body) < 1024:
        raise HTTPException(status_code=400, detail="Пустой аудиофайл")

    meta = parse_filename_meta(raw_name)
    artist = req_artist or meta["artist"]
    title = req_title or meta["title"]
    song_id = req_song_id or slugify_id(f"{artist}-{title}" if artist else title)
    ext = Path(raw_name).suffix.lower()
    if ext not in (".mp3", ".wav", ".ogg", ".oga", ".m4a", ".flac"):
        ext = ".mp3"

    dest = ORIGINALS_DIR / f"{song_id}{ext}"
    dest.write_bytes(body)
    duration = probe_duration_sec(dest)

    db = load_db()
    entry = db["songs"].setdefault(song_id, {"id": song_id})
    entry["title"] = title
    entry["artist"] = artist
    entry["originalFile"] = dest.name
    entry["duration"] = duration
    entry["updatedAt"] = int(time.time())

    # Auto-fetch duration-matched LRCLIB sync if none saved yet
    if not entry.get("sync"):
        lrc_sync = await fetch_lrclib_sync(artist, title, duration)
        if lrc_sync:
            entry["sync"] = lrc_sync

    save_db(db)

    if make_minus and _detect_ai_engine():
        jobs[song_id] = {"status": "queued", "message": "⏳ В очереди на AI-удаление вокала..."}
        asyncio.create_task(run_ai_separation(song_id))

    return {
        "ok": True,
        "songId": song_id,
        "title": title,
        "artist": artist,
        "duration": duration,
        "audioUrl": f"/api/audio/originals/{quote(dest.name)}",
        "sync": entry.get("sync"),
        "job": jobs.get(song_id),
    }


@app.post("/api/songs/{song_id}/make-minus")
async def api_make_minus(song_id: str) -> Dict[str, Any]:
    if not _resolve_source_audio_path(song_id):
        raise HTTPException(status_code=404, detail="Сначала загрузите MP3 для этой песни")
    if not _detect_ai_engine():
        return JSONResponse(
            status_code=400,
            content={
                "ok": False,
                "message": "AI-движок (demucs) ещё не установлен. Запустите install-ai-minus.bat в папке проекта!",
            },
        )
    if jobs.get(song_id, {}).get("status") == "processing":
        return {"ok": True, "job": jobs[song_id]}

    jobs[song_id] = {"status": "queued", "message": "⏳ Запускаем AI-удаление вокала..."}
    asyncio.create_task(run_ai_separation(song_id))
    return {"ok": True, "job": jobs[song_id]}


@app.get("/api/jobs/{song_id}")
async def api_job_status(song_id: str) -> Dict[str, Any]:
    return {"songId": song_id, "job": jobs.get(song_id, {"status": "idle"})}


@app.put("/api/songs/{song_id}/sync")
async def api_save_sync(song_id: str, request: Request) -> Dict[str, Any]:
    payload = await request.json()
    db = load_db()
    entry = db["songs"].setdefault(song_id, {"id": song_id})
    entry["sync"] = payload
    entry["updatedAt"] = int(time.time())
    save_db(db)
    return {"ok": True, "songId": song_id}


@app.delete("/api/songs/{song_id}")
async def api_delete_song(song_id: str) -> Dict[str, Any]:
    db = load_db()
    entry = db.get("songs", {}).pop(song_id, None)
    if entry:
        if entry.get("originalFile"):
            p = ORIGINALS_DIR / entry["originalFile"]
            if p.exists():
                try:
                    p.unlink()
                except Exception:
                    pass
        if entry.get("minusFile"):
            p = MINUSES_DIR / entry["minusFile"]
            if p.exists():
                try:
                    p.unlink()
                except Exception:
                    pass
        save_db(db)
    jobs.pop(song_id, None)
    return {"ok": True, "songId": song_id, "songsCount": len(db.get("songs", {}))}


@app.get("/api/audio/{kind}/{filename}")
async def api_get_audio(kind: str, filename: str) -> FileResponse:
    base = MINUSES_DIR if kind == "minuses" else ORIGINALS_DIR
    target = (base / filename).resolve()
    if not str(target).startswith(str(base.resolve())) or not target.exists():
        raise HTTPException(status_code=404, detail="Аудиофайл не найден")
    return FileResponse(target)


# Serve the game frontend (index.html, css/, js/, assets/) from the same server!
app.mount("/css", StaticFiles(directory=str(ROOT_DIR / "css")), name="css")
app.mount("/js", StaticFiles(directory=str(ROOT_DIR / "js")), name="js")
app.mount("/assets", StaticFiles(directory=str(ROOT_DIR / "assets")), name="assets")


@app.get("/")
async def serve_index() -> FileResponse:
    return FileResponse(ROOT_DIR / "index.html", headers={"Cache-Control": "no-store"})


# ================= Automatic server/inbox/ Folder Watcher =================
INBOX_WATCH_DIR = SERVER_DIR / "inbox"
_inbox_processing_lock = asyncio.Lock()


async def _inbox_watcher_loop() -> None:
    INBOX_WATCH_DIR.mkdir(parents=True, exist_ok=True)
    audio_exts = {".mp3", ".wav", ".ogg", ".oga", ".m4a", ".flac"}
    seen_sizes: Dict[str, int] = {}

    while True:
        await asyncio.sleep(5)
        if _inbox_processing_lock.locked():
            continue
        try:
            candidates = [
                p for p in INBOX_WATCH_DIR.iterdir()
                if p.is_file() and p.suffix.lower() in audio_exts
            ]
            if not candidates:
                seen_sizes.clear()
                continue

            # Wait until file size is stable across two checks (avoid grabbing half-copied files)
            ready = []
            for p in candidates:
                sz = p.stat().st_size
                if sz > 1024 and seen_sizes.get(p.name) == sz:
                    ready.append(p)
                else:
                    seen_sizes[p.name] = sz

            if ready:
                async with _inbox_processing_lock:
                    from server.batch_process import process_all
                    print(f"[Meloman Inbox Watcher] Найдено новых треков: {len(ready)} — запускаем авто-обработку...")
                    await process_all()
                    seen_sizes.clear()
        except Exception as exc:
            print(f"[Meloman Inbox Watcher] Ошибка: {exc}")


@app.on_event("startup")
async def _start_inbox_watcher() -> None:
    asyncio.create_task(_inbox_watcher_loop())

