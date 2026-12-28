import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCIAL_CHANNELS, getSocialSameAsUrls } from './socialLinks';

test('SOCIAL_CHANNELS exposes exact verified Facebook and TikTok URLs over HTTPS', () => {
  const fb = SOCIAL_CHANNELS.find((c) => c.id === 'facebook');
  const tt = SOCIAL_CHANNELS.find((c) => c.id === 'tiktok');

  assert.ok(fb, 'Facebook channel must exist');
  assert.ok(tt, 'TikTok channel must exist');
  assert.equal(fb.url, 'https://www.facebook.com/share/1FibbW7cXN/');
  assert.equal(tt.url, 'https://www.tiktok.com/@huyenphongphatdao?_r=1&_t=ZS-9CaiyNoiiEI');
  assert.equal(tt.handle, '@huyenphongphatdao');

  const sameAs = getSocialSameAsUrls();
  assert.equal(sameAs.length, 2);
  for (const url of sameAs) {
    assert.ok(url.startsWith('https://'), `URL must be HTTPS: ${url}`);
  }
});
