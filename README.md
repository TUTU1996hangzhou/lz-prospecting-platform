# 良渚古城资产公司勘探项目管理平台

基于 Vue3 + Element Plus 的勘探项目管理和附件管理系统。

## 功能特性

### 项目列表页
- 多条件筛选（模糊搜索、项目人员、委托时间、联络单位、所在区域、最新事件、项目类型、项目状态）
- 表格/网格视图切换
- 分页与排序
- 导出Excel
- 新增项目入口
- 统计页面跳转

### 附件管理模块
- 15类标准考古勘探材料清单
- 版本切换（考古项目附件/旧版附件）
- 文件上传（支持多文件上传，限制1GB/文件）
- 文件下载、删除
- 文件预览（图片、PDF）
- 批量操作（导出清单、一键归档）

## 技术栈

- Vue 3.4+
- Vite 5
- Element Plus
- Vue Router 4
- Axios
- dayjs
- SCSS

## 项目结构

```
src/
├── api/                    # API接口
│   ├── index.js           # API配置
│   ├── request.js         # Axios封装
│   ├── project.js         # 项目接口
│   ├── attachment.js       # 附件接口
│   ├── mock.js            # Mock数据
│   └── mockService.js     # Mock API服务
├── assets/styles/         # 全局样式
├── components/            # 公共组件
│   ├── FilePreview.vue    # 文件预览组件
│   └── ProjectAttachmentModal.vue  # 附件管理弹窗
├── constants/             # 常量定义
│   └── project.js         # 项目类型、材料清单常量
├── router/               # 路由配置
├── utils/                # 工具函数
│   └── file.js           # 文件处理工具
└── views/                # 页面组件
    ├── project/
    │   ├── components/
    │   │   ├── ProjectFilter.vue  # 筛选组件
    │   │   └── ProjectTable.vue   # 表格组件
    │   ├── ProjectList.vue        # 项目列表
    │   ├── ProjectDetail.vue      # 项目详情
    │   └── ProjectCreate.vue      # 新建项目
    └── Statistics.vue             # 统计页面
```

## 开发

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

## API配置

打开 src/api/index.js 修改配置：

```javascript
// 使用 Mock 数据（开发调试）
export const USE_MOCK = true

// 使用真实API
export const USE_MOCK = false
export const API_BASE_URL = 'https://your-api-domain.com'
```

## 接口列表

| 接口 | 方法 | 说明 |
| :--- | :--- | :--- |
| /projects | GET | 获取项目列表 |
| /projects/:id | GET | 获取项目详情 |
| /projects | POST | 创建项目 |
| /projects/:id | PUT | 更新项目 |
| /projects/:id | DELETE | 删除项目 |
| /projects/statistics | GET | 获取项目统计 |
| /projects/:id/attachments | GET | 获取附件列表 |
| /projects/:id/attachments/upload | POST | 上传附件 |
| /attachments/:id | DELETE | 删除附件 |
| /files/download/:id | GET | 下载附件 |

## 许可证

MIT
