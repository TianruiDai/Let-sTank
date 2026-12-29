@echo off
setlocal
cd /d "%~dp0..\.."
echo Let's Tank - Windows x64
echo 1. Test and build Windows ZIP (no Relay account required)
echo 2. Test and build ZIP with live Unity Relay (requires linked project)
echo 3. Check packaging tools only (no editor required)
choice /c 123 /n /m "Select 1, 2 or 3: "
if errorlevel 4 exit /b 1
if errorlevel 3 goto check
if errorlevel 2 goto relay
if errorlevel 1 goto build
exit /b 1
:check
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ".\tools\windows\check-tools.ps1"
goto result
:relay
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ".\tools\verify-unity.ps1" -BuildWindows -TestRelay
goto result
:build
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File ".\tools\verify-unity.ps1" -BuildWindows
:result
set "rc=%errorlevel%"
if "%rc%"=="0" (echo Checks passed.) else (echo Verification failed. See messages above.)
pause
exit /b %rc%
