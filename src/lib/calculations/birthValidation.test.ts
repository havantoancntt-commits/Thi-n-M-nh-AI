import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidSolarDate, validateBirthInput } from './birthValidation';

const base = {
  inputType: 'solar' as const,
  year: 1992,
  month: 7,
  day: 14,
  hour: 9,
  minute: 30,
  isLunarLeapMonth: false,
  latitude: 21.0285,
  longitude: 105.8542,
  timezoneOffsetHours: 7,
};

test('isValidSolarDate rejects impossible dates and accepts leap day 2000-02-29', () => {
  assert.equal(isValidSolarDate(1992, 2, 31), false);
  assert.equal(isValidSolarDate(1993, 2, 29), false);
  assert.equal(isValidSolarDate(1995, 4, 31), false);
  assert.equal(isValidSolarDate(2000, 2, 29), true);
  assert.equal(isValidSolarDate(1992, 7, 14), true);
});

test('validateBirthInput rejects bad hours, coordinates, and nonexistent lunar leap months', () => {
  assert.equal(validateBirthInput(base).valid, true);
  assert.equal(validateBirthInput({ ...base, month: 2, day: 31 }).valid, false);
  assert.equal(validateBirthInput({ ...base, hour: 25 }).valid, false);
  assert.equal(validateBirthInput({ ...base, minute: 60 }).valid, false);
  assert.equal(validateBirthInput({ ...base, latitude: 120 }).valid, false);
  assert.equal(validateBirthInput({ ...base, timezoneOffsetHours: 20 }).valid, false);
  // 2023 had leap month 2, NOT leap month 6
  assert.equal(
    validateBirthInput({ ...base, inputType: 'lunar', year: 2023, month: 2, day: 15, isLunarLeapMonth: true }).valid,
    true
  );
  assert.equal(
    validateBirthInput({ ...base, inputType: 'lunar', year: 2023, month: 6, day: 15, isLunarLeapMonth: true }).valid,
    false
  );
});
