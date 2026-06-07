# ================================================
# 良渚勘探平台 - 快速更新脚本 (Windows)
# ================================================
# 使用方法:
#   以管理员身份运行 PowerShell:
#   .\update.ps1
#
# 功能:
#   1. 拉取最新代码 (git pull)
#   2. 安装依赖
#   3. 重新构建前端
#   4. 重启后端服务
# ================================================

param(
    [string]$ProjectDir = "",
    [switch]$SkipBuild,
    [switch]$BackupFirst
)

$ErrorActionPreference = "Stop"

# 自动检测项目目录
if ([string]::IsNullOrEmpty($ProjectDir)) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    if (Test-Path "$scriptDir\package.json") {
        $ProjectDir = $scriptDir
    } else {
        $ProjectDir = "C:\lz-prospecting\lz-prospecting-platform"
    }
}

function Write-Step($msg) { Write-Host "`n[$((Get-Date).ToString('HH:mm:ss'))] " -ForegroundColor Cyan -NoNewline; Write-Host $msg }
function Write-Ok($msg)   { Write-Host "  [OK] " -ForegroundColor Green -NoNewline; Write-Host $msg }
function Write-Warn($msg) { Write-Host "  [!] " -ForegroundColor Yellow -NoNewline; Write-Host $msg }

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  良渚勘探平台 - 快速更新" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 检查目录
if (!(Test-Path "$ProjectDir\.git")) {
    Write-Host "  [X] 错误: 未找到项目目录或不是 Git 仓库" -ForegroundColor Red
    Write-Host "  请先运行 deploy.ps1 进行部署" -ForegroundColor Yellow
    pause
    exit 1
}

Set-Location $ProjectDir

# ========== 可选：备份 ==========
if ($BackupFirst) {
    Write-Step "备份当前数据..."
    $backupScript = "$ProjectDir\backup.ps1"
    if (Test-Path $backupScript) {
        & $backupScript
    } else {
        # 简单备份数据库
        $dbPath = "$ProjectDir\backend\src\data.db"
        if (Test-Path $dbPath) {
            $backupDb = "$ProjectDir\backups\data_$(Get-Date -Format 'yyyyMMdd_HHmmss').db"
            Copy-Item $dbPath $backupDb
            Write-Ok "数据库已备份到 $backupDb"
        }
    }
}

# ========== 拉取代码 ==========
Write-Step "拉取最新代码..."
git pull
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [X] Git 拉取失败" -ForegroundColor Red
    pause
    exit 1
}
Write-Ok "代码已更新"

# ========== 安装依赖 ==========
Write-Step "安装前端依赖..."
npm install --legacy-peer-deps 2>$null
if ($LASTEXITCODE -ne 0) { npm install }
Write-Ok "前端依赖已更新"

Write-Step "安装后端依赖..."
Set-Location "$ProjectDir\backend"
npm install --legacy-peer-deps 2>$null
if ($LASTEXITCODE -ne 0) { npm install }
Write-Ok "后端依赖已更新"

# ========== 构建前端 ==========
if (!$SkipBuild) {
    Write-Step "构建前端..."
    Set-Location $ProjectDir
    npm run build

    if (!(Test-Path "$ProjectDir\dist\index.html")) {
        Write-Host "  [X] 前端构建失败" -ForegroundColor Red
        pause
        exit 1
    }
    Write-Ok "前端构建完成"
} else {
    Write-Warn "跳过前端构建"
}

# ========== 重启后端 ==========
Write-Step "重启后端服务..."
pm2 restart lz-backend
if ($LASTEXITCODE -ne 0) {
    Write-Warn "PM2 重启失败，尝试重新启动..."
    Set-Location "$ProjectDir\backend"
    pm2 delete lz-backend 2>$null
    pm2 start src/index.js --name "lz-backend"
}
pm2 save
Write-Ok "后端服务已重启"

# ========== 重启 IIS ==========
Write-Step "重启 IIS..."
iisreset /restart 2>$null
Write-Ok "IIS 已重启"

# ========== 验证 ==========
Write-Step "验证服务..."
Start-Sleep -Seconds 2

try {
    $health = Invoke-RestMethod http://localhost:3002/api/health -TimeoutSec 5
    Write-Ok "后端服务正常"
} catch {
    Write-Warn "后端服务可能未就绪，请稍后检查"
}

# ========== 完成 ==========
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  更新完成!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "  访问地址: http://47.96.156.226" -ForegroundColor Cyan
Write-Host ""
