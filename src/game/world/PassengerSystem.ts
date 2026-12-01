import * as THREE from 'three';
import type { JourneyStage } from '../types';
import {
  getRoadCenterX,
  getRoadElevation,
  getRoadTangentAngle,
} from '../vehicleMath';
import { LEFT_LANE_OFFSET_X, PASSENGER_STOPS, type PassengerStopSpec } from './worldZones';

export const MAX_PASSENGER_CAPACITY = 40;
const BOARD_STEP_SECONDS = 0.28;
const STOP_ZONE_HALF_LENGTH = 9.5;
const STOP_ZONE_HALF_WIDTH = 2.6;
const STOP_SPEED_THRESHOLD_KMH = 3.2;

export interface RoutePassengerConfig {
  activeStopIds: string[];
  departureStopId: string;
  destinationStopId: string;
  fareMultiplier: number;
  maxCapacity: number;
}

export interface StopPassengerState {
  spec: PassengerStopSpec;
  waitingCount: number;
  boardedCount: number;
  alightedCount: number;
  pendingAlightCount: number;
  completed: boolean;
}

export interface PassengerManagerState {
  onboardCount: number;
  maxCapacity: number;
  fareMultiplier: number;
  departureStopId: string;
  destinationStopId: string;
  activeStopIds: string[];
  hasBoardedAtDeparture: boolean;
  journeyStage: JourneyStage;
  totalServedCount: number;
  fareIncomeBdt: number;
  stops: StopPassengerState[];
  activeStopId: string | null;
  activeStopName: string | null;
  inPickupZone: boolean;
  isBusStoppedInZone: boolean;
  promptText: string | null;
  actionStepAccum: number;
}

export interface PassengerStepEvents {
  boardedNow: number;
  alightedNow: number;
  fareEarnedNow: number;
  routeCompletedNow: boolean;
}

export function createInitialPassengerState(
  stops: PassengerStopSpec[] = PASSENGER_STOPS,
  config?: Partial<RoutePassengerConfig>,
): PassengerManagerState {
  const activeStopIds = config?.activeStopIds ?? stops.map((s) => s.id);
  const departureStopId = config?.departureStopId ?? stops[0]?.id ?? 'dhaka_terminal';
  const destinationStopId =
    config?.destinationStopId ?? stops[stops.length - 1]?.id ?? 'chattogram_terminal';
  const fareMultiplier = config?.fareMultiplier ?? 1.0;
  const maxCapacity = config?.maxCapacity ?? MAX_PASSENGER_CAPACITY;

  return {
    onboardCount: 0,
    maxCapacity,
    fareMultiplier,
    departureStopId,
    destinationStopId,
    activeStopIds,
    hasBoardedAtDeparture: false,
    journeyStage: 'drive_to_departure',
    totalServedCount: 0,
    fareIncomeBdt: 0,
    stops: stops.map((spec) => {
      const isActiveStop = activeStopIds.includes(spec.id);
      const isDest = spec.id === destinationStopId;
      const isDep = spec.id === departureStopId;
      const waiting = !isActiveStop || isDest ? 0 : isDep ? Math.max(6, spec.waitingCount) : spec.waitingCount;
      return {
        spec,
        waitingCount: waiting,
        boardedCount: 0,
        alightedCount: 0,
        pendingAlightCount: -1,
        completed: false,
      };
    }),
    activeStopId: null,
    activeStopName: null,
    inPickupZone: false,
    isBusStoppedInZone: false,
    promptText: null,
    actionStepAccum: 0,
  };
}

/**
 * Pure passenger boarding, alighting, route stage progression & fare collection step.
 * Requires stopping inside a designated pickup bay and opening the coach doors.
 */
export function stepPassengerManager(
  state: PassengerManagerState,
  dt: number,
  busDistMeters: number,
  busLaneOffsetX: number,
  speedKmh: number,
  doorsOpen: boolean,
  doorProgress: number,
): PassengerStepEvents {
  const events: PassengerStepEvents = {
    boardedNow: 0,
    alightedNow: 0,
    fareEarnedNow: 0,
    routeCompletedNow: false,
  };

  let matchedStop: StopPassengerState | null = null;
  for (const stopState of state.stops) {
    if (!state.activeStopIds.includes(stopState.spec.id)) continue;
    if (
      Math.abs(busDistMeters - stopState.spec.zDistance) <= STOP_ZONE_HALF_LENGTH &&
      Math.abs(busLaneOffsetX - LEFT_LANE_OFFSET_X) <= STOP_ZONE_HALF_WIDTH
    ) {
      matchedStop = stopState;
      break;
    }
  }

  if (!matchedStop) {
    state.activeStopId = null;
    state.activeStopName = null;
    state.inPickupZone = false;
    state.isBusStoppedInZone = false;
    state.promptText = null;
    state.actionStepAccum = 0;

    if (state.journeyStage !== 'completed') {
      state.journeyStage = state.hasBoardedAtDeparture
        ? 'drive_to_destination'
        : 'drive_to_departure';
    }
    return events;
  }

  const isStopped = Math.abs(speedKmh) <= STOP_SPEED_THRESHOLD_KMH;
  const isDeparture = matchedStop.spec.id === state.departureStopId;
  const isDestination = matchedStop.spec.id === state.destinationStopId;

  state.activeStopId = matchedStop.spec.id;
  state.activeStopName = matchedStop.spec.name;
  state.inPickupZone = true;
  state.isBusStoppedInZone = isStopped;

  if (state.journeyStage !== 'completed') {
    if (isDeparture && !state.hasBoardedAtDeparture) {
      state.journeyStage = 'boarding_departure';
    } else if (isDestination && state.hasBoardedAtDeparture) {
      state.journeyStage = 'unloading_destination';
    }
  }

  // Recompute pending alights at destination dynamically if onboardCount changed
  if (isDestination) {
    matchedStop.pendingAlightCount = state.onboardCount;
  } else if (matchedStop.pendingAlightCount < 0) {
    matchedStop.pendingAlightCount =
      matchedStop.spec.alightRatio >= 1
        ? state.onboardCount
        : Math.min(state.onboardCount, Math.round(state.onboardCount * matchedStop.spec.alightRatio));
  }

  const doorsReady = doorsOpen && doorProgress >= 0.45;

  if (!isStopped) {
    state.actionStepAccum = 0;
    if (isDestination && state.hasBoardedAtDeparture) {
      state.promptText = `${matchedStop.spec.name} — Brake to unload ${state.onboardCount} passengers`;
    } else if (isDestination && !state.hasBoardedAtDeparture) {
      state.promptText = `${matchedStop.spec.name} — Board passengers at departure terminal first!`;
    } else {
      state.promptText = `${matchedStop.spec.name} — Brake to stop in bay (${matchedStop.waitingCount} waiting)`;
    }
    return events;
  }

  if (isDestination && !state.hasBoardedAtDeparture && state.onboardCount === 0) {
    state.promptText = `${matchedStop.spec.name} — Departure boarding required first`;
    return events;
  }

  if (!doorsReady) {
    state.actionStepAccum = BOARD_STEP_SECONDS * 0.7;
    if (matchedStop.pendingAlightCount > 0 || matchedStop.waitingCount > 0) {
      state.promptText = doorsOpen
        ? `${matchedStop.spec.name} — Opening doors...`
        : `${matchedStop.spec.name} — Press [O] to Open Doors`;
    } else {
      state.promptText = `${matchedStop.spec.name} — Ready to depart`;
    }
    return events;
  }

  // Doors are open while stopped in pickup bay -> process alighting then boarding
  state.actionStepAccum += dt;
  while (state.actionStepAccum >= BOARD_STEP_SECONDS) {
    state.actionStepAccum -= BOARD_STEP_SECONDS;

    if (matchedStop.pendingAlightCount > 0 && state.onboardCount > 0) {
      matchedStop.pendingAlightCount -= 1;
      matchedStop.alightedCount += 1;
      state.onboardCount -= 1;
      events.alightedNow += 1;
    } else if (!isDestination && matchedStop.waitingCount > 0 && state.onboardCount < state.maxCapacity) {
      const ticketFare = Math.max(
        20,
        Math.round((matchedStop.spec.farePerPassenger || 75) * state.fareMultiplier),
      );
      matchedStop.waitingCount -= 1;
      matchedStop.boardedCount += 1;
      state.onboardCount += 1;
      state.totalServedCount += 1;
      state.fareIncomeBdt += ticketFare;
      events.boardedNow += 1;
      events.fareEarnedNow += ticketFare;
      if (isDeparture) {
        state.hasBoardedAtDeparture = true;
      }
    } else {
      matchedStop.completed = true;
      break;
    }
  }

  if (isDestination && state.hasBoardedAtDeparture && state.onboardCount === 0) {
    matchedStop.completed = true;
    if (state.journeyStage !== 'completed') {
      state.journeyStage = 'completed';
      events.routeCompletedNow = true;
    }
    state.promptText = `${matchedStop.spec.name} — All passengers alighted · Journey Complete!`;
    return events;
  }

  if (matchedStop.pendingAlightCount > 0) {
    state.promptText = `${matchedStop.spec.name} — Passengers alighting (${matchedStop.pendingAlightCount})`;
  } else if (!isDestination && matchedStop.waitingCount > 0 && state.onboardCount < state.maxCapacity) {
    const ticketFare = Math.max(
      20,
      Math.round((matchedStop.spec.farePerPassenger || 75) * state.fareMultiplier),
    );
    state.promptText = `${matchedStop.spec.name} — Boarding (${matchedStop.waitingCount} waiting · ৳${ticketFare})`;
  } else {
    matchedStop.completed = true;
    if (isDeparture && state.hasBoardedAtDeparture) {
      state.journeyStage = 'drive_to_destination';
      state.promptText = `${matchedStop.spec.name} — Boarding complete, close doors [O] & depart!`;
    } else {
      state.promptText = `${matchedStop.spec.name} — Boarding complete, close doors [O]`;
    }
  }

  return events;
}

interface StopBayVisual {
  stopId: string;
  zoneGroup: THREE.Group;
  zoneBorderMat: THREE.MeshStandardMaterial;
  waitingActors: Array<{
    group: THREE.Group;
    basePos: THREE.Vector3;
    phase: number;
    boarded: boolean;
    boardAnim: number;
  }>;
  alightingActors: Array<{
    group: THREE.Group;
    active: boolean;
    anim: number;
    exitPos: THREE.Vector3;
  }>;
  shelterStandBase: THREE.Vector3;
  spawnedAlightCount: number;
}

export interface PassengerWorldSystem {
  group: THREE.Group;
  state: PassengerManagerState;
  step: (
    dt: number,
    simTimeSeconds: number,
    busPos: THREE.Vector3,
    busQuat: THREE.Quaternion,
    speedKmh: number,
    doorsOpen: boolean,
    doorProgress: number,
  ) => PassengerStepEvents;
  reset: (config?: Partial<RoutePassengerConfig>) => void;
  dispose: () => void;
}

const _doorLocal = new THREE.Vector3(-1.35, -1.25, -2.55);
const _doorWorld = new THREE.Vector3();

/**
 * Builds 3D pickup zone ground frames and composite waiting/boarding/alighting passengers
 * at all bus stops and terminals along the route.
 */
export function buildPassengerWorldSystem(): PassengerWorldSystem {
  const group = new THREE.Group();
  group.name = 'PassengerStopSystem';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared human silhouette geometries (bottom-center pivot y=0)
  const legGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.72, 0.16).translate(0, 0.36, 0));
  const torsoGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.58, 0.24).translate(0, 1.01, 0));
  const headGeo = trackGeo(new THREE.SphereGeometry(0.145, 10, 8).translate(0, 1.46, 0));
  const hairGeo = trackGeo(
    new THREE.SphereGeometry(0.155, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58).translate(0, 1.48, 0),
  );

  const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa86f4c, roughness: 0.72 }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.9 }));
  const shirtMats = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0xf8fafc, 0x7c3aed].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 })),
  );

  const createPassengerMesh = (variantIdx: number): THREE.Group => {
    const p = new THREE.Group();
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.x = -0.1;
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.x = 0.1;
    legR.castShadow = true;
    const torso = new THREE.Mesh(torsoGeo, shirtMats[variantIdx % shirtMats.length]);
    torso.castShadow = true;
    const head = new THREE.Mesh(headGeo, skinMat);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    p.add(legL, legR, torso, head, hair);
    return p;
  };

  // Pickup zone ground outline meshes (two parallel bars + front/rear bars)
  const sideBarGeo = trackGeo(new THREE.PlaneGeometry(0.24, 15.0).rotateX(-Math.PI / 2));
  const endBarGeo = trackGeo(new THREE.PlaneGeometry(3.4, 0.28).rotateX(-Math.PI / 2));

  const state = createInitialPassengerState();
  const stopBays: StopBayVisual[] = [];

  PASSENGER_STOPS.forEach((spec, stopIdx) => {
    const d = spec.zDistance;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    const bayX = cx + Math.cos(angle) * LEFT_LANE_OFFSET_X;
    const bayZ = -d + Math.sin(angle) * LEFT_LANE_OFFSET_X;

    const zoneBorderMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf5c233,
        emissive: 0xf5c233,
        emissiveIntensity: 0.65,
        roughness: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );

    const zoneGroup = new THREE.Group();
    zoneGroup.position.set(bayX, cy + 0.048, bayZ);
    zoneGroup.rotation.y = -angle;

    for (const sx of [-1.7, 1.7]) {
      const bar = new THREE.Mesh(sideBarGeo, zoneBorderMat);
      bar.position.x = sx;
      zoneGroup.add(bar);
    }
    for (const sz of [-7.5, 7.5]) {
      const bar = new THREE.Mesh(endBarGeo, zoneBorderMat);
      bar.position.z = sz;
      zoneGroup.add(bar);
    }
    group.add(zoneGroup);

    // Shelter waiting stand coordinates (left curb side at -8.6m)
    const shelterStandBase = new THREE.Vector3(
      cx - Math.cos(angle) * 8.6,
      cy + 0.06,
      -d - Math.sin(angle) * 8.6,
    );

    const maxVisualWaiting = Math.max(8, spec.waitingCount);
    const waitingActors: StopBayVisual['waitingActors'] = [];
    for (let i = 0; i < maxVisualWaiting; i++) {
      const actorGroup = createPassengerMesh(stopIdx * 5 + i);
      const row = Math.floor(i / 4);
      const col = i % 4;
      const localLateral = -0.6 - row * 0.85;
      const localLongitudinal = (col - 1.5) * 1.15;

      const wx =
        shelterStandBase.x +
        Math.cos(angle) * localLateral -
        Math.sin(angle) * localLongitudinal;
      const wz =
        shelterStandBase.z +
        Math.sin(angle) * localLateral +
        Math.cos(angle) * localLongitudinal;
      const basePos = new THREE.Vector3(wx, shelterStandBase.y, wz);
      actorGroup.position.copy(basePos);
      actorGroup.rotation.y = -angle + Math.PI * 0.5;
      actorGroup.visible = i < spec.waitingCount;
      group.add(actorGroup);

      waitingActors.push({
        group: actorGroup,
        basePos,
        phase: i * 1.1,
        boarded: false,
        boardAnim: 0,
      });
    }

    // Pool of up to 4 alighting actors per stop
    const alightingActors: StopBayVisual['alightingActors'] = [];
    for (let k = 0; k < 4; k++) {
      const ag = createPassengerMesh(stopIdx + k + 2);
      ag.visible = false;
      group.add(ag);
      alightingActors.push({
        group: ag,
        active: false,
        anim: 0,
        exitPos: new THREE.Vector3(
          shelterStandBase.x,
          shelterStandBase.y,
          shelterStandBase.z + (k - 1.5) * 1.1,
        ),
      });
    }

    stopBays.push({
      stopId: spec.id,
      zoneGroup,
      zoneBorderMat,
      waitingActors,
      alightingActors,
      shelterStandBase,
      spawnedAlightCount: 0,
    });
  });

  const step = (
    dt: number,
    simTimeSeconds: number,
    busPos: THREE.Vector3,
    busQuat: THREE.Quaternion,
    speedKmh: number,
    doorsOpen: boolean,
    doorProgress: number,
  ): PassengerStepEvents => {
    const busDist = Math.max(0, -busPos.z);
    const busLaneOffsetX = busPos.x - getRoadCenterX(busDist);

    const events = stepPassengerManager(
      state,
      dt,
      busDist,
      busLaneOffsetX,
      speedKmh,
      doorsOpen,
      doorProgress,
    );

    _doorWorld.copy(_doorLocal).applyQuaternion(busQuat).add(busPos);

    for (let sIdx = 0; sIdx < stopBays.length; sIdx++) {
      const bay = stopBays[sIdx];
      const stopState = state.stops[sIdx];
      const isRouteStop = state.activeStopIds.includes(bay.stopId);
      bay.zoneGroup.visible = isRouteStop;
      const isActive = state.activeStopId === bay.stopId;
      const isDestStop = bay.stopId === state.destinationStopId;

      if (isActive && state.isBusStoppedInZone) {
        bay.zoneBorderMat.color.setHex(0x22c55e);
        bay.zoneBorderMat.emissive.setHex(0x22c55e);
        bay.zoneBorderMat.emissiveIntensity = 1.65;
      } else if (isActive) {
        bay.zoneBorderMat.color.setHex(0xfacc15);
        bay.zoneBorderMat.emissive.setHex(0xfacc15);
        bay.zoneBorderMat.emissiveIntensity = 1.25;
      } else if (isDestStop) {
        bay.zoneBorderMat.color.setHex(0xef4444);
        bay.zoneBorderMat.emissive.setHex(0xef4444);
        bay.zoneBorderMat.emissiveIntensity = 0.85;
      } else {
        bay.zoneBorderMat.color.setHex(0xf5c233);
        bay.zoneBorderMat.emissive.setHex(0xf5c233);
        bay.zoneBorderMat.emissiveIntensity = 0.55;
      }

      const initialWaitingForBay = stopState.waitingCount + stopState.boardedCount;
      const targetBoarded = stopState.boardedCount;
      for (let i = 0; i < bay.waitingActors.length; i++) {
        const actor = bay.waitingActors[i];
        if (!isRouteStop || i >= initialWaitingForBay) {
          actor.group.visible = false;
          continue;
        }
        if (i < targetBoarded && !actor.boarded) {
          actor.boarded = true;
          actor.boardAnim = 0.01;
        }

        if (!actor.boarded) {
          actor.group.visible = true;
          actor.group.position.set(
            actor.basePos.x,
            actor.basePos.y + Math.sin(simTimeSeconds * 2.1 + actor.phase) * 0.02,
            actor.basePos.z,
          );
        } else if (actor.boardAnim < 1) {
          actor.boardAnim = Math.min(1, actor.boardAnim + dt * 1.85);
          actor.group.position.lerpVectors(actor.basePos, _doorWorld, actor.boardAnim);
          actor.group.position.y += Math.abs(Math.sin(actor.boardAnim * Math.PI * 3)) * 0.07;
          actor.group.lookAt(_doorWorld.x, actor.group.position.y, _doorWorld.z);
          if (actor.boardAnim >= 1) {
            actor.group.visible = false;
          }
        } else {
          actor.group.visible = false;
        }
      }

      if (isActive && events.alightedNow > 0) {
        for (let e = 0; e < events.alightedNow; e++) {
          const slot = bay.alightingActors[bay.spawnedAlightCount % bay.alightingActors.length];
          bay.spawnedAlightCount += 1;
          slot.active = true;
          slot.anim = 0;
          slot.group.visible = true;
          slot.group.position.copy(_doorWorld);
        }
      }

      for (const al of bay.alightingActors) {
        if (!al.active) continue;
        if (al.anim < 1) {
          al.anim = Math.min(1, al.anim + dt * 1.4);
          al.group.position.lerpVectors(_doorWorld, al.exitPos, al.anim);
          al.group.position.y += Math.abs(Math.sin(al.anim * Math.PI * 3)) * 0.06;
          al.group.lookAt(al.exitPos.x, al.group.position.y, al.exitPos.z);
        }
      }
    }

    return events;
  };

  const reset = (config?: Partial<RoutePassengerConfig>) => {
    const fresh = createInitialPassengerState(PASSENGER_STOPS, config);
    state.onboardCount = fresh.onboardCount;
    state.maxCapacity = fresh.maxCapacity;
    state.fareMultiplier = fresh.fareMultiplier;
    state.departureStopId = fresh.departureStopId;
    state.destinationStopId = fresh.destinationStopId;
    state.activeStopIds = fresh.activeStopIds;
    state.hasBoardedAtDeparture = false;
    state.journeyStage = fresh.journeyStage;
    state.totalServedCount = 0;
    state.fareIncomeBdt = 0;
    state.stops = fresh.stops;
    state.activeStopId = null;
    state.activeStopName = null;
    state.inPickupZone = false;
    state.isBusStoppedInZone = false;
    state.promptText = null;
    state.actionStepAccum = 0;

    for (let sIdx = 0; sIdx < stopBays.length; sIdx++) {
      const bay = stopBays[sIdx];
      const stopState = state.stops[sIdx];
      const isRouteStop = state.activeStopIds.includes(bay.stopId);
      bay.zoneGroup.visible = isRouteStop;
      bay.spawnedAlightCount = 0;
      for (let i = 0; i < bay.waitingActors.length; i++) {
        const actor = bay.waitingActors[i];
        actor.boarded = false;
        actor.boardAnim = 0;
        actor.group.visible = isRouteStop && i < stopState.waitingCount;
        actor.group.position.copy(actor.basePos);
      }
      for (const al of bay.alightingActors) {
        al.active = false;
        al.anim = 0;
        al.group.visible = false;
      }
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    state,
    step,
    reset,
    dispose,
  };
}
