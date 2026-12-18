@echo off
title Tin Tuc AI - PWA + Backend (Cong 4000)
echo Dang khoi dong Tin Tuc AI (PWA iOS/Android + Backend) tai http://localhost:4000 ...
echo Mo link http://^<IP-may-tinh^>:4000 tren Safari iPhone -> Chia se -> Them vao Man hinh chinh!
cd /d "%~dp0backend"
npm.cmd run start
