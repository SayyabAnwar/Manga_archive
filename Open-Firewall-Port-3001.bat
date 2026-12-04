@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

set "APPPORT=3002"
if exist "%~dp0.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%~dp0.env") do (
    if /i "%%A"=="PORT" set "APPPORT=%%B"
  )
)
set "APPPORT=%APPPORT: =%"
if "%APPPORT%"=="" set "APPPORT=3002"

title Open Windows Firewall for Manga Archive (TCP %APPPORT% on company LAN)
set "RULE=Manga Archive TCP %APPPORT%"

fltmc >nul 2>&1
if not errorlevel 1 goto :apply

echo Administrator rights are required - opening an elevation prompt...
echo (Click "Yes" in the Windows UAC window.)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
exit /b

:apply
echo.
echo Creating inbound rule for TCP %APPPORT% ...
netsh advfirewall firewall delete rule name="%RULE%" >nul 2>&1
netsh advfirewall firewall add rule name="%RULE%" dir=in action=allow protocol=TCP localport=%APPPORT% profile=domain,private,public remoteip=any
if errorlevel 1 goto :failed

echo.
echo Done. Inbound TCP %APPPORT% is allowed on ALL profiles (Domain, Private, Public) for company LAN/VPN PCs.
echo.
echo This PC : http://localhost:%APPPORT%
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -ExpandProperty IPAddress"`) do (
  echo Company : http://%%I:%APPPORT%
)
echo.
pause
exit /b

:failed
echo.
echo Could not add the rule automatically.
echo Open "Windows Defender Firewall with Advanced Security" and add:
echo    Inbound rule - TCP - port %APPPORT% - Allow
echo    Profiles: Domain, Private, Public
echo    Remote IP: Any
echo.
pause
exit /b
