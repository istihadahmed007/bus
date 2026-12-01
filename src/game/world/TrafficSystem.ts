import * as THREE from 'three';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';
import {
  HIGHWAY_LENGTH_METERS,
  clamp,
  getRoadCenterX,
  getRoadElevation,
  getRoadTangentAngle,
} from '../vehicleMath';
import { evaluateIntersectionSignal } from './trafficSignals';
import {
  LEFT_LANE_OFFSET_X,
  LEFT_SLOW_LANE_OFFSET_X,
  RIGHT_LANE_OFFSET_X,
  RIGHT_SLOW_LANE_OFFSET_X,
  TRAFFIC_INTERSECTIONS,
} from './worldZones';

export type TrafficVehicleKind = 'cng' | 'truck' | 'coach' | 'sedan' | 'motorcycle' | 'rickshaw';

export interface TrafficAgentState {
  id: string;
  kind: TrafficVehicleKind;
  /** 1 = forward along -Z (left lane, -X); -1 = oncoming along +Z (right lane, +X) */
  direction: 1 | -1;
  distanceMeters: number;
  baseLaneOffsetX: number;
  laneOffsetX: number;
  speedMs: number;
  targetSpeedMs: number;
  wheelRadius: number;
  wheelSpinRad: number;
  halfWidth: number;
  halfHeight: number;
  halfLength: number;
  overtakeTimer: number;
  braking: boolean;
}

export interface TrafficVisualEntry {
  agent: TrafficAgentState;
  root: THREE.Group;
  wheels: THREE.Object3D[];
  brakeMeshes: THREE.Object3D[];
}

export interface TrafficSystem {
  group: THREE.Group;
  agents: TrafficAgentState[];
  entries: TrafficVisualEntry[];
  step: (dt: number, playerPos: THREE.Vector3, simTimeSeconds?: number) => void;
  setNightLighting: (nightFactor: number, rainIntensity: number) => void;
  reset: (playerStartDist?: number) => void;
  getWorldTransform: (
    agent: TrafficAgentState,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ) => void;
  dispose: () => void;
}

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const PLAYER_SPAWN_BUFFER_METERS = 46;
const MIN_INTER_VEHICLE_BUFFER_METERS = 22;

const KIND_SPECS: Record<
  TrafficVehicleKind,
  { speedMs: number; wheelRadius: number; halfW: number; halfH: number; halfL: number }
> = {
  rickshaw: { speedMs: 4.3, wheelRadius: 0.34, halfW: 0.56, halfH: 0.85, halfL: 1.1 },
  motorcycle: { speedMs: 13.5, wheelRadius: 0.28, halfW: 0.38, halfH: 0.72, halfL: 0.95 },
  cng: { speedMs: 8.8, wheelRadius: 0.24, halfW: 0.68, halfH: 0.9, halfL: 1.25 },
  sedan: { speedMs: 15.0, wheelRadius: 0.34, halfW: 0.92, halfH: 0.72, halfL: 2.15 },
  truck: { speedMs: 11.0, wheelRadius: 0.48, halfW: 1.18, halfH: 1.45, halfL: 3.3 },
  coach: { speedMs: 14.2, wheelRadius: 0.52, halfW: 1.24, halfH: 1.65, halfL: 5.2 },
};

function isSpotClear(
  candidateD: number,
  playerStartDist: number,
  existing: TrafficAgentState[],
  direction: 1 | -1,
): boolean {
  if (Math.abs(candidateD - playerStartDist) < PLAYER_SPAWN_BUFFER_METERS) {
    return false;
  }
  for (let i = 0; i < existing.length; i++) {
    const other = existing[i];
    if (other.direction === direction && Math.abs(other.distanceMeters - candidateD) < 20) {
      return false;
    }
  }
  return true;
}

function resolveSafeSpawnDistance(
  preferredD: number,
  playerStartDist: number,
  existing: TrafficAgentState[],
  direction: 1 | -1,
): number {
  const minD = 32;
  const maxD = HIGHWAY_LENGTH_METERS - 36;
  let d = clamp(preferredD, minD, maxD);
  if (isSpotClear(d, playerStartDist, existing, direction)) {
    return d;
  }
  // Search outward symmetrically for the closest clear highway slot
  for (let offset = 28; offset <= HIGHWAY_LENGTH_METERS; offset += 24) {
    const ahead = d + offset;
    if (ahead <= maxD && isSpotClear(ahead, playerStartDist, existing, direction)) {
      return ahead;
    }
    const behind = d - offset;
    if (behind >= minD && isSpotClear(behind, playerStartDist, existing, direction)) {
      return behind;
    }
  }
  return clamp(playerStartDist + (direction === 1 ? 65 : -65), minD, maxD);
}

export function createInitialTrafficFleet(playerStartDist = 0): TrafficAgentState[] {
  const specs: Array<{ kind: TrafficVehicleKind; dir: 1 | -1; d: number; speedMult?: number }> = [
    // Forward Left-Hand Lane (-X, heading toward Chattogram -Z)
    { kind: 'rickshaw', dir: 1, d: 62, speedMult: 0.95 },
    { kind: 'motorcycle', dir: 1, d: 92, speedMult: 1.02 },
    { kind: 'cng', dir: 1, d: 118, speedMult: 0.92 },
    { kind: 'sedan', dir: 1, d: 205, speedMult: 1.06 },
    { kind: 'truck', dir: 1, d: 280, speedMult: 0.98 },
    { kind: 'rickshaw', dir: 1, d: 465, speedMult: 1.0 },
    { kind: 'coach', dir: 1, d: 545, speedMult: 1.05 },
    { kind: 'motorcycle', dir: 1, d: 710, speedMult: 1.04 },
    { kind: 'cng', dir: 1, d: 840, speedMult: 0.94 },
    { kind: 'truck', dir: 1, d: 1150, speedMult: 1.0 },
    { kind: 'rickshaw', dir: 1, d: 1320, speedMult: 0.95 },
    { kind: 'sedan', dir: 1, d: 1520, speedMult: 1.08 },
    { kind: 'motorcycle', dir: 1, d: 1715, speedMult: 1.0 },
    { kind: 'coach', dir: 1, d: 1930, speedMult: 1.02 },

    // Oncoming Right-Hand Lane (+X, heading toward Dhaka +Z)
    { kind: 'rickshaw', dir: -1, d: 74, speedMult: 0.95 },
    { kind: 'sedan', dir: -1, d: 132, speedMult: 1.04 },
    { kind: 'motorcycle', dir: -1, d: 245, speedMult: 1.05 },
    { kind: 'coach', dir: -1, d: 355, speedMult: 1.0 },
    { kind: 'cng', dir: -1, d: 505, speedMult: 0.92 },
    { kind: 'truck', dir: -1, d: 675, speedMult: 0.96 },
    { kind: 'rickshaw', dir: -1, d: 815, speedMult: 1.0 },
    { kind: 'coach', dir: -1, d: 1085, speedMult: 1.0 },
    { kind: 'motorcycle', dir: -1, d: 1265, speedMult: 1.06 },
    { kind: 'truck', dir: -1, d: 1445, speedMult: 0.95 },
    { kind: 'sedan', dir: -1, d: 1695, speedMult: 1.04 },
    { kind: 'cng', dir: -1, d: 1875, speedMult: 0.94 },
    { kind: 'coach', dir: -1, d: 2050, speedMult: 1.0 },
  ];

  const fleet: TrafficAgentState[] = [];
  for (let idx = 0; idx < specs.length; idx++) {
    const s = specs[idx];
    const k = KIND_SPECS[s.kind];
    const targetSpeed = k.speedMs * (s.speedMult ?? 1);
    const isSlowEdge = s.kind === 'rickshaw';
    const baseLaneOffsetX =
      s.dir === 1
        ? isSlowEdge
          ? LEFT_SLOW_LANE_OFFSET_X
          : LEFT_LANE_OFFSET_X
        : isSlowEdge
          ? RIGHT_SLOW_LANE_OFFSET_X
          : RIGHT_LANE_OFFSET_X;
    const safeD = resolveSafeSpawnDistance(s.d, playerStartDist, fleet, s.dir);

    fleet.push({
      id: `traffic_${idx}_${s.kind}`,
      kind: s.kind,
      direction: s.dir,
      distanceMeters: safeD,
      baseLaneOffsetX,
      laneOffsetX: baseLaneOffsetX,
      speedMs: targetSpeed,
      targetSpeedMs: targetSpeed,
      wheelRadius: k.wheelRadius,
      wheelSpinRad: 0,
      halfWidth: k.halfW,
      halfHeight: k.halfH,
      halfLength: k.halfL,
      overtakeTimer: 0,
      braking: false,
    });
  }
  return fleet;
}

function isNearBridgeOrIntersection(distMeters: number): boolean {
  if (distMeters >= 885 && distMeters <= 1075) return true;
  for (let i = 0; i < TRAFFIC_INTERSECTIONS.length; i++) {
    if (Math.abs(TRAFFIC_INTERSECTIONS[i].distanceMeters - distMeters) < 28) {
      return true;
    }
  }
  return false;
}

function isPassingCorridorClear(
  agents: TrafficAgentState[],
  passerIndex: number,
  passer: TrafficAgentState,
  targetPassLaneX: number,
  playerDistMeters: number,
  playerLaneOffsetX: number,
): boolean {
  const crossesCenterline = targetPassLaneX * passer.direction > -0.7;

  if (Math.abs(playerLaneOffsetX - targetPassLaneX) < 2.2) {
    const pd = (playerDistMeters - passer.distanceMeters) * passer.direction;
    if (pd > -14 && pd < 45) return false;
  }

  for (let j = 0; j < agents.length; j++) {
    if (j === passerIndex) continue;
    const other = agents[j];
    if (other.direction === passer.direction) {
      const samePassSide = Math.abs(other.laneOffsetX - targetPassLaneX) < 1.8;
      if (samePassSide) {
        const delta = (other.distanceMeters - passer.distanceMeters) * passer.direction;
        if (delta > -14 && delta < 34) return false;
      }
    } else if (crossesCenterline || Math.abs(other.laneOffsetX - targetPassLaneX) < 2.4) {
      // Oncoming traffic approaching in or near passing corridor
      const approachDelta = (other.distanceMeters - passer.distanceMeters) * passer.direction;
      if (approachDelta > -10 && approachDelta < 78) {
        return false;
      }
    }
  }
  return true;
}

function canWrapSafely(
  agents: TrafficAgentState[],
  agentIdx: number,
  targetBound: number,
  playerDistMeters: number,
): boolean {
  if (Math.abs(playerDistMeters - targetBound) < 75) return false;
  const self = agents[agentIdx];
  for (let j = 0; j < agents.length; j++) {
    if (j === agentIdx) continue;
    const other = agents[j];
    if (
      other.direction === self.direction &&
      Math.abs(other.distanceMeters - targetBound) < MIN_INTER_VEHICLE_BUFFER_METERS
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Pure intelligent left-hand traffic simulation:
 * - Lane following with safe headway
 * - Red/Amber intersection signal stopping
 * - Safe overtaking of slower rickshaws/CNGs & lateral avoidance around stopped player coach
 * - Realistic acceleration & braking + brake light state
 */
export function stepTrafficFleet(
  agents: TrafficAgentState[],
  dt: number,
  playerDistMeters: number,
  playerLaneOffsetX: number,
  simTimeSeconds = 0,
): void {
  const clampedDt = clamp(dt, 0, 0.05);
  const minBound = 20;
  const maxBound = HIGHWAY_LENGTH_METERS - 30;

  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    let desiredSpeed = a.targetSpeedMs;

    if (a.overtakeTimer > 0) {
      a.overtakeTimer = Math.max(0, a.overtakeTimer - clampedDt);
    }

    // 1. Traffic signal obedience at signaled intersections
    for (let s = 0; s < TRAFFIC_INTERSECTIONS.length; s++) {
      const inter = TRAFFIC_INTERSECTIONS[s];
      const stopLineDist = inter.distanceMeters - a.direction * 9.5;
      const distToStop = (stopLineDist - a.distanceMeters) * a.direction - a.halfLength;
      if (distToStop >= -0.8 && distToStop < 38) {
        const sig = evaluateIntersectionSignal(inter, simTimeSeconds);
        if (sig.color === 'red' || (sig.color === 'amber' && distToStop > 4.5)) {
          if (distToStop <= 2.2) {
            desiredSpeed = 0;
          } else {
            const safeStopSpeed = Math.sqrt(Math.max(0, 2 * 5.8 * (distToStop - 1.8)));
            desiredSpeed = Math.min(desiredSpeed, safeStopSpeed);
          }
          a.overtakeTimer = 0; // cancel passing maneuvers while stopping for a signal
        }
      }
    }

    // 2. Check same-direction lead vehicle + overtaking slow traffic (rickshaws / CNGs)
    for (let j = 0; j < agents.length; j++) {
      if (i === j) continue;
      const other = agents[j];
      if (other.direction !== a.direction) continue;

      const lateralOverlap = Math.abs(other.laneOffsetX - a.laneOffsetX) < a.halfWidth + other.halfWidth + 0.55;
      if (!lateralOverlap) continue;

      const forwardDelta = (other.distanceMeters - a.distanceMeters) * a.direction;
      const safeClearance = a.halfLength + other.halfLength + 10.0;

      if (forwardDelta > 0 && forwardDelta < safeClearance + 22) {
        const canConsiderPass =
          a.kind !== 'rickshaw' &&
          a.targetSpeedMs > other.speedMs + 2.2 &&
          !isNearBridgeOrIntersection(a.distanceMeters) &&
          desiredSpeed > 4.0;

        if (canConsiderPass) {
          // Rickshaws hug outer ±3.75m, so passing along ±1.45m stays cleanly inside own half!
          const isOtherEdgeHugger = Math.abs(other.baseLaneOffsetX) > 3.1;
          const passLaneX =
            a.direction === 1
              ? isOtherEdgeHugger
                ? -1.55
                : -0.35
              : isOtherEdgeHugger
                ? 1.55
                : 0.35;

          if (isPassingCorridorClear(agents, i, a, passLaneX, playerDistMeters, playerLaneOffsetX)) {
            a.overtakeTimer = Math.max(a.overtakeTimer, 2.3);
            a.laneOffsetX += (passLaneX - a.laneOffsetX) * Math.min(1, 3.6 * clampedDt);
            continue;
          }
        }

        desiredSpeed = Math.min(desiredSpeed, Math.max(0, other.speedMs * 0.88));
        if (forwardDelta < safeClearance) {
          desiredSpeed = 0;
        }
      }
    }

    // 3. Obstacle avoidance & headway near player coach
    const playerLateralOverlap = Math.abs(playerLaneOffsetX - a.laneOffsetX) < a.halfWidth + 1.45;
    if (playerLateralOverlap) {
      const playerForwardDelta = (playerDistMeters - a.distanceMeters) * a.direction;
      const playerGap = a.halfLength + 5.7 + 9.0;
      if (playerForwardDelta > 0 && playerForwardDelta < playerGap + 22) {
        // Attempt smooth inner-lane pass around stopped/slow player bus when corridor is clear
        if (
          a.direction === 1 &&
          a.kind !== 'rickshaw' &&
          playerLaneOffsetX < -1.4 &&
          !isNearBridgeOrIntersection(a.distanceMeters) &&
          desiredSpeed > 4.0
        ) {
          const passAroundPlayerX = -0.35;
          if (
            isPassingCorridorClear(
              agents,
              i,
              a,
              passAroundPlayerX,
              playerDistMeters,
              playerLaneOffsetX,
            )
          ) {
            a.overtakeTimer = Math.max(a.overtakeTimer, 2.5);
          }
        }

        if (a.overtakeTimer <= 0) {
          desiredSpeed = Math.min(desiredSpeed, 2.5);
          if (playerForwardDelta < playerGap) {
            desiredSpeed = 0;
          }
        }
      }
    }

    // 4. Lateral lane tracking (return smoothly to base lane after passing finishes)
    const desiredLaneX =
      a.overtakeTimer > 0
        ? a.direction === 1
          ? Math.min(-0.35, a.laneOffsetX)
          : Math.max(0.35, a.laneOffsetX)
        : a.baseLaneOffsetX;
    a.laneOffsetX += (desiredLaneX - a.laneOffsetX) * Math.min(1, 3.0 * clampedDt);

    // 5. Physical acceleration / braking envelope & brake light trigger
    const isDecelerating = desiredSpeed < a.speedMs;
    const rate = isDecelerating ? 8.8 : 3.6;
    const maxStep = rate * clampedDt;
    const diff = desiredSpeed - a.speedMs;
    a.speedMs += clamp(diff, -maxStep, maxStep);
    a.braking = desiredSpeed < a.speedMs - 0.5 || (a.speedMs < 0.7 && desiredSpeed <= 0.1);

    a.distanceMeters += a.direction * a.speedMs * clampedDt;
    a.wheelSpinRad -= (a.speedMs / Math.max(0.2, a.wheelRadius)) * clampedDt;

    // 6. Wrap smoothly at route bounds ONLY when well clear of player and other vehicles
    if (a.distanceMeters > maxBound && canWrapSafely(agents, i, minBound, playerDistMeters)) {
      a.distanceMeters = minBound;
      a.overtakeTimer = 0;
      a.laneOffsetX = a.baseLaneOffsetX;
    } else if (a.distanceMeters < minBound && canWrapSafely(agents, i, maxBound, playerDistMeters)) {
      a.distanceMeters = maxBound;
      a.overtakeTimer = 0;
      a.laneOffsetX = a.baseLaneOffsetX;
    } else {
      a.distanceMeters = clamp(a.distanceMeters, minBound, maxBound);
    }
  }
}

export function buildTrafficSystem(textures: ProceduralTextureSet): TrafficSystem {
  const group = new THREE.Group();
  group.name = 'LeftHandTrafficFleet';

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

  // Shared traffic materials
  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.9 }));
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.25, metalness: 0.8 }),
  );
  const frameSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x22272c, roughness: 0.45, metalness: 0.65 }),
  );
  const darkGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0x162630, roughness: 0.1, metalness: 0.2, clearcoat: 0.9 }),
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe49c,
      emissiveIntensity: 1.9,
      roughness: 0.15,
    }),
  );
  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    }),
  );
  const activeBrakeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2b2b,
      emissive: 0xff2222,
      emissiveIntensity: 3.1,
      roughness: 0.15,
    }),
  );
  const cngGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x137a46, roughness: 0.38, metalness: 0.22 }),
  );
  const cngCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f2622, roughness: 0.84 }),
  );
  const truckCabMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.34, metalness: 0.25 }),
  );
  const truckBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.truckLivery,
      roughness: 0.42,
      metalness: 0.12,
    }),
  );
  const coachRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.3, metalness: 0.24 }),
  );
  const coachCreamMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: 0.42, metalness: 0.08 }),
  );
  const sedanMats = [0xe8ecf0, 0x26466d, 0x6b7280, 0x991b1b].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.28, metalness: 0.35 })),
  );
  const motoMats = [0x1d4ed8, 0xb91c1c, 0x18181b].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3, metalness: 0.4 })),
  );
  const rickshawHoodMats = [0xc81e1e, 0x0e7490, 0xb45309, 0x15803d].map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 })),
  );
  const riderShirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }));
  const helmetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa86f4c, roughness: 0.72 }));

  const makeWheelMesh = (radius: number, width: number): THREE.Group => {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius, width, 14).rotateZ(Math.PI / 2)),
      tireMat,
    );
    tire.castShadow = true;
    const rim = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 10).rotateZ(
          Math.PI / 2,
        ),
      ),
      rimMat,
    );
    g.add(tire, rim);
    return g;
  };

  const agents = createInitialTrafficFleet(0);
  const entries: TrafficVisualEntry[] = agents.map((agent, idx) => {
    const root = new THREE.Group();
    root.name = agent.id;
    const wheels: THREE.Object3D[] = [];
    const brakeMeshes: THREE.Object3D[] = [];

    const addBrakeLight = (w: number, h: number, x: number, y: number, z: number) => {
      const dim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.07)), tailLightMat);
      dim.position.set(x, y, z);
      root.add(dim);

      const lit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 1.08, h * 1.15, 0.09)), activeBrakeMat);
      lit.position.set(x, y, z + 0.01);
      lit.visible = false;
      root.add(lit);
      brakeMeshes.push(lit);
    };

    if (agent.kind === 'rickshaw') {
      // Classic Bangladeshi 3-wheel painted cycle rickshaw
      const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, 1.85)), frameSteelMat);
      frame.position.set(0, 0.36, -0.05);
      root.add(frame);

      const passengerBench = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.96, 0.44, 0.72)),
        rickshawHoodMats[(idx + 1) % rickshawHoodMats.length],
      );
      passengerBench.position.set(0, 0.68, 0.45);
      passengerBench.castShadow = true;
      root.add(passengerBench);

      const hoodBack = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.02, 0.85, 0.75)),
        rickshawHoodMats[idx % rickshawHoodMats.length],
      );
      hoodBack.position.set(0, 1.25, 0.46);
      hoodBack.castShadow = true;
      root.add(hoodBack);

      const hoodCanopy = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.04, 0.14, 0.92)),
        cngCanopyMat,
      );
      hoodCanopy.position.set(0, 1.66, 0.36);
      hoodCanopy.rotation.x = -0.15;
      root.add(hoodCanopy);

      // Cycle rickshaw puller silhouette at front
      const pullerTorso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.5, 0.24)), riderShirtMat);
      pullerTorso.position.set(0, 1.05, -0.45);
      pullerTorso.rotation.x = -0.25;
      const pullerHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13, 8, 8)), skinMat);
      pullerHead.position.set(0, 1.38, -0.52);
      root.add(pullerTorso, pullerHead);

      const handlebar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.06, 0.06)), rimMat);
      handlebar.position.set(0, 0.94, -0.78);
      root.add(handlebar);

      addBrakeLight(0.36, 0.1, 0, 0.56, 0.92);

      for (const [wx, wz] of [
        [0, -0.82],
        [-0.5, 0.62],
        [0.5, 0.62],
      ]) {
        const w = makeWheelMesh(0.34, 0.08);
        w.position.set(wx, 0.34, wz);
        root.add(w);
        wheels.push(w);
      }
    } else if (agent.kind === 'motorcycle') {
      const tankMat = motoMats[idx % motoMats.length];
      const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.32, 1.32)), frameSteelMat);
      chassis.position.set(0, 0.52, 0.02);
      chassis.castShadow = true;
      root.add(chassis);

      const tank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.26, 0.52)), tankMat);
      tank.position.set(0, 0.78, -0.25);
      root.add(tank);

      const handlebar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.06, 0.08)), rimMat);
      handlebar.position.set(0, 0.96, -0.48);
      root.add(handlebar);

      const hl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.1, 8, 8)), headlightMat);
      hl.position.set(0, 0.84, -0.66);
      root.add(hl);

      addBrakeLight(0.16, 0.09, 0, 0.72, 0.74);

      // Rider + helmet
      const riderBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.58, 0.26)), riderShirtMat);
      riderBody.position.set(0, 1.08, 0.12);
      riderBody.rotation.x = -0.22;
      riderBody.castShadow = true;
      const helmet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.15, 10, 8)), helmetMat);
      helmet.position.set(0, 1.48, 0.04);
      root.add(riderBody, helmet);

      for (const wz of [-0.62, 0.62]) {
        const w = makeWheelMesh(0.28, 0.11);
        w.position.set(0, 0.28, wz);
        root.add(w);
        wheels.push(w);
      }
    } else if (agent.kind === 'cng') {
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.78, 2.35)), cngGreenMat);
      body.position.set(0, 0.58, 0);
      body.castShadow = true;
      root.add(body);

      const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.72, 1.85)), cngCanopyMat);
      canopy.position.set(0, 1.3, 0.16);
      canopy.castShadow = true;
      root.add(canopy);

      const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.56, 0.08)), darkGlassMat);
      windshield.position.set(0, 1.24, -0.82);
      windshield.rotation.x = 0.18;
      root.add(windshield);

      const hl = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10).rotateX(Math.PI / 2)),
        headlightMat,
      );
      hl.position.set(0, 0.62, -1.18);
      root.add(hl);

      addBrakeLight(0.95, 0.11, 0, 0.66, 1.18);

      for (const [wx, wz] of [
        [0, -0.92],
        [-0.58, 0.82],
        [0.58, 0.82],
      ]) {
        const w = makeWheelMesh(0.24, 0.14);
        w.position.set(wx, 0.24, wz);
        root.add(w);
        wheels.push(w);
      }
    } else if (agent.kind === 'truck') {
      const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.18, 1.85, 1.95)), truckCabMat);
      cab.position.set(0, 1.48, -2.25);
      cab.castShadow = true;
      root.add(cab);

      const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 0.68, 0.08)), darkGlassMat);
      windshield.position.set(0, 1.82, -3.22);
      root.add(windshield);

      const cargo = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.34, 2.15, 4.45)), truckBedMat);
      cargo.position.set(0, 1.84, 1.05);
      cargo.castShadow = true;
      cargo.receiveShadow = true;
      root.add(cargo);

      const bumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.26, 0.34, 0.24)), rimMat);
      bumper.position.set(0, 0.56, -3.24);
      root.add(bumper);

      for (const side of [-1, 1]) {
        const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.16, 0.08)), headlightMat);
        hl.position.set(side * 0.78, 0.86, -3.24);
        root.add(hl);
        addBrakeLight(0.3, 0.18, side * 0.88, 0.86, 3.28);
      }

      for (const [wx, wz] of [
        [-1.02, -2.2],
        [1.02, -2.2],
        [-1.02, 1.8],
        [1.02, 1.8],
      ]) {
        const w = makeWheelMesh(0.48, 0.28);
        w.position.set(wx, 0.48, wz);
        root.add(w);
        wheels.push(w);
      }
    } else if (agent.kind === 'coach') {
      const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.44, 1.32, 10.4)), coachRedMat);
      hull.position.set(0, 1.22, 0);
      hull.castShadow = true;
      root.add(hull);

      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.38, 1.15, 10.2)), darkGlassMat);
      cabin.position.set(0, 2.42, 0.02);
      cabin.castShadow = true;
      root.add(cabin);

      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.44, 0.28, 10.35)), coachCreamMat);
      roof.position.set(0, 3.12, 0);
      root.add(roof);

      const acPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.28, 3.2)), coachCreamMat);
      acPod.position.set(0, 3.36, -0.3);
      root.add(acPod);

      for (const side of [-1, 1]) {
        const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.2, 0.1)), headlightMat);
        hl.position.set(side * 0.82, 0.92, -5.22);
        root.add(hl);
        addBrakeLight(0.3, 0.36, side * 0.96, 1.1, 5.22);
      }

      for (const [wx, wz] of [
        [-1.12, -3.15],
        [1.12, -3.15],
        [-1.12, 3.05],
        [1.12, 3.05],
      ]) {
        const w = makeWheelMesh(0.52, 0.32);
        w.position.set(wx, 0.52, wz);
        root.add(w);
        wheels.push(w);
      }
    } else {
      const bodyMat = sedanMats[idx % sedanMats.length];
      const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 0.68, 4.28)), bodyMat);
      lower.position.set(0, 0.62, 0);
      lower.castShadow = true;
      root.add(lower);

      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.58, 0.56, 2.25)), darkGlassMat);
      cabin.position.set(0, 1.2, 0.18);
      cabin.castShadow = true;
      root.add(cabin);

      const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.08, 1.75)), bodyMat);
      roof.position.set(0, 1.5, 0.22);
      root.add(roof);

      for (const side of [-1, 1]) {
        const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.08)), headlightMat);
        hl.position.set(side * 0.65, 0.64, -2.15);
        root.add(hl);
        addBrakeLight(0.3, 0.15, side * 0.65, 0.68, 2.15);
      }

      for (const [wx, wz] of [
        [-0.86, -1.35],
        [0.86, -1.35],
        [-0.86, 1.35],
        [0.86, 1.35],
      ]) {
        const w = makeWheelMesh(0.34, 0.22);
        w.position.set(wx, 0.34, wz);
        root.add(w);
        wheels.push(w);
      }
    }

    group.add(root);
    return { agent, root, wheels, brakeMeshes };
  });

  const getWorldTransform = (
    agent: TrafficAgentState,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion,
  ) => {
    const cx = getRoadCenterX(agent.distanceMeters);
    const cy = getRoadElevation(agent.distanceMeters);
    const angle = getRoadTangentAngle(agent.distanceMeters);

    const x = cx + Math.cos(angle) * agent.laneOffsetX;
    const z = -agent.distanceMeters + Math.sin(angle) * agent.laneOffsetX;
    outPos.set(x, cy + 0.03, z);

    // Direction 1 faces -Z (-angle); Direction -1 faces +Z (-angle + PI)
    const yaw = agent.direction === 1 ? -angle : -angle + Math.PI;
    _euler.set(0, yaw, 0);
    outQuat.setFromEuler(_euler);
  };

  // Sync initial poses before first render
  entries.forEach((entry) => {
    getWorldTransform(entry.agent, _pos, _quat);
    entry.root.position.copy(_pos);
    entry.root.quaternion.copy(_quat);
  });

  const step = (dt: number, playerPos: THREE.Vector3, simTimeSeconds = 0) => {
    const playerDist = Math.max(0, -playerPos.z);
    const roadCenter = getRoadCenterX(playerDist);
    const playerLaneOffset = playerPos.x - roadCenter;

    stepTrafficFleet(agents, dt, playerDist, playerLaneOffset, simTimeSeconds);

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      getWorldTransform(entry.agent, _pos, _quat);
      entry.root.position.copy(_pos);
      entry.root.quaternion.copy(_quat);
      for (let w = 0; w < entry.wheels.length; w++) {
        entry.wheels[w].rotation.x = entry.agent.wheelSpinRad;
      }
      for (let b = 0; b < entry.brakeMeshes.length; b++) {
        entry.brakeMeshes[b].visible = entry.agent.braking;
      }
    }
  };

  const reset = (playerStartDist = 0) => {
    const initial = createInitialTrafficFleet(playerStartDist);
    for (let i = 0; i < agents.length && i < initial.length; i++) {
      Object.assign(agents[i], initial[i]);
      getWorldTransform(agents[i], _pos, _quat);
      entries[i].root.position.copy(_pos);
      entries[i].root.quaternion.copy(_quat);
      for (let w = 0; w < entries[i].wheels.length; w++) {
        entries[i].wheels[w].rotation.x = 0;
      }
      for (let b = 0; b < entries[i].brakeMeshes.length; b++) {
        entries[i].brakeMeshes[b].visible = false;
      }
    }
  };

  const setNightLighting = (nightFactor: number, rainIntensity: number) => {
    const boost = Math.max(nightFactor, rainIntensity * 0.65);
    headlightMat.emissiveIntensity = 1.4 + boost * 3.8;
    tailLightMat.emissiveIntensity = 0.45 + boost * 2.1;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    agents,
    entries,
    step,
    setNightLighting,
    reset,
    getWorldTransform,
    dispose,
  };
}
