import tailwindcss from '@tailwindcss/vite';
import { catalogPreview } from './scripts/catalog-preview.ts';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { loadEnv } from 'vite';
import {defineConfig} from 'vitest/config';

/** Share previews (Facebook, Telegram, Messenger) need an absolute picture link: VITE_SITE_URL makes it one. */
function absoluteShareImage(siteUrl: string | undefined): Plugin {
  const base = siteUrl?.trim().replace(/\/+$/, '');
  return {
    name: 'absolute-share-image',
    transformIndexHtml: (html) => (base ? html.replace(/(<meta (?:property|name)="(?:og|twitter):image" content=")\//g, `$1${base}/`) : html),
  };
}

// Backend API (sport-backend). /assets/catalog is served from public/.
const proxy = { '/v1': { target: `http://localhost:${process.env.E2E_API_PORT ?? '3000'}`, changeOrigin: false } };

export default defineConfig(async ({ mode, command }) => {
  const origin = mode === 'e2e' && process.env.E2E_API_PORT
    ? `http://localhost:${process.env.E2E_API_PORT}`
    : mode === 'production' && process.env.VERCEL_ENV === 'production'
      ? 'https://sport-castle.vercel.app' : null;
  const preview = command === 'build' && origin ? await catalogPreview(origin, mode === 'production') : [];
  return {
    define: { __CATALOG_PREVIEW__: JSON.stringify(preview) },
    plugins: [
      {
        name: 'catalog-origin',
        transformIndexHtml(html: string) {
          const base = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL?.trim().replace(/\/+$/, '') ?? '';
          return html.replace('__STORE_API__', () => JSON.stringify(base).replaceAll('<', '\\u003c'));
        },
      },
      react(),
      tailwindcss(),
      absoluteShareImage(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL),
    ],
    resolve: {
      alias: {
        '@': import.meta.dirname,
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
    },
    server: { proxy },
    // `vite preview` (e2e) proxies the same way; E2E_API_PORT points it at the e2e backend.
    preview: { proxy },
  };
});
