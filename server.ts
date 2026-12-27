/**
 * Express Full-Stack Entry Point for Thiên Mệnh AI – Omni Destiny Intelligence.
 * Serves /api/* backend endpoints via shared server/createApp.ts and mounts
 * Vite middlewares in development or static dist/ assets in production. Port 3000.
 */

import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/createApp';
import { isGeminiConfigured } from './server/geminiCouncil';

const PORT = Number(process.env.PORT || 3000);
const app = createApiApp();

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Serve pre-rendered static Knowledge Hub guides before Vite's SPA fallback catches directory URLs.
    app.use('/cam-nang', express.static(path.resolve(process.cwd(), 'public/cam-nang'), { index: 'index.html' }));
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/push-sw.js') ||
            normalized.endsWith('/registerSW.js') ||
            normalized.endsWith('/manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Thiên Mệnh AI server running on http://localhost:${PORT} (Gemini configured: ${isGeminiConfigured()})`
    );
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
