@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "APPPORT=3002"
set "APPHOST=manga-archive.sngpl.com.pk"
if exist "%~dp0.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%~dp0.env") do (
    if /i "%%A"=="PORT" set "APPPORT=%%B"
    if /i "%%A"=="APP_HOSTNAME" set "APPHOST=%%B"
  )
)
set "APPPORT=%APPPORT: =%"
set "APPHOST=%APPHOST: =%"
if "%APPPORT%"=="" set "APPPORT=3002"
if "%APPHOST%"=="" set "APPHOST=manga-archive.sngpl.com.pk"

title Manga Archive Server - port %APPPORT%

echo ============================================================
echo  Manga Archive (Port %APPPORT%)
echo ============================================================
echo  This PC : http://localhost:%APPPORT%
if exist "%~dp0certs\manga-archive.pfx" (
  echo  HTTPS   : https://%APPHOST%
) else (
  echo  Domain  : http://%APPHOST%
)
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -ExpandProperty IPAddress"`) do (
  echo  Company : http://%%I:%APPPORT%
)
echo ============================================================
echo.

rem Ensure Windows Firewall allows other PCs on the company network to reach port %APPPORT%
netsh advfirewall firewall show rule name="Manga Archive TCP %APPPORT%" >nul 2>&1
if errorlevel 1 (
  echo [Firewall] Inbound rule for TCP %APPPORT% is missing.
  echo [Firewall] Requesting administrator permission once so other PCs on the company network can connect...
  powershell -NoProfile -Command "Start-Process -FilePath 'netsh' -ArgumentList 'advfirewall firewall add rule name=\"Manga Archive TCP %APPPORT%\" dir=in action=allow protocol=TCP localport=%APPPORT% profile=domain,private,public remoteip=any' -Verb RunAs -Wait" >nul 2>&1
  netsh advfirewall firewall show rule name="Manga Archive TCP %APPPORT%" >nul 2>&1
  if errorlevel 1 (
    echo [Warning] Firewall rule was not added. Other PCs may not connect until you run Open-Firewall-Port-3001.bat as Administrator.
  ) else (
    echo [Firewall] Inbound TCP %APPPORT% opened for all company network PCs!
  )
  echo.
)

rem Check if Manga Archive is already running on this port (e.g. background task)
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort %APPPORT% -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $c.OwningProcess }"`) do (
  echo Manga Archive is ALREADY running in background on port %APPPORT% ^(PID %%P^).
  echo Share any of the Company URLs above with other systems on the network.
  echo Opening http://localhost:%APPPORT% ...
  start "" http://localhost:%APPPORT%
  echo.
  pause
  exit /b 0
)

rem Auto-install pure-JS Oracle Node driver (oracledb) on fresh clones so SQL*Plus / Instant Client is NOT required
if not exist "%~dp0node_modules\oracledb\package.json" (
  echo [Setup] Installing Oracle Node driver ^(oracledb^)... one-time setup...
  call npm install --omit=dev
  echo.
)

echo Keep this window open. Close it to stop the server.
echo.
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start "" http://localhost:%APPPORT%"
node server.js
echo.
echo Server stopped. Press any key to close this window.
pause >nul
