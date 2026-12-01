import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createInitialAtmosphereState,
  cycleTimePreset,
  cycleWeatherMode,
  evaluateAtmosphere,
  stepAtmosphereState,
} from './atmosphereMath';

describe('atmosphereMath', () => {
  it('computes bright daylight, low fog, and high sun elevation at noon', () => {
    const state = createInitialAtmosphereState('day', 'clear');
    const atmos = evaluateAtmosphere(state);

    assert.equal(atmos.phaseName, 'Day');
    assert.ok(atmos.sunElevationDeg > 50, `Expected high sun, got ${atmos.sunElevationDeg}`);
    assert.equal(atmos.isMoonDirectional, false);
    assert.ok(atmos.nightFactor < 0.05);
    assert.ok(atmos.dirLightIntensity > 2.1);
    assert.ok(atmos.fogDensity < 0.0022);
    assert.ok(atmos.shadowCasterElevationDeg >= 12.5);
  });

  it('produces warm twilight and golden hour glow during dawn and sunset', () => {
    const dawn = evaluateAtmosphere(createInitialAtmosphereState('dawn', 'clear'));
    const sunset = evaluateAtmosphere(createInitialAtmosphereState('sunset', 'clear'));

    assert.equal(dawn.phaseName, 'Dawn');
    assert.equal(sunset.phaseName, 'Sunset');
    assert.ok(dawn.twilightFactor > 0.55);
    assert.ok(sunset.twilightFactor > 0.55);
    assert.ok(sunset.skyTurbidity > 6.5);
    assert.ok(sunset.headlightBeamFactor > 0.35);
  });

  it('switches directional shadow caster cleanly to moon at night and enables street/headlight glow', () => {
    const state = createInitialAtmosphereState('night', 'clear');
    const atmos = evaluateAtmosphere(state);

    assert.equal(atmos.phaseName, 'Night');
    assert.equal(atmos.isMoonDirectional, true);
    assert.ok(atmos.nightFactor > 0.95);
    assert.ok(atmos.shadowCasterElevationDeg >= 22);
    assert.ok(atmos.streetNightGlow > 0.9);
    assert.ok(atmos.headlightBeamFactor > 0.95);
    assert.ok(atmos.dashboardBacklight > 0.95);
  });

  it('builds road wetness and thicker monsoon fog during rain, then dries in clear sun', () => {
    const state = createInitialAtmosphereState('day', 'monsoon');
    state.wetnessRatio = 0;

    for (let i = 0; i < 40; i++) {
      stepAtmosphereState(state, 0.1);
    }
    const wetAtmos = evaluateAtmosphere(state);
    assert.ok(state.wetnessRatio > 0.9, `Expected soaked road, got ${state.wetnessRatio}`);
    assert.ok(wetAtmos.rainIntensity === 1.0);
    assert.ok(wetAtmos.fogDensity > 0.0042);
    assert.ok(wetAtmos.windStrength > 0.85);

    // Switch back to clear sun and verify gradual evaporation
    state.weatherMode = 'clear';
    const beforeDry = state.wetnessRatio;
    for (let i = 0; i < 60; i++) {
      stepAtmosphereState(state, 0.1);
    }
    assert.ok(state.wetnessRatio < beforeDry - 0.3);
  });

  it('advances time continuously in auto mode and cycles presets cleanly', () => {
    const state = createInitialAtmosphereState('auto', 'clear', 23.95);
    for (let i = 0; i < 6; i++) {
      stepAtmosphereState(state, 0.1);
    }
    assert.ok(state.timeOfDayHours >= 0 && state.timeOfDayHours < 1.0);

    assert.equal(cycleTimePreset('auto'), 'dawn');
    assert.equal(cycleTimePreset('night'), 'auto');
    assert.equal(cycleWeatherMode('clear'), 'rain');
    assert.equal(cycleWeatherMode('monsoon'), 'clear');
  });
});
