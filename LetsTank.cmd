@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
where py >nul 2>nul
if errorlevel 1 (
    python -X utf8 -B tools\dev\start.py
) else (
    py -3 -X utf8 -B tools\dev\start.py
)
set "code=%errorlevel%"
if not "%code%"=="0" echo Please check Python 3.10+ and the output above.
pause
exit /b %code%
