import {
  CAREER_BUSES,
  CAREER_ROUTES,
  FUEL_PRICE_PER_LITER_BDT,
  getBusSpecById,
  getRouteSpecById,
  MAX_UPGRADE_LEVEL,
  REPAIR_COST_PER_PCT_BDT,
  type CareerBusSpec,
} from './careerCatalog';

export const CAREER_STORAGE_KEY = 'bsb_career_save_v1';

export type UpgradePart = 'engine' | 'brakes' | 'fuel';

export interface OwnedBusState {
  busId: string;
  engineLevel: number; // 1..3
  brakeLevel: number; // 1..3
  fuelLevel: number; // 1..3
  conditionPct: number; // 0..100
  fuelLiters: number;
}

export interface CareerStats {
  tripsCompleted: number;
  totalPassengersServed: number;
  totalDistanceKm: number;
  totalEarningsBdt: number;
}

export interface CareerProfile {
  version: 1;
  moneyBdt: number;
  xp: number;
  selectedBusId: string;
  selectedRouteId: string;
  ownedBuses: Record<string, OwnedBusState>;
  stats: CareerStats;
}

export interface LevelProgress {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressRatio: number;
}

export interface BusEffectiveStats {
  seatCapacity: number;
  maxFuelLiters: number;
  powerMultiplier: number;
  brakeMultiplier: number;
  fuelEfficiencyMult: number;
  armorMult: number;
  fareBonusMult: number;
}

export interface TripCompletionInput {
  routeId: string;
  busId: string;
  fareIncomeBdt: number;
  passengersServed: number;
  distanceMeters: number;
  remainingFuelLiters: number;
  remainingConditionPct: number;
}

export interface TripCompletionResult {
  profile: CareerProfile;
  missionRewardBdt: number;
  fareIncomeBdt: number;
  totalPayoutBdt: number;
  xpEarned: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function xpRequiredForLevel(level: number): number {
  const safeLvl = Math.max(1, Math.floor(level));
  return 250 + (safeLvl - 1) * 180;
}

export function getLevelProgress(totalXp: number): LevelProgress {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let needed = xpRequiredForLevel(level);
  while (remaining >= needed && level < 50) {
    remaining -= needed;
    level += 1;
    needed = xpRequiredForLevel(level);
  }
  return {
    level,
    xpIntoLevel: remaining,
    xpForNextLevel: needed,
    progressRatio: Math.min(1, Math.max(0, remaining / Math.max(1, needed))),
  };
}

export function createOwnedBusState(busSpec: CareerBusSpec): OwnedBusState {
  return {
    busId: busSpec.id,
    engineLevel: 1,
    brakeLevel: 1,
    fuelLevel: 1,
    conditionPct: 100,
    fuelLiters: busSpec.fuelCapacityLiters,
  };
}

export function createDefaultCareerProfile(): CareerProfile {
  const starter = CAREER_BUSES[0];
  return {
    version: 1,
    moneyBdt: 1500,
    xp: 0,
    selectedBusId: starter.id,
    selectedRouteId: CAREER_ROUTES[0].id,
    ownedBuses: {
      [starter.id]: createOwnedBusState(starter),
    },
    stats: {
      tripsCompleted: 0,
      totalPassengersServed: 0,
      totalDistanceKm: 0,
      totalEarningsBdt: 0,
    },
  };
}

export function computeBusEffectiveStats(
  busSpec: CareerBusSpec,
  owned: OwnedBusState,
): BusEffectiveStats {
  const engBonus = 1 + (Math.max(1, owned.engineLevel) - 1) * 0.14;
  const brkBonus = 1 + (Math.max(1, owned.brakeLevel) - 1) * 0.16;
  const fuelCapBonus = 1 + (Math.max(1, owned.fuelLevel) - 1) * 0.2;
  const fuelEcoBonus = 1 + (Math.max(1, owned.fuelLevel) - 1) * 0.12;

  return {
    seatCapacity: busSpec.seatCapacity,
    maxFuelLiters: Math.round(busSpec.fuelCapacityLiters * fuelCapBonus),
    powerMultiplier: busSpec.basePowerMult * engBonus,
    brakeMultiplier: busSpec.baseBrakeMult * brkBonus,
    fuelEfficiencyMult: busSpec.fuelEfficiencyMult * fuelEcoBonus,
    armorMult: busSpec.armorMult,
    fareBonusMult: busSpec.fareBonusMult,
  };
}

export function getUpgradeCost(busSpec: CareerBusSpec, part: UpgradePart, currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return 0;
  const baseByPart: Record<UpgradePart, number> = {
    engine: 850,
    brakes: 650,
    fuel: 700,
  };
  const tierFactor = currentLevel === 1 ? 1 : 1.75;
  const busFactor = 1 + busSpec.unlockLevel * 0.2;
  return Math.round((baseByPart[part] * tierFactor * busFactor) / 10) * 10;
}

export function getRepairCost(owned: OwnedBusState): number {
  const missing = Math.max(0, 100 - owned.conditionPct);
  if (missing <= 0.2) return 0;
  return Math.max(20, Math.round(missing * REPAIR_COST_PER_PCT_BDT));
}

export function getRefillCost(busSpec: CareerBusSpec, owned: OwnedBusState): number {
  const stats = computeBusEffectiveStats(busSpec, owned);
  const missingLiters = Math.max(0, stats.maxFuelLiters - owned.fuelLiters);
  if (missingLiters <= 0.5) return 0;
  return Math.max(15, Math.round(missingLiters * FUEL_PRICE_PER_LITER_BDT));
}

export function selectBus(profile: CareerProfile, busId: string): CareerProfile {
  if (!profile.ownedBuses[busId]) return profile;
  if (profile.selectedBusId === busId) return profile;
  return {
    ...profile,
    selectedBusId: busId,
  };
}

export function selectRoute(profile: CareerProfile, routeId: string): CareerProfile {
  const route = getRouteSpecById(routeId);
  const { level } = getLevelProgress(profile.xp);
  if (level < route.unlockLevel) return profile;
  if (profile.selectedRouteId === route.id) return profile;
  return {
    ...profile,
    selectedRouteId: route.id,
  };
}

export function buyBus(profile: CareerProfile, busId: string): CareerProfile {
  if (profile.ownedBuses[busId]) return selectBus(profile, busId);
  const spec = getBusSpecById(busId);
  const { level } = getLevelProgress(profile.xp);
  if (level < spec.unlockLevel) return profile;
  if (profile.moneyBdt < spec.priceBdt) return profile;

  return {
    ...profile,
    moneyBdt: profile.moneyBdt - spec.priceBdt,
    selectedBusId: spec.id,
    ownedBuses: {
      ...profile.ownedBuses,
      [spec.id]: createOwnedBusState(spec),
    },
  };
}

export function upgradeBusPart(
  profile: CareerProfile,
  busId: string,
  part: UpgradePart,
): CareerProfile {
  const owned = profile.ownedBuses[busId];
  if (!owned) return profile;
  const spec = getBusSpecById(busId);

  const curLevel =
    part === 'engine'
      ? owned.engineLevel
      : part === 'brakes'
        ? owned.brakeLevel
        : owned.fuelLevel;

  if (curLevel >= MAX_UPGRADE_LEVEL) return profile;
  const cost = getUpgradeCost(spec, part, curLevel);
  if (profile.moneyBdt < cost) return profile;

  const updatedOwned: OwnedBusState = {
    ...owned,
    engineLevel: part === 'engine' ? owned.engineLevel + 1 : owned.engineLevel,
    brakeLevel: part === 'brakes' ? owned.brakeLevel + 1 : owned.brakeLevel,
    fuelLevel: part === 'fuel' ? owned.fuelLevel + 1 : owned.fuelLevel,
  };

  if (part === 'fuel') {
    const newStats = computeBusEffectiveStats(spec, updatedOwned);
    updatedOwned.fuelLiters = Math.min(newStats.maxFuelLiters, updatedOwned.fuelLiters + 35);
  }

  return {
    ...profile,
    moneyBdt: profile.moneyBdt - cost,
    ownedBuses: {
      ...profile.ownedBuses,
      [busId]: updatedOwned,
    },
  };
}

export function repairBus(profile: CareerProfile, busId: string): CareerProfile {
  const owned = profile.ownedBuses[busId];
  if (!owned) return profile;
  const cost = getRepairCost(owned);
  if (cost <= 0 || profile.moneyBdt < cost) return profile;

  return {
    ...profile,
    moneyBdt: profile.moneyBdt - cost,
    ownedBuses: {
      ...profile.ownedBuses,
      [busId]: {
        ...owned,
        conditionPct: 100,
      },
    },
  };
}

export function refillBusFuel(profile: CareerProfile, busId: string): CareerProfile {
  const owned = profile.ownedBuses[busId];
  if (!owned) return profile;
  const spec = getBusSpecById(busId);
  const stats = computeBusEffectiveStats(spec, owned);
  const missingLiters = Math.max(0, stats.maxFuelLiters - owned.fuelLiters);
  if (missingLiters <= 0.5) return profile;

  const fullCost = getRefillCost(spec, owned);
  if (profile.moneyBdt >= fullCost) {
    return {
      ...profile,
      moneyBdt: profile.moneyBdt - fullCost,
      ownedBuses: {
        ...profile.ownedBuses,
        [busId]: {
          ...owned,
          fuelLiters: stats.maxFuelLiters,
        },
      },
    };
  }

  const affordableLiters = Math.floor(profile.moneyBdt / FUEL_PRICE_PER_LITER_BDT);
  if (affordableLiters <= 0) return profile;
  const partialCost = affordableLiters * FUEL_PRICE_PER_LITER_BDT;
  return {
    ...profile,
    moneyBdt: Math.max(0, profile.moneyBdt - partialCost),
    ownedBuses: {
      ...profile.ownedBuses,
      [busId]: {
        ...owned,
        fuelLiters: Math.min(stats.maxFuelLiters, owned.fuelLiters + affordableLiters),
      },
    },
  };
}

export function updateOwnedBusVitals(
  profile: CareerProfile,
  busId: string,
  fuelLiters: number,
  conditionPct: number,
  moneyDeltaBdt = 0,
): CareerProfile {
  const owned = profile.ownedBuses[busId];
  if (!owned) return profile;
  const spec = getBusSpecById(busId);
  const stats = computeBusEffectiveStats(spec, owned);
  return {
    ...profile,
    moneyBdt: Math.max(0, Math.round(profile.moneyBdt + moneyDeltaBdt)),
    ownedBuses: {
      ...profile.ownedBuses,
      [busId]: {
        ...owned,
        fuelLiters: Math.max(0, Math.min(stats.maxFuelLiters, fuelLiters)),
        conditionPct: Math.max(0, Math.min(100, conditionPct)),
      },
    },
  };
}

export function completeCareerTrip(
  profile: CareerProfile,
  input: TripCompletionInput,
): TripCompletionResult {
  const route = getRouteSpecById(input.routeId);
  const spec = getBusSpecById(input.busId);
  const owned = profile.ownedBuses[spec.id] ?? createOwnedBusState(spec);
  const stats = computeBusEffectiveStats(spec, owned);

  const prevLevel = getLevelProgress(profile.xp).level;
  const conditionBonus = input.remainingConditionPct >= 85 ? Math.round(route.missionRewardBdt * 0.1) : 0;
  const missionRewardBdt = route.missionRewardBdt + conditionBonus;
  const fareIncomeBdt = Math.max(0, Math.round(input.fareIncomeBdt));
  const totalPayoutBdt = missionRewardBdt + fareIncomeBdt;
  const xpEarned = route.xpReward + Math.min(120, input.passengersServed * 8);
  const nextXp = profile.xp + xpEarned;
  const newLevel = getLevelProgress(nextXp).level;

  const updatedProfile: CareerProfile = {
    ...profile,
    moneyBdt: profile.moneyBdt + totalPayoutBdt,
    xp: nextXp,
    ownedBuses: {
      ...profile.ownedBuses,
      [spec.id]: {
        ...owned,
        fuelLiters: Math.max(0, Math.min(stats.maxFuelLiters, input.remainingFuelLiters)),
        conditionPct: Math.max(0, Math.min(100, input.remainingConditionPct)),
      },
    },
    stats: {
      tripsCompleted: profile.stats.tripsCompleted + 1,
      totalPassengersServed: profile.stats.totalPassengersServed + input.passengersServed,
      totalDistanceKm: Number((profile.stats.totalDistanceKm + input.distanceMeters / 1000).toFixed(2)),
      totalEarningsBdt: profile.stats.totalEarningsBdt + totalPayoutBdt,
    },
  };

  return {
    profile: updatedProfile,
    missionRewardBdt,
    fareIncomeBdt,
    totalPayoutBdt,
    xpEarned,
    previousLevel: prevLevel,
    newLevel,
    leveledUp: newLevel > prevLevel,
  };
}

/**
 * Diesel fuel consumption step (liters burned per second based on throttle, RPM & tank efficiency).
 */
export function stepFuelConsumption(
  currentFuelLiters: number,
  dt: number,
  throttle: number,
  rpmRatio: number,
  fuelEfficiencyMult: number,
): number {
  if (currentFuelLiters <= 0) return 0;
  // Idle ~0.045 L/s, full-load highway climb ~0.48 L/s (noticeable gauge sweep over 500m-2km corridor)
  const loadFactor = 0.045 + Math.max(0, throttle) * 0.28 + Math.max(0, rpmRatio - 0.18) * 0.22;
  const burn = (loadFactor / Math.max(0.5, fuelEfficiencyMult)) * Math.max(0, dt);
  return Math.max(0, currentFuelLiters - burn);
}

/**
 * Computes structural bus condition damage (%) from a collision impulse (0..1+).
 */
export function computeImpactDamage(impactIntensity: number, armorMult: number): number {
  if (impactIntensity <= 0.16) return 0;
  const rawPct = (impactIntensity - 0.16) * 26;
  return Math.min(35, rawPct / Math.max(0.6, armorMult));
}

export function loadCareerProfile(storage?: StorageLike | null): CareerProfile {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  const fallback = createDefaultCareerProfile();
  if (!target) return fallback;

  try {
    const raw = target.getItem(CAREER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CareerProfile>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const xp = typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0;
    const moneyBdt =
      typeof parsed.moneyBdt === 'number' && Number.isFinite(parsed.moneyBdt)
        ? Math.max(0, Math.round(parsed.moneyBdt))
        : fallback.moneyBdt;

    const ownedBuses: Record<string, OwnedBusState> = { ...fallback.ownedBuses };
    if (parsed.ownedBuses && typeof parsed.ownedBuses === 'object') {
      for (const bus of CAREER_BUSES) {
        const saved = parsed.ownedBuses[bus.id];
        if (saved && typeof saved === 'object') {
          const eng = clampInt(saved.engineLevel, 1, MAX_UPGRADE_LEVEL, 1);
          const brk = clampInt(saved.brakeLevel, 1, MAX_UPGRADE_LEVEL, 1);
          const fuelLvl = clampInt(saved.fuelLevel, 1, MAX_UPGRADE_LEVEL, 1);
          const baseOwned: OwnedBusState = {
            busId: bus.id,
            engineLevel: eng,
            brakeLevel: brk,
            fuelLevel: fuelLvl,
            conditionPct:
              typeof saved.conditionPct === 'number' && Number.isFinite(saved.conditionPct)
                ? Math.max(0, Math.min(100, saved.conditionPct))
                : 100,
            fuelLiters: 0,
          };
          const maxLiters = computeBusEffectiveStats(bus, baseOwned).maxFuelLiters;
          baseOwned.fuelLiters =
            typeof saved.fuelLiters === 'number' && Number.isFinite(saved.fuelLiters)
              ? Math.max(0, Math.min(maxLiters, saved.fuelLiters))
              : maxLiters;
          ownedBuses[bus.id] = baseOwned;
        }
      }
    }

    const selectedBusId =
      typeof parsed.selectedBusId === 'string' && ownedBuses[parsed.selectedBusId]
        ? parsed.selectedBusId
        : fallback.selectedBusId;

    const { level } = getLevelProgress(xp);
    const candidateRoute =
      typeof parsed.selectedRouteId === 'string' ? getRouteSpecById(parsed.selectedRouteId) : CAREER_ROUTES[0];
    const selectedRouteId = level >= candidateRoute.unlockLevel ? candidateRoute.id : CAREER_ROUTES[0].id;

    const stats: CareerStats = {
      tripsCompleted: clampNonNegInt(parsed.stats?.tripsCompleted),
      totalPassengersServed: clampNonNegInt(parsed.stats?.totalPassengersServed),
      totalDistanceKm:
        typeof parsed.stats?.totalDistanceKm === 'number' && Number.isFinite(parsed.stats.totalDistanceKm)
          ? Math.max(0, parsed.stats.totalDistanceKm)
          : 0,
      totalEarningsBdt: clampNonNegInt(parsed.stats?.totalEarningsBdt),
    };

    return {
      version: 1,
      moneyBdt,
      xp,
      selectedBusId,
      selectedRouteId,
      ownedBuses,
      stats,
    };
  } catch {
    return fallback;
  }
}

export function saveCareerProfile(profile: CareerProfile, storage?: StorageLike | null): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(CAREER_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function clampNonNegInt(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.round(val));
}
