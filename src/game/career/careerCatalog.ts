export interface BusLiveryPalette {
  bodyHex: number;
  roofHex: number;
  accentHex: number;
  stripeHex: number;
  bodyCss: string;
  roofCss: string;
  accentCss: string;
  stripeCss: string;
  badgeText: string;
  subtitleText: string;
  plateNumber: string;
}

export interface CareerBusSpec {
  id: string;
  name: string;
  banglaName: string;
  modelCode: string;
  priceBdt: number;
  unlockLevel: number;
  seatCapacity: number;
  fuelCapacityLiters: number;
  basePowerMult: number;
  baseBrakeMult: number;
  fuelEfficiencyMult: number; // >1 means better fuel economy (burns less per km)
  armorMult: number; // >1 means less damage taken on impacts
  fareBonusMult: number;
  description: string;
  livery: BusLiveryPalette;
}

export interface CareerRouteSpec {
  id: string;
  name: string;
  banglaName: string;
  unlockLevel: number;
  spawnDistMeters: number;
  departureStopId: string;
  destinationStopId: string;
  activeStopIds: string[];
  distanceKmLabel: string;
  missionRewardBdt: number;
  xpReward: number;
  fareMultiplier: number;
  summary: string;
}

export const FUEL_PRICE_PER_LITER_BDT = 8;
export const REPAIR_COST_PER_PCT_BDT = 12;
export const MAX_UPGRADE_LEVEL = 3;

export const CAREER_BUSES: CareerBusSpec[] = [
  {
    id: 'bangla_express',
    name: 'Bangla Express AC',
    banglaName: 'বাংলা এক্সপ্রেস এসি',
    modelCode: 'Hino 1J Intercity',
    priceBdt: 0,
    unlockLevel: 1,
    seatCapacity: 40,
    fuelCapacityLiters: 180,
    basePowerMult: 1.0,
    baseBrakeMult: 1.0,
    fuelEfficiencyMult: 1.0,
    armorMult: 1.0,
    fareBonusMult: 1.0,
    description: 'Dependable Dhaka–Chattogram green emerald AC coach.',
    livery: {
      bodyHex: 0x0b5e3c,
      roofHex: 0xf1ece0,
      accentHex: 0xc82333,
      stripeHex: 0xe9b232,
      bodyCss: '#0b5c3a',
      roofCss: '#f3efe2',
      accentCss: '#c82333',
      stripeCss: '#e9b232',
      badgeText: 'BANGLA EXPRESS',
      subtitleText: 'DHAKA  •  COMILLA  •  CHATTOGRAM   |   AC COACH',
      plateNumber: '15 - 4821',
    },
  },
  {
    id: 'padma_classic',
    name: 'Padma Paribahan Hino AK',
    banglaName: 'পদ্মা পরিবহন',
    modelCode: 'Hino AK1J Classic',
    priceBdt: 2200,
    unlockLevel: 1,
    seatCapacity: 44,
    fuelCapacityLiters: 210,
    basePowerMult: 1.08,
    baseBrakeMult: 1.08,
    fuelEfficiencyMult: 1.1,
    armorMult: 1.2,
    fareBonusMult: 1.1,
    description: 'Reinforced highway coach with larger fuel tank and tougher chassis.',
    livery: {
      bodyHex: 0x164682,
      roofHex: 0xf4f6f8,
      accentHex: 0xf59e0b,
      stripeHex: 0x38bdf8,
      bodyCss: '#164682',
      roofCss: '#f4f6f8',
      accentCss: '#d97706',
      stripeCss: '#38bdf8',
      badgeText: 'PADMA PARIBAHAN',
      subtitleText: 'DHAKA  •  MEGHNA  •  CUMILLA   |   HIGHWAY CRUISER',
      plateNumber: '14 - 7209',
    },
  },
  {
    id: 'green_volvo',
    name: 'Shohagh Green Volvo B8R',
    banglaName: 'সোহগ ভলভো বি৮আর',
    modelCode: 'Volvo B8R Euro-5',
    priceBdt: 5200,
    unlockLevel: 2,
    seatCapacity: 48,
    fuelCapacityLiters: 240,
    basePowerMult: 1.18,
    baseBrakeMult: 1.18,
    fuelEfficiencyMult: 1.22,
    armorMult: 1.25,
    fareBonusMult: 1.25,
    description: 'High-torque European air-suspension coach with premium ticket yield.',
    livery: {
      bodyHex: 0x0f6b66,
      roofHex: 0xe6edf2,
      accentHex: 0xe63946,
      stripeHex: 0xf5c233,
      bodyCss: '#0f6b66',
      roofCss: '#e6edf2',
      accentCss: '#c82333',
      stripeCss: '#f5c233',
      badgeText: 'SHOHAGH VOLVO B8R',
      subtitleText: 'EURO-5 AIR SUSPENSION   |   BUSINESS CLASS',
      plateNumber: '11 - 9034',
    },
  },
  {
    id: 'royal_scania',
    name: 'Chattogram Royal Scania',
    banglaName: 'রয়্যাল স্ক্যানিয়া কে৪১০',
    modelCode: 'Scania K410 Flagship',
    priceBdt: 9500,
    unlockLevel: 3,
    seatCapacity: 52,
    fuelCapacityLiters: 280,
    basePowerMult: 1.28,
    baseBrakeMult: 1.28,
    fuelEfficiencyMult: 1.32,
    armorMult: 1.35,
    fareBonusMult: 1.4,
    description: 'Flagship multi-purpose N1 luxury liner with maximum seats & efficiency.',
    livery: {
      bodyHex: 0x861928,
      roofHex: 0xf5ebd6,
      accentHex: 0x0b5e3c,
      stripeHex: 0xf5c233,
      bodyCss: '#861928',
      roofCss: '#f5ebd6',
      accentCss: '#0b5e3c',
      stripeCss: '#f5c233',
      badgeText: 'ROYAL SCANIA K410',
      subtitleText: 'DHAKA  •  CHATTOGRAM   |   FLAGSHIP SLEEPER',
      plateNumber: '19 - 0101',
    },
  },
];

export const CAREER_ROUTES: CareerRouteSpec[] = [
  {
    id: 'dhaka_kanchpur',
    name: 'Dhaka → Kanchpur Shuttle',
    banglaName: 'ঢাকা → কাঁচপুর',
    unlockLevel: 1,
    spawnDistMeters: 0,
    departureStopId: 'dhaka_terminal',
    destinationStopId: 'kanchpur',
    activeStopIds: ['dhaka_terminal', 'kanchpur'],
    distanceKmLabel: '0.5 km',
    missionRewardBdt: 750,
    xpReward: 150,
    fareMultiplier: 1.0,
    summary: 'Board at Dhaka Jatrabari Terminal, clear Jatrabari Crossing, unload at Kanchpur Mor.',
  },
  {
    id: 'kanchpur_meghna',
    name: 'Kanchpur → Meghna Ghat Run',
    banglaName: 'কাঁচপুর → মেঘনা ঘাট',
    unlockLevel: 1,
    spawnDistMeters: 486,
    departureStopId: 'kanchpur',
    destinationStopId: 'meghna',
    activeStopIds: ['kanchpur', 'meghna'],
    distanceKmLabel: '0.6 km',
    missionRewardBdt: 1200,
    xpReward: 220,
    fareMultiplier: 1.15,
    summary: 'Board commuters at Kanchpur Mor, cross Meghna River Bridge, unload at Meghna Ghat.',
  },
  {
    id: 'dhaka_comilla',
    name: 'Dhaka → Comilla Intercity',
    banglaName: 'ঢাকা → কুমিল্লা',
    unlockLevel: 2,
    spawnDistMeters: 0,
    departureStopId: 'dhaka_terminal',
    destinationStopId: 'comilla',
    activeStopIds: ['dhaka_terminal', 'kanchpur', 'meghna', 'comilla'],
    distanceKmLabel: '1.7 km',
    missionRewardBdt: 2200,
    xpReward: 380,
    fareMultiplier: 1.25,
    summary: 'Multi-stop corridor run across Meghna Bridge and Daudkandi plains to Comilla Bypass.',
  },
  {
    id: 'dhaka_ctg_grand',
    name: 'Dhaka → Chattogram Grand N1',
    banglaName: 'ঢাকা → চট্টগ্রাম মহাসড়ক',
    unlockLevel: 3,
    spawnDistMeters: 0,
    departureStopId: 'dhaka_terminal',
    destinationStopId: 'chattogram_terminal',
    activeStopIds: ['dhaka_terminal', 'kanchpur', 'meghna', 'comilla', 'chattogram_terminal'],
    distanceKmLabel: '2.2 km',
    missionRewardBdt: 3800,
    xpReward: 650,
    fareMultiplier: 1.45,
    summary: 'Full N1 highway contract from Dhaka Jatrabari Terminal to Chattogram Terminal.',
  },
];

export function getBusSpecById(busId: string): CareerBusSpec {
  return CAREER_BUSES.find((b) => b.id === busId) ?? CAREER_BUSES[0];
}

export function getRouteSpecById(routeId: string): CareerRouteSpec {
  return CAREER_ROUTES.find((r) => r.id === routeId) ?? CAREER_ROUTES[0];
}
