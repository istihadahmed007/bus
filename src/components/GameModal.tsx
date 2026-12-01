import React, { useRef, useState } from 'react';
import { BUS_GLTF_NODE_CONVENTIONS } from '../game/assets/ModelLoader';
import type { TripCompletionResult } from '../game/career/careerState';
import type { GameState, HudSnapshot, TimePreset, WeatherMode } from '../game/types';

interface GameModalProps {
  gameState: GameState;
  hud: HudSnapshot;
  lastTripResult: TripCompletionResult | null;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
  onCycleCamera: () => void;
  onSetTimePreset: (preset: TimePreset) => void;
  onSetWeatherMode: (mode: WeatherMode) => void;
  onEmergencyService: () => void;
  onLoadCustomGlb: (file: File) => Promise<void>;
  onResetCustomGlb: () => void;
  onExportGlb: () => Promise<void>;
}

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const GameModal: React.FC<GameModalProps> = ({
  gameState,
  hud,
  lastTripResult,
  onResume,
  onRestart,
  onReturnToTitle,
  onCycleCamera,
  onSetTimePreset,
  onSetWeatherMode,
  onEmergencyService,
  onLoadCustomGlb,
  onResetCustomGlb,
  onExportGlb,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [glbError, setGlbError] = useState<string | null>(null);
  const [loadingGlb, setLoadingGlb] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);

  if (gameState !== 'paused' && gameState !== 'gameover') {
    return null;
  }

  const isComplete = gameState === 'gameover';
  const needsEmergencyService = hud.fuelPercent < 60 || hud.conditionPercent < 85;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGlbError(null);
    setLoadingGlb(true);
    try {
      await onLoadCustomGlb(file);
    } catch {
      setGlbError('Could not parse this .glb/.gltf model file.');
    } finally {
      setLoadingGlb(false);
      e.target.value = '';
    }
  };

  const handleExportClick = async () => {
    setGlbError(null);
    setExportingGlb(true);
    try {
      await onExportGlb();
    } catch {
      setGlbError('Could not export the coach .glb model.');
    } finally {
      setExportingGlb(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#08120c]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isComplete ? 'Route Completed' : 'Game Paused'}
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-[#f4efe0]/90 bg-[#0d3b26] p-6 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        {/* Header Plaque */}
        <div className="flex items-center justify-between border-b border-[#f4efe0]/20 pb-3">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.16em] text-[#f5c233] uppercase">
              {hud.routeName} · {hud.busName}
            </p>
            <h2 className="font-display mt-0.5 text-3xl font-bold tracking-wide text-white uppercase">
              {isComplete ? 'Journey Complete' : 'Paused'}
            </h2>
          </div>
          <span className="font-display shrink-0 whitespace-nowrap rounded-md bg-[#f5c233] px-2.5 py-1 text-sm font-bold text-[#101a13]">
            LVL {hud.careerLevel}
          </span>
        </div>

        {/* Career Payout Summary on Completion */}
        {isComplete && lastTripResult && (
          <div
            className="mt-4 rounded-xl border-2 border-[#6bf19e]/65 bg-[#072617] p-3.5"
            data-testid="career-payout-card"
          >
            <div className="flex items-center justify-between text-xs text-[#cde6d7]">
              <span>Ticket Fares ({hud.totalPassengersServed} passengers)</span>
              <span className="font-display tabular-nums font-bold text-white">
                +৳{lastTripResult.fareIncomeBdt.toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-[#cde6d7]">
              <span>Contract Mission Bonus</span>
              <span className="font-display tabular-nums font-bold text-[#f7c948]">
                +৳{lastTripResult.missionRewardBdt.toLocaleString()}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#f4efe0]/20 pt-2">
              <span className="font-display text-sm font-bold text-white uppercase">Total Payout</span>
              <span className="font-display tabular-nums text-xl font-bold text-[#6bf19e]">
                +৳{lastTripResult.totalPayoutBdt.toLocaleString()}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="font-bold text-[#f5c233]">
                +{lastTripResult.xpEarned} XP{' '}
                {lastTripResult.leveledUp ? `· LEVEL UP → LVL ${lastTripResult.newLevel}!` : ''}
              </span>
              <span className="tabular-nums font-bold text-[#e6f5ec]">
                Bank: ৳{lastTripResult.profile.moneyBdt.toLocaleString()}
              </span>
            </div>
          </div>
        )}

        {/* Live Telemetry Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-[#f4efe0]/20 bg-[#082618] p-2.5 text-center">
            <div className="text-[10px] font-bold tracking-wider text-[#9ec7b0] uppercase">
              Time
            </div>
            <div className="font-display tabular-nums mt-0.5 text-lg font-bold text-white">
              {formatClock(hud.elapsedSeconds)}
            </div>
          </div>
          <div className="rounded-lg border border-[#f4efe0]/20 bg-[#082618] p-2.5 text-center">
            <div className="text-[10px] font-bold tracking-wider text-[#9ec7b0] uppercase">
              Fuel Left
            </div>
            <div className="font-display tabular-nums mt-0.5 text-lg font-bold text-[#f7c948]">
              {hud.fuelPercent}%
            </div>
          </div>
          <div className="rounded-lg border border-[#f4efe0]/20 bg-[#082618] p-2.5 text-center">
            <div className="text-[10px] font-bold tracking-wider text-[#9ec7b0] uppercase">
              Condition
            </div>
            <div className="font-display tabular-nums mt-0.5 text-lg font-bold text-[#6bf19e]">
              {hud.conditionPercent}%
            </div>
          </div>
        </div>

        {/* Primary Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          {!isComplete ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="font-display cursor-pointer w-full rounded-lg border-2 border-[#f4efe0] bg-[#c82333] py-3 text-base font-bold tracking-wider text-white uppercase shadow-[0_4px_0_#7d121c] hover:bg-[#da2b3c]"
            >
              Resume Driving
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnToTitle();
              }}
              className="font-display cursor-pointer w-full rounded-lg border-2 border-[#f4efe0] bg-[#c82333] py-3 text-base font-bold tracking-wider text-white uppercase shadow-[0_4px_0_#7d121c] hover:bg-[#da2b3c]"
            >
              Career Hub &amp; Garage
            </button>
          )}

          {!isComplete && needsEmergencyService && (
            <button
              type="button"
              data-testid="road-service-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onEmergencyService();
              }}
              className="font-display cursor-pointer w-full rounded-lg border border-[#38bdf8]/70 bg-[#0c354c] py-2.5 text-xs font-bold tracking-wider text-[#bae6fd] uppercase hover:bg-[#124b6b]"
            >
              Roadside Fuel &amp; Repair Service (৳{Math.min(hud.careerMoneyBdt, 250)})
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-start={isComplete ? 'true' : undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="font-display cursor-pointer rounded-lg border border-[#f4efe0]/40 bg-[#145336] py-2.5 text-sm font-bold tracking-wider text-white uppercase hover:bg-[#1a6844]"
            >
              {isComplete ? 'Drive Again' : 'Restart Route'}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="font-display cursor-pointer rounded-lg border border-[#f4efe0]/40 bg-[#145336] py-2.5 text-sm font-bold tracking-wider text-white uppercase hover:bg-[#1a6844]"
            >
              Camera: {hud.cameraMode}
            </button>
          </div>

          {/* Time of Day & Weather Environment Quick Selector */}
          {!isComplete && (
            <div className="rounded-lg border border-[#f4efe0]/25 bg-[#082618] p-3">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#b9dec9] uppercase">
                <span>Environment</span>
                <span className="tabular-nums text-[#f5c233]">{hud.timeLabel}</span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1">
                {(['auto', 'dawn', 'day', 'sunset', 'night'] as TimePreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSetTimePreset(preset)}
                    className={`font-display cursor-pointer rounded border py-1 text-[10px] font-bold uppercase ${
                      hud.timePreset === preset
                        ? 'border-[#f5c233] bg-[#f5c233] text-[#101913]'
                        : 'border-[#f4efe0]/25 bg-[#0d3522] text-[#d5e8dc] hover:bg-[#154a30]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                {(['clear', 'rain', 'monsoon'] as WeatherMode[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onSetWeatherMode(w)}
                    className={`font-display cursor-pointer rounded border py-1 text-[10px] font-bold uppercase ${
                      hud.weatherMode === w
                        ? 'border-[#7dd3fc] bg-[#0e4d69] text-white'
                        : 'border-[#f4efe0]/25 bg-[#0d3522] text-[#d5e8dc] hover:bg-[#154a30]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* GLB-Compatible Coach Asset Workflow */}
          {!isComplete && (
            <div className="mt-1 rounded-lg border border-[#f4efe0]/25 bg-[#082618] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold tracking-wider text-[#b9dec9] uppercase">
                    GLB Asset Workflow (.GLB / .GLTF)
                  </div>
                  <div className="truncate text-xs text-[#e8f3ec]">
                    {hud.customModelName
                      ? `${hud.customModelName} (${hud.customRigBoundCount} nodes)`
                      : hud.busName}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".glb,.gltf"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <button
                    type="button"
                    disabled={exportingGlb}
                    data-testid="export-glb-btn"
                    onClick={handleExportClick}
                    className="font-display cursor-pointer rounded border border-[#6bf19e]/60 bg-[#0f3d28] px-2.5 py-1.5 text-xs font-bold text-[#95f5b8] uppercase hover:bg-[#165337]"
                  >
                    {exportingGlb ? 'Exporting...' : 'Export GLB'}
                  </button>
                  <button
                    type="button"
                    disabled={loadingGlb}
                    data-testid="load-glb-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-display cursor-pointer rounded border border-[#f5c233]/70 bg-[#1a4d34] px-2.5 py-1.5 text-xs font-bold text-[#f7d66b] uppercase hover:bg-[#236344]"
                  >
                    {loadingGlb ? 'Loading...' : 'Load GLB'}
                  </button>
                  {hud.customModelName && (
                    <button
                      type="button"
                      onClick={onResetCustomGlb}
                      className="font-display cursor-pointer rounded border border-[#f4efe0]/35 bg-[#123324] px-2 py-1.5 text-xs font-bold text-[#d5e8dc] uppercase hover:bg-[#1a4733]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-[10px] leading-snug text-[#94baa4]">
                Rig nodes auto-bound on import: {BUS_GLTF_NODE_CONVENTIONS.slice(0, 5).join(', ')}.
              </p>
              {glbError && <p className="mt-1.5 text-xs font-medium text-[#ff7b7b]">{glbError}</p>}
            </div>
          )}

          {!isComplete && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnToTitle();
              }}
              className="font-display cursor-pointer w-full rounded-lg border border-[#f4efe0]/30 bg-transparent py-2 text-xs font-bold tracking-widest text-[#cde6d7] uppercase hover:bg-[#082618]"
            >
              Return to Career Hub
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
