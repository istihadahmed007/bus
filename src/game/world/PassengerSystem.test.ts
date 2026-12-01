import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPassengerState,
  MAX_PASSENGER_CAPACITY,
  stepPassengerManager,
} from './PassengerSystem';
import { LEFT_LANE_OFFSET_X, PASSENGER_STOPS } from './worldZones';

test('passengers board and generate fare income only when stopped inside pickup zone with doors open', () => {
  const state = createInitialPassengerState();
  const dhaka = PASSENGER_STOPS[0];

  // Moving too fast in zone -> no boarding
  const fastEv = stepPassengerManager(state, 0.5, dhaka.zDistance, LEFT_LANE_OFFSET_X, 24, true, 1);
  assert.equal(fastEv.boardedNow, 0);
  assert.equal(state.inPickupZone, true);
  assert.equal(state.isBusStoppedInZone, false);

  // Stopped in zone but doors closed -> prompt to open doors, no boarding
  const closedEv = stepPassengerManager(state, 0.5, dhaka.zDistance, LEFT_LANE_OFFSET_X, 0, false, 0);
  assert.equal(closedEv.boardedNow, 0);
  assert.equal(state.isBusStoppedInZone, true);

  // Stopped in zone with doors open -> boards waiting passengers and collects fare
  let totalBoarded = 0;
  for (let i = 0; i < 12; i++) {
    const ev = stepPassengerManager(state, 0.4, dhaka.zDistance, LEFT_LANE_OFFSET_X, 0, true, 1);
    totalBoarded += ev.boardedNow;
  }
  assert.equal(totalBoarded, dhaka.waitingCount);
  assert.equal(state.onboardCount, dhaka.waitingCount);
  assert.equal(state.fareIncomeBdt, dhaka.waitingCount * dhaka.farePerPassenger);
  assert.equal(state.hasBoardedAtDeparture, true);
});

test('passengers alight at intermediate stop before new waiting passengers board', () => {
  const state = createInitialPassengerState();
  state.onboardCount = 10;
  state.totalServedCount = 10;
  state.hasBoardedAtDeparture = true;

  const kanchpur = PASSENGER_STOPS[1];
  let alighted = 0;
  let boarded = 0;
  for (let i = 0; i < 25; i++) {
    const ev = stepPassengerManager(state, 0.4, kanchpur.zDistance, LEFT_LANE_OFFSET_X, 0, true, 1);
    alighted += ev.alightedNow;
    boarded += ev.boardedNow;
  }

  assert.ok(alighted >= 3, 'some passengers should alight at Kanchpur Mor');
  assert.equal(boarded, kanchpur.waitingCount);
  assert.ok(state.onboardCount <= MAX_PASSENGER_CAPACITY);
});

test('route journey completes when passengers board at departure and fully alight at destination', () => {
  const state = createInitialPassengerState(PASSENGER_STOPS, {
    activeStopIds: ['dhaka_terminal', 'kanchpur'],
    departureStopId: 'dhaka_terminal',
    destinationStopId: 'kanchpur',
    fareMultiplier: 1.0,
    maxCapacity: 40,
  });

  const dep = PASSENGER_STOPS[0];
  const dest = PASSENGER_STOPS[1];

  // Board at departure
  for (let i = 0; i < 15; i++) {
    stepPassengerManager(state, 0.4, dep.zDistance, LEFT_LANE_OFFSET_X, 0, true, 1);
  }
  assert.equal(state.hasBoardedAtDeparture, true);
  assert.ok(state.onboardCount > 0);

  // Unload at destination
  let completed = false;
  for (let i = 0; i < 20; i++) {
    const ev = stepPassengerManager(state, 0.4, dest.zDistance, LEFT_LANE_OFFSET_X, 0, true, 1);
    if (ev.routeCompletedNow) completed = true;
  }

  assert.equal(completed, true);
  assert.equal(state.journeyStage, 'completed');
  assert.equal(state.onboardCount, 0);
});
