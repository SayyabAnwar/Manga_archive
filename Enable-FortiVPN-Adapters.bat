@echo off
setlocal
title Enable FortiClient VPN adapters (admin)

fltmc >nul 2>&1
if not errorlevel 1 goto :apply

echo Administrator rights are required - opening an elevation prompt...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
exit /b

:apply
echo.
echo Current Fortinet adapters:
powershell -NoProfile -Command "Get-NetAdapter | Where-Object { $_.InterfaceDescription -match 'Fortinet|VPN' } | Select-Object Name,Status,InterfaceDescription | Format-Table -AutoSize"
echo.
echo Enabling them ...
powershell -NoProfile -Command "Get-NetAdapter | Where-Object { $_.InterfaceDescription -match 'Fortinet' -and $_.Status -eq 'Disabled' } | Enable-NetAdapter -Confirm:$false -ErrorAction SilentlyContinue"
powershell -NoProfile -Command "Get-NetAdapter | Where-Object { $_.InterfaceDescription -match 'Fortinet|VPN' } | Select-Object Name,Status,InterfaceDescription | Format-Table -AutoSize"
echo.
echo Done. Ab FortiClient kholein, profile P_20250930 connect karein,
echo phir Start-MangaArchive.bat chalayein - woh VPN khud detect kar lega.
echo.
pause
exit /b
