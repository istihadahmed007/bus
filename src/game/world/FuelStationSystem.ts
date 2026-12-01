import * as THREE from 'three';
import { FUEL_PRICE_PER_LITER_BDT } from '../career/careerCatalog';
import type { ProceduralTextureSet } from '../textures/proceduralTextures';
import { getRoadCenterX, getRoadElevation, getRoadTangentAngle } from '../vehicleMath';
import { LEFT_LANE_OFFSET_X } from './worldZones';

export interface FuelStationSpec {
  id: string;
  name: string;
  zDistance: number;
}

export const FUEL_STATIONS: FuelStationSpec[] = [
  { id: 'padma_oil_shonir_akhra', name: 'Padma Oil Filling Station', zDistance: 295 },
  { id: 'meghna_fuel_daudkandi', name: 'Meghna Petroleum Daudkandi', zDistance: 1485 },
];

const FUEL_ZONE_HALF_LENGTH = 10.5;
const FUEL_ZONE_HALF_WIDTH = 3.2;
const FUEL_STOP_SPEED_KMH = 4.0;
const REFUEL_RATE_LITERS_PER_SEC = 28;

export interface FuelStationManagerState {
  activeStationId: string | null;
  activeStationName: string | null;
  inFuelZone: boolean;
  isStoppedInFuelZone: boolean;
  isRefueling: boolean;
  promptText: string | null;
}

export interface FuelStepResult {
  litersAdded: number;
  costBdt: number;
  promptText: string | null;
  inFuelZone: boolean;
  isStoppedInFuelZone: boolean;
}

export function createInitialFuelStationState(): FuelStationManagerState {
  return {
    activeStationId: null,
    activeStationName: null,
    inFuelZone: false,
    isStoppedInFuelZone: false,
    isRefueling: false,
    promptText: null,
  };
}

export function stepFuelStationManager(
  state: FuelStationManagerState,
  dt: number,
  busDistMeters: number,
  busLaneOffsetX: number,
  speedKmh: number,
  refuelRequested: boolean,
  fuelLiters: number,
  maxFuelLiters: number,
  moneyBdt: number,
): FuelStepResult {
  let matched: FuelStationSpec | null = null;
  for (const station of FUEL_STATIONS) {
    if (
      Math.abs(busDistMeters - station.zDistance) <= FUEL_ZONE_HALF_LENGTH &&
      Math.abs(busLaneOffsetX - LEFT_LANE_OFFSET_X) <= FUEL_ZONE_HALF_WIDTH
    ) {
      matched = station;
      break;
    }
  }

  if (!matched) {
    state.activeStationId = null;
    state.activeStationName = null;
    state.inFuelZone = false;
    state.isStoppedInFuelZone = false;
    state.isRefueling = false;
    state.promptText = null;
    return {
      litersAdded: 0,
      costBdt: 0,
      promptText: null,
      inFuelZone: false,
      isStoppedInFuelZone: false,
    };
  }

  const isStopped = Math.abs(speedKmh) <= FUEL_STOP_SPEED_KMH;
  state.activeStationId = matched.id;
  state.activeStationName = matched.name;
  state.inFuelZone = true;
  state.isStoppedInFuelZone = isStopped;

  if (!isStopped) {
    state.isRefueling = false;
    state.promptText = `${matched.name} — Stop in fuel bay to refuel (৳${FUEL_PRICE_PER_LITER_BDT}/L)`;
    return {
      litersAdded: 0,
      costBdt: 0,
      promptText: state.promptText,
      inFuelZone: true,
      isStoppedInFuelZone: false,
    };
  }

  const needed = Math.max(0, maxFuelLiters - fuelLiters);
  if (needed <= 0.25) {
    state.isRefueling = false;
    state.promptText = `${matched.name} — Tank Full (${Math.round(fuelLiters)} / ${maxFuelLiters} L)`;
    return {
      litersAdded: 0,
      costBdt: 0,
      promptText: state.promptText,
      inFuelZone: true,
      isStoppedInFuelZone: true,
    };
  }

  if (!refuelRequested) {
    state.isRefueling = false;
    state.promptText = `${matched.name} — Hold/Press [F] to Refuel (৳${FUEL_PRICE_PER_LITER_BDT}/L)`;
    return {
      litersAdded: 0,
      costBdt: 0,
      promptText: state.promptText,
      inFuelZone: true,
      isStoppedInFuelZone: true,
    };
  }

  const maxAffordableLiters = moneyBdt / FUEL_PRICE_PER_LITER_BDT;
  const rawStepLiters = Math.min(needed, REFUEL_RATE_LITERS_PER_SEC * Math.max(0, dt));
  const litersAdded = Math.min(rawStepLiters, maxAffordableLiters);
  const costBdt = litersAdded * FUEL_PRICE_PER_LITER_BDT;

  if (litersAdded <= 0.001) {
    state.isRefueling = false;
    state.promptText = `${matched.name} — Insufficient funds for fuel`;
    return {
      litersAdded: 0,
      costBdt: 0,
      promptText: state.promptText,
      inFuelZone: true,
      isStoppedInFuelZone: true,
    };
  }

  state.isRefueling = true;
  state.promptText = `${matched.name} — Refueling ${Math.round(fuelLiters + litersAdded)} / ${maxFuelLiters} L`;
  return {
    litersAdded,
    costBdt,
    promptText: state.promptText,
    inFuelZone: true,
    isStoppedInFuelZone: true,
  };
}

export interface FuelStationWorldSystem {
  group: THREE.Group;
  state: FuelStationManagerState;
  step: (
    dt: number,
    busPos: THREE.Vector3,
    speedKmh: number,
    refuelRequested: boolean,
    fuelLiters: number,
    maxFuelLiters: number,
    moneyBdt: number,
  ) => FuelStepResult;
  dispose: () => void;
}

export function buildFuelStationWorldSystem(textures: ProceduralTextureSet): FuelStationWorldSystem {
  const group = new THREE.Group();
  group.name = 'FuelStationWorldSystem';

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

  const apronMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c8284, roughness: 0.88 }));
  const canopyRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xededeb, roughness: 0.45, metalness: 0.25 }),
  );
  const fasciaRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa4161a, roughness: 0.38, metalness: 0.15 }),
  );
  const fasciaGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5c233, roughness: 0.35, metalness: 0.25 }),
  );
  const steelColMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9dee3, roughness: 0.32, metalness: 0.65 }),
  );
  const pumpBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, metalness: 0.2 }),
  );
  const pumpScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d261b,
      emissive: 0x22c55e,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
  );
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fuelStationSignTexture,
      roughness: 0.42,
    }),
  );

  const sideBarGeo = trackGeo(new THREE.PlaneGeometry(0.24, 17.0).rotateX(-Math.PI / 2));
  const endBarGeo = trackGeo(new THREE.PlaneGeometry(3.5, 0.28).rotateX(-Math.PI / 2));
  const apronGeo = trackGeo(new THREE.BoxGeometry(10.5, 0.18, 22.0));
  const canopyGeo = trackGeo(new THREE.BoxGeometry(9.8, 0.48, 17.5));
  const canopyTrimGeo = trackGeo(new THREE.BoxGeometry(10.0, 0.18, 17.7));
  const colGeo = trackGeo(new THREE.BoxGeometry(0.42, 4.7, 0.42));
  const islandGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.24, 5.2));
  const pumpGeo = trackGeo(new THREE.BoxGeometry(0.66, 1.55, 0.82));
  const pumpScreenGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.32));
  const signBoardGeo = trackGeo(new THREE.BoxGeometry(0.22, 1.35, 6.4));
  const boothGeo = trackGeo(new THREE.BoxGeometry(3.4, 2.9, 5.2));

  const state = createInitialFuelStationState();
  const bayMats: Array<{ stationId: string; mat: THREE.MeshStandardMaterial }> = [];

  for (const station of FUEL_STATIONS) {
    const d = station.zDistance;
    const cx = getRoadCenterX(d);
    const cy = getRoadElevation(d);
    const angle = getRoadTangentAngle(d);

    // Forecourt station complex sits off the left curb (-X = -12.6m)
    const stationGroup = new THREE.Group();
    stationGroup.position.set(cx - Math.cos(angle) * 12.6, cy - 0.16, -d - Math.sin(angle) * 12.6);
    stationGroup.rotation.y = -angle;

    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(0, 0.09, 0);
    apron.receiveShadow = true;
    stationGroup.add(apron);

    const canopy = new THREE.Mesh(canopyGeo, canopyRoofMat);
    canopy.position.set(0.4, 4.95, 0);
    canopy.castShadow = true;
    stationGroup.add(canopy);

    const fascia = new THREE.Mesh(canopyTrimGeo, fasciaRedMat);
    fascia.position.set(0.4, 4.72, 0);
    stationGroup.add(fascia);

    const goldRibbon = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(10.04, 0.09, 17.74)),
      fasciaGoldMat,
    );
    goldRibbon.position.set(0.4, 4.56, 0);
    stationGroup.add(goldRibbon);

    // Illuminated roadside Padma Oil sign facing highway
    const fasciaSign = new THREE.Mesh(signBoardGeo, [
      signMat,
      signMat,
      fasciaRedMat,
      fasciaRedMat,
      fasciaRedMat,
      fasciaRedMat,
    ]);
    fasciaSign.position.set(5.45, 5.1, 0);
    stationGroup.add(fasciaSign);

    for (const cz of [-5.2, 5.2]) {
      for (const sx of [-2.4, 2.2]) {
        const col = new THREE.Mesh(colGeo, steelColMat);
        col.position.set(sx, 2.35, cz);
        col.castShadow = true;
        stationGroup.add(col);
      }
    }

    // Two fuel pump islands
    for (const pz of [-2.8, 2.8]) {
      const island = new THREE.Mesh(islandGeo, apronMat);
      island.position.set(1.3, 0.22, pz);
      stationGroup.add(island);

      const pump = new THREE.Mesh(pumpGeo, pumpBodyMat);
      pump.position.set(1.3, 1.05, pz);
      pump.castShadow = true;
      stationGroup.add(pump);

      const screen = new THREE.Mesh(pumpScreenGeo, pumpScreenMat);
      screen.position.set(1.64, 1.32, pz);
      screen.rotation.y = Math.PI / 2;
      stationGroup.add(screen);
    }

    // Small cashier / service office
    const booth = new THREE.Mesh(boothGeo, canopyRoofMat);
    booth.position.set(-3.4, 1.55, 0);
    booth.castShadow = true;
    stationGroup.add(booth);

    group.add(stationGroup);

    // Glowing highway-side refuel zone frame in the left lane (-2.45m) right next to the pumps
    const bayMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.75,
        roughness: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );

    const bayX = cx + Math.cos(angle) * LEFT_LANE_OFFSET_X;
    const bayZ = -d + Math.sin(angle) * LEFT_LANE_OFFSET_X;
    const bayGroup = new THREE.Group();
    bayGroup.position.set(bayX, cy + 0.052, bayZ);
    bayGroup.rotation.y = -angle;

    for (const sx of [-1.75, 1.75]) {
      const bar = new THREE.Mesh(sideBarGeo, bayMat);
      bar.position.x = sx;
      bayGroup.add(bar);
    }
    for (const sz of [-8.5, 8.5]) {
      const bar = new THREE.Mesh(endBarGeo, bayMat);
      bar.position.z = sz;
      bayGroup.add(bar);
    }
    group.add(bayGroup);

    bayMats.push({ stationId: station.id, mat: bayMat });
  }

  const step = (
    dt: number,
    busPos: THREE.Vector3,
    speedKmh: number,
    refuelRequested: boolean,
    fuelLiters: number,
    maxFuelLiters: number,
    moneyBdt: number,
  ): FuelStepResult => {
    const busDist = Math.max(0, -busPos.z);
    const busLaneOffsetX = busPos.x - getRoadCenterX(busDist);

    const result = stepFuelStationManager(
      state,
      dt,
      busDist,
      busLaneOffsetX,
      speedKmh,
      refuelRequested,
      fuelLiters,
      maxFuelLiters,
      moneyBdt,
    );

    for (const bm of bayMats) {
      const active = state.activeStationId === bm.stationId;
      if (active && state.isRefueling) {
        bm.mat.color.setHex(0x22c55e);
        bm.mat.emissive.setHex(0x22c55e);
        bm.mat.emissiveIntensity = 1.9;
      } else if (active && state.isStoppedInFuelZone) {
        bm.mat.color.setHex(0x38bdf8);
        bm.mat.emissive.setHex(0x38bdf8);
        bm.mat.emissiveIntensity = 1.5;
      } else if (active) {
        bm.mat.color.setHex(0xfacc15);
        bm.mat.emissive.setHex(0xfacc15);
        bm.mat.emissiveIntensity = 1.2;
      } else {
        bm.mat.color.setHex(0x38bdf8);
        bm.mat.emissive.setHex(0x38bdf8);
        bm.mat.emissiveIntensity = 0.6;
      }
    }

    return result;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    state,
    step,
    dispose,
  };
}
