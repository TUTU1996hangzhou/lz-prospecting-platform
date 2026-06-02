@echo off
REM 定时备份设置脚本 - Windows
REM 以管理员身份运行此脚本

echo ========== 勘探平台定时备份设置 ==========

REM 获取当前目录
set SCRIPT_DIR=%~dp0
set SCRIPT_DIR=%SCRIPT_DIR:~0,-1%

REM 检查 node 是否可用
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo 错误: 未找到 node 命令，请确保 Node.js 已安装并添加到 PATH
    pause
    exit /b 1
)

REM 创建备份目录
if not exist "%SCRIPT_DIR%\backups" (
    mkdir "%SCRIPT_DIR%\backups"
    echo 已创建备份目录: %SCRIPT_DIR%\backups
)

REM 创建日志目录
if not exist "%SCRIPT_DIR%\logs" (
    mkdir "%SCRIPT_DIR%\logs"
    echo 已创建日志目录: %SCRIPT_DIR%\logs
)

REM 创建 Windows 任务计划
echo.
echo 设置定时任务（每天凌晨3点执行）...
schtasks /create /tn "LZProspectingBackup" /tr "node \"%SCRIPT_DIR%\backup.js\" >> \"%SCRIPT_DIR%\logs\backup.log\" 2>&1" /sc daily /st 03:00 /f

if %ERRORLEVEL% equ 0 (
    echo.
    echo ========== 设置成功 ==========
    echo 备份任务已创建，每天凌晨3点自动执行
    echo 备份目录: %SCRIPT_DIR%\backups
    echo 日志文件: %SCRIPT_DIR%\logs\backup.log
) else (
    echo.
    echo 设置失败，请尝试手动设置或以管理员身份运行
)

echo.
pause