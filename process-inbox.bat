@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   Меломан — Авто-обработка папки server\inbox\
echo   (AI-минус через Demucs на GPU + LRC-таймкоды)
echo ========================================================
python server/batch_process.py
echo.
pause
