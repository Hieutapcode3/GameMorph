@echo off
chcp 65001 >nul
title GameMorph - cap nhat web
cd /d "%~dp0"
if not exist node_modules (call npm install || (pause & exit /b 1))
node publish.js || (pause & exit /b 1)
explorer /select,"%~dp0web"
pause
