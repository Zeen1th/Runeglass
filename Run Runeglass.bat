@echo off
rem Starts the newest Runeglass build. A copy that is already open is closed first,
rem because only one can run at a time.
setlocal
set "DIST=%~dp0main\dist"
set "APP="
for /f "delims=" %%V in ('dir /b /ad /tc /o-d "%DIST%\v*" 2^>nul') do (
  if not defined APP if exist "%DIST%\%%V\win-unpacked\Runeglass.exe" set "APP=%DIST%\%%V\win-unpacked\Runeglass.exe"
)

if not defined APP (
  echo Runeglass has not been built yet. Nothing was found in:
  echo %DIST%
  pause
  exit /b 1
)

taskkill /IM Runeglass.exe /T /F >nul 2>&1 && timeout /t 1 /nobreak >nul
start "" "%APP%" %*
