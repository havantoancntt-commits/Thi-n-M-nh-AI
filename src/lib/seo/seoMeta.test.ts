import test from 'node:test';
import assert from 'node:assert/strict';
import { CANONICAL_ORIGIN, SCREEN_SEO_MAP, getSeoForScreen } from './seoMeta';
import type { ScreenId } from '../types';

test('Every SEO screen entry keeps titles concise (<=65 chars) and descriptions rich (60..170 chars)', () => {
  for (const [screenId, entry] of Object.entries(SCREEN_SEO_MAP)) {
    assert.ok(entry, `Missing entry for ${screenId}`);
    assert.ok(entry.titleVi.length >= 25 && entry.titleVi.length <= 65, `titleVi length out of bounds for ${screenId}: ${entry.titleVi.length}`);
    assert.ok(entry.titleEn.length >= 25 && entry.titleEn.length <= 65, `titleEn length out of bounds for ${screenId}: ${entry.titleEn.length}`);
    assert.ok(entry.descriptionVi.length >= 60 && entry.descriptionVi.length <= 170, `descriptionVi length out of bounds for ${screenId}: ${entry.descriptionVi.length}`);
    assert.ok(entry.descriptionEn.length >= 60 && entry.descriptionEn.length <= 170, `descriptionEn length out of bounds for ${screenId}: ${entry.descriptionEn.length}`);
  }
});

test('getSeoForScreen builds canonical URLs cleanly for both VI and EN', () => {
  const landingVi = getSeoForScreen('landing', 'vi');
  assert.equal(landingVi.canonicalUrl, `${CANONICAL_ORIGIN}/`);

  const landingEn = getSeoForScreen('landing', 'en');
  assert.equal(landingEn.canonicalUrl, `${CANONICAL_ORIGIN}/?lang=en`);

  const tuViEn = getSeoForScreen('tu-vi' as ScreenId, 'en');
  assert.equal(tuViEn.canonicalUrl, `${CANONICAL_ORIGIN}/?screen=tu-vi&lang=en`);
});
