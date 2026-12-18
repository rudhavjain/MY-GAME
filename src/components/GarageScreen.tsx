import React from 'react';
import { ArrowLeft, Cpu, Gauge, Shield, Wind, Wrench } from 'lucide-react';
import { TEAMS } from '../data/racingData';
import { Team, CareerState, CarTuning, CarUpgrades } from '../types/racing';
import { CarShowroom3D } from './CarShowroom3D';

interface GarageScreenProps {
  career: CareerState;
  teams?: Team[];
  onUpdateUpgrades: (u: CarUpgrades, newCredits: number) => void;
  onUpdateTuning: (t: CarTuning) => void;
  onUpdateCustomization: (helmetColor: string, liveryAccent: string) => void;
  onBack: () => void;
}

const HELMET_SWATCHES = ['#F59E0B', '#EF4444', '#38BDF8', '#22C55E', '#A855F7', '#F8FAFC', '#EC4899'];
const ACCENT_SWATCHES = ['#FACC15', '#E10600', '#00D2BE', '#38BDF8', '#A3E635', '#F97316', '#F8FAFC'];

export const GarageScreen: React.FC<GarageScreenProps> = ({
  career,
  teams = TEAMS,
  onUpdateUpgrades,
  onUpdateTuning,
  onUpdateCustomization,
  onBack,
}) => {
  const team = teams.find((t) => t.id === career.teamId) || teams[0];
  const upgradeCost = (lvl: number) => lvl * 450;

  const buyUpgrade = (key: keyof CarUpgrades) => {
    const cur = career.upgrades[key];
    if (cur >= 5) return;
    const cost = upgradeCost(cur);
    if (career.credits < cost) return;
    onUpdateUpgrades(
      { ...career.upgrades, [key]: cur + 1 },
      career.credits - cost,
    );
  };

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[#0B0D12] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-semibold text-sky-400">RACING GARAGE & ENGINEERING</div>
            <h1 className="font-display text-3xl font-extrabold text-white">
              {team.name} · #{career.driverNumber} {career.driverName}
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="rounded-lg border border-white/10 bg-[#11151E] px-4 py-2 text-xs">
              <span className="text-slate-400">R&D BUDGET: </span>
              <span className="font-mono-tabular font-bold text-amber-400">
                ${career.credits.toLocaleString()}
              </span>
            </div>
            <button
              onClick={onBack}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Paddock
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 7 Cols: Live 3D Showroom + Customization */}
          <div className="space-y-4 lg:col-span-7">
            <div className="relative h-80 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#151B28] to-[#0B0D12]">
              <CarShowroom3D
                primaryColor={team.primaryColor}
                secondaryColor={team.secondaryColor}
                accentColor={career.liveryAccent || team.accentColor}
                helmetColor={career.helmetColor}
                driverNumber={career.driverNumber}
              />
              <div className="pointer-events-none absolute bottom-3 left-4 text-xs text-slate-400">
                {team.engineSupplier} · Power {team.powerRating} · Aero {team.aeroRating}
              </div>
            </div>

            {/* Livery & Helmet Color Pickers */}
            <div className="grid gap-4 rounded-xl border border-white/10 bg-[#11151E] p-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Livery Accent Stripe</div>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_SWATCHES.map((col) => (
                    <button
                      key={col}
                      onClick={() => onUpdateCustomization(career.helmetColor, col)}
                      className={`h-7 w-7 rounded-full border-2 ${
                        career.liveryAccent === col ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Driver Helmet Color</div>
                <div className="flex flex-wrap gap-2">
                  {HELMET_SWATCHES.map((col) => (
                    <button
                      key={col}
                      onClick={() => onUpdateCustomization(col, career.liveryAccent)}
                      className={`h-7 w-7 rounded-full border-2 ${
                        career.helmetColor === col ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Car Setup Tuning Sliders */}
            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                <Wrench className="h-4 w-4 text-[#E10600]" />
                <span>CHASSIS & AERO SETUP TUNING</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>Front Wing Angle</span>
                    <span className="font-mono-tabular font-bold">{career.tuning.frontWingAngle} / 11</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={11}
                    value={career.tuning.frontWingAngle}
                    onChange={(e) =>
                      onUpdateTuning({ ...career.tuning, frontWingAngle: Number(e.target.value) })
                    }
                    className="w-full accent-[#E10600]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>Rear Wing Angle</span>
                    <span className="font-mono-tabular font-bold">{career.tuning.rearWingAngle} / 11</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={11}
                    value={career.tuning.rearWingAngle}
                    onChange={(e) =>
                      onUpdateTuning({ ...career.tuning, rearWingAngle: Number(e.target.value) })
                    }
                    className="w-full accent-[#E10600]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>Suspension Stiffness</span>
                    <span className="font-mono-tabular font-bold">{career.tuning.suspensionStiffness} / 10</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={career.tuning.suspensionStiffness}
                    onChange={(e) =>
                      onUpdateTuning({ ...career.tuning, suspensionStiffness: Number(e.target.value) })
                    }
                    className="w-full accent-[#E10600]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>Brake Bias (Front %)</span>
                    <span className="font-mono-tabular font-bold">{career.tuning.brakeBias}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={65}
                    value={career.tuning.brakeBias}
                    onChange={(e) =>
                      onUpdateTuning({ ...career.tuning, brakeBias: Number(e.target.value) })
                    }
                    className="w-full accent-[#E10600]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: R&D Upgrades */}
          <div className="space-y-3 lg:col-span-5">
            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5 space-y-4">
              <div className="text-xs font-bold text-slate-300">POWER UNIT & CHASSIS UPGRADES</div>

              {(
                [
                  {
                    key: 'engineLevel',
                    name: 'Power Unit & ERS',
                    desc: 'Increases top speed and acceleration out of slow corners.',
                    icon: Cpu,
                  },
                  {
                    key: 'aeroLevel',
                    name: 'Aerodynamic Downforce',
                    desc: 'Boosts high-speed cornering grip and stability.',
                    icon: Wind,
                  },
                  {
                    key: 'suspensionLevel',
                    name: 'Active Suspension',
                    desc: 'Improves kerb riding, mechanical grip, and tire longevity.',
                    icon: Gauge,
                  },
                  {
                    key: 'brakesLevel',
                    name: 'Carbon-Ceramic Brakes',
                    desc: 'Shortens braking distances into heavy chicanes.',
                    icon: Shield,
                  },
                ] as const
              ).map((u) => {
                const lvl = career.upgrades[u.key];
                const cost = upgradeCost(lvl);
                const maxed = lvl >= 5;
                const Icon = u.icon;
                return (
                  <div key={u.key} className="rounded-xl border border-white/10 bg-[#0B0D12] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="rounded-lg bg-white/5 p-2 text-[#E10600]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white">{u.name}</div>
                          <div className="text-xs text-slate-400">{u.desc}</div>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-sky-400">
                        LVL {lvl}/5
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex flex-1 gap-1">
                        {[1, 2, 3, 4, 5].map((bar) => (
                          <div
                            key={bar}
                            className={`h-1.5 flex-1 rounded ${
                              bar <= lvl ? 'bg-[#E10600]' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        disabled={maxed || career.credits < cost}
                        onClick={() => buyUpgrade(u.key)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                          maxed
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : career.credits >= cost
                            ? 'bg-[#E10600] text-white hover:bg-red-600'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'MAXED' : `Upgrade $${cost}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
