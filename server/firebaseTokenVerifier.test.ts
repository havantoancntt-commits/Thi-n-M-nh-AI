import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  verifyFirebaseIdTokenRS256,
  looksLikeJwt,
  type CertCache,
} from './firebaseTokenVerifier';

const PROJECT_ID = 'gen-lang-client-0254016121';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PUBLIC_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();

function signTestJwt(
  payloadOverrides: Record<string, unknown> = {},
  headerOverrides: Record<string, unknown> = {},
  signingKey = privateKey
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', kid: 'test-kid-1', typ: 'JWT', ...headerOverrides };
  const payload = {
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    sub: 'uid-admin-123',
    iat: nowSec - 10,
    exp: nowSec + 3600,
    email: 'prof.toan@gmail.com',
    email_verified: true,
    name: 'Prof.TOAN',
    picture: 'https://lh3.googleusercontent.com/a/test',
    firebase: {
      sign_in_provider: 'google.com',
      identities: { 'google.com': ['google-sub-999'] },
    },
    ...payloadOverrides,
  };
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), signingKey).toString('base64url');
  return `${h}.${p}.${sig}`;
}

function makeCache(): CertCache {
  return { certs: {}, expiresAtMs: 0, lastFetchMs: 0 };
}

describe('verifyFirebaseIdTokenRS256', () => {
  it('accepts a valid Google-signed Firebase ID token and extracts claims', async () => {
    const token = signTestJwt();
    const res = await verifyFirebaseIdTokenRS256(token, PROJECT_ID, {
      cache: makeCache(),
      fetcher: async () => ({ certs: { 'test-kid-1': PUBLIC_PEM }, maxAgeMs: 60_000 }),
    });
    assert.ok(res);
    assert.equal(res.email, 'prof.toan@gmail.com');
    assert.equal(res.emailVerified, true);
    assert.equal(res.googleSub, 'google-sub-999');
    assert.equal(res.fullName, 'Prof.TOAN');
  });

  it('rejects tm1 HMAC tokens from looksLikeJwt', () => {
    assert.equal(looksLikeJwt('tm1.abc.def'), false);
    assert.equal(looksLikeJwt(signTestJwt()), true);
  });

  it('rejects expired token, wrong aud, wrong iss, unverified email, and non-google provider', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const fetcher = async () => ({ certs: { 'test-kid-1': PUBLIC_PEM }, maxAgeMs: 60_000 });
    const badCases = [
      signTestJwt({ exp: nowSec - 5 }),
      signTestJwt({ aud: 'wrong-project' }),
      signTestJwt({ iss: 'https://securetoken.google.com/wrong-project' }),
      signTestJwt({ email_verified: false }),
      signTestJwt({ firebase: { sign_in_provider: 'password' } }),
      signTestJwt({}, { alg: 'HS256' }),
    ];
    for (const bad of badCases) {
      const res = await verifyFirebaseIdTokenRS256(bad, PROJECT_ID, {
        cache: makeCache(),
        fetcher,
      });
      assert.equal(res, null);
    }
  });

  it('rejects tampered payload signature', async () => {
    const valid = signTestJwt();
    const [h, , s] = valid.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({
        iss: `https://securetoken.google.com/${PROJECT_ID}`,
        aud: PROJECT_ID,
        sub: 'uid-admin-123',
        iat: Math.floor(Date.now() / 1000) - 10,
        exp: Math.floor(Date.now() / 1000) + 3600,
        email: 'prof.toan@gmail.com',
        email_verified: true,
        firebase: { sign_in_provider: 'google.com' },
      })
    ).toString('base64url');
    const res = await verifyFirebaseIdTokenRS256(`${h}.${forgedPayload}.${s}`, PROJECT_ID, {
      cache: makeCache(),
      fetcher: async () => ({ certs: { 'test-kid-1': PUBLIC_PEM }, maxAgeMs: 60_000 }),
    });
    assert.equal(res, null);
  });

  it('throttles cert refresh attempts on unknown kid to prevent DoS', async () => {
    let fetchCount = 0;
    const cache = makeCache();
    const fetcher = async () => {
      fetchCount += 1;
      return { certs: { 'test-kid-1': PUBLIC_PEM }, maxAgeMs: 60_000 };
    };
    const unknown = signTestJwt({}, { kid: 'unknown-kid' });
    const now = Date.now();
    await verifyFirebaseIdTokenRS256(unknown, PROJECT_ID, { cache, fetcher, nowMs: now });
    await verifyFirebaseIdTokenRS256(unknown, PROJECT_ID, { cache, fetcher, nowMs: now + 500 });
    assert.equal(fetchCount, 1);
  });
});
