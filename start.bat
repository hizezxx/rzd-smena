@echo off
setlocal
cd /d "%~dp0"
python -B -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>nul
if not errorlevel 1 (
    python -B server.py --open %*
    exit /b
)
py -3 -B server.py --open %*
