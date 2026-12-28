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
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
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
              urlPattern: ({ request, url }) =>
                url.origin === self.location.origin &&
                (request.destination === 'image' ||
                  request.destination === 'style' ||
                  request.destination === 'script'),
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
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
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
          chunkFileNames: 'assets/m-[hash].js',
          assetFileNames: 'assets/a-[hash][extname]',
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
