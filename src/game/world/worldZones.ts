import { HIGHWAY_LENGTH_METERS, ROUTE_FINISH_METERS } from '../vehicleMath';

export type ZoneBiome = 'urban' | 'market' | 'village' | 'rural' | 'bridge';

export interface RoadZone {
  id: string;
  name: string;
  biome: ZoneBiome;
  startMeters: number;
  endMeters: number;
  hasUrbanCurbs: boolean;
  hasStreetLights: boolean;
  hasCrosswalk?: number;
}

export interface CanalCrossing {
  id: string;
  centerMeters: number;
  widthMeters: number;
}

export interface PondLocation {
  id: string;
  centerMeters: number;
  side: -1 | 1;
  offsetMeters: number;
  width: number;
  length: number;
}

export interface BillboardPlacement {
  id: string;
  distanceMeters: number;
  side: -1 | 1;
  offsetMeters: number;
  textureIndex: number;
}

export const ROAD_ZONES: RoadZone[] = [
  {
    id: 'dhaka_jatrabari',
    name: 'Dhaka Jatrabari Approach',
    biome: 'urban',
    startMeters: -180,
    endMeters: 250,
    hasUrbanCurbs: true,
    hasStreetLights: true,
    hasCrosswalk: 95,
  },
  {
    id: 'shonir_akhra_paddy',
    name: 'Shonir Akhra Paddy Plains',
    biome: 'rural',
    startMeters: 250,
    endMeters: 440,
    hasUrbanCurbs: false,
    hasStreetLights: false,
  },
  {
    id: 'kanchpur_bazar',
    name: 'Kanchpur Mor Bazar',
    biome: 'market',
    startMeters: 440,
    endMeters: 640,
    hasUrbanCurbs: true,
    hasStreetLights: true,
    hasCrosswalk: 545,
  },
  {
    id: 'sonargaon_village',
    name: 'Sonargaon Rural Village',
    biome: 'village',
    startMeters: 640,
    endMeters: 890,
    hasUrbanCurbs: false,
    hasStreetLights: false,
  },
  {
    id: 'meghna_bridge',
    name: 'Meghna River Bridge',
    biome: 'bridge',
    startMeters: 890,
    endMeters: 1068,
    hasUrbanCurbs: false,
    hasStreetLights: true,
  },
  {
    id: 'meghna_ghat_market',
    name: 'Meghna Ghat Market',
    biome: 'market',
    startMeters: 1068,
    endMeters: 1300,
    hasUrbanCurbs: true,
    hasStreetLights: true,
  },
  {
    id: 'daudkandi_fields',
    name: 'Daudkandi Agricultural Fields',
    biome: 'rural',
    startMeters: 1300,
    endMeters: 1560,
    hasUrbanCurbs: false,
    hasStreetLights: false,
  },
  {
    id: 'comilla_urban',
    name: 'Comilla Bypass Urban Strip',
    biome: 'urban',
    startMeters: 1560,
    endMeters: 1840,
    hasUrbanCurbs: true,
    hasStreetLights: true,
    hasCrosswalk: 1705,
  },
  {
    id: 'feni_village',
    name: 'Chauddagram Village & Stalls',
    biome: 'village',
    startMeters: 1840,
    endMeters: 2060,
    hasUrbanCurbs: false,
    hasStreetLights: false,
  },
  {
    id: 'chattogram_gate',
    name: 'Chattogram City Approach',
    biome: 'urban',
    startMeters: 2060,
    endMeters: HIGHWAY_LENGTH_METERS + 90,
    hasUrbanCurbs: true,
    hasStreetLights: true,
    hasCrosswalk: 2150,
  },
];

export const CANAL_CROSSINGS: CanalCrossing[] = [
  { id: 'khal_north', centerMeters: 376, widthMeters: 16 },
  { id: 'khal_daudkandi', centerMeters: 1418, widthMeters: 18 },
];

export const POND_LOCATIONS: PondLocation[] = [
  { id: 'pond_1', centerMeters: 318, side: 1, offsetMeters: 24, width: 18, length: 24 },
  { id: 'pond_2', centerMeters: 745, side: -1, offsetMeters: 23, width: 20, length: 26 },
  { id: 'pond_3', centerMeters: 1352, side: -1, offsetMeters: 25, width: 20, length: 24 },
  { id: 'pond_4', centerMeters: 1935, side: 1, offsetMeters: 23, width: 18, length: 24 },
];

export const BILLBOARD_PLACEMENTS: BillboardPlacement[] = [
  { id: 'bb_1', distanceMeters: 52, side: 1, offsetMeters: 14.5, textureIndex: 0 },
  { id: 'bb_2', distanceMeters: 468, side: -1, offsetMeters: 16.5, textureIndex: 1 },
  { id: 'bb_3', distanceMeters: 1185, side: 1, offsetMeters: 15.5, textureIndex: 2 },
  { id: 'bb_4', distanceMeters: 1615, side: -1, offsetMeters: 16.5, textureIndex: 0 },
  { id: 'bb_5', distanceMeters: ROUTE_FINISH_METERS - 90, side: 1, offsetMeters: 15.0, textureIndex: 1 },
];

export interface TrafficIntersection {
  id: string;
  name: string;
  distanceMeters: number;
  cycleSeconds: number;
  phaseOffsetSeconds: number;
}

export interface PassengerStopSpec {
  id: string;
  name: string;
  banglaLabel: string;
  zDistance: number;
  kind: 'terminal' | 'stop';
  waitingCount: number;
  farePerPassenger: number;
  alightRatio: number;
}

export const TRAFFIC_INTERSECTIONS: TrafficIntersection[] = [
  {
    id: 'dhaka_jatrabari_mor',
    name: 'Jatrabari Crossing',
    distanceMeters: 152,
    cycleSeconds: 18,
    phaseOffsetSeconds: 0,
  },
  {
    id: 'kanchpur_signal',
    name: 'Kanchpur Crossing',
    distanceMeters: 578,
    cycleSeconds: 20,
    phaseOffsetSeconds: 6,
  },
  {
    id: 'comilla_crossing',
    name: 'Comilla Bypass Crossing',
    distanceMeters: 1735,
    cycleSeconds: 18,
    phaseOffsetSeconds: 11,
  },
];

export const PASSENGER_STOPS: PassengerStopSpec[] = [
  {
    id: 'dhaka_terminal',
    name: 'Dhaka Jatrabari Terminal',
    banglaLabel: 'ঢাকা যাত্রাবাড়ী টার্মিনাল',
    zDistance: 24,
    kind: 'terminal',
    waitingCount: 8,
    farePerPassenger: 120,
    alightRatio: 0,
  },
  {
    id: 'kanchpur',
    name: 'Kanchpur Mor',
    banglaLabel: 'কাঁচপুর মোড়',
    zDistance: 520,
    kind: 'stop',
    waitingCount: 6,
    farePerPassenger: 95,
    alightRatio: 0.35,
  },
  {
    id: 'meghna',
    name: 'Meghna Ghat',
    banglaLabel: 'মেঘনা ঘাট',
    zDistance: 1100,
    kind: 'stop',
    waitingCount: 5,
    farePerPassenger: 80,
    alightRatio: 0.45,
  },
  {
    id: 'comilla',
    name: 'Comilla Bypass',
    banglaLabel: 'কুমিল্লা বাইপাস',
    zDistance: 1680,
    kind: 'stop',
    waitingCount: 5,
    farePerPassenger: 60,
    alightRatio: 0.55,
  },
  {
    id: 'chattogram_terminal',
    name: 'Chattogram Terminal',
    banglaLabel: 'চট্টগ্রাম টার্মিনাল',
    zDistance: ROUTE_FINISH_METERS - 14,
    kind: 'terminal',
    waitingCount: 0,
    farePerPassenger: 0,
    alightRatio: 1.0,
  },
];

export const LEFT_LANE_OFFSET_X = -2.45; // Forward traffic (moving toward -Z)
export const LEFT_SLOW_LANE_OFFSET_X = -3.75; // Slow rickshaws hugging left edge
export const RIGHT_LANE_OFFSET_X = 2.45; // Oncoming traffic (moving toward +Z)
export const RIGHT_SLOW_LANE_OFFSET_X = 3.75; // Oncoming slow rickshaws hugging right edge

export function getZoneAtDistance(distanceMeters: number, zones: RoadZone[] = ROAD_ZONES): RoadZone {
  for (const zone of zones) {
    if (distanceMeters >= zone.startMeters && distanceMeters < zone.endMeters) {
      return zone;
    }
  }
  return zones[zones.length - 1];
}

export function isWaterChannelAtDistance(distanceMeters: number): boolean {
  if (distanceMeters >= 896 && distanceMeters <= 1062) return true;
  for (const canal of CANAL_CROSSINGS) {
    const half = canal.widthMeters * 0.5 + 3;
    if (Math.abs(distanceMeters - canal.centerMeters) <= half) {
      return true;
    }
  }
  return false;
}
