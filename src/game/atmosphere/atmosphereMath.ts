import type { TimePreset, WeatherMode } from '../types';
import { clamp } from '../vehicleMath';

export interface AtmosphereState {
  timeOfDayHours: number; // 0..24
  timePreset: TimePreset;
  weatherMode: WeatherMode;
  wetnessRatio: number; // 0..1 (builds in rain, dries in sun)
}

export interface ComputedAtmosphere {
  timeOfDayHours: number;
  formattedClock: string;
  phaseName: 'Dawn' | 'Day' | 'Sunset' | 'Night';
  /** True solar elevation in degrees (-62..+68) */
  sunElevationDeg: number;
  /** Solar azimuth in degrees */
  sunAzimuthDeg: number;
  /** Clamped directional shadow caster elevation (>= 13 deg) for sun or moon */
  shadowCasterElevationDeg: number;
  shadowCasterAzimuthDeg: number;
  isMoonDirectional: boolean;
  /** 0 = bright day, 1 = deep night */
  nightFactor: number;
  /** 0..1 peaking during golden hour sunrise & sunset */
  twilightFactor: number;
  /** 0 = clear, 0.58 = rain, 1.0 = monsoon */
  rainIntensity: number;
  wetnessRatio: number;
  windStrength: number;
  skyTurbidity: number;
  skyRayleigh: number;
  skyMieCoefficient: number;
  skyMieDirectionalG: number;
  dirLightColorHex: number;
  dirLightIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  fogColorHex: number;
  fogDensity: number;
  cloudColorHex: number;
  cloudOpacity: number;
  /** 0..1 intensity factor for vehicle headlights when turned on */
  headlightBeamFactor: number;
  /** 0..1 glow for streetlamps, shop bulbs & building windows */
  streetNightGlow: number;
  /** 0..1 warm instrument backlighting level */
  dashboardBacklight: number;
}

export const TIME_PRESET_HOURS: Record<Exclude<TimePreset, 'auto'>, number> = {
  dawn: 5.85,
  day: 11.2,
  sunset: 17.85,
  night: 22.0,
};

/** ~144 real seconds for a full 24-hour Bangladesh day/night cycle in Auto mode */
export const AUTO_CYCLE_HOURS_PER_SEC = 24 / 144;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerpHexColor(hexA: number, hexB: number, t: number): number {
  const k = clamp(t, 0, 1);
  const ar = (hexA >> 16) & 0xff;
  const ag = (hexA >> 8) & 0xff;
  const ab = hexA & 0xff;
  const br = (hexB >> 16) & 0xff;
  const bg = (hexB >> 8) & 0xff;
  const bb = hexB & 0xff;
  const rr = Math.round(ar + (br - ar) * k);
  const rg = Math.round(ag + (bg - ag) * k);
  const rb = Math.round(ab + (bb - ab) * k);
  return (rr << 16) | (rg << 8) | rb;
}

export function createInitialAtmosphereState(
  initialPreset: TimePreset = 'auto',
  initialWeather: WeatherMode = 'clear',
  startHours = 16.35, // Starts in warm late afternoon so player naturally sees golden sunset -> night -> dawn
): AtmosphereState {
  const hours = initialPreset === 'auto' ? startHours : TIME_PRESET_HOURS[initialPreset];
  return {
    timeOfDayHours: ((hours % 24) + 24) % 24,
    timePreset: initialPreset,
    weatherMode: initialWeather,
    wetnessRatio: initialWeather === 'clear' ? 0 : initialWeather === 'rain' ? 0.65 : 0.95,
  };
}

export function cycleTimePreset(current: TimePreset): TimePreset {
  const order: TimePreset[] = ['auto', 'dawn', 'day', 'sunset', 'night'];
  return order[(order.indexOf(current) + 1) % order.length];
}

export function cycleWeatherMode(current: WeatherMode): WeatherMode {
  const order: WeatherMode[] = ['clear', 'rain', 'monsoon'];
  return order[(order.indexOf(current) + 1) % order.length];
}

export function getTargetRainIntensity(weather: WeatherMode): number {
  if (weather === 'monsoon') return 1.0;
  if (weather === 'rain') return 0.58;
  return 0.0;
}

export function stepAtmosphereState(state: AtmosphereState, dt: number): void {
  const clampedDt = clamp(dt, 0, 0.1);
  if (state.timePreset === 'auto') {
    state.timeOfDayHours = (state.timeOfDayHours + clampedDt * AUTO_CYCLE_HOURS_PER_SEC) % 24;
  } else {
    state.timeOfDayHours = TIME_PRESET_HOURS[state.timePreset];
  }

  const rainTarget = getTargetRainIntensity(state.weatherMode);
  if (rainTarget > 0) {
    // Asphalt wets fairly quickly under tropical showers
    const targetWet = state.weatherMode === 'monsoon' ? 1.0 : 0.72;
    state.wetnessRatio = Math.min(targetWet, state.wetnessRatio + clampedDt * 0.28);
  } else {
    // Evaporation faster during sunny daytime than night
    const isDaytime = state.timeOfDayHours >= 7 && state.timeOfDayHours <= 17.5;
    const dryRate = isDaytime ? 0.11 : 0.045;
    state.wetnessRatio = Math.max(0, state.wetnessRatio - clampedDt * dryRate);
  }
}

export function formatTimeClock(hours24: number): {
  formattedClock: string;
  phaseName: 'Dawn' | 'Day' | 'Sunset' | 'Night';
} {
  const wrapped = ((hours24 % 24) + 24) % 24;
  const h24 = Math.floor(wrapped);
  const mins = Math.floor((wrapped - h24) * 60);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const clock = `${h12.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')} ${suffix}`;

  let phaseName: 'Dawn' | 'Day' | 'Sunset' | 'Night' = 'Day';
  if (wrapped >= 5.0 && wrapped < 7.1) {
    phaseName = 'Dawn';
  } else if (wrapped >= 7.1 && wrapped < 16.9) {
    phaseName = 'Day';
  } else if (wrapped >= 16.9 && wrapped < 18.85) {
    phaseName = 'Sunset';
  } else {
    phaseName = 'Night';
  }
  return { formattedClock: `${clock} · ${phaseName}`, phaseName };
}

export function evaluateAtmosphere(state: AtmosphereState): ComputedAtmosphere {
  const h = ((state.timeOfDayHours % 24) + 24) % 24;
  const rainIntensity = getTargetRainIntensity(state.weatherMode);
  const { formattedClock, phaseName } = formatTimeClock(h);

  // Sun path: sunrise ~06:00 (0 deg), solar noon ~12:00 (+66 deg), sunset ~18:00 (0 deg)
  const dayPhaseRad = ((h - 6) / 24) * Math.PI * 2;
  const sunElevationDeg = Math.sin(dayPhaseRad) * 66;
  // Sweep East (82 deg) -> South (165 deg) -> West (256 deg)
  const dayProgress = clamp((h - 5.5) / 13.0, 0, 1);
  const sunAzimuthDeg = 82 + dayProgress * 174;

  // Factors
  // nightFactor = 0 during full day (sun > 8°), 1 during deep night (sun < -8°)
  const nightFactor = smoothstep(8.5, -8.5, sunElevationDeg);
  // twilightFactor peaks sharply when sun is around [-5°, +12°]
  const lowSunBand = 1 - smoothstep(1.5, 16.0, Math.abs(sunElevationDeg - 2.5));
  const twilightFactor = clamp(lowSunBand * (1 - rainIntensity * 0.45), 0, 1);

  // Directional shadow caster: Sun above +2°, otherwise switch smoothly to elevated Moon
  const isMoonDirectional = sunElevationDeg < 1.5;
  const shadowCasterElevationDeg = isMoonDirectional
    ? Math.max(22, Math.min(52, -sunElevationDeg * 0.72 + 18))
    : Math.max(12.5, sunElevationDeg);
  const shadowCasterAzimuthDeg = isMoonDirectional ? 210 : sunAzimuthDeg;

  // Weather overcast attenuation
  const overcastDim = 1 - rainIntensity * 0.48;

  // Directional light color & intensity
  const noonSunColor = 0xfff5de;
  const goldenSunColor = 0xff9b4a;
  const moonColor = 0x8fb5eb;
  const rainOvercastColor = 0xbac7d4;

  let dirColor = lerpHexColor(noonSunColor, goldenSunColor, twilightFactor);
  dirColor = lerpHexColor(dirColor, rainOvercastColor, rainIntensity * 0.65);
  if (isMoonDirectional) {
    dirColor = lerpHexColor(dirColor, moonColor, smoothstep(1.5, -6.5, sunElevationDeg));
  }

  const sunCrossFade = smoothstep(-2.0, 10.0, sunElevationDeg);
  const moonCrossFade = smoothstep(1.5, -8.0, sunElevationDeg);
  const rawSunIntensity = (1.35 + 1.25 * smoothstep(5, 45, sunElevationDeg)) * overcastDim;
  const rawMoonIntensity = 0.52 * (1 - rainIntensity * 0.45);
  const dirLightIntensity =
    rawSunIntensity * sunCrossFade + rawMoonIntensity * moonCrossFade + 0.12 * twilightFactor;

  // Hemisphere lighting
  const dayHemiSky = 0x9ad0ff;
  const twilightHemiSky = 0xf4a27e;
  const nightHemiSky = 0x2b4675;
  const rainHemiSky = 0x6f8191;

  let hemiSkyHex = lerpHexColor(dayHemiSky, twilightHemiSky, twilightFactor * 0.85);
  hemiSkyHex = lerpHexColor(hemiSkyHex, nightHemiSky, nightFactor);
  hemiSkyHex = lerpHexColor(hemiSkyHex, rainHemiSky, rainIntensity * (1 - nightFactor * 0.55));

  const dayHemiGround = 0x5d6b3f;
  const twilightHemiGround = 0x4b4238;
  const nightHemiGround = 0x161d24;
  let hemiGroundHex = lerpHexColor(dayHemiGround, twilightHemiGround, twilightFactor * 0.7);
  hemiGroundHex = lerpHexColor(hemiGroundHex, nightHemiGround, nightFactor);

  const hemiIntensity = clamp(
    lerpNum(0.95, 0.34, nightFactor) * (1 - rainIntensity * 0.22),
    0.24,
    1.05,
  );

  // Environment reflection & tone exposure
  const envIntensity = clamp(
    lerpNum(0.68, 0.24, nightFactor) + state.wetnessRatio * 0.14 * (1 - nightFactor * 0.5),
    0.18,
    0.82,
  );
  const exposure = clamp(lerpNum(1.06, 0.92, nightFactor) - rainIntensity * 0.08, 0.82, 1.12);

  // Horizon-matched atmospheric fog
  const dayFog = 0xd3e3e2;
  const dawnFog = 0xe8b996;
  const sunsetFog = 0xe59c72;
  const nightFog = 0x12203b;
  const rainDayFog = 0x768691;
  const rainNightFog = 0x0e1726;

  const isAfternoon = h >= 12;
  let fogColorHex = lerpHexColor(dayFog, isAfternoon ? sunsetFog : dawnFog, twilightFactor * 0.82);
  fogColorHex = lerpHexColor(fogColorHex, nightFog, nightFactor);
  const rainFogTarget = lerpHexColor(rainDayFog, rainNightFog, nightFactor);
  fogColorHex = lerpHexColor(fogColorHex, rainFogTarget, rainIntensity * 0.85);

  const fogDensity =
    0.00175 + twilightFactor * 0.00055 + nightFactor * 0.00075 + rainIntensity * 0.0029;

  // Sky shader parameters
  const skyTurbidity = clamp(3.8 + twilightFactor * 5.2 + rainIntensity * 4.5, 2.5, 13);
  const skyRayleigh = clamp(1.35 + twilightFactor * 1.45 - nightFactor * 0.85, 0.25, 3.2);
  const skyMieCoefficient = clamp(0.0042 + twilightFactor * 0.006 + rainIntensity * 0.012, 0.002, 0.025);
  const skyMieDirectionalG = clamp(0.82 - rainIntensity * 0.14, 0.62, 0.9);

  // Cloud palette
  let cloudColorHex = lerpHexColor(0xfbfbfa, isAfternoon ? 0xffb68a : 0xffcaa6, twilightFactor * 0.85);
  cloudColorHex = lerpHexColor(cloudColorHex, 0x24334d, nightFactor);
  cloudColorHex = lerpHexColor(cloudColorHex, lerpHexColor(0x6d7985, 0x1e2838, nightFactor), rainIntensity * 0.82);
  const cloudOpacity = clamp(0.76 + rainIntensity * 0.2 - nightFactor * 0.22, 0.35, 0.95);

  // Lighting gameplay helpers
  const headlightBeamFactor = clamp(
    Math.max(nightFactor, twilightFactor * 0.62, rainIntensity * 0.55),
    0.05,
    1.0,
  );
  const streetNightGlow = clamp(smoothstep(9.0, -2.5, sunElevationDeg) + rainIntensity * 0.18, 0, 1);
  const dashboardBacklight = clamp(
    Math.max(nightFactor, twilightFactor * 0.72, rainIntensity * 0.5),
    0.1,
    1.0,
  );

  const windStrength = 0.24 + rainIntensity * 0.68;

  return {
    timeOfDayHours: h,
    formattedClock,
    phaseName,
    sunElevationDeg,
    sunAzimuthDeg,
    shadowCasterElevationDeg,
    shadowCasterAzimuthDeg,
    isMoonDirectional,
    nightFactor,
    twilightFactor,
    rainIntensity,
    wetnessRatio: state.wetnessRatio,
    windStrength,
    skyTurbidity,
    skyRayleigh,
    skyMieCoefficient,
    skyMieDirectionalG,
    dirLightColorHex: dirColor,
    dirLightIntensity,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    envIntensity,
    exposure,
    fogColorHex,
    fogDensity,
    cloudColorHex,
    cloudOpacity,
    headlightBeamFactor,
    streetNightGlow,
    dashboardBacklight,
  };
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}
