import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    server: {
      host: true,
      port: parseInt(env.VITE_PORT),
      cors: true,
      allowedHosts: true,
      hmr: {
        host: env.VITE_HOST,
      },
      proxy: env.VITE_BACKEND_URL
        ? {
          "/__api": {
            target: env.VITE_BACKEND_URL,
            changeOrigin: true,
            cookieDomainRewrite: "",
            rewrite: (p) => p.replace(/^\/__api/, ""),
          },
        }
        : undefined,
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('@mui')) return 'mui';
              return 'vendor';
            }
          },
        },
      },
    },
  };
});
