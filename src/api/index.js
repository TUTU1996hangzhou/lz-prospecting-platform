// API配置
// 设置为 true 使用 Mock 数据，设置为 false 使用真实 API
export const USE_MOCK = false

// 真实API地址 - 开发环境使用相对路径（通过Vite代理），生产环境使用域名
const isDev = import.meta.env.DEV
// 生产环境直接连接后端端口（无需 IIS 反向代理）
export const API_BASE_URL = isDev ? '' : `http://${window.location.hostname}:3002`

// API超时时间（毫秒）
export const API_TIMEOUT = 30000
