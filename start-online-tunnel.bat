@echo off
chcp 65001 >nul
title Меломан — Публичный HTTPS-туннель (доступ из любой сети)
cd /d "%~dp0"

echo ========================================================
echo   Меломан — Публичный доступ к серверу из ДРУГОЙ сети
echo   (через бесплатный Cloudflare Tunnel с HTTPS)
echo ========================================================
echo.

set "CF_BIN=server\cloudflared.exe"
if not exist "%CF_BIN%" (
  echo [*] Скачиваем портативный cloudflared.exe (без прав администратора)...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'server\cloudflared.exe' -UseBasicParsing"
)

:: Проверяем, запущен ли уже сервер на порту 8000; если нет — запускаем в отдельном окне
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:8000/api/health' -TimeoutSec 2 -UseBasicParsing; exit 0 } catch { exit 1 }" >nul 2>&1
if errorlevel 1 (
  echo [*] Локальный сервер ещё не запущен — запускаем сервер в отдельном окне...
  start "Меломан — Сервер" cmd /k "python -m uvicorn server.main:app --host 0.0.0.0 --port 8000"
  timeout /t 3 /nobreak >nul
)

echo [*] Создаём публичную HTTPS-ссылку для http://localhost:8000 ...
echo     Скопируйте появившуюся ниже ссылку вида https://xxxx.trycloudflare.com
echo     Её можно открыть с ЛЮБОГО ПК, ТВ или телефона из любой сети!
echo.
"%CF_BIN%" tunnel --url http://localhost:8000
pause
