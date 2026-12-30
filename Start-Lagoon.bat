@echo off
setlocal
cd /d "%~dp0app" || exit /b 1
set "PORT=43780"
set "DATA_DIR=%CD%\backend\data"
if defined LAGOON_PORT set "PORT=%LAGOON_PORT%"
if defined LAGOON_DATA set "DATA_DIR=%LAGOON_DATA%"
node scripts\check-build.cjs
if errorlevel 2 goto failed
if errorlevel 1 (
  call npm run build
  if errorlevel 1 goto failed
)
if not exist backend\public\index.html goto failed
if not exist backend\dist\index.js goto failed
echo Open http://127.0.0.1:%PORT% in your browser. Press Ctrl+C to stop.
node backend\dist\index.js --loopback
if errorlevel 1 goto failed
exit /b 0
:failed
echo Lagoon could not start. See INSTALL.md for setup and build instructions.
pause
exit /b 1
