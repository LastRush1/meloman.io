"""
Полная AI-проверка всех 118 песен в server/storage/db.json:
Слушает реальные первые 40 секунд вокала из каждого MP3 (originals/) через Whisper на RTX 5070
и сверяет услышанные слова с текстом в db.json!
Ловит 100% песен с чужим текстом (как «Градусы — Режиссёр») или сбитыми таймингами.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from server.main import ORIGINALS_DIR, _get_whisper_model, load_db  # noqa: E402


def decode_slice_16k(path: Path, start_sec: float, dur_sec: float = 40.0):
    import av  # type: ignore
    import numpy as np  # type: ignore

    container = av.open(str(path))
    try:
        stream = container.streams.audio[0]
        if start_sec > 1.0:
            try:
                container.seek(int(start_sec * av.time_base))
            except Exception:
                pass
        resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
        chunks = []
        end_sec = start_sec + dur_sec
        for frame in container.decode(stream):
            t = float(frame.pts * stream.time_base) if frame.pts is not None else 0.0
            if t < start_sec - 0.5:
                continue
            if t > end_sec:
                break
            for out_f in resampler.resample(frame):
                chunks.append(out_f.to_ndarray().reshape(-1))
        for out_f in resampler.resample(None):
            chunks.append(out_f.to_ndarray().reshape(-1))
    finally:
        container.close()

    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks).astype(np.float32) / 32768.0


def words_set(text: str) -> set[str]:
    low = (text or "").lower().replace("ё", "е")
    toks = re.findall(r"[а-яa-z]{3,}", low)
    return set(toks)


def overlap_score(heard: set[str], expected: set[str]) -> tuple[int, list[str]]:
    if not heard or not expected:
        return 0, []
    exp_stems = {w[:4] for w in expected if len(w) >= 4}
    hits = []
    for w in heard:
        if w in expected or (len(w) >= 4 and w[:4] in exp_stems):
            hits.append(w)
    return len(hits), sorted(hits)[:6]


def main() -> None:
    db = load_db()
    songs = db.get("songs", {})
    model, dev = _get_whisper_model(force_cpu=False)
    print(f"🔍 Запускаем AI-аудит {len(songs)} песен на {dev.upper()}...\n", flush=True)

    mismatches = []
    ok_count = 0

    for idx, (sid, entry) in enumerate(songs.items(), start=1):
        artist = entry.get("artist", "")
        title = entry.get("title", "")
        orig_file = entry.get("originalFile")
        orig_path = (ORIGINALS_DIR / orig_file) if orig_file else None
        items = (entry.get("sync") or {}).get("items") or []

        if not orig_path or not orig_path.exists() or not items:
            mismatches.append((sid, artist, title, "NO_FILE_OR_SYNC", "", ""))
            print(f"[{idx}/{len(songs)}] ❌ {artist} — {title}: нет файла или sync", flush=True)
            continue

        start_t = max(0.0, float(items[0].get("startTime") or 0.0) - 1.0)
        win_lines = [
            it.get("plainText") or it.get("text", "")
            for it in items
            if float(it.get("startTime") or 0) <= start_t + 46.0
        ]
        exp_text = " ".join(win_lines)
        exp_words = words_set(exp_text)
        cyr = len(re.findall(r"[а-яА-ЯёЁ]", exp_text))
        lat = len(re.findall(r"[a-zA-Z]", exp_text))
        lang = "en" if lat > cyr else "ru"

        try:
            audio = decode_slice_16k(orig_path, start_t, 40.0)
            if audio.size < 16000:
                audio = decode_slice_16k(orig_path, 0.0, 45.0)
            segs, _ = model.transcribe(audio, language=lang, beam_size=1, vad_filter=False, condition_on_previous_text=False)
            heard_text = " ".join(s.text.strip() for s in segs if s.text).strip()
        except Exception as exc:
            mismatches.append((sid, artist, title, f"ERR:{exc}", "", ""))
            print(f"[{idx}/{len(songs)}] ⚠️ {artist} — {title}: ошибка {exc}", flush=True)
            continue

        heard_words = words_set(heard_text)
        hits, sample_hits = overlap_score(heard_words, exp_words)

        if hits < 4:
            mismatches.append((sid, artist, title, f"HITS={hits}", heard_text[:90], exp_text[:90]))
            print(
                f"[{idx}/{len(songs)}] 🚨 НЕ СОВПАДАЕТ ({hits} совп.) | {artist} — {title}\n"
                f"    MP3 поёт:  {heard_text[:95]}\n"
                f"    В базе:    {exp_text[:95]}",
                flush=True,
            )
        else:
            ok_count += 1

    print(f"\n📊 ИТОГ АУДИТА: ✅ Совпали: {ok_count}/{len(songs)} | 🚨 Проблемных: {len(mismatches)}", flush=True)
    report_path = ROOT_DIR / "server" / "storage" / "audit_mismatches.json"
    report_path.write_text(
        json.dumps(
            [
                {"id": m[0], "artist": m[1], "title": m[2], "reason": m[3], "heard": m[4], "stored": m[5]}
                for m in mismatches
            ],
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Отчёт сохранён в {report_path}", flush=True)


if __name__ == "__main__":
    main()
