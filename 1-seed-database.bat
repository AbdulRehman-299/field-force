@echo off
cd /d "%~dp0server"
call npm run seed
pause
