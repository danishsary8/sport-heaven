import { CAMPAIGN_SLIDES } from './src/features/catalog/home/heroSlides.ts';
import { srcSetFor } from './src/lib/images.ts';
import tailwindcss from '@tailwindcss/vite';
import { catalogPreview, curatedCatalogPreview } from './scripts/catalog-preview.ts';
import react from '@vitejs/plugin-react';
import type { IndexHtmlTransformContext, Plugin } from 'vite';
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
  const preview = command !== 'build' ? [] : origin
    ? await catalogPreview(origin, mode === 'production')
    : mode === 'production' ? curatedCatalogPreview : [];
  return {
    define: { __CATALOG_PREVIEW__: JSON.stringify(preview) },
    plugins: [
      {
        name: 'catalog-origin',
        transformIndexHtml(html: string, ctx: IndexHtmlTransformContext) {
          const base = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL?.trim().replace(/\/+$/, '') ?? '';
          const first = CAMPAIGN_SLIDES[0];
          const font = Object.keys(ctx.bundle ?? {}).find((file) => /barlow-condensed-latin-800-normal-.*\.woff2$/.test(file));
          const hero = first?.image ? {
            src: first.image, focus: first.focus, ...srcSetFor(first.image), font: font && '/' + font,
          } : null;
          return html.replace('__FIRST_HERO__', () => JSON.stringify(hero).replaceAll('<', '\\u003c'))
            .replace('__STORE_API__', () => JSON.stringify(base).replaceAll('<', '\\u003c'));
        },
      },
      react(),
      tailwindcss(),
      absoluteShareImage(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL),
    ],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            // Combine only icons already used on the first screen. Keep admin icons lazy.
            groups: [{
              name: 'storefront-icons',
              test: /lucide-react\/dist\/esm\/(?:createLucideIcon|icons\/(?:arrow-right|chevron-left|chevron-right|chevron-down|search|shopping-bag|user|menu|pause|play))\.js$/,
            }, {
              // Bundle small modules that are already loaded with the storefront shell.
              name: 'storefront-shell',
              test: /\/src\/(?:app\/PageFallback\.tsx|features\/shell\/(?:HomeSectionsSkeleton|LangSwitch|Wordmark)\.tsx|features\/shell\/topMenu\.ts|features\/cart\/bagEvents\.ts|lib\/standalone\.ts)$/,
            }],
          },
        },
      },
    },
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
