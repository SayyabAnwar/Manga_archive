@echo off
setlocal
cd /d "%~dp0"
title Manga Archive Server - port 3002
echo ============================================================
echo  Manga Archive
echo  This PC    : http://localhost:3002
echo  Company LAN: http://172.17.133.103:3002
echo  Keep this window open. Close it to stop the server.
echo ============================================================
echo.
node server.js
echo.
echo Server stopped. Press any key to close this window.
pause >nul
