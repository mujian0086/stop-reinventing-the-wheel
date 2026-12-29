@echo off
setlocal
cd /d "%~dp0"
node "%~dp0bin\srtw.mjs" desk --open
if errorlevel 1 pause
endlocal
