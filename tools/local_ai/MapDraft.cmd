@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python -X utf8 maps.py interactive
) else (
  py -3 -X utf8 maps.py interactive
)
set "status=%errorlevel%"
pause
exit /b %status%
