@echo off
title TankShell - 8-Player Artillery Arena
setlocal

cd /d "%~dp0"

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js 18+ from https://nodejs.org/ and try again.
    pause
    exit /b 1
)

if "%PORT%"=="" set PORT=3000

echo ==================================================
echo   TANKSHELL - 8-Player Destructible Artillery
echo ==================================================
echo Starting server on http://localhost:%PORT% ...
echo Press Ctrl+C in this window to stop the server.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%PORT%"
node server.js
pause
