import * as THREE from 'three';
import {
  ROAD_WIDTH_METERS,
  getRoadCenterX,
  getRoadElevation,
  getRoadTangentAngle,
} from '../vehicleMath';
import type { ModuleTracker } from './RoadBuilder';
import { TRAFFIC_INTERSECTIONS, type TrafficIntersection } from './worldZones';

export type SignalColor = 'green' | 'amber' | 'red';

export interface SignalEvaluation {
  color: SignalColor;
  remainingSeconds: number;
  crossTrafficActive: boolean;
}

export interface UpcomingSignalInfo {
  id: string;
  name: string;
  color: SignalColor;
  distanceMeters: number;
}

export interface IntersectionSignalSystem {
  update: (simTimeSeconds: number) => void;
  getSignalColor: (intersectionId: string) => SignalColor;
}

/**
 * Pure traffic light phase calculator:
 * - 0 .. 0.52 * cycle : GREEN
 * - 0.52 .. 0.65 * cycle : AMBER
 * - 0.65 .. 1.00 * cycle : RED (cross-road active during inner safe window)
 */
export function evaluateIntersectionSignal(
  intersection: TrafficIntersection,
  simTimeSeconds: number,
): SignalEvaluation {
  const cycle = Math.max(6, intersection.cycleSeconds);
  const greenEnd = cycle * 0.52;
  const amberEnd = cycle * 0.66;
  const phase =
    (((simTimeSeconds + intersection.phaseOffsetSeconds) % cycle) + cycle) % cycle;

  if (phase < greenEnd) {
    return {
      color: 'green',
      remainingSeconds: Math.max(0, greenEnd - phase),
      crossTrafficActive: false,
    };
  }
  if (phase < amberEnd) {
    return {
      color: 'amber',
      remainingSeconds: Math.max(0, amberEnd - phase),
      crossTrafficActive: false,
    };
  }
  const redElapsed = phase - amberEnd;
  const redDuration = cycle - amberEnd;
  return {
    color: 'red',
    remainingSeconds: Math.max(0, cycle - phase),
    crossTrafficActive: redElapsed > 0.6 && redElapsed < redDuration - 0.8,
  };
}

export function getUpcomingSignalForDistance(
  playerDistMeters: number,
  simTimeSeconds: number,
  intersections: TrafficIntersection[] = TRAFFIC_INTERSECTIONS,
): UpcomingSignalInfo | null {
  let closest: UpcomingSignalInfo | null = null;
  let bestDelta = Infinity;

  for (const inter of intersections) {
    const stopBarDist = inter.distanceMeters - 8.5;
    const delta = stopBarDist - playerDistMeters;
    if (delta >= -4 && delta <= 95 && delta < bestDelta) {
      bestDelta = delta;
      const evalState = evaluateIntersectionSignal(inter, simTimeSeconds);
      closest = {
        id: inter.id,
        name: inter.name,
        color: evalState.color,
        distanceMeters: Math.max(0, Math.round(delta)),
      };
    }
  }
  return closest;
}

interface SignalVisualRig {
  intersection: TrafficIntersection;
  redMat: THREE.MeshStandardMaterial;
  amberMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  crossCar: THREE.Group;
  crossCenterX: number;
  crossY: number;
  crossZ: number;
  crossAngle: number;
}

/**
 * Builds 3D perpendicular intersection roads, stop lines, cantilever signal masts,
 * glowing Red/Amber/Green lenses, and cross-traffic vehicles that wait on green.
 */
export function buildIntersectionsAndSignals(
  group: THREE.Group,
  tracker: ModuleTracker,
): IntersectionSignalSystem {
  const { trackGeo, trackMat } = tracker;

  const crossRoadMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x383d41, roughness: 0.88, metalness: 0.04 }),
  );
  const stopLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f4ec,
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b454d, roughness: 0.42, metalness: 0.65 }),
  );
  const housingMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181c1f, roughness: 0.6, metalness: 0.3 }),
  );
  const crossCarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3, metalness: 0.3 }),
  );
  const crossGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x182630, roughness: 0.15, metalness: 0.25 }),
  );
  const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.9 }));

  const crossGeo = trackGeo(new THREE.PlaneGeometry(140, 8.6).rotateX(-Math.PI / 2));
  const stopBarGeo = trackGeo(new THREE.PlaneGeometry(4.4, 0.55).rotateX(-Math.PI / 2));
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8).translate(0, 3.1, 0));
  const armGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.16, 0.16));
  const boxGeo = trackGeo(new THREE.BoxGeometry(0.55, 1.45, 0.42));
  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12).rotateX(Math.PI / 2));

  const rigs: SignalVisualRig[] = [];

  for (const inter of TRAFFIC_INTERSECTIONS) {
    const d = inter.distanceMeters;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    // Cross road asphalt ribbon underneath main highway asphalt (+0.015 so main stripes win cleanly)
    const crossRoad = new THREE.Mesh(crossGeo, crossRoadMat);
    crossRoad.position.set(cx, cy + 0.015, -d);
    crossRoad.rotation.y = -angle;
    crossRoad.receiveShadow = true;
    group.add(crossRoad);

    // Stop bars for left lane (-X at d - 8.5) and right lane (+X at d + 8.5)
    for (const dir of [-1, 1]) {
      const sd = d + dir * 8.5;
      const sx = getRoadCenterX(sd);
      const sy = getRoadElevation(sd);
      const sang = getRoadTangentAngle(sd);
      const laneOff = dir === -1 ? -2.5 : 2.5;
      const bar = new THREE.Mesh(stopBarGeo, stopLineMat);
      bar.position.set(sx + Math.cos(sang) * laneOff, sy + 0.042, -sd + Math.sin(sang) * laneOff);
      bar.rotation.y = -sang;
      group.add(bar);
    }

    // Shared Red/Amber/Green materials per intersection so updates stay O(1)
    const redMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b1111, emissive: 0xff2a2a, emissiveIntensity: 0.08 }),
    );
    const amberMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x3b2a0a, emissive: 0xffb703, emissiveIntensity: 0.08 }),
    );
    const greenMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0d361d, emissive: 0x22c55e, emissiveIntensity: 2.2 }),
    );

    // Dual cantilever traffic signal poles flanking the junction
    for (const side of [-1, 1]) {
      const pd = d + side * 7.8;
      const px = getRoadCenterX(pd) + Math.cos(angle) * side * (ROAD_WIDTH_METERS * 0.5 + 1.4);
      const pz = -pd + Math.sin(angle) * side * (ROAD_WIDTH_METERS * 0.5 + 1.4);
      const py = getRoadElevation(pd);

      const mast = new THREE.Group();
      mast.position.set(px, py - 0.1, pz);
      mast.rotation.y = -angle + (side === 1 ? Math.PI : 0);

      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.castShadow = true;
      mast.add(pole);

      const arm = new THREE.Mesh(armGeo, steelMat);
      arm.position.set(1.9, 5.8, 0);
      mast.add(arm);

      const head = new THREE.Mesh(boxGeo, housingMat);
      head.position.set(3.2, 5.4, 0);
      mast.add(head);

      const rLens = new THREE.Mesh(lensGeo, redMat);
      rLens.position.set(3.2, 5.85, 0.22);
      const aLens = new THREE.Mesh(lensGeo, amberMat);
      aLens.position.set(3.2, 5.4, 0.22);
      const gLens = new THREE.Mesh(lensGeo, greenMat);
      gLens.position.set(3.2, 4.95, 0.22);
      mast.add(rLens, aLens, gLens);

      group.add(mast);
    }

    // Waiting/crossing side-street car on the perpendicular cross-road
    const crossCar = new THREE.Group();
    const carBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.65, 3.9)), crossCarMat);
    carBody.position.y = 0.58;
    carBody.castShadow = true;
    const carCabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.54, 2.0)), crossGlassMat);
    carCabin.position.set(0, 1.15, 0.12);
    crossCar.add(carBody, carCabin);
    const wGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10).rotateZ(Math.PI / 2));
    for (const [wx, wz] of [
      [-0.82, -1.2],
      [0.82, -1.2],
      [-0.82, 1.2],
      [0.82, 1.2],
    ]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.32, wz);
      crossCar.add(w);
    }
    crossCar.rotation.y = -angle - Math.PI / 2;
    group.add(crossCar);

    rigs.push({
      intersection: inter,
      redMat,
      amberMat,
      greenMat,
      crossCar,
      crossCenterX: cx,
      crossY: cy + 0.02,
      crossZ: -d,
      crossAngle: angle,
    });
  }

  const latestColors = new Map<string, SignalColor>();

  const update = (simTimeSeconds: number) => {
    for (const rig of rigs) {
      const state = evaluateIntersectionSignal(rig.intersection, simTimeSeconds);
      latestColors.set(rig.intersection.id, state.color);

      rig.redMat.emissiveIntensity = state.color === 'red' ? 2.8 : 0.08;
      rig.amberMat.emissiveIntensity = state.color === 'amber' ? 2.8 : 0.08;
      rig.greenMat.emissiveIntensity = state.color === 'green' ? 2.5 : 0.08;

      // Cross-street vehicle waits cleanly behind the curb on highway Green/Amber, crosses smoothly on Red
      const cycle = Math.max(6, rig.intersection.cycleSeconds);
      const amberEnd = cycle * 0.66;
      const phase =
        (((simTimeSeconds + rig.intersection.phaseOffsetSeconds) % cycle) + cycle) % cycle;

      let lateralOffset = -12.5; // Parked politely behind left cross-street stop bar
      if (state.color === 'red') {
        const redFrac = Math.min(1, Math.max(0, (phase - amberEnd) / (cycle - amberEnd)));
        lateralOffset = THREE.MathUtils.lerp(-12.5, 16.5, redFrac);
      }

      rig.crossCar.position.set(
        rig.crossCenterX + Math.cos(rig.crossAngle) * lateralOffset,
        rig.crossY,
        rig.crossZ + Math.sin(rig.crossAngle) * lateralOffset,
      );
    }
  };

  update(0);

  return {
    update,
    getSignalColor: (id: string) => latestColors.get(id) ?? 'green',
  };
}
