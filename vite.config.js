import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: ['.cpol.ar', '.cpolar.top', 'localhost', '127.0.0.1'],
    // 预热常用文件，加速冷启动
    warmup: {
      clientFiles: [
        './src/App.vue',
        './src/views/project/ProjectList.vue',
        './src/views/dashboard/Dashboard.vue',
        './src/views/login/Login.vue',
        './src/stores/auth.js',
        './src/stores/project.js',
        './src/stores/dictionary.js',
        './src/api/request.js',
        './src/router/index.js'
      ]
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3002',
        changeOrigin: true
      }
    }
  },
  build: {
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/element-plus')) return 'element-plus'
          if (id.includes('node_modules/vue') || id.includes('node_modules/vue-router') || id.includes('node_modules/pinia') || id.includes('node_modules/@vueuse')) return 'vendor'
        }
      }
    },
    assetsInlineLimit: 4096
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/test/**/*.test.js']
  }
})
