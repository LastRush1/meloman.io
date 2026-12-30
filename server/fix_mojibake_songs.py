"""Fix byte-swapped UTF-16 and CP866 mojibake song titles in db.json, fetch LRCLIB sync, and generate Gemma 4 swaps."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server.main import fetch_lrclib_sync, load_db, save_db


def fix_mojibake_str(s: str) -> str:
    if not s:
        return s
    # Case 1: Byte-swapped UTF-16 (e.g. '娀椀瘀攀爀琀' -> 'Zivert', 'ᬄ㔄...' -> 'Леонид...')
    if any(ord(c) > 0x0500 and c not in "—–«»…" for c in s):
        out_chars = []
        ok = True
        for c in s:
            code = ord(c)
            if code < 0x0100:
                out_chars.append(c)
            else:
                swapped = ((code & 0xFF) << 8) | (code >> 8)
                if swapped < 0x0500 or swapped in (0x2013, 0x2014, 0x2026):
                    out_chars.append(chr(swapped))
                else:
                    ok = False
                    break
        if ok:
            return "".join(out_chars).strip()
    # Case 2: CP866 decoded as CP1251 (e.g. '‹оЎ®ў\xadлҐ €бв®аЁЁ' -> 'Любовные Истории')
    try:
        raw = bytearray()
        for ch in s:
            if ord(ch) in (0x98, 0x81, 0x8D, 0x8F, 0x90, 0x9D):
                raw.append(ord(ch))
            else:
                raw.extend(ch.encode("cp1251"))
        cand = bytes(raw).decode("cp866")
        cyr_orig = sum(1 for c in s if "А" <= c <= "я" or c in "Ёё")
        cyr_cand = sum(1 for c in cand if "А" <= c <= "я" or c in "Ёё")
        if cyr_cand > cyr_orig and all(ord(c) >= 32 for c in cand):
            return cand.strip()
    except Exception:
        pass
    return s


async def run() -> int:
    db = load_db()
    songs = db.get("songs") or {}
    fixed = 0
    synced = 0
    for sid, song in list(songs.items()):
        old_a = song.get("artist") or ""
        old_t = song.get("title") or ""
        new_a = fix_mojibake_str(old_a)
        new_t = fix_mojibake_str(old_t)
        if new_a != old_a or new_t != old_t:
            print(f"[FIX] {sid}: {new_a} — {new_t}", flush=True)
            song["artist"] = new_a
            song["title"] = new_t
            fixed += 1
            if not (song.get("sync") or {}).get("items"):
                sync_data = await fetch_lrclib_sync(new_a, new_t, duration_sec=int(song.get("duration") or 0))
                if sync_data and sync_data.get("items"):
                    song["sync"] = sync_data
                    synced += 1
                    print(f"      ✅ LRCLIB + Gemma 4: {len(sync_data['items'])} строк", flush=True)
                else:
                    print("      ⚠️ LRCLIB текст не найден", flush=True)

    if fixed > 0:
        save_db(db)
    print(f"DONE: исправлено {fixed} песен, подтянуты тексты+синхро для {synced} песен.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run()))
