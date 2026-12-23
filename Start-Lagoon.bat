@echo off
setlocal
cd /d "%~dp0app"
set "PORT=43770"
set "DATA_DIR=%CD%\backend\data"
if defined LAGOON_PORT set "PORT=%LAGOON_PORT%"
if defined LAGOON_DATA set "DATA_DIR=%LAGOON_DATA%"
if not exist backend\dist\index.js call npm run build
if not exist backend\public\index.html goto failed
if not exist backend\dist\index.js goto failed
echo Open http://127.0.0.1:%PORT% in your browser. Press Ctrl+C to stop.
node backend\dist\index.js --loopback
if errorlevel 1 goto failed
exit /b 0
:failed
echo Lagoon could not start. See M5.md for setup and build instructions.
pause
exit /b 1
