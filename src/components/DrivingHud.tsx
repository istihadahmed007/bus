import React from 'react';
import type { HudSnapshot, IndicatorMode } from '../game/types';

interface DrivingHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onCycleCamera: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onToggleMute: () => void;
  onHornChange: (pressed: boolean) => void;
  onRefuelChange: (pressed: boolean) => void;
  onToggleHeadlights: () => void;
  onToggleIndicator: (mode: Exclude<IndicatorMode, 'off'>) => void;
  onToggleDoors: () => void;
  onToggleWipers: () => void;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

export const DrivingHud: React.FC<DrivingHudProps> = ({
  hud,
  onPause,
  onCycleCamera,
  onCycleTime,
  onCycleWeather,
  onToggleMute,
  onHornChange,
  onRefuelChange,
  onToggleHeadlights,
  onToggleIndicator,
  onToggleDoors,
  onToggleWipers,
}) => {
  // Speedometer needle sweep from -130 deg (0 km/h) to +130 deg (120 km/h)
  const clampedSpeed = Math.min(120, Math.max(0, hud.speedKmh));
  const needleAngle = -130 + (clampedSpeed / 120) * 260;
  const routePercent = Math.min(
    100,
    Math.round((hud.distanceMeters / Math.max(1, hud.routeLengthMeters)) * 100),
  );

  const cameraLabel =
    hud.cameraMode === 'chase'
      ? 'Chase'
      : hud.cameraMode === 'cockpit'
        ? 'Cockpit'
        : hud.cameraMode === 'far'
          ? 'Wide'
          : 'Hood';

  const leftActive =
    hud.indicatorBlinkOn && (hud.indicatorMode === 'left' || hud.indicatorMode === 'hazard');
  const rightActive =
    hud.indicatorBlinkOn && (hud.indicatorMode === 'right' || hud.indicatorMode === 'hazard');

  const dashLit = hud.headlightsOn && hud.dashboardBacklight > 0.28;
  const backlightStrength = hud.headlightsOn ? hud.dashboardBacklight : 0.08;
  const weatherLabel =
    hud.weatherMode === 'monsoon' ? 'Monsoon' : hud.weatherMode === 'rain' ? 'Rain' : 'Clear';
  const timeChipLabel =
    hud.timePreset === 'auto'
      ? hud.timeLabel.split('·')[1]?.trim() || 'Auto'
      : hud.timePreset.charAt(0).toUpperCase() + hud.timePreset.slice(1);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
      {/* Top Row: Compact Highway Route Sign (Top-Left) + Utility Icon Controls (Top-Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Bangladeshi N1 Highway Route & Career Objective Plaque */}
        <div
          className="rounded-lg border-2 border-[#e9e4d4]/85 bg-[#0b4b30]/94 px-3.5 py-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
          style={{ minWidth: '245px', maxWidth: '300px' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display rounded bg-[#f5c233] px-1.5 py-0.5 text-xs font-bold text-[#101913]">
              N1
            </span>
            <span className="font-display truncate text-xs font-semibold tracking-wider text-[#cce9d8] uppercase">
              {hud.routeName}
            </span>
            <span className="font-display tabular-nums text-xs font-bold text-[#f7c948]">
              {formatDistance(hud.nextStopDistanceMeters)}
            </span>
          </div>
          <div
            className="mt-1.5 font-display text-xs font-bold leading-snug text-[#f7c948]"
            data-testid="career-objective"
          >
            {hud.objectiveText}
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-white">
              {hud.nextStopName}
            </span>
            <span className="tabular-nums text-xs font-semibold text-[#b8dfc8]">
              {routePercent}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#072e1d]">
            <div
              className="h-full bg-[#f5c233] transition-[width] duration-150"
              style={{ width: `${routePercent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#e9e4d4]/20 pt-1.5 text-xs">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold text-[#b8dfc8] uppercase">Pax</span>
              <span
                className="font-display tabular-nums font-bold text-white"
                data-testid="passenger-count"
              >
                {hud.passengerCount}/{hud.maxPassengers}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold text-[#b8dfc8] uppercase">Fare</span>
              <span
                className="font-display tabular-nums font-bold text-[#6bf19e]"
                data-testid="fare-income"
              >
                ৳{hud.fareIncomeBdt}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-bold text-[#b8dfc8] uppercase">Bank</span>
              <span
                className="font-display tabular-nums font-bold text-[#f5c233]"
                data-testid="hud-bank"
              >
                ৳{hud.careerMoneyBdt.toLocaleString()}
              </span>
            </div>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#e9e4d4]/15 pt-1 text-[10px] font-semibold tracking-wider text-[#b8dfc8] uppercase">
            <span className="tabular-nums" data-testid="hud-time-label">
              {hud.timeLabel}
            </span>
            <span
              className={
                hud.weatherMode === 'clear' ? 'text-[#cde6d7]' : 'font-bold text-[#7dd3fc]'
              }
              data-testid="hud-weather-label"
            >
              {weatherLabel}
            </span>
          </div>
        </div>

        {/* Top-Center Contextual Traffic Signal, Pickup Bay & Fuel Station Prompts */}
        <div className="flex flex-col items-center gap-2">
          {hud.upcomingSignal && (
            <div
              data-testid="signal-indicator"
              className="flex items-center gap-2.5 rounded-lg border-2 border-[#e9e4d4]/80 bg-[#0d1c14]/94 px-3 py-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
            >
              <span
                className={`h-3.5 w-3.5 rounded-full border border-white/50 ${
                  hud.upcomingSignal.color === 'red'
                    ? 'bg-[#ef4444]'
                    : hud.upcomingSignal.color === 'amber'
                      ? 'bg-[#f59e0b]'
                      : 'bg-[#22c55e]'
                }`}
              />
              <span className="font-display text-xs font-bold tracking-wide text-white uppercase">
                {hud.upcomingSignal.name}
              </span>
              <span
                className={`font-display tabular-nums text-xs font-bold uppercase ${
                  hud.upcomingSignal.color === 'red'
                    ? 'text-[#fca5a5]'
                    : hud.upcomingSignal.color === 'amber'
                      ? 'text-[#fcd34d]'
                      : 'text-[#86efac]'
                }`}
              >
                {hud.upcomingSignal.color} · {hud.upcomingSignal.distanceMeters}m
              </span>
            </div>
          )}

          {hud.inPickupZone && hud.stopPrompt && (
            <div
              data-testid="pickup-prompt"
              className={`rounded-lg border-2 px-4 py-1.5 text-center shadow-[0_6px_18px_rgba(0,0,0,0.48)] ${
                hud.isBusStoppedInZone
                  ? 'border-[#6bf19e] bg-[#0d3b26]/95 text-[#eafff2]'
                  : 'border-[#f5c233] bg-[#2a220a]/95 text-[#fef3c7]'
              }`}
            >
              <span className="font-display text-xs font-bold tracking-wide uppercase">
                {hud.stopPrompt}
              </span>
            </div>
          )}

          {hud.inFuelZone && hud.fuelPrompt && (
            <div
              data-testid="fuel-prompt"
              className="pointer-events-auto flex items-center gap-3 rounded-lg border-2 border-[#38bdf8] bg-[#092435]/95 px-4 py-1.5 text-[#e0f2fe] shadow-[0_6px_18px_rgba(0,0,0,0.48)]"
            >
              <span className="font-display text-xs font-bold tracking-wide uppercase">
                {hud.fuelPrompt}
              </span>
              {hud.isStoppedInFuelZone && hud.fuelLiters < hud.maxFuelLiters && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-refuel-btn"
                  onPointerDown={(e) => {
                    e.currentTarget.blur();
                    onRefuelChange(true);
                  }}
                  onPointerUp={() => onRefuelChange(false)}
                  onPointerLeave={() => onRefuelChange(false)}
                  className="font-display cursor-pointer rounded border border-[#f5c233] bg-[#f5c233] px-2.5 py-1 text-[11px] font-bold text-[#101913] uppercase hover:bg-[#ffd24d]"
                >
                  Hold Refuel [F]
                </button>
              )}
            </div>
          )}

          {(hud.fuelPercent <= 15 || hud.conditionPercent <= 35) && (
            <div
              data-testid="vitals-warning"
              className="rounded-lg border-2 border-[#ef4444] bg-[#450a0a]/95 px-3.5 py-1 text-center text-xs font-bold text-[#fecaca]"
            >
              {hud.fuelPercent <= 15
                ? 'LOW DIESEL — Pull into Padma Fuel Station or Pause for Road Service'
                : 'HEAVY COACH DAMAGE — Drive carefully and repair in Garage'}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Cycle time of day (current: ${hud.timePreset})`}
            title={`Time of Day: ${hud.timeLabel} [K]`}
            data-testid="time-cycle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleTime();
            }}
            className="flex h-11 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border-2 border-[#e9e4d4]/75 bg-[#12261c]/90 px-2.5 text-xs font-bold text-[#f6f3ea] shadow-[0_4px_12px_rgba(0,0,0,0.4)] hover:bg-[#1a3a2a] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#f5c233]" fill="none" stroke="currentColor" strokeWidth="2.1">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5v4.8l3.2 1.8" />
            </svg>
            <span className="font-display uppercase tracking-wider">{timeChipLabel}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`Cycle weather (current: ${weatherLabel})`}
            title={`Weather: ${weatherLabel} [U]`}
            data-testid="weather-cycle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleWeather();
            }}
            className={`flex h-11 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border-2 px-2.5 text-xs font-bold shadow-[0_4px_12px_rgba(0,0,0,0.4)] cursor-pointer ${
              hud.weatherMode === 'clear'
                ? 'border-[#e9e4d4]/75 bg-[#12261c]/90 text-[#f6f3ea] hover:bg-[#1a3a2a]'
                : 'border-[#7dd3fc] bg-[#0e394d]/95 text-[#e0f2fe] hover:bg-[#144c66]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M6.5 16a4 4 0 0 1-.5-7.95A5.5 5.5 0 0 1 16.7 6.8 3.8 3.8 0 0 1 18 14.2" />
              <path d="M9 18.5v2M12.5 18.5v2M16 18.5v2" />
            </svg>
            <span className="font-display uppercase tracking-wider">{weatherLabel}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`Switch camera view (current: ${cameraLabel})`}
            title={`Camera: ${cameraLabel} [C]`}
            data-testid="camera-cycle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="flex h-11 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border-2 border-[#e9e4d4]/75 bg-[#12261c]/90 px-3 text-xs font-bold text-[#f6f3ea] shadow-[0_4px_12px_rgba(0,0,0,0.4)] hover:bg-[#1a3a2a] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 8a2 2 0 0 1 2-2h2.5l1.5-2h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            <span className="font-display uppercase tracking-wider">{cameraLabel}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Sound bus horn"
            title="Bus Horn [H]"
            onPointerDown={(e) => {
              e.currentTarget.blur();
              onHornChange(true);
            }}
            onPointerUp={() => onHornChange(false)}
            onPointerLeave={() => onHornChange(false)}
            className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[#e9e4d4]/75 bg-[#12261c]/90 text-[#f5c233] shadow-[0_4px_12px_rgba(0,0,0,0.4)] hover:bg-[#1a3a2a] active:bg-[#25523b] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M3 14v-4h5l8-4v12l-8-4H3Z" />
              <path d="M19 9.5c1.2 1.4 1.2 3.6 0 5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute engine audio' : 'Mute engine audio'}
            title={hud.muted ? 'Unmute [M]' : 'Mute [M]'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[#e9e4d4]/75 bg-[#12261c]/90 text-[#f6f3ea] shadow-[0_4px_12px_rgba(0,0,0,0.4)] hover:bg-[#1a3a2a] cursor-pointer"
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#e65c5c]" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                <path d="m22 9-6 6M16 9l6 6" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.5 5.5a9 9 0 0 1 0 13" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            title="Pause [Esc / P]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="flex h-11 items-center gap-1.5 rounded-lg border-2 border-[#f4efe0] bg-[#c82333] px-3.5 text-xs font-bold text-white shadow-[0_4px_12px_rgba(0,0,0,0.42)] hover:bg-[#da2b3c] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <rect x="6" y="5" width="4.5" height="14" rx="1" />
              <rect x="13.5" y="5" width="4.5" height="14" rx="1" />
            </svg>
            <span className="font-display uppercase tracking-wider">Pause</span>
          </button>
        </div>
      </div>

      {/* Bottom Row: Compact Coach Switches + Key Hint (Bottom-Left) & Speedometer Cluster (Bottom-Right) */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col items-start gap-2">
          {/* Interactive Coach Switch Deck */}
          <div
            className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-[#e6dec8]/70 bg-[#101c15]/92 p-1.5 shadow-[0_8px_22px_rgba(0,0,0,0.48)]"
            data-testid="coach-switches"
          >
            <button
              type="button"
              tabIndex={-1}
              title="Left Turn Indicator [Q]"
              aria-label="Toggle left turn indicator"
              aria-pressed={hud.indicatorMode === 'left'}
              data-testid="btn-ind-left"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleIndicator('left');
              }}
              className={`font-display flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold uppercase cursor-pointer ${
                leftActive
                  ? 'border-[#ffd166] bg-[#f59e0b] text-[#111913]'
                  : hud.indicatorMode === 'left'
                    ? 'border-[#f59e0b] bg-[#3b2d10] text-[#fcd34d]'
                    : 'border-[#2d4a39] bg-[#0a140e] text-[#a7c6b3] hover:bg-[#15281d]'
              }`}
            >
              <span>◀</span>
              <span className="text-[10px]">Q</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              title="Hazard Lights [X]"
              aria-label="Toggle hazard lights"
              aria-pressed={hud.indicatorMode === 'hazard'}
              data-testid="btn-ind-hazard"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleIndicator('hazard');
              }}
              className={`font-display flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold uppercase cursor-pointer ${
                hud.indicatorMode === 'hazard' && hud.indicatorBlinkOn
                  ? 'border-[#ff8c8c] bg-[#c82333] text-white'
                  : hud.indicatorMode === 'hazard'
                    ? 'border-[#e63946] bg-[#441318] text-[#fca5a5]'
                    : 'border-[#2d4a39] bg-[#0a140e] text-[#a7c6b3] hover:bg-[#15281d]'
              }`}
            >
              <span>⚠</span>
              <span className="text-[10px]">X</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              title="Right Turn Indicator [E]"
              aria-label="Toggle right turn indicator"
              aria-pressed={hud.indicatorMode === 'right'}
              data-testid="btn-ind-right"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleIndicator('right');
              }}
              className={`font-display flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold uppercase cursor-pointer ${
                rightActive
                  ? 'border-[#ffd166] bg-[#f59e0b] text-[#111913]'
                  : hud.indicatorMode === 'right'
                    ? 'border-[#f59e0b] bg-[#3b2d10] text-[#fcd34d]'
                    : 'border-[#2d4a39] bg-[#0a140e] text-[#a7c6b3] hover:bg-[#15281d]'
              }`}
            >
              <span className="text-[10px]">E</span>
              <span>▶</span>
            </button>

            <div className="mx-0.5 h-5 w-px bg-[#2b4535]" />

            <button
              type="button"
              tabIndex={-1}
              title="Headlights [L]"
              aria-label="Toggle headlights"
              aria-pressed={hud.headlightsOn}
              data-testid="btn-headlights"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleHeadlights();
              }}
              className={`font-display flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold uppercase cursor-pointer ${
                hud.headlightsOn
                  ? 'border-[#fef08a] bg-[#eab308]/25 text-[#fef08a]'
                  : 'border-[#2d4a39] bg-[#0a140e] text-[#8ba896] hover:bg-[#15281d]'
              }`}
            >
              <span>Lights</span>
              <span className="opacity-70">[L]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              title="Passenger Doors [O]"
              aria-label="Toggle passenger doors"
              aria-pressed={hud.doorsOpen}
              data-testid="btn-doors"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleDoors();
              }}
              className={`font-display flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold uppercase cursor-pointer ${
                hud.doorsOpen
                  ? 'border-[#6bf19e] bg-[#145336] text-[#6bf19e]'
                  : 'border-[#2d4a39] bg-[#0a140e] text-[#8ba896] hover:bg-[#15281d]'
              }`}
            >
              <span>Doors</span>
              <span className="opacity-70">[O]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              title="Windshield Wipers [V]"
              aria-label="Toggle windshield wipers"
              aria-pressed={hud.wipersOn}
              data-testid="btn-wipers"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleWipers();
              }}
              className={`font-display flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold uppercase cursor-pointer ${
                hud.wipersOn
                  ? 'border-[#7dd3fc] bg-[#0e4057] text-[#7dd3fc]'
                  : 'border-[#2d4a39] bg-[#0a140e] text-[#8ba896] hover:bg-[#15281d]'
              }`}
            >
              <span>Wipers</span>
              <span className="opacity-70">[V]</span>
            </button>
          </div>

          <p className="hidden sm:block font-display hud-text-stroke text-xs font-semibold tracking-wider text-[#f3efe2]/90 uppercase">
            W/S Drive · A/D Steer · Space Brake · C View · K Time · U Weather · R Reset
          </p>
        </div>

        {/* Coach Dashboard Instrument Cluster with Dynamic Night Backlighting */}
        <div
          className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-shadow duration-300 ${
            dashLit
              ? 'border-[#f5c233]/75 bg-[#0b1610]/96'
              : 'border-[#e6dec8]/75 bg-[#101c15]/94 shadow-[0_10px_28px_rgba(0,0,0,0.55)]'
          }`}
          style={
            dashLit
              ? {
                  boxShadow: `0 10px 28px rgba(0,0,0,0.62), inset 0 0 22px rgba(245,194,51,${(
                    backlightStrength * 0.16
                  ).toFixed(2)})`,
                }
              : undefined
          }
          data-testid="speedometer-cluster"
        >
          {/* Gear + Handbrake + Fuel & Condition Bars */}
          <div className="flex flex-col items-stretch gap-2 min-w-[74px]">
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex h-12 w-12 flex-col items-center justify-center rounded-xl border-2 border-[#f5c233]/80 bg-[#08120c]"
                aria-label={`Gear ${hud.gear}`}
                data-testid="gear-indicator"
              >
                <span className="text-[8px] font-bold tracking-widest text-[#9fc3ad] uppercase">
                  Gear
                </span>
                <span
                  className={`font-display tabular-nums text-xl font-bold leading-none ${
                    hud.gear === 'R'
                      ? 'text-[#ff595e]'
                      : hud.gear === 'N'
                        ? 'text-[#f5c233]'
                        : 'text-[#6bf19e]'
                  }`}
                >
                  {hud.gear}
                </span>
              </div>

              <div
                className={`font-display rounded px-1.5 py-1 text-[10px] font-bold tracking-wider uppercase border ${
                  hud.handbrake
                    ? 'border-[#ff595e] bg-[#c82333] text-white'
                    : 'border-[#2b4235] bg-[#0b1610] text-[#5e7a69]'
                }`}
              >
                P
              </div>
            </div>

            {/* Fuel Bar */}
            <div>
              <div className="flex items-center justify-between text-[9px] font-bold uppercase">
                <span className="text-[#9fc3ad]">Fuel</span>
                <span
                  className={`tabular-nums ${
                    hud.fuelPercent <= 15 ? 'text-[#ff6b6b]' : 'text-[#f5c233]'
                  }`}
                  data-testid="hud-fuel-pct"
                >
                  {hud.fuelPercent}%
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#07120c]">
                <div
                  className={`h-full ${hud.fuelPercent <= 15 ? 'bg-[#ef4444]' : 'bg-[#f5c233]'}`}
                  style={{ width: `${Math.min(100, Math.max(0, hud.fuelPercent))}%` }}
                />
              </div>
            </div>

            {/* Bus Condition Bar */}
            <div>
              <div className="flex items-center justify-between text-[9px] font-bold uppercase">
                <span className="text-[#9fc3ad]">Cond</span>
                <span
                  className={`tabular-nums ${
                    hud.conditionPercent <= 40 ? 'text-[#ff6b6b]' : 'text-[#6bf19e]'
                  }`}
                  data-testid="hud-cond-pct"
                >
                  {hud.conditionPercent}%
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#07120c]">
                <div
                  className={`h-full ${hud.conditionPercent <= 40 ? 'bg-[#ef4444]' : 'bg-[#22c55e]'}`}
                  style={{ width: `${Math.min(100, Math.max(0, hud.conditionPercent))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Custom SVG Analog + Digital Speedometer Dial */}
          <div className="relative h-[134px] w-[148px] flex items-center justify-center">
            <svg viewBox="0 0 160 148" className="h-full w-full" aria-hidden="true">
              <defs>
                <radialGradient id="dashDialBacklight" cx="50%" cy="46%" r="54%">
                  <stop
                    offset="0%"
                    stopColor={dashLit ? '#163523' : '#0c1a12'}
                  />
                  <stop offset="100%" stopColor="#07100b" />
                </radialGradient>
              </defs>
              <circle
                cx="80"
                cy="68"
                r="58"
                fill="url(#dashDialBacklight)"
                stroke={dashLit ? '#59946f' : '#2c4938'}
                strokeWidth="4"
              />

              {[0, 20, 40, 60, 80, 100, 120].map((val) => {
                const deg = -130 + (val / 120) * 260;
                const rad = ((deg - 90) * Math.PI) / 180;
                const x1 = 80 + Math.cos(rad) * 43;
                const y1 = 68 + Math.sin(rad) * 43;
                const x2 = 80 + Math.cos(rad) * 52;
                const y2 = 68 + Math.sin(rad) * 52;
                const tx = 80 + Math.cos(rad) * 33;
                const ty = 68 + Math.sin(rad) * 33;
                const isRed = val >= 100;
                const tickStroke = isRed ? '#ef4444' : dashLit ? '#ffe6a6' : '#d8e8dc';
                const numFill = isRed ? '#ff7b7b' : dashLit ? '#ffd875' : '#a7c6b3';
                return (
                  <g key={val}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={tickStroke}
                      strokeWidth={val % 40 === 0 ? '2.4' : '1.5'}
                    />
                    <text
                      x={tx}
                      y={ty + 3}
                      textAnchor="middle"
                      fill={numFill}
                      fontFamily="Chakra Petch, sans-serif"
                      fontSize="8.5"
                      fontWeight="700"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              <g transform={`rotate(${needleAngle} 80 68)`}>
                <polygon points="77.8,68 82.2,68 80,20" fill={dashLit ? '#ff595e' : '#ef4444'} />
                <circle cx="80" cy="68" r="5.5" fill="#f4efe0" stroke="#101c15" strokeWidth="2" />
              </g>

              <rect
                x="44"
                y="92"
                width="72"
                height="36"
                rx="6"
                fill={dashLit ? '#0a1f14' : '#060d09'}
                stroke={dashLit ? '#4f8f69' : '#233d2e'}
                strokeWidth="1.5"
              />

              <rect x="34" y="135" width="92" height="6" rx="3" fill="#172b1f" />
              <rect
                x="34"
                y="135"
                width={Math.round(92 * Math.min(1, Math.max(0.06, hud.rpmRatio)))}
                height="6"
                rx="3"
                fill={hud.rpmRatio > 0.85 ? '#ef4444' : '#f5c233'}
              />
            </svg>

            <div className="absolute bottom-[20px] flex flex-col items-center">
              <span
                className="font-display tabular-nums text-[21px] font-bold leading-none text-white"
                data-testid="speed-value"
              >
                {hud.speedKmh}
              </span>
              <span className="mt-0.5 text-[8px] font-bold tracking-widest text-[#9bc2ab] uppercase">
                KM/H
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
