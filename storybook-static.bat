@echo off
setlocal
if not exist "%~dp0storybook-static\storybook-static.bat" (
  echo Storybook build is missing. Run npm run build-storybook.
  pause
  exit /b 1
)
call "%~dp0storybook-static\storybook-static.bat" %*
exit /b %errorlevel%
