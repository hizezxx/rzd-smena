@echo off
setlocal
cd /d "%~dp0"
set "STORYBOOK_DISABLE_TELEMETRY=true"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20.19+ or 22.12+ is required.
  pause
  exit /b 1
)
if not exist "node_modules\storybook\package.json" (
  call npm ci --no-audit --no-fund
  if errorlevel 1 exit /b 1
)
echo http://127.0.0.1:6006
call npm run storybook
exit /b %errorlevel%
