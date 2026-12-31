import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMagneticDeclination,
  computeTiltCompensatedHeading,
  createCompassFilterState,
  crossedCardinalTick,
  estimateMagneticDeclinationDeg,
  evaluateCompassQuality,
  stepCircularHeadingFilter,
} from './compassSensor.ts';

test('estimateMagneticDeclinationDeg returns realistic WMM values for major cities', () => {
  const hanoi = estimateMagneticDeclinationDeg(21.0285, 105.8542, 2026);
  const hcmc = estimateMagneticDeclinationDeg(10.8231, 106.6297, 2026);
  const tokyo = estimateMagneticDeclinationDeg(35.6762, 139.6503, 2026);
  const sf = estimateMagneticDeclinationDeg(37.7749, -122.4194, 2026);
  const ny = estimateMagneticDeclinationDeg(40.7128, -74.006, 2026);

  assert.ok(hanoi > -2.4 && hanoi < -0.5, `Expected Hanoi ~ -1.4°, got ${hanoi}`);
  assert.ok(hcmc > -1.8 && hcmc < 0.5, `Expected HCMC ~ -0.6°, got ${hcmc}`);
  assert.ok(tokyo > -10 && tokyo < -5.5, `Expected Tokyo ~ -7.8°, got ${tokyo}`);
  assert.ok(sf > 10 && sf < 16, `Expected SF ~ +13.1°, got ${sf}`);
  assert.ok(ny > -15.5 && ny < -9.5, `Expected NY ~ -12.7°, got ${ny}`);

  assert.equal(applyMagneticDeclination(358, 5), 3);
  assert.equal(applyMagneticDeclination(2, -5), 357);
});

test('computeTiltCompensatedHeading handles webkitCompassHeading, flat fallback, and upright AR', () => {
  assert.equal(
    computeTiltCompensatedHeading({ alpha: 10, beta: 0, gamma: 0, webkitCompassHeading: 142.4 }),
    142.4
  );

  // Upright device facing East (beta ~ 90, alpha = 270 -> heading ~ 90)
  const upright = computeTiltCompensatedHeading({ alpha: 270, beta: 85, gamma: 0, screenAngleDeg: 0 });
  assert.ok(upright !== null && upright >= 0 && upright < 360);

  // Flat device alpha=0, beta=0, gamma=0 -> gimbal fallback gives 0 (North)
  assert.equal(computeTiltCompensatedHeading({ alpha: 0, beta: 0, gamma: 0 }), 0);

  // Null sensor values return null safely
  assert.equal(computeTiltCompensatedHeading({ alpha: null, beta: null, gamma: null }), null);
});

test('stepCircularHeadingFilter crosses 359° -> 2° via shortest arc without jumping backward', () => {
  let state = createCompassFilterState(359);
  state = stepCircularHeadingFilter(state, 359, 0.016); // initialize at 359
  state = stepCircularHeadingFilter(state, 2, 0.016);
  // Heading should move forward across 0° (e.g. 359.x or 0.x), NEVER drop to 180°
  const distFromNorth = state.headingDeg > 180 ? 360 - state.headingDeg : state.headingDeg;
  assert.ok(distFromNorth < 2.5, `Expected smooth wrap near 0°, got ${state.headingDeg}`);
});

test('stepCircularHeadingFilter damps micro-jitter when stationary and tracks large turns rapidly', () => {
  let still = stepCircularHeadingFilter(createCompassFilterState(100), 100, 0.016);
  still = stepCircularHeadingFilter(still, 100.15, 0.016);
  assert.equal(still.headingDeg, 100, 'Sub-0.25° noise should be ignored cleanly');

  let turning = stepCircularHeadingFilter(createCompassFilterState(0), 0, 0.016);
  for (let i = 0; i < 6; i += 1) {
    turning = stepCircularHeadingFilter(turning, 90, 0.016);
  }
  assert.ok(turning.headingDeg > 75, `Expected fast response toward 90°, got ${turning.headingDeg}`);
});

test('evaluateCompassQuality detects honest high, medium, and low stability', () => {
  assert.equal(evaluateCompassQuality(createCompassFilterState(0), 6).stability, 'high');
  assert.equal(evaluateCompassQuality(createCompassFilterState(0), 18).stability, 'medium');
  assert.equal(evaluateCompassQuality(createCompassFilterState(0), 42).needsCalibration, true);

  let steady = stepCircularHeadingFilter(createCompassFilterState(90), 90, 0.016);
  for (let i = 0; i < 10; i += 1) {
    steady = stepCircularHeadingFilter(steady, 90.5, 0.016);
  }
  assert.equal(evaluateCompassQuality(steady).stability, 'high');
});

test('crossedCardinalTick fires only on smooth cardinal crossings', () => {
  assert.equal(crossedCardinalTick(89, 91, 90), 90);
  assert.equal(crossedCardinalTick(358, 2, 90), 0);
  assert.equal(crossedCardinalTick(10, 120, 90), null); // large jump ignored
  assert.equal(crossedCardinalTick(10, 12, 90), null);
});
