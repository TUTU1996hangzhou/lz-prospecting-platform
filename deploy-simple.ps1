# ============================================================
# Archaeological Prospecting Platform - One-Click Deploy Script
# ============================================================

$ErrorActionPreference = "Stop"

function Write-Step($step, $message) {
    Write-Host "`n[Step $step] $message" -ForegroundColor Cyan
}

function Write-OK($message) {
    Write-Host "  [OK] $message" -ForegroundColor Green
}

function Write-Warn($message) {
    Write-Host "  [WARN] $message" -ForegroundColor Yellow
}

# Welcome
Clear-Host
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Archaeological Prospecting Platform - Deploy Script" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

$continue = Read-Host "Press Enter to start, or q to quit"
if ($continue -eq "q") { exit }

# Step 1: Check Node.js
Write-Step 1 "Checking Node.js"

try {
    $nodeVersion = node -v 2>$null
    if ($nodeVersion) {
        Write-OK "Node.js installed: $nodeVersion"
    }
} catch {
    Write-Warn "Node.js not found. Please install Node.js 18.x manually from https://nodejs.org/"
    Write-Host "After installing, run this script again."
    Read-Host "Press Enter to exit"
    exit 1
}

# Step 2: Install PM2
Write-Step 2 "Installing PM2"

$pm2Check = npm list -g pm2 2>$null
if ($pm2Check -match "pm2") {
    Write-OK "PM2 already installed"
} else {
    Write-Host "  Installing PM2..." -ForegroundColor Gray
    npm install -g pm2
    Write-OK "PM2 installed"
}

# Step 3: Setup project directory
Write-Step 3 "Setting up project directory"

$projectDir = "C:\lz-prospecting\lz-prospecting-platform"

if (!(Test-Path "C:\lz-prospecting")) {
    New-Item -ItemType Directory -Path "C:\lz-prospecting" | Out-Null
}

# Get script directory
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

# Check if we need to copy or already in place
if ($scriptDir -eq $projectDir) {
    Write-OK "Project already in correct location"
} else {
    # Copy files
    Write-Host "  Copying project files..." -ForegroundColor Gray

    if (Test-Path $projectDir) {
        $backupDir = "$projectDir-backup-$(Get-Date -Format 'yyyyMMddHHmmss')"
        Write-Warn "Backing up existing project to $backupDir"
        Rename-Item $projectDir $backupDir

        # Backup database
        $backupDb = Join-Path $backupDir "backend\src\data.db"
        $hasBackupDb = Test-Path $backupDb
    }

    Copy-Item $scriptDir $projectDir -Recurse -Exclude @("deploy.ps1", "deploy-simple.ps1", "pack.ps1")

    if ($hasBackupDb) {
        Write-Host "  Restoring database..." -ForegroundColor Gray
        $targetDb = Join-Path $projectDir "backend\src\data.db"
        Copy-Item $backupDb $targetDb -Force
        Write-OK "Database restored"
    }

    Write-OK "Project files copied"
}

# Step 4: Install dependencies
Write-Step 4 "Installing dependencies"

Write-Host "  Installing frontend dependencies..." -ForegroundColor Gray
Set-Location $projectDir
npm install
Write-OK "Frontend dependencies installed"

Write-Host "  Installing backend dependencies..." -ForegroundColor Gray
Set-Location "$projectDir\backend"
npm install
Write-OK "Backend dependencies installed"

# Create uploads directory
$uploadsDir = "$projectDir\backend\uploads"
if (!(Test-Path $uploadsDir)) {
    New-Item -ItemType Directory -Path $uploadsDir | Out-Null
    Write-OK "Created uploads directory"
}

# Step 5: Build frontend
Write-Step 5 "Building frontend"

Set-Location $projectDir
Write-Host "  Building (may take 1-2 minutes)..." -ForegroundColor Gray
npm run build

if (Test-Path "$projectDir\dist") {
    Write-OK "Frontend built successfully"
} else {
    Write-Host "  [ERROR] Frontend build failed!" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

# Step 6: Start backend with PM2
Write-Step 6 "Starting backend service"

Set-Location "$projectDir\backend"

# Stop existing process if running (ignore errors if not found)
$ErrorActionPreference = "SilentlyContinue"
pm2 delete lz-backend 2>$null
$ErrorActionPreference = "Stop"

$env:PORT = "3002"
$env:HOST = "0.0.0.0"
pm2 start src/index.js --name lz-backend
pm2 save

Write-OK "Backend started"

# Step 7: Configure IIS
Write-Step 7 "Configuring IIS"

# Check IIS
$iisInstalled = Get-WindowsFeature -Name Web-Server -ErrorAction SilentlyContinue
if (!$iisInstalled -or !$iisInstalled.Installed) {
    Write-Warn "Installing IIS..."
    Install-WindowsFeature -Name Web-Server -IncludeManagementTools
    Write-OK "IIS installed"
}

Import-Module WebAdministration

$siteName = "lz-prospecting"
$physicalPath = "$projectDir\dist"

# Remove existing site
if (Test-Path "IIS:\Sites\$siteName") {
    Remove-Website -Name $siteName
    Write-Host "  Removed old website config" -ForegroundColor Gray
}

# Create website
New-Website -Name $siteName -PhysicalPath $physicalPath -Port 80 -Force
Write-OK "IIS website created"

# Configure URL Rewrite using web.config
$webConfig = @"
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
    <system.webServer>
        <rewrite>
            <rules>
                <rule name="Vue Router Fallback" stopProcessing="true">
                    <match url=".*" />
                    <conditions logicalGrouping="MatchAll">
                        <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
                        <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
                    </conditions>
                    <action type="Rewrite" url="/index.html" />
                </rule>
                <rule name="Proxy API to Backend" stopProcessing="true">
                    <match url="^api/(.*)" />
                    <action type="Rewrite" url="http://localhost:3002/api/{R:1}" />
                </rule>
            </rules>
        </rewrite>
        <httpProtocol>
            <customHeaders>
                <add name="Access-Control-Allow-Origin" value="*" />
                <add name="Access-Control-Allow-Methods" value="GET,POST,PUT,DELETE,OPTIONS" />
                <add name="Access-Control-Allow-Headers" value="Content-Type,Authorization" />
            </customHeaders>
        </httpProtocol>
    </system.webServer>
</configuration>
"@

$webConfigPath = "$projectDir\dist\web.config"
Set-Content -Path $webConfigPath -Value $webConfig -Encoding UTF8
Write-OK "URL rewrite rules configured"

# Restart IIS
iisreset /restart
Write-OK "IIS restarted"

# Step 8: Configure firewall
Write-Step 8 "Configuring firewall"

$ruleExists = Get-NetFirewallRule -DisplayName "LZ-Platform-HTTP" -ErrorAction SilentlyContinue
if ($ruleExists) {
    Remove-NetFirewallRule -DisplayName "LZ-Platform-HTTP"
}

New-NetFirewallRule -DisplayName "LZ-Platform-HTTP" `
    -Direction Inbound `
    -Protocol TCP `
    -LocalPort 80 `
    -Action Allow `
    -Description "Allow HTTP access to Archaeological Prospecting Platform"

Write-OK "Firewall rule added"

# Step 9: Verify
Write-Step 9 "Verifying deployment"

Start-Sleep -Seconds 2

Write-Host "  Checking backend..." -ForegroundColor Gray
try {
    $response = Invoke-RestMethod http://localhost:3002/api/health -TimeoutSec 5
    Write-OK "Backend is running"
} catch {
    Write-Warn "Backend may not be ready yet, please check manually"
}

Write-Host "  Checking frontend..." -ForegroundColor Gray
try {
    $response = Invoke-WebRequest http://localhost -TimeoutSec 5
    if ($response.StatusCode -eq 200) {
        Write-OK "Frontend is running"
    }
} catch {
    Write-Warn "Frontend may not be ready yet, please check IIS config"
}

# Done
Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  Deployment Complete!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Access URL: http://47.96.156.226/" -ForegroundColor Cyan
Write-Host "Username:   admin" -ForegroundColor Cyan
Write-Host "Password:   admin123" -ForegroundColor Cyan
Write-Host ""
Write-Host "Useful commands:" -ForegroundColor White
Write-Host "  Check backend:  pm2 status" -ForegroundColor Gray
Write-Host "  Restart backend: pm2 restart lz-backend" -ForegroundColor Gray
Write-Host "  View logs:      pm2 logs lz-backend" -ForegroundColor Gray
Write-Host "  Restart IIS:    iisreset" -ForegroundColor Gray
Write-Host ""
Write-Host "IMPORTANT: Make sure Aliyun security group allows port 80!" -ForegroundColor Yellow
Write-Host ""

Read-Host "Press Enter to exit"
