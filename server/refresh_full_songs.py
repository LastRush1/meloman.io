"""
Быстрое асинхронное обновление всех песен в server/storage/db.json до формата шоу «Меломан»:
- Полный текст песни (🔴 Игрок 1: Вступление + 1-й куплет + 1-й припев -> 🔵 Игрок 2: 2-й куплет + 2-й припев)
- Смешные замены в ритм и рифму (swapText) по всей песне
- AI-минусовки НЕ пересоздаются — обновляется только db.json!
"""

from __future__ import annotations

import asyncio
import sys
import time
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from server.main import fetch_lrclib_sync, load_db, save_db  # noqa: E402


async def refresh_full_songs() -> None:
    db = load_db()
    songs = db.get("songs", {})
    if not songs:
        print("База пуста.")
        return

    sem = asyncio.Semaphore(2)
    updated = 0
    kept = 0
    total = len(songs)

    async def process_one(idx: int, song_id: str, entry: dict) -> None:
        nonlocal updated, kept
        if (entry.get("sync") or {}).get("fullSong") and len((entry.get("sync") or {}).get("items", [])) >= 18:
            updated += 1
            return
        artist = entry.get("artist", "")
        title = entry.get("title", "")
        duration = int(entry.get("duration") or 0)
        new_sync = None
        async with sem:
            for attempt in range(2):
                try:
                    new_sync = await fetch_lrclib_sync(artist, title, duration)
                    if new_sync:
                        break
                except Exception:
                    pass
                await asyncio.sleep(0.6)
            await asyncio.sleep(0.25)

        if new_sync and len(new_sync.get("items", [])) >= 6:
            # Preserve any user-saved custom offset
            old_offset = (entry.get("sync") or {}).get("offset", 0)
            new_sync["offset"] = old_offset
            entry["sync"] = new_sync
            entry["updatedAt"] = int(time.time())
            p1 = sum(1 for x in new_sync["items"] if x.get("part") == 1)
            p2 = sum(1 for x in new_sync["items"] if x.get("part") == 2)
            swaps = sum(1 for x in new_sync["items"] if "{{" in x.get("swapText", ""))
            updated += 1
            print(f"[{idx}/{total}] ✅ {artist} — {title}: {len(new_sync['items'])} строк (🔴{p1} + 🔵{p2}, замен: {swaps})", flush=True)
        else:
            kept += 1
            print(f"[{idx}/{total}] ⏭ {artist} — {title}: оставили прежний sync", flush=True)

    tasks = [
        process_one(idx, sid, entry)
        for idx, (sid, entry) in enumerate(songs.items(), start=1)
    ]
    await asyncio.gather(*tasks)
    save_db(db)
    print(f"\n🎉 Готово! Обновлено до полного формата: {updated}/{total} (оставлено без изменений: {kept})")


if __name__ == "__main__":
    asyncio.run(refresh_full_songs())
