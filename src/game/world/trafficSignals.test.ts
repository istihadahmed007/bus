import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateIntersectionSignal, getUpcomingSignalForDistance } from './trafficSignals';
import { TRAFFIC_INTERSECTIONS } from './worldZones';

test('intersection signals cycle sequentially through green, amber, and red', () => {
  const inter = TRAFFIC_INTERSECTIONS[0]; // 18s cycle, phaseOffset 0
  assert.equal(evaluateIntersectionSignal(inter, 1).color, 'green');
  assert.equal(evaluateIntersectionSignal(inter, inter.cycleSeconds * 0.58).color, 'amber');
  const redState = evaluateIntersectionSignal(inter, inter.cycleSeconds * 0.8);
  assert.equal(redState.color, 'red');
  assert.equal(redState.crossTrafficActive, true);
});

test('upcoming signal lookup returns nearest junction ahead within 95m', () => {
  const firstInter = TRAFFIC_INTERSECTIONS[0];
  const far = getUpcomingSignalForDistance(0, 0);
  assert.equal(far, null);

  const near = getUpcomingSignalForDistance(firstInter.distanceMeters - 45, 0);
  assert.ok(near !== null);
  assert.equal(near.id, firstInter.id);
  assert.ok(near.distanceMeters > 0 && near.distanceMeters <= 45);
});
