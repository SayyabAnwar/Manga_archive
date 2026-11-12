@echo off
setlocal
title Manga Archive - Network Check
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0check-network.ps1"
if errorlevel 1 pause
