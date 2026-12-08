@echo off
setlocal
cd /d "%~dp0"
title Papertrail
where py >nul 2>&1
if not errorlevel 1 (
    py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
    if not errorlevel 1 goto use_py
)
where python >nul 2>&1
if not errorlevel 1 (
    python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
    if not errorlevel 1 goto use_python
)
echo Papertrail needs Python 3.10 or newer.
echo Download Python from https://www.python.org/downloads/
echo Then run Start-Papertrail.cmd again.
pause
exit /b 1

:use_py
py -3 "%~dp0launch.py"
goto done

:use_python
python "%~dp0launch.py"

:done
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" pause
exit /b %RESULT%
