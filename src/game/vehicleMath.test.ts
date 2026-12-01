import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDrivetrain,
  computeSteeringAngle,
  computeRouteProgress,
  getRoadCenterX,
  getRoadElevation,
  ROUTE_FINISH_METERS,
} from './vehicleMath';

test('drivetrain starts in neutral when stationary with no input', () => {
  const out = computeDrivetrain({
    forwardSpeedMs: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    currentGear: 'N',
  });
  assert.equal(out.gear, 'N');
  assert.equal(out.engineForce, 0);
  assert.equal(out.brakeForce, 0);
  assert.ok(out.rpmRatio >= 0.15 && out.rpmRatio <= 0.25);
});

test('drivetrain shifts smoothly through forward gears with throttle', () => {
  const g1 = computeDrivetrain({
    forwardSpeedMs: 1,
    throttle: 1,
    brake: 0,
    handbrake: false,
    currentGear: 'N',
  });
  assert.equal(g1.gear, '1');
  assert.ok(g1.engineForce > 20000);

  const g2 = computeDrivetrain({
    forwardSpeedMs: 22 / 3.6,
    throttle: 1,
    brake: 0,
    handbrake: false,
    currentGear: '1',
  });
  assert.equal(g2.gear, '2');

  const g4 = computeDrivetrain({
    forwardSpeedMs: 65 / 3.6,
    throttle: 1,
    brake: 0,
    handbrake: false,
    currentGear: '3',
  });
  assert.equal(g4.gear, '4');

  // Hysteresis prevents immediate downshift right below upshift speed
  const hold2 = computeDrivetrain({
    forwardSpeedMs: 17 / 3.6,
    throttle: 0.5,
    brake: 0,
    handbrake: false,
    currentGear: '2',
  });
  assert.equal(hold2.gear, '2');
});

test('drivetrain brakes while moving forward and engages reverse when stopped', () => {
  const braking = computeDrivetrain({
    forwardSpeedMs: 12,
    throttle: 0,
    brake: 1,
    handbrake: false,
    currentGear: '3',
  });
  assert.equal(braking.braking, true);
  assert.equal(braking.reversing, false);
  assert.ok(braking.brakeForce > 500);

  const reversing = computeDrivetrain({
    forwardSpeedMs: 0,
    throttle: 0,
    brake: 1,
    handbrake: false,
    currentGear: 'N',
  });
  assert.equal(reversing.gear, 'R');
  assert.equal(reversing.reversing, true);
  assert.ok(reversing.engineForce < -10000);
});

test('handbrake overrides throttle and applies strong braking force', () => {
  const hb = computeDrivetrain({
    forwardSpeedMs: 10,
    throttle: 1,
    brake: 0,
    handbrake: true,
    currentGear: '2',
  });
  assert.equal(hb.braking, true);
  assert.equal(hb.engineForce, 0);
  assert.ok(hb.brakeForce >= 1000);
});

test('steering attenuates at higher speeds for highway stability', () => {
  const lowSpeedAngle = Math.abs(computeSteeringAngle(1, 5));
  const highSpeedAngle = Math.abs(computeSteeringAngle(1, 90));
  assert.ok(lowSpeedAngle > 0.4);
  assert.ok(highSpeedAngle < lowSpeedAngle * 0.5);
  assert.equal(computeSteeringAngle(0, 50), 0);
});

test('highway starts straight and flat at spawn and curves smoothly further down', () => {
  assert.equal(getRoadCenterX(0), 0);
  assert.equal(getRoadElevation(0), 0);
  assert.ok(Math.abs(getRoadCenterX(600)) > 1);
  assert.ok(getRoadElevation(980) > 3.0);
});

test('route progress tracks stops and detects terminal finish', () => {
  const start = computeRouteProgress(0);
  assert.equal(start.distanceMeters, 0);
  assert.equal(start.nextStop.id, 'kanchpur');
  assert.equal(start.isFinished, false);

  const mid = computeRouteProgress(-800);
  assert.equal(mid.distanceMeters, 800);
  assert.equal(mid.nextStop.id, 'meghna');
  assert.equal(mid.nextStopDistanceMeters, 300);

  const end = computeRouteProgress(-ROUTE_FINISH_METERS - 10);
  assert.equal(end.isFinished, true);
  assert.equal(end.progressRatio, 1);
});
