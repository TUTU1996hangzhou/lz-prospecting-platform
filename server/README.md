# 后端服务

基于 Node.js + Express + SQLite 的本地后端服务，用于测试附件上传与下载功能。

## 快速启动

```bash
cd server
npm install
npm start
```

服务启动后运行在 http://localhost:3001

## 功能

- 完整的 RESTful API
- SQLite 数据库存储
- 附件上传/下载/删除
- 用户认证
- 项目管理
- 通讯录管理

## API 端点

### 认证
- POST /api/auth/login - 登录
- POST /api/auth/logout - 退出
- GET /api/auth/current - 获取当前用户

### 项目
- GET /api/projects - 项目列表
- GET /api/projects/:id - 项目详情
- POST /api/projects - 创建项目
- PUT /api/projects/:id - 更新项目
- DELETE /api/projects/:id - 删除项目

### 附件
- GET /api/projects/:id/attachments - 获取附件列表
- POST /api/projects/:id/attachments - 上传附件
- DELETE /api/attachments/:id - 删除附件
- GET /api/attachments/:id/download - 下载附件

### 事件
- GET /api/projects/:id/events - 获取事件列表
- POST /api/projects/:id/events - 添加事件
- DELETE /api/events/:eventId - 删除事件

### 用户
- GET /api/users - 用户列表
- POST /api/users - 创建用户
- PUT /api/users/:id - 更新用户
- DELETE /api/users/:id - 删除用户
- POST /api/users/:id/reset-password - 重置密码

### 归档
- POST /api/projects/:id/archive - 归档项目
- GET /api/projects/archived - 归档项目列表
- POST /api/projects/:id/unarchive - 取消归档

## 测试账号

| 用户名 | 密码 | 角色 |
|--------|------|------|
| admin | admin123 | 系统管理员 |
| user | user123 | 普通用户 |

## 数据库

SQLite 数据库文件位于 server/data.db，上传的文件位于 server/uploads/