@echo off
rem Starts the newest Runeglass build. A copy that is already open is closed first,
rem because only one can run at a time.
setlocal
set "APP=%~dp0main\dist\win-unpacked\Runeglass.exe"

if not exist "%APP%" (
  echo Runeglass has not been built yet. This file is missing:
  echo %APP%
  pause
  exit /b 1
)

taskkill /IM Runeglass.exe /T /F >nul 2>&1 && timeout /t 1 /nobreak >nul
start "" "%APP%" %*
