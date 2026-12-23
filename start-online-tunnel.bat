@echo off
chcp 65001 >nul
title Меломан — Публичный HTTPS-туннель (доступ из любой сети)
cd /d "%~dp0"

echo ========================================================
echo   Меломан — Публичный доступ к серверу из ДРУГОЙ сети
echo   (через бесплатный Cloudflare Tunnel с HTTPS)
echo ========================================================
echo.

where cloudflared >nul 2>&1
if errorlevel 1 (
  echo [1/2] Устанавливаем официальный Cloudflare Tunnel (cloudflared)...
  winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
  echo.
  echo Если команда выше только что установила cloudflared — закройте и запустите этот bat ещё раз!
  echo.
)

:: Проверяем, запущен ли уже сервер на порту 8000; если нет — запускаем в отдельном окне
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:8000/api/health' -TimeoutSec 2 -UseBasicParsing; exit 0 } catch { exit 1 }" >nul 2>&1
if errorlevel 1 (
  echo [*] Локальный сервер ещё не запущен — запускаем start-server.bat в отдельном окне...
  start "Меломан — Сервер" cmd /k "python -m uvicorn server.main:app --host 0.0.0.0 --port 8000"
  timeout /t 3 /nobreak >nul
)

echo [*] Создаём публичную HTTPS-ссылку для http://localhost:8000 ...
echo     Скопируйте появившуюся ниже ссылку вида https://xxxx.trycloudflare.com
echo     Её можно открыть с ЛЮБОГО ПК, ТВ или телефона из любой сети!
echo.
cloudflared tunnel --url http://localhost:8000
pause
