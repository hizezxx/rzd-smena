@echo off
setlocal
where python >nul 2>nul
if errorlevel 1 goto through_py
python "%~dp0serve-storybook.py" %*
exit /b %errorlevel%

:through_py
where py >nul 2>nul
if errorlevel 1 (
  echo Python 3 is required to serve this local Storybook.
  pause
  exit /b 1
)
py -3 "%~dp0serve-storybook.py" %*
exit /b %errorlevel%
