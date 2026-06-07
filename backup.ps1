# ================================================
# 良渚勘探平台 - 数据备份脚本 (Windows)
# ================================================
# 使用方法:
#   以管理员身份运行 PowerShell:
#   .\backup.ps1
#
# 可选参数:
#   .\backup.ps1 -BackupDir "D:\backups"  # 指定备份目录
# ================================================

param(
    [string]$BackupDir = "C:\lz-prospecting\backups",
    [int]$KeepDays = 30
)

$ErrorActionPreference = "Stop"

# 自动检测项目目录
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (Test-Path "$scriptDir\package.json") {
    $ProjectDir = $scriptDir
} else {
    $ProjectDir = "C:\lz-prospecting\lz-prospecting-platform"
}
$DbPath = "$ProjectDir\backend\src\data.db"
$UploadsDir = "$ProjectDir\backend\uploads"
$Date = Get-Date -Format "yyyyMMdd_HHmmss"
$BackupName = "backup_$Date"
$BackupPath = "$BackupDir\$BackupName"

# 创建备份目录
if (!(Test-Path $BackupPath)) {
    New-Item -ItemType Directory -Path $BackupPath -Force | Out-Null
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  良渚勘探平台 - 数据备份" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  备份时间: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Gray
Write-Host "  备份目录: $BackupPath" -ForegroundColor Gray
Write-Host ""

# ========== 备份数据库 ==========
Write-Host "[1/3] 备份数据库..." -ForegroundColor Cyan
if (Test-Path $DbPath) {
    Copy-Item $DbPath "$BackupPath\data.db" -Force
    $dbSize = (Get-Item $DbPath).Length / 1KB
    Write-Host "  [OK] 数据库备份完成 ($([math]::Round($dbSize, 1)) KB)" -ForegroundColor Green
} else {
    Write-Host "  [!] 警告: 数据库文件不存在: $DbPath" -ForegroundColor Yellow
}

# ========== 备份上传文件 ==========
Write-Host "[2/3] 备份上传文件..." -ForegroundColor Cyan
if (Test-Path $UploadsDir) {
    $uploadsCount = (Get-ChildItem $UploadsDir -File).Count
    if ($uploadsCount -gt 0) {
        Compress-Archive -Path "$UploadsDir\*" -DestinationPath "$BackupPath\uploads.zip" -Force
        Write-Host "  [OK] 上传文件备份完成 ($uploadsCount 个文件)" -ForegroundColor Green
    } else {
        Write-Host "  [!] 上传目录为空，跳过" -ForegroundColor Yellow
    }
} else {
    Write-Host "  [!] 警告: 上传目录不存在: $UploadsDir" -ForegroundColor Yellow
}

# ========== 生成备份信息 ==========
Write-Host "[3/3] 生成备份信息..." -ForegroundColor Cyan

$backupInfo = @{
    backupTime = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    dbPath = $DbPath
    uploadsPath = $UploadsDir
    dbExists = (Test-Path $DbPath)
    uploadsCount = if (Test-Path $UploadsDir) { (Get-ChildItem $UploadsDir -File).Count } else { 0 }
} | ConvertTo-Json

$backupInfo | Out-File "$BackupPath\info.json" -Encoding UTF8
Write-Host "  [OK] 备份信息已生成" -ForegroundColor Green

# ========== 清理旧备份 ==========
Write-Host ""
Write-Host "清理 $KeepDays 天前的备份..." -ForegroundColor Cyan

$cutoffDate = (Get-Date).AddDays(-$KeepDays)
$oldBackups = Get-ChildItem $BackupDir -Directory | Where-Object {
    $_.Name -match "^backup_" -and $_.CreationTime -lt $cutoffDate
}

if ($oldBackups) {
    foreach ($old in $oldBackups) {
        Remove-Item $old.FullName -Recurse -Force
        Write-Host "  已删除: $($old.Name)" -ForegroundColor Gray
    }
    Write-Host "  [OK] 清理完成，删除了 $($oldBackups.Count) 个旧备份" -ForegroundColor Green
} else {
    Write-Host "  [OK] 无需清理" -ForegroundColor Green
}

# ========== 显示统计 ==========
$allBackups = Get-ChildItem $BackupDir -Directory | Where-Object { $_.Name -match "^backup_" }
$totalSize = (Get-ChildItem $BackupDir -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  备份完成!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "  备份位置: $BackupPath" -ForegroundColor White
Write-Host "  备份总数: $($allBackups.Count)" -ForegroundColor White
Write-Host "  总占用:   $([math]::Round($totalSize, 1)) MB" -ForegroundColor White
Write-Host ""

# 列出备份内容
Write-Host "  备份内容:" -ForegroundColor White
Get-ChildItem $BackupPath | ForEach-Object {
    $size = if ($_.PSIsContainer) { "DIR" } else { "$([math]::Round($_.Length / 1KB, 1)) KB" }
    Write-Host "    $($_.Name) ($size)" -ForegroundColor Gray
}
Write-Host ""
