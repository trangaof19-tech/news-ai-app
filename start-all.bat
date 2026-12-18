@echo off
title News AI App - Khoi dong Backend & Mobile
echo Dang khoi dong News AI Backend (cong 4000)...
start "News AI Backend" cmd /k "cd /d "%~dp0backend" && npm.cmd run dev"
timeout /t 2 /nobreak >nul
echo Dang khoi dong Expo Mobile App (Quet ma QR bang Expo Go)...
start "News AI Mobile (Expo)" cmd /k "cd /d "%~dp0mobile" && npm.cmd start"
