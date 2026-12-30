@echo off
title Yangitu — macOS 26 Tahoe for Windows
cd /d "%~dp0dist-app"
if not exist "yangitu.exe" (
  echo [Yangitu] dist-app\yangitu.exe not found. Run scripts\package-portable.ps1 first.
  pause
  exit /b 1
)
start "" "%~dp0dist-app\yangitu.exe"
exit /b 0
