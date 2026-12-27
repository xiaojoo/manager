import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 开发环境通过 Vite 代理转发到后端 Spring Boot（默认 http://localhost:8080），避免跨域配置依赖。
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/actuator': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
  },
});