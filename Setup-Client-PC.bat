@echo off
setlocal
cd /d "%~dp0"
title Manga Archive - Client PC Setup (manga-archive.sngpl.com.pk)

fltmc >nul 2>&1
if not errorlevel 1 goto :run

echo Administrator permission is required to map manga-archive.sngpl.com.pk on this PC.
echo Please click "Yes" on the Windows UAC prompt...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
exit /b

:run
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-client-pc.ps1"
pause
exit /b
