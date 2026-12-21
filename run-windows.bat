@echo off
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
if not exist node_modules\express (
  echo Dang cai thu vien lan dau...
  npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Khoi dong MediMarket...
npm start
pause
