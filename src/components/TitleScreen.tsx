import React from 'react';
import { getBusSpecById, getRouteSpecById } from '../game/career/careerCatalog';
import { computeBusEffectiveStats, getLevelProgress, type CareerProfile } from '../game/career/careerState';
import type { CareerModalTab } from './CareerHubModal';

interface TitleScreenProps {
  ready: boolean;
  profile: CareerProfile;
  onStart: () => void;
  onOpenModal: (tab: CareerModalTab) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  ready,
  profile,
  onStart,
  onOpenModal,
}) => {
  const busSpec = getBusSpecById(profile.selectedBusId);
  const owned = profile.ownedBuses[busSpec.id];
  const stats = owned ? computeBusEffectiveStats(busSpec, owned) : null;
  const routeSpec = getRouteSpecById(profile.selectedRouteId);
  const lvl = getLevelProgress(profile.xp);
  const fuelPct =
    owned && stats ? Math.round((owned.fuelLiters / Math.max(1, stats.maxFuelLiters)) * 100) : 100;
  const condPct = owned ? Math.round(owned.conditionPct) : 100;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10">
      {/* Upper-Left Plaque + Career Contract Bar (leaves center-right 3D coach showcase open) */}
      <div className="pointer-events-auto max-w-xl">
        {/* Bespoke inline SVG Bangladeshi N1 Highway Sign + Coach Emblem Lockup */}
        <svg
          viewBox="0 0 540 164"
          className="w-full max-w-[470px] h-auto drop-shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
          role="img"
          aria-label="Bus Simulator Bangladesh"
        >
          <rect
            x="4"
            y="6"
            width="532"
            height="152"
            rx="14"
            fill="#0b4f32"
            stroke="#f4efe0"
            strokeWidth="4"
          />
          <rect
            x="12"
            y="14"
            width="516"
            height="136"
            rx="9"
            fill="none"
            stroke="#e9b232"
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />

          <circle cx="58" cy="54" r="24" fill="#d32732" />
          <rect x="38" y="88" width="40" height="30" rx="5" fill="#f5c233" />
          <text
            x="58"
            y="110"
            textAnchor="middle"
            fill="#111914"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="20"
          >
            N1
          </text>

          <text
            x="102"
            y="66"
            fill="#ffffff"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="1.5"
          >
            BUS SIMULATOR
          </text>
          <text
            x="104"
            y="114"
            fill="#f7c948"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="40"
            letterSpacing="4.5"
          >
            BANGLADESH
          </text>

          <line x1="104" y1="128" x2="508" y2="128" stroke="#f4efe0" strokeOpacity="0.35" strokeWidth="1.5" />
          <text
            x="104"
            y="143"
            fill="#d9f0e2"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="12"
            letterSpacing="2.2"
          >
            DHAKA — MEGHNA GHAT — COMILLA — CHATTOGRAM
          </text>
        </svg>

        {/* Compact Active Career Dispatch Card */}
        <div
          className="mt-4 max-w-[470px] rounded-xl border-2 border-[#e9e4d4]/80 bg-[#0b3824]/94 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.5)]"
          data-testid="career-summary-card"
        >
          <div className="flex items-center justify-between border-b border-[#f4efe0]/15 pb-2.5">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="font-display rounded bg-[#f5c233] px-2 py-0.5 text-[#101913]">
                LVL {lvl.level}
              </span>
              <span className="tabular-nums text-[#cde6d7]">
                {lvl.xpIntoLevel}/{lvl.xpForNextLevel} XP
              </span>
            </div>
            <div
              className="font-display tabular-nums text-base font-bold text-[#6bf19e]"
              data-testid="title-balance"
            >
              ৳{profile.moneyBdt.toLocaleString()}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[10px] font-bold tracking-wider text-[#9ec7b0] uppercase">
                Active Coach
              </div>
              <div className="font-display truncate text-sm font-bold text-white" data-testid="title-bus-name">
                {busSpec.name}
              </div>
              <div className="mt-0.5 tabular-nums text-[11px] text-[#cde6d7]">
                Fuel {fuelPct}% · Cond {condPct}%
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold tracking-wider text-[#9ec7b0] uppercase">
                Assigned Route
              </div>
              <div className="font-display truncate text-sm font-bold text-[#f7c948]" data-testid="title-route-name">
                {routeSpec.name}
              </div>
              <div className="mt-0.5 tabular-nums text-[11px] text-[#cde6d7]">
                Reward +৳{routeSpec.missionRewardBdt.toLocaleString()} · +{routeSpec.xpReward} XP
              </div>
            </div>
          </div>
        </div>

        {/* Career Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            disabled={!ready}
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="font-display cursor-pointer rounded-lg border-2 border-[#f4efe0] bg-[#c82333] px-7 py-3.5 text-base font-bold tracking-wider text-white uppercase shadow-[0_6px_0_#7d121c,0_10px_24px_rgba(0,0,0,0.45)] transition-transform duration-100 hover:bg-[#da2b3c] active:translate-y-0.5 disabled:opacity-60 disabled:cursor-wait"
          >
            {ready ? 'Start Route' : 'Starting Engine...'}
          </button>

          <button
            type="button"
            data-testid="open-garage-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModal('garage');
            }}
            className="font-display cursor-pointer rounded-lg border-2 border-[#f4efe0]/75 bg-[#0f452d]/95 px-5 py-3.5 text-sm font-bold tracking-wider text-[#f6f3ea] uppercase shadow-[0_6px_18px_rgba(0,0,0,0.4)] hover:bg-[#175e3e]"
          >
            Bus Garage &amp; Upgrades
          </button>

          <button
            type="button"
            data-testid="open-routes-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModal('routes');
            }}
            className="font-display cursor-pointer rounded-lg border-2 border-[#f5c233]/80 bg-[#0f452d]/95 px-5 py-3.5 text-sm font-bold tracking-wider text-[#f5c233] uppercase shadow-[0_6px_18px_rgba(0,0,0,0.4)] hover:bg-[#175e3e]"
          >
            Select Route
          </button>
        </div>
      </div>

      {/* Single flat borderless inline control hint along bottom safe margin */}
      <div className="flex justify-center">
        <p className="font-display hud-text-stroke text-center text-sm sm:text-base font-semibold tracking-wide text-[#f6f3ea]">
          W / ↑ Drive · A / D Steer · O Doors · F Refuel · C View · Esc Pause
        </p>
      </div>
    </div>
  );
};
