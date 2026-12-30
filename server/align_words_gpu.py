"""
Пословная синхронизация караоке (Word-Level Forced Alignment) на RTX 5070 через stable-ts + faster-whisper,
плюс автоматический аудит всех песен базы:
1. Выравнивает КАЖДОЕ слово строчки по реальному вокалу оригинального MP3 -> сохраняет item["words"] = [[s, e], ...]
   (медленные слова красятся медленно, на паузах закраска ждёт, быстрый рэп летит в реальном темпе!)
2. Исправляет латинские пропуски (вроде {{Cartier}}) в русских песнях на русские слова.
3. Выдаёт отчёт по всем песням, где текст/таймкоды подозрительно плохо совпадают с реальным аудио.

Примеры запуска:
  python server/align_words_gpu.py --dry-run --filter "Где ты,Вне Зоны"
  python server/align_words_gpu.py --apply
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server.funny_swaps import STOP_WORDS

DB_PATH = ROOT / "server" / "storage" / "db.json"
ORIGINALS_DIR = ROOT / "server" / "storage" / "originals"
SR = 16000


def load_audio_16k(path: Path) -> Optional[np.ndarray]:
    cmd = [
        "ffmpeg", "-nostdin", "-threads", "0",
        "-i", str(path),
        "-f", "f32le", "-ac", "1", "-acodec", "pcm_f32le", "-ar", str(SR),
        "pipe:1",
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    if proc.returncode != 0 or not proc.stdout:
        return None
    return np.frombuffer(proc.stdout, dtype=np.float32)


def detect_song_lang(items: List[Dict]) -> str:
    joined = " ".join(it.get("plainText") or "" for it in items)
    cyr = len(re.findall(r"[а-яА-ЯёЁ]", joined))
    lat = len(re.findall(r"[a-zA-Z]", joined))
    return "en" if lat > cyr else "ru"


def fix_latin_blanks_in_ru_song(items: List[Dict], lang: str) -> int:
    """In Russian songs, never leave a Latin-only word inside {{...}} — move blank to a Cyrillic word in the same line."""
    if lang != "ru":
        return 0
    fixed = 0
    for it in items:
        txt = it.get("text") or ""
        m = re.search(r"\{\{([^|}]+)\}\}", txt)
        if not m:
            continue
        blank_w = m.group(1)
        if re.search(r"[а-яА-ЯёЁ]", blank_w):
            continue
        # Latin-only blank in a Russian song -> move to a Russian word!
        plain = it.get("plainText") or re.sub(r"\{\{([^|}]+)\}\}", r"\1", txt)
        cyr_words = [w for w in re.finditer(r"[а-яА-ЯёЁ]{4,}", plain) if w.group(0).lower() not in STOP_WORDS]
        if not cyr_words:
            cyr_words = list(re.finditer(r"[а-яА-ЯёЁ]{3,}", plain))
        if cyr_words:
            chosen = cyr_words[-1]
            it["text"] = f"{plain[:chosen.start()]}{{{{{chosen.group(0)}}}}}{plain[chosen.end():]}"
            fixed += 1
    return fixed


def split_display_words(plain: str) -> List[str]:
    return [w for w in re.split(r"\s+", (plain or "").strip()) if w]


def build_fallback_words(words: List[str], start_t: float, end_t: float) -> List[List[float]]:
    if not words:
        return []
    dur = max(0.25, end_t - start_t)
    weights = [max(1.5, float(len(w))) for w in words]
    tot = sum(weights) or 1.0
    acc = 0.0
    out: List[List[float]] = []
    for wt in weights:
        ws = start_t + (acc / tot) * dur
        acc += wt
        we = start_t + (acc / tot) * dur
        out.append([round(ws, 2), round(max(ws + 0.06, we), 2)])
    return out


def align_song_items(model, audio: np.ndarray, items: List[Dict], lang: str) -> Tuple[int, float, int]:
    """
    Aligns each song in clean windows (~4-6 lines per chunk) so alignment can never drift to the wrong chorus,
    while preserving natural cross-line timing context.
    Returns (aligned_lines_count, mean_prob, low_conf_lines).
    """
    total_dur = len(audio) / float(SR)
    aligned_lines = 0
    probs_all: List[float] = []
    low_conf_lines = 0

    # Group items into small temporal chunks (up to 6 lines or 22s span) for accurate, fast GPU alignment
    chunks: List[List[int]] = []
    cur: List[int] = []
    for idx, it in enumerate(items):
        st = float(it.get("startTime") or 0.0)
        en = float(it.get("endTime") or (st + 2.5))
        if cur:
            first_st = float(items[cur[0]].get("startTime") or 0.0)
            prev_en = float(items[cur[-1]].get("endTime") or first_st)
            if len(cur) >= 6 or (en - first_st) > 22.0 or (st - prev_en) > 4.0:
                chunks.append(cur)
                cur = []
        cur.append(idx)
    if cur:
        chunks.append(cur)

    for grp in chunks:
        g_start = max(0.0, float(items[grp[0]].get("startTime") or 0.0) - 0.8)
        g_end = min(total_dur, float(items[grp[-1]].get("endTime") or (g_start + 5.0)) + 1.2)
        if g_end - g_start < 0.4:
            continue

        s0 = int(g_start * SR)
        s1 = int(g_end * SR)
        clip = audio[s0:s1]
        if len(clip) < int(0.3 * SR):
            continue

        # Build exact word sequence with line ownership
        line_words: List[Tuple[int, List[str]]] = []
        flat_words: List[str] = []
        for idx in grp:
            plain = (items[idx].get("plainText") or "").strip()
            ws = split_display_words(plain)
            line_words.append((idx, ws))
            flat_words.extend(ws)

        if not flat_words:
            continue

        # Pass newline-separated lines to stable-ts aligner
        text_block = "\n".join(" ".join(ws) for _, ws in line_words if ws)
        try:
            res = model.align(
                clip,
                text_block,
                language=lang,
                verbose=None,
                vad=False,
                original_split=True,
                fast_mode=False,
            )
            aligned_w = list(res.all_words()) if res else []
        except Exception:
            aligned_w = []

        # Map aligned words sequentially back to each line's display words
        cursor = 0
        for idx, ws in line_words:
            it = items[idx]
            st = float(it.get("startTime") or 0.0)
            en = float(it.get("endTime") or (st + 2.5))
            if not ws:
                it["words"] = []
                continue

            # Extract matching slice of aligned_w
            matched_timings: List[Optional[Tuple[float, float, float]]] = []
            for disp_w in ws:
                disp_norm = re.sub(r"[^a-zA-Zа-яА-ЯёЁ0-9]", "", disp_w.lower().replace("ё", "е"))
                found = None
                # Look ahead up to 3 words in aligned_w for exact/prefix match
                for look in range(cursor, min(len(aligned_w), cursor + 4)):
                    aw = aligned_w[look]
                    aw_norm = re.sub(r"[^a-zA-Zа-яА-ЯёЁ0-9]", "", (aw.word or "").lower().replace("ё", "е"))
                    if not disp_norm or (aw_norm and (aw_norm == disp_norm or aw_norm.startswith(disp_norm[:3]) or disp_norm.startswith(aw_norm[:3]))):
                        found = (g_start + float(aw.start), g_start + float(aw.end), float(getattr(aw, "probability", 0.5) or 0.5))
                        cursor = look + 1
                        break
                matched_timings.append(found)

            # Clamp strictly inside [st .. en] so a line NEVER appears already sung when it activates!
            lo_bound = max(0.0, st)
            hi_bound = max(en, st + 0.45)
            line_dur = max(0.45, hi_bound - lo_bound)
            line_probs: List[float] = []
            valid_count = 0
            clamped_early = 0
            clean_pairs: List[Optional[List[float]]] = []

            for m in matched_timings:
                if m is not None:
                    ws_t, we_t, pr = m
                    if ws_t < lo_bound - 0.35:
                        clamped_early += 1
                    # Only accept if reasonably near this line's LRC bounds
                    if ws_t >= lo_bound - 0.8 and ws_t <= hi_bound + 0.8:
                        ws_c = max(lo_bound, min(hi_bound - 0.06, ws_t))
                        we_c = max(ws_c + 0.06, min(hi_bound, we_t))
                        clean_pairs.append([round(ws_c, 2), round(we_c, 2)])
                        line_probs.append(pr)
                        valid_count += 1
                        continue
                clean_pairs.append(None)

            if valid_count < max(1, len(ws) // 2) or (len(ws) >= 3 and clamped_early >= max(2, len(ws) // 2)):
                # Alignment failed or drifted early -> fallback smooth proportional timings
                it["words"] = build_fallback_words(ws, lo_bound, hi_bound)
                low_conf_lines += 1
                probs_all.append(0.05)
            else:
                # Fill any None gaps smoothly between neighbors
                for k in range(len(clean_pairs)):
                    if clean_pairs[k] is None:
                        prev_e = clean_pairs[k - 1][1] if k > 0 and clean_pairs[k - 1] else lo_bound
                        nxt_s = hi_bound
                        for k2 in range(k + 1, len(clean_pairs)):
                            if clean_pairs[k2] is not None:
                                nxt_s = clean_pairs[k2][0]
                                break
                        span = max(0.08, nxt_s - prev_e)
                        clean_pairs[k] = [round(prev_e, 2), round(prev_e + min(0.45, span), 2)]

                # Enforce strict non-decreasing monotonicity inside [lo_bound .. hi_bound]
                final_pairs: List[List[float]] = []
                prev_end = lo_bound
                for pair in clean_pairs:
                    assert pair is not None
                    s_v = max(prev_end, min(hi_bound - 0.06, pair[0]))
                    e_v = max(s_v + 0.06, min(hi_bound, pair[1]))
                    final_pairs.append([round(s_v, 2), round(e_v, 2)])
                    prev_end = min(hi_bound - 0.06, s_v + 0.04)

                # Quality gate: reject collapsed/crushed Whisper lines (e.g. 5 words packed into 0.28s)
                total_span = final_pairs[-1][1] - final_pairs[0][0]
                tiny_words = sum(1 for a, b in final_pairs if (b - a) <= 0.09)
                is_crushed = (
                    len(final_pairs) >= 3
                    and (
                        total_span < min(0.75, line_dur * 0.34)
                        or tiny_words >= max(2, int(len(final_pairs) * 0.45))
                    )
                )
                if is_crushed:
                    it["words"] = build_fallback_words(ws, lo_bound, hi_bound)
                    low_conf_lines += 1
                    probs_all.append(0.10)
                else:
                    it["words"] = final_pairs
                    aligned_lines += 1
                    avg_lp = sum(line_probs) / max(1, len(line_probs))
                    probs_all.append(avg_lp)
                    if avg_lp < 0.25:
                        low_conf_lines += 1

    mean_prob = sum(probs_all) / max(1, len(probs_all))
    return aligned_lines, mean_prob, low_conf_lines


def main() -> int:
    parser = argparse.ArgumentParser(description="Word-level GPU forced alignment & lyrics audit")
    parser.add_argument("--dry-run", action="store_true", help="Preview without saving db.json")
    parser.add_argument("--apply", action="store_true", help="Save word timings & fixes into db.json")
    parser.add_argument("--filter", default="", help="Comma-separated substrings to filter songs")
    parser.add_argument("--limit", type=int, default=0, help="Max songs to process")
    parser.add_argument("--model", default="small", help="Whisper model size (default: small)")
    args = parser.parse_args()

    if not args.dry_run and not args.apply:
        args.dry_run = True

    import stable_whisper  # type: ignore

    print(f"Loading stable-ts faster-whisper ({args.model}) on CUDA...", flush=True)
    model = stable_whisper.load_faster_whisper(args.model, device="cuda", compute_type="float16")

    db = json.loads(DB_PATH.read_text(encoding="utf-8"))
    songs = db.get("songs") or {}
    filters = [f.strip().lower() for f in args.filter.split(",") if f.strip()]

    selected: List[str] = []
    for sid, song in songs.items():
        items = (song.get("sync") or {}).get("items") or []
        orig = song.get("originalFile") or ""
        if not items or not orig or not (ORIGINALS_DIR / orig).exists():
            continue
        if filters:
            hay = f"{song.get('artist', '')} {song.get('title', '')} {sid}".lower()
            if not any(f in hay for f in filters):
                continue
        selected.append(sid)

    if args.limit > 0:
        selected = selected[: args.limit]

    print(f"Mode: {'APPLY' if args.apply else 'DRY-RUN'} | Songs: {len(selected)}", flush=True)
    print("-" * 72, flush=True)

    backup = DB_PATH.with_suffix(".json.bak_words")
    if args.apply and not backup.exists():
        shutil.copy2(DB_PATH, backup)

    suspects: List[Tuple[str, float, int, int]] = []
    latin_fixed_total = 0
    t0_all = time.time()

    for i, sid in enumerate(selected, 1):
        song = songs[sid]
        label = f"{song.get('artist', '?')} — {song.get('title', '?')}"
        items = song["sync"]["items"]
        lang = detect_song_lang(items)
        lat_fix = fix_latin_blanks_in_ru_song(items, lang)
        latin_fixed_total += lat_fix

        t0 = time.time()
        audio = load_audio_16k(ORIGINALS_DIR / song["originalFile"])
        if audio is None:
            print(f"[{i}/{len(selected)}] {label} — SKIP (ffmpeg decode failed)", flush=True)
            continue

        aligned_cnt, mean_prob, low_cnt = align_song_items(model, audio, items, lang)
        dt = time.time() - t0
        flag = " ⚠️ SUSPECT" if (mean_prob < 0.30 or low_cnt > len(items) * 0.45) else ""
        lat_note = f" [latin-fix:{lat_fix}]" if lat_fix else ""
        print(f"[{i}/{len(selected)}] {label} ({aligned_cnt}/{len(items)} строк, conf={mean_prob:.2f}, {dt:.1f}с){lat_note}{flag}", flush=True)

        if flag:
            suspects.append((label, mean_prob, low_cnt, len(items)))

        if args.dry_run:
            for sample_it in items[:4]:
                ws = split_display_words(sample_it.get("plainText") or "")
                wt = sample_it.get("words") or []
                pairs_str = " ".join(f"{w}[{t[0]:.2f}-{t[1]:.2f}]" for w, t in zip(ws, wt))
                print(f"    {pairs_str}", flush=True)
        elif args.apply and i % 15 == 0:
            DB_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.apply:
        DB_PATH.write_text(json.dumps(db, ensure_ascii=False, indent=2), encoding="utf-8")

    print("-" * 72, flush=True)
    print(f"DONE in {time.time() - t0_all:.1f}s | Latin blanks fixed: {latin_fixed_total} | Suspect songs: {len(suspects)}", flush=True)
    for lbl, mp, lc, tot in suspects:
        print(f"  ⚠️ {lbl}: conf={mp:.2f}, low_lines={lc}/{tot}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
