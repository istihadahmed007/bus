import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { ModelLoader, type CustomBusRigBindings } from './assets/ModelLoader';
import { BusAudio } from './audio/BusAudio';
import {
  createInitialBusSystemsState,
  stepBusSystems,
  toggleIndicatorMode,
  type BusSystemsState,
} from './busSystems';
import {
  getBusSpecById,
  getRouteSpecById,
  type CareerBusSpec,
  type CareerRouteSpec,
} from './career/careerCatalog';
import {
  computeBusEffectiveStats,
  computeImpactDamage,
  createOwnedBusState,
  stepFuelConsumption,
  type BusEffectiveStats,
  type OwnedBusState,
} from './career/careerState';
import {
  createInitialAtmosphereState,
  cycleTimePreset,
  cycleWeatherMode,
  evaluateAtmosphere,
  stepAtmosphereState,
  TIME_PRESET_HOURS,
  type AtmosphereState,
  type ComputedAtmosphere,
} from './atmosphere/atmosphereMath';
import { BusPhysics } from './physics/BusPhysics';
import { createProceduralTextures, type ProceduralTextureSet } from './textures/proceduralTextures';
import type {
  BusInputState,
  CameraMode,
  GameState,
  HudSnapshot,
  IndicatorMode,
  TimePreset,
  WeatherMode,
} from './types';
import {
  getRoadCenterX,
  HIGHWAY_LENGTH_METERS,
  ROUTE_FINISH_METERS,
} from './vehicleMath';
import {
  createIntercityBusModel,
  type BusSystemsVisualState,
  type IntercityBusRig,
} from './vehicles/IntercityBusModel';
import { buildBangladeshWorld, type BangladeshWorldAssets } from './world/BangladeshWorld';
import { createSkyWeatherSystem, type SkyWeatherSystem } from './world/SkyWeatherSystem';
import { getUpcomingSignalForDistance } from './world/trafficSignals';
import { PASSENGER_STOPS } from './world/worldZones';

export interface CareerSessionConfig {
  busSpec: CareerBusSpec;
  ownedState: OwnedBusState;
  routeSpec: CareerRouteSpec;
  careerMoneyBdt: number;
  careerLevel: number;
}

export interface EngineTripSummary {
  routeId: string;
  busId: string;
  fareIncomeBdt: number;
  passengersServed: number;
  distanceMeters: number;
  remainingFuelLiters: number;
  remainingConditionPct: number;
}

export interface BusGameCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameStateChange: (state: GameState) => void;
  onVitalsSync: (busId: string, fuelLiters: number, conditionPct: number, moneyDeltaBdt: number) => void;
  onTripCompleted: (summary: EngineTripSummary) => void;
  onReady: () => void;
  onError: (message: string) => void;
}

// Pre-allocated scratch math objects (zero per-frame GC inside render loop)
const _desiredCamPos = new THREE.Vector3();
const _desiredLookTarget = new THREE.Vector3();
const _currentLookTarget = new THREE.Vector3();
const _offsetVec = new THREE.Vector3();
const _forwardVec = new THREE.Vector3();
const _shadowFocusPos = new THREE.Vector3();
const _sunPos = new THREE.Vector3();
const _sunOffset = new THREE.Vector3(42, 64, 32);

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class BusGameEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: BusGameCallbacks;
  private readonly isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private sky!: Sky;
  private envTexture: THREE.Texture | null = null;

  private textures!: ProceduralTextureSet;
  private worldAssets!: BangladeshWorldAssets;
  private skyWeather!: SkyWeatherSystem;
  private busRig!: IntercityBusRig;
  private physics = new BusPhysics();
  private audio = new BusAudio();
  private modelLoader = new ModelLoader();

  private atmosphereState: AtmosphereState = createInitialAtmosphereState('auto', 'clear', 16.35);
  private computedAtmos: ComputedAtmosphere = evaluateAtmosphere(this.atmosphereState);

  private gameState: GameState = 'title';
  private cameraMode: CameraMode = 'chase';
  private muted = false;
  private customModelName: string | null = null;
  private customBindings: CustomBusRigBindings | null = null;
  private systemsState: BusSystemsState = createInitialBusSystemsState();
  private lastSystemsVisuals: BusSystemsVisualState = {
    headlightsOn: true,
    leftBlinkOn: false,
    rightBlinkOn: false,
    braking: false,
    reversing: false,
    doorProgress: 0,
    wiperAngleRad: 0,
    steeringWheelRad: 0,
    headlightBeamFactor: 0.2,
    dashboardBacklight: 0.3,
    nightFactor: 0,
  };

  // Career Session State
  private activeBusSpec: CareerBusSpec = getBusSpecById('bangla_express');
  private activeOwnedBus: OwnedBusState = createOwnedBusState(this.activeBusSpec);
  private activeBusStats: BusEffectiveStats = computeBusEffectiveStats(
    this.activeBusSpec,
    this.activeOwnedBus,
  );
  private activeRoute: CareerRouteSpec = getRouteSpecById('dhaka_kanchpur');
  private careerMoneyBdt = 1500;
  private careerLevel = 1;
  private fuelLiters = 180;
  private conditionPct = 100;
  private pendingMoneyDelta = 0;
  private vitalsSyncAccum = 0;
  private refuelTickAccum = 0;
  private customSpawnOverrideMeters = 0;

  private readonly keysHeld = new Set<string>();
  private hudHornHeld = false;
  private hudRefuelHeld = false;

  private frameId = 0;
  private disposed = false;
  private ready = false;
  private lastTimestamp = 0;
  private titleOrbitAngle = 0.55;
  private elapsedDriveSeconds = 0;
  private simTimeSeconds = 0;
  private topSpeedKmh = 0;
  private hudThrottleAccum = 0;
  private cameraTrauma = 0;
  private smoothedCamSpeedMs = 0;
  private smoothedCamLateral = 0;
  private smoothedCamPitch = 0;
  private finishTriggered = false;

  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: BusGameCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
  }

  public async init(
    initialState: GameState,
    initialDistanceMeters = 0,
    initialSession?: CareerSessionConfig,
  ): Promise<void> {
    this.gameState = initialState;
    this.customSpawnOverrideMeters = initialDistanceMeters;

    if (initialSession) {
      this.storeSessionConfig(initialSession);
    }

    try {
      this.applyUrlAtmosphereOverrides();
      this.setupRendererAndScene();
      this.setupLightingAndSky();

      const maxAniso = Math.min(this.renderer.capabilities.getMaxAnisotropy(), 8);
      this.textures = createProceduralTextures(maxAniso);

      this.worldAssets = buildBangladeshWorld(this.textures);
      this.scene.add(this.worldAssets.group);

      this.skyWeather = createSkyWeatherSystem(this.textures);
      this.scene.add(this.skyWeather.group);

      this.busRig = createIntercityBusModel(this.textures);
      this.busRig.setBusLivery(this.activeBusSpec.livery, this.activeRoute.name);
      this.scene.add(this.busRig.root);
      this.scene.add(this.busRig.contactShadow);

      await this.physics.init(this.worldAssets.roadCollider, this.worldAssets.obstacles);
      this.physics.registerTrafficBodies(this.worldAssets.trafficSystem);

      const spawnMeters =
        initialDistanceMeters > 0 ? initialDistanceMeters : this.activeRoute.spawnDistMeters;
      this.resetWorldToRoute(spawnMeters);
      this.snapCameraImmediate();
      this.applyAtmosphereVisuals(0);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      this.bindEvents();
      this.ready = true;
      this.emitHudSnapshot();
      this.callbacks.onReady();

      this.lastTimestamp = performance.now();
      this.tick();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize 3D bus simulation.';
      this.callbacks.onError(msg);
    }
  }

  private applyUrlAtmosphereOverrides(): void {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const timeParam = params.get('time') as TimePreset | null;
    const weatherParam = params.get('weather') as WeatherMode | null;
    const validTimes: TimePreset[] = ['auto', 'dawn', 'day', 'sunset', 'night'];
    const validWeathers: WeatherMode[] = ['clear', 'rain', 'monsoon'];

    const preset: TimePreset = timeParam && validTimes.includes(timeParam) ? timeParam : 'auto';
    const weather: WeatherMode =
      weatherParam && validWeathers.includes(weatherParam) ? weatherParam : 'clear';
    this.atmosphereState = createInitialAtmosphereState(preset, weather, 16.35);
    this.computedAtmos = evaluateAtmosphere(this.atmosphereState);
    if (weather !== 'clear') {
      this.systemsState.wipersOn = true;
    }
  }

  private storeSessionConfig(session: CareerSessionConfig): void {
    this.activeBusSpec = session.busSpec;
    this.activeOwnedBus = session.ownedState;
    this.activeBusStats = computeBusEffectiveStats(session.busSpec, session.ownedState);
    this.activeRoute = session.routeSpec;
    this.careerMoneyBdt = session.careerMoneyBdt;
    this.careerLevel = session.careerLevel;
    this.fuelLiters = Math.min(this.activeBusStats.maxFuelLiters, session.ownedState.fuelLiters);
    this.conditionPct = session.ownedState.conditionPct;
  }

  public applyCareerSessionConfig(session: CareerSessionConfig, resetPosition = true): void {
    const busChanged = this.activeBusSpec.id !== session.busSpec.id;
    const routeChanged = this.activeRoute.id !== session.routeSpec.id;
    this.storeSessionConfig(session);

    if (!this.ready) return;

    this.busRig.setBusLivery(this.activeBusSpec.livery, this.activeRoute.name);

    if (resetPosition && (busChanged || routeChanged || this.gameState === 'title')) {
      const spawnMeters =
        this.customSpawnOverrideMeters > 0
          ? this.customSpawnOverrideMeters
          : this.activeRoute.spawnDistMeters;
      this.resetWorldToRoute(spawnMeters);
      this.snapCameraImmediate();
    } else {
      this.worldAssets.passengerSystem.state.maxCapacity = this.activeBusStats.seatCapacity;
      this.worldAssets.passengerSystem.state.fareMultiplier =
        this.activeRoute.fareMultiplier * this.activeBusSpec.fareBonusMult;
    }

    this.emitHudSnapshot();
  }

  private resetWorldToRoute(spawnMeters: number): void {
    const clampedSpawn = Math.max(0, Math.min(HIGHWAY_LENGTH_METERS - 60, spawnMeters));
    this.elapsedDriveSeconds = 0;
    this.simTimeSeconds = 0;
    this.topSpeedKmh = 0;
    this.finishTriggered = false;
    this.pendingMoneyDelta = 0;
    this.systemsState = createInitialBusSystemsState();
    if (this.atmosphereState.weatherMode !== 'clear') {
      this.systemsState.wipersOn = true;
    }

    this.worldAssets.trafficSystem.reset(clampedSpawn);
    this.worldAssets.signalSystem.update(0);
    this.worldAssets.passengerSystem.reset({
      activeStopIds: this.activeRoute.activeStopIds,
      departureStopId: this.activeRoute.departureStopId,
      destinationStopId: this.activeRoute.destinationStopId,
      fareMultiplier: this.activeRoute.fareMultiplier * this.activeBusSpec.fareBonusMult,
      maxCapacity: this.activeBusStats.seatCapacity,
    });

    this.physics.syncTrafficColliders(this.worldAssets.trafficSystem, true);
    this.physics.resetToSpawn(clampedSpawn);

    this.worldAssets.passengerSystem.step(
      0,
      this.simTimeSeconds,
      this.physics.telemetry.position,
      this.physics.telemetry.quaternion,
      this.physics.telemetry.speedKmh,
      this.systemsState.doorsOpen,
      this.systemsState.doorProgress,
    );
    this.worldAssets.fuelStationSystem.step(
      0,
      this.physics.telemetry.position,
      0,
      false,
      this.fuelLiters,
      this.activeBusStats.maxFuelLiters,
      this.careerMoneyBdt,
    );
    this.syncBusVisualsFromPhysics();
    this.applyImmediateSystemsVisuals();
  }

  private setupRendererAndScene(): void {
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd5e4e2);
    this.scene.fog = new THREE.FogExp2(0xd5e4e2, 0.0021);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.25, 1200);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();
  }

  private setupLightingAndSky(): void {
    this.sky = new Sky();
    this.sky.scale.setScalar(950);
    this.sky.renderOrder = -10;
    const skyMat = this.sky.material as THREE.ShaderMaterial;
    skyMat.fragmentShader = skyMat.fragmentShader.replace(
      'vec3( 0.0, 0.0003, 0.00075 );',
      'vec3( 0.0022, 0.0058, 0.0165 );',
    );
    skyMat.needsUpdate = true;
    this.scene.add(this.sky);

    const skyUniforms = skyMat.uniforms;
    skyUniforms['turbidity'].value = 4.4;
    skyUniforms['rayleigh'].value = 1.4;
    skyUniforms['mieCoefficient'].value = 0.0045;
    skyUniforms['mieDirectionalG'].value = 0.82;
    skyUniforms['cloudScale'].value = 0.00024;
    skyUniforms['cloudSpeed'].value = 0.000045;
    skyUniforms['cloudCoverage'].value = 0.44;
    skyUniforms['cloudDensity'].value = 0.52;
    skyUniforms['cloudElevation'].value = 0.58;

    const phi = THREE.MathUtils.degToRad(90 - 26);
    const theta = THREE.MathUtils.degToRad(142);
    _sunPos.setFromSphericalCoords(1, phi, theta);
    skyUniforms['sunPosition'].value.copy(_sunPos);

    _sunOffset.copy(_sunPos).multiplyScalar(78);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 2.45);
    this.sunLight.position.copy(_sunOffset);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.radius = 2.4;
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 210;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.022;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x98ceff, 0x5c683d, 0.92);
    this.scene.add(this.hemiLight);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private readonly handleWindowBlur = (): void => {
    this.keysHeld.clear();
    this.hudHornHeld = false;
    this.hudRefuelHeld = false;
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.hudHornHeld = false;
      this.hudRefuelHeld = false;
    }
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.gameState === 'title') {
      // Allow Enter/Space only if no overlay dialog is focused
      const activeTag = document.activeElement?.tagName;
      if ((code === 'Enter' || code === 'Space') && !e.repeat && activeTag !== 'BUTTON') {
        this.startPlaying();
      }
      return;
    }

    if (this.gameState === 'gameover') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        this.restartRoute();
      }
      return;
    }

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.gameState === 'playing') {
        this.setPaused(true);
      } else if (this.gameState === 'paused') {
        this.setPaused(false);
      }
      return;
    }

    if (this.gameState !== 'playing') return;

    if (!e.repeat) {
      if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'KeyM') {
        this.toggleMute();
      } else if (code === 'KeyR') {
        this.resetBusOnRoad();
      } else if (code === 'KeyL') {
        this.toggleHeadlights();
      } else if (code === 'KeyQ') {
        this.toggleIndicator('left');
      } else if (code === 'KeyE') {
        this.toggleIndicator('right');
      } else if (code === 'KeyX') {
        this.toggleIndicator('hazard');
      } else if (code === 'KeyO') {
        this.toggleDoors();
      } else if (code === 'KeyV') {
        this.toggleWipers();
      } else if (code === 'KeyK') {
        this.cycleTimePreset();
      } else if (code === 'KeyU') {
        this.cycleWeather();
      }
    }

    this.keysHeld.add(code);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  // --- Public Game State & Action Controls ---

  public startPlaying(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.keysHeld.clear();
    this.hudHornHeld = false;
    this.hudRefuelHeld = false;
    this.gameState = 'playing';
    this.finishTriggered = false;
    this.snapCameraImmediate();
    this.callbacks.onGameStateChange('playing');
    this.emitHudSnapshot();
  }

  public setPaused(paused: boolean): void {
    if (this.gameState !== 'playing' && this.gameState !== 'paused') return;
    this.flushVitalsToCareer();
    this.keysHeld.clear();
    this.hudHornHeld = false;
    this.hudRefuelHeld = false;
    this.gameState = paused ? 'paused' : 'playing';
    this.audio.setPaused(paused);
    this.callbacks.onGameStateChange(this.gameState);
    this.emitHudSnapshot();
  }

  public restartRoute(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    this.flushVitalsToCareer();
    this.keysHeld.clear();
    this.hudHornHeld = false;
    this.hudRefuelHeld = false;
    const spawnMeters =
      this.customSpawnOverrideMeters > 0
        ? this.customSpawnOverrideMeters
        : this.activeRoute.spawnDistMeters;
    this.resetWorldToRoute(spawnMeters);
    this.gameState = 'playing';
    this.snapCameraImmediate();
    this.callbacks.onGameStateChange('playing');
    this.emitHudSnapshot();
  }

  public returnToTitle(): void {
    this.flushVitalsToCareer();
    this.keysHeld.clear();
    this.hudHornHeld = false;
    this.hudRefuelHeld = false;
    this.resetWorldToRoute(this.activeRoute.spawnDistMeters);
    this.audio.setPaused(true);
    this.gameState = 'title';
    this.snapCameraImmediate();
    this.callbacks.onGameStateChange('title');
    this.emitHudSnapshot();
  }

  public emergencyRoadService(): void {
    const emergencyFee = Math.min(this.careerMoneyBdt, 250);
    this.fuelLiters = Math.max(this.fuelLiters, Math.min(this.activeBusStats.maxFuelLiters, 45));
    this.conditionPct = Math.max(this.conditionPct, 80);
    this.pendingMoneyDelta -= emergencyFee;
    this.careerMoneyBdt = Math.max(0, this.careerMoneyBdt - emergencyFee);
    this.flushVitalsToCareer();
    this.emitHudSnapshot();
  }

  public resetBusOnRoad(): void {
    const dist = Math.max(0, -this.physics.telemetry.position.z);
    this.physics.resetToSpawn(dist);
    this.syncBusVisualsFromPhysics();
    this.snapCameraImmediate();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'cockpit', 'far', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.snapCameraImmediate();
    this.emitHudSnapshot();
  }

  public toggleHeadlights(): void {
    this.audio.unlock();
    this.systemsState.headlightsOn = !this.systemsState.headlightsOn;
    this.audio.playRelayClick(this.systemsState.headlightsOn);
    this.applyImmediateSystemsVisuals();
    this.emitHudSnapshot();
  }

  public toggleIndicator(mode: Exclude<IndicatorMode, 'off'>): void {
    this.audio.unlock();
    this.systemsState.indicatorMode = toggleIndicatorMode(this.systemsState.indicatorMode, mode);
    this.systemsState.indicatorTimer = 0;
    this.systemsState.indicatorBlinkOn = this.systemsState.indicatorMode !== 'off';
    this.audio.playRelayClick(this.systemsState.indicatorBlinkOn);
    this.applyImmediateSystemsVisuals();
    this.emitHudSnapshot();
  }

  public toggleDoors(): void {
    this.audio.unlock();
    this.systemsState.doorsOpen = !this.systemsState.doorsOpen;
    this.audio.playDoorHiss(this.systemsState.doorsOpen);
    this.emitHudSnapshot();
  }

  public toggleWipers(): void {
    this.audio.unlock();
    this.systemsState.wipersOn = !this.systemsState.wipersOn;
    this.audio.playRelayClick(this.systemsState.wipersOn);
    this.emitHudSnapshot();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.emitHudSnapshot();
  }

  public cycleTimePreset(): void {
    this.setTimePreset(cycleTimePreset(this.atmosphereState.timePreset));
  }

  public setTimePreset(preset: TimePreset): void {
    this.atmosphereState.timePreset = preset;
    if (preset !== 'auto') {
      this.atmosphereState.timeOfDayHours = TIME_PRESET_HOURS[preset];
    }
    this.applyAtmosphereVisuals(0);
    this.emitHudSnapshot();
  }

  public cycleWeather(): void {
    this.setWeatherMode(cycleWeatherMode(this.atmosphereState.weatherMode));
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.atmosphereState.weatherMode = mode;
    if (mode !== 'clear') {
      this.atmosphereState.wetnessRatio = Math.max(
        this.atmosphereState.wetnessRatio,
        mode === 'monsoon' ? 0.85 : 0.55,
      );
      this.systemsState.wipersOn = true;
    } else {
      this.systemsState.wipersOn = false;
    }
    this.applyAtmosphereVisuals(0);
    this.emitHudSnapshot();
  }

  public setHudHorn(pressed: boolean): void {
    if (pressed) this.audio.unlock();
    this.hudHornHeld = pressed;
  }

  public setHudRefuel(pressed: boolean): void {
    if (pressed) this.audio.unlock();
    this.hudRefuelHeld = pressed;
  }

  public async loadCustomBusGlb(file: File): Promise<string> {
    const loaded = await this.modelLoader.loadBusFromFile(file);
    this.customBindings = loaded.bindings;
    this.busRig.setCustomGlbBody(loaded.root, loaded.bindings.hasAllWheels);
    this.customModelName = loaded.fileName;
    this.applyImmediateSystemsVisuals();
    this.emitHudSnapshot();
    return loaded.fileName;
  }

  public clearCustomBusGlb(): void {
    this.customBindings = null;
    this.busRig.setCustomGlbBody(null, false);
    this.customModelName = null;
    this.applyImmediateSystemsVisuals();
    this.emitHudSnapshot();
  }

  public async exportCoachGlb(): Promise<void> {
    await this.modelLoader.exportBusToGlb(this.busRig.root, 'bangla_express_coach.glb');
  }

  // --- Simulation & Render Loop ---

  private readInput(): BusInputState {
    const throttle = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0;
    const brake = this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0;
    const left = this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0;
    const right = this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0;
    const handbrake = this.keysHeld.has('Space');
    const horn = this.keysHeld.has('KeyH') || this.hudHornHeld;

    return {
      throttle,
      brake,
      steer: left - right,
      handbrake,
      horn,
    };
  }

  private readonly tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.ready) {
      if (this.gameState === 'playing') {
        this.updatePlaying(dt);
      } else if (this.gameState === 'title') {
        this.simTimeSeconds += dt;
        this.applyAtmosphereVisuals(dt * 0.45);
        this.updateTitleCamera(dt);
      }

      const busPos = this.physics.telemetry.position;
      const busQuat = this.physics.telemetry.quaternion;
      // Forward-biased shadow frustum centered 14m ahead of the coach
      _forwardVec.set(0, 0, -14).applyQuaternion(busQuat);
      _shadowFocusPos.copy(busPos).add(_forwardVec);
      this.sunLight.position.copy(_shadowFocusPos).add(_sunOffset);
      this.sunLight.target.position.copy(_shadowFocusPos);
      this.sunLight.target.updateMatrixWorld();
      this.sky.position.copy(this.camera.position);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.scheduleAfterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private flushVitalsToCareer(): void {
    const delta = Math.round(this.pendingMoneyDelta);
    this.pendingMoneyDelta = 0;
    this.callbacks.onVitalsSync(this.activeBusSpec.id, this.fuelLiters, this.conditionPct, delta);
  }

  private updatePlaying(dt: number): void {
    const input = this.readInput();
    this.simTimeSeconds += dt;
    this.worldAssets.signalSystem.update(this.simTimeSeconds);
    this.worldAssets.trafficSystem.step(dt, this.physics.telemetry.position, this.simTimeSeconds);
    this.physics.syncTrafficColliders(this.worldAssets.trafficSystem);

    const telemetry = this.physics.step(dt, input, {
      powerMultiplier: this.activeBusStats.powerMultiplier,
      brakeMultiplier: this.activeBusStats.brakeMultiplier,
      fuelEmpty: this.fuelLiters <= 0.05,
      conditionRatio: this.conditionPct / 100,
    });

    this.elapsedDriveSeconds += dt;
    if (telemetry.speedKmh > this.topSpeedKmh) {
      this.topSpeedKmh = telemetry.speedKmh;
    }

    // Fuel consumption when engine running
    this.fuelLiters = stepFuelConsumption(
      this.fuelLiters,
      dt,
      input.throttle,
      telemetry.rpmRatio,
      this.activeBusStats.fuelEfficiencyMult,
    );

    // Fuel station interaction ([F] or HUD button)
    const refuelReq = this.keysHeld.has('KeyF') || this.hudRefuelHeld;
    const fuelStep = this.worldAssets.fuelStationSystem.step(
      dt,
      telemetry.position,
      telemetry.speedKmh,
      refuelReq,
      this.fuelLiters,
      this.activeBusStats.maxFuelLiters,
      this.careerMoneyBdt,
    );
    if (fuelStep.litersAdded > 0) {
      this.fuelLiters = Math.min(this.activeBusStats.maxFuelLiters, this.fuelLiters + fuelStep.litersAdded);
      this.careerMoneyBdt = Math.max(0, this.careerMoneyBdt - fuelStep.costBdt);
      this.pendingMoneyDelta -= fuelStep.costBdt;
      this.refuelTickAccum += dt;
      if (this.refuelTickAccum >= 0.22) {
        this.refuelTickAccum = 0;
        this.audio.playRefuelTick();
      }
    }

    // Suspension bumps + real collision damage
    if (telemetry.bumpImpulse > 0.15) {
      this.cameraTrauma = Math.min(0.7, this.cameraTrauma + telemetry.bumpImpulse * 0.35);
      this.audio.playBump(telemetry.bumpImpulse);
    }
    if (telemetry.crashImpulse > 0.16) {
      const dmg = computeImpactDamage(telemetry.crashImpulse, this.activeBusStats.armorMult);
      if (dmg > 0) {
        this.conditionPct = Math.max(5, this.conditionPct - dmg);
        this.cameraTrauma = Math.min(0.95, this.cameraTrauma + telemetry.crashImpulse * 0.55);
        this.audio.playBump(Math.min(1, 0.4 + telemetry.crashImpulse));
      }
    }
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);

    this.syncBusVisualsFromPhysics();

    const frontSteerRad = telemetry.wheels[0]?.steeringAngle ?? 0;
    const stepRes = stepBusSystems(this.systemsState, dt, frontSteerRad);
    if (stepRes.blinkEdgeTriggered) {
      this.audio.playRelayClick(this.systemsState.indicatorBlinkOn);
    }
    if (stepRes.wiperSweepEdge) {
      this.audio.playWiperWhoosh();
    }

    const passengerEvents = this.worldAssets.passengerSystem.step(
      dt,
      this.simTimeSeconds,
      telemetry.position,
      telemetry.quaternion,
      telemetry.speedKmh,
      this.systemsState.doorsOpen,
      this.systemsState.doorProgress,
    );
    if (passengerEvents.boardedNow > 0) {
      this.audio.playFareChime();
    }

    this.applyAtmosphereVisuals(dt);

    this.lastSystemsVisuals = {
      headlightsOn: this.systemsState.headlightsOn,
      leftBlinkOn: stepRes.leftBlinkOn,
      rightBlinkOn: stepRes.rightBlinkOn,
      braking: telemetry.braking || telemetry.handbrake,
      reversing: telemetry.reversing,
      doorProgress: this.systemsState.doorProgress,
      wiperAngleRad: this.systemsState.wiperAngleRad,
      steeringWheelRad: this.systemsState.steeringWheelRad,
      headlightBeamFactor: this.computedAtmos.headlightBeamFactor,
      dashboardBacklight: this.computedAtmos.dashboardBacklight,
      nightFactor: this.computedAtmos.nightFactor,
    };
    this.busRig.updateSystemsVisuals(this.lastSystemsVisuals);
    this.modelLoader.applySystemsToBindings(this.customBindings, this.lastSystemsVisuals);

    // Lightweight proximity check against nearby traffic agents for passing audio & horns
    const busDist = -telemetry.position.z;
    const busSpeedMs = telemetry.speedKmh / 3.6;
    let closestProx = 0;
    let closestRelSpeed = 0;
    let nearbyKind: string | null = null;
    const agents = this.worldAssets.trafficSystem.agents;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const dz = Math.abs(a.distanceMeters - busDist);
      if (dz < 28) {
        const prox = 1 - dz / 28;
        if (prox > closestProx) {
          closestProx = prox;
          closestRelSpeed = a.direction === -1 ? busSpeedMs + a.speedMs : busSpeedMs - a.speedMs;
          nearbyKind = a.kind;
        }
      }
    }

    this.audio.update(
      telemetry.rpmRatio,
      this.fuelLiters > 0.05 ? input.throttle : 0,
      telemetry.braking || telemetry.handbrake,
      input.horn,
      telemetry.speedKmh,
      this.computedAtmos.rainIntensity,
      this.computedAtmos.wetnessRatio,
      closestProx,
      closestRelSpeed,
      nearbyKind,
    );
    this.updateChaseCamera(dt, input.steer);

    // Periodically persist fuel/damage vitals to localStorage-backed Career state
    this.vitalsSyncAccum += dt;
    if (this.vitalsSyncAccum >= 1.5) {
      this.vitalsSyncAccum = 0;
      this.flushVitalsToCareer();
    }

    // Complete Career Trip when passengers finish unloading at destination OR bus crosses Chattogram terminal
    const pState = this.worldAssets.passengerSystem.state;
    const distMeters = Math.max(0, Math.round(-telemetry.position.z));
    const endFallbackFinish =
      this.activeRoute.destinationStopId === 'chattogram_terminal' &&
      distMeters >= ROUTE_FINISH_METERS &&
      pState.hasBoardedAtDeparture &&
      pState.onboardCount === 0;

    if ((passengerEvents.routeCompletedNow || endFallbackFinish) && !this.finishTriggered) {
      this.finishTriggered = true;
      this.keysHeld.clear();
      this.hudHornHeld = false;
      this.hudRefuelHeld = false;
      this.audio.setPaused(true);
      this.audio.playCashPayout();
      this.flushVitalsToCareer();

      const traveled = Math.max(120, Math.abs(distMeters - this.activeRoute.spawnDistMeters));
      this.callbacks.onTripCompleted({
        routeId: this.activeRoute.id,
        busId: this.activeBusSpec.id,
        fareIncomeBdt: pState.fareIncomeBdt,
        passengersServed: pState.totalServedCount,
        distanceMeters: traveled,
        remainingFuelLiters: this.fuelLiters,
        remainingConditionPct: this.conditionPct,
      });

      this.gameState = 'gameover';
      this.emitHudSnapshot();
      this.callbacks.onGameStateChange('gameover');
      return;
    }

    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.08) {
      this.hudThrottleAccum = 0;
      this.emitHudSnapshot();
    }
  }

  private syncBusVisualsFromPhysics(): void {
    const t = this.physics.telemetry;
    this.busRig.root.position.copy(t.position);
    this.busRig.root.quaternion.copy(t.quaternion);

    this.busRig.contactShadow.position.set(t.position.x, t.position.y - 1.32, t.position.z);
    const eulerY = Math.atan2(
      2 * (t.quaternion.w * t.quaternion.y + t.quaternion.x * t.quaternion.z),
      1 - 2 * (t.quaternion.y * t.quaternion.y + t.quaternion.z * t.quaternion.z),
    );
    this.busRig.contactShadow.rotation.y = eulerY;

    for (let i = 0; i < 4; i++) {
      const physWheel = t.wheels[i];
      const rig = this.busRig.wheels[i];
      const wheelCenterY = physWheel.connectionLocalY - physWheel.suspensionLength;

      rig.mountGroup.position.set(physWheel.connectionLocalX, wheelCenterY, physWheel.connectionLocalZ);
      rig.steerGroup.rotation.y = physWheel.steeringAngle;
      rig.spinGroup.rotation.x = physWheel.spinRotation;

      const strutLen = Math.max(0.18, rig.anchorY - wheelCenterY);
      rig.strutMesh.scale.y = strutLen;
      rig.strutMesh.position.y = wheelCenterY + strutLen * 0.5;

      const customWheel = this.customBindings?.wheels[i];
      if (customWheel) {
        customWheel.rotation.order = 'YXZ';
        customWheel.rotation.y = physWheel.steeringAngle;
        customWheel.rotation.x = physWheel.spinRotation;
      }
    }
  }

  private applyAtmosphereVisuals(dt: number): void {
    stepAtmosphereState(this.atmosphereState, dt);
    const atmos = evaluateAtmosphere(this.atmosphereState);
    this.computedAtmos = atmos;

    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['turbidity'].value = atmos.skyTurbidity;
    skyUniforms['rayleigh'].value = atmos.skyRayleigh;
    skyUniforms['mieCoefficient'].value = atmos.skyMieCoefficient;
    skyUniforms['mieDirectionalG'].value = atmos.skyMieDirectionalG;
    skyUniforms['time'].value = this.simTimeSeconds;
    skyUniforms['cloudCoverage'].value = 0.22 + atmos.rainIntensity * 0.64;
    skyUniforms['cloudDensity'].value = 0.34 + atmos.rainIntensity * 0.56;
    skyUniforms['cloudElevation'].value = 0.56 - atmos.rainIntensity * 0.14;

    const sunPhi = THREE.MathUtils.degToRad(90 - atmos.sunElevationDeg);
    const sunTheta = THREE.MathUtils.degToRad(atmos.sunAzimuthDeg);
    _sunPos.setFromSphericalCoords(1, sunPhi, sunTheta);
    skyUniforms['sunPosition'].value.copy(_sunPos);

    // Directional shadow caster uses elevated sun by day or cool moon at night
    const castPhi = THREE.MathUtils.degToRad(90 - atmos.shadowCasterElevationDeg);
    const castTheta = THREE.MathUtils.degToRad(atmos.shadowCasterAzimuthDeg);
    _sunPos.setFromSphericalCoords(1, castPhi, castTheta);
    _sunOffset.copy(_sunPos).multiplyScalar(86);

    this.sunLight.color.setHex(atmos.dirLightColorHex);
    this.sunLight.intensity = atmos.dirLightIntensity;

    this.hemiLight.color.setHex(atmos.hemiSkyHex);
    this.hemiLight.groundColor.setHex(atmos.hemiGroundHex);
    this.hemiLight.intensity = atmos.hemiIntensity;

    this.scene.environmentIntensity = atmos.envIntensity;
    this.renderer.toneMappingExposure = atmos.exposure;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(atmos.fogColorHex);
      this.scene.fog.density = atmos.fogDensity;
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(atmos.fogColorHex);
    }

    this.worldAssets.updateAtmosphere(this.simTimeSeconds, atmos);
    const t = this.physics.telemetry;
    this.skyWeather.update(
      dt,
      this.camera,
      t.position,
      t.quaternion,
      t.speedKmh,
      atmos,
      this.cameraMode === 'cockpit' && this.gameState === 'playing',
    );
  }

  private applyImmediateSystemsVisuals(): void {
    const leftBlinkOn =
      this.systemsState.indicatorBlinkOn &&
      (this.systemsState.indicatorMode === 'left' || this.systemsState.indicatorMode === 'hazard');
    const rightBlinkOn =
      this.systemsState.indicatorBlinkOn &&
      (this.systemsState.indicatorMode === 'right' || this.systemsState.indicatorMode === 'hazard');
    this.lastSystemsVisuals = {
      ...this.lastSystemsVisuals,
      headlightsOn: this.systemsState.headlightsOn,
      leftBlinkOn,
      rightBlinkOn,
      doorProgress: this.systemsState.doorProgress,
      wiperAngleRad: this.systemsState.wiperAngleRad,
      steeringWheelRad: this.systemsState.steeringWheelRad,
      headlightBeamFactor: this.computedAtmos.headlightBeamFactor,
      dashboardBacklight: this.computedAtmos.dashboardBacklight,
      nightFactor: this.computedAtmos.nightFactor,
    };
    this.busRig.updateSystemsVisuals(this.lastSystemsVisuals);
    this.modelLoader.applySystemsToBindings(this.customBindings, this.lastSystemsVisuals);
  }

  private updateTitleCamera(dt: number): void {
    this.titleOrbitAngle += dt * 0.14;
    const busPos = this.physics.telemetry.position;
    const angle = 0.42 + Math.sin(this.titleOrbitAngle) * 0.34;
    const radius = 13.8;
    _desiredCamPos.set(
      busPos.x + Math.sin(angle) * radius,
      busPos.y + 2.85 + Math.cos(this.titleOrbitAngle * 0.7) * 0.3,
      busPos.z - Math.cos(angle) * radius,
    );
    _desiredLookTarget.set(busPos.x - 1.4, busPos.y + 1.05, busPos.z + 1.2);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredCamPos.x, 3.8, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredCamPos.y, 3.8, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredCamPos.z, 3.8, dt);
    _currentLookTarget.x = THREE.MathUtils.damp(_currentLookTarget.x, _desiredLookTarget.x, 4.2, dt);
    _currentLookTarget.y = THREE.MathUtils.damp(_currentLookTarget.y, _desiredLookTarget.y, 4.2, dt);
    _currentLookTarget.z = THREE.MathUtils.damp(_currentLookTarget.z, _desiredLookTarget.z, 4.2, dt);
    this.camera.lookAt(_currentLookTarget);
  }

  private updateChaseCamera(dt: number, steerInput = 0): void {
    const t = this.physics.telemetry;
    const speedMs = t.speedKmh / 3.6;
    const accelMs2 = THREE.MathUtils.clamp((speedMs - this.smoothedCamSpeedMs) / Math.max(0.008, dt), -10, 10);
    this.smoothedCamSpeedMs = THREE.MathUtils.damp(this.smoothedCamSpeedMs, speedMs, 9.0, dt);

    const speedRatio = THREE.MathUtils.clamp(t.speedKmh / 85, 0, 1);
    const targetLateral = -steerInput * speedRatio * 0.72;
    this.smoothedCamLateral = THREE.MathUtils.damp(this.smoothedCamLateral, targetLateral, 5.2, dt);

    const targetPitch = THREE.MathUtils.clamp(-accelMs2 * 0.025, -0.22, 0.24);
    this.smoothedCamPitch = THREE.MathUtils.damp(this.smoothedCamPitch, targetPitch, 6.5, dt);

    if (this.cameraMode === 'cockpit') {
      const eyeLocal = this.busRig.cockpitCameraAnchor.position;
      // Subtle suspension vibration & brake dive inside driver cabin
      const cabBob = Math.sin(this.simTimeSeconds * (5.5 + speedRatio * 7.5)) * 0.008 * speedRatio;
      _offsetVec
        .set(eyeLocal.x, eyeLocal.y + cabBob - this.smoothedCamPitch * 0.14, eyeLocal.z)
        .applyQuaternion(t.quaternion);
      _desiredCamPos.copy(t.position).add(_offsetVec);

      _offsetVec
        .set(eyeLocal.x - 0.1 - this.smoothedCamLateral * 0.4, eyeLocal.y - 0.85 - this.smoothedCamPitch * 0.55, -24.0)
        .applyQuaternion(t.quaternion);
      _desiredLookTarget.copy(t.position).add(_offsetVec);

      this.camera.position.copy(_desiredCamPos);
      _currentLookTarget.copy(_desiredLookTarget);
    } else if (this.cameraMode === 'hood') {
      _offsetVec.set(0, 2.05, -4.65).applyQuaternion(t.quaternion);
      _desiredCamPos.copy(t.position).add(_offsetVec);

      _offsetVec
        .set(-this.smoothedCamLateral * 0.35, 1.85 - this.smoothedCamPitch * 0.45, -24.0)
        .applyQuaternion(t.quaternion);
      _desiredLookTarget.copy(t.position).add(_offsetVec);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredCamPos.x, 16, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredCamPos.y, 16, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredCamPos.z, 16, dt);
      _currentLookTarget.x = THREE.MathUtils.damp(_currentLookTarget.x, _desiredLookTarget.x, 16, dt);
      _currentLookTarget.y = THREE.MathUtils.damp(_currentLookTarget.y, _desiredLookTarget.y, 16, dt);
      _currentLookTarget.z = THREE.MathUtils.damp(_currentLookTarget.z, _desiredLookTarget.z, 16, dt);
    } else {
      const isFar = this.cameraMode === 'far';
      const backDist = (isFar ? 19.0 : 14.8) + speedRatio * 0.85;
      const height = isFar ? 6.6 : 5.05;
      const lookAhead = isFar ? -11.0 : -9.0;

      _offsetVec
        .set(this.smoothedCamLateral, height - this.smoothedCamPitch * 0.4, backDist)
        .applyQuaternion(t.quaternion);
      _desiredCamPos.copy(t.position).add(_offsetVec);
      _desiredCamPos.y = Math.max(_desiredCamPos.y, t.position.y + 2.75);

      _offsetVec
        .set(-this.smoothedCamLateral * 0.35, 1.85 + this.smoothedCamPitch * 0.35, lookAhead)
        .applyQuaternion(t.quaternion);
      _desiredLookTarget.copy(t.position).add(_offsetVec);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredCamPos.x, 6.8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredCamPos.y, 6.4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredCamPos.z, 7.2, dt);
      _currentLookTarget.x = THREE.MathUtils.damp(_currentLookTarget.x, _desiredLookTarget.x, 9.2, dt);
      _currentLookTarget.y = THREE.MathUtils.damp(_currentLookTarget.y, _desiredLookTarget.y, 8.8, dt);
      _currentLookTarget.z = THREE.MathUtils.damp(_currentLookTarget.z, _desiredLookTarget.z, 9.2, dt);
    }

    const baseFov = this.cameraMode === 'cockpit' ? 68 : 55;
    const targetFov = baseFov + Math.min(9, (t.speedKmh / 100) * 9);
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(_currentLookTarget);

    if (this.cameraTrauma > 0.01 && this.cameraMode !== 'cockpit') {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.08;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }
  }

  private snapCameraImmediate(): void {
    const t = this.physics.telemetry;
    if (this.gameState === 'title') {
      const angle = 0.56;
      const radius = 13.8;
      this.camera.position.set(
        t.position.x + Math.sin(angle) * radius,
        t.position.y + 2.9,
        t.position.z - Math.cos(angle) * radius,
      );
      _currentLookTarget.set(t.position.x - 1.4, t.position.y + 1.05, t.position.z + 1.2);
      this.camera.lookAt(_currentLookTarget);
    } else if (this.cameraMode === 'cockpit') {
      const eyeLocal = this.busRig.cockpitCameraAnchor.position;
      _offsetVec.copy(eyeLocal).applyQuaternion(t.quaternion);
      this.camera.position.copy(t.position).add(_offsetVec);
      _offsetVec.set(eyeLocal.x - 0.1, eyeLocal.y - 0.85, -24.0).applyQuaternion(t.quaternion);
      _currentLookTarget.copy(t.position).add(_offsetVec);
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_currentLookTarget);
    } else if (this.cameraMode === 'hood') {
      _offsetVec.set(0, 2.05, -4.65).applyQuaternion(t.quaternion);
      this.camera.position.copy(t.position).add(_offsetVec);
      _offsetVec.set(0, 1.85, -24.0).applyQuaternion(t.quaternion);
      _currentLookTarget.copy(t.position).add(_offsetVec);
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_currentLookTarget);
    } else {
      const isFar = this.cameraMode === 'far';
      _offsetVec.set(0, isFar ? 6.6 : 5.05, isFar ? 19.0 : 14.8).applyQuaternion(t.quaternion);
      this.camera.position.copy(t.position).add(_offsetVec);
      _offsetVec.set(0, 1.85, isFar ? -11.0 : -9.0).applyQuaternion(t.quaternion);
      _currentLookTarget.copy(t.position).add(_offsetVec);
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(_currentLookTarget);
    }
  }

  private getObjectiveInfo(
    busDistMeters: number,
  ): { nextStopName: string; nextStopDist: number; objectiveText: string; routeLengthMeters: number } {
    const pState = this.worldAssets.passengerSystem.state;
    const depStop =
      PASSENGER_STOPS.find((s) => s.id === this.activeRoute.departureStopId) ?? PASSENGER_STOPS[0];
    const destStop =
      PASSENGER_STOPS.find((s) => s.id === this.activeRoute.destinationStopId) ??
      PASSENGER_STOPS[PASSENGER_STOPS.length - 1];

    const routeStops = PASSENGER_STOPS.filter((s) => this.activeRoute.activeStopIds.includes(s.id));
    let nextStop = destStop;
    if (!pState.hasBoardedAtDeparture) {
      nextStop = depStop;
    } else {
      for (const s of routeStops) {
        if (s.id === depStop.id) continue;
        if (busDistMeters <= s.zDistance + 9) {
          nextStop = s;
          break;
        }
      }
    }

    const nextDist = Math.max(0, Math.round(nextStop.zDistance - busDistMeters));
    let objectiveText = '';
    if (this.fuelLiters <= 0.05) {
      objectiveText = 'Out of diesel! Pause [Esc] for Road Service';
    } else if (pState.journeyStage === 'drive_to_departure') {
      objectiveText = `Drive to Departure: ${depStop.name}`;
    } else if (pState.journeyStage === 'boarding_departure') {
      objectiveText = `Board passengers at ${depStop.name} [O]`;
    } else if (pState.journeyStage === 'unloading_destination') {
      objectiveText = `Unload passengers at ${destStop.name} [O]`;
    } else if (pState.journeyStage === 'completed') {
      objectiveText = 'Journey Complete!';
    } else {
      objectiveText = `Drive to ${destStop.name}`;
    }

    return {
      nextStopName: nextStop.name,
      nextStopDist: nextDist,
      objectiveText,
      routeLengthMeters: Math.max(100, destStop.zDistance - this.activeRoute.spawnDistMeters),
    };
  }

  private emitHudSnapshot(): void {
    const t = this.physics.telemetry;
    const rawDist = Math.max(0, Math.round(-t.position.z));
    const pState = this.worldAssets.passengerSystem.state;
    const fState = this.worldAssets.fuelStationSystem.state;
    const upcoming = getUpcomingSignalForDistance(rawDist, this.simTimeSeconds);
    const obj = this.getObjectiveInfo(rawDist);
    const drivenOnRoute = Math.max(0, rawDist - this.activeRoute.spawnDistMeters);

    this.callbacks.onHudUpdate({
      speedKmh: Math.round(t.speedKmh),
      gear: t.gear,
      rpmRatio: t.rpmRatio,
      handbrake: t.handbrake,
      braking: t.braking,
      reversing: t.reversing,
      headlightsOn: this.systemsState.headlightsOn,
      indicatorMode: this.systemsState.indicatorMode,
      indicatorBlinkOn: this.systemsState.indicatorBlinkOn,
      doorsOpen: this.systemsState.doorsOpen,
      wipersOn: this.systemsState.wipersOn,
      steeringWheelDeg: Math.round((this.systemsState.steeringWheelRad * 180) / Math.PI),
      distanceMeters: drivenOnRoute,
      routeLengthMeters: obj.routeLengthMeters,
      routeId: this.activeRoute.id,
      routeName: this.activeRoute.name,
      journeyStage: pState.journeyStage,
      objectiveText: obj.objectiveText,
      nextStopName: obj.nextStopName,
      nextStopDistanceMeters: obj.nextStopDist,
      elapsedSeconds: Math.floor(this.elapsedDriveSeconds),
      topSpeedKmh: Math.round(this.topSpeedKmh),
      cameraMode: this.cameraMode,
      muted: this.muted,
      customModelName: this.customModelName,
      customRigBoundCount: this.customBindings?.boundCount ?? 0,
      busName: this.activeBusSpec.name,
      passengerCount: pState.onboardCount,
      maxPassengers: this.activeBusStats.seatCapacity,
      totalPassengersServed: pState.totalServedCount,
      fareIncomeBdt: pState.fareIncomeBdt,
      inPickupZone: pState.inPickupZone,
      isBusStoppedInZone: pState.isBusStoppedInZone,
      stopPrompt: pState.promptText,
      fuelLiters: Math.round(this.fuelLiters),
      maxFuelLiters: this.activeBusStats.maxFuelLiters,
      fuelPercent: Math.round((this.fuelLiters / Math.max(1, this.activeBusStats.maxFuelLiters)) * 100),
      conditionPercent: Math.round(this.conditionPct),
      inFuelZone: fState.inFuelZone,
      isStoppedInFuelZone: fState.isStoppedInFuelZone,
      isRefueling: fState.isRefueling,
      fuelPrompt: fState.promptText,
      careerMoneyBdt: Math.round(this.careerMoneyBdt),
      careerLevel: this.careerLevel,
      timeOfDayHours: this.computedAtmos.timeOfDayHours,
      timePreset: this.atmosphereState.timePreset,
      timeLabel: this.computedAtmos.formattedClock,
      weatherMode: this.atmosphereState.weatherMode,
      wetnessRatio: this.computedAtmos.wetnessRatio,
      nightFactor: this.computedAtmos.nightFactor,
      dashboardBacklight: this.computedAtmos.dashboardBacklight,
      upcomingSignal: upcoming
        ? {
            name: upcoming.name,
            color: upcoming.color,
            distanceMeters: upcoming.distanceMeters,
          }
        : null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver?.disconnect();

    this.audio.dispose();
    this.physics.dispose();
    this.busRig?.dispose();
    this.skyWeather?.dispose();
    this.worldAssets?.dispose();
    this.textures?.dispose();
    this.modelLoader.dispose();
    this.envTexture?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
