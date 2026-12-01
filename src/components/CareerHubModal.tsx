import React from 'react';
import {
  CAREER_BUSES,
  CAREER_ROUTES,
  getBusSpecById,
  MAX_UPGRADE_LEVEL,
} from '../game/career/careerCatalog';
import {
  computeBusEffectiveStats,
  getLevelProgress,
  getRefillCost,
  getRepairCost,
  getUpgradeCost,
  type CareerProfile,
  type UpgradePart,
} from '../game/career/careerState';

export type CareerModalTab = 'garage' | 'routes';

interface CareerHubModalProps {
  tab: CareerModalTab;
  profile: CareerProfile;
  onChangeTab: (tab: CareerModalTab) => void;
  onClose: () => void;
  onSelectBus: (busId: string) => void;
  onBuyBus: (busId: string) => void;
  onUpgradeBus: (busId: string, part: UpgradePart) => void;
  onRepairBus: (busId: string) => void;
  onRefillBus: (busId: string) => void;
  onSelectRoute: (routeId: string) => void;
  onStartDrive: () => void;
}

export const CareerHubModal: React.FC<CareerHubModalProps> = ({
  tab,
  profile,
  onChangeTab,
  onClose,
  onSelectBus,
  onBuyBus,
  onUpgradeBus,
  onRepairBus,
  onRefillBus,
  onSelectRoute,
  onStartDrive,
}) => {
  const lvl = getLevelProgress(profile.xp);
  const selectedBusSpec = getBusSpecById(profile.selectedBusId);
  const selectedOwned = profile.ownedBuses[selectedBusSpec.id];
  const selectedStats = selectedOwned
    ? computeBusEffectiveStats(selectedBusSpec, selectedOwned)
    : null;
  const repairCost = selectedOwned ? getRepairCost(selectedOwned) : 0;
  const refillCost = selectedOwned ? getRefillCost(selectedBusSpec, selectedOwned) : 0;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#07110b]/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Career Garage and Route Dispatch"
      data-testid="career-hub-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-[#f4efe0]/85 bg-[#0b3522] shadow-[0_24px_60px_rgba(0,0,0,0.7)]">
        {/* Top Career Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f4efe0]/20 bg-[#072417] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="font-display rounded bg-[#f5c233] px-2.5 py-1 text-sm font-bold text-[#101913]">
              LVL {lvl.level}
            </span>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-white uppercase">
                Bangladesh Intercity Career
              </h2>
              <div className="mt-1 flex items-center gap-3 text-xs text-[#b8dfc8]">
                <span className="tabular-nums">
                  XP {lvl.xpIntoLevel} / {lvl.xpForNextLevel}
                </span>
                <span>·</span>
                <span className="tabular-nums">{profile.stats.tripsCompleted} Trips</span>
                <span>·</span>
                <span className="tabular-nums">{profile.stats.totalPassengersServed} Passengers</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-[#6bf19e]/45 bg-[#092d1c] px-3.5 py-1.5 text-right">
              <div className="text-[10px] font-bold tracking-wider text-[#9ec7b0] uppercase">
                Balance
              </div>
              <div
                className="font-display tabular-nums text-lg font-bold text-[#6bf19e]"
                data-testid="career-balance"
              >
                ৳{profile.moneyBdt.toLocaleString()}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Career Hub"
              className="font-display cursor-pointer rounded-lg border border-[#f4efe0]/35 bg-[#123f2a] px-3 py-2 text-xs font-bold text-[#f4efe0] uppercase hover:bg-[#195439]"
            >
              Close
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between gap-3 border-b border-[#f4efe0]/15 bg-[#092c1c] px-5 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="tab-garage"
              onClick={() => onChangeTab('garage')}
              className={`font-display cursor-pointer rounded-lg border px-4 py-2 text-xs font-bold tracking-wider uppercase ${
                tab === 'garage'
                  ? 'border-[#f5c233] bg-[#f5c233] text-[#101913]'
                  : 'border-[#f4efe0]/25 bg-[#0b3522] text-[#cde6d7] hover:bg-[#124830]'
              }`}
            >
              Bus Garage &amp; Workshop
            </button>
            <button
              type="button"
              data-testid="tab-routes"
              onClick={() => onChangeTab('routes')}
              className={`font-display cursor-pointer rounded-lg border px-4 py-2 text-xs font-bold tracking-wider uppercase ${
                tab === 'routes'
                  ? 'border-[#f5c233] bg-[#f5c233] text-[#101913]'
                  : 'border-[#f4efe0]/25 bg-[#0b3522] text-[#cde6d7] hover:bg-[#124830]'
              }`}
            >
              Route Dispatch
            </button>
          </div>

          <button
            type="button"
            data-testid="modal-drive-btn"
            onClick={() => {
              onClose();
              onStartDrive();
            }}
            className="font-display cursor-pointer rounded-lg border-2 border-[#f4efe0] bg-[#c82333] px-5 py-2 text-xs font-bold tracking-wider text-white uppercase shadow-[0_3px_0_#7d121c] hover:bg-[#da2b3c]"
          >
            Drive Selected Route
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'garage' ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Fleet Catalog */}
              <div className="space-y-3 lg:col-span-7">
                <h3 className="font-display text-sm font-bold tracking-wider text-[#f5c233] uppercase">
                  Intercity Fleet
                </h3>
                {CAREER_BUSES.map((bus) => {
                  const owned = profile.ownedBuses[bus.id];
                  const isSelected = profile.selectedBusId === bus.id;
                  const unlocked = lvl.level >= bus.unlockLevel;
                  const canAfford = profile.moneyBdt >= bus.priceBdt;

                  return (
                    <div
                      key={bus.id}
                      data-testid={`bus-card-${bus.id}`}
                      className={`rounded-xl border-2 p-3.5 transition-colors ${
                        isSelected
                          ? 'border-[#f5c233] bg-[#10442c]'
                          : 'border-[#f4efe0]/20 bg-[#082618]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {/* Livery Swatch */}
                          <div
                            className="mt-0.5 flex h-11 w-11 shrink-0 flex-col overflow-hidden rounded-lg border border-[#f4efe0]/40"
                            aria-hidden="true"
                          >
                            <div className="h-3.5 w-full" style={{ backgroundColor: bus.livery.roofCss }} />
                            <div className="h-1.5 w-full" style={{ backgroundColor: bus.livery.accentCss }} />
                            <div className="flex-1 w-full" style={{ backgroundColor: bus.livery.bodyCss }} />
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-base font-bold text-white">
                                {bus.name}
                              </span>
                              <span className="text-xs font-medium text-[#b8dfc8]">
                                {bus.modelCode}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#c7e4d3]">{bus.description}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#f5c233] tabular-nums">
                              <span>{bus.seatCapacity} Seats</span>
                              <span>·</span>
                              <span>{bus.fuelCapacityLiters}L Tank</span>
                              <span>·</span>
                              <span>{Math.round((bus.fareBonusMult - 1) * 100)}% Fare Bonus</span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          {owned ? (
                            <button
                              type="button"
                              data-testid={`select-bus-${bus.id}`}
                              disabled={isSelected}
                              onClick={() => onSelectBus(bus.id)}
                              className={`font-display cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-bold uppercase ${
                                isSelected
                                  ? 'border-[#6bf19e] bg-[#145336] text-[#6bf19e] cursor-default'
                                  : 'border-[#f4efe0]/60 bg-[#175739] text-white hover:bg-[#1e6f49]'
                              }`}
                            >
                              {isSelected ? 'Equipped' : 'Select'}
                            </button>
                          ) : !unlocked ? (
                            <span className="font-display inline-block rounded-lg border border-[#f4efe0]/20 bg-[#061c12] px-3 py-2 text-xs font-bold text-[#8ca898] uppercase">
                              Unlocks Lvl {bus.unlockLevel}
                            </span>
                          ) : (
                            <button
                              type="button"
                              data-testid={`buy-bus-${bus.id}`}
                              disabled={!canAfford}
                              onClick={() => onBuyBus(bus.id)}
                              className="font-display cursor-pointer rounded-lg border border-[#f5c233] bg-[#f5c233] px-3.5 py-2 text-xs font-bold text-[#101913] uppercase hover:bg-[#ffd04d] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              Buy ৳{bus.priceBdt.toLocaleString()}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Coach Maintenance & Upgrades */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border-2 border-[#f4efe0]/25 bg-[#082618] p-4">
                  <h3 className="font-display text-sm font-bold tracking-wider text-[#f5c233] uppercase">
                    Workshop · {selectedBusSpec.name}
                  </h3>

                  {selectedOwned && selectedStats && (
                    <>
                      {/* Condition & Repair */}
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#cde6d7]">Body &amp; Chassis Condition</span>
                          <span
                            className="font-display tabular-nums font-bold text-white"
                            data-testid="workshop-condition"
                          >
                            {Math.round(selectedOwned.conditionPct)}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#04150d]">
                          <div
                            className={`h-full ${
                              selectedOwned.conditionPct < 40 ? 'bg-[#ef4444]' : 'bg-[#22c55e]'
                            }`}
                            style={{ width: `${Math.round(selectedOwned.conditionPct)}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          data-testid="repair-bus-btn"
                          disabled={repairCost <= 0 || profile.moneyBdt < repairCost}
                          onClick={() => onRepairBus(selectedBusSpec.id)}
                          className="font-display mt-2.5 w-full cursor-pointer rounded-lg border border-[#6bf19e]/50 bg-[#12452d] py-2 text-xs font-bold text-[#95f5b8] uppercase hover:bg-[#195b3c] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {repairCost > 0
                            ? `Repair Damage · ৳${repairCost}`
                            : '100% Condition'}
                        </button>
                      </div>

                      {/* Diesel Tank & Refill */}
                      <div className="mt-4 border-t border-[#f4efe0]/15 pt-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#cde6d7]">Diesel Fuel Tank</span>
                          <span
                            className="font-display tabular-nums font-bold text-[#f7c948]"
                            data-testid="workshop-fuel"
                          >
                            {Math.round(selectedOwned.fuelLiters)} / {selectedStats.maxFuelLiters} L
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#04150d]">
                          <div
                            className="h-full bg-[#f5c233]"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (selectedOwned.fuelLiters / Math.max(1, selectedStats.maxFuelLiters)) *
                                    100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          data-testid="refill-bus-btn"
                          disabled={refillCost <= 0 || profile.moneyBdt < 8}
                          onClick={() => onRefillBus(selectedBusSpec.id)}
                          className="font-display mt-2.5 w-full cursor-pointer rounded-lg border border-[#f5c233]/60 bg-[#3a2f0e] py-2 text-xs font-bold text-[#fde68a] uppercase hover:bg-[#4e3f12] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {refillCost > 0 ? `Refill Diesel · ৳${refillCost}` : 'Tank Full'}
                        </button>
                      </div>

                      {/* Performance Upgrades */}
                      <div className="mt-4 border-t border-[#f4efe0]/15 pt-3.5">
                        <h4 className="font-display text-xs font-bold tracking-wider text-[#f5c233] uppercase">
                          Performance Upgrades
                        </h4>
                        <div className="mt-2.5 space-y-2.5">
                          {(
                            [
                              {
                                part: 'engine' as UpgradePart,
                                label: 'Turbo Diesel Engine',
                                sub: '+14% torque & hill speed',
                                lvlVal: selectedOwned.engineLevel,
                              },
                              {
                                part: 'brakes' as UpgradePart,
                                label: 'Pneumatic Air Brakes',
                                sub: '+16% stopping power',
                                lvlVal: selectedOwned.brakeLevel,
                              },
                              {
                                part: 'fuel' as UpgradePart,
                                label: 'Fuel Tank & Injector',
                                sub: '+20% capacity & +12% eco',
                                lvlVal: selectedOwned.fuelLevel,
                              },
                            ] as const
                          ).map((item) => {
                            const cost = getUpgradeCost(selectedBusSpec, item.part, item.lvlVal);
                            const maxed = item.lvlVal >= MAX_UPGRADE_LEVEL;
                            const canBuy = !maxed && profile.moneyBdt >= cost;

                            return (
                              <div
                                key={item.part}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[#f4efe0]/15 bg-[#061b11] px-3 py-2.5"
                              >
                                <div>
                                  <div className="font-display text-xs font-bold text-white">
                                    {item.label}{' '}
                                    <span className="text-[#f5c233]">
                                      ({item.lvlVal}/{MAX_UPGRADE_LEVEL})
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[#9ec7b0]">{item.sub}</div>
                                </div>
                                <button
                                  type="button"
                                  data-testid={`upgrade-${item.part}`}
                                  disabled={!canBuy}
                                  onClick={() => onUpgradeBus(selectedBusSpec.id, item.part)}
                                  className="font-display shrink-0 cursor-pointer rounded border border-[#f5c233]/75 bg-[#164b32] px-3 py-1.5 text-xs font-bold text-[#fde68a] uppercase hover:bg-[#1e6443] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  {maxed ? 'Maxed' : `৳${cost}`}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold tracking-wider text-[#f5c233] uppercase">
                N1 Corridor Contracts
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {CAREER_ROUTES.map((route) => {
                  const isSelected = profile.selectedRouteId === route.id;
                  const unlocked = lvl.level >= route.unlockLevel;
                  return (
                    <div
                      key={route.id}
                      data-testid={`route-card-${route.id}`}
                      className={`flex flex-col justify-between rounded-xl border-2 p-4 ${
                        isSelected
                          ? 'border-[#f5c233] bg-[#10442c]'
                          : 'border-[#f4efe0]/20 bg-[#082618]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-base font-bold text-white">
                            {route.name}
                          </span>
                          <span className="font-display tabular-nums text-xs font-bold text-[#f5c233]">
                            {route.distanceKmLabel}
                          </span>
                        </div>
                        <div className="text-xs font-medium text-[#9ec7b0]">{route.banglaName}</div>
                        <p className="mt-2 text-xs leading-relaxed text-[#d7ede0]">{route.summary}</p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[#f4efe0]/15 pt-3">
                        <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                          <span className="text-[#6bf19e]">
                            +৳{route.missionRewardBdt.toLocaleString()} Bonus
                          </span>
                          <span className="text-[#9ec7b0]">·</span>
                          <span className="text-[#f7c948]">+{route.xpReward} XP</span>
                        </div>

                        {!unlocked ? (
                          <span className="font-display rounded border border-[#f4efe0]/20 bg-[#061c12] px-3 py-1.5 text-xs font-bold text-[#8ca898] uppercase">
                            Req Lvl {route.unlockLevel}
                          </span>
                        ) : (
                          <button
                            type="button"
                            data-testid={`select-route-${route.id}`}
                            disabled={isSelected}
                            onClick={() => onSelectRoute(route.id)}
                            className={`font-display cursor-pointer rounded-lg border px-3.5 py-1.5 text-xs font-bold uppercase ${
                              isSelected
                                ? 'border-[#6bf19e] bg-[#145336] text-[#6bf19e] cursor-default'
                                : 'border-[#f4efe0]/60 bg-[#175739] text-white hover:bg-[#1e6f49]'
                            }`}
                          >
                            {isSelected ? 'Selected' : 'Select Route'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
