import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'push-sw.js'],
        manifest: {
          id: '/',
          name: 'Thiên Mệnh AI – Omni Destiny Intelligence',
          short_name: 'Thiên Mệnh',
          description: 'Thấu hiểu bản thân · Nhìn nhận quy luật · Chủ động kiến tạo tương lai.',
          lang: 'vi',
          dir: 'ltr',
          categories: ['lifestyle', 'education', 'productivity'],
          prefer_related_applications: false,
          theme_color: '#060913',
          background_color: '#060913',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
          orientation: 'any',
          start_url: '/?source=pwa',
          scope: '/',
          launch_handler: {
            client_mode: ['navigate-existing', 'auto'],
          },
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Bản tin & Nhịp ngày',
              short_name: 'Nhịp ngày',
              description: 'Xem năng lượng 24h, Giờ Hoàng Đạo và Check-in hôm nay.',
              url: '/?screen=dashboard&source=shortcut',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Hội đồng 7 chuyên gia',
              short_name: 'Hội đồng',
              description: 'Phân tích phản biện đa hệ thống cùng Hội đồng.',
              url: '/?screen=council&source=shortcut',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Nhịp 12 tháng',
              short_name: 'Nhịp năm',
              description: 'Mở Radar nhịp thời gian 12 tháng và lịch tiết khí.',
              url: '/?screen=timing-radar&source=shortcut',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Sổ cái kiểm chứng',
              short_name: 'Sổ cái',
              description: 'Theo dõi các dự báo đã khóa SHA-256 và Brier Score.',
              url: '/?screen=ledger&source=shortcut',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          importScripts: ['/push-sw.js'],
          // Minimal App Shell precache: instant install & update (~300KB instead of 3.43MB).
          // Lazy route chunks (assets/m-*.js) and images cache on-demand via CacheFirst below.
          globPatterns: [
            'index.html',
            'assets/c-*.js',
            'assets/v-*.js',
            'assets/a-*.css',
          ],
          globIgnores: ['**/assets/aistudio/**', '**/cam-nang/**', '**/og-share-card.jpg', '**/src/assets/**'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/__\//,
            /^\/\.well-known\//,
            /^\/robots\.txt$/,
            /^\/sitemap\.xml$/,
            /^\/google[a-f0-9]+\.html$/,
            /^\/[a-f0-9]{32}\.txt$/,
            /^\/cam-nang(\/|$)/,
            /^\/llms(-full)?\.txt$/,
            /^\/ai\.txt$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^\/(?:api|__)\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({ url }) =>
                /(?:^|\.)(?:apis\.google\.com|accounts\.google\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseapp\.com|firebaseio\.com)$/i.test(
                  url.hostname
                ),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin && /^\/assets\/m-.*\.js$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'tm-lazy-chunks-v1',
                expiration: { maxEntries: 90, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: ({ request, url }) =>
                url.origin === self.location.origin &&
                (request.destination === 'image' ||
                  url.pathname.startsWith('/src/assets/')),
              handler: 'CacheFirst',
              options: {
                cacheName: 'tm-images-v1',
                expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: ({ request, url }) =>
                url.origin === self.location.origin &&
                (request.destination === 'style' || request.destination === 'script'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'tm-static-assets',
                expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
              filter: (srcPath) => !path.basename(srcPath).startsWith('og_share_card_'),
            });
          }
        },
      },
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild' as const,
      target: 'es2020',
      rollupOptions: {
        output: {
          entryFileNames: 'assets/c-[hash].js',
          chunkFileNames: (chunkInfo) => {
            if (chunkInfo.name.startsWith('v-')) return 'assets/[name]-[hash].js';
            if (
              chunkInfo.name.includes('rolldown') ||
              chunkInfo.moduleIds.some((m) => m.includes('rolldown') || m.includes('commonjsHelpers'))
            ) {
              return 'assets/v-[name]-[hash].js';
            }
            return 'assets/m-[hash].js';
          },
          assetFileNames: 'assets/a-[hash][extname]',
          manualChunks(id) {
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'firebase-sdk';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'v-react';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'v-icons';
            }
            if (
              id.includes('/src/lib/pwa/pwaCore') ||
              id.includes('/src/lib/pwa/appPrefs') ||
              id.includes('/src/lib/accessibility/displayPrefs') ||
              id.includes('/src/lib/calculations/calendar') ||
              id.includes('/src/lib/notifications/smartEngine') ||
              id.includes('/src/lib/i18n') ||
              id.includes('commonjsHelpers') ||
              id.includes('rolldown:runtime')
            ) {
              return 'v-core';
            }
            return undefined;
          },
        },
      },
    },
    esbuild: {
      drop: ['debugger' as const],
      legalComments: 'none' as const,
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
