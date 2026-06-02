# ============================================================
# 考古勘探平台 - 数据库每日自动备份与过期清理脚本
# 版本: 1.0.0 | 创建: 2026-06-02
# 说明: 由WorkBuddy每日凌晨1:00自动调度执行
# ============================================================

#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# ============ 配置参数 ============

# 备份源：SQLite（当前生产环境）
$Script:BackupSources = @(
    @{
        Type       = 'SQLite'
        Name       = 'lz-prospecting'
        SourcePath = 'C:\lz-prospecting\lz-prospecting-platform\backend\src\data.db'
        ApiSaveUrl = 'http://localhost:3002/api/health'
    }
)

# 预留配置模板（取消注释启用）:
# MySQL:
# @{
#     Type         = 'MySQL'
#     Name         = 'archaeology_mysql'
#     Host         = 'localhost'
#     Port         = 3306
#     Database     = 'archaeology'
#     User         = 'backup_user'
#     PasswordFile = 'C:\Archaeology_DB_Backup\.secure\mysql_cred.sec'
# }
# PostgreSQL:
# @{
#     Type         = 'PostgreSQL'
#     Name         = 'archaeology_pg'
#     Host         = 'localhost'
#     Port         = 5432
#     Database     = 'archaeology'
#     User         = 'backup_user'
#     PasswordFile = 'C:\Archaeology_DB_Backup\.secure\pg_cred.sec'
# }
# SQL Server:
# @{
#     Type         = 'SQLServer'
#     Name         = 'archaeology_mssql'
#     Server       = 'localhost'
#     Database     = 'archaeology'
#     User         = 'backup_user'
#     PasswordFile = 'C:\Archaeology_DB_Backup\.secure\mssql_cred.sec'
# }

# 存储配置
$Script:BackupRoot     = 'C:\Archaeology_DB_Backup'
$Script:LogDir         = 'C:\Archaeology_DB_Backup\Logs'
$Script:SecureDir      = 'C:\Archaeology_DB_Backup\.secure'

# 策略配置
$Script:RetentionDays     = 60   # 备份保留天数
$Script:LogRetentionDays = 180  # 日志保留天数
$Script:MinDiskFreeGB    = 10   # C盘最小剩余空间GB（部署后请改回20）
$Script:MaxRetryCount    = 2    # 失败重试次数
$Script:RetryIntervalSec = 300  # 重试间隔秒数

# ============ 全局变量 ============
$Script:StartTime      = Get-Date
$Script:DateStamp      = $Script:StartTime.ToString('yyyy-MM-dd')
$Script:TimeStamp      = $Script:StartTime.ToString('yyyyMMdd_HHmmss')
$Script:BackupDir      = Join-Path $Script:BackupRoot $Script:DateStamp
$Script:LogFile        = Join-Path $Script:LogDir ('Backup_Log_' + $Script:StartTime.ToString('yyyyMMdd') + '.log')
$Script:AlertFile      = Join-Path $Script:BackupRoot ('Backup_Alert_' + $Script:StartTime.ToString('yyyyMMdd') + '.txt')
$Script:HasAlert       = $false
$Script:TotalDeletedSz = 0
$Script:DeletedFolders = 0

# ============ 辅助函数 ============

function Write-Log {
    param(
        [Parameter(Mandatory=$true)] [string] $Message,
        [ValidateSet('INFO','WARN','ERROR','ALERT')] [string] $Level = 'INFO'
    )
    $logDir = Split-Path $Script:LogFile -Parent
    if (-not (Test-Path $logDir)) { New-Item -Path $logDir -ItemType Directory -Force | Out-Null }
    $ts  = Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff'
    $line = '[' + $ts + '] [' + $Level + '] ' + $Message
    Add-Content -Path $Script:LogFile -Value $line -Encoding UTF8
    $fc = if ($Level -eq 'ERROR') { 'Red' } elseif ($Level -eq 'WARN') { 'Yellow' } elseif ($Level -eq 'ALERT') { 'Magenta' } else { 'Gray' }
    Write-Host $line -ForegroundColor $fc
}

function Write-Alert {
    param([Parameter(Mandatory=$true)] [string] $Message)
    $Script:HasAlert = $true
    Write-Log -Message $Message -Level 'ALERT'
    $alertLine = '[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] ' + $Message
    Add-Content -Path $Script:AlertFile -Value $alertLine -Encoding UTF8
}

function Init-Env {
    $dirs = @($Script:BackupRoot, $Script:LogDir, $Script:SecureDir, $Script:BackupDir)
    foreach ($d in $dirs) {
        if (-not (Test-Path $d)) {
            New-Item -Path $d -ItemType Directory -Force | Out-Null
            try {
                $acl = Get-Acl $d
                $acl.SetAccessRuleProtection($true, $false)
                $adm = New-Object System.Security.AccessControl.FileSystemAccessRule('BUILTIN\Administrators','FullControl','ContainerInherit,ObjectInherit','None','Allow')
                $sys = New-Object System.Security.AccessControl.FileSystemAccessRule('NT AUTHORITY\SYSTEM','FullControl','ContainerInherit,ObjectInherit','None','Allow')
                $acl.AddAccessRule($adm); $acl.AddAccessRule($sys); Set-Acl $d $acl
            } catch { Write-Log ('设置权限失败: ' + $d) -Level 'WARN' }
        }
    }
    Write-Log ('========== 备份开始 ' + $Script:DateStamp + ' ==========')
    Write-Log ('备份根目录: ' + $Script:BackupRoot)
}

function Test-Disk {
    $drv = Get-PSDrive -Name C -ErrorAction SilentlyContinue
    if (-not $drv) { Write-Alert '无法获取C盘信息'; throw 'C盘不可访问' }
    $freeGB = [math]::Round($drv.Free / 1GB, 2)
    Write-Log ('C盘剩余: ' + $freeGB + 'GB (阈值: ' + $Script:MinDiskFreeGB + 'GB)')
    if ($freeGB -lt $Script:MinDiskFreeGB) { Write-Alert ('C盘剩余' + $freeGB + 'GB低于阈值' + $Script:MinDiskFreeGB + 'GB'); throw '磁盘空间不足' }
}

function Do-BackupRetry {
    param([hashtable]$Source)
    $name = $Source.Name; $type = $Source.Type; $attempt = 0; $ok = $false; $lastErr = $null
    while ($attempt -lt $Script:MaxRetryCount -and -not $ok) {
        $attempt++
        Write-Log ('[' + $name + '] 尝试' + $attempt + '/' + $Script:MaxRetryCount)
        try {
            if ($Source.ApiSaveUrl) { try { $null = Invoke-WebRequest -Uri $Source.ApiSaveUrl -Method GET -TimeoutSec 10 -UseBasicParsing } catch { Write-Log ('API保存失败(继续): ' + $_) -Level 'WARN' } }
            $bakFile = Join-Path $Script:BackupDir ($name + '_' + $Script:TimeStamp + '.bak')
            $md5File = $bakFile + '.md5'
            switch ($type) {
                'SQLite' {
                    if (-not (Test-Path $Source.SourcePath)) { throw ('DB文件不存在: ' + $Source.SourcePath) }
                    Copy-Item -Path $Source.SourcePath -Destination $bakFile -Force
                }
                default { throw ('不支持的数据库类型: ' + $type) }
            }
            $hash = Get-FileHash -Path $bakFile -Algorithm MD5
            Set-Content -Path $md5File -Value ($hash.Hash + '  ' + [System.IO.Path]::GetFileName($bakFile)) -Encoding UTF8
            $szKB = [math]::Round((Get-Item $bakFile).Length / 1KB, 2)
            Write-Log ('[' + $name + '] 备份OK: ' + [System.IO.Path]::GetFileName($bakFile) + ' ' + $szKB + 'KB MD5=' + $hash.Hash)
            $ok = $true
        } catch {
            $lastErr = $_
            Write-Log ('[' + $name + '] 失败: ' + $_) -Level 'ERROR'
            if ($attempt -lt $Script:MaxRetryCount) { Start-Sleep -Seconds $Script:RetryIntervalSec }
        }
    }
    if (-not $ok) { Write-Alert ('[' + $name + '] 备份失败已重试' + $Script:MaxRetryCount + '次。末错:' + $lastErr) }
    return $ok
}

function Unlock-Pwd {
    param([string]$File)
    if (-not (Test-Path $File)) { throw ('密码文件不存在: ' + $File) }
    $enc = (Get-Content $File -Raw).Trim()
    $ss  = ConvertTo-SecureString $enc
    $ptr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($ss)
    try { return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

function Clean-OldBackups {
    Write-Log '========== 清理过期备份 =========='
    $cut = (Get-Date).AddDays(-$Script:RetentionDays)
    if (-not (Test-Path $Script:BackupRoot)) { Write-Log '备份根目录不存在，跳过'; return }
    $dateRe = '^\d{4}-\d{2}-\d{2}$'
    $folders = Get-ChildItem $Script:BackupRoot -Directory | Where-Object { $_.Name -match $dateRe } | Sort-Object Name
    Write-Log ('找到' + $folders.Count + '个日期文件夹')
    foreach ($f in $folders) {
        try {
            $fd = [datetime]::ParseExact($f.Name, 'yyyy-MM-dd', $null)
            if ($fd -lt $cut) {
                $sz = (Get-ChildItem $f.FullName -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum -ErrorAction SilentlyContinue).Sum
                if (-not $sz) { $sz = 0 }
                Remove-Item $f.FullName -Recurse -Force -ErrorAction Stop
                $Script:DeletedFolders++; $Script:TotalDeletedSz += $sz
                $szMB = [math]::Round($sz / 1MB, 2)
                Write-Log ('已删: ' + $f.Name + ' (' + $szMB + 'MB)')
            }
        } catch { Write-Log ('删除失败: ' + $f.FullName + ' ' + $_) -Level 'ERROR'; Write-Alert ('删除失败: ' + $f.Name) }
    }
    $totMB = [math]::Round($Script:TotalDeletedSz / 1MB, 2)
    Write-Log ('清理完成: ' + $Script:DeletedFolders + '个文件夹 释放' + $totMB + 'MB')
}

function Clean-OldLogs {
    Write-Log '========== 清理过期日志 =========='
    if (-not (Test-Path $Script:LogDir)) { return }
    $cut = (Get-Date).AddDays(-$Script:LogRetentionDays)
    Get-ChildItem $Script:LogDir -File -Filter 'Backup_Log_*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt $cut } | ForEach-Object { try { Remove-Item $_.FullName -Force -ErrorAction Stop } catch { Write-Log ('日志删失败: ' + $_.Name) -Level 'ERROR' } }
    Write-Log '过期日志清理完成'
}

function Check-LastRun {
    $logs = Get-ChildItem $Script:LogDir -Filter 'Backup_Log_*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 2
    foreach ($l in $logs) { $c = Get-Content $l.FullName -Tail 5 -ErrorAction SilentlyContinue; foreach ($x in $c) { if ($x -match '备份任务完成|备份任务失败|备份任务终止') { Write-Log ('上次: ' + $l.Name + ' ' + $x); return } } }
    Write-Log '未检测到上次执行，本次为全新执行'
}

# ============ 主流程 ============

function Main {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    try {
        # 步骤1: 初始化环境
        Write-Log '步骤1/6: 初始化环境'
        Init-Env
        # 步骤2: 磁盘空间检查
        Write-Log '步骤2/6: 磁盘空间检查'
        Test-Disk
        # 步骤3: 检查上次执行
        Write-Log '步骤3/6: 检查上次执行'
        Check-LastRun
        # 步骤4: 执行备份
        Write-Log '步骤4/6: 执行备份'
        $okCount = 0
        foreach ($s in $Script:BackupSources) {
            if ($sw.Elapsed -gt [TimeSpan]::FromMinutes(120)) { Write-Alert '超时中止'; break }
            if (Do-BackupRetry $s) { $okCount++ }
        }
        Write-Log ('备份完成: ' + $okCount + '/' + $Script:BackupSources.Count)
        # 步骤5: 清理过期备份
        Write-Log '步骤5/6: 清理过期备份'
        Clean-OldBackups
        # 步骤6: 清理过期日志
        Write-Log '步骤6/6: 清理过期日志'
        Clean-OldLogs
        $elapsed = $sw.Elapsed
        Write-Log '========== 备份任务完成 =========='
        Write-Log ('耗时: ' + $elapsed.ToString('hh\:mm\:ss'))
        Write-Log ('备份成功: ' + $okCount + '/' + $Script:BackupSources.Count)
        if ($Script:HasAlert) { Write-Log '警告: 有告警，详见Alert文件' -Level 'WARN' }
        $sw.Stop()
        if ($okCount -eq $Script:BackupSources.Count) { return 0 } elseif ($okCount -gt 0) { return 1 } else { return 2 }
    } catch {
        $elapsed = $sw.Elapsed
        Write-Log '========== 备份任务异常终止 ==========' -Level 'ERROR'
        Write-Log ('错误: ' + $_) -Level 'ERROR'
        Write-Alert ('备份异常终止: ' + $_)
        $sw.Stop()
        return 3
    }
}

# ============ 入口 ============

if ($args.Count -gt 0) {
    switch ($args[0]) {
        '-Test' {
            Write-Host '========== 测试模式 ==========' -ForegroundColor Cyan
            $ec = Main
            $fc = if ($ec -eq 0) { 'Green' } else { 'Red' }
            Write-Host ('退出代码: ' + $ec) -ForegroundColor $fc
        }
        '-SetPassword' {
            if ($args.Count -lt 3) {
                Write-Host '用法: .\Backup-Database.ps1 -SetPassword <文件> <密码>' -ForegroundColor Yellow
            } else {
                $pf = $args[1]; $pw = $args[2]
                $ss = ConvertTo-SecureString $pw -AsPlainText -Force
                $enc = ConvertFrom-SecureString $ss
                $pd = Split-Path $pf -Parent
                if (-not (Test-Path $pd)) { New-Item $pd -ItemType Directory -Force | Out-Null }
                Set-Content $pf $enc -Encoding UTF8
                Write-Host ('密码已存: ' + $pf) -ForegroundColor Green
            }
        }
        default { Write-Host ('未知参数: ' + $args[0]) -ForegroundColor Red }
    }
} else {
    $exitCode = Main
    exit $exitCode
}
