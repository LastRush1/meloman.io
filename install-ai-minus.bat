@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ========================================================
echo   Установка AI-движка Demucs (вырезание вокала на GPU)
echo ========================================================
echo.
pip install --upgrade demucs torch torchaudio --index-url https://download.pytorch.org/whl/cu128
echo.
echo Готово! Перезапустите start-server.bat, чтобы включить кнопку «AI-минус».
pause
