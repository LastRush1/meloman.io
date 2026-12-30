"""
Перестраивает пропуски Тура 1 (items[].text) во всех песнях db.json так, чтобы:
- Сохранялось ровно 6 пропусков на песню (3 в 1-й части 🔴 + 3 во 2-й части 🔵)
- Во 2-й части пропуски ставились СТРОГО в свежих строчках 2-го куплета (НЕ в припеве, который уже пелся в 1-й части, и НЕ на словах, которые уже мелькали на экране!)
- Умные замены Тура 2 (swapText от Gemma 4) и таймкоды НЕ трогаются!
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Dict, List, Set

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server.funny_swaps import STOP_WORDS

DB_PATH = ROOT / "server" / "storage" / "db.json"


def norm_k(s: str) -> str:
    return re.sub(r"[^a-zа-я0-9]", "", (s or "").lower().replace("ё", "е"))


def is_rich_line(s: str) -> bool:
    return len(re.findall(r"[a-zA-Zа-яА-ЯёЁ]{2,}", s or "")) >= 3 and len((s or "").strip()) >= 12


def words_in_text(s: str) -> Set[str]:
    return {w.lower().replace("ё", "е") for w in re.findall(r"[a-zA-Zа-яА-ЯёЁ]{4,}", s or "")}


def pick_gap_word(line_text: str, used_blank_words: Set[str], avoid_words: Set[str]):
    words = list(re.finditer(r"[a-zA-Zа-яА-ЯёЁ]{4,}", line_text))
    if not words:
        return None
    lows = [w.group(0).lower().replace("ё", "е") for w in words]

    # Tier 1: unique in line, not stop word, not already blanked, AND not already seen in Part 1!
    cands = [
        w for w in words
        if w.group(0).lower() not in STOP_WORDS
        and w.group(0).lower().replace("ё", "е") not in used_blank_words
        and w.group(0).lower().replace("ё", "е") not in avoid_words
        and lows.count(w.group(0).lower().replace("ё", "е")) == 1
    ]
    # Tier 2: unique in line, not stop word, not already blanked
    if not cands:
        cands = [
            w for w in words
            if w.group(0).lower() not in STOP_WORDS
            and w.group(0).lower().replace("ё", "е") not in used_blank_words
            and lows.count(w.group(0).lower().replace("ё", "е")) == 1
        ]
    # Tier 3: not already blanked
    if not cands:
        cands = [w for w in words if w.group(0).lower().replace("ё", "е") not in used_blank_words]
    return cands[-1] if cands else words[-1]


def pick_3_evenly(pool: List[int]) -> List[int]:
    if len(pool) <= 3:
        return list(pool)
    # Skip line 0 of the pool when there is plenty of room so player warms up on the first line
    usable = pool[1:] if len(pool) > 4 else pool
    chosen: List[int] = []
    step = (len(usable) - 1) / 2.0
    for k in range(3):
        idx_c = usable[round(k * step)]
        if idx_c not in chosen:
            chosen.append(idx_c)
    for c in usable:
        if len(chosen) >= 3:
            break
        if c not in chosen:
            chosen.append(c)
    return sorted(chosen[:3])


def rebuild_part2_gaps_for_song(items: List[Dict]) -> bool:
    if len(items) < 6:
        return False

    p1_lines_norm: Set[str] = set()
    p1_words: Set[str] = set()
    used_blank_words: Set[str] = set()

    # Collect Part 1 lines, words, and already-used blank words (keep Part 1 intact unless broken)
    p1_gap_count = 0
    for it in items:
        plain = it.get("plainText") or re.sub(r"\{\{([^|}]+)(?:\|[^}]+)?\}\}", r"\1", it.get("text") or "")
        it["plainText"] = plain
        if it.get("part") == 1:
            p1_lines_norm.add(norm_k(plain))
            p1_words.update(words_in_text(plain))
            m = re.search(r"\{\{([^}]+)\}\}", it.get("text") or "")
            if m:
                p1_gap_count += 1
                used_blank_words.add(m.group(1).lower().replace("ё", "е"))

    # Build tiered candidate pools for Part 2: strictly prefer fresh Verse 2 lines NOT seen in Part 1!
    p2_indices = [i for i, it in enumerate(items) if it.get("part") == 2]
    if not p2_indices:
        return False

    tier1_fresh_verse: List[int] = []
    tier2_fresh_any: List[int] = []
    tier3_fallback: List[int] = []
    seen_p2_lk: Set[str] = set()

    for i in p2_indices:
        it = items[i]
        plain = it["plainText"]
        lk = norm_k(plain)
        is_verse = (it.get("section") or "verse") != "chorus"
        is_unseen_line = lk not in p1_lines_norm
        has_word = pick_gap_word(plain, used_blank_words, p1_words) is not None
        if not has_word:
            continue

        if is_rich_line(plain) and lk not in seen_p2_lk:
            seen_p2_lk.add(lk)
            if is_verse and is_unseen_line:
                tier1_fresh_verse.append(i)
            elif is_unseen_line:
                tier2_fresh_any.append(i)
            else:
                tier3_fallback.append(i)
        else:
            tier3_fallback.append(i)

    # Select 3 Part-2 lines from highest available tiers
    chosen_p2: List[int] = []
    if len(tier1_fresh_verse) >= 3:
        chosen_p2 = pick_3_evenly(tier1_fresh_verse)
    else:
        combined = list(tier1_fresh_verse)
        for c in tier2_fresh_any:
            if c not in combined:
                combined.append(c)
        if len(combined) >= 3:
            # Always keep all tier1_fresh_verse, then fill remaining from tier2 evenly
            chosen_p2 = list(tier1_fresh_verse)
            need = 3 - len(chosen_p2)
            rem = [c for c in tier2_fresh_any if c not in chosen_p2]
            if need > 0 and rem:
                step = (len(rem) - 1) / max(1, need - 1) if need > 1 else 0
                for k in range(need):
                    cand = rem[round(k * step)] if need > 1 else rem[len(rem) // 2]
                    if cand not in chosen_p2:
                        chosen_p2.append(cand)
            for c in rem:
                if len(chosen_p2) >= 3:
                    break
                if c not in chosen_p2:
                    chosen_p2.append(c)
        else:
            chosen_p2 = list(combined)
            for c in tier3_fallback:
                if len(chosen_p2) >= 3:
                    break
                if c not in chosen_p2:
                    chosen_p2.append(c)

    chosen_set = set(chosen_p2[:3])
    changed = False
    for i in p2_indices:
        it = items[i]
        plain = it["plainText"]
        if i in chosen_set:
            chosen_w = pick_gap_word(plain, used_blank_words, p1_words)
            if chosen_w:
                used_blank_words.add(chosen_w.group(0).lower().replace("ё", "е"))
                new_text = f"{plain[:chosen_w.start()]}{{{{{chosen_w.group(0)}}}}}{plain[chosen_w.end():]}"
            else:
                new_text = plain
        else:
            new_text = plain
        if it.get("text") != new_text:
            it["text"] = new_text
            changed = True

    return changed


def trim_excess_part2(items: List[Dict]) -> bool:
    """Trim bloated Part 2 tails (extra bridges/Chorus 3-4) so Part 1 and Part 2 sing roughly 50/50!"""
    p1 = [i for i, it in enumerate(items) if it.get("part") == 1]
    p2 = [i for i, it in enumerate(items) if it.get("part") == 2]
    if not p1 or not p2:
        return False
    max_p2 = max(10, int(round(len(p1) * 1.2)) + 2)
    if len(p2) <= max_p2:
        return False

    # Prefer cutting right after Chorus 2 finishes (if it ends near max_p2), or at a natural pause near max_p2
    cut_p2_count = max_p2
    # Check if Chorus 2 ends cleanly between len(p1)*0.75 and max_p2 + 2
    min_ok = max(8, int(len(p1) * 0.75))
    c2_end = -1
    in_c2 = False
    for local_idx, orig_i in enumerate(p2):
        sec = items[orig_i].get("section") or "verse"
        if sec == "chorus":
            in_c2 = True
            c2_end = local_idx + 1
        elif in_c2:
            break
    if min_ok <= c2_end <= max_p2 + 2:
        cut_p2_count = c2_end
    else:
        # Look for a natural pause (>= 2.5s) around max_p2
        best_cut = max_p2
        for local_idx in range(min_ok, min(len(p2) - 1, max_p2 + 2)):
            cur_end = float(items[p2[local_idx]].get("endTime") or 0)
            nxt_start = float(items[p2[local_idx + 1]].get("startTime") or 0)
            if nxt_start - cur_end >= 2.5:
                best_cut = local_idx + 1
                break
        cut_p2_count = best_cut

    keep_last_orig_idx = p2[cut_p2_count - 1]
    del items[keep_last_orig_idx + 1 :]
    return True


def main() -> int:
    db = json.loads(DB_PATH.read_text(encoding="utf-8"))
    songs = db.get("songs") or {}

    updated_songs = 0
    trimmed_songs = 0
    still_in_chorus = 0
    total_checked = 0
    p1_counts: List[int] = []
    p2_counts: List[int] = []

    for sid, song in songs.items():
        items = (song.get("sync") or {}).get("items") or []
        if len(items) < 6:
            continue
        total_checked += 1
        did_trim = trim_excess_part2(items)
        if did_trim:
            trimmed_songs += 1
        if rebuild_part2_gaps_for_song(items) or did_trim:
            updated_songs += 1

        p1_counts.append(sum(1 for it in items if it.get("part") == 1))
        p2_counts.append(sum(1 for it in items if it.get("part") == 2))

        p1_lines = {norm_k(it.get("plainText", "")) for it in items if it.get("part") == 1}
        p2_gaps = [it for it in items if it.get("part") == 2 and "{{" in (it.get("text") or "")]
        if any(it.get("section") == "chorus" or norm_k(it.get("plainText", "")) in p1_lines for it in p2_gaps):
            still_in_chorus += 1

    DB_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
    avg1 = sum(p1_counts) / max(1, len(p1_counts))
    avg2 = sum(p2_counts) / max(1, len(p2_counts))
    skewed = sum(1 for a, b in zip(p1_counts, p2_counts) if b > a * 1.5)
    print(f"Подрезан длинный хвост 2-й части у {trimmed_songs} песен, обновлено {updated_songs} из {total_checked}")
    print(f"Средняя длина: 1-я часть = {avg1:.1f} строк, 2-я часть = {avg2:.1f} строк (перекос >1.5x: {skewed}/{total_checked})")
    print(f"Пропуски 2-й части в повторах (где нет 3 уникальных строк во 2-м куплете): {still_in_chorus}/{total_checked}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
