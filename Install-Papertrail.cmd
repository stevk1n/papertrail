@echo off
setlocal
title Papertrail Downloader
set "PAPERTRAIL_INSTALL_DIR=%LOCALAPPDATA%\Papertrail"
echo Papertrail - Windows downloader
echo Source: https://github.com/stevk1n/papertrail
echo Install location: "%PAPERTRAIL_INSTALL_DIR%"
echo.
if exist "%PAPERTRAIL_INSTALL_DIR%\Start-Papertrail.cmd" goto installed
if exist "%PAPERTRAIL_INSTALL_DIR%" (
    echo An existing Papertrail folder was found. No files were changed.
    echo Rename or back up that folder before installing a fresh copy.
    pause
    exit /b 1
)
echo This will download and extract the latest source from GitHub.
echo Python 3.10 or newer is required to run the application.
choice /c YN /n /m "Install Papertrail now? [Y/N] "
if errorlevel 2 exit /b 0
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $dest=$env:PAPERTRAIL_INSTALL_DIR; $stage=Join-Path $env:LOCALAPPDATA ('Papertrail-download-'+[Guid]::NewGuid().ToString('N')); try { New-Item -ItemType Directory -Path $stage | Out-Null; $zip=Join-Path $stage 'papertrail.zip'; Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/stevk1n/papertrail/archive/refs/heads/main.zip' -OutFile $zip; Expand-Archive -LiteralPath $zip -DestinationPath $stage; $source=Join-Path $stage 'papertrail-main'; if (!(Test-Path -LiteralPath (Join-Path $source 'Start-Papertrail.cmd')) -or !(Test-Path -LiteralPath (Join-Path $source 'standalone\server.py'))) { throw 'Downloaded archive is incomplete.' }; if (Test-Path -LiteralPath $dest) { throw 'Install folder already exists.' }; [IO.Directory]::Move($source,$dest); Write-Host 'Papertrail installed.' } catch { Write-Error -ErrorAction Continue $_; exit 1 } finally { if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue } }"
if errorlevel 1 (
    echo Installation failed. Existing files were not overwritten.
    pause
    exit /b 1
)
:installed
echo Opening existing or newly installed Papertrail.
echo To run again, open "%PAPERTRAIL_INSTALL_DIR%\Start-Papertrail.cmd".
call "%PAPERTRAIL_INSTALL_DIR%\Start-Papertrail.cmd"
exit /b %ERRORLEVEL%
