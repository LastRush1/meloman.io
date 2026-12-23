@echo off
chcp 65001 >nul
title Меломан — Локальный сервер (порт 8000)
cd /d "%~dp0"

echo ========================================================
echo   Меломан — Локальный сервер (ТВ + AI-минусы + Whisper)
echo ========================================================
echo.
echo   Открыть игру на ПК:   http://localhost:8000
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
  echo   Адрес в Wi-Fi сети:   http://%%a:8000
)
echo.
echo   Папка для новых MP3:  server\inbox\  (обрабатываются сами!)
echo   Остановить сервер:    Ctrl + C или закрыть это окно
echo ========================================================
echo.

:: Автоматически открыть браузер через 2 секунды
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8000"

python -m uvicorn server.main:app --host 0.0.0.0 --port 8000
if errorlevel 1 (
  echo.
  echo [!] Не удалось запустить сервер. Возможно, порт 8000 уже занят другим окном сервера.
)
pause
