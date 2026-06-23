#!/bin/bash
# ============================================================
# 考古勘探平台 — Web版 → 桌面版 视图同步脚本
# 使用: bash sync-views.sh
# 说明: 将 Web 版 src/views/ 同步到桌面版 src/views/（平铺）
#       Web版使用子目录结构，桌面版使用平铺结构
# ============================================================
set -e

WEB="lz-prospecting-platform/src/views"
DESKTOP="lz-prospecting-desktop/src/views"

echo "=== 视图同步: Web → 桌面 ==="

# 定义映射: Web子目录/文件 → 桌面文件名
copy_view() {
  local src="$WEB/$1"
  local dst="$DESKTOP/$2"
  if [ -f "$src" ]; then
    cp "$src" "$dst"
    echo "  ✅ $1 → $2"
  else
    echo "  ⚠️  跳过(源不存在): $1"
  fi
}

# 项目管理
copy_view "project/ProjectList.vue"     "ProjectList.vue"
copy_view "project/ProjectCreate.vue"   "ProjectCreate.vue"
copy_view "project/ProjectDetail.vue"   "ProjectDetail.vue"
copy_view "project/ProjectEdit.vue"     "ProjectEdit.vue"

# 决策看板
copy_view "dashboard/Dashboard.vue"     "Dashboard.vue"

# 项目跟踪
copy_view "tracking/ProgressTracking.vue" "ProgressTracking.vue"
copy_view "tracking/Timeline.vue"         "Timeline.vue"
copy_view "tracking/Reports.vue"          "Reports.vue"

# GIS地图
copy_view "map/ProjectMap.vue"          "ProjectMap.vue"

# 数据交换
copy_view "exchange/DataExchange.vue"   "DataExchange.vue"

# 电子台账
copy_view "ledger/ArchiveLedger.vue"     "ArchiveLedger.vue"
copy_view "ledger/ProcessLedger.vue"     "ProcessLedger.vue"
copy_view "ledger/FinanceLedger.vue"     "FinanceLedger.vue"
copy_view "ledger/ExplorationLedger.vue" "ExplorationLedger.vue"

# 通讯录
copy_view "addressBook/AddressBook.vue" "AddressBook.vue"

# 系统设置
copy_view "system/Settings.vue"         "Settings.vue"

# 归档
copy_view "archive/Archive.vue"         "Archive.vue"

echo ""
echo "=== 同步完成 ==="
echo "注意：Login/RecycleBin/Cockpit 仅在 Web 版存在，桌面版不需要"
echo "桌面版中如有未在映射表中的 .vue 文件，可能是桌面版独有，请勿删除"
