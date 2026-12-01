import type { Gear, RouteStop } from './types';

export const HIGHWAY_LENGTH_METERS = 2400;
export const ROUTE_FINISH_METERS = 2200;
export const ROAD_WIDTH_METERS = 10.4; // Standard Bangladesh 2-lane highway (~3.65m x 2 + paved edges)
export const SHOULDER_WIDTH_METERS = 2.8;

export const ROUTE_STOPS: RouteStop[] = [
  { id: 'kanchpur', name: 'Kanchpur Mor', banglaLabel: 'কাঁচপুর মোড়', zDistance: 520 },
  { id: 'meghna', name: 'Meghna Ghat', banglaLabel: 'মেঘনা ঘাট', zDistance: 1100 },
  { id: 'comilla', name: 'Comilla Bypass', banglaLabel: 'কুমিল্লা বাইপাস', zDistance: 1680 },
  { id: 'terminal', name: 'Chattogram Terminal', banglaLabel: 'চট্টগ্রাম টার্মিনাল', zDistance: ROUTE_FINISH_METERS },
];

export interface DrivetrainInput {
  forwardSpeedMs: number; // positive = forward, negative = reverse
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  currentGear: Gear;
  powerMultiplier?: number;
  brakeMultiplier?: number;
  fuelEmpty?: boolean;
  conditionRatio?: number;
}

export interface DrivetrainOutput {
  gear: Gear;
  engineForce: number; // positive pushes forward, negative pushes reverse
  brakeForce: number;
  rpmRatio: number; // 0..1
  reversing: boolean;
  braking: boolean;
}

// Forward gear speed thresholds in km/h (with hysteresis band)
const GEAR_MAX_KMH: Record<'1' | '2' | '3' | '4' | '5' | '6', number> = {
  '1': 20,
  '2': 38,
  '3': 58,
  '4': 78,
  '5': 96,
  '6': 114,
};

const GEAR_MIN_KMH: Record<'1' | '2' | '3' | '4' | '5' | '6', number> = {
  '1': 0,
  '2': 14,
  '3': 31,
  '4': 50,
  '5': 69,
  '6': 87,
};

const GEAR_TORQUE_MULTIPLIER: Record<'1' | '2' | '3' | '4' | '5' | '6', number> = {
  '1': 1.25,
  '2': 1.05,
  '3': 0.88,
  '4': 0.72,
  '5': 0.58,
  '6': 0.46,
};

const BASE_ENGINE_FORCE = 42000; // Tuned for punchy ~11,500 kg intercity turbo-diesel coach
const REVERSE_ENGINE_FORCE = 26000;
const MAX_REVERSE_KMH = 28;
const MAX_FORWARD_KMH = 112;
const SERVICE_BRAKE_FORCE = 920;
const HANDBRAKE_FORCE = 1650;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function msToKmh(ms: number): number {
  return ms * 3.6;
}

/**
 * Pure drivetrain & automatic gearbox calculation for a heavy intercity coach.
 * - Holding S/Down while moving forward brakes smoothly.
 * - Holding S/Down while stopped or slow (< 2.5 km/h) engages Reverse ('R').
 * - Holding W/Up while reversing brakes first, then engages Gear '1'.
 */
export function computeDrivetrain(input: DrivetrainInput): DrivetrainOutput {
  const speedKmh = msToKmh(input.forwardSpeedMs);
  const absSpeedKmh = Math.abs(speedKmh);
  const throttle = clamp(input.throttle, 0, 1);
  const brake = clamp(input.brake, 0, 1);

  let gear: Gear = input.currentGear;
  let engineForce = 0;
  let brakeForce = 0;
  let reversing = false;
  let braking = false;

  const powerMult = Math.max(0.25, input.powerMultiplier ?? 1);
  const brakeMult = Math.max(0.5, input.brakeMultiplier ?? 1);
  const condRatio = clamp(input.conditionRatio ?? 1, 0, 1);
  const damagePowerScale = condRatio < 0.35 ? 0.45 + (condRatio / 0.35) * 0.55 : 1;
  const effectivePowerMult = input.fuelEmpty ? 0 : powerMult * damagePowerScale;
  const maxForwardSpeedKmh = MAX_FORWARD_KMH * (0.94 + Math.min(0.18, (powerMult - 1) * 0.45));

  if (input.handbrake) {
    brakeForce = HANDBRAKE_FORCE * brakeMult;
    braking = true;
    if (absSpeedKmh < 1.2 && throttle === 0 && brake === 0) {
      gear = 'N';
    }
  } else if (brake > 0.05) {
    if (speedKmh > 2.2) {
      // Moving forward -> apply service brakes
      brakeForce = brake * SERVICE_BRAKE_FORCE * brakeMult;
      braking = true;
      gear = selectForwardGear(speedKmh, gear);
    } else {
      // Stopped or already moving backward -> engage Reverse
      gear = 'R';
      reversing = true;
      if (speedKmh > -MAX_REVERSE_KMH) {
        const speedFactor = 1 - clamp(-speedKmh / MAX_REVERSE_KMH, 0, 1) * 0.65;
        engineForce = -brake * REVERSE_ENGINE_FORCE * speedFactor * effectivePowerMult;
      }
    }
  } else if (throttle > 0.05) {
    if (speedKmh < -2.2) {
      // Moving backward -> brake to stop before shifting to 1st
      brakeForce = throttle * SERVICE_BRAKE_FORCE * brakeMult;
      braking = true;
      gear = 'R';
      reversing = true;
    } else {
      gear = selectForwardGear(Math.max(0, speedKmh), gear);
      if (gear === 'N' || gear === 'R') {
        gear = '1';
      }
      if (speedKmh < maxForwardSpeedKmh) {
        const mult = GEAR_TORQUE_MULTIPLIER[gear];
        const topSpeedRollOff =
          1 - clamp((speedKmh - 88) / Math.max(12, maxForwardSpeedKmh - 88), 0, 1) * 0.75;
        engineForce = throttle * BASE_ENGINE_FORCE * mult * topSpeedRollOff * effectivePowerMult;
      }
    }
  } else {
    // Coasting
    if (absSpeedKmh < 1.2) {
      gear = 'N';
    } else if (speedKmh < -1.2) {
      gear = 'R';
      reversing = true;
    } else {
      gear = selectForwardGear(speedKmh, gear);
    }
  }

  // Compute realistic diesel engine RPM ratio (idle ~0.18, redline 1.0, 0 when fuel empty)
  let rpmRatio = input.fuelEmpty ? 0.04 : 0.18;
  if (!input.fuelEmpty) {
    if (gear === 'N') {
      rpmRatio = 0.18 + throttle * 0.35;
    } else if (gear === 'R') {
      rpmRatio = clamp(0.22 + (absSpeedKmh / MAX_REVERSE_KMH) * 0.65 + brake * 0.12, 0.18, 0.98);
    } else {
      const low = GEAR_MIN_KMH[gear];
      const high = GEAR_MAX_KMH[gear];
      const span = Math.max(1, high - low);
      const inGearProgress = clamp((absSpeedKmh - low * 0.65) / span, 0, 1);
      rpmRatio = clamp(0.22 + inGearProgress * 0.68 + throttle * 0.1, 0.18, 1);
    }
  }

  return {
    gear,
    engineForce,
    brakeForce,
    rpmRatio,
    reversing,
    braking,
  };
}

function selectForwardGear(speedKmh: number, currentGear: Gear): Gear {
  const gears: Array<'1' | '2' | '3' | '4' | '5' | '6'> = ['1', '2', '3', '4', '5', '6'];
  let idx = gears.indexOf(currentGear as '1' | '2' | '3' | '4' | '5' | '6');
  if (idx === -1) {
    idx = 0;
  }

  // Upshift when exceeding current gear max
  while (idx < gears.length - 1 && speedKmh >= GEAR_MAX_KMH[gears[idx]]) {
    idx++;
  }
  // Downshift when falling below current gear hysteresis min
  while (idx > 0 && speedKmh < GEAR_MIN_KMH[gears[idx]]) {
    idx--;
  }
  return gears[idx];
}

/**
 * Speed-sensitive steering angle in radians.
 * Full ~0.46 rad (~26 deg) at low speed for tight maneuvering,
 * attenuated smoothly to ~0.14 rad at highway cruise speeds for stability.
 */
export function computeSteeringAngle(steerInput: number, speedKmh: number): number {
  const clampedInput = clamp(steerInput, -1, 1);
  const absSpeed = Math.abs(speedKmh);
  const speedRatio = clamp(absSpeed / 100, 0, 1);
  const maxAngle = 0.46 - speedRatio * 0.32;
  return clampedInput * maxAngle;
}

/**
 * Smooth highway horizontal alignment X(z) in meters.
 * Road runs along -Z (forward direction for the bus starts facing -Z, so distance = -z).
 * Uses gentle S-curves typical of the Dhaka-Chattogram N1 highway.
 */
export function getRoadCenterX(distanceAlongRoad: number): number {
  const d = clamp(distanceAlongRoad, -100, HIGHWAY_LENGTH_METERS + 150);
  // Keep the first 160m nearly straight so spawn & initial vista align directly with the highway gantry
  const curveBlend = smoothstep(100, 260, d);
  if (curveBlend === 0) return 0;
  const wave1 = Math.sin((d - 140) * 0.0042) * 18.0;
  const wave2 = Math.sin((d - 140) * 0.0019 + 0.8) * 11.0;
  return curveBlend * (wave1 + wave2);
}

/**
 * Derivative dX/d(distance) used to align road tangents, signs, buildings, and poles.
 */
export function getRoadTangentAngle(distanceAlongRoad: number): number {
  const eps = 1.0;
  const x0 = getRoadCenterX(distanceAlongRoad - eps);
  const x1 = getRoadCenterX(distanceAlongRoad + eps);
  return Math.atan2(x1 - x0, 2 * eps);
}

/**
 * Gentle highway vertical elevation Y(distance) in meters.
 * Includes a realistic low bridge approach / gentle embankment rise around Meghna Ghat (~1100m).
 */
export function getRoadElevation(distanceAlongRoad: number): number {
  const d = clamp(distanceAlongRoad, -100, HIGHWAY_LENGTH_METERS + 150);
  const startFlat = smoothstep(80, 220, d);
  const gentleRoll = Math.sin(d * 0.0055) * 0.85;
  // Subtle Meghna highway bridge rise centered near 980m
  const bridgeDelta = (d - 980) / 145;
  const rawArch = Math.exp(-bridgeDelta * bridgeDelta) * 3.8;
  const bridgeArch = rawArch < 0.001 ? 0 : rawArch;
  return startFlat * (gentleRoll + 0.85) * 0.5 + bridgeArch;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface RouteProgressInfo {
  distanceMeters: number;
  progressRatio: number;
  nextStop: RouteStop;
  nextStopDistanceMeters: number;
  isFinished: boolean;
}

export function computeRouteProgress(busWorldZ: number): RouteProgressInfo {
  // Highway starts at z = 0 and runs toward -Z
  const distanceMeters = Math.max(0, -busWorldZ);
  const progressRatio = clamp(distanceMeters / ROUTE_FINISH_METERS, 0, 1);

  let nextStop = ROUTE_STOPS[ROUTE_STOPS.length - 1];
  for (const stop of ROUTE_STOPS) {
    if (distanceMeters < stop.zDistance) {
      nextStop = stop;
      break;
    }
  }

  const nextStopDistanceMeters = Math.max(0, Math.round(nextStop.zDistance - distanceMeters));
  const isFinished = distanceMeters >= ROUTE_FINISH_METERS;

  return {
    distanceMeters: Math.round(distanceMeters),
    progressRatio,
    nextStop,
    nextStopDistanceMeters,
    isFinished,
  };
}
