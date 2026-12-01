import * as THREE from 'three';
import type { ComputedAtmosphere } from '../atmosphere/atmosphereMath';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';
import { getRoadCenterX, getRoadElevation, getRoadTangentAngle } from '../vehicleMath';
import { buildRoadAndTerrain, type ModuleTracker, type RoadColliderData } from './RoadBuilder';
import {
  buildAgriculturePondsAndCanals,
  buildBridgesAndStops,
  buildInfrastructureAndSignage,
  buildMarketsAndTeaStalls,
  buildUrbanAndVillageBuildings,
  buildVegetation,
  type StaticBoxObstacle,
} from './SceneryModules';
import { buildTrafficSystem, type TrafficSystem } from './TrafficSystem';
import {
  buildIntersectionsAndSignals,
  type IntersectionSignalSystem,
} from './trafficSignals';
import {
  buildPassengerWorldSystem,
  type PassengerWorldSystem,
} from './PassengerSystem';
import {
  buildFuelStationWorldSystem,
  type FuelStationWorldSystem,
} from './FuelStationSystem';

export type { RoadColliderData, StaticBoxObstacle };

export interface BangladeshWorldAssets {
  group: THREE.Group;
  roadCollider: RoadColliderData;
  obstacles: StaticBoxObstacle[];
  trafficSystem: TrafficSystem;
  signalSystem: IntersectionSignalSystem;
  passengerSystem: PassengerWorldSystem;
  fuelStationSystem: FuelStationWorldSystem;
  updateAtmosphere: (simTimeSeconds: number, atmos: ComputedAtmosphere) => void;
  dispose: () => void;
}

/**
 * Modular Bangladesh N1-inspired driving world orchestrator.
 * Composes reusable road/terrain, urban & village architecture, markets & tea stalls,
 * agriculture/ponds/canals, instanced vegetation, utility poles & billboards,
 * bridges & bus stops, signaled intersections, passenger pickup bays, fuel stations, and left-hand traffic.
 */
export function buildBangladeshWorld(textures: ProceduralTextureSet): BangladeshWorldAssets {
  const group = new THREE.Group();
  group.name = 'BangladeshHighwayWorld';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const obstacles: StaticBoxObstacle[] = [];

  const tracker: ModuleTracker = {
    trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    },
    trackMat: <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    },
  };

  // 1. Road ribbon, urban concrete sidewalks, red/white curbs, crosswalks & terrain
  const { roadCollider, updateWetness } = buildRoadAndTerrain(group, textures, tracker);

  // 2. Concrete & brick multi-story houses + village tin-roof cottages
  const buildingsEnv = buildUrbanAndVillageBuildings(group, textures, tracker);

  // 3. Roadside bazar shops & cozy Chayer Dokan tea stalls
  const marketsEnv = buildMarketsAndTeaStalls(group, textures, tracker);

  // 4. Segmented rice paddy fields, village pukur ponds & khal canals with box culverts
  const waterEnv = buildAgriculturePondsAndCanals(group, textures, tracker, obstacles);

  // 5. Instanced rain/mango trees, 7-frond coconut palms & banana groves
  const vegetationEnv = buildVegetation(group, tracker);

  // 6. Concrete electric poles, catenary wires, streetlamps, road signs & billboards
  const infraEnv = buildInfrastructureAndSignage(group, textures, tracker);

  // 7. Meghna River steel-truss bridge, highway gantries & left-curb bus stops / terminals
  const bridgeEnv = buildBridgesAndStops(group, textures, tracker, obstacles);

  // 8. Signaled cross-road intersections with dynamic Red/Amber/Green lights & cross-traffic
  const signalSystem = buildIntersectionsAndSignals(group, tracker);

  // 9. Designated pickup zones & animated waiting/boarding/alighting 3D passengers
  const passengerSystem = buildPassengerWorldSystem();
  group.add(passengerSystem.group);

  // 10. Roadside Bangladeshi Highway Fuel Stations (Padma Oil & Meghna Petroleum)
  const fuelStationSystem = buildFuelStationWorldSystem(textures);
  group.add(fuelStationSystem.group);

  // 11. Authentic left-hand traffic fleet (buses, trucks, cars, CNGs, motorcycles & rickshaws)
  const trafficSystem = buildTrafficSystem(textures);
  group.add(trafficSystem.group);

  // 12. Parked green Bangladeshi CNG auto-rickshaws waiting near left-curb bus stops
  addParkedStandCngs(group, tracker);

  const updateAtmosphere = (simTimeSeconds: number, atmos: ComputedAtmosphere) => {
    updateWetness(atmos.wetnessRatio, simTimeSeconds);
    vegetationEnv.updateWind(simTimeSeconds, atmos.windStrength);
    waterEnv.updateWater(simTimeSeconds, atmos.windStrength, atmos.nightFactor);
    bridgeEnv.updateRiver(simTimeSeconds, atmos.windStrength, atmos.nightFactor);
    buildingsEnv.setNightGlow(atmos.streetNightGlow);
    marketsEnv.setNightGlow(atmos.streetNightGlow);
    infraEnv.setNightGlow(atmos.streetNightGlow);
    trafficSystem.setNightLighting(atmos.nightFactor, atmos.rainIntensity);
  };

  return {
    group,
    roadCollider,
    obstacles,
    trafficSystem,
    signalSystem,
    passengerSystem,
    fuelStationSystem,
    updateAtmosphere,
    dispose() {
      trafficSystem.dispose();
      passengerSystem.dispose();
      fuelStationSystem.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function addParkedStandCngs(group: THREE.Group, tracker: ModuleTracker): void {
  const { trackGeo, trackMat } = tracker;
  const cngGreenMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x137a46, roughness: 0.38, metalness: 0.22 }),
  );
  const cngCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2521, roughness: 0.85 }),
  );
  const cngWheelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.9 }),
  );

  const cBodyGeo = trackGeo(new THREE.BoxGeometry(1.3, 0.82, 2.45));
  const cCanopyGeo = trackGeo(new THREE.BoxGeometry(1.26, 0.72, 1.95));
  const cWheelGeo = trackGeo(
    new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12).rotateZ(Math.PI / 2),
  );

  const cngDistances = [128, 506, 1086, 1666, 2180];
  for (const cd of cngDistances) {
    const cx = getRoadCenterX(cd);
    const cy = getRoadElevation(cd);
    const angle = getRoadTangentAngle(cd);

    const cng = new THREE.Group();
    const x = cx - Math.cos(angle) * 8.6;
    const z = -cd - Math.sin(angle) * 8.6;
    cng.position.set(x, cy - 0.1, z);
    cng.rotation.y = -angle - 0.08;

    const cBody = new THREE.Mesh(cBodyGeo, cngGreenMat);
    cBody.position.set(0, 0.62, 0);
    cBody.castShadow = true;
    cng.add(cBody);

    const cCanopy = new THREE.Mesh(cCanopyGeo, cngCanopyMat);
    cCanopy.position.set(0, 1.34, 0.15);
    cCanopy.castShadow = true;
    cng.add(cCanopy);

    for (const [wx, wz] of [
      [0, -0.95],
      [-0.58, 0.85],
      [0.58, 0.85],
    ]) {
      const w = new THREE.Mesh(cWheelGeo, cngWheelMat);
      w.position.set(wx, 0.24, wz);
      cng.add(w);
    }

    group.add(cng);
  }
}
