@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   Меломан — Локальный сервер (ТВ + Телефоны + AI-минусы)
echo ========================================================
echo.
echo   Открыть игру на ПК:   http://localhost:8000
echo   Остановить сервер:    Ctrl + C
echo.
python -m uvicorn server.main:app --host 0.0.0.0 --port 8000
pause
