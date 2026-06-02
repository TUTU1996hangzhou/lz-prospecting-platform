# 考古勘探平台 - 部署指南

## 📦 目录结构

```
D:\Work\考古勘探\
├── deploy.ps1                    # 服务器部署脚本
├── 打包部署文件.bat               # 本地打包脚本
├── prospecting-platform-deploy.zip # 生成的部署包
└── lz-prospecting-platform/       # 项目源码
    ├── DEPLOYMENT_SKILL.md        # 本文件
    ├── src/                       # Vue 前端
    ├── backend/                   # Express 后端
    ├── vite.config.js
    └── package.json
```

---

## 🚀 首次部署（新服务器）

### 本地操作

```bash
# 1. 构建并打包
双击 打包部署文件.bat
# 生成: prospecting-platform-deploy.zip (约 100MB)

# 2. 上传到服务器
# 方式1: 远程桌面复制粘贴
# 方式2: WinSCP 上传到 C:\
# 方式3: 百度网盘 → 服务器下载
```

### 服务器操作

```powershell
# 3. 解压到 C:\lz-prospecting\
#    确保结构是:
#    C:\lz-prospecting\
#    ├── deploy.ps1
#    ├── lz-prospecting-platform/
#    └── ... (其他文件)

# 4. 右键 deploy.ps1 → "Run with PowerShell"
#    脚本自动:
#    - 安装 Node.js (如果没有)
#    - 安装 PM2
#    - npm install + npm run build
#    - 部署到 IIS (自动检测已有站点)
#    - pm2 start 后端

# 5. 配置阿里云安全组
#    - TCP 80: HTTP 访问
#    - TCP 3002: 后端 API
```

---

## 🔄 快速更新（日常使用）

部署成功后，以后更新只需要：

### 方式1: 重新打包部署（推荐）

```powershell
# 本地: 运行打包部署文件.bat
# 上传 zip → 服务器解压覆盖
# 服务器: 右键 deploy.ps1 → Run with PowerShell
```

### 方式2: 仅更新前端（最快）

```powershell
# 在服务器上:
cd C:\lz-prospecting\lz-prospecting-platform
npm run build

# 自动部署到 IIS
# （脚本会自动识别 IIS 站点路径）
```

### 方式3: 仅重启后端

```powershell
pm2 restart lz-backend
pm2 logs lz-backend    # 查看日志
```

---

## ⚡ 一键更新命令

如果服务器上已经有项目文件，只需要更新代码：

```powershell
# 全量更新（一行命令）
cd C:\lz-prospecting\lz-prospecting-platform && npm install && npm run build && Copy-Item "dist\*" "C:\inetpub\wwwroot\prospecting-platform" -Recurse -Force && pm2 restart lz-backend
```

---

## 🔙 回滚

```powershell
# 前端回滚（web.config 备份）
# IIS 管理器 → 对应站点 → 基本设置 → 修改物理路径到旧版本

# 后端回滚
pm2 stop lz-backend
# 用旧文件替换 backend/src/index.js
pm2 start lz-backend
```

---

## ❓ 常见问题

### 登录提示 Network Error
```
原因: 前端连不上后端 3002 端口
解决:
  1. pm2 list          → 检查后端是否 online
  2. pm2 logs lz-backend → 查看错误日志
  3. netstat -ano | findstr ":3002" → 检查端口监听
  4. 阿里云安全组 → 确认 TCP 3002 已开放
```

### IIS 站点找不到
```
原因: 部署脚本检测不到站点名
解决:
  Get-IISSite  # 查看现有站点
  如果站点是 lz-prospecting，把它指向新 dist:
  Set-ItemProperty "IIS:\Sites\lz-prospecting" -Name physicalPath -Value "C:\你的路径"
```

### 数据库重置
```
删除 backend/src/data.db 后重启后端会自动重建
默认管理员: admin / admin123
```

### 端口被占用
```powershell
netstat -ano | findstr ":3002"   # 找到占用进程 PID
taskkill /PID <PID> /F           # 杀掉进程
pm2 start lz-backend             # 重新启动
```

---

## 📋 服务器信息

| 项目 | 内容 |
|------|------|
| 服务器 IP | 47.96.156.226 |
| 系统 | Windows Server |
| 前端 | IIS (端口 80) |
| 后端 | Node.js (端口 3002) |
| 进程管理 | PM2 |
| 访问地址 | http://47.96.156.226 |
| 默认账号 | admin / admin123 |

---

## 🛠️ 常用命令速查

```powershell
# 后端
pm2 list                    # 查看进程
pm2 logs lz-backend         # 查看实时日志
pm2 restart lz-backend      # 重启
pm2 stop lz-backend         # 停止
pm2 start lz-backend        # 启动

# IIS
iisreset                    # 重启 IIS
Get-IISSite                 # 查看站点

# 前端构建
cd C:\lz-prospecting\lz-prospecting-platform
npm run build               # 构建
```
