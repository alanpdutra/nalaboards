import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

const apiProxyTarget = process.env.VITE_API_PROXY_TARGET || 'http://localhost:3016';

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  server: {
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true,
        timeout: 0, // the live log panel keeps a long-lived SSE connection open
      },
    },
  },
});
