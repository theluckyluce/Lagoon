@echo off
setlocal
cd /d "%~dp0app" || exit /b 1
set "PORT=43770"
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
echo Keep this window private. Use only on trusted home Wi-Fi. Press Ctrl+C to stop.
node ..\tools\home.cjs
if errorlevel 1 goto failed
exit /b 0
:failed
echo See INSTALL.md for launch instructions.
pause
exit /b 1
