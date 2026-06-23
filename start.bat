@echo off
chcp 65001 >nul
cd /d "D:\Work\考古勘探\lz-prospecting-platform"

echo 🏛️  良渚考古勘探管理平台 — 启动中...
echo.
echo    后端启动中，请稍候...

start "" /B npx electron .

echo    桌面端正在启动，窗口即将弹出~
echo.
