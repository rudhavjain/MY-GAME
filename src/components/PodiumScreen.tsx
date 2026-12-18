import React, { useMemo } from 'react';
import { Award, Film, RotateCcw, Trophy } from 'lucide-react';
import { POINTS_TABLE, TEAMS } from '../data/racingData';
import { GameMode, LeaderboardEntry, Team } from '../types/racing';

interface PodiumScreenProps {
  circuitName: string;
  results: LeaderboardEntry[];
  fastestLapDriverId: string | null;
  gameMode?: GameMode;
  managedTeamId?: string;
  teams?: Team[];
  onWatchReplay: () => void;
  onRestart: () => void;
  onContinue: () => void;
}

export const PodiumScreen: React.FC<PodiumScreenProps> = ({
  circuitName,
  results,
  fastestLapDriverId,
  gameMode = 'DRIVER',
  managedTeamId,
  teams = TEAMS,
  onWatchReplay,
  onRestart,
  onContinue,
}) => {
  const top3 = results.slice(0, 3);
  const playerRow = results.find((r) => r.isPlayer);
  const managedRows = results.filter((r) => r.isManagedTeam || r.teamId === managedTeamId);
  const managedTeam = teams.find((t) => t.id === managedTeamId);
  const fastestRow = results.find((r) => r.driverId === fastestLapDriverId);
  const dotdRow =
    gameMode === 'DRIVER'
      ? playerRow && playerRow.position <= 5
        ? playerRow
        : top3[0]
      : managedRows.find((r) => !r.dnf && r.position <= 5) || top3[0];

  const teamPointsGained = managedRows.reduce((acc, r) => {
    const pts = r.dnf ? 0 : POINTS_TABLE[r.position - 1] || 0;
    const fl = !r.dnf && r.position <= 10 && r.driverId === fastestLapDriverId ? 1 : 0;
    return acc + pts + fl;
  }, 0);

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 28 }).map((_, i) => ({
        left: `${(i * 3.7) % 100}%`,
        delay: `${(i * 0.14) % 2}s`,
        color: ['#E10600', '#FACC15', '#38BDF8', '#22C55E', '#F8FAFC'][i % 5],
      })),
    [],
  );

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#0B0D12]/96 p-6">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {confettiPieces.map((c, idx) => (
          <div
            key={idx}
            className="absolute top-0 h-3 w-1.5 opacity-80 animate-bounce"
            style={{
              left: c.left,
              backgroundColor: c.color,
              animationDelay: c.delay,
              animationDuration: '2.4s',
            }}
          />
        ))}
      </div>

      <div className="relative mx-auto max-w-5xl space-y-6">
        <div className="text-center">
          <div className="text-xs font-bold tracking-widest text-[#E10600]">
            CHECKERED FLAG · PODIUM CEREMONY
          </div>
          <h1 className="mt-1 font-display text-4xl font-extrabold text-white">
            {circuitName} — Official Classification
          </h1>
          {gameMode === 'TEAM_PRINCIPAL' && managedTeam && (
            <div className="mt-2 inline-flex items-center gap-3 rounded-lg border border-white/15 bg-[#11151E] px-4 py-1.5 text-xs">
              <span
                className="h-3 w-1.5 rounded-xs"
                style={{ backgroundColor: managedTeam.primaryColor }}
              />
              <span className="font-bold text-white">{managedTeam.name} Constructors Haul:</span>
              <span className="font-mono-tabular font-bold text-amber-400">
                +{teamPointsGained} PTS
              </span>
              {managedRows.length === 2 && (
                <span className="text-slate-400">
                  ({managedRows[0].code} {managedRows[0].dnf ? 'DNF' : `P${managedRows[0].position}`} ·{' '}
                  {managedRows[1].code} {managedRows[1].dnf ? 'DNF' : `P${managedRows[1].position}`})
                </span>
              )}
            </div>
          )}
        </div>

        {/* 3-Step Podium Ceremony */}
        <div className="grid grid-cols-3 items-end gap-4 pt-4">
          {top3[1] && (
            <div className="rounded-t-2xl border border-white/10 bg-[#11151E] p-4 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-300 text-slate-950 font-black">
                2
              </div>
              <div className="font-display text-xl font-bold text-white">{top3[1].name}</div>
              <div className="text-xs text-slate-400">
                {top3[1].teamName} · #{top3[1].number} · +18 PTS
              </div>
              <div
                className="mt-3 h-2 w-full rounded"
                style={{ backgroundColor: top3[1].teamColor }}
              />
            </div>
          )}

          {top3[0] && (
            <div className="rounded-t-2xl border-2 border-amber-400/60 bg-[#161C29] p-6 text-center shadow-2xl">
              <Trophy className="mx-auto mb-2 h-10 w-10 text-amber-400" />
              <div className="text-xs font-bold text-amber-400">GRAND PRIX WINNER</div>
              <div className="font-display text-2xl font-extrabold text-white">{top3[0].name}</div>
              <div className="text-xs text-slate-300">
                {top3[0].teamName} · #{top3[0].number} · +25 PTS
              </div>
              <div
                className="mt-4 h-2.5 w-full rounded"
                style={{ backgroundColor: top3[0].teamColor }}
              />
            </div>
          )}

          {top3[2] && (
            <div className="rounded-t-2xl border border-white/10 bg-[#11151E] p-3 text-center">
              <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-amber-700 text-white font-black">
                3
              </div>
              <div className="font-display text-lg font-bold text-white">{top3[2].name}</div>
              <div className="text-xs text-slate-400">
                {top3[2].teamName} · #{top3[2].number} · +15 PTS
              </div>
              <div
                className="mt-2 h-2 w-full rounded"
                style={{ backgroundColor: top3[2].teamColor }}
              />
            </div>
          )}
        </div>

        {/* Awards Row */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#11151E] p-4">
            <Award className="h-8 w-8 text-sky-400 shrink-0" />
            <div>
              <div className="text-[11px] font-bold text-sky-400">DRIVER OF THE DAY</div>
              <div className="text-sm font-bold text-white">
                {dotdRow?.name} ({dotdRow?.teamName})
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#11151E] p-4">
            <Trophy className="h-8 w-8 text-purple-400 shrink-0" />
            <div>
              <div className="text-[11px] font-bold text-purple-400">FASTEST LAP (+1 PT)</div>
              <div className="text-sm font-bold text-white">
                {fastestRow ? `${fastestRow.name} (${fastestRow.teamName})` : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {/* Classification Table */}
        <div className="max-h-64 overflow-y-auto rounded-xl border border-white/10 bg-[#11151E] p-4 text-xs">
          <table className="w-full text-left font-mono-tabular">
            <thead className="border-b border-white/10 text-[10px] text-slate-400">
              <tr>
                <th className="py-1.5 px-2">POS</th>
                <th className="py-1.5 px-2">DRIVER</th>
                <th className="py-1.5 px-2">TEAM</th>
                <th className="py-1.5 px-2">STOPS</th>
                <th className="py-1.5 px-2">GAP</th>
                <th className="py-1.5 px-2 text-right">PTS</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => {
                const pts = r.dnf ? 0 : POINTS_TABLE[r.position - 1] || 0;
                const flBonus =
                  !r.dnf && r.position <= 10 && r.driverId === fastestLapDriverId ? 1 : 0;
                const highlight = r.isPlayer || r.isManagedTeam;
                return (
                  <tr
                    key={r.driverId}
                    className={`border-b border-white/5 ${
                      highlight ? 'bg-[#E10600]/20 font-bold text-white' : 'text-slate-300'
                    }`}
                  >
                    <td className="py-1.5 px-2">{r.dnf ? 'DNF' : `P${r.position}`}</td>
                    <td className="py-1.5 px-2 font-sans">{r.name}</td>
                    <td className="py-1.5 px-2 font-sans text-slate-400">{r.teamName}</td>
                    <td className="py-1.5 px-2">{r.pitStops}</td>
                    <td className="py-1.5 px-2">
                      {r.dnf
                        ? 'RETIRED'
                        : r.position === 1
                        ? 'WINNER'
                        : `+${r.gapSeconds.toFixed(2)}s`}
                    </td>
                    <td className="py-1.5 px-2 text-right font-bold text-amber-400">
                      +{pts + flBonus}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onWatchReplay}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-5 py-3 text-sm font-bold text-white hover:bg-white/20"
          >
            <Film className="h-4 w-4 text-sky-400" />
            Watch Replay Highlights
          </button>
          <button
            onClick={onRestart}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10"
          >
            <RotateCcw className="h-4 w-4" />
            Race Again
          </button>
          <button
            onClick={onContinue}
            className="rounded-xl bg-[#E10600] px-8 py-3 font-display text-base font-extrabold tracking-wider text-white hover:bg-red-600"
          >
            CONTINUE TO PADDOCK
          </button>
        </div>
      </div>
    </div>
  );
};
