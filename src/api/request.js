import axios from 'axios'
import { ElMessage } from 'element-plus'
import { API_BASE_URL } from './index'

// 创建axios实例
const request = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // 上传大文件需要更长超时
  headers: {
    'Content-Type': 'application/json;charset=utf8'
  }
})

// 请求拦截器
request.interceptors.request.use(
  config => {
    const token = window.localStorage.getItem('accessToken')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  error => {
    console.error('请求错误:', error)
    return Promise.reject(error)
  }
)

// 响应拦截器
request.interceptors.response.use(
  response => {
    const res = response.data
    if (res.code !== 200) {
      ElMessage.error(res.message || '请求失败')
      return Promise.reject(new Error(res.message || '请求失败'))
    }
    return res
  },
  error => {
    console.error('响应错误:', error)
    ElMessage.error(error.message || '网络错误')
    return Promise.reject(error)
  }
)

export default request
