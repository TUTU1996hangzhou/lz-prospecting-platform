#!/bin/bash
# 数据库和文件定时备份脚本
# 用法: ./backup.sh [备份目录]

# 配置
BACKUP_DIR="${1:-./backups}"
DB_PATH="./backend/src/data.db"
UPLOADS_DIR="./backend/uploads"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="backup_${DATE}"

# 创建备份目录
mkdir -p "${BACKUP_DIR}/${BACKUP_NAME}"

echo "========== 开始备份 =========="
echo "时间: $(date '+%Y-%m-%d %H:%M:%S')"

# 备份数据库
if [ -f "$DB_PATH" ]; then
    echo "备份数据库: $DB_PATH"
    cp "$DB_PATH" "${BACKUP_DIR}/${BACKUP_NAME}/data.db"
    echo "数据库备份完成"
else
    echo "警告: 数据库文件不存在: $DB_PATH"
fi

# 备份上传文件
if [ -d "$UPLOADS_DIR" ]; then
    echo "备份上传文件: $UPLOADS_DIR"
    tar -czf "${BACKUP_DIR}/${BACKUP_NAME}/uploads.tar.gz" -C "$(dirname "$UPLOADS_DIR")" "$(basename "$UPLOADS_DIR")"
    echo "上传文件备份完成"
else
    echo "警告: 上传目录不存在: $UPLOADS_DIR"
fi

# 生成备份信息
cat > "${BACKUP_DIR}/${BACKUP_NAME}/info.json" << EOF
{
  "backupTime": "${DATE}",
  "dbPath": "${DB_PATH}",
  "uploadsPath": "${UPLOADS_DIR}",
  "dbSize": $(stat -c%s "$DB_PATH" 2>/dev/null || echo 0),
  "uploadsCount": $(ls "$UPLOADS_DIR" 2>/dev/null | wc -l || echo 0)
}
EOF

# 清理旧备份（保留最近30天）
echo ""
echo "清理30天前的备份..."
find "${BACKUP_DIR}" -maxdepth 1 -type d -name "backup_*" -mtime +30 -exec rm -rf {} \;
echo "清理完成"

# 显示备份统计
echo ""
echo "========== 备份完成 =========="
echo "备份位置: ${BACKUP_DIR}/${BACKUP_NAME}"
echo "备份内容:"
ls -lh "${BACKUP_DIR}/${BACKUP_NAME}/" 2>/dev/null || echo "(空)"

# 保留备份数量统计
BACKUP_COUNT=$(find "${BACKUP_DIR}" -maxdepth 1 -type d -name "backup_*" | wc -l)
echo ""
echo "当前备份总数: ${BACKUP_COUNT} (保留最近30天)"