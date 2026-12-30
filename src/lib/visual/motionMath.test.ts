import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCardTilt,
  computeMagneticOffset,
  computeProximityAlpha,
  computeScrollProgress,
  splitOdometerDigits,
} from './motionMath';

test('computeCardTilt centers at zero and clamps corners symmetrically', () => {
  const rect = { left: 100, top: 200, width: 400, height: 200 };
  const center = computeCardTilt(300, 300, rect, 3);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.spotX, 50);
  assert.equal(center.spotY, 50);

  const topLeft = computeCardTilt(100, 200, rect, 3);
  assert.equal(topLeft.rotateX, 3);
  assert.equal(topLeft.rotateY, -3);

  const bottomRightOut = computeCardTilt(999, 999, rect, 3);
  assert.equal(bottomRightOut.rotateX, -3);
  assert.equal(bottomRightOut.rotateY, 3);
  assert.equal(bottomRightOut.spotX, 100);
  assert.equal(bottomRightOut.spotY, 100);
});

test('computeMagneticOffset keeps pull subtle and bounded', () => {
  const rect = { left: 100, top: 100, width: 200, height: 50 };
  const zero = computeMagneticOffset(200, 125, rect, 0.2, 4);
  assert.equal(zero.x, 0);
  assert.equal(zero.y, 0);

  const farRight = computeMagneticOffset(900, -400, rect, 0.2, 4);
  assert.equal(farRight.x, 4);
  assert.equal(farRight.y, -4);

  const slight = computeMagneticOffset(210, 130, rect, 0.2, 4);
  assert.equal(slight.x, 2);
  assert.equal(slight.y, 1);
});

test('computeScrollProgress guards non-scrollable pages and bounds [0,1]', () => {
  assert.equal(computeScrollProgress(0, 800, 900), 0);
  assert.equal(computeScrollProgress(500, 2000, 1000), 0.5);
  assert.equal(computeScrollProgress(5000, 2000, 1000), 1);
  assert.equal(computeScrollProgress(-100, 2000, 1000), 0);
});

test('splitOdometerDigits preserves leading zeros cleanly', () => {
  assert.deepEqual(splitOdometerDigits('09'), ['0', '9']);
  assert.deepEqual(splitOdometerDigits('124'), ['1', '2', '4']);
});

test('computeProximityAlpha smoothly decays to zero outside threshold', () => {
  assert.equal(computeProximityAlpha(0, 100, 0.4), 0.4);
  assert.equal(computeProximityAlpha(10000, 100, 0.4), 0);
  assert.equal(computeProximityAlpha(12000, 100, 0.4), 0);
  const mid = computeProximityAlpha(2500, 100, 0.4); // d = 50 -> (0.5)^2 * 0.4 = 0.1
  assert.equal(mid, 0.1);
});
