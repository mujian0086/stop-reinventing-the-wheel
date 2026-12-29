@echo off
setlocal
cd /d "%~dp0"
node "%~dp0bin\prior-art.mjs" desk --open
if errorlevel 1 pause
endlocal
