import React, { useState } from 'react';
import { Calendar, CloudRain, Play, ShieldAlert, Sliders, Trophy, Users } from 'lucide-react';
import { CIRCUITS, TIRE_SPECS } from '../data/racingData';
import {
  AutoBrakeLevel,
  CircuitDefinition,
  DifficultyLevel,
  Driver,
  GameMode,
  GameSettings,
  QualifyingResult,
  RaceStrategy,
  Team,
  TireCompound,
  WeatherType,
  WeekendSession,
} from '../types/racing';
import { DriverPortrait } from './DriverPortrait';

interface WeekendPrepModalProps {
  gameMode: GameMode;
  circuit: CircuitDefinition;
  teams: Team[];
  drivers: Driver[];
  selectedDriverId: string;
  playerTeamId: string;
  playerName: string;
  playerCode: string;
  settings: GameSettings;
  strategy: RaceStrategy;
  secondDriverStrategy: RaceStrategy;
  allowCircuitPick: boolean;
  onChangeGameMode?: (mode: GameMode) => void;
  onSelectCircuit: (c: CircuitDefinition) => void;
  onUpdateSettings: (s: GameSettings) => void;
  onUpdateStrategy: (st: RaceStrategy) => void;
  onUpdateSecondDriverStrategy: (st: RaceStrategy) => void;
  onLaunchSession: (
    session: WeekendSession,
    weather: WeatherType,
    gridPos: number,
    splitScreen: boolean,
  ) => void;
  onBack: () => void;
}

function formatQualiTime(ms: number | null): string {
  if (ms === null) return '---';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const remS = s % 60;
  const remMs = Math.floor(ms % 1000);
  return `${m}:${String(remS).padStart(2, '0')}.${String(remMs).padStart(3, '0')}`;
}

export const WeekendPrepModal: React.FC<WeekendPrepModalProps> = ({
  gameMode,
  circuit,
  teams,
  drivers,
  selectedDriverId,
  playerTeamId,
  playerName,
  playerCode,
  settings,
  strategy,
  secondDriverStrategy,
  allowCircuitPick,
  onChangeGameMode,
  onSelectCircuit,
  onUpdateSettings,
  onUpdateStrategy,
  onUpdateSecondDriverStrategy,
  onLaunchSession,
  onBack,
}) => {
  const [activeDay, setActiveDay] = useState<'FRIDAY' | 'SATURDAY' | 'SUNDAY'>('SUNDAY');
  const [weather, setWeather] = useState<WeatherType>(circuit.defaultWeather);
  const [splitScreen, setSplitScreen] = useState(false);
  const [qualiResults, setQualiResults] = useState<QualifyingResult[] | null>(null);
  const [gridPosition, setGridPosition] = useState<number>(8);
  const [practiceNotes, setPracticeNotes] = useState<string>('');

  const activeTeam = teams.find((t) => t.id === playerTeamId) || teams[0];
  const teamDrivers = drivers.filter((d) => d.teamId === activeTeam.id);
  const tpDriver1 = teamDrivers[0] || drivers[0];
  const tpDriver2 = teamDrivers[1] || drivers[1];

  const simulatePractice = (session: 'FP1' | 'FP2' | 'FP3') => {
    const baseLap = (circuit.lengthKm / 225) * 3600 * 1000;
    const playerMs = baseLap * (0.98 + Math.random() * 0.03);
    setPracticeNotes(
      `${session} Complete · Best Lap ${formatQualiTime(playerMs)} · Track Grip Optimal · Recommended Tire: ${
        weather.includes('RAIN') ? 'INTERMEDIATE / WET' : 'SOFT -> MEDIUM'
      }`,
    );
  };

  const runFullQualifyingSim = () => {
    const baseMs = (circuit.lengthKm / 232) * 3600 * 1000;
    const diffBonus =
      settings.difficulty === 'EASY' ? 0.96 : settings.difficulty === 'HARD' ? 1.015 : 0.99;

    let entries: QualifyingResult[];

    if (gameMode === 'TEAM_PRINCIPAL') {
      entries = drivers.slice(0, Math.min(20, settings.aiCount + 1)).map((d) => {
        const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
        const qualiFactor = (92 / Math.max(70, d.qualifying)) * (95 / t.powerRating);
        const q1 = baseMs * qualiFactor * (0.994 + Math.random() * 0.018);
        return {
          driverId: d.id,
          code: d.code,
          name: d.name,
          teamId: t.id,
          teamColor: t.primaryColor,
          q1Ms: q1,
          q2Ms: null,
          q3Ms: null,
          gridPosition: 1,
          isPlayer: false,
          isManaged: t.id === activeTeam.id,
        };
      });
    } else {
      let replacedDriverId = selectedDriverId;
      if (replacedDriverId === 'custom') {
        replacedDriverId = teamDrivers[teamDrivers.length - 1]?.id || drivers[0].id;
      }

      entries = drivers
        .filter((d) => d.id !== replacedDriverId)
        .slice(0, settings.aiCount)
        .map((d) => {
          const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
          const paceFactor = (1 / d.pace) * (95 / t.powerRating);
          const q1 = baseMs * paceFactor * (0.995 + Math.random() * 0.02);
          return {
            driverId: d.id,
            code: d.code,
            name: d.name,
            teamId: t.id,
            teamColor: t.primaryColor,
            q1Ms: q1,
            q2Ms: null,
            q3Ms: null,
            gridPosition: 1,
            isPlayer: false,
          };
        });

      entries.push({
        driverId: 'player-1',
        code: playerCode,
        name: playerName,
        teamId: activeTeam.id,
        teamColor: activeTeam.primaryColor,
        q1Ms: baseMs * (95 / activeTeam.powerRating) * diffBonus * (0.985 + Math.random() * 0.025),
        q2Ms: null,
        q3Ms: null,
        gridPosition: 1,
        isPlayer: true,
      });
    }

    // Q1 -> top 15 advance to Q2
    entries.sort((a, b) => (a.q1Ms || 999999) - (b.q1Ms || 999999));
    entries.slice(0, 15).forEach((e) => {
      e.q2Ms = (e.q1Ms || baseMs) * (0.992 + Math.random() * 0.01);
    });

    // Q2 -> top 10 advance to Q3
    const q2Field = entries
      .filter((e) => e.q2Ms !== null)
      .sort((a, b) => (a.q2Ms || 0) - (b.q2Ms || 0));
    q2Field.slice(0, 10).forEach((e) => {
      e.q3Ms = (e.q2Ms || baseMs) * (0.991 + Math.random() * 0.009);
    });

    // Final grid sorting
    entries.sort((a, b) => {
      if (a.q3Ms !== null && b.q3Ms !== null) return a.q3Ms - b.q3Ms;
      if (a.q3Ms !== null) return -1;
      if (b.q3Ms !== null) return 1;
      if (a.q2Ms !== null && b.q2Ms !== null) return a.q2Ms - b.q2Ms;
      if (a.q2Ms !== null) return -1;
      if (b.q2Ms !== null) return 1;
      return (a.q1Ms || 0) - (b.q1Ms || 0);
    });

    entries.forEach((e, idx) => {
      e.gridPosition = idx + 1;
      if (e.isPlayer) setGridPosition(idx + 1);
    });

    setQualiResults(entries);
  };

  const renderDriverStrategyBox = (
    label: string,
    driver: Driver | undefined,
    st: RaceStrategy,
    onChange: (next: RaceStrategy) => void,
  ) => (
    <div className="rounded-xl border border-white/10 bg-[#11151E] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {driver && (
            <DriverPortrait
              name={driver.name}
              number={driver.number}
              teamColor={activeTeam.primaryColor}
              accentColor={activeTeam.accentColor}
              helmetColor={driver.helmetColor}
              size="sm"
            />
          )}
          <div>
            <div className="text-[10px] font-bold text-slate-400">{label}</div>
            <div className="font-display text-base font-bold text-white">
              {driver ? `${driver.name} (#${driver.number})` : label}
            </div>
          </div>
        </div>
        <span className="font-mono-tabular text-xs font-bold text-amber-400">
          {st.plannedStops} STOP · LAP {Math.min(settings.raceLaps, st.pitLap)}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as TireCompound[]).map((comp) => {
          const sp = TIRE_SPECS[comp];
          const active = st.startingCompound === comp;
          return (
            <button
              key={comp}
              onClick={() => onChange({ ...st, startingCompound: comp })}
              className={`rounded-lg border p-1.5 text-center transition-all ${
                active
                  ? 'border-white bg-white/10'
                  : 'border-white/10 bg-[#0B0D12] opacity-70 hover:opacity-100'
              }`}
            >
              <div
                className="mx-auto mb-0.5 h-3 w-3 rounded-full"
                style={{ backgroundColor: sp.color }}
              />
              <div className="text-[10px] font-bold text-white">{sp.shortLabel}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <label className="mb-1 block text-[10px] text-slate-400">Stops</label>
          <select
            value={st.plannedStops}
            onChange={(e) => onChange({ ...st, plannedStops: Number(e.target.value) })}
            className="w-full rounded border border-white/15 bg-[#0B0D12] px-2 py-1.5 text-xs text-white"
          >
            <option value={0}>0 Stops</option>
            <option value={1}>1 Stop</option>
            <option value={2}>2 Stops</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] text-slate-400">Target Pit Lap</label>
          <input
            type="number"
            min={1}
            max={Math.max(1, settings.raceLaps - 1)}
            value={Math.min(settings.raceLaps, st.pitLap)}
            onChange={(e) => onChange({ ...st, pitLap: Math.max(1, Number(e.target.value)) })}
            className="w-full rounded border border-white/15 bg-[#0B0D12] px-2 py-1.5 font-mono-tabular text-xs text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] text-slate-400">Next Compound</label>
          <select
            value={st.alternativeCompound}
            onChange={(e) =>
              onChange({ ...st, alternativeCompound: e.target.value as TireCompound })
            }
            className="w-full rounded border border-white/15 bg-[#0B0D12] px-2 py-1.5 text-xs text-white"
          >
            {(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as TireCompound[]).map((c) => (
              <option key={c} value={c}>
                {TIRE_SPECS[c].label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0B0D12]/95 p-4 overflow-y-auto">
      <div className="w-full max-w-6xl rounded-2xl border border-white/10 bg-[#11151E] p-6 shadow-2xl my-auto">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-red-400">
              <span>GRAND PRIX RACE WEEKEND</span>
              <span className="text-slate-600">·</span>
              <span className={gameMode === 'TEAM_PRINCIPAL' ? 'text-amber-400' : 'text-sky-400'}>
                {gameMode === 'TEAM_PRINCIPAL'
                  ? `TEAM PRINCIPAL MODE (${activeTeam.name})`
                  : `DRIVER MODE (${playerName})`}
              </span>
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">
              {circuit.name} · {circuit.city}
            </h1>
            <p className="text-xs text-slate-400">
              {circuit.lengthKm} km · {circuit.corners} Corners · {circuit.description}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onChangeGameMode && allowCircuitPick && (
              <div className="flex rounded-lg border border-white/15 bg-[#0B0D12] p-0.5 text-xs">
                <button
                  onClick={() => onChangeGameMode('DRIVER')}
                  className={`rounded-md px-2.5 py-1.5 font-bold ${
                    gameMode === 'DRIVER' ? 'bg-[#E10600] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Driver Mode
                </button>
                <button
                  onClick={() => onChangeGameMode('TEAM_PRINCIPAL')}
                  className={`rounded-md px-2.5 py-1.5 font-bold ${
                    gameMode === 'TEAM_PRINCIPAL'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Team Principal
                </button>
              </div>
            )}
            <button
              onClick={onBack}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Back to Paddock
            </button>
          </div>
        </div>

        {/* Circuit Selector if Quick Race */}
        {allowCircuitPick && (
          <div className="mt-4 flex flex-wrap gap-2">
            {CIRCUITS.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  onSelectCircuit(c);
                  setWeather(c.defaultWeather);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  circuit.id === c.id
                    ? 'bg-[#E10600] text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {c.city} ({c.country})
              </button>
            ))}
          </div>
        )}

        {/* Weekend Schedule Tabs */}
        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-[#0B0D12] p-1.5">
          {(['FRIDAY', 'SATURDAY', 'SUNDAY'] as const).map((day) => (
            <button
              key={day}
              onClick={() => setActiveDay(day)}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold tracking-wider transition-colors ${
                activeDay === day ? 'bg-[#E10600] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              {day === 'FRIDAY'
                ? 'FRIDAY · FP1 & FP2'
                : day === 'SATURDAY'
                ? 'SATURDAY · FP3 & QUALI'
                : 'SUNDAY · GRAND PRIX'}
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          {/* Left 7 Cols */}
          <div className="space-y-4 lg:col-span-7">
            {activeDay === 'FRIDAY' && (
              <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-5 space-y-4">
                <h3 className="font-display text-xl font-bold text-white">Friday Free Practice</h3>
                <p className="text-xs text-slate-400">
                  {gameMode === 'TEAM_PRINCIPAL'
                    ? 'Observe both team drivers in live 3D practice, evaluate tire wear rates, and analyze long-run pace.'
                    : 'Learn the braking zones, test tire degradation, and dial in your autobrake and wing setup before Qualifying.'}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => onLaunchSession('FP1', weather, 1, false)}
                    className="flex items-center justify-center gap-2 rounded-lg bg-white/10 py-3 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <Play className="h-4 w-4 text-emerald-400" />
                    {gameMode === 'TEAM_PRINCIPAL' ? 'Manage Practice 1 (FP1)' : 'Drive Practice 1 (FP1)'}
                  </button>
                  <button
                    onClick={() => onLaunchSession('FP2', weather, 1, false)}
                    className="flex items-center justify-center gap-2 rounded-lg bg-white/10 py-3 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <Play className="h-4 w-4 text-emerald-400" />
                    {gameMode === 'TEAM_PRINCIPAL' ? 'Manage Practice 2 (FP2)' : 'Drive Practice 2 (FP2)'}
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => simulatePractice('FP1')}
                    className="rounded border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
                  >
                    Sim FP1 Data
                  </button>
                  <button
                    onClick={() => simulatePractice('FP2')}
                    className="rounded border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
                  >
                    Sim FP2 Data
                  </button>
                </div>
                {practiceNotes && (
                  <div className="rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-300 font-mono-tabular">
                    {practiceNotes}
                  </div>
                )}
              </div>
            )}

            {activeDay === 'SATURDAY' && (
              <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-bold text-white">
                    Saturday Qualifying (Q1 · Q2 · Q3)
                  </h3>
                  <button
                    onClick={runFullQualifyingSim}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                  >
                    Simulate Q1-Q3 Session
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(['FP3', 'Q1', 'Q2', 'Q3'] as const).map((sess) => (
                    <button
                      key={sess}
                      onClick={() => onLaunchSession(sess, weather, 1, false)}
                      className={`rounded-lg py-2.5 text-xs font-bold text-white ${
                        sess === 'FP3'
                          ? 'bg-white/10 hover:bg-white/20'
                          : 'bg-purple-600/80 hover:bg-purple-500'
                      }`}
                    >
                      {gameMode === 'TEAM_PRINCIPAL' ? `Run ${sess}` : `Drive ${sess}`}
                    </button>
                  ))}
                </div>

                {qualiResults && (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-white/10 bg-[#11151E] p-2 text-xs">
                    <table className="w-full text-left font-mono-tabular">
                      <thead className="text-[10px] text-slate-400 border-b border-white/10">
                        <tr>
                          <th className="py-1 px-2">POS</th>
                          <th className="py-1 px-2">DRIVER</th>
                          <th className="py-1 px-2">Q1</th>
                          <th className="py-1 px-2">Q2</th>
                          <th className="py-1 px-2">Q3</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qualiResults.map((r) => (
                          <tr
                            key={r.driverId}
                            className={`border-b border-white/5 ${
                              r.isPlayer || r.isManaged
                                ? 'bg-[#E10600]/20 font-bold text-white'
                                : 'text-slate-300'
                            }`}
                          >
                            <td className="py-1 px-2">P{r.gridPosition}</td>
                            <td className="py-1 px-2 font-sans">{r.name}</td>
                            <td className="py-1 px-2">{formatQualiTime(r.q1Ms)}</td>
                            <td className="py-1 px-2">{formatQualiTime(r.q2Ms)}</td>
                            <td className="py-1 px-2 text-purple-300">{formatQualiTime(r.q3Ms)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeDay === 'SUNDAY' && (
              <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-5 space-y-4">
                {gameMode === 'TEAM_PRINCIPAL' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-display text-xl font-bold text-white">
                          Pit Wall Dual-Driver Strategy
                        </h3>
                        <p className="text-[11px] text-amber-300">
                          Team Principal Mode: AI drives both {activeTeam.name} cars while you issue pace, pit, and team order commands live.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {renderDriverStrategyBox(
                        'CAR 1 · LEAD STRATEGY',
                        tpDriver1,
                        strategy,
                        onUpdateStrategy,
                      )}
                      {renderDriverStrategyBox(
                        'CAR 2 · SECOND STRATEGY',
                        tpDriver2,
                        secondDriverStrategy,
                        onUpdateSecondDriverStrategy,
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-xl font-bold text-white">
                        Race Tire Strategy & Grid
                      </h3>
                      <span className="font-mono-tabular text-xs font-bold text-amber-400">
                        STARTING GRID: P{gridPosition}
                      </span>
                    </div>

                    <div>
                      <div className="mb-1.5 text-xs font-semibold text-slate-300">
                        Starting Tire Compound
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as TireCompound[]).map(
                          (comp) => {
                            const sp = TIRE_SPECS[comp];
                            const active = strategy.startingCompound === comp;
                            return (
                              <button
                                key={comp}
                                onClick={() =>
                                  onUpdateStrategy({ ...strategy, startingCompound: comp })
                                }
                                className={`rounded-lg border p-2 text-center transition-all ${
                                  active
                                    ? 'border-white bg-white/10'
                                    : 'border-white/10 bg-[#11151E] opacity-75 hover:opacity-100'
                                }`}
                              >
                                <div
                                  className="mx-auto mb-1 h-4 w-4 rounded-full"
                                  style={{ backgroundColor: sp.color }}
                                />
                                <div className="text-[11px] font-bold text-white">{comp}</div>
                              </button>
                            );
                          },
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        {TIRE_SPECS[strategy.startingCompound].description}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">
                          Planned Pit Stops
                        </label>
                        <select
                          value={strategy.plannedStops}
                          onChange={(e) =>
                            onUpdateStrategy({
                              ...strategy,
                              plannedStops: Number(e.target.value),
                            })
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#11151E] px-3 py-2 text-xs text-white"
                        >
                          <option value={0}>0 Stops (No-Stop)</option>
                          <option value={1}>1 Stop Strategy</option>
                          <option value={2}>2 Stops Aggressive</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Target Pit Lap</label>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, settings.raceLaps - 1)}
                          value={Math.min(settings.raceLaps, strategy.pitLap)}
                          onChange={(e) =>
                            onUpdateStrategy({
                              ...strategy,
                              pitLap: Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#11151E] px-3 py-2 text-xs font-mono-tabular text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">
                          Alternative Pit Compound
                        </label>
                        <select
                          value={strategy.alternativeCompound}
                          onChange={(e) =>
                            onUpdateStrategy({
                              ...strategy,
                              alternativeCompound: e.target.value as TireCompound,
                            })
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#11151E] px-3 py-2 text-xs text-white"
                        >
                          {(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as TireCompound[]).map(
                            (c) => (
                              <option key={c} value={c}>
                                {TIRE_SPECS[c].label}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-xs text-slate-400">
                        <span>Starting Grid Position (or run Qualifying on Saturday)</span>
                        <span className="font-mono-tabular font-bold text-white">
                          P{gridPosition}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={Math.min(20, settings.aiCount + 1)}
                        value={gridPosition}
                        onChange={(e) => setGridPosition(Number(e.target.value))}
                        className="w-full accent-[#E10600]"
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right 5 Cols */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <Sliders className="h-4 w-4 text-[#E10600]" />
                <span>RACE CONTROL & DIFFICULTY</span>
              </div>

              {/* Difficulty */}
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-300">AI Difficulty</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['EASY', 'MEDIUM', 'HARD'] as DifficultyLevel[]).map((d) => (
                    <button
                      key={d}
                      onClick={() => onUpdateSettings({ ...settings, difficulty: d })}
                      className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                        settings.difficulty === d
                          ? 'bg-[#E10600] text-white'
                          : 'bg-[#11151E] text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {settings.difficulty === 'EASY'
                    ? 'Beginner-friendly AI, forgiving braking & cornering, basic pit timing.'
                    : settings.difficulty === 'MEDIUM'
                    ? 'Competitive AI, balanced braking, realistic undercuts & tire strategy.'
                    : 'Highly competitive AI, aggressive undercuts, team orders & defensive driving.'}
                </p>
              </div>

              {/* Autobrake only in Driver Mode */}
              {gameMode === 'DRIVER' ? (
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <ShieldAlert className="h-3.5 w-3.5 text-sky-400" />
                    <span>Auto Brake Assist</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['OFF', 'LOW', 'MEDIUM', 'HIGH'] as AutoBrakeLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        onClick={() => onUpdateSettings({ ...settings, autoBrake: lvl })}
                        className={`rounded-lg py-1.5 text-xs font-bold ${
                          settings.autoBrake === lvl
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-[#11151E] text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <div className="font-bold text-amber-300">Pit Wall Command Active</div>
                  <div className="mt-0.5 text-[11px]">
                    Driving controls are disabled in Team Principal Mode. Manage both drivers with Pace, Pit, Fuel, and Team Order commands.
                  </div>
                </div>
              )}

              {/* Weather & Race Laps */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs text-slate-400">
                    <CloudRain className="h-3.5 w-3.5" />
                    Weather & Time
                  </label>
                  <select
                    value={weather}
                    onChange={(e) => setWeather(e.target.value as WeatherType)}
                    className="w-full rounded-lg border border-white/15 bg-[#11151E] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="CLEAR">Clear Daylight</option>
                    <option value="SUNSET">Golden Sunset</option>
                    <option value="NIGHT">Night Floodlit</option>
                    <option value="LIGHT_RAIN">Light Rain</option>
                    <option value="HEAVY_RAIN">Heavy Rain</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Race Distance</label>
                  <select
                    value={settings.raceLaps}
                    onChange={(e) =>
                      onUpdateSettings({ ...settings, raceLaps: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#11151E] px-2.5 py-2 text-xs text-white"
                  >
                    <option value={3}>3 Laps (Sprint)</option>
                    <option value={5}>5 Laps (Quick GP)</option>
                    <option value={10}>10 Laps (Medium GP)</option>
                    <option value={15}>15 Laps (Feature GP)</option>
                    <option value={25}>25 Laps (Full Endurance)</option>
                  </select>
                </div>
              </div>

              {gameMode === 'DRIVER' && (
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#11151E] px-3 py-2.5 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-slate-200">
                    <Users className="h-4 w-4 text-sky-400" />
                    2-Player Local Split-Screen (WASD vs Arrows)
                  </span>
                  <input
                    type="checkbox"
                    checked={splitScreen}
                    onChange={(e) => setSplitScreen(e.target.checked)}
                    className="h-4 w-4 accent-[#E10600]"
                  />
                </label>
              )}

              <button
                onClick={() =>
                  onLaunchSession(
                    'RACE',
                    weather,
                    gridPosition,
                    gameMode === 'DRIVER' ? splitScreen : false,
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E10600] py-3.5 font-display text-lg font-extrabold tracking-wider text-white shadow-lg hover:bg-red-600 transition-colors"
              >
                <Trophy className="h-5 w-5" />
                {gameMode === 'TEAM_PRINCIPAL' ? 'ENTER PIT WALL & START GP' : 'START GRAND PRIX'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
