import type { IndicatorMode } from './types';
import { clamp } from './vehicleMath';

export interface BusSystemsState {
  headlightsOn: boolean;
  indicatorMode: IndicatorMode;
  indicatorTimer: number;
  indicatorBlinkOn: boolean;
  doorsOpen: boolean;
  doorProgress: number; // 0 = closed, 1 = fully open
  wipersOn: boolean;
  wiperPhase: number; // radians accumulator
  wiperAngleRad: number; // current blade sweep angle around pivot
  steeringWheelRad: number; // visual steering wheel rotation
}

export interface BusSystemsStepResult {
  leftBlinkOn: boolean;
  rightBlinkOn: boolean;
  blinkEdgeTriggered: boolean;
  wiperSweepEdge: boolean;
}

const INDICATOR_HALF_PERIOD = 0.36; // ~1.39 Hz classic heavy vehicle flasher relay
const DOOR_SPEED = 1.35; // ~0.74s smooth pneumatic open/close
const WIPER_SPEED = 4.6; // ~1.36s full sweep cycle
const MAX_FRONT_STEER_RAD = 0.46;
const MAX_STEERING_WHEEL_RAD = Math.PI * 2.1; // ~378 deg lock-to-lock visual wheel rotation

export function createInitialBusSystemsState(): BusSystemsState {
  return {
    headlightsOn: true, // Daytime running / highway safety low-beams default on
    indicatorMode: 'off',
    indicatorTimer: 0,
    indicatorBlinkOn: false,
    doorsOpen: false,
    doorProgress: 0,
    wipersOn: false,
    wiperPhase: 0,
    wiperAngleRad: 0,
    steeringWheelRad: 0,
  };
}

export function toggleIndicatorMode(
  current: IndicatorMode,
  requested: Exclude<IndicatorMode, 'off'>,
): IndicatorMode {
  return current === requested ? 'off' : requested;
}

/**
 * Pure per-frame kinematics update for coach subsystems:
 * - Turn indicator & hazard relay timer
 * - Pneumatic door open/close smoothing
 * - Windshield wiper sweep kinematics (parks cleanly at 0 when turned off)
 * - Steering wheel rotation proportional to front wheel steering angle
 */
export function stepBusSystems(
  state: BusSystemsState,
  dt: number,
  frontSteerAngleRad: number,
): BusSystemsStepResult {
  const clampedDt = clamp(dt, 0, 0.05);

  // 1. Blinker relay timer
  let blinkEdgeTriggered = false;
  if (state.indicatorMode === 'off') {
    state.indicatorTimer = 0;
    state.indicatorBlinkOn = false;
  } else {
    state.indicatorTimer += clampedDt;
    if (state.indicatorTimer >= INDICATOR_HALF_PERIOD) {
      state.indicatorTimer %= INDICATOR_HALF_PERIOD;
      state.indicatorBlinkOn = !state.indicatorBlinkOn;
      blinkEdgeTriggered = true;
    }
  }

  const leftBlinkOn =
    state.indicatorBlinkOn &&
    (state.indicatorMode === 'left' || state.indicatorMode === 'hazard');
  const rightBlinkOn =
    state.indicatorBlinkOn &&
    (state.indicatorMode === 'right' || state.indicatorMode === 'hazard');

  // 2. Pneumatic passenger door travel (0..1)
  const doorTarget = state.doorsOpen ? 1 : 0;
  if (state.doorProgress < doorTarget) {
    state.doorProgress = Math.min(1, state.doorProgress + clampedDt * DOOR_SPEED);
  } else if (state.doorProgress > doorTarget) {
    state.doorProgress = Math.max(0, state.doorProgress - clampedDt * DOOR_SPEED);
  }

  // 3. Windshield wiper sweep (parks smoothly back to 0 when switched off)
  let wiperSweepEdge = false;
  if (state.wipersOn) {
    const prevCycle = Math.floor(state.wiperPhase / Math.PI);
    state.wiperPhase += clampedDt * WIPER_SPEED;
    const nextCycle = Math.floor(state.wiperPhase / Math.PI);
    if (nextCycle > prevCycle) {
      wiperSweepEdge = true;
    }
    // Normalized 0..1..0 sweep mapped to 0..1.18 radians (~68 deg)
    const sweep01 = 0.5 - 0.5 * Math.cos(state.wiperPhase);
    state.wiperAngleRad = sweep01 * 1.18;
  } else if (state.wiperAngleRad > 0.002) {
    state.wiperAngleRad = Math.max(0, state.wiperAngleRad - clampedDt * 2.8);
    if (state.wiperAngleRad === 0) {
      state.wiperPhase = 0;
    }
  } else {
    state.wiperAngleRad = 0;
    state.wiperPhase = 0;
  }

  // 4. Steering wheel animation (amplified ratio from front wheel steer angle)
  const targetWheelRad = clamp(
    (frontSteerAngleRad / MAX_FRONT_STEER_RAD) * MAX_STEERING_WHEEL_RAD,
    -MAX_STEERING_WHEEL_RAD,
    MAX_STEERING_WHEEL_RAD,
  );
  const steerLerp = 1 - Math.exp(-14 * clampedDt);
  state.steeringWheelRad =
    state.steeringWheelRad + (targetWheelRad - state.steeringWheelRad) * steerLerp;

  return {
    leftBlinkOn,
    rightBlinkOn,
    blinkEdgeTriggered,
    wiperSweepEdge,
  };
}
