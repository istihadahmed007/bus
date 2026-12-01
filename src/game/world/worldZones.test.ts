import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANAL_CROSSINGS,
  LEFT_LANE_OFFSET_X,
  POND_LOCATIONS,
  RIGHT_LANE_OFFSET_X,
  ROAD_ZONES,
  getZoneAtDistance,
  isWaterChannelAtDistance,
} from './worldZones';

test('road zones cover the full route continuously without gaps', () => {
  for (let i = 0; i < ROAD_ZONES.length - 1; i++) {
    assert.equal(ROAD_ZONES[i].endMeters, ROAD_ZONES[i + 1].startMeters);
  }
  assert.equal(getZoneAtDistance(20).biome, 'urban');
  assert.equal(getZoneAtDistance(340).biome, 'rural');
  assert.equal(getZoneAtDistance(520).biome, 'market');
  assert.equal(getZoneAtDistance(760).biome, 'village');
  assert.equal(getZoneAtDistance(980).biome, 'bridge');
});

test('water channels identify both Meghna River and canal culvert crossings', () => {
  assert.equal(isWaterChannelAtDistance(980), true);
  assert.equal(isWaterChannelAtDistance(CANAL_CROSSINGS[0].centerMeters), true);
  assert.equal(isWaterChannelAtDistance(CANAL_CROSSINGS[1].centerMeters), true);
  assert.equal(isWaterChannelAtDistance(120), false);
});

test('left-hand traffic lane convention places forward on -X and oncoming on +X', () => {
  assert.ok(LEFT_LANE_OFFSET_X < 0);
  assert.ok(RIGHT_LANE_OFFSET_X > 0);
  assert.ok(POND_LOCATIONS.every((p) => !isWaterChannelAtDistance(p.centerMeters)));
});
