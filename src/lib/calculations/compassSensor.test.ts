import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMagneticDeclination,
  circularMedianDeg,
  computeHeadingTapeTicks,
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

test('computeTiltCompensatedHeading eliminates 180° flip across level (beta = -6..+6)', () => {
  // Alpha=270 (facing East ~90°). Tilting gently forward/back across beta=0° must NOT flip 180°!
  const negTilt = computeTiltCompensatedHeading({ alpha: 270, beta: -6, gamma: 0, mode: 'auto' });
  const level = computeTiltCompensatedHeading({ alpha: 270, beta: 0, gamma: 0, mode: 'auto' });
  const posTilt = computeTiltCompensatedHeading({ alpha: 270, beta: 6, gamma: 0, mode: 'auto' });

  assert.equal(level, 90);
  assert.equal(negTilt, 90);
  assert.equal(posTilt, 90);

  // All 4 cardinals match clockwise compass heading in flat pose
  assert.equal(computeTiltCompensatedHeading({ alpha: 0, beta: 0, gamma: 0, mode: 'flat' }), 0);
  assert.equal(computeTiltCompensatedHeading({ alpha: 270, beta: 0, gamma: 0, mode: 'flat' }), 90);
  assert.equal(computeTiltCompensatedHeading({ alpha: 180, beta: 0, gamma: 0, mode: 'flat' }), 180);
  assert.equal(computeTiltCompensatedHeading({ alpha: 90, beta: 0, gamma: 0, mode: 'flat' }), 270);

  // Flat-to-upright transition facing East (alpha=270) stays continuously on 90° (no mirroring/flip)
  assert.equal(computeTiltCompensatedHeading({ alpha: 270, beta: 56, gamma: 0, mode: 'auto' }), 90);
  assert.equal(computeTiltCompensatedHeading({ alpha: 270, beta: 90, gamma: 0, screenAngleDeg: 0, mode: 'ar' }), 90);
  assert.equal(computeTiltCompensatedHeading({ alpha: 90, beta: 90, gamma: 0, screenAngleDeg: 0, mode: 'ar' }), 270);
  assert.equal(computeTiltCompensatedHeading({ alpha: 0, beta: 90, gamma: 0, screenAngleDeg: 0, mode: 'ar' }), 0);

  // iOS webkitCompassHeading wins cleanly when provided
  assert.equal(
    computeTiltCompensatedHeading({ alpha: 10, beta: 0, gamma: 0, webkitCompassHeading: 142.4 }),
    142.4
  );

  // Null sensor values return null safely
  assert.equal(computeTiltCompensatedHeading({ alpha: null, beta: null, gamma: null }), null);
});

test('circularMedianDeg rejects single-frame magnetic glitch spikes across North wrap', () => {
  const withSpike = circularMedianDeg([358, 1, 145, 359, 0]);
  const distFromNorth = withSpike > 180 ? 360 - withSpike : withSpike;
  assert.ok(distFromNorth < 2.5, `Expected spike rejected near North, got ${withSpike}`);
});

test('stepCircularHeadingFilter ignores abrupt spikes, damps jitter, and tracks real turns smoothly', () => {
  // Spike rejection: single jump from 100° -> 220° -> 100° must barely budge heading
  let state = stepCircularHeadingFilter(createCompassFilterState(100), 100, 0.016);
  state = stepCircularHeadingFilter(state, 100.2, 0.016);
  state = stepCircularHeadingFilter(state, 220, 0.016); // single-frame magnetic glitch!
  state = stepCircularHeadingFilter(state, 100.1, 0.016);
  assert.ok(Math.abs(state.headingDeg - 100) < 1.5, `Expected glitch rejected near 100°, got ${state.headingDeg}`);

  // Deadband holds rock-solid when still
  let still = stepCircularHeadingFilter(createCompassFilterState(100), 100, 0.016);
  still = stepCircularHeadingFilter(still, 100.3, 0.016);
  assert.equal(still.headingDeg, 100);

  // Shortest-arc wrap 359° -> 2°
  let wrap = stepCircularHeadingFilter(createCompassFilterState(359), 359, 0.016);
  wrap = stepCircularHeadingFilter(wrap, 2, 0.016);
  wrap = stepCircularHeadingFilter(wrap, 2, 0.016);
  const dist = wrap.headingDeg > 180 ? 360 - wrap.headingDeg : wrap.headingDeg;
  assert.ok(dist < 3.5, `Expected wrap near North, got ${wrap.headingDeg}`);

  // Sustained turn responds rapidly
  let turning = stepCircularHeadingFilter(createCompassFilterState(0), 0, 0.016);
  for (let i = 0; i < 10; i += 1) {
    turning = stepCircularHeadingFilter(turning, 90, 0.016);
  }
  assert.ok(turning.headingDeg > 78, `Expected responsive tracking toward 90°, got ${turning.headingDeg}`);
});

test('computeHeadingTapeTicks snaps world-fixed cardinal labels without flickering', () => {
  const ticks = computeHeadingTapeTicks(91.4, 45, 5);
  const east = ticks.find((t) => t.markDeg === 90);
  assert.ok(east !== undefined, 'Expected fixed 90° East tick');
  assert.equal(east.isCardinal, true);
  assert.equal(east.label, 'E');
  // At heading 91.4°, East (90°) sits slightly left of center (<50%)
  assert.ok(east.leftPct < 50 && east.leftPct > 45);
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
  assert.equal(crossedCardinalTick(10, 120, 90), null);
  assert.equal(crossedCardinalTick(10, 12, 90), null);
});
