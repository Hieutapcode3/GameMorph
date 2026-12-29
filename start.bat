@echo off
chcp 65001 >nul
title GameMorph
cd /d "%~dp0"
where node >nul 2>nul || (echo Can cai Node.js 22 tro len: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm install || (pause & exit /b 1))
start "" /min cmd /c "timeout /t 3 >nul & start http://localhost:7070"
node server.js
pause
