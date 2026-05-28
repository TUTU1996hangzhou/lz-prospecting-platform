# 定时备份设置指南

## 方法1: Windows 任务计划程序

### 自动设置（需要管理员权限）

以管理员身份打开 PowerShell，执行：

```powershell
# 创建每天凌晨3点执行的备份任务
$action = New-ScheduledTaskAction -Execute "node" -Argument `"C:\path\to\lz-prospecting-platform\backup.js`"
$trigger = New-ScheduledTaskTrigger -Daily -At "03:00"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries

Register-ScheduledTask -TaskName "LZProspectingBackup" -Action $action -Trigger $trigger -Settings $settings -Description "勘探平台数据库定时备份"
```

### 手动设置

1. 打开"任务计划程序" (taskschd.msc)
2. 点击"创建基本任务"
3. 名称: `勘探平台备份`
4. 触发器: 每天，设置为 03:00
5. 操作: 启动程序
   - 程序: `node`
   - 参数: `C:\path\to\lz-prospecting-platform\backup.js`
6. 完成

---

## 方法2: Linux/Mac Crontab

编辑 crontab:
```bash
crontab -e
```

添加行：
```bash
# 每天凌晨3点执行备份
0 3 * * * /usr/bin/node /path/to/lz-prospecting-platform/backup.js >> /path/to/logs/backup.log 2>&1
```

---

## 备份内容

- `backups/backup_日期/data.db` - 数据库文件
- `backups/backup_日期/uploads/` - 上传文件（图片、附件等）
- `backups/backup_日期/info.json` - 备份元信息

## 恢复数据

从备份恢复：
```bash
# 停止服务
# 复制数据库
cp backups/backup_20260528_030000/data.db backend/src/data.db
# 重启服务
```

## 查看备份日志

```bash
# 查看备份是否成功执行
cat logs/backup.log
```