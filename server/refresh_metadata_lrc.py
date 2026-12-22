"""
Одноразовый ремонт метаданных и LRC для уже обработанных AI-минусов в server/storage/db.json:
- Читает настоящие кириллические ID3-теги (Artist / Title / Duration) из originals/
- Привязывает совпадения к встроенным песням из js/songs.js (без дублей!)
- Подтягивает точные LRC-таймкоды (1-й куплет с пропусками + чистый припев) из LRCLIB
- Перегенерировать AI-минусы заново НЕ нужно!
"""

from __future__ import annotations

import asyncio
import sys
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from server.batch_process import load_builtin_song_index, match_builtin_song  # noqa: E402
from server.main import (  # noqa: E402
    ORIGINALS_DIR,
    fetch_lrclib_sync,
    load_db,
    probe_audio_meta,
    save_db,
)


async def refresh_all() -> None:
    db = load_db()
    songs = db.get("songs", {})
    if not songs:
        print("База пуста.")
        return

    builtin = load_builtin_song_index()
    new_songs = {}
    lrc_ok = 0
    matched_builtin = 0

    items = list(songs.items())
    print(f"🔄 Обновляем ID3-теги и LRC для {len(items)} треков...\n")

    for idx, (old_id, entry) in enumerate(items, start=1):
        orig_file = entry.get("originalFile")
        orig_path = (ORIGINALS_DIR / orig_file) if orig_file else None

        artist = entry.get("artist", "")
        title = entry.get("title", "")
        duration = entry.get("duration", 0)

        if orig_path and orig_path.exists():
            meta = probe_audio_meta(orig_path)
            if meta["artist"]:
                artist = meta["artist"]
            if meta["title"]:
                title = meta["title"]
            if meta["duration"]:
                duration = meta["duration"]

        matched = match_builtin_song(title, artist, builtin)
        song_id = matched["id"] if matched else old_id
        if matched:
            artist = matched["artist"]
            title = matched["title"]
            matched_builtin += 1

        entry["id"] = song_id
        entry["artist"] = artist
        entry["title"] = title
        entry["duration"] = duration
        entry["updatedAt"] = int(time.time())

        if not entry.get("sync"):
            lrc_sync = await fetch_lrclib_sync(artist, title, duration)
            if lrc_sync:
                entry["sync"] = lrc_sync
                lrc_ok += 1
                status = f"✅ LRC ({len(lrc_sync['items'])} строк)"
            else:
                status = "⚠️ LRC не найден"
        else:
            lrc_ok += 1
            status = f"✅ LRC уже есть ({len(entry['sync'].get('items', []))} строк)"

        new_songs[song_id] = entry
        print(f"[{idx}/{len(items)}] {artist} — {title} ({duration}с) [{song_id}] → {status}")

    db["songs"] = new_songs
    save_db(db)
    print(f"\n🎉 Готово! Всего песен: {len(new_songs)} | Совпало с базой: {matched_builtin} | С точными LRC-таймкодами: {lrc_ok}")


if __name__ == "__main__":
    asyncio.run(refresh_all())
