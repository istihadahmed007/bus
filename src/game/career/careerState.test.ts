import test from 'node:test';
import assert from 'node:assert/strict';
import { CAREER_BUSES, CAREER_ROUTES, getBusSpecById } from './careerCatalog';
import {
  buyBus,
  CAREER_STORAGE_KEY,
  completeCareerTrip,
  computeBusEffectiveStats,
  computeImpactDamage,
  createDefaultCareerProfile,
  getLevelProgress,
  loadCareerProfile,
  refillBusFuel,
  repairBus,
  saveCareerProfile,
  selectBus,
  selectRoute,
  stepFuelConsumption,
  upgradeBusPart,
  type StorageLike,
} from './careerState';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('career profile starts at level 1 with starter bus and persists round-trip in storage', () => {
  const storage = createMemoryStorage();
  const initial = createDefaultCareerProfile();
  assert.equal(initial.selectedBusId, CAREER_BUSES[0].id);
  assert.equal(initial.selectedRouteId, CAREER_ROUTES[0].id);
  assert.equal(getLevelProgress(initial.xp).level, 1);

  const modified = upgradeBusPart(initial, 'bangla_express', 'brakes');
  assert.ok(modified.moneyBdt < initial.moneyBdt);
  assert.equal(modified.ownedBuses.bangla_express.brakeLevel, 2);

  saveCareerProfile(modified, storage);
  assert.ok(storage.getItem(CAREER_STORAGE_KEY));

  const restored = loadCareerProfile(storage);
  assert.equal(restored.moneyBdt, modified.moneyBdt);
  assert.equal(restored.ownedBuses.bangla_express.brakeLevel, 2);
});

test('buying a bus, upgrading parts, repairing damage, and refilling fuel deduct money and update specs', () => {
  let profile = createDefaultCareerProfile();
  profile = { ...profile, moneyBdt: 8000, xp: 350 };

  // Locked level-3 bus cannot be bought at level 2
  const afterLockedAttempt = buyBus(profile, 'royal_scania');
  assert.equal(afterLockedAttempt.ownedBuses.royal_scania, undefined);

  // Level-1 Padma Classic can be purchased and automatically selected
  profile = buyBus(profile, 'padma_classic');
  assert.ok(profile.ownedBuses.padma_classic);
  assert.equal(profile.selectedBusId, 'padma_classic');
  assert.equal(profile.moneyBdt, 8000 - getBusSpecById('padma_classic').priceBdt);

  // Upgrade engine + fuel tank increases effective multipliers
  const beforeStats = computeBusEffectiveStats(
    getBusSpecById('padma_classic'),
    profile.ownedBuses.padma_classic,
  );
  profile = upgradeBusPart(profile, 'padma_classic', 'engine');
  profile = upgradeBusPart(profile, 'padma_classic', 'fuel');
  const afterStats = computeBusEffectiveStats(
    getBusSpecById('padma_classic'),
    profile.ownedBuses.padma_classic,
  );
  assert.ok(afterStats.powerMultiplier > beforeStats.powerMultiplier);
  assert.ok(afterStats.maxFuelLiters > beforeStats.maxFuelLiters);

  // Simulate damage and low fuel, then repair & refill
  profile = {
    ...profile,
    ownedBuses: {
      ...profile.ownedBuses,
      padma_classic: {
        ...profile.ownedBuses.padma_classic,
        conditionPct: 60,
        fuelLiters: 50,
      },
    },
  };
  profile = repairBus(profile, 'padma_classic');
  assert.equal(profile.ownedBuses.padma_classic.conditionPct, 100);
  profile = refillBusFuel(profile, 'padma_classic');
  assert.equal(profile.ownedBuses.padma_classic.fuelLiters, afterStats.maxFuelLiters);

  // Can switch back to starter bus
  profile = selectBus(profile, 'bangla_express');
  assert.equal(profile.selectedBusId, 'bangla_express');
});

test('completing a career trip awards fares, mission bonus, XP, and unlocks higher routes', () => {
  let profile = createDefaultCareerProfile();
  // Level 2 route should be locked at XP=0
  const lockedRoute = selectRoute(profile, 'dhaka_comilla');
  assert.equal(lockedRoute.selectedRouteId, 'dhaka_kanchpur');

  const result = completeCareerTrip(profile, {
    routeId: 'dhaka_kanchpur',
    busId: 'bangla_express',
    fareIncomeBdt: 960,
    passengersServed: 14,
    distanceMeters: 520,
    remainingFuelLiters: 155,
    remainingConditionPct: 92,
  });

  profile = result.profile;
  assert.ok(result.totalPayoutBdt > 960);
  assert.equal(result.leveledUp, true);
  assert.equal(result.newLevel, 2);
  assert.equal(profile.stats.tripsCompleted, 1);
  assert.equal(profile.stats.totalPassengersServed, 14);

  // Now Dhaka -> Comilla (Unlock Lvl 2) can be selected
  const unlocked = selectRoute(profile, 'dhaka_comilla');
  assert.equal(unlocked.selectedRouteId, 'dhaka_comilla');
});

test('fuel consumption and collision impact damage scale cleanly with upgrades', () => {
  const afterBurnBase = stepFuelConsumption(100, 10, 1, 0.8, 1.0);
  const afterBurnEco = stepFuelConsumption(100, 10, 1, 0.8, 1.3);
  assert.ok(afterBurnBase < 100);
  assert.ok(afterBurnEco > afterBurnBase);
  assert.equal(stepFuelConsumption(0, 10, 1, 0.8, 1), 0);

  const minorBump = computeImpactDamage(0.1, 1.0);
  const heavyCrash = computeImpactDamage(0.8, 1.0);
  const armoredCrash = computeImpactDamage(0.8, 1.35);
  assert.equal(minorBump, 0);
  assert.ok(heavyCrash > 5);
  assert.ok(armoredCrash < heavyCrash);
});
