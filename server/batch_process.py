"""
Меломан — Пакетная обработка папки server/inbox/
Для каждого MP3 в server/inbox/:
  1. Чистит имя файла и определяет исполнителя / название (и совпадение с js/songs.js).
  2. Измеряет точную длительность трека.
  3. Вырезает вокал через Demucs AI на GPU (если файл ещё не минусовка).
  4. Забирает точные LRC-таймкоды из LRCLIB (1-й куплет с пропусками + чистый припев).
  5. Сохраняет всё в server/storage/db.json и переносит исходник в server/inbox/processed/.
"""

from __future__ import annotations

import asyncio
import json
import re
import shutil
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from server.main import (  # noqa: E402
    MINUSES_DIR,
    ORIGINALS_DIR,
    SERVER_DIR,
    fetch_lrclib_sync,
    inbox_status,
    load_db,
    parse_filename_meta,
    probe_audio_meta,
    run_ai_separation,
    save_db,
    slugify_id,
    jobs,
)

INBOX_DIR = SERVER_DIR / "inbox"
PROCESSED_DIR = INBOX_DIR / "processed"
SONGS_JS_PATH = ROOT_DIR / "js" / "songs.js"
AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".oga", ".m4a", ".flac"}


def load_builtin_song_index() -> List[Dict[str, str]]:
    """Extract {id, title, artist} from js/songs.js to match existing songs cleanly."""
    if not SONGS_JS_PATH.exists():
        return []
    text = SONGS_JS_PATH.read_text(encoding="utf-8", errors="ignore")
    blocks = re.findall(
        r"id:\s*'([^']+)'[\s\S]{0,220}?title:\s*'([^']+)'[\s\S]{0,220}?artist:\s*'([^']+)'",
        text,
    )
    seen = set()
    out: List[Dict[str, str]] = []
    for sid, title, artist in blocks:
        if sid.startswith("riddle-") or sid.startswith("test-") or sid in seen:
            continue
        seen.add(sid)
        out.append({"id": sid, "title": title, "artist": artist})
    return out


def match_builtin_song(title: str, artist: str, builtin: List[Dict[str, str]]) -> Optional[Dict[str, str]]:
    def norm(s: str) -> str:
        return re.sub(r"[^a-zа-я0-9\s]", " ", s.lower().replace("ё", "е")).strip()

    nt = norm(title)
    na = norm(artist)
    if not nt:
        return None

    best = None
    best_score = 0.0
    t_words = [w for w in nt.split() if len(w) >= 3]
    for s in builtin:
        st = norm(s["title"])
        sa = norm(s["artist"])
        st_words = [w for w in st.split() if len(w) >= 3]
        if not st_words:
            continue
        hits = sum(1 for w in st_words if w in nt)
        ratio = hits / len(st_words)
        if ratio >= 0.7:
            score = ratio * 10
            if na and any(w in na for w in sa.split() if len(w) >= 3):
                score += 4
            if score > best_score:
                best_score = score
                best = s
    return best


def is_already_minus(filename: str) -> bool:
    return bool(re.search(r"(?:минус|минусовка|minus|karaoke|караоке|instrumental|инструментал)", filename, re.I))


async def process_all() -> None:
    INBOX_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    files = sorted(
        [p for p in INBOX_DIR.iterdir() if p.is_file() and p.suffix.lower() in AUDIO_EXTS],
        key=lambda p: p.name.lower(),
    )
    if not files:
        print(f"\n📂 Папка {INBOX_DIR} пуста.")
        print("   Положите туда MP3-файлы (например: «Исполнитель - Название.mp3») и запустите process-inbox.bat снова!")
        return

    builtin = load_builtin_song_index()
    print(f"\n🎵 Найдено файлов для обработки: {len(files)}\n")

    inbox_status.update({"active": True, "current": 0, "total": len(files), "currentTitle": "", "stage": "Старт..."})
    ok_count = 0
    try:
        for idx, src in enumerate(files, start=1):
            tag_meta = probe_audio_meta(src)
            fn_meta = parse_filename_meta(src.name)
            artist = tag_meta["artist"] or fn_meta["artist"]
            title = tag_meta["title"] or fn_meta["title"]
            duration = tag_meta["duration"]
            matched = match_builtin_song(title, artist, builtin)

            if matched:
                song_id = matched["id"]
                artist = matched["artist"]
                title = matched["title"]
            else:
                song_id = slugify_id(f"{artist}-{title}" if artist else title)

            label = f"{artist} — {title}" if artist else title

            # Deduplication check: skip if this song_id OR normalized (artist + title) already has a minus in db!
            db = load_db()
            def _norm_key(a: str, t: str) -> str:
                return re.sub(r"[^a-zа-я0-9]", "", f"{a}{t}".lower().replace("ё", "е"))

            incoming_key = _norm_key(artist, title)
            existing_dup = None
            for eid, eobj in db.get("songs", {}).items():
                if not eobj.get("minusFile") or not (MINUSES_DIR / eobj["minusFile"]).exists():
                    continue
                if eid == song_id or (incoming_key and incoming_key == _norm_key(eobj.get("artist", ""), eobj.get("title", ""))):
                    existing_dup = eid
                    break

            if existing_dup:
                print(f"[{idx}/{len(files)}] ⏭ Дубль пропущен: {label} (уже есть в базе как id={existing_dup})")
                shutil.move(str(src), str(PROCESSED_DIR / src.name))
                continue

            inbox_status.update({"active": True, "current": idx, "total": len(files), "currentTitle": label, "stage": "LRC"})

            ext = src.suffix.lower()
            orig_dest = ORIGINALS_DIR / f"{song_id}{ext}"
            shutil.copy2(src, orig_dest)

            print(f"[{idx}/{len(files)}] {label} (id={song_id}, {duration}с)")

            entry = db["songs"].setdefault(song_id, {"id": song_id})
            entry["title"] = title
            entry["artist"] = artist
            entry["originalFile"] = orig_dest.name
            entry["duration"] = duration
            entry["updatedAt"] = int(time.time())

            # 1. Fetch duration-matched LRC lyrics (Verse 1 blanks + Chorus sing-along)
            lrc_sync = await fetch_lrclib_sync(artist, title, duration)
            if lrc_sync:
                entry["sync"] = lrc_sync
                print(f"    ✅ LRC-таймкоды: {len(lrc_sync['items'])} строк (куплет + припев)")
            else:
                print("    ⚠️ LRC не найден в LRCLIB (можно разметить в «⚙️ Синхро»)")

            save_db(db)

            # 2. Minus creation (skip AI if already a minusovka)
            if is_already_minus(src.name):
                minus_dest = MINUSES_DIR / f"{song_id}{ext}"
                shutil.copy2(src, minus_dest)
                db = load_db()
                db["songs"][song_id]["minusFile"] = minus_dest.name
                save_db(db)
                print("    🎹 Уже минусовка — сохранено напрямую!")
            else:
                inbox_status["stage"] = "AI-минус"
                print("    🤖 Вырезаем вокал через Demucs AI...")
                await run_ai_separation(song_id)
                st = jobs.get(song_id, {})
                if st.get("status") == "done":
                    print(f"    {st.get('message', '✅ AI-минус готов!')}")
                else:
                    print(f"    ❌ {st.get('message', 'Ошибка AI-обработки')}")

            # Move original out of inbox so it won't be reprocessed
            shutil.move(str(src), str(PROCESSED_DIR / src.name))
            ok_count += 1
            print()
    finally:
        inbox_status.update({"active": False, "current": 0, "total": 0, "currentTitle": "", "stage": ""})

    print(f"🎉 Готово! Обработано песен: {ok_count}. Обновите http://localhost:8000 (F5) — все песни уже в игре и в «🎚️ Тест-сцене»!")


if __name__ == "__main__":
    asyncio.run(process_all())
