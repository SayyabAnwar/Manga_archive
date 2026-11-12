@echo off
setlocal
title Open Windows Firewall for Manga Archive (TCP 3002 on company LAN)
set "RULE=Manga Archive TCP 3002"

fltmc >nul 2>&1
if not errorlevel 1 goto :apply

echo Administrator rights are required - opening an elevation prompt...
echo (Click "Yes" in the Windows UAC window.)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
exit /b

:apply
echo.
echo Creating inbound rule for TCP 3002 ...
netsh advfirewall firewall delete rule name="%RULE%" >nul 2>&1
netsh advfirewall firewall add rule name="%RULE%" dir=in action=allow protocol=TCP localport=3002 profile=domain,private,public remoteip=172.16.0.0/12,10.0.0.0/8,192.168.0.0/16,LocalSubnet
if errorlevel 1 goto :failed

echo.
echo Done. Inbound TCP 3002 is allowed on ANY LAN / Wi-Fi / hotspot:
echo   172.16.0.0/12  (company 172.x.x.x networks)
echo   10.0.0.0/8
echo   192.168.0.0/16 (home / office / mobile hotspot)
echo   + local subnet
echo Other public addresses stay blocked.
echo.
echo This PC:            http://localhost:3002
echo Company LAN:       http://172.17.133.103:3002
echo.
echo To allow literally any address, replace the remoteip= list with: remoteip=any
echo.
pause
exit /b

:failed
echo.
echo Could not add the rule automatically.
echo Open "Windows Defender Firewall with Advanced Security" and add:
echo    Inbound rule - TCP - port 3002 - Allow
echo    Profiles: Domain, Private, Public
echo    Remote IP: 172.17.0.0/16, Local subnet
echo.
pause
exit /b
