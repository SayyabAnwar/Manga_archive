@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Manga Archive - auto network start

rem Optional first argument = port override (for testing)
if not "%~1"=="" set "PORT=%~1"

rem Optional second argument = how long to wait for VPN / company network (default 60s)
set "WAITSEC=%~2"
if "%WAITSEC%"=="" set "WAITSEC=60"

echo.
echo ============================================================
echo  Manga Archive - checking the network first...
echo  (FortiClient VPN connect karna ho to ab kar lein:
echo   %WAITSEC% second tak intezar hoga)
echo ============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0detect-network.ps1" -Apply -WaitSeconds %WAITSEC%

set "ALIAS="
if exist "%~dp0logs\detected-alias.txt" (
  set /p ALIAS=<"%~dp0logs\detected-alias.txt"
)
set "APPPORT="
if exist "%~dp0logs\detected-port.txt" (
  set /p APPPORT=<"%~dp0logs\detected-port.txt"
)
if "!APPPORT!"=="" set "APPPORT=3001"

if not "!ALIAS!"=="" (
  set "ORACLE_CONNECT_STRING=!ALIAS!"
  echo Using live Oracle connection: !ALIAS!
) else (
  echo Oracle not reachable - starting with the saved copy of the data.
)
echo.

set "REUSE=0"
if exist "%~dp0logs\reuse-port.txt" (
  set /p REUSE=<"%~dp0logs\reuse-port.txt"
)

if "!REUSE!"=="1" (
  echo App is ALREADY running on http://localhost:!APPPORT! - opening it now.
  echo (Purana window band karke dobara chalane se naya code load hoga.)
  echo.
  if not "%MA_NOBROWSER%"=="1" start "" http://localhost:!APPPORT!
  pause >nul
  exit /b 0
)

echo Opening http://localhost:!APPPORT!
echo Keep this window open. Press Ctrl+C to stop the server.
echo.

rem open the browser a few seconds after the server starts
if not "%MA_NOBROWSER%"=="1" start "" /min cmd /c "ping -n 5 127.0.0.1 >nul & start "" http://localhost:!APPPORT!"

node server.js

echo.
echo Server stopped. Press any key to close this window.
pause >nul
