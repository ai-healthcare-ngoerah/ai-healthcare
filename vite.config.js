import { cwd } from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), '');
  const apiProxyTarget = env.VITE_DEV_PROXY_TARGET || 'http://43.156.248.9:8001';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
        '/n8n-webhook': {
          target: 'http://127.0.0.1:5678',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/n8n-webhook/, '/webhook')
        }
      }
    }
  };
});
