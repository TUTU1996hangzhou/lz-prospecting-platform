#!/bin/bash
# 一键部署脚本 - 在阿里云服务器上直接运行
#
# 使用方法:
#   chmod +x deploy-on-server.sh
#   ./deploy-on-server.sh
#
# 会自动安装: Node.js, PM2, Nginx

set -e

# 配置
APP_DIR="/var/www/lz-prospecting"
SERVICE_NAME="lz-prospecting"
PORT=3002

# 颜色
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# 检查root
if [ "$EUID" -ne 0 ]; then
    log_error "请使用 sudo 运行此脚本"
    exit 1
fi

log_info "=========================================="
log_info "  良渚勘探平台 - 一键部署脚本"
log_info "=========================================="
echo ""

# 1. 安装 Node.js 18.x
log_info "1/7: 安装 Node.js 18.x..."
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt install -y nodejs
node -v
echo ""

# 2. 安装 PM2
log_info "2/7: 安装 PM2..."
npm install -g pm2
pm2 -v
echo ""

# 3. 创建目录
log_info "3/7: 创建应用目录..."
mkdir -p $APP_DIR/backend/uploads
mkdir -p $APP_DIR/backups
mkdir -p /var/log/lz-prospecting
echo ""

# 4. 下载代码（这里需要你把代码上传到服务器）
if [ ! -f "$APP_DIR/package.json" ]; then
    log_error "未找到代码，请先上传代码到 $APP_DIR"
    log_info "上传方法："
    log_info "  1. 在本地打包: powershell Compress-Archive -Path '项目路径\\*' -DestinationPath 'deploy.zip'"
    log_info "  2. 上传到服务器: scp deploy.zip root@你的服务器IP:/tmp/"
    log_info "  3. 解压: unzip -o /tmp/deploy.zip -d $APP_DIR"
    exit 1
fi

# 5. 安装前端依赖
log_info "4/7: 安装前端依赖..."
cd $APP_DIR
npm install --production
echo ""

# 6. 安装后端依赖
log_info "5/7: 安装后端依赖..."
cd $APP_DIR/backend
npm install --production
echo ""

# 7. PM2 启动后端
log_info "6/7: 启动后端服务..."
pm2 delete $SERVICE_NAME-backend 2>/dev/null || true
pm2 start src/index.js --name "$SERVICE_NAME-backend"
pm2 save
echo ""

# 8. 构建前端
log_info "7/7: 构建前端..."
cd $APP_DIR
npm run build
echo ""

# 9. 配置PM2开机自启
log_info "配置开机自启..."
env PATH=$PATH:/usr/local/bin pm2 startup systemd -u root --hp /root 2>/dev/null || true
env PATH=$PATH:/usr/local/bin pm2 save
echo ""

log_info "=========================================="
log_info "  部署完成!"
log_info "=========================================="
log_info ""
log_info "前端地址: http://你的服务器IP"
log_info "后端API: http://你的服务器IP/api"
log_info ""
log_info "常用命令:"
log_info "  查看日志: pm2 logs $SERVICE_NAME-backend"
log_info "  重启服务: pm2 restart $SERVICE_NAME-backend"
log_info "  查看状态: pm2 status"
log_info ""
log_info "下一步:"
log_info "  1. 配置Nginx反向代理（见下方配置）"
log_info "  2. 设置防火墙: ufw allow 80/tcp && ufw allow 443/tcp"
log_info ""
log_info "Nginx配置模板:"
echo ""
cat << 'EOF'
server {
    listen 80;
    server_name 你的域名;

    root /var/www/lz-prospecting/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
EOF