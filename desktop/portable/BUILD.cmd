@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>nul || (echo Install Node.js 24 LTS from https://nodejs.org/ and retry. & pause & exit /b 1)
call npm.cmd ci --no-audit --no-fund || (pause & exit /b 1)
node build.mjs || (pause & exit /b 1)
pause
