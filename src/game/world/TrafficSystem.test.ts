import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialTrafficFleet, stepTrafficFleet } from './TrafficSystem';
import {
  LEFT_LANE_OFFSET_X,
  LEFT_SLOW_LANE_OFFSET_X,
  RIGHT_LANE_OFFSET_X,
  RIGHT_SLOW_LANE_OFFSET_X,
  TRAFFIC_INTERSECTIONS,
} from './worldZones';

test('traffic includes all 6 Bangladeshi vehicle types on left-hand lanes and clears player spawn', () => {
  const playerStart = 24;
  const fleet = createInitialTrafficFleet(playerStart);
  const kinds = new Set(fleet.map((a) => a.kind));

  for (const required of ['coach', 'truck', 'sedan', 'cng', 'motorcycle', 'rickshaw'] as const) {
    assert.ok(kinds.has(required), `expected traffic fleet to include ${required}`);
  }

  for (const agent of fleet) {
    assert.ok(
      Math.abs(agent.distanceMeters - playerStart) >= 45,
      `agent ${agent.id} spawned too close (${agent.distanceMeters}m) to player at ${playerStart}m`,
    );

    if (agent.direction === 1) {
      const expected = agent.kind === 'rickshaw' ? LEFT_SLOW_LANE_OFFSET_X : LEFT_LANE_OFFSET_X;
      assert.equal(agent.laneOffsetX, expected);
    } else {
      const expected = agent.kind === 'rickshaw' ? RIGHT_SLOW_LANE_OFFSET_X : RIGHT_LANE_OFFSET_X;
      assert.equal(agent.laneOffsetX, expected);
    }
  }
});

test('forward traffic advances along increasing route distance and oncoming decreases', () => {
  const fleet = createInitialTrafficFleet(0);
  const fwd = fleet.find((f) => f.direction === 1 && f.distanceMeters > 190)!;
  const rev = fleet.find((f) => f.direction === -1 && f.distanceMeters > 220)!;
  const d0Fwd = fwd.distanceMeters;
  const d0Rev = rev.distanceMeters;

  for (let i = 0; i < 20; i++) {
    stepTrafficFleet(fleet, 0.05, 0, LEFT_LANE_OFFSET_X, 0);
  }

  assert.ok(fwd.distanceMeters > d0Fwd, 'forward traffic should advance toward -Z');
  assert.ok(rev.distanceMeters < d0Rev, 'oncoming traffic should advance toward +Z');
});

test('traffic decelerates and brakes for red signal at signaled intersection', () => {
  const inter = TRAFFIC_INTERSECTIONS[0]; // cycle=18, offset=0 -> red starts at 0.66*18 = 11.88s
  const fleet = createInitialTrafficFleet(0);
  const testCar = fleet.find((f) => f.kind === 'sedan' && f.direction === 1)!;
  testCar.distanceMeters = inter.distanceMeters - 26;
  testCar.speedMs = 14;

  for (let i = 0; i < 45; i++) {
    stepTrafficFleet(fleet, 0.05, 0, LEFT_LANE_OFFSET_X, 13.5);
  }

  assert.ok(testCar.speedMs < 3.5, `expected sedan to brake before red light, got ${testCar.speedMs}`);
  assert.equal(testCar.braking, true);
  assert.ok(testCar.distanceMeters < inter.distanceMeters - 6);
});

test('faster vehicle initiates overtaking pass around slower rickshaw when clear', () => {
  const fleet = createInitialTrafficFleet(500);
  const rickshaw = fleet.find((f) => f.kind === 'rickshaw' && f.direction === 1)!;
  const sedan = fleet.find((f) => f.kind === 'sedan' && f.direction === 1)!;
  // Place in clear rural zone away from intersections & oncoming traffic
  rickshaw.distanceMeters = 330;
  rickshaw.laneOffsetX = LEFT_SLOW_LANE_OFFSET_X;
  sedan.distanceMeters = 314;
  sedan.laneOffsetX = LEFT_LANE_OFFSET_X;
  sedan.speedMs = 15;

  // Move oncoming vehicles well away
  for (const agent of fleet) {
    if (agent.direction === -1) agent.distanceMeters = 1800;
  }

  for (let i = 0; i < 15; i++) {
    stepTrafficFleet(fleet, 0.05, 500, LEFT_LANE_OFFSET_X, 0);
  }

  assert.ok(sedan.overtakeTimer > 0, 'sedan should engage overtaking maneuver');
  assert.ok(sedan.laneOffsetX > LEFT_LANE_OFFSET_X + 0.15, 'sedan should move toward inner passing corridor');
});
