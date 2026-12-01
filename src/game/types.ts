export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type CameraMode = 'chase' | 'cockpit' | 'far' | 'hood';

export type Gear = 'R' | 'N' | '1' | '2' | '3' | '4' | '5' | '6';

export type IndicatorMode = 'off' | 'left' | 'right' | 'hazard';

export interface BusInputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) to +1 (left) in Three/Rapier convention
  handbrake: boolean;
  horn: boolean;
}

export interface RouteStop {
  id: string;
  name: string;
  banglaLabel: string;
  zDistance: number; // meters along highway from start (0)
}

export type JourneyStage =
  | 'drive_to_departure'
  | 'boarding_departure'
  | 'drive_to_destination'
  | 'unloading_destination'
  | 'completed';

export type TimePreset = 'auto' | 'dawn' | 'day' | 'sunset' | 'night';

export type WeatherMode = 'clear' | 'rain' | 'monsoon';

export interface HudSnapshot {
  speedKmh: number;
  gear: Gear;
  rpmRatio: number; // 0..1
  handbrake: boolean;
  braking: boolean;
  reversing: boolean;
  headlightsOn: boolean;
  indicatorMode: IndicatorMode;
  indicatorBlinkOn: boolean;
  doorsOpen: boolean;
  wipersOn: boolean;
  steeringWheelDeg: number;
  distanceMeters: number;
  routeLengthMeters: number;
  routeId: string;
  routeName: string;
  journeyStage: JourneyStage;
  objectiveText: string;
  nextStopName: string;
  nextStopDistanceMeters: number;
  elapsedSeconds: number;
  topSpeedKmh: number;
  cameraMode: CameraMode;
  muted: boolean;
  customModelName: string | null;
  customRigBoundCount: number;
  busName: string;
  passengerCount: number;
  maxPassengers: number;
  totalPassengersServed: number;
  fareIncomeBdt: number;
  inPickupZone: boolean;
  isBusStoppedInZone: boolean;
  stopPrompt: string | null;
  fuelLiters: number;
  maxFuelLiters: number;
  fuelPercent: number;
  conditionPercent: number;
  inFuelZone: boolean;
  isStoppedInFuelZone: boolean;
  isRefueling: boolean;
  fuelPrompt: string | null;
  careerMoneyBdt: number;
  careerLevel: number;
  timeOfDayHours: number;
  timePreset: TimePreset;
  timeLabel: string;
  weatherMode: WeatherMode;
  wetnessRatio: number;
  nightFactor: number;
  dashboardBacklight: number;
  upcomingSignal: {
    name: string;
    color: 'green' | 'amber' | 'red';
    distanceMeters: number;
  } | null;
}
