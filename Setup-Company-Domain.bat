@echo off
setlocal
cd /d "%~dp0"
title Setup Company Domain - manga-archive.sngpl.com.pk

fltmc >nul 2>&1
if not errorlevel 1 goto :run

echo Administrator permission is required to update Windows hosts file and Firewall.
echo Please click "Yes" on the Windows UAC prompt...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
exit /b

:run
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-company-domain.ps1"
pause
exit /b
