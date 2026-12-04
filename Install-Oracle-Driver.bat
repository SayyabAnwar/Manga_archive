@echo off
cd /d "%~dp0"
echo Installing the fast Oracle Node driver (oracledb). Internet access to registry.npmjs.org is needed once.
call npm install --omit=dev
echo.
echo Done. Restart Manga Archive. If the driver cannot connect, the app automatically keeps using SQL*Plus.
pause
