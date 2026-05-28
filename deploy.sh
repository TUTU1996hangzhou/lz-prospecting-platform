#!/bin/bash
# 服务器部署脚本
# 用于在阿里云服务器上一键部署勘探平台
#
# 使用方法:
#   chmod +x deploy.sh
#   ./deploy.sh [Git仓库URL]
#
# 示例:
#   ./deploy.sh https://github.com/yourusername/lz-prospecting-platform.git

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 日志函数
log_info() { echo -e "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# 配置
APP_DIR="/var/www/lz-prospecting"
SERVICE_NAME="lz-prospecting"
DOMAIN=${DOMAIN:-""}

# 检查是否为root
if [ "$EUID" -ne 0 ]; then
    log_warn "请使用 sudo 运行此脚本"
    exit 1
fi

log_info "========== 开始部署 =========="

# 1. 安装必要软件
log_info "1. 安装必要软件..."
apt update
apt install -y nginx git curl

# 2. 安装 Node.js 18.x
log_info "2. 安装 Node.js..."
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt install -y nodejs
node -v
npm -v

# 3. 安装 PM2
log_info "3. 安装 PM2..."
npm install -g pm2

# 4. 创建目录
log_info "4. 创建应用目录..."
mkdir -p $APP_DIR
mkdir -p $APP_DIR/backend/uploads
mkdir -p $APP_DIR/backups

# 5. 克隆代码
if [ -n "$1" ]; then
    log_info "5. 克隆代码从 GitHub..."
    cd $APP_DIR
    if [ -d ".git" ]; then
        git pull
    else
        git clone "$1" .
    fi
else
    log_warn "未提供 Git 仓库地址，跳过代码拉取"
fi

# 6. 安装依赖
log_info "6. 安装前端依赖..."
cd $APP_DIR
npm install

log_info "7. 安装后端依赖..."
cd $APP_DIR/backend
npm install

# 7. 配置环境变量
log_info "8. 配置环境变量..."
cat > $APP_DIR/.env << EOF
NODE_ENV=production
PORT=3002
EOF

# 8. 复制备份脚本
log_info "9. 复制备份脚本..."
cp $APP_DIR/backup.js $APP_DIR/backup.sh $APP_DIR/ 2>/dev/null || true

# 9. PM2 启动后端
log_info "10. 配置 PM2..."
cd $APP_DIR/backend
pm2 delete $SERVICE_NAME-backend 2>/dev/null || true
pm2 start src/index.js --name "$SERVICE_NAME-backend"
pm2 save

# 10. 构建前端
log_info "11. 构建前端..."
cd $APP_DIR
npm run build

# 11. 配置 Nginx
log_info "12. 配置 Nginx..."
cat > /etc/nginx/sites-available/$SERVICE_NAME << EOF
server {
    listen 80;
    server_name $DOMAIN;

    root $APP_DIR/dist;
    index index.html;

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml;

    # 前端路由
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # API 代理到后端
    location /api {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 86400;
    }

    # 静态文件
    location /uploads {
        alias $APP_DIR/backend/uploads;
        expires 7d;
        add_header Cache-Control "public, immutable";
    }

    # 安全头
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
}
EOF

# 启用站点
ln -sf /etc/nginx/sites-available/$SERVICE_NAME /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# 12. 配置防火墙
log_info "13. 配置防火墙..."
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 13. 设置权限
log_info "14. 设置权限..."
chown -R www-data:www-data $APP_DIR

# 14. PM2 开机自启
log_info "15. 配置开机自启..."
env PATH=/usr/local/bin:$PATH pm2 startup systemd -u root --hp /root
env PATH=/usr/local/bin:$PATH pm2 save

log_info ""
log_info "========== 部署完成 =========="
log_info "前端: http://你的服务器IP"
log_info "后端: http://你的服务器IP/api"
log_info ""
log_info "常用命令:"
log_info "  查看日志: pm2 logs $SERVICE_NAME-backend"
log_info "  重启服务: pm2 restart $SERVICE_NAME-backend"
log_info "  查看状态: pm2 status"
log_info ""
log_info "后续步骤:"
log_info "  1. 解析域名到服务器IP（可选）"
log_info "  2. 申请SSL证书: certbot --nginx"
log_info "  3. 配置备份定时任务: crontab -e"
log_info "     添加: 0 3 * * * /var/www/lz-prospecting/backup.sh >> /var/log/backup.log 2>&1"