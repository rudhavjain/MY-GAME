import React, { useState } from 'react';
import { RotateCcw, Users, X } from 'lucide-react';
import { Driver, Team } from '../types/racing';
import { DriverPortrait } from './DriverPortrait';

interface RosterEditorModalProps {
  teams: Team[];
  drivers: Driver[];
  onUpdateDrivers: (drivers: Driver[]) => void;
  onUpdateTeams: (teams: Team[]) => void;
  onResetRoster: () => void;
  onClose: () => void;
}

export const RosterEditorModal: React.FC<RosterEditorModalProps> = ({
  teams,
  drivers,
  onUpdateDrivers,
  onUpdateTeams,
  onResetRoster,
  onClose,
}) => {
  const [selectedDriverId, setSelectedDriverId] = useState<string>(drivers[0]?.id || '');
  const [tab, setTab] = useState<'DRIVERS' | 'TEAMS'>('DRIVERS');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id || '');

  const activeDriver = drivers.find((d) => d.id === selectedDriverId) || drivers[0];
  const activeTeam = teams.find((t) => t.id === selectedTeamId) || teams[0];

  const patchDriver = (patch: Partial<Driver>) => {
    onUpdateDrivers(
      drivers.map((d) => (d.id === activeDriver.id ? { ...d, ...patch } : d)),
    );
  };

  const patchTeam = (patch: Partial<Team>) => {
    onUpdateTeams(
      teams.map((t) => (t.id === activeTeam.id ? { ...t, ...patch } : t)),
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#11151E] p-6 shadow-2xl my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-[#E10600]" />
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Editable F1 Grid & Team Roster
              </h2>
              <p className="text-xs text-slate-400">
                Customize driver names, transfers, numbers, ratings, or team performance stats.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onResetRoster}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default F1 Roster
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={() => setTab('DRIVERS')}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'DRIVERS' ? 'bg-[#E10600] text-white' : 'bg-[#0B0D12] text-slate-300'
            }`}
          >
            Drivers ({drivers.length})
          </button>
          <button
            onClick={() => setTab('TEAMS')}
            className={`rounded-lg px-4 py-2 text-xs font-bold ${
              tab === 'TEAMS' ? 'bg-[#E10600] text-white' : 'bg-[#0B0D12] text-slate-300'
            }`}
          >
            Teams ({teams.length})
          </button>
        </div>

        {tab === 'DRIVERS' && activeDriver && (
          <div className="mt-4 grid gap-5 lg:grid-cols-12">
            {/* Driver List */}
            <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1 lg:col-span-5">
              {drivers.map((d) => {
                const tm = teams.find((t) => t.id === d.teamId) || teams[0];
                return (
                  <button
                    key={d.id}
                    onClick={() => setSelectedDriverId(d.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                      d.id === activeDriver.id
                        ? 'border-white bg-white/10'
                        : 'border-white/10 bg-[#0B0D12] hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <span
                        className="h-5 w-1.5 rounded-xs shrink-0"
                        style={{ backgroundColor: tm.primaryColor }}
                      />
                      <span className="font-mono-tabular text-slate-400">#{d.number}</span>
                      <span className="font-bold text-white truncate">{d.name}</span>
                      <span className="text-[10px] text-slate-400">{tm.shortName}</span>
                    </div>
                    <span className="font-mono-tabular font-bold text-amber-400">
                      {d.overallRating}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Driver Inspector & Editor */}
            <div className="space-y-4 rounded-xl border border-white/10 bg-[#0B0D12] p-5 lg:col-span-7">
              <div className="flex items-center gap-4">
                <DriverPortrait
                  name={activeDriver.name}
                  number={activeDriver.number}
                  teamColor={
                    teams.find((t) => t.id === activeDriver.teamId)?.primaryColor || '#1E293B'
                  }
                  helmetColor={activeDriver.helmetColor}
                  visorColor={activeDriver.visorColor}
                  size="lg"
                />
                <div className="flex-1 grid gap-2 sm:grid-cols-2 text-xs">
                  <div>
                    <label className="mb-1 block text-slate-400">Driver Name</label>
                    <input
                      type="text"
                      value={activeDriver.name}
                      onChange={(e) => patchDriver({ name: e.target.value })}
                      className="w-full rounded border border-white/15 bg-[#11151E] px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-slate-400">Code</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={activeDriver.code}
                        onChange={(e) =>
                          patchDriver({ code: e.target.value.toUpperCase().slice(0, 3) })
                        }
                        className="w-full rounded border border-white/15 bg-[#11151E] px-2 py-1.5 font-mono-tabular uppercase text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">Number</label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={activeDriver.number}
                        onChange={(e) =>
                          patchDriver({ number: Math.min(99, Math.max(1, Number(e.target.value))) })
                        }
                        className="w-full rounded border border-white/15 bg-[#11151E] px-2 py-1.5 font-mono-tabular text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Assigned Team</label>
                    <select
                      value={activeDriver.teamId}
                      onChange={(e) => patchDriver({ teamId: e.target.value })}
                      className="w-full rounded border border-white/15 bg-[#11151E] px-2.5 py-1.5 text-white"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Helmet Color</label>
                    <input
                      type="color"
                      value={activeDriver.helmetColor}
                      onChange={(e) => patchDriver({ helmetColor: e.target.value })}
                      className="h-8 w-full cursor-pointer rounded border border-white/15 bg-[#11151E]"
                    />
                  </div>
                </div>
              </div>

              {/* Driver Skill Ratings */}
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                {(
                  [
                    { key: 'overallRating', label: 'Overall Rating' },
                    { key: 'overtaking', label: 'Overtaking Ability' },
                    { key: 'defending', label: 'Defensive Ability' },
                    { key: 'tireManagement', label: 'Tire Management' },
                    { key: 'qualifying', label: 'Qualifying Pace' },
                  ] as const
                ).map((stat) => (
                  <div key={stat.key}>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>{stat.label}</span>
                      <span className="font-mono-tabular font-bold text-amber-400">
                        {activeDriver[stat.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={65}
                      max={99}
                      value={activeDriver[stat.key]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (stat.key === 'overallRating') {
                          patchDriver({
                            overallRating: val,
                            pace: 0.87 + ((val - 70) / 29) * 0.15,
                          });
                        } else {
                          patchDriver({ [stat.key]: val });
                        }
                      }}
                      className="w-full accent-[#E10600]"
                    />
                  </div>
                ))}

                <div>
                  <div className="flex justify-between text-slate-300 mb-1">
                    <span>Consistency</span>
                    <span className="font-mono-tabular font-bold text-sky-400">
                      {Math.round(activeDriver.consistency * 100)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={75}
                    max={99}
                    value={Math.round(activeDriver.consistency * 100)}
                    onChange={(e) => patchDriver({ consistency: Number(e.target.value) / 100 })}
                    className="w-full accent-[#E10600]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'TEAMS' && activeTeam && (
          <div className="mt-4 grid gap-5 lg:grid-cols-12">
            <div className="max-h-96 space-y-1.5 overflow-y-auto pr-1 lg:col-span-5">
              {teams.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeamId(t.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs ${
                    t.id === activeTeam.id
                      ? 'border-white bg-white/10'
                      : 'border-white/10 bg-[#0B0D12] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-5 w-2 rounded-xs"
                      style={{ backgroundColor: t.primaryColor }}
                    />
                    <div>
                      <div className="font-bold text-white">{t.name}</div>
                      <div className="text-[10px] text-slate-400">{t.engineSupplier}</div>
                    </div>
                  </div>
                  <span className="font-mono-tabular font-bold text-sky-400">{t.powerRating}</span>
                </button>
              ))}
            </div>

            <div className="space-y-4 rounded-xl border border-white/10 bg-[#0B0D12] p-5 lg:col-span-7 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-slate-400">Team Name</label>
                  <input
                    type="text"
                    value={activeTeam.name}
                    onChange={(e) => patchTeam({ name: e.target.value })}
                    className="w-full rounded border border-white/15 bg-[#11151E] px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Engine Supplier</label>
                  <input
                    type="text"
                    value={activeTeam.engineSupplier}
                    onChange={(e) => patchTeam({ engineSupplier: e.target.value })}
                    className="w-full rounded border border-white/15 bg-[#11151E] px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { key: 'powerRating', label: 'Power Unit Rating' },
                    { key: 'aeroRating', label: 'Aerodynamics Rating' },
                    { key: 'chassisRating', label: 'Chassis Balance' },
                    { key: 'pitCrewRating', label: 'Pit Crew Speed' },
                  ] as const
                ).map((s) => (
                  <div key={s.key}>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>{s.label}</span>
                      <span className="font-mono-tabular font-bold text-amber-400">
                        {activeTeam[s.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={75}
                      max={100}
                      value={activeTeam[s.key]}
                      onChange={(e) => patchTeam({ [s.key]: Number(e.target.value) })}
                      className="w-full accent-[#E10600]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
