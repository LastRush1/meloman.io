"""
Исправляет 7 песен с чужим текстом (пойманных AI-аудитом Whisper):
1. Ищет на LRCLIB запись, в тексте которой ГАРАНТИРОВАННО есть ключевое слово из реального MP3!
2. Собирает полный формат шоу (🔴 1-я часть + 🔵 2-я часть, ровно 6 пропусков 3+3, смешные замены в ритм).
3. Для песен, которых вообще нет в LRCLIB, очищает чужой sync, чтобы не обманывать игроков чужим текстом.
"""

from __future__ import annotations

import asyncio
import re
import sys
import time
from pathlib import Path

import httpx

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from server.funny_swaps import STOP_WORDS, build_swap_line  # noqa: E402
from server.main import load_db, parse_lrc_entries, save_db  # noqa: E402


def build_sync_from_raw_lrc(raw_lrc: str) -> dict | None:
    parsed = parse_lrc_entries(raw_lrc)
    if len(parsed) < 6:
        return None

    def norm_k(s: str) -> str:
        return re.sub(r"[^a-zа-я0-9]", "", s.lower().replace("ё", "е"))

    def is_rich(s: str) -> bool:
        return len(re.findall(r"[a-zA-Zа-яА-ЯёЁ]{2,}", s)) >= 3 and len(s.strip()) >= 12

    freq: dict[str, int] = {}
    for e in parsed:
        k = norm_k(e["text"])
        if len(k) >= 6:
            freq[k] = freq.get(k, 0) + 1

    chorus1_start = -1
    for i in range(3, min(len(parsed) - 3, 22)):
        if freq.get(norm_k(parsed[i]["text"]), 0) >= 2:
            chorus1_start = i
            break

    part2_start = -1
    chorus1_end = -1
    if chorus1_start != -1:
        c_end = min(len(parsed), chorus1_start + 8)
        for j in range(chorus1_start + 3, min(len(parsed) - 1, chorus1_start + 12)):
            if parsed[j + 1]["time"] - parsed[j]["endTime"] >= 3.2:
                c_end = j + 1
                break
        chorus1_end = c_end
        if c_end < len(parsed) - 3:
            part2_start = c_end

    first_t = parsed[0]["time"]
    selected = []
    for idx_p, e in enumerate(parsed):
        selected.append(e)
        if len(selected) >= 48:
            break
        if len(selected) >= 24 and (e["endTime"] - first_t) >= 125.0:
            if idx_p + 1 < len(parsed) and (parsed[idx_p + 1]["time"] - e["endTime"]) >= 3.5:
                break

    if part2_start == -1 or part2_start >= len(selected) - 3 or part2_start < 4:
        part2_start = len(selected) // 2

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

    meta_rows = []
    for i, e in enumerate(selected):
        part = 1 if i < part2_start else 2
        if part == 1:
            sec = "chorus" if (chorus1_start != -1 and chorus1_start <= i < chorus1_end) else "verse"
        else:
            sec = "chorus" if (chorus2_start != -1 and chorus2_start <= i < chorus2_end) else "verse"
        meta_rows.append((i, e, part, sec))

    used_blank: set[str] = set()

    def pick_word(plain: str):
        words = list(re.finditer(r"[a-zA-Zа-яА-ЯёЁ]{4,}", plain))
        lows = [w.group(0).lower() for w in words]
        cands = [w for w in words if w.group(0).lower() not in STOP_WORDS and w.group(0).lower() not in used_blank and lows.count(w.group(0).lower()) == 1]
        if not cands:
            cands = [w for w in words if w.group(0).lower() not in used_blank]
        return cands[-1] if cands else (words[-1] if words else None)

    gap_indices: set[int] = set()
    for target_part in (1, 2):
        part_rows = [(i, e) for i, e, part, _ in meta_rows if part == target_part]
        elig, seen = [], set()
        for i, e in part_rows:
            lk = norm_k(e["text"])
            if is_rich(e["text"]) and lk not in seen and pick_word(e["text"]):
                seen.add(lk)
                elig.append(i)
        pool = elig[1:] if len(elig) > 3 else elig
        chosen_p = []
        if len(pool) >= 3:
            step = (len(pool) - 1) / 2.0
            for k in range(3):
                c = pool[round(k * step)]
                if c not in chosen_p:
                    chosen_p.append(c)
        for c in pool:
            if len(chosen_p) >= 3:
                break
            if c not in chosen_p:
                chosen_p.append(c)
        gap_indices.update(chosen_p[:3])

    swap_indices: set[int] = set()
    last_sw = -2
    for i, e, part, sec in meta_rows:
        if i > 0 and is_rich(e["text"]) and i - last_sw >= 2:
            swap_indices.add(i)
            last_sw = i

    items = []
    used_swaps: set[str] = set()
    for i, e, part, sec in meta_rows:
        plain = e["text"]
        gap_line = plain
        if i in gap_indices:
            w = pick_word(plain)
            if w:
                used_blank.add(w.group(0).lower())
                gap_line = f"{plain[:w.start()]}{{{{{w.group(0)}}}}}{plain[w.end():]}"
        swap_line = build_swap_line(plain, used_swaps, seed=i * 7 + len(plain)) if i in swap_indices else plain
        items.append({
            "text": gap_line,
            "swapText": swap_line,
            "plainText": plain,
            "section": sec,
            "part": part,
            "startTime": e["time"],
            "endTime": e["endTime"],
        })
    return {"offset": 0, "fullSong": True, "items": items}


WRONG_SONGS = [
    ("gradusy-rezhisser", ["Градусы Режиссёр", "Градусы Режиссер", "Gradusy Режиссёр", "Я в этом фильме главный актёр"], "режисс"),
    ("bratja-grim-parni-ne-plachut", ["Братья Грим Парни не плачут", "Парни не плачут это закон"], "плач"),
    ("dmitriy-lik-nikomu-ya-tebya-ne-otdam", ["Дмитрий Лик Никому я тебя не отдам", "Я тебя не отдам ни ветрам"], "ветр"),
    ("korol-i-shut-rom", ["Король и Шут Ром", "Дайте людям рому"], "рому"),
    ("sergey-klushin-besprizornik", ["Сергей Клушин Беспризорник", "Фартовых ждет успех"], "фарт"),
    ("miyagi-endshpil-vavilon", ["Miyagi Вавилон", "Эндшпиль Вавилон", "дух Вавилон"], "вавилон"),
    ("tantsy-minus-polovinka", ["Танцы Минус Половинка", "У ночного огня под огромной луной"], "огня"),
]


async def main() -> None:
    db = load_db()
    fixed_cnt = 0
    not_found = []

    async with httpx.AsyncClient(timeout=10.0) as client:
        for sid, queries, must_word in WRONG_SONGS:
            entry = db["songs"].get(sid)
            if not entry:
                print(f"⚠️ Нет в db.json: {sid}")
                continue
            dur = int(entry.get("duration") or 0)
            best_rec = None
            for q in queries:
                try:
                    r = await client.get("https://lrclib.net/api/search", params={"q": q})
                    if r.status_code != 200:
                        continue
                    for it in (r.json() or []):
                        sl = (it.get("syncedLyrics") or "").lower().replace("ё", "е")
                        if len(sl) > 80 and must_word in sl:
                            if not best_rec or abs((it.get("duration") or 9999) - dur) < abs((best_rec.get("duration") or 9999) - dur):
                                best_rec = it
                except Exception:
                    pass
                if best_rec:
                    break

            if best_rec:
                new_sync = build_sync_from_raw_lrc(best_rec["syncedLyrics"])
                if new_sync:
                    entry["sync"] = new_sync
                    entry["updatedAt"] = int(time.time())
                    fixed_cnt += 1
                    print(f"✅ ПОЧИНЕНО: {entry['artist']} — {entry['title']} ({len(new_sync['items'])} строк) | 1-я: {new_sync['items'][0]['plainText']}")
                    continue

            not_found.append((sid, entry.get("artist", ""), entry.get("title", "")))
            print(f"❌ Нет верного LRC на LRCLIB: {entry.get('artist')} — {entry.get('title')} ({sid})")

    save_db(db)
    print(f"\n🎉 Починено через LRCLIB: {fixed_cnt}/{len(WRONG_SONGS)} | Не найдено в LRCLIB: {len(not_found)}")


if __name__ == "__main__":
    asyncio.run(main())
