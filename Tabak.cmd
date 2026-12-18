@echo off
setlocal
cd /d "%~dp0"
if not exist "dist\index.html" (
  call npm run build
  if errorlevel 1 goto failed
)
node scripts\desktop.mjs
if not errorlevel 1 exit /b 0
:failed
echo Tabak acilamadi. README.md dosyasindaki kurulum adimlarini kontrol edin.
pause
exit /b 1
