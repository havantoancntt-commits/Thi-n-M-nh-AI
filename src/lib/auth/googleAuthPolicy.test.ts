import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');

function extractDirective(csp: string, directive: string): string {
  const parts = csp.split(';').map((s) => s.trim());
  const match = parts.find((p) => p.startsWith(`${directive} `));
  assert.ok(match, `Missing CSP directive: ${directive}`);
  return match;
}

describe('Google Auth CSP & Service Worker regression guards', () => {
  it('vercel.json CSP allows required Google/Firebase Auth origins across script-src, connect-src, frame-src, form-action', () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
    const globalHeaders = vercel.headers.find((h: { source: string }) => h.source === '/(.*)');
    assert.ok(globalHeaders, 'Missing /(.*) headers block in vercel.json');
    const cspHeader = globalHeaders.headers.find(
      (h: { key: string; value: string }) => h.key.toLowerCase() === 'content-security-policy'
    );
    assert.ok(cspHeader, 'Missing CSP header in vercel.json');
    const csp: string = cspHeader.value;

    for (const dir of ['script-src', 'connect-src', 'frame-src', 'form-action']) {
      const value = extractDirective(csp, dir);
      for (const origin of [
        'https://apis.google.com',
        'https://accounts.google.com',
        'https://www.google.com',
        'https://*.firebaseapp.com',
      ]) {
        assert.ok(value.includes(origin), `vercel.json ${dir} must include ${origin}`);
      }
    }
    const connectSrc = extractDirective(csp, 'connect-src');
    assert.ok(connectSrc.includes('https://identitytoolkit.googleapis.com'));
    assert.ok(connectSrc.includes('https://securetoken.googleapis.com'));
    assert.ok(connectSrc.includes('https://content.googleapis.com'));
    assert.ok(connectSrc.includes('https://clients6.google.com'));
  });

  it('server/createApp.ts CSP allows https://apis.google.com across auth directives', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/createApp.ts'), 'utf8');
    for (const dir of ['script-src', 'connect-src', 'frame-src', 'form-action']) {
      const re = new RegExp(`"${dir}[^"]*https://apis\\.google\\.com`);
      assert.match(src, re, `server/createApp.ts ${dir} must include https://apis.google.com`);
    }
  });

  it('vite.config.ts isolates Google/Firebase auth hosts as NetworkOnly and limits StaleWhileRevalidate to same-origin', () => {
    const src = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    assert.match(src, /skipWaiting:\s*true/, 'Workbox must enable skipWaiting to replace broken cached SW');
    assert.match(src, /url\.origin\s*===\s*self\.location\.origin/, 'Static StaleWhileRevalidate must be same-origin only');
    assert.match(src, /apis\\\.google\\\.com/, 'Workbox must bypass apis.google.com with NetworkOnly');
    assert.match(src, /accounts\\\.google\\\.com/, 'Workbox must bypass accounts.google.com with NetworkOnly');
    assert.match(src, /identitytoolkit\\\.googleapis\\\.com/, 'Workbox must bypass identitytoolkit.googleapis.com with NetworkOnly');
    assert.match(src, /firebaseapp\\\.com/, 'Workbox must bypass firebaseapp.com with NetworkOnly');
  });
});
