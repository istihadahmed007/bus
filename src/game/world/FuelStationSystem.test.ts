import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialFuelStationState,
  FUEL_STATIONS,
  stepFuelStationManager,
} from './FuelStationSystem';
import { LEFT_LANE_OFFSET_X } from './worldZones';

test('fuel station refuels coach and deducts BDT only when stopped inside bay and requested', () => {
  const state = createInitialFuelStationState();
  const station = FUEL_STATIONS[0];

  // Driving fast through station -> prompt to stop, zero fuel added
  const movingRes = stepFuelStationManager(
    state,
    0.5,
    station.zDistance,
    LEFT_LANE_OFFSET_X,
    38,
    true,
    80,
    180,
    1000,
  );
  assert.equal(movingRes.inFuelZone, true);
  assert.equal(movingRes.isStoppedInFuelZone, false);
  assert.equal(movingRes.litersAdded, 0);

  // Stopped inside bay with refuel requested -> adds fuel and deducts cost
  const refuelRes = stepFuelStationManager(
    state,
    0.5,
    station.zDistance,
    LEFT_LANE_OFFSET_X,
    0,
    true,
    80,
    180,
    1000,
  );
  assert.equal(refuelRes.isStoppedInFuelZone, true);
  assert.ok(refuelRes.litersAdded > 5);
  assert.ok(refuelRes.costBdt > 0);
  assert.equal(state.isRefueling, true);
});
