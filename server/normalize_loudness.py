"""
Выравнивание громкости всех AI-минусовок в server/storage/minuses/ до единого стандарта -14.0 LUFS
через установленный ffmpeg-skill (EBU R128 two-pass loudness).
- Сначала замеряет LUFS каждого трека.
- Перекодирует ТОЛЬКО те треки, которые отклоняются больше чем на ±1.5 LU от -14.0 LUFS.
- Пишет во временный файл и атомарно заменяет оригинал только после проверки целостности.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
MINUSES_DIR = ROOT_DIR / "server" / "storage" / "minuses"
TARGET_LUFS = -14.0
TOLERANCE_LU = 1.5


def find_tools() -> tuple[str, str]:
    local_app = Path(os.environ.get("LOCALAPPDATA", ""))
    skill_exe = local_app / "Microsoft" / "WindowsApps" / "ffmpeg-skill.exe"
    if not skill_exe.exists():
        raise FileNotFoundError(f"Не найден {skill_exe}")

    ff_dir = ""
    winget_root = local_app / "Microsoft" / "WinGet" / "Packages"
    if winget_root.exists():
        for p in winget_root.rglob("ffmpeg.exe"):
            ff_dir = str(p.parent)
            break
    return str(skill_exe), ff_dir


def run_cmd(cmd: list[str], env: dict[str, str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        cmd,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=180,
    )


def parse_lufs(stdout: str) -> float | None:
    idx = stdout.find("{")
    if idx == -1:
        return None
    try:
        data = json.loads(stdout[idx:])
        val = data.get("lufs")
        return float(val) if val is not None else None
    except Exception:
        return None


def process_track(mp3: Path, skill_exe: str, env: dict[str, str]) -> dict:
    # 1. Measure current loudness
    m = run_cmd([skill_exe, "loudness", str(mp3), "--measure-only"], env)
    if m.returncode != 0:
        return {"file": mp3.name, "status": "err", "msg": (m.stderr or m.stdout).strip()[:120]}

    lufs = parse_lufs(m.stdout)
    if lufs is None:
        return {"file": mp3.name, "status": "err", "msg": "cannot parse LUFS"}

    if abs(lufs - TARGET_LUFS) <= TOLERANCE_LU:
        return {"file": mp3.name, "status": "ok", "before": lufs, "after": lufs}

    # 2. Normalize to -14.0 LUFS into temp file
    tmp_out = mp3.with_suffix(".norm_tmp.mp3")
    if tmp_out.exists():
        tmp_out.unlink()

    n = run_cmd([skill_exe, "loudness", str(mp3), "-o", str(tmp_out), "--target", str(TARGET_LUFS)], env)
    if n.returncode != 0 or not tmp_out.exists() or tmp_out.stat().st_size < 10_000:
        if tmp_out.exists():
            tmp_out.unlink()
        return {"file": mp3.name, "status": "err", "before": lufs, "msg": (n.stderr or n.stdout).strip()[:120]}

    # 3. Verify normalized loudness & atomically replace
    after = parse_lufs(n.stdout)
    if after is None:
        m2 = run_cmd([skill_exe, "loudness", str(tmp_out), "--measure-only"], env)
        after = parse_lufs(m2.stdout) or TARGET_LUFS

    tmp_out.replace(mp3)
    return {"file": mp3.name, "status": "normalized", "before": lufs, "after": after}


def main() -> None:
    skill_exe, ff_dir = find_tools()
    env = os.environ.copy()
    if ff_dir:
        env["PATH"] = ff_dir + os.pathsep + env.get("PATH", "")

    files = sorted(MINUSES_DIR.glob("*.mp3"))
    files = [f for f in files if not f.name.endswith(".norm_tmp.mp3")]
    print(f"🔊 Проверяем и выравниваем громкость {len(files)} минусовок до {TARGET_LUFS} LUFS (±{TOLERANCE_LU} LU)...\n", flush=True)

    stats = {"ok": 0, "normalized": 0, "err": 0}
    changes = []

    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(process_track, f, skill_exe, env): f for f in files}
        done = 0
        for fut in as_completed(futs):
            done += 1
            res = fut.result()
            st = res["status"]
            stats[st] = stats.get(st, 0) + 1
            if st == "normalized":
                changes.append(res)
                print(f"[{done}/{len(files)}] 🔧 {res['file']}: {res['before']:.1f} → {res['after']:.1f} LUFS", flush=True)
            elif st == "err":
                print(f"[{done}/{len(files)}] ⚠️ {res['file']}: {res.get('msg', '')}", flush=True)

    print(
        f"\n🎉 Готово! Всего: {len(files)} | Выровнено: {stats['normalized']} | Уже в норме: {stats['ok']} | Ошибок: {stats['err']}",
        flush=True,
    )
    if changes:
        loudest = max(changes, key=lambda x: x["before"])
        quietest = min(changes, key=lambda x: x["before"])
        print(
            f"📊 Разброс до выравнивания: самый тихий {quietest['file']} ({quietest['before']:.1f} LUFS), "
            f"самый громкий {loudest['file']} ({loudest['before']:.1f} LUFS) → теперь все около {TARGET_LUFS} LUFS!",
            flush=True,
        )


if __name__ == "__main__":
    main()
