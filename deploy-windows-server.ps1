# Windows 服务器一键部署脚本
# 使用方法: 以管理员身份打开 PowerShell, 运行此脚本

# 配置
$AppDir = "C:\inetpub\lz-prospecting"
$RepoUrl = "https://github.com/TUTU1996hangzhou/lz-prospecting-platform.git"
$Port = 3002

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  良渚勘探平台 - Windows 服务器部署" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# 检查管理员权限
$currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "[错误] 请以管理员身份运行 PowerShell" -ForegroundColor Red
    Write-Host "右键点击 PowerShell -> 选择'以管理员身份运行'" -ForegroundColor Yellow
    exit 1
}

# 1. 安装 Node.js
Write-Host "[1/7] 检查 Node.js..." -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "下载安装 Node.js 18.x..." -ForegroundColor Yellow
    $nodeInstaller = "$env:TEMP\node-installer.msi"
    Invoke-WebRequest -Uri "https://nodejs.org/dist/v18.18.0/node-v18.18.0-x64.msi" -OutFile $nodeInstaller -UseBasicParsing
    Start-Process msiexec.exe -ArgumentList "/i $nodeInstaller /quiet" -Wait
    Remove-Item $nodeInstaller -Force
}
Write-Host "Node.js: $(node --version)" -ForegroundColor Green
Write-Host "npm: $(npm --version)" -ForegroundColor Green

# 2. 安装 PM2
Write-Host "[2/7] 安装 PM2..." -ForegroundColor Cyan
npm install -g pm2
Write-Host "PM2: $(pm2 --version)" -ForegroundColor Green

# 3. 创建目录
Write-Host "[3/7] 创建应用目录..." -ForegroundColor Cyan
if (-not (Test-Path $AppDir)) {
    New-Item -ItemType Directory -Path $AppDir -Force | Out-Null
}
New-Item -ItemType Directory -Path "$AppDir\backend\uploads" -Force | Out-Null
New-Item -ItemType Directory -Path "$AppDir\backups" -Force | Out-Null
Write-Host "应用目录: $AppDir" -ForegroundColor Green

# 4. 克隆代码
Write-Host "[4/7] 从 GitHub 克隆代码..." -ForegroundColor Cyan
Set-Location $AppDir
if (Test-Path ".git") {
    Write-Host "执行 git pull..." -ForegroundColor Yellow
    git pull
} else {
    Write-Host "克隆代码仓库..." -ForegroundColor Yellow
    git clone $RepoUrl .
}

# 5. 安装依赖
Write-Host "[5/7] 安装前端依赖..." -ForegroundColor Cyan
npm install
Write-Host "[6/7] 安装后端依赖..." -ForegroundColor Cyan
Set-Location "$AppDir\backend"
npm install

# 6. 构建前端
Write-Host "[7/7] 构建前端..." -ForegroundColor Cyan
Set-Location $AppDir
npm run build

# 7. 启动 PM2
Write-Host "启动后端服务..." -ForegroundColor Cyan
Set-Location "$AppDir\backend"
pm2 delete lz-prospecting-backend -ErrorAction SilentlyContinue
pm2 start src/index.js --name lz-prospecting-backend
pm2 save

# 配置开机自启
pm2 startup -s
pm2 save

# 获取服务器IP
$serverIP = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notlike "*Loopback*" -and $_.IPAddress -notlike "127.*" } | Select-Object -First 1).IPAddress

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "  部署完成!" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
Write-Host ""
Write-Host "前端地址: http://$serverIP" -ForegroundColor Cyan
Write-Host "后端API: http://$serverIP/api" -ForegroundColor Cyan
Write-Host ""
Write-Host "管理命令:" -ForegroundColor Yellow
Write-Host "  查看日志: pm2 logs lz-prospecting-backend"
Write-Host "  重启服务: pm2 restart lz-prospecting-backend"
Write-Host "  查看状态: pm2 status"
Write-Host ""

# 配置 IIS 反向代理（可选）
Write-Host "是否配置 IIS 反向代理? (Y/N)" -ForegroundColor Yellow
$response = Read-Host
if ($response -eq "Y" -or $response -eq "y") {
    Write-Host "安装 IIS WebSocket 和 URL Rewrite..." -ForegroundColor Cyan
    Install-WindowsFeature Web-WebSocket, Web-Url-Rewrite, Web-Http-Redirect -ErrorAction SilentlyContinue

    # 创建 IIS 应用池和网站
    Import-Module IISAdministration

    # 停止默认网站
    Get-Website -Name "Default Web Site" | Stop-Website -ErrorAction SilentlyContinue

    # 创建新网站
    New-Website -Name "LZProspecting" -PhysicalPath $AppDir\dist -Port 80 -Force

    Write-Host "IIS 配置完成!" -ForegroundColor Green
    Write-Host "访问: http://$serverIP" -ForegroundColor Cyan
}

Write-Host ""