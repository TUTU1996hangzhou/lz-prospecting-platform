#!/bin/bash
# 从 GitHub 一键部署脚本
# 使用方法: sudo ./deploy-from-github.sh

set -e

# 配置
GIT_REPO="https://github.com/TUTU1996hangzhou/lz-prospecting-platform.git"
APP_DIR="/var/www/lz-prospecting"
SERVICE_NAME="lz-prospecting"
PORT=3002

# 颜色
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_step() { echo -e "${CYAN}[STEP]${NC} $1"; }

echo ""
echo "=========================================="
echo "  良渚勘探平台 - 从 GitHub 部署"
echo "=========================================="
echo ""

# 检查root
if [ "$EUID" -ne 0 ]; then
    log_warn "请使用 sudo 运行此脚本"
    exit 1
fi

# 1. 安装基础软件
log_step "1/8: 检查并安装基础软件..."
if ! command -v node &> /dev/null; then
    log_info "安装 Node.js 18.x..."
    curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
    apt install -y nodejs
fi
log_info "Node.js: $(node -v)"
log_info "npm: $(npm -v)"
echo ""

# 2. 安装 PM2
log_step "2/8: 安装 PM2..."
if ! command -v pm2 &> /dev/null; then
    npm install -g pm2
fi
log_info "PM2: $(pm2 -v)"
echo ""

# 3. 创建目录
log_step "3/8: 创建目录..."
mkdir -p $APP_DIR/backend/uploads
mkdir -p $APP_DIR/backups
mkdir -p /var/log/lz-prospecting
echo ""

# 4. 克隆或更新代码
log_step "4/8: 从 GitHub 获取代码..."
cd /var/www
if [ -d "$APP_DIR/.git" ]; then
    log_info "代码已存在，执行 git pull..."
    cd $APP_DIR
    git pull
else
    log_info "克隆代码仓库..."
    git clone $GIT_REPO $APP_DIR
fi
echo ""

# 5. 安装前端依赖
log_step "5/8: 安装前端依赖..."
cd $APP_DIR
npm install
echo ""

# 6. 安装后端依赖
log_step "6/8: 安装后端依赖..."
cd $APP_DIR/backend
npm install
echo ""

# 7. 构建前端
log_step "7/8: 构建前端..."
cd $APP_DIR
npm run build
echo ""

# 8. 启动后端
log_step "8/8: 启动后端服务..."
cd $APP_DIR/backend
pm2 delete $SERVICE_NAME-backend 2>/dev/null || true
pm2 start src/index.js --name "$SERVICE_NAME-backend"
pm2 save

# 配置开机自启
env PATH=$PATH:/usr/local/bin pm2 startup systemd -u root --hp /root 2>/dev/null || true
env PATH=$PATH:/usr/local/bin pm2 save

# 配置防火墙
log_step "配置防火墙..."
ufw --force enable 2>/dev/null || true
ufw allow 22/tcp 2>/dev/null || true
ufw allow 80/tcp 2>/dev/null || true
ufw allow 443/tcp 2>/dev/null || true

# 获取服务器IP
SERVER_IP=$(hostname -I | awk '{print $1}')

echo ""
echo "=========================================="
echo "  部署完成!"
echo "=========================================="
echo ""
log_info "前端地址: http://$SERVER_IP"
log_info "后端API: http://$SERVER_IP/api"
log_info ""
log_info "管理命令:"
log_info "  查看日志: pm2 logs $SERVICE_NAME-backend"
log_info "  重启服务: pm2 restart $SERVICE_NAME-backend"
log_info "  查看状态: pm2 status"
log_info ""
log_info "代码更新命令:"
log_info "  cd $APP_DIR && git pull && npm install && npm run build && pm2 restart $SERVICE_NAME-backend"
echo ""