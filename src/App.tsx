import { useCallback, useEffect, useRef, useState } from 'react';
import { CareerHubModal, type CareerModalTab } from './components/CareerHubModal';
import { DrivingHud } from './components/DrivingHud';
import { GameModal } from './components/GameModal';
import { TitleScreen } from './components/TitleScreen';
import { BusGameEngine, type CareerSessionConfig } from './game/BusGameEngine';
import { getBusSpecById, getRouteSpecById } from './game/career/careerCatalog';
import {
  buyBus,
  completeCareerTrip,
  createOwnedBusState,
  getLevelProgress,
  loadCareerProfile,
  refillBusFuel,
  repairBus,
  saveCareerProfile,
  selectBus,
  selectRoute,
  updateOwnedBusVitals,
  upgradeBusPart,
  type CareerProfile,
  type TripCompletionResult,
  type UpgradePart,
} from './game/career/careerState';
import type { GameState, HudSnapshot, IndicatorMode, TimePreset, WeatherMode } from './game/types';
import { ROUTE_FINISH_METERS, ROUTE_STOPS } from './game/vehicleMath';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  gear: 'N',
  rpmRatio: 0.18,
  handbrake: false,
  braking: false,
  reversing: false,
  headlightsOn: true,
  indicatorMode: 'off',
  indicatorBlinkOn: false,
  doorsOpen: false,
  wipersOn: false,
  steeringWheelDeg: 0,
  distanceMeters: 0,
  routeLengthMeters: ROUTE_FINISH_METERS,
  routeId: 'dhaka_kanchpur',
  routeName: 'Dhaka → Kanchpur Shuttle',
  journeyStage: 'drive_to_departure',
  objectiveText: 'Drive to Departure: Dhaka Jatrabari Terminal',
  nextStopName: ROUTE_STOPS[0].name,
  nextStopDistanceMeters: ROUTE_STOPS[0].zDistance,
  elapsedSeconds: 0,
  topSpeedKmh: 0,
  cameraMode: 'chase',
  muted: false,
  customModelName: null,
  customRigBoundCount: 0,
  busName: 'Bangla Express AC',
  passengerCount: 0,
  maxPassengers: 40,
  totalPassengersServed: 0,
  fareIncomeBdt: 0,
  inPickupZone: false,
  isBusStoppedInZone: false,
  stopPrompt: null,
  fuelLiters: 180,
  maxFuelLiters: 180,
  fuelPercent: 100,
  conditionPercent: 100,
  inFuelZone: false,
  isStoppedInFuelZone: false,
  isRefueling: false,
  fuelPrompt: null,
  careerMoneyBdt: 1500,
  careerLevel: 1,
  timeOfDayHours: 16.35,
  timePreset: 'auto',
  timeLabel: '04:21 PM · Day',
  weatherMode: 'clear',
  wetnessRatio: 0,
  nightFactor: 0,
  dashboardBacklight: 0.15,
  upcomingSignal: null,
};

function shouldAutoStart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function getInitialRouteDistance(): number {
  if (typeof window === 'undefined') return 0;
  const raw = Number(new URLSearchParams(window.location.search).get('d'));
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function buildSessionConfig(profile: CareerProfile): CareerSessionConfig {
  const busSpec = getBusSpecById(profile.selectedBusId);
  const ownedState = profile.ownedBuses[busSpec.id] ?? createOwnedBusState(busSpec);
  const routeSpec = getRouteSpecById(profile.selectedRouteId);
  const { level } = getLevelProgress(profile.xp);
  return {
    busSpec,
    ownedState,
    routeSpec,
    careerMoneyBdt: profile.moneyBdt,
    careerLevel: level,
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BusGameEngine | null>(null);

  const initialGameState: GameState = shouldAutoStart() ? 'playing' : 'title';
  const [gameState, setGameState] = useState<GameState>(initialGameState);
  const [careerProfile, setCareerProfile] = useState<CareerProfile>(() => loadCareerProfile());
  const careerProfileRef = useRef<CareerProfile>(careerProfile);
  const [careerModalTab, setCareerModalTab] = useState<CareerModalTab | null>(null);
  const [lastTripResult, setLastTripResult] = useState<TripCompletionResult | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [engineReady, setEngineReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const updateAndPersistCareer = useCallback(
    (updater: (prev: CareerProfile) => CareerProfile, syncEngineReset = false) => {
      setCareerProfile((prev) => {
        const next = updater(prev);
        careerProfileRef.current = next;
        saveCareerProfile(next);
        if (engineRef.current) {
          engineRef.current.applyCareerSessionConfig(buildSessionConfig(next), syncEngineReset);
        }
        return next;
      });
    },
    [],
  );

  // Mirror state machine to document.body.dataset.state for predictable transitions & testing
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  // Mount Three.js + Rapier3D engine once in an isolated container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initialSession = buildSessionConfig(careerProfileRef.current);

    const engine = new BusGameEngine(container, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onGameStateChange: (nextState) => {
        document.body.dataset.state = nextState;
        setGameState(nextState);
      },
      onVitalsSync: (busId, fuelLiters, conditionPct, moneyDeltaBdt) => {
        setCareerProfile((prev) => {
          const next = updateOwnedBusVitals(prev, busId, fuelLiters, conditionPct, moneyDeltaBdt);
          careerProfileRef.current = next;
          saveCareerProfile(next);
          return next;
        });
      },
      onTripCompleted: (summary) => {
        setCareerProfile((prev) => {
          const result = completeCareerTrip(prev, summary);
          careerProfileRef.current = result.profile;
          saveCareerProfile(result.profile);
          setLastTripResult(result);
          engineRef.current?.applyCareerSessionConfig(buildSessionConfig(result.profile), false);
          return result.profile;
        });
      },
      onReady: () => setEngineReady(true),
      onError: (msg) => setErrorMessage(msg),
    });

    engineRef.current = engine;
    void engine.init(initialGameState, getInitialRouteDistance(), initialSession);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStart = useCallback(() => {
    setCareerModalTab(null);
    setLastTripResult(null);
    const session = buildSessionConfig(careerProfileRef.current);
    engineRef.current?.applyCareerSessionConfig(session, true);
    document.body.dataset.state = 'playing';
    setGameState('playing');
    engineRef.current?.startPlaying();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
  }, []);

  const handleRestart = useCallback(() => {
    setLastTripResult(null);
    engineRef.current?.applyCareerSessionConfig(buildSessionConfig(careerProfileRef.current), false);
    engineRef.current?.restartRoute();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setLastTripResult(null);
    engineRef.current?.applyCareerSessionConfig(buildSessionConfig(careerProfileRef.current), false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleEmergencyService = useCallback(() => {
    engineRef.current?.emergencyRoadService();
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCameraMode();
  }, []);

  const handleCycleTime = useCallback(() => {
    engineRef.current?.cycleTimePreset();
  }, []);

  const handleCycleWeather = useCallback(() => {
    engineRef.current?.cycleWeather();
  }, []);

  const handleSetTimePreset = useCallback((preset: TimePreset) => {
    engineRef.current?.setTimePreset(preset);
  }, []);

  const handleSetWeatherMode = useCallback((mode: WeatherMode) => {
    engineRef.current?.setWeatherMode(mode);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleHornChange = useCallback((pressed: boolean) => {
    engineRef.current?.setHudHorn(pressed);
  }, []);

  const handleRefuelChange = useCallback((pressed: boolean) => {
    engineRef.current?.setHudRefuel(pressed);
  }, []);

  const handleToggleHeadlights = useCallback(() => {
    engineRef.current?.toggleHeadlights();
  }, []);

  const handleToggleIndicator = useCallback((mode: Exclude<IndicatorMode, 'off'>) => {
    engineRef.current?.toggleIndicator(mode);
  }, []);

  const handleToggleDoors = useCallback(() => {
    engineRef.current?.toggleDoors();
  }, []);

  const handleToggleWipers = useCallback(() => {
    engineRef.current?.toggleWipers();
  }, []);

  const handleLoadCustomGlb = useCallback(async (file: File) => {
    if (!engineRef.current) return;
    await engineRef.current.loadCustomBusGlb(file);
  }, []);

  const handleResetCustomGlb = useCallback(() => {
    engineRef.current?.clearCustomBusGlb();
  }, []);

  const handleExportGlb = useCallback(async () => {
    if (!engineRef.current) return;
    await engineRef.current.exportCoachGlb();
  }, []);

  // Career Hub Actions
  const handleSelectBus = useCallback(
    (busId: string) => updateAndPersistCareer((p) => selectBus(p, busId), true),
    [updateAndPersistCareer],
  );
  const handleBuyBus = useCallback(
    (busId: string) => updateAndPersistCareer((p) => buyBus(p, busId), true),
    [updateAndPersistCareer],
  );
  const handleUpgradeBus = useCallback(
    (busId: string, part: UpgradePart) =>
      updateAndPersistCareer((p) => upgradeBusPart(p, busId, part), false),
    [updateAndPersistCareer],
  );
  const handleRepairBus = useCallback(
    (busId: string) => updateAndPersistCareer((p) => repairBus(p, busId), false),
    [updateAndPersistCareer],
  );
  const handleRefillBus = useCallback(
    (busId: string) => updateAndPersistCareer((p) => refillBusFuel(p, busId), false),
    [updateAndPersistCareer],
  );
  const handleSelectRoute = useCallback(
    (routeId: string) => updateAndPersistCareer((p) => selectRoute(p, routeId), true),
    [updateAndPersistCareer],
  );

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#121c16]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Error State Overlay (if WebGL/WASM fails) */}
      {errorMessage && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#09130d]/95 p-6">
          <div className="max-w-md rounded-xl border-2 border-[#e63946] bg-[#14231b] p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-white uppercase">
              3D Engine Unavailable
            </h1>
            <p className="mt-2 text-sm text-stone-300">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Title Screen & Career Hub Launch */}
      {gameState === 'title' && !errorMessage && (
        <>
          <TitleScreen
            ready={engineReady}
            profile={careerProfile}
            onStart={handleStart}
            onOpenModal={(tab) => setCareerModalTab(tab)}
          />
          {careerModalTab && (
            <CareerHubModal
              tab={careerModalTab}
              profile={careerProfile}
              onChangeTab={setCareerModalTab}
              onClose={() => setCareerModalTab(null)}
              onSelectBus={handleSelectBus}
              onBuyBus={handleBuyBus}
              onUpgradeBus={handleUpgradeBus}
              onRepairBus={handleRepairBus}
              onRefillBus={handleRefillBus}
              onSelectRoute={handleSelectRoute}
              onStartDrive={handleStart}
            />
          )}
        </>
      )}

      {/* Active Playing HUD */}
      {gameState === 'playing' && !errorMessage && (
        <DrivingHud
          hud={hud}
          onPause={handlePause}
          onCycleCamera={handleCycleCamera}
          onCycleTime={handleCycleTime}
          onCycleWeather={handleCycleWeather}
          onToggleMute={handleToggleMute}
          onHornChange={handleHornChange}
          onRefuelChange={handleRefuelChange}
          onToggleHeadlights={handleToggleHeadlights}
          onToggleIndicator={handleToggleIndicator}
          onToggleDoors={handleToggleDoors}
          onToggleWipers={handleToggleWipers}
        />
      )}

      {/* Pause / Journey Complete Modal */}
      {(gameState === 'paused' || gameState === 'gameover') && !errorMessage && (
        <GameModal
          gameState={gameState}
          hud={hud}
          lastTripResult={lastTripResult}
          onResume={handleResume}
          onRestart={handleRestart}
          onReturnToTitle={handleReturnToTitle}
          onCycleCamera={handleCycleCamera}
          onSetTimePreset={handleSetTimePreset}
          onSetWeatherMode={handleSetWeatherMode}
          onEmergencyService={handleEmergencyService}
          onLoadCustomGlb={handleLoadCustomGlb}
          onResetCustomGlb={handleResetCustomGlb}
          onExportGlb={handleExportGlb}
        />
      )}
    </main>
  );
}
