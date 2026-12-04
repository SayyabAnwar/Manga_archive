@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Manga Archive - Client PC Setup (manga-archive.sngpl.com.pk)

set "SERVERIP=172.17.133.103"
set "APPHOST=manga-archive.sngpl.com.pk"

fltmc >nul 2>&1
if not errorlevel 1 goto :apply

echo Administrator rights are required to map %APPHOST% on this PC.
echo Please click "Yes" on the Windows UAC prompt...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
exit /b

:apply
echo.
echo ============================================================
echo  Manga Archive - Client PC Setup
echo  Host Server IP : %SERVERIP%
echo  Domain         : https://%APPHOST%
echo ============================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ip='%SERVERIP%'; $h='%APPHOST%'; $hosts=Join-Path $env:SystemRoot 'System32\drivers\etc\hosts';" ^
  "$esc=[regex]::Escape($h); $lines=@(Get-Content $hosts -ErrorAction SilentlyContinue | Where-Object { $_ -notmatch '(?i)(^|\s)'+$esc+'(\s|$)' });" ^
  "$lines += ($ip + \"`t\" + $h + \"`t# Manga Archive\");" ^
  "Set-Content -Path $hosts -Value $lines -Encoding ASCII;" ^
  "Write-Host ('Mapped ' + $h + ' -> ' + $ip) -ForegroundColor Green"

ipconfig /flushdns >nul 2>&1

if exist "%~dp0certs\manga-archive.cer" (
  echo Installing trusted HTTPS certificate on this PC...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Import-Certificate -FilePath '%~dp0certs\manga-archive.cer' -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null; Write-Host 'HTTPS certificate trusted!' -ForegroundColor Green"
) else (
  echo Note: certs\manga-archive.cer not found in this folder. Browser may show a one-time self-signed warning ^(click Advanced -^> Proceed^).
)

echo.
echo Testing connection to %SERVERIP% port 443...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$r = Test-NetConnection -ComputerName '%SERVERIP%' -Port 443 -WarningAction SilentlyContinue;" ^
  "if ($r.TcpTestSucceeded) { Write-Host 'SUCCESS: Server %SERVERIP%:443 is REACHABLE! Open https://%APPHOST%' -ForegroundColor Green }" ^
  "else { Write-Host 'BLOCKED: Cannot reach %SERVERIP%:443 from this PC.' -ForegroundColor Red; Write-Host 'Check: (1) Host PC server is running (start-windows.bat), (2) Host PC is on company Ethernet LAN (not isolated Wi-Fi).' -ForegroundColor Yellow }"

echo.
pause
exit /b
