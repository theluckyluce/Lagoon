@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 goto missing
call npm --version
if errorlevel 1 goto missing
echo Installing locked application dependencies and building Lagoon...
call npm ci --prefix app/backend --include=dev --ignore-scripts --no-audit --no-fund --prefer-offline
if errorlevel 1 goto failed
call npm ci --prefix app/frontend --include=dev --ignore-scripts --no-audit --no-fund --prefer-offline
if errorlevel 1 goto failed
call npm run build --prefix app
if errorlevel 1 goto failed
echo Ready. Run Start-Lagoon.bat for this PC or Start-Lagoon-Home.bat for home play.
exit /b 0
:missing
echo Install Node.js 24 or newer with npm and reopen the terminal.
goto stop
:failed
echo Installation failed. See INSTALL.md and TROUBLESHOOTING.md.
:stop
pause
exit /b 1
