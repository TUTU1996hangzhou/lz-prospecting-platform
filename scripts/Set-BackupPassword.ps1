﻿﻿<#
.SYNOPSIS
    数据库密码加密存储工具
.DESCRIPTION
    使用 Windows DPAPI 将数据库密码加密存储到指定文件。
    加密后的密码仅能在当前 Windows 账户下解密，确保安全。
.EXAMPLE
    .\Set-BackupPassword.ps1
    # 交互式输入密码
.EXAMPLE
    .\Set-BackupPassword.ps1 -PasswordFile "C:\Archaeology_DB_Backup\.secure\mysql_cred.sec"
    # 指定密码文件路径
#>

param(
    [string] $PasswordFile = ""
)

Write-Host ""
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  考古勘探平台 — 数据库密码加密存储工具" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# 如果没有指定文件，询问
if (-not $PasswordFile) {
    Write-Host "请输入密码文件保存路径" -ForegroundColor Yellow
    Write-Host "  MySQL 建议: C:\Archaeology_DB_Backup\.secure\mysql_cred.sec" -ForegroundColor Gray
    Write-Host "  PostgreSQL 建议: C:\Archaeology_DB_Backup\.secure\pg_cred.sec" -ForegroundColor Gray
    Write-Host "  SQL Server 建议: C:\Archaeology_DB_Backup\.secure\mssql_cred.sec" -ForegroundColor Gray
    $PasswordFile = Read-Host "路径"
}

if (-not $PasswordFile) {
    Write-Host "密码文件路径不能为空" -ForegroundColor Red
    exit 1
}

# 安全输入密码
Write-Host ""
$password = Read-Host "请输入数据库密码" -AsSecureString
$confirm  = Read-Host "请再次输入确认" -AsSecureString

$pwd1 = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR(
    [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
)
$pwd2 = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR(
    [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($confirm)
)

if ($pwd1 -ne $pwd2) {
    Write-Host "两次输入的密码不一致！" -ForegroundColor Red
    exit 1
}

if ([string]::IsNullOrEmpty($pwd1)) {
    Write-Host "密码不能为空！" -ForegroundColor Red
    exit 1
}

# 加密存储
try {
    $parentDir = Split-Path $PasswordFile -Parent
    if (-not (Test-Path $parentDir)) {
        New-Item -Path $parentDir -ItemType Directory -Force | Out-Null
    }

    $secureString = ConvertTo-SecureString -String $pwd1 -AsPlainText -Force
    $encrypted = ConvertFrom-SecureString -SecureString $secureString
    Set-Content -Path $PasswordFile -Value $encrypted -Encoding UTF8

    # 设置严格权限
    $acl = Get-Acl $PasswordFile
    $acl.SetAccessRuleProtection($true, $false)
    $adminRule = New-Object System.Security.AccessControl.FileSystemAccessRule(
        "BUILTIN\Administrators", "FullControl", "None", "None", "Allow"
    )
    $systemRule = New-Object System.Security.AccessControl.FileSystemAccessRule(
        "NT AUTHORITY\SYSTEM", "FullControl", "None", "None", "Allow"
    )
    $acl.AddAccessRule($adminRule)
    $acl.AddAccessRule($systemRule)
    Set-Acl $PasswordFile $acl

    Write-Host ""
    Write-Host "✓ 密码已加密存储至: $PasswordFile" -ForegroundColor Green
    Write-Host "  ⚠ 此密码文件仅能在当前 Windows 账户($env:USERNAME)下解密" -ForegroundColor Yellow
    Write-Host ""
} catch {
    Write-Host "加密存储失败: $_" -ForegroundColor Red
    exit 1
}

# 清理内存中的密码
[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR(
    [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
)
[System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR(
    [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($confirm)
)
