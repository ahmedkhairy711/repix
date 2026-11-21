/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const EMBED_SDK_BUNDLE_PATH = fileURLToPath(
  new URL('../../packages/embed-sdk/dist/copilot-widget.v1.js', import.meta.url),
);

/**
 * Serves `/copilot-widget.v1.js` in dev and emits it into `dist/copilot-widget.v1.js`
 * on build so host CRMs can embed `<script src="<repixWebOrigin>/copilot-widget.v1.js">`
 * without separate CDN plumbing.
 */
function repixEmbedBundlePlugin(): Plugin {
  return {
    name: 'repix-embed-bundle',
    configureServer(server) {
      server.middlewares.use('/copilot-widget.v1.js', (_req, res, next) => {
        if (!existsSync(EMBED_SDK_BUNDLE_PATH)) {
          next();
          return;
        }
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.end(readFileSync(EMBED_SDK_BUNDLE_PATH, 'utf8'));
      });
    },
    generateBundle() {
      if (existsSync(EMBED_SDK_BUNDLE_PATH)) {
        this.emitFile({
          type: 'asset',
          fileName: 'copilot-widget.v1.js',
          source: readFileSync(EMBED_SDK_BUNDLE_PATH, 'utf8'),
        });
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), repixEmbedBundlePlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Same-origin API calls in dev: /api/* → NestJS on :3000
      '/api': 'http://localhost:3000',
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
  },
});
