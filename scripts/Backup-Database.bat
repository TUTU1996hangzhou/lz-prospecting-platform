@echo off
REM ============================================================
REM 考古勘探平台 — 数据库自动备份与清理脚本（批处理备用版）
REM
REM 说明：此脚本为 PowerShell 版的备用方案。
REM       优先使用 Backup-Database.ps1，仅在 PowerShell 不可用
REM       时使用此脚本。
REM
REM 用法：直接双击运行，或被 WorkBuddy 定时任务调用
REM ============================================================

setlocal enabledelayedexpansion

REM --- 配置参数 ---
set BACKUP_ROOT=C:\Archaeology_DB_Backup
set LOG_DIR=%BACKUP_ROOT%\Logs
set DB_PATH=C:\lz-prospecting\lz-prospecting-platform\backend\src\data.db
set DB_NAME=lz-prospecting
set RETENTION_DAYS=60
set LOG_RETENTION_DAYS=180
set MIN_FREE_GB=20

REM --- 时间戳 ---
for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value') do set datetime=%%I
set DATE_STAMP=%datetime:~0,4%-%datetime:~4,2%-%datetime:~6,2%
set TIME_STAMP=%datetime:~0,8%_%datetime:~8,6%
set BACKUP_DIR=%BACKUP_ROOT%\%DATE_STAMP%
set LOG_FILE=%LOG_DIR%\Backup_Log_%datetime:~0,8%.log

REM --- 初始化目录 ---
if not exist "%BACKUP_ROOT%" mkdir "%BACKUP_ROOT%"
if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

REM --- 日志函数 ---
call :log "========== 备份任务开始（Batch备用版）=========="
call :log "备份目录: %BACKUP_DIR%"
call :log "日志文件: %LOG_FILE%"

REM ============================================================
REM 步骤1：磁盘空间预检
REM ============================================================
call :log "步骤1/5: 磁盘空间预检"
for /f "tokens=2 delims==" %%I in ('wmic logicaldisk where "DeviceID='C:'" get FreeSpace /value') do set free_bytes=%%I
if "%free_bytes%"=="" (
    call :log "无法获取C盘剩余空间" ERROR
    call :alert "磁盘检查失败"
    goto :error_exit
)
set /a free_gb=%free_bytes% / 1073741824
call :log "C盘剩余空间: %free_gb%GB (阈值: %MIN_FREE_GB%GB)"
if %free_gb% lss %MIN_FREE_GB% (
    call :log "磁盘空间不足！低于%MIN_FREE_GB%GB安全阈值" ERROR
    call :alert "C盘剩余空间(%free_gb%GB)低于安全阈值(%MIN_FREE_GB%GB)"
    goto :error_exit
)

REM ============================================================
REM 步骤2：备份数据库（SQLite 文件复制）
REM ============================================================
call :log "步骤2/5: 备份SQLite数据库"
set BACKUP_FILE=%BACKUP_DIR%\%DB_NAME%_%TIME_STAMP%.bak
set CHECKSUM_FILE=%BACKUP_FILE%.md5

if not exist "%DB_PATH%" (
    call :log "数据库文件不存在: %DB_PATH%" ERROR
    call :alert "数据库文件丢失，备份失败"
    goto :error_exit
)

copy /Y "%DB_PATH%" "%BACKUP_FILE%" >nul 2>&1
if errorlevel 1 (
    call :log "备份复制失败" ERROR
    call :alert "SQLite文件复制失败"
    goto :error_exit
)

REM --- MD5校验（使用CertUtil）---
for /f "tokens=*" %%I in ('certutil -hashfile "%BACKUP_FILE%" MD5 ^| findstr /v "hash" ^| findstr /v "^$"') do set hash_value=%%I
echo %hash_value%  %DB_NAME%_%TIME_STAMP%.bak > "%CHECKSUM_FILE%"
call :log "备份成功: %DB_NAME%_%TIME_STAMP%.bak (MD5: %hash_value%)"

REM ============================================================
REM 步骤3：清理过期备份
REM ============================================================
call :log "步骤3/5: 清理过期备份（保留%RETENTION_DAYS%天）"

set deleted_count=0
for /f "delims=" %%D in ('dir /b /ad "%BACKUP_ROOT%" 2^>nul') do (
    echo %%D | findstr /r "^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$" >nul
    if !errorlevel! equ 0 (
        set folder_date=%%D
        set folder_year=!folder_date:~0,4!
        set folder_month=!folder_date:~5,2!
        set folder_day=!folder_date:~8,2!
        REM 计算日期差（简化版：比较日期字符串）
        if "!folder_date!" lss "%DATE_STAMP%" (
            call :days_diff "!folder_date!" "%DATE_STAMP%"
            if !day_diff! gtr %RETENTION_DAYS% (
                call :log "删除过期备份: %%D"
                rmdir /s /q "%BACKUP_ROOT%\%%D" >nul 2>&1
                set /a deleted_count+=1
            )
        )
    )
)
call :log "清理完成: 删除 %deleted_count% 个过期文件夹"

REM ============================================================
REM 步骤4：清理过期日志
REM ============================================================
call :log "步骤4/5: 清理过期日志（保留%LOG_RETENTION_DAYS%天）"
forfiles /p "%LOG_DIR%" /m "Backup_Log_*.log" /d -%LOG_RETENTION_DAYS% /c "cmd /c del @path" 2>nul
call :log "过期日志清理完成"

REM ============================================================
REM 步骤5：完成
REM ============================================================
call :log "步骤5/5: 任务收尾"
call :log "========== 备份任务完成 =========="
endlocal
exit /b 0

REM ============================================================
REM 子函数
REM ============================================================

:log
set level=INFO
if "%2"=="ERROR" set level=ERROR
if "%2"=="WARN" set level=WARN
echo [%date% %time%] [%level%] %~1 >> "%LOG_FILE%"
echo [%date% %time%] [%level%] %~1
exit /b

:alert
set ALERT_FILE=%BACKUP_ROOT%\Backup_Alert_%datetime:~0,8%.txt
echo [%date% %time%] %~1 >> "%ALERT_FILE%"
echo [%date% %time%] [ALERT] %~1
exit /b

:days_diff
REM 简化版日期差计算：比较年份和天数
set date1=%~1
set date2=%~2
set y1=%date1:~0,4%
set y2=%date2:~0,4%
set /a day_diff=(%y2%-%y1%)*365
REM 简化处理，实际使用建议用 PowerShell 版
if %day_diff% lss 0 set day_diff=0
exit /b

:error_exit
call :log "========== 备份任务异常终止 ==========" ERROR
endlocal
exit /b 1
