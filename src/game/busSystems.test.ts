import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialBusSystemsState,
  stepBusSystems,
  toggleIndicatorMode,
} from './busSystems';

test('turn indicators toggle cleanly and blink at relay cadence', () => {
  const state = createInitialBusSystemsState();
  state.indicatorMode = toggleIndicatorMode(state.indicatorMode, 'left');
  assert.equal(state.indicatorMode, 'left');

  // Toggle same side again turns off
  assert.equal(toggleIndicatorMode(state.indicatorMode, 'left'), 'off');

  // Switching directly to right or hazard replaces active mode
  state.indicatorMode = toggleIndicatorMode(state.indicatorMode, 'hazard');
  assert.equal(state.indicatorMode, 'hazard');

  state.indicatorBlinkOn = true;
  let edges = 0;
  for (let i = 0; i < 30; i++) {
    const res = stepBusSystems(state, 0.04, 0);
    if (res.blinkEdgeTriggered) edges++;
    if (res.leftBlinkOn) {
      assert.equal(res.rightBlinkOn, true);
    }
  }
  assert.ok(edges >= 2, 'hazard indicator should trigger relay edges');
});

test('pneumatic doors open and close smoothly between 0 and 1', () => {
  const state = createInitialBusSystemsState();
  assert.equal(state.doorProgress, 0);

  state.doorsOpen = true;
  for (let i = 0; i < 30; i++) {
    stepBusSystems(state, 0.04, 0);
  }
  assert.equal(state.doorProgress, 1);

  state.doorsOpen = false;
  for (let i = 0; i < 30; i++) {
    stepBusSystems(state, 0.04, 0);
  }
  assert.equal(state.doorProgress, 0);
});

test('windshield wipers sweep smoothly when enabled and park to zero when disabled', () => {
  const state = createInitialBusSystemsState();
  state.wipersOn = true;

  let maxAngle = 0;
  for (let i = 0; i < 40; i++) {
    stepBusSystems(state, 0.04, 0);
    if (state.wiperAngleRad > maxAngle) maxAngle = state.wiperAngleRad;
  }
  assert.ok(maxAngle > 0.9, 'wipers should sweep past 0.9 rad');

  state.wipersOn = false;
  for (let i = 0; i < 30; i++) {
    stepBusSystems(state, 0.04, 0);
  }
  assert.equal(state.wiperAngleRad, 0);
});

test('steering wheel rotates proportionally with front steering angle', () => {
  const state = createInitialBusSystemsState();
  for (let i = 0; i < 20; i++) {
    stepBusSystems(state, 0.04, 0.42);
  }
  assert.ok(state.steeringWheelRad > 4.0, 'steering wheel should turn sharply left');

  for (let i = 0; i < 30; i++) {
    stepBusSystems(state, 0.04, -0.42);
  }
  assert.ok(state.steeringWheelRad < -4.0, 'steering wheel should turn sharply right');
});
