@echo off
setlocal
cd /d "%~dp0"
echo Lets Tank - local crew server, trusted LAN only.
echo Open the same LAN address below on each computer. Keep this window open.
where py >nul 2>nul
if errorlevel 1 (
  python -u demo/solo/tools/crew-signal.py
) else (
  py -3 -u demo/solo/tools/crew-signal.py
)
if errorlevel 1 echo Requires Python 3.8+ and port 8765. Run a game build first in a source checkout.
pause
