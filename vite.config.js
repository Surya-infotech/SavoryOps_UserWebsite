import process from 'node:process'
import react from '@vitejs/plugin-react'
import { createLogger, defineConfig, loadEnv } from 'vite'

const resolveProxyTarget = (rawUrl) => {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'localhost') {
      parsed.hostname = '127.0.0.1';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return rawUrl;
  }
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = resolveProxyTarget(env.VITE_BACKEND_URL);
  const baseLogger = createLogger();
  const logger = {
    ...baseLogger,
    error(msg, options) {
      const errCode = options?.error?.code || '';
      const errMsg = options?.error?.message || String(msg || '');
      const isProxyConnRefused =
        String(msg || '').includes('http proxy error') &&
        (errCode === 'ECONNREFUSED' || errMsg.includes('ECONNREFUSED'));
      if (isProxyConnRefused) {
        const reqPath = String(msg).match(/http proxy error:\s*([^\s\n]+)/)?.[1] || '/__api';
        baseLogger.warn(
          `[vite] Backend server unavailable at ${proxyTarget} (${reqPath})`,
          { timestamp: true }
        );
        return;
      }
      baseLogger.error(msg, options);
    },
  };

  return {
    customLogger: logger,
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
      proxy: proxyTarget
        ? {
          "/__api": {
            target: proxyTarget,
            changeOrigin: true,
            cookieDomainRewrite: "",
            rewrite: (p) => p.replace(/^\/__api/, ""),
            configure: (proxy) => {
              proxy.on("error", (_err, _req, res) => {
                if (res && !res.headersSent && !res.writableEnded && typeof res.writeHead === "function") {
                  res.writeHead(503, { "Content-Type": "application/json" });
                  res.end(JSON.stringify({ success: false, message: "Backend unavailable" }));
                }
              });
            },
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
