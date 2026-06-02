@echo off
echo ============================================================
echo   Deploy Script Starting...
echo ============================================================
echo.

powershell -ExecutionPolicy Bypass -NoExit -File "%~dp0deploy-simple.ps1"

echo.
echo ============================================================
echo   Script finished. Press any key to close this window.
echo ============================================================
pause >nul
