# ============================================================
# 考古勘探项目管理平台 - 一键部署脚本
# 使用方法：右键点击此脚本 -> "使用 PowerShell 运行"
# ============================================================

# 设置错误处理
$ErrorActionPreference = "Stop"

# 颜色输出函数
function Write-Color($text, $color = "White") {
    Write-Host $text -ForegroundColor $color
}

function Write-Step($step, $message) {
    Write-Host "`n[" -NoNewline
    Write-Host "第${step}步" -ForegroundColor Green -NoNewline
    Write-Host "] $message" -ForegroundColor Cyan
}

function Write-Success($message) {
    Write-Host "  ✓ $message" -ForegroundColor Green
}

function Write-Error($message) {
    Write-Host "  ✗ $message" -ForegroundColor Red
}

function Write-Warning($message) {
    Write-Host "  ⚠ $message" -ForegroundColor Yellow
}

# 清屏并显示欢迎信息
Clear-Host
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  考古勘探项目管理平台 - 一键部署脚本" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "本脚本将自动完成以下操作：" -ForegroundColor White
Write-Host "  1. 检查并安装 Node.js" -ForegroundColor Gray
Write-Host "  2. 安装 PM2 进程管理器" -ForegroundColor Gray
Write-Host "  3. 安装项目依赖" -ForegroundColor Gray
Write-Host "  4. 构建前端项目" -ForegroundColor Gray
Write-Host "  5. 配置并启动后端服务" -ForegroundColor Gray
Write-Host "  6. 配置 IIS 网站" -ForegroundColor Gray
Write-Host "  7. 开放防火墙端口" -ForegroundColor Gray
Write-Host ""

# 确认继续
$continue = Read-Host "按 Enter 开始部署，或输入 q 退出"
if ($continue -eq "q") {
    Write-Host "已取消部署" -ForegroundColor Yellow
    exit
}

# ============================================================
# 第一步：检查并安装 Node.js
# ============================================================
Write-Step 1 "检查 Node.js 环境"

try {
    $nodeVersion = node -v 2>$null
    if ($nodeVersion) {
        Write-Success "Node.js 已安装: $nodeVersion"
    }
} catch {
    Write-Warning "Node.js 未安装，正在自动安装..."

    # 下载 Node.js 安装包
    $nodeUrl = "https://nodejs.org/dist/v18.20.4/node-v18.20.4-x64.msi"
    $nodeMsi = "$env:TEMP\node-install.msi"

    Write-Host "  正在下载 Node.js..." -ForegroundColor Gray
    Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeMsi

    Write-Host "  正在安装 Node.js（请在弹出的安装向导中点击下一步）..." -ForegroundColor Gray
    Start-Process msiexec.exe -Wait -ArgumentList "/i $nodeMsi /quiet"

    # 刷新环境变量
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")

    # 验证安装
    $nodeVersion = node -v
    Write-Success "Node.js 安装完成: $nodeVersion"

    # 清理安装包
    Remove-Item $nodeMsi -Force
}

# ============================================================
# 第二步：安装 PM2
# ============================================================
Write-Step 2 "安装 PM2 进程管理器"

$pm2Installed = npm list -g pm2 2>$null
if ($pm2Installed -match "pm2") {
    Write-Success "PM2 已安装"
} else {
    Write-Host "  正在安装 PM2..." -ForegroundColor Gray
    npm install -g pm2
    Write-Success "PM2 安装完成"
}

# ============================================================
# 第三步：设置项目目录
# ============================================================
Write-Step 3 "设置项目目录"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# 判断脚本是否在项目目录内部（有 package.json）
if (Test-Path "$scriptDir\package.json") {
    # 脚本就在项目目录里，直接使用当前位置
    $projectDir = $scriptDir
    Write-Success "检测到脚本在项目目录内，直接使用: $projectDir"
} else {
    # 脚本在外部，复制项目文件
    $projectDir = "C:\lz-prospecting\lz-prospecting-platform"
    $sourceDir = Join-Path $scriptDir "lz-prospecting-platform"

    if (!(Test-Path "C:\lz-prospecting")) {
        New-Item -ItemType Directory -Path "C:\lz-prospecting" | Out-Null
    }

    if (Test-Path $sourceDir) {
        Write-Host "  正在复制项目文件..." -ForegroundColor Gray

        # 如果目标目录存在，先备份
        if (Test-Path $projectDir) {
            # 先停止可能运行的服务
            pm2 delete lz-backend 2>$null

            $backupDir = "$projectDir-backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
            Write-Warning "检测到已存在项目，正在备份到 $backupDir"
            Rename-Item $projectDir $backupDir

            $backupDb = Join-Path $backupDir "backend\src\data.db"
            $hasBackupDb = Test-Path $backupDb
        }

        Copy-Item $sourceDir $projectDir -Recurse

        if ($hasBackupDb) {
            Write-Host "  正在恢复数据库..." -ForegroundColor Gray
            $targetDb = Join-Path $projectDir "backend\src\data.db"
            Copy-Item $backupDb $targetDb -Force
            Write-Success "数据库已恢复"
        }

        Write-Success "项目文件复制完成"
    } else {
        Write-Error "未找到项目文件: $sourceDir"
        Write-Host "请确保 deploy.ps1 和 lz-prospecting-platform 文件夹在同一目录" -ForegroundColor Yellow
        Write-Host "或将 deploy.ps1 放到 lz-prospecting-platform 目录内部运行" -ForegroundColor Yellow
        Read-Host "按 Enter 退出"
        exit 1
    }
}

# ============================================================
# 第四步：安装依赖
# ============================================================
Write-Step 4 "安装项目依赖"

Write-Host "  正在安装前端依赖..." -ForegroundColor Gray
Set-Location $projectDir
npm install --production=false
Write-Success "前端依赖安装完成"

Write-Host "  正在安装后端依赖..." -ForegroundColor Gray
Set-Location "$projectDir\backend"
npm install --production
Write-Success "后端依赖安装完成"

# 创建 uploads 目录
$uploadsDir = "$projectDir\backend\uploads"
if (!(Test-Path $uploadsDir)) {
    New-Item -ItemType Directory -Path $uploadsDir | Out-Null
    Write-Success "创建 uploads 目录"
}

# 设置目录权限
$acl = Get-Acl $uploadsDir
$rule = New-Object System.Security.AccessControl.FileSystemAccessRule("Everyone", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
$acl.AddAccessRule($rule)
Set-Acl $uploadsDir $acl
Write-Success "uploads 目录权限设置完成"

# ============================================================
# 第五步：构建前端
# ============================================================
Write-Step 5 "构建前端项目"

Set-Location $projectDir
Write-Host "  正在构建前端（可能需要 1-2 分钟）..." -ForegroundColor Gray
npm run build

if (Test-Path "$projectDir\dist") {
    Write-Success "前端构建完成"
} else {
    Write-Error "前端构建失败"
    Read-Host "按 Enter 退出"
    exit 1
}

# ============================================================
# 第六步：启动后端服务
# ============================================================
Write-Step 6 "启动后端服务"

Set-Location "$projectDir\backend"

# 先停止已有的 PM2 进程
pm2 delete lz-backend 2>$null

# 启动后端
$env:PORT = "3002"
$env:HOST = "0.0.0.0"
pm2 start src/index.js --name lz-backend

# 保存 PM2 配置
pm2 save

Write-Success "后端服务启动完成"

# ============================================================
# 第七步：配置 IIS
# ============================================================
Write-Step 7 "配置 IIS 网站"

# 检查 IIS 是否安装
$iisInstalled = Get-WindowsFeature -Name Web-Server -ErrorAction SilentlyContinue
if (!$iisInstalled -or !$iisInstalled.Installed) {
    Write-Warning "IIS 未安装，正在安装..."
    Install-WindowsFeature -Name Web-Server -IncludeManagementTools
    Write-Success "IIS 安装完成"
}

# 导入 IIS 模块
Import-Module WebAdministration

$siteName = "lz-prospecting"
$physicalPath = "$projectDir\dist"

# 删除已存在的同名网站
if (Test-Path "IIS:\Sites\$siteName") {
    Remove-Website -Name $siteName
    Write-Host "  已移除旧网站配置" -ForegroundColor Gray
}

# 创建新网站
New-Website -Name $siteName -PhysicalPath $physicalPath -Port 80 -Force
Write-Success "IIS 网站创建完成"

# 配置 URL 重写规则
# 检查是否安装了 URL Rewrite 模块
$urlRewriteInstalled = Get-WebGlobalModule | Where-Object { $_.Name -eq "RewriteModule" }
if (!$urlRewriteInstalled) {
    Write-Warning "URL Rewrite 模块未安装，正在下载安装..."

    $rewriteUrl = "https://download.microsoft.com/download/1/2/8/128E2E22-C1B9-44A4-BE2A-5859ED1D4592/rewrite_amd64_zh-CN.msi"
    $rewriteMsi = "$env:TEMP\urlrewrite.msi"

    Invoke-WebRequest -Uri $rewriteUrl -OutFile $rewriteMsi
    Start-Process msiexec.exe -Wait -ArgumentList "/i $rewriteMsi /quiet"
    Remove-Item $rewriteMsi -Force

    Write-Success "URL Rewrite 模块安装完成"

    # 重新导入模块
    Import-Module WebAdministration
}

# 添加 Vue Router 回退规则
$ruleName = "Vue Router Fallback"
$rulesPath = "IIS:\Sites\$siteName"

# 使用 appcmd 添加规则
$appcmd = "$env:windir\system32\inetsrv\appcmd.exe"

& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules /+"[name='$ruleName',patternSyntax='Wildcard',stopProcessing='True']" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules "/[name='$ruleName'].match.url:*" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules "/[name='$ruleName'].conditions.add.input:{REQUEST_FILENAME}" "/[name='$ruleName'].conditions.add.matchType:IsFile" "/[name='$ruleName'].conditions.add.negate:true" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules "/[name='$ruleName'].action.type:Rewrite" "/[name='$ruleName'].action.url:/index.html" /commitpath:apphost 2>$null

Write-Success "URL 重写规则配置完成"

# 添加 API 反向代理规则
$proxyRuleName = "Proxy API to Backend"

& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules /+"[name='$proxyRuleName',patternSyntax='Wildcard',stopProcessing='True']" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules "/[name='$proxyRuleName'].match.url:api/*" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/rewrite/rules "/[name='$proxyRuleName'].action.type:Rewrite" "/[name='$proxyRuleName'].action.url:http://localhost:3002/{R:0}" /commitpath:apphost 2>$null

Write-Success "API 反向代理配置完成"

# 启用 CORS
& $appcmd set config "$siteName" -section:system.webServer/httpProtocol /+"customHeaders.[name='Access-Control-Allow-Origin',value='*']" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/httpProtocol /+"customHeaders.[name='Access-Control-Allow-Methods',value='GET,POST,PUT,DELETE,OPTIONS']" /commitpath:apphost 2>$null
& $appcmd set config "$siteName" -section:system.webServer/httpProtocol /+"customHeaders.[name='Access-Control-Allow-Headers',value='Content-Type,Authorization']" /commitpath:apphost 2>$null

Write-Success "CORS 头配置完成"

# 重启 IIS
iisreset /restart
Write-Success "IIS 重启完成"

# ============================================================
# 第八步：配置防火墙
# ============================================================
Write-Step 8 "配置 Windows 防火墙"

# 添加防火墙规则
$ruleExists = Get-NetFirewallRule -DisplayName "考古勘探平台-HTTP" -ErrorAction SilentlyContinue
if ($ruleExists) {
    Remove-NetFirewallRule -DisplayName "考古勘探平台-HTTP"
}

New-NetFirewallRule -DisplayName "考古勘探平台-HTTP" `
    -Direction Inbound `
    -Protocol TCP `
    -LocalPort 80 `
    -Action Allow `
    -Description "允许 HTTP 访问考古勘探项目管理平台"

Write-Success "防火墙规则添加完成"

# ============================================================
# 第九步：验证部署
# ============================================================
Write-Step 9 "验证部署结果"

Start-Sleep -Seconds 2

# 检查后端
Write-Host "  检查后端服务..." -ForegroundColor Gray
try {
    $response = Invoke-RestMethod http://localhost:3002/api/health -TimeoutSec 5
    Write-Success "后端服务正常运行"
} catch {
    Write-Warning "后端服务可能未就绪，请稍等片刻后手动检查"
}

# 检查前端
Write-Host "  检查前端网站..." -ForegroundColor Gray
try {
    $response = Invoke-WebRequest http://localhost -TimeoutSec 5
    if ($response.StatusCode -eq 200) {
        Write-Success "前端网站正常运行"
    }
} catch {
    Write-Warning "前端网站可能未就绪，请检查 IIS 配置"
}

# ============================================================
# 部署完成
# ============================================================
Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  部署完成！" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "访问地址：" -ForegroundColor White
Write-Host "  http://47.96.156.226/" -ForegroundColor Cyan
Write-Host ""
Write-Host "默认账号密码：" -ForegroundColor White
Write-Host "  用户名: admin" -ForegroundColor Cyan
Write-Host "  密码:   admin123" -ForegroundColor Cyan
Write-Host ""
Write-Host "常用管理命令：" -ForegroundColor White
Write-Host "  查看后端状态:  pm2 status" -ForegroundColor Gray
Write-Host "  重启后端:      pm2 restart lz-backend" -ForegroundColor Gray
Write-Host "  查看后端日志:  pm2 logs lz-backend" -ForegroundColor Gray
Write-Host "  重启 IIS:      iisreset" -ForegroundColor Gray
Write-Host ""
Write-Host "重要提示：" -ForegroundColor Yellow
Write-Host "  1. 请确保阿里云安全组已开放 80 端口" -ForegroundColor Yellow
Write-Host "  2. 如果无法访问，请检查服务器防火墙设置" -ForegroundColor Yellow
Write-Host ""

Read-Host "按 Enter 退出"
