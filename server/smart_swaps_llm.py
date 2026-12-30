"""
Умный генератор контекстных замен слов для Тура 2 через локальный Ollama (gemma4:26b / qwen2.5:7b).

В отличие от словарного funny_swaps.py (который вставляет абсурдные «шашлык/самовар/комар»),
этот скрипт подбирает правдоподобные по смыслу, падежу, части речи и числу слогов слова-ловушки,
которые органично звучат в строчке — игроку реально приходится вспоминать оригинальный текст!

Примеры запуска:
  python server/smart_swaps_llm.py --dry-run --limit 3
  python server/smart_swaps_llm.py --dry-run --filter "Губин,Лазарев,Звери"
  python server/smart_swaps_llm.py --apply --model gemma4:26b
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Dict, List, Optional, Tuple

DB_PATH = Path(__file__).resolve().parent / "storage" / "db.json"
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
SWAP_RE = re.compile(r"\{\{([^|}]+)\|([^}]+)\}\}")
VOWELS = set("аеёиоуыэюяaeiouy")


def count_syllables(word: str) -> int:
    return max(1, sum(1 for ch in word.lower() if ch in VOWELS))


def match_case(replacement: str, template: str) -> str:
    if not template or not replacement:
        return replacement
    if template.isupper() and len(template) > 1:
        return replacement.upper()
    if template[0].isupper():
        return replacement[0].upper() + replacement[1:]
    return replacement.lower()


def is_cyrillic(text: str) -> bool:
    return bool(re.search(r"[а-яёА-ЯЁ]", text))


def clean_single_word(raw: str) -> str:
    w = str(raw or "").strip()
    w = re.sub(r"[\"'«».,!?;:()\[\]{}]", "", w).strip()
    if " " in w:
        w = w.split()[0]
    return w


def shares_obvious_root(a: str, b: str) -> bool:
    al = a.lower().replace("ё", "е")
    bl = b.lower().replace("ё", "е")
    if al == bl:
        return True
    if len(al) >= 4 and len(bl) >= 4 and al[:4] == bl[:4]:
        return True
    return False


def call_ollama_swaps(
    artist: str,
    title: str,
    targets: List[Dict],
    model: str = "gemma4:26b",
    timeout: int = 120,
) -> Dict[int, str]:
    """Ask local Ollama to generate contextually natural replacement words."""
    lines_payload = []
    for t in targets:
        lines_payload.append({
            "id": t["idx"],
            "line": t["plainText"],
            "original": t["right"],
            "syllables": count_syllables(t["right"]),
        })

    system_prompt = (
        "Ты редактор музыкального караоке-шоу на русском языке. "
        "Твоя задача — сделать незаметные, правдоподобные замены одного слова в строчках песни для раунда «Найди подмену». "
        "Правила для каждой замены:\n"
        "1. Слово должно идеально подходить по СМЫСЛУ, настроению и стилю строчки, чтобы при быстром чтении подмену было трудно заметить.\n"
        "2. ЗАПРЕЩЕНЫ абсурдные, случайные или «клоунские» слова не в тему (никаких «шашлык», «самовар», «комар», «огурец», «помидор»).\n"
        "3. СТРОГО сохраняй грамматическую форму исходного слова и согласование с соседними словами в строчке: та же часть речи, падеж, число, род, время и лицо (например, если рядом «такие», замена должна быть во множественном числе; никаких «такие пламя» или неестественных форм вроде «светы»).\n"
        "4. Максимально сохраняй количество слогов (совпадение или ±1 слог), чтобы слово пелось в ритм.\n"
        "5. Не используй само исходное слово и однокоренные к нему слова.\n"
        "6. Только ОДНО реальное общеупотребительное русское слово без знаков препинания. Если исходное слово на английском — замена тоже на английском.\n"
        "Отвечай СТРОГО валидным JSON вида: {\"swaps\": [{\"id\": 1, \"replacement\": \"слово\"}]}"
    )

    user_prompt = (
        f"Песня: {artist} — {title}\n"
        "Подбери по одному естественному слову-замене для каждого элемента списка:\n"
        + json.dumps(lines_payload, ensure_ascii=False, indent=2)
    )

    body = {
        "model": model,
        "stream": False,
        "format": "json",
        "think": False,
        "options": {
            "temperature": 0.45,
            "top_p": 0.9,
            "num_predict": 512,
        },
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    req = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    content = (data.get("message") or {}).get("content") or ""
    parsed = json.loads(content)
    out: Dict[int, str] = {}
    for row in parsed.get("swaps") or []:
        try:
            idx = int(row["id"])
            rep = clean_single_word(row.get("replacement", ""))
            if rep:
                out[idx] = rep
        except (KeyError, ValueError, TypeError):
            continue
    return out


def extract_song_swap_targets(song: Dict) -> List[Dict]:
    items = (song.get("sync") or {}).get("items") or []
    targets: List[Dict] = []
    for idx, it in enumerate(items):
        swap_text = it.get("swapText") or ""
        m = SWAP_RE.search(swap_text)
        if not m:
            continue
        old_wrong, right = m.group(1), m.group(2)
        targets.append({
            "idx": idx,
            "oldWrong": old_wrong,
            "right": right,
            "plainText": it.get("plainText") or SWAP_RE.sub(r"\2", swap_text),
            "swapText": swap_text,
        })
    return targets


def process_song(song: Dict, model: str) -> Tuple[List[Dict], int]:
    """Generate smart swaps for a single song. Returns (changes_preview, updated_count)."""
    targets = extract_song_swap_targets(song)
    if not targets:
        return [], 0

    artist = song.get("artist") or "Неизвестный"
    title = song.get("title") or song.get("id") or ""
    llm_map = call_ollama_swaps(artist, title, targets, model=model)

    items = song["sync"]["items"]
    changes: List[Dict] = []
    updated = 0

    for t in targets:
        idx = t["idx"]
        right = t["right"]
        old_wrong = t["oldWrong"]
        cand = llm_map.get(idx, "")

        # Validate candidate
        if not cand or shares_obvious_root(cand, right):
            continue
        if is_cyrillic(right) and not is_cyrillic(cand):
            continue
        if abs(count_syllables(cand) - count_syllables(right)) > 2:
            continue

        new_wrong = match_case(cand, right)
        new_swap_text = SWAP_RE.sub(
            lambda m: f"{{{{{new_wrong}|{m.group(2)}}}}}",
            t["swapText"],
            count=1,
        )
        changes.append({
            "idx": idx,
            "plainText": t["plainText"],
            "right": right,
            "oldWrong": old_wrong,
            "newWrong": new_wrong,
            "newSwapText": new_swap_text,
        })
        items[idx]["swapText"] = new_swap_text
        updated += 1

    return changes, updated


def main() -> int:
    parser = argparse.ArgumentParser(description="Smart contextual Round-2 swaps via Ollama LLM")
    parser.add_argument("--model", default="gemma4:26b", help="Ollama model name (default: gemma4:26b)")
    parser.add_argument("--limit", type=int, default=0, help="Max songs to process (0 = all)")
    parser.add_argument("--filter", default="", help="Comma-separated substrings to filter songs by artist/title")
    parser.add_argument("--dry-run", action="store_true", help="Preview changes without saving db.json")
    parser.add_argument("--apply", action="store_true", help="Save updated swaps into server/storage/db.json")
    args = parser.parse_args()

    if not args.dry_run and not args.apply:
        args.dry_run = True

    if not DB_PATH.exists():
        print(f"ERROR: {DB_PATH} not found", file=sys.stderr)
        return 1

    db = json.loads(DB_PATH.read_text(encoding="utf-8"))
    songs_map: Dict[str, Dict] = db.get("songs") or {}

    filters = [f.strip().lower() for f in args.filter.split(",") if f.strip()]
    selected_ids: List[str] = []
    for sid, song in songs_map.items():
        if not extract_song_swap_targets(song):
            continue
        if filters:
            hay = f"{song.get('artist', '')} {song.get('title', '')} {sid}".lower()
            if not any(f in hay for f in filters):
                continue
        selected_ids.append(sid)

    if args.limit > 0:
        selected_ids = selected_ids[: args.limit]

    print(f"Model: {args.model} | Mode: {'APPLY' if args.apply else 'DRY-RUN'} | Songs: {len(selected_ids)}")
    print("-" * 72)

    total_updated_words = 0
    total_songs_ok = 0
    t0_all = time.time()

    backup = DB_PATH.with_suffix(".json.bak_swaps")
    if args.apply and not backup.exists():
        shutil.copy2(DB_PATH, backup)

    for i, sid in enumerate(selected_ids, 1):
        song = songs_map[sid]
        label = f"{song.get('artist', '?')} — {song.get('title', '?')}"
        t0 = time.time()
        try:
            changes, count = process_song(song, model=args.model)
            dt = time.time() - t0
            total_updated_words += count
            total_songs_ok += 1
            print(f"[{i}/{len(selected_ids)}] {label} ({count} замен за {dt:.1f}с)", flush=True)
            if args.dry_run:
                for ch in changes:
                    print(f"   • {ch['plainText']}")
                    print(f"     оригинал: [{ch['right']}]  |  было: «{ch['oldWrong']}»  →  стало: «{ch['newWrong']}»")
            elif i % 10 == 0 and total_updated_words > 0:
                DB_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception as e:
            dt = time.time() - t0
            print(f"[{i}/{len(selected_ids)}] {label} — ОШИБКА ({dt:.1f}с): {e}", file=sys.stderr, flush=True)

    if args.apply and total_updated_words > 0:
        DB_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")
        print("-" * 72)
        print(f"SAVED! Обновлено {total_updated_words} замен в {total_songs_ok} песнях за {time.time() - t0_all:.1f}с.")
    else:
        print("-" * 72)
        print(f"DRY-RUN завершён: {total_updated_words} замен в {total_songs_ok} песнях за {time.time() - t0_all:.1f}с (db.json не изменён).")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
