@echo off
rem Starts the job finder. First run installs the packages and builds the page (needs internet, takes a minute).
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist "backend\node_modules" goto setup
if not exist "frontend\node_modules" goto setup
if not exist "frontend\dist\index.html" goto setup
goto run

:setup
echo First start: installing packages and building the page...
call npm run setup
if errorlevel 1 (
  echo Setup failed. Read the messages above.
  pause
  exit /b 1
)

:run
start "" http://localhost:4321
call npm start
pause
