/**
 * Express Full-Stack Entry Point for Thiên Mệnh AI – Omni Destiny Intelligence.
 * Serves /api/* backend endpoints via shared server/createApp.ts and mounts
 * Vite middlewares in development or static dist/ assets in production. Port 3000.
 */

import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/createApp';
import { isGeminiConfigured } from './server/geminiCouncil';

const PORT = Number(process.env.PORT || 3000);
const app = createApiApp();

const COMPRESSIBLE_MIME: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const compressedCache = new Map<string, { raw: Buffer; br: Buffer; gzip: Buffer; mtimeMs: number }>();

function readCompressedAsset(fullPath: string): { raw: Buffer; br: Buffer; gzip: Buffer } | null {
  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || stat.size < 512 || stat.size > 4 * 1024 * 1024) return null;
    const hit = compressedCache.get(fullPath);
    if (hit && hit.mtimeMs === stat.mtimeMs) return hit;
    const raw = fs.readFileSync(fullPath);
    const br = zlib.brotliCompressSync(raw, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
    });
    const gzip = zlib.gzipSync(raw, { level: 6 });
    const entry = { raw, br, gzip, mtimeMs: stat.mtimeMs };
    if (compressedCache.size > 160) compressedCache.clear();
    compressedCache.set(fullPath, entry);
    return entry;
  } catch {
    return null;
  }
}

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

    // Fast pre-cached Brotli/Gzip delivery for immutable JS/CSS/HTML/SVG/JSON static files
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/api/')) return next();
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const useBr = acceptEnc.includes('br');
      const useGzip = acceptEnc.includes('gzip');
      if (!useBr && !useGzip) return next();

      let decodedPath: string;
      try {
        decodedPath = decodeURIComponent(req.path);
      } catch {
        return next();
      }
      const rel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
      const candidate = path.resolve(distDir, rel);
      if (!candidate.startsWith(distDir + path.sep) && candidate !== path.join(distDir, 'index.html')) {
        return next();
      }
      const ext = path.extname(candidate).toLowerCase();
      const mime = COMPRESSIBLE_MIME[ext];
      if (!mime) return next();

      const bundle = readCompressedAsset(candidate);
      if (!bundle) return next();

      const normalized = candidate.replace(/\\/g, '/');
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
      } else {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
      res.setHeader('Content-Type', mime);
      res.setHeader('Vary', 'Accept-Encoding');
      const body = useBr ? bundle.br : bundle.gzip;
      res.setHeader('Content-Encoding', useBr ? 'br' : 'gzip');
      res.setHeader('Content-Length', String(body.length));
      if (req.method === 'HEAD') return res.status(200).end();
      return res.status(200).send(body);
    });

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
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      const indexFile = path.join(distDir, 'index.html');
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      if (acceptEnc.includes('br') || acceptEnc.includes('gzip')) {
        const bundle = readCompressedAsset(indexFile);
        if (bundle) {
          const useBr = acceptEnc.includes('br');
          const body = useBr ? bundle.br : bundle.gzip;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Encoding', useBr ? 'br' : 'gzip');
          res.setHeader('Content-Length', String(body.length));
          return res.status(200).send(body);
        }
      }
      return res.sendFile(indexFile);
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
