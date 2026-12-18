import React, { useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
  Flag,
  Medal,
  RotateCcw,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { ACHIEVEMENTS, CIRCUITS } from '../data/racingData';
import { CareerState, Driver, GameMode, Team } from '../types/racing';
import { CarShowroom3D } from './CarShowroom3D';
import { DriverPortrait } from './DriverPortrait';

interface CareerScreenProps {
  career: CareerState;
  teams: Team[];
  drivers: Driver[];
  onCreateCareer: (data: {
    mode: GameMode;
    selectedDriverId: string;
    driverName: string;
    driverCode: string;
    driverNumber: number;
    helmetColor: string;
    teamId: string;
  }) => void;
  onResetCareer: () => void;
  onAcceptOffer: (teamId: string, objective: string) => void;
  onStartNextSeason: () => void;
  onLaunchNextRound: () => void;
  onOpenGarage: () => void;
  onBack: () => void;
}

export const CareerScreen: React.FC<CareerScreenProps> = ({
  career,
  teams,
  drivers,
  onCreateCareer,
  onResetCareer,
  onAcceptOffer,
  onStartNextSeason,
  onLaunchNextRound,
  onOpenGarage,
  onBack,
}) => {
  const [tab, setTab] = useState<'OVERVIEW' | 'STANDINGS' | 'CONTRACTS' | 'HISTORY'>('OVERVIEW');

  // Creation state
  const [mode, setMode] = useState<GameMode>(career.mode || 'DRIVER');
  const [driverSource, setDriverSource] = useState<'REAL' | 'CUSTOM'>('REAL');
  const [pickedRealDriverId, setPickedRealDriverId] = useState<string>(drivers[0]?.id || 'verstappen');
  const [driverName, setDriverName] = useState('Alex Rivera');
  const [driverCode, setDriverCode] = useState('RIV');
  const [driverNumber, setDriverNumber] = useState(27);
  const [helmetColor, setHelmetColor] = useState('#F59E0B');
  const [selectedTeamId, setSelectedTeamId] = useState(teams[0]?.id || 'redbull');

  if (!career.active) {
    const pickedRealDriver =
      drivers.find((d) => d.id === pickedRealDriverId) || drivers[0];
    const effectiveTeamId =
      mode === 'DRIVER' && driverSource === 'REAL' ? pickedRealDriver.teamId : selectedTeamId;
    const pickedTeam = teams.find((t) => t.id === effectiveTeamId) || teams[0];
    const pickedTeamDrivers = drivers.filter((d) => d.teamId === pickedTeam.id);

    return (
      <div className="fixed inset-0 z-30 overflow-y-auto bg-[#0B0D12] p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <div className="text-xs font-semibold text-[#E10600]">
                WORLD CHAMPIONSHIP CAREER
              </div>
              <h1 className="font-display text-3xl font-extrabold text-white">
                Choose Career Mode & Entry
              </h1>
            </div>
            <button
              onClick={onBack}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          </div>

          {/* Mode Selection Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            <button
              onClick={() => setMode('DRIVER')}
              className={`rounded-2xl border p-5 text-left transition-colors ${
                mode === 'DRIVER'
                  ? 'border-[#E10600] bg-[#E10600]/15'
                  : 'border-white/10 bg-[#11151E] hover:bg-white/5'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-xl font-extrabold text-white">
                  MODE A · DRIVER CHAMPIONSHIP
                </span>
                <UserPlus className="h-5 w-5 text-[#E10600]" />
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Race as a real-world F1 driver (Verstappen, Hamilton, Leclerc, Norris & more) or create your own driver. Drive every corner, qualify, pit, and win the Drivers World Championship.
              </p>
            </button>

            <button
              onClick={() => setMode('TEAM_PRINCIPAL')}
              className={`rounded-2xl border p-5 text-left transition-colors ${
                mode === 'TEAM_PRINCIPAL'
                  ? 'border-amber-400 bg-amber-500/15'
                  : 'border-white/10 bg-[#11151E] hover:bg-white/5'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-xl font-extrabold text-white">
                  MODE B · TEAM PRINCIPAL CAREER
                </span>
                <Briefcase className="h-5 w-5 text-amber-400" />
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Become Team Principal of any Formula 1 team. You cannot drive — command both drivers, call pit stops, set pace, issue team orders, and win the Constructors Championship.
              </p>
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-2xl border border-white/10 bg-[#11151E] p-5 lg:col-span-7">
              {mode === 'DRIVER' ? (
                <>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setDriverSource('REAL')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        driverSource === 'REAL'
                          ? 'bg-[#E10600] text-white'
                          : 'bg-[#0B0D12] text-slate-300'
                      }`}
                    >
                      Real F1 Driver (20 Drivers)
                    </button>
                    <button
                      onClick={() => setDriverSource('CUSTOM')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                        driverSource === 'CUSTOM'
                          ? 'bg-[#E10600] text-white'
                          : 'bg-[#0B0D12] text-slate-300'
                      }`}
                    >
                      Create Custom Driver
                    </button>
                  </div>

                  {driverSource === 'REAL' ? (
                    <div className="space-y-3">
                      <div className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                        {drivers.map((d) => {
                          const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
                          const active = d.id === pickedRealDriver.id;
                          return (
                            <button
                              key={d.id}
                              onClick={() => setPickedRealDriverId(d.id)}
                              className={`flex items-center justify-between rounded-xl border p-2.5 text-left transition-colors ${
                                active
                                  ? 'border-white bg-white/10'
                                  : 'border-white/10 bg-[#0B0D12] hover:bg-white/5'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                <DriverPortrait
                                  name={d.name}
                                  number={d.number}
                                  teamColor={t.primaryColor}
                                  accentColor={t.accentColor}
                                  helmetColor={d.helmetColor}
                                  size="sm"
                                />
                                <div className="truncate">
                                  <div className="text-xs font-bold text-white truncate">
                                    {d.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    #{d.number} · {t.shortName}
                                  </div>
                                </div>
                              </div>
                              <span className="font-mono-tabular text-xs font-bold text-amber-400">
                                {d.overallRating}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-5 gap-2 rounded-xl bg-[#0B0D12] p-3 text-center text-[11px]">
                        <div>
                          <div className="text-slate-400">OVR</div>
                          <div className="font-mono-tabular font-bold text-amber-400">
                            {pickedRealDriver.overallRating}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">OVERTAKE</div>
                          <div className="font-mono-tabular font-bold text-white">
                            {pickedRealDriver.overtaking}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">DEFEND</div>
                          <div className="font-mono-tabular font-bold text-white">
                            {pickedRealDriver.defending}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">TIRES</div>
                          <div className="font-mono-tabular font-bold text-emerald-400">
                            {pickedRealDriver.tireManagement}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">QUALI</div>
                          <div className="font-mono-tabular font-bold text-purple-400">
                            {pickedRealDriver.qualifying}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2 text-xs">
                        <div>
                          <label className="mb-1 block text-slate-400">Driver Full Name</label>
                          <input
                            type="text"
                            value={driverName}
                            onChange={(e) => setDriverName(e.target.value)}
                            maxLength={24}
                            className="w-full rounded-lg border border-white/15 bg-[#0B0D12] px-3 py-2 text-white"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-slate-400">Code</label>
                            <input
                              type="text"
                              value={driverCode}
                              onChange={(e) => setDriverCode(e.target.value.toUpperCase().slice(0, 3))}
                              maxLength={3}
                              className="w-full rounded-lg border border-white/15 bg-[#0B0D12] px-3 py-2 font-mono-tabular uppercase text-white"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-slate-400">Number</label>
                            <input
                              type="number"
                              min={2}
                              max={99}
                              value={driverNumber}
                              onChange={(e) =>
                                setDriverNumber(Math.min(99, Math.max(2, Number(e.target.value))))
                              }
                              className="w-full rounded-lg border border-white/15 bg-[#0B0D12] px-3 py-2 font-mono-tabular text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs text-slate-400">
                          Helmet Livery Color
                        </label>
                        <div className="flex gap-2">
                          {['#F59E0B', '#EF4444', '#38BDF8', '#22C55E', '#A855F7', '#F8FAFC'].map(
                            (c) => (
                              <button
                                key={c}
                                onClick={() => setHelmetColor(c)}
                                className={`h-7 w-7 rounded-full border-2 ${
                                  helmetColor === c ? 'border-white scale-110' : 'border-transparent'
                                }`}
                                style={{ backgroundColor: c }}
                              />
                            ),
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="mb-2 block text-xs text-slate-400">
                          Select Team (10 Teams)
                        </label>
                        <div className="grid max-h-48 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                          {teams.map((t) => (
                            <button
                              key={t.id}
                              onClick={() => setSelectedTeamId(t.id)}
                              className={`flex items-center justify-between rounded-lg border p-2.5 text-left text-xs ${
                                selectedTeamId === t.id
                                  ? 'border-white bg-white/10'
                                  : 'border-white/10 bg-[#0B0D12] hover:bg-white/5'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <span
                                  className="h-5 w-1.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: t.primaryColor }}
                                />
                                <div className="truncate font-bold text-white">{t.name}</div>
                              </div>
                              <span className="font-mono-tabular text-amber-400">
                                {t.powerRating}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="text-xs font-bold text-amber-400">
                    SELECT F1 TEAM TO MANAGE (10 TEAMS)
                  </div>
                  <div className="grid max-h-64 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {teams.map((t) => {
                      const td = drivers.filter((d) => d.teamId === t.id);
                      return (
                        <button
                          key={t.id}
                          onClick={() => setSelectedTeamId(t.id)}
                          className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs transition-colors ${
                            selectedTeamId === t.id
                              ? 'border-amber-400 bg-amber-500/10'
                              : 'border-white/10 bg-[#0B0D12] hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <span
                              className="h-7 w-1.5 rounded-xs shrink-0"
                              style={{ backgroundColor: t.primaryColor }}
                            />
                            <div className="truncate">
                              <div className="font-bold text-white truncate">{t.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {td.map((x) => x.code).join(' · ')} · {t.engineSupplier}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-tabular font-bold text-amber-400">
                            {Math.round((t.powerRating + t.aeroRating + t.chassisRating) / 3)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Team Driver Pair Preview */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {pickedTeamDrivers.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0B0D12] p-2.5"
                      >
                        <DriverPortrait
                          name={d.name}
                          number={d.number}
                          teamColor={pickedTeam.primaryColor}
                          accentColor={pickedTeam.accentColor}
                          helmetColor={d.helmetColor}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1 text-xs">
                          <div className="font-bold text-white truncate">{d.name}</div>
                          <div className="text-[10px] text-slate-400">
                            OVR {d.overallRating} · Race {Math.round(d.pace * 100)} · Tires {d.tireManagement}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <button
                onClick={() => {
                  if (mode === 'DRIVER' && driverSource === 'REAL') {
                    onCreateCareer({
                      mode: 'DRIVER',
                      selectedDriverId: pickedRealDriver.id,
                      driverName: pickedRealDriver.name,
                      driverCode: pickedRealDriver.code,
                      driverNumber: pickedRealDriver.number,
                      helmetColor: pickedRealDriver.helmetColor,
                      teamId: pickedRealDriver.teamId,
                    });
                  } else if (mode === 'DRIVER') {
                    onCreateCareer({
                      mode: 'DRIVER',
                      selectedDriverId: 'custom',
                      driverName: driverName.trim() || 'Alex Rivera',
                      driverCode: driverCode.trim() || 'RIV',
                      driverNumber,
                      helmetColor,
                      teamId: selectedTeamId,
                    });
                  } else {
                    const lead = pickedTeamDrivers[0] || drivers[0];
                    onCreateCareer({
                      mode: 'TEAM_PRINCIPAL',
                      selectedDriverId: lead.id,
                      driverName: `${pickedTeam.shortName} Principal`,
                      driverCode: lead.code,
                      driverNumber: lead.number,
                      helmetColor: lead.helmetColor,
                      teamId: pickedTeam.id,
                    });
                  }
                }}
                className="w-full rounded-xl bg-[#E10600] py-3 font-display text-lg font-extrabold tracking-wider text-white hover:bg-red-600"
              >
                {mode === 'TEAM_PRINCIPAL'
                  ? `TAKE COMMAND OF ${pickedTeam.shortName.toUpperCase()}`
                  : 'SIGN CONTRACT & BEGIN SEASON 1'}
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#11151E] p-5 lg:col-span-5">
              <div className="h-72">
                <CarShowroom3D
                  primaryColor={pickedTeam.primaryColor}
                  secondaryColor={pickedTeam.secondaryColor}
                  accentColor={pickedTeam.accentColor}
                  helmetColor={
                    mode === 'DRIVER' && driverSource === 'REAL'
                      ? pickedRealDriver.helmetColor
                      : mode === 'TEAM_PRINCIPAL'
                      ? pickedTeamDrivers[0]?.helmetColor || '#FACC15'
                      : helmetColor
                  }
                  driverNumber={
                    mode === 'DRIVER' && driverSource === 'REAL'
                      ? pickedRealDriver.number
                      : mode === 'TEAM_PRINCIPAL'
                      ? pickedTeamDrivers[0]?.number || 1
                      : driverNumber
                  }
                />
              </div>
              <div className="mt-3 text-center">
                <div className="font-display text-lg font-bold text-white">{pickedTeam.name}</div>
                <div className="text-[11px] text-slate-400">{pickedTeam.identity}</div>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-[#0B0D12] p-3 text-center text-xs">
                <div>
                  <div className="text-[10px] text-slate-400">POWER</div>
                  <div className="font-mono-tabular text-base font-bold text-white">
                    {pickedTeam.powerRating}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">AERO</div>
                  <div className="font-mono-tabular text-base font-bold text-sky-400">
                    {pickedTeam.aeroRating}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">CHASSIS</div>
                  <div className="font-mono-tabular text-base font-bold text-emerald-400">
                    {pickedTeam.chassisRating}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">PIT CREW</div>
                  <div className="font-mono-tabular text-base font-bold text-amber-400">
                    {pickedTeam.pitCrewRating}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const team = teams.find((t) => t.id === career.teamId) || teams[0];
  const managedDrivers = drivers.filter((d) => d.teamId === team.id);
  const seasonComplete = career.round >= CIRCUITS.length;
  const nextCircuit = CIRCUITS[Math.min(career.round, CIRCUITS.length - 1)];

  // Build Driver & Constructor Championship tables
  const driverStandings =
    career.mode === 'TEAM_PRINCIPAL' || career.selectedDriverId !== 'custom'
      ? drivers
          .map((d) => {
            const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
            const isHighlighted =
              career.mode === 'TEAM_PRINCIPAL'
                ? d.teamId === team.id
                : d.id === career.selectedDriverId;
            return {
              id: d.id,
              name: d.name,
              code: d.code,
              teamName: t.shortName,
              teamColor: t.primaryColor,
              points:
                career.mode === 'DRIVER' && d.id === career.selectedDriverId
                  ? career.driverPoints['player-1'] ?? career.driverPoints[d.id] ?? 0
                  : career.driverPoints[d.id] || 0,
              isPlayer: isHighlighted,
            };
          })
          .sort((a, b) => b.points - a.points)
      : [
          {
            id: 'player-1',
            name: career.driverName,
            code: career.driverCode,
            teamName: team.shortName,
            teamColor: team.primaryColor,
            points: career.driverPoints['player-1'] || 0,
            isPlayer: true,
          },
          ...drivers.map((d) => {
            const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
            return {
              id: d.id,
              name: d.name,
              code: d.code,
              teamName: t.shortName,
              teamColor: t.primaryColor,
              points: career.driverPoints[d.id] || 0,
              isPlayer: false,
            };
          }),
        ].sort((a, b) => b.points - a.points);

  const constructorStandings = teams
    .map((t) => ({
      ...t,
      points: career.constructorPoints[t.id] || 0,
    }))
    .sort((a, b) => b.points - a.points);

  const constructorRank = constructorStandings.findIndex((t) => t.id === team.id) + 1;
  const driverRank = driverStandings.findIndex((d) => d.isPlayer) + 1;

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[#0B0D12] p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span
              className="h-12 w-2 rounded-xs"
              style={{ backgroundColor: team.primaryColor }}
            />
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                <span>
                  {career.mode === 'TEAM_PRINCIPAL'
                    ? 'TEAM PRINCIPAL CAREER'
                    : 'DRIVER CAREER'}
                </span>
                <span className="text-slate-600">·</span>
                <span>SEASON {career.season}</span>
                <span className="text-slate-600">·</span>
                <span>{team.name}</span>
              </div>
              <h1 className="font-display text-3xl font-extrabold text-white">
                {career.mode === 'TEAM_PRINCIPAL'
                  ? `${team.name} Pit Wall (${managedDrivers.map((d) => d.code).join(' & ')})`
                  : `#${career.driverNumber} ${career.driverName} (${career.driverCode})`}
              </h1>
              <p className="text-xs text-slate-400">
                Reputation {career.reputation}/100 · Objective: {career.seasonObjective}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onOpenGarage}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Garage (${career.credits.toLocaleString()})
            </button>
            <button
              onClick={onResetCareer}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
              title="Start a fresh Driver or Team Principal career"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Career
            </button>
            <button
              onClick={onBack}
              className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              Paddock
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'OVERVIEW', label: 'Season & Calendar' },
              { id: 'STANDINGS', label: 'Championship Standings' },
              { id: 'CONTRACTS', label: 'Contracts & Team Roster' },
              { id: 'HISTORY', label: 'Race History & Achievements' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                tab === t.id
                  ? 'bg-[#E10600] text-white'
                  : 'bg-[#11151E] text-slate-300 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'OVERVIEW' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-[#11151E] p-4 text-center text-xs sm:grid-cols-6">
                <div>
                  <div className="text-slate-400">WDC</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-amber-400">
                    {career.championshipsWon}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">WCC</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-amber-300">
                    {career.constructorsTitlesWon}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">WINS</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-white">
                    {career.wins}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">PODIUMS</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-sky-400">
                    {career.podiums}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">POLES</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-purple-400">
                    {career.poles}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">REP</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-emerald-400">
                    {career.reputation}
                  </div>
                </div>
              </div>

              {/* Season Calendar */}
              <div className="rounded-xl border border-white/10 bg-[#11151E] p-5">
                <div className="mb-3 text-xs font-bold text-slate-300">
                  SEASON {career.season} GRAND PRIX CALENDAR
                </div>
                <div className="space-y-2">
                  {CIRCUITS.map((c, idx) => {
                    const done = idx < career.round;
                    const current = idx === career.round;
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs ${
                          current
                            ? 'border-[#E10600] bg-[#E10600]/15'
                            : 'border-white/10 bg-[#0B0D12]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono-tabular text-slate-400">R{idx + 1}</span>
                          <div>
                            <div className="font-bold text-white">{c.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {c.city}, {c.country} · {c.lengthKm} km
                            </div>
                          </div>
                        </div>
                        <span className="font-bold">
                          {done ? (
                            <span className="text-emerald-400">COMPLETED</span>
                          ) : current ? (
                            <span className="text-[#E10600]">UP NEXT</span>
                          ) : (
                            <span className="text-slate-500">UPCOMING</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#11151E] p-6">
                {!seasonComplete ? (
                  <>
                    <div className="text-xs font-bold text-[#E10600]">
                      ROUND {career.round + 1} OF {CIRCUITS.length}
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                      {nextCircuit.city} Grand Prix
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">{nextCircuit.description}</p>
                    <div className="mt-3 flex items-center justify-between rounded-lg bg-[#0B0D12] px-3 py-2 text-xs">
                      <span className="text-slate-400">Current Standing</span>
                      <span className="font-mono-tabular font-bold text-amber-400">
                        WCC P{constructorRank} · WDC P{driverRank}
                      </span>
                    </div>
                    <button
                      onClick={onLaunchNextRound}
                      className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#E10600] py-3.5 font-display text-lg font-extrabold tracking-wider text-white hover:bg-red-600"
                    >
                      <Flag className="h-5 w-5" />
                      {career.mode === 'TEAM_PRINCIPAL'
                        ? 'OPEN PIT WALL WEEKEND'
                        : 'ENTER RACE WEEKEND'}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-bold text-amber-400">
                      SEASON {career.season} FINISHED
                    </div>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                      {career.mode === 'TEAM_PRINCIPAL'
                        ? `Final Constructors Rank: P${constructorRank}`
                        : `Final Drivers Rank: P${driverRank}`}
                    </h2>
                    <p className="mt-2 text-xs text-slate-300">
                      Review championship standings and contract offers or launch the next season.
                    </p>
                    <button
                      onClick={onStartNextSeason}
                      className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 font-display text-lg font-extrabold tracking-wider text-slate-950 hover:bg-emerald-400"
                    >
                      <Trophy className="h-5 w-5" />
                      ADVANCE TO SEASON {career.season + 1}
                    </button>
                  </>
                )}
              </div>

              {/* Team Lineup Box */}
              <div className="rounded-2xl border border-white/10 bg-[#11151E] p-5 space-y-2.5">
                <div className="text-xs font-bold text-slate-300">
                  {team.name.toUpperCase()} LINEUP
                </div>
                {managedDrivers.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl bg-[#0B0D12] p-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <DriverPortrait
                        name={d.name}
                        number={d.number}
                        teamColor={team.primaryColor}
                        accentColor={team.accentColor}
                        helmetColor={d.helmetColor}
                        size="sm"
                      />
                      <div>
                        <div className="font-bold text-white">{d.name}</div>
                        <div className="text-[10px] text-slate-400">
                          #{d.number} · OVR {d.overallRating}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-tabular font-bold text-amber-400">
                      {career.driverPoints[d.id] || 0} PTS
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'STANDINGS' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5">
              <h3 className="mb-3 font-display text-lg font-bold text-white">
                World Constructors Championship
              </h3>
              <div className="space-y-2 text-xs">
                {constructorStandings.map((t, idx) => (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                      t.id === career.teamId
                        ? 'border-[#E10600] bg-[#E10600]/15'
                        : 'border-white/10 bg-[#0B0D12]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 font-mono-tabular text-slate-400">{idx + 1}</span>
                      <span
                        className="h-4 w-1.5 rounded-xs"
                        style={{ backgroundColor: t.primaryColor }}
                      />
                      <span className="font-bold text-white">{t.name}</span>
                    </div>
                    <span className="font-mono-tabular font-bold text-amber-400">
                      {t.points} PTS
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5">
              <h3 className="mb-3 font-display text-lg font-bold text-white">
                World Drivers Championship
              </h3>
              <div className="max-h-96 overflow-y-auto text-xs">
                <table className="w-full text-left font-mono-tabular">
                  <thead className="border-b border-white/10 text-[10px] text-slate-400">
                    <tr>
                      <th className="py-2 px-2">POS</th>
                      <th className="py-2 px-2">DRIVER</th>
                      <th className="py-2 px-2">TEAM</th>
                      <th className="py-2 px-2 text-right">PTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {driverStandings.map((d, idx) => (
                      <tr
                        key={d.id}
                        className={`border-b border-white/5 ${
                          d.isPlayer ? 'bg-[#E10600]/20 font-bold text-white' : 'text-slate-300'
                        }`}
                      >
                        <td className="py-1.5 px-2">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-sans">{d.name}</td>
                        <td className="py-1.5 px-2 text-slate-400">{d.teamName}</td>
                        <td className="py-1.5 px-2 text-right font-bold">{d.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'CONTRACTS' && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5">
              <div className="text-xs font-bold text-slate-400">CURRENT TEAM PROGRAM</div>
              <h3 className="mt-1 font-display text-2xl font-bold text-white">{team.name}</h3>
              <p className="mt-1 text-xs text-slate-400">
                Engine: {team.engineSupplier} · Season Objective: {career.seasonObjective}
              </p>
            </div>
            {career.pendingOffers.map((offer) => {
              const ot = teams.find((t) => t.id === offer.teamId);
              if (!ot) return null;
              return (
                <div
                  key={offer.teamId}
                  className="rounded-xl border border-amber-400/30 bg-[#11151E] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-bold text-white">{ot.name}</span>
                    <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                      +${offer.salaryPerRace}/race
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{offer.message}</p>
                  <button
                    onClick={() =>
                      onAcceptOffer(offer.teamId, `Finish P${offer.objectivePosition} or higher`)
                    }
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Accept Offer & Transfer
                  </button>
                </div>
              );
            })}
            {career.pendingOffers.length === 0 && (
              <div className="rounded-xl border border-white/10 bg-[#11151E] p-5 text-xs text-slate-400">
                Complete races and build Reputation to receive offers from rival Formula 1 teams.
              </div>
            )}
          </div>
        )}

        {tab === 'HISTORY' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5">
              <h3 className="mb-3 font-display text-lg font-bold text-white">Race History</h3>
              {career.history.length === 0 ? (
                <p className="text-xs text-slate-400">No Grand Prix results recorded yet.</p>
              ) : (
                <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
                  {career.history
                    .slice()
                    .reverse()
                    .map((h, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-lg bg-[#0B0D12] px-3 py-2"
                      >
                        <div>
                          <div className="font-bold text-white">
                            S{h.season} R{h.round} · {h.circuitName}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {h.mode === 'TEAM_PRINCIPAL'
                              ? `Car 1 P${h.position}${h.secondDriverPosition ? ` · Car 2 P${h.secondDriverPosition}` : ''}`
                              : `Grid P${h.gridPosition} · Damage ${Math.round(h.damage)}/1000`}{' '}
                            · {h.weather}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <div className={`font-bold ${h.dnf ? 'text-red-400' : 'text-amber-400'}`}>
                            {h.dnf ? 'DNF' : `P${h.position}`}
                          </div>
                          <div className="text-[11px] text-slate-400">+{h.points} pts</div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#11151E] p-5">
              <h3 className="mb-3 font-display text-lg font-bold text-white">Career Achievements</h3>
              <div className="space-y-2 text-xs">
                {ACHIEVEMENTS.map((a) => {
                  const unlocked = career.achievements.includes(a.id);
                  return (
                    <div
                      key={a.id}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                        unlocked
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-white/5 bg-[#0B0D12] opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {unlocked ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Award className="h-4 w-4 text-slate-500" />
                        )}
                        <div>
                          <div className="font-bold text-white">{a.title}</div>
                          <div className="text-[11px] text-slate-400">{a.description}</div>
                        </div>
                      </div>
                      <Medal
                        className={`h-4 w-4 ${unlocked ? 'text-amber-400' : 'text-slate-600'}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
