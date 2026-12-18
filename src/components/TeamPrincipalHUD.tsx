import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Eye,
  EyeOff,
  Flag,
  Lightbulb,
  Pause,
  Radio,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { TIRE_SPECS } from '../data/racingData';
import {
  CameraMode,
  Driver,
  DriverInstruction,
  PaceCommand,
  RaceTelemetry,
  RadioMessage,
  Team,
  TireCompound,
} from '../types/racing';
import { DriverPortrait } from './DriverPortrait';

interface TeamPrincipalHUDProps {
  telemetry: RaceTelemetry | null;
  radioMessages: RadioMessage[];
  trackOutline: Array<{ x: number; z: number }>;
  team: Team;
  drivers: Driver[];
  cameraMode: CameraMode;
  paused: boolean;
  onCameraChange: (mode: CameraMode) => void;
  onFocusDriver: (driverId: string) => void;
  onSetPace: (driverId: string, pace: PaceCommand) => void;
  onSetInstruction: (driverId: string, instr: DriverInstruction) => void;
  onSetPitCompound: (driverId: string, compound: TireCompound) => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onExitToMenu: () => void;
}

const PACE_OPTIONS: Array<{ id: PaceCommand; label: string; color: string }> = [
  { id: 'FULL_PUSH', label: 'FULL PUSH', color: 'bg-red-600 text-white' },
  { id: 'PUSH', label: 'PUSH', color: 'bg-orange-500 text-slate-950' },
  { id: 'STANDARD', label: 'STD', color: 'bg-slate-200 text-slate-950' },
  { id: 'CONSERVE', label: 'CONSERVE', color: 'bg-emerald-500 text-slate-950' },
  { id: 'SAVE_FUEL', label: 'SAVE FUEL', color: 'bg-sky-500 text-slate-950' },
];

const INSTR_OPTIONS: Array<{ id: DriverInstruction; label: string }> = [
  { id: 'ATTACK', label: 'Attack' },
  { id: 'DEFEND', label: 'Defend' },
  { id: 'HOLD', label: 'Hold' },
  { id: 'LET_TEAMMATE_THROUGH', label: 'Let Team' },
  { id: 'PIT_THIS_LAP', label: 'Pit Now' },
  { id: 'PIT_NEXT_LAP', label: 'Pit Next' },
  { id: 'STAY_OUT', label: 'Stay Out' },
];

const COMPOUNDS: TireCompound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TeamPrincipalHUD: React.FC<TeamPrincipalHUDProps> = ({
  telemetry,
  radioMessages,
  trackOutline,
  team,
  drivers,
  cameraMode,
  paused,
  onCameraChange,
  onFocusDriver,
  onSetPace,
  onSetInstruction,
  onSetPitCompound,
  onTogglePause,
  onRestart,
  onExitToMenu,
}) => {
  const [activeControlDriverId, setActiveControlDriverId] = useState<string | null>(null);
  const [timingOpen, setTimingOpen] = useState(false);
  const [intelTab, setIntelTab] = useState<'RADAR' | 'STRAT' | 'RADIO' | 'PIT'>('RADAR');
  const [intelMinimized, setIntelMinimized] = useState(false);
  const [controlsMinimized, setControlsMinimized] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [dismissedRepairId, setDismissedRepairId] = useState<string | null>(null);

  const mapBounds = useMemo(() => {
    if (trackOutline.length === 0) return { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of trackOutline) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 32;
    return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
  }, [trackOutline]);

  const mapPath = useMemo(() => {
    if (trackOutline.length < 3) return '';
    const w = mapBounds.maxX - mapBounds.minX;
    const h = mapBounds.maxZ - mapBounds.minZ;
    return (
      trackOutline
        .map((p, i) => {
          const sx = ((p.x - mapBounds.minX) / w) * 180 + 10;
          const sy = ((p.z - mapBounds.minZ) / h) * 120 + 10;
          return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, [trackOutline, mapBounds]);

  if (!telemetry) return null;

  const mapCoord = (x: number, z: number) => {
    const w = mapBounds.maxX - mapBounds.minX;
    const h = mapBounds.maxZ - mapBounds.minZ;
    return {
      cx: ((x - mapBounds.minX) / w) * 180 + 10,
      cy: ((z - mapBounds.minZ) / h) * 120 + 10,
    };
  };

  const managed = telemetry.managedDrivers;
  const activeDriver =
    managed.find((d) => d.driverId === activeControlDriverId) ||
    managed.find((d) => d.driverId === telemetry.focusedDriverId) ||
    managed[0];
  const activeDriverMeta = drivers.find((d) => d.id === activeDriver?.driverId);
  const activeTeammate = managed.find((d) => d.driverId !== activeDriver?.driverId);
  const gapTeammate =
    activeDriver && activeTeammate
      ? Math.abs(activeDriver.gapSeconds - activeTeammate.gapSeconds).toFixed(1)
      : '0.0';

  const repairBanner =
    telemetry.latestRepair && telemetry.latestRepair.id !== dismissedRepairId
      ? telemetry.latestRepair
      : null;

  const lightsLit =
    telemetry.countdownState === 'LIGHTS_1'
      ? 1
      : telemetry.countdownState === 'LIGHTS_2'
      ? 2
      : telemetry.countdownState === 'LIGHTS_3'
      ? 3
      : telemetry.countdownState === 'LIGHTS_4'
      ? 4
      : telemetry.countdownState === 'LIGHTS_5'
      ? 5
      : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden text-slate-100">
      {/* Starting Lights Overlay (high center, clear of cars) */}
      {telemetry.countdownState !== 'RACING' && telemetry.countdownState !== 'FINISHED' && (
        <div className="absolute left-1/2 top-14 -translate-x-1/2 rounded-xl border border-white/15 bg-[#0B0D12]/92 px-5 py-2.5 shadow-2xl">
          <div className="mb-1.5 text-center font-display text-[11px] font-bold tracking-widest text-slate-400">
            GRID FORMATION
          </div>
          <div className="flex items-center gap-3">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className={`h-6 w-6 rounded-full border-2 ${
                  idx <= lightsLit
                    ? 'border-red-300 bg-red-600 shadow-[0_0_16px_rgba(239,68,68,0.9)]'
                    : 'border-slate-700 bg-slate-900'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Pit Stop Completed + 400-Point Damage Repair Notification */}
      {repairBanner && !hudHidden && (
        <div className="pointer-events-auto absolute left-1/2 top-3 -translate-x-1/2 rounded-lg border border-emerald-400/60 bg-[#0B0D12]/94 px-4 py-2 shadow-2xl">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 text-emerald-400 font-display text-sm font-bold">
              <Wrench className="h-3.5 w-3.5" />
              <span>PIT COMPLETED — {repairBanner.driverCode}</span>
            </div>
            <button
              onClick={() => setDismissedRepairId(repairBanner.id)}
              className="text-[11px] text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="mt-0.5 flex items-center gap-3 font-mono-tabular text-[11px] text-slate-200">
            <span>{repairBanner.compound}</span>
            <span>Before {repairBanner.damageBefore}</span>
            <span className="text-emerald-400">-{repairBanner.damageRepaired}</span>
            <span className="font-bold text-white">Now {repairBanner.damageAfter}</span>
          </div>
        </div>
      )}

      {/* TOP-LEFT CORNER: Compact Team Race Strip + Collapsible 20-Car Classification Drawer */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute left-3 top-3 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-white/10 bg-[#0B0D12]/88 px-3 py-1.5 text-xs shadow-lg">
            <span
              className="h-4 w-1.5 rounded-xs shrink-0"
              style={{ backgroundColor: team.primaryColor }}
            />
            <span className="font-display font-extrabold text-white whitespace-nowrap">
              {team.shortName}
            </span>
            <span className="font-mono-tabular text-slate-200 whitespace-nowrap">
              L{telemetry.lap}/{telemetry.totalLaps}
            </span>
            <span className="hidden sm:inline font-mono-tabular text-slate-400">
              {formatTimer(telemetry.sessionTimerSec)}
            </span>
            <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-sky-300">
              <CloudRain className="h-3 w-3" />
              {Math.round(telemetry.wetness * 100)}%
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                telemetry.flagState === 'SAFETY_CAR'
                  ? 'bg-amber-500 text-slate-950'
                  : telemetry.flagState === 'YELLOW'
                  ? 'bg-yellow-400 text-slate-950'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {telemetry.flagState === 'SAFETY_CAR' ? 'SC' : telemetry.flagState}
            </span>
            <button
              onClick={() => setTimingOpen((v) => !v)}
              className="flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/20 whitespace-nowrap"
            >
              Grid (20)
              {timingOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>

          {timingOpen && (
            <div className="w-64 max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-[#0B0D12]/92 p-2 shadow-xl text-xs">
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-400 border-b border-white/10 pb-1">
                <span>CLASSIFICATION (CLICK TO WATCH)</span>
                <span>TIRE · DMG</span>
              </div>
              <div className="space-y-0.5">
                {telemetry.leaderboard.map((row) => {
                  const tSpec = TIRE_SPECS[row.tireCompound];
                  const isFocused = telemetry.focusedDriverId === row.driverId;
                  return (
                    <button
                      key={row.driverId}
                      onClick={() => {
                        if (row.isManagedTeam) setActiveControlDriverId(row.driverId);
                        onFocusDriver(row.driverId);
                      }}
                      className={`flex w-full items-center justify-between rounded px-1.5 py-0.5 text-left transition-colors ${
                        row.isManagedTeam
                          ? 'bg-amber-500/20 font-bold text-white'
                          : isFocused
                          ? 'bg-white/15 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-4 font-mono-tabular text-[10px] text-slate-400">
                          {row.position}
                        </span>
                        <span
                          className="h-2.5 w-1 rounded-xs shrink-0"
                          style={{ backgroundColor: row.teamColor }}
                        />
                        <span className="font-mono-tabular text-[10px]">{row.code}</span>
                        {row.inPit && (
                          <span className="rounded bg-amber-500/30 px-1 text-[9px] text-amber-300">
                            PIT
                          </span>
                        )}
                        {row.pitStatusText === 'BOX THIS LAP' && !row.inPit && (
                          <span className="rounded bg-red-500/30 px-1 text-[9px] text-red-300">
                            BOX
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 font-mono-tabular text-[10px]">
                        <span className="text-slate-400">
                          {row.dnf
                            ? 'DNF'
                            : row.position === 1
                            ? 'LDR'
                            : `+${row.gapSeconds.toFixed(1)}`}
                        </span>
                        <span
                          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold text-slate-950"
                          style={{ backgroundColor: tSpec.color }}
                        >
                          {tSpec.shortLabel}
                        </span>
                        <span
                          className={`w-6 text-right ${
                            row.damage >= 600 ? 'text-red-400' : 'text-slate-400'
                          }`}
                        >
                          {Math.round(row.damage)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOP-RIGHT CORNER: Camera Switcher + Hide HUD + Pause Menu */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0D12]/88 p-1 shadow-lg">
          <Camera className="mx-1 hidden h-3.5 w-3.5 text-slate-400 md:block" />
          <div className="hidden md:flex items-center gap-0.5">
            {(['BROADCAST', 'CHASE', 'TCAM', 'COCKPIT', 'REPLAY'] as CameraMode[]).map((cam) => (
              <button
                key={cam}
                onClick={() => onCameraChange(cam)}
                className={`rounded px-2 py-1 text-[11px] font-bold whitespace-nowrap ${
                  cameraMode === cam
                    ? 'bg-[#E10600] text-white'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {cam === 'BROADCAST' ? 'TV' : cam}
              </button>
            ))}
          </div>
          <button
            onClick={() => setHudHidden(true)}
            title="Hide HUD"
            className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onTogglePause}
            className="rounded bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20 whitespace-nowrap"
          >
            <Pause className="inline h-3.5 w-3.5 mr-1" />
            Menu
          </button>
        </div>
      )}

      {hudHidden && (
        <button
          onClick={() => setHudHidden(false)}
          className="pointer-events-auto absolute right-3 top-3 flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B0D12]/90 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          <Eye className="h-3.5 w-3.5" />
          Show HUD
        </button>
      )}

      {/* BOTTOM-LEFT CORNER: Tabbed Intel Dock (Radar | Strategy | Radio | Pit Feed) */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute bottom-3 left-3 w-64 rounded-xl border border-white/10 bg-[#0B0D12]/90 p-2.5 shadow-xl">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 text-[10px] font-bold">
              {(
                [
                  { id: 'RADAR', label: 'Radar' },
                  {
                    id: 'STRAT',
                    label:
                      telemetry.strategyRecommendations.length > 0
                        ? `Strat (${telemetry.strategyRecommendations.length})`
                        : 'Strat',
                  },
                  { id: 'RADIO', label: 'Radio' },
                  { id: 'PIT', label: 'Pit' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setIntelTab(t.id);
                    setIntelMinimized(false);
                  }}
                  className={`rounded px-1.5 py-0.5 transition-colors whitespace-nowrap ${
                    intelTab === t.id && !intelMinimized
                      ? t.id === 'STRAT' && telemetry.strategyRecommendations.length > 0
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-[#E10600] text-white'
                      : 'bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setIntelMinimized((v) => !v)}
              className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              title={intelMinimized ? 'Expand' : 'Minimize'}
            >
              {intelMinimized ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {!intelMinimized && (
            <div className="mt-2">
              {intelTab === 'RADAR' && (
                <svg viewBox="0 0 200 140" className="h-28 w-full">
                  <path
                    d={mapPath}
                    fill="none"
                    stroke="#334155"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />
                  <path
                    d={mapPath}
                    fill="none"
                    stroke="#94A3B8"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  {telemetry.allCarMapPositions.map((c) => {
                    const pt = mapCoord(c.x, c.z);
                    return (
                      <g
                        key={c.driverId}
                        className="cursor-pointer"
                        onClick={() => {
                          if (c.isManaged) setActiveControlDriverId(c.driverId);
                          onFocusDriver(c.driverId);
                        }}
                      >
                        <circle
                          cx={pt.cx}
                          cy={pt.cy}
                          r={c.isManaged ? 4.5 : 2.8}
                          fill={c.color}
                          stroke={c.driverId === telemetry.focusedDriverId ? '#FFFFFF' : '#0B0D12'}
                          strokeWidth={c.driverId === telemetry.focusedDriverId ? 1.8 : 0.8}
                        />
                        {c.isManaged && (
                          <text
                            x={pt.cx + 6}
                            y={pt.cy + 3}
                            fontSize="7"
                            fontWeight="bold"
                            fill="#FACC15"
                          >
                            {c.code}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}

              {intelTab === 'STRAT' && (
                <div className="max-h-32 space-y-1.5 overflow-y-auto text-[11px]">
                  <div className="flex items-center gap-1 font-bold text-amber-400">
                    <Lightbulb className="h-3 w-3" />
                    <span>STRATEGY ASSISTANT</span>
                  </div>
                  {telemetry.strategyRecommendations.length === 0 ? (
                    <div className="text-slate-400">No urgent alerts. Tires &amp; gaps nominal.</div>
                  ) : (
                    telemetry.strategyRecommendations.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded border border-amber-400/30 bg-amber-500/10 p-1.5"
                      >
                        <div className="font-bold text-amber-200">{rec.title}</div>
                        <div className="text-[10px] text-slate-300">{rec.detail}</div>
                        <button
                          onClick={() => {
                            if (rec.suggestedCompound) {
                              onSetPitCompound(rec.driverId, rec.suggestedCompound);
                            }
                            if (rec.suggestedAction === 'TEAM_ORDERS') {
                              onSetInstruction(rec.driverId, 'LET_TEAMMATE_THROUGH');
                            } else {
                              onSetInstruction(rec.driverId, 'PIT_THIS_LAP');
                            }
                          }}
                          className="mt-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-amber-300"
                        >
                          Execute Call
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {intelTab === 'RADIO' && (
                <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
                  <div className="flex items-center gap-1 font-bold text-sky-400">
                    <Radio className="h-3 w-3" />
                    <span>TEAM RADIO</span>
                  </div>
                  {radioMessages.length === 0 ? (
                    <div className="text-slate-400">Radio channels clear.</div>
                  ) : (
                    radioMessages.slice(-5).map((m) => (
                      <div key={m.id} className="text-slate-200 leading-snug">
                        <span className="font-bold text-slate-400">{m.sender}: </span>
                        {m.text}
                      </div>
                    ))
                  )}
                </div>
              )}

              {intelTab === 'PIT' && (
                <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
                  <div className="font-bold text-amber-400">LIVE PIT FEED</div>
                  {telemetry.pitFeed.length === 0 ? (
                    <div className="text-slate-400">All cars on opening stint.</div>
                  ) : (
                    telemetry.pitFeed.slice(0, 6).map((ev) => (
                      <div
                        key={ev.id}
                        className={
                          ev.type === 'BOX'
                            ? 'text-amber-300 font-semibold'
                            : ev.type === 'COMPLETE'
                            ? 'text-emerald-300'
                            : ev.type === 'RETIRE'
                            ? 'text-red-400 font-bold'
                            : 'text-slate-300'
                        }
                      >
                        {ev.message}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* BOTTOM-RIGHT CORNER: Compact Pit Wall Command Dock (Both Drivers Always Visible + Active Controls) */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute bottom-3 right-3 w-[368px] max-w-[94vw] rounded-xl border border-white/15 bg-[#0B0D12]/92 p-2.5 shadow-2xl">
          {/* Header + Minimize */}
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-amber-400">
              PIT WALL COMMANDS
            </span>
            <button
              onClick={() => setControlsMinimized((v) => !v)}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
            >
              {controlsMinimized ? 'Expand' : 'Compact'}
              {controlsMinimized ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          </div>

          {/* Both Managed Drivers Quick Selector Strip */}
          <div className="grid grid-cols-2 gap-1.5">
            {managed.map((drv) => {
              const tSpec = TIRE_SPECS[drv.tireCompound];
              const isSelected = activeDriver?.driverId === drv.driverId;
              const isWatching = telemetry.focusedDriverId === drv.driverId;
              return (
                <div
                  key={drv.driverId}
                  onClick={() => setActiveControlDriverId(drv.driverId)}
                  className={`cursor-pointer rounded-lg border p-1.5 transition-colors ${
                    drv.dnf
                      ? 'border-red-600/50 bg-red-950/20 opacity-75'
                      : isSelected
                      ? 'border-white bg-white/10'
                      : 'border-white/10 bg-[#11151E] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 truncate">
                      <span className="font-mono-tabular text-xs font-extrabold text-amber-400">
                        P{drv.position}
                      </span>
                      <span className="font-display text-xs font-bold text-white truncate">
                        {drv.code}
                      </span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveControlDriverId(drv.driverId);
                        onFocusDriver(drv.driverId);
                      }}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                        isWatching
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                      title="Watch driver camera"
                    >
                      <Eye className="inline h-2.5 w-2.5 mr-0.5" />
                      Cam
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono-tabular text-[10px]">
                    <span className="font-bold" style={{ color: tSpec.color }}>
                      {tSpec.shortLabel} {Math.max(0, Math.round(100 - drv.tireWear))}%
                    </span>
                    <span
                      className={
                        drv.damage >= 600
                          ? 'text-red-400 font-bold'
                          : drv.damage >= 350
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }
                    >
                      {drv.dnf ? 'DNF' : `DMG ${Math.round(drv.damage)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Driver Telemetry & Full Commands */}
          {!controlsMinimized && activeDriver && (
            <div className="mt-2 border-t border-white/10 pt-2 space-y-2 text-[10px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <DriverPortrait
                    name={activeDriver.name}
                    number={activeDriver.number}
                    teamColor={team.primaryColor}
                    accentColor={team.accentColor}
                    helmetColor={activeDriverMeta?.helmetColor || '#FACC15'}
                    visorColor={activeDriverMeta?.visorColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold text-white truncate">
                      {activeDriver.name}
                    </div>
                    <div className="font-mono-tabular text-[10px] text-slate-400 truncate">
                      {activeDriver.speedKmh} km/h · Fuel {activeDriver.fuelKg.toFixed(0)}kg · Gap{' '}
                      {gapTeammate}s
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-tabular text-[10px] text-slate-400 shrink-0">
                  <div>
                    PIT W{activeDriver.pitWindow[0]}-{activeDriver.pitWindow[1]}
                  </div>
                  <div className="text-slate-300">{activeDriver.pitStatusText}</div>
                </div>
              </div>

              {!activeDriver.dnf ? (
                <>
                  {/* Racing Pace */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="w-10 font-bold text-slate-400">PACE</span>
                    {PACE_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onSetPace(activeDriver.driverId, p.id)}
                        className={`rounded px-1.5 py-0.5 font-bold transition-all ${
                          activeDriver.paceCommand === p.id
                            ? `${p.color} ring-1 ring-white`
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Next Tire Compound */}
                  <div className="flex items-center gap-1.5">
                    <span className="w-10 font-bold text-slate-400">TIRE</span>
                    {COMPOUNDS.map((c) => {
                      const sp = TIRE_SPECS[c];
                      const active = activeDriver.pendingPitCompound === c;
                      return (
                        <button
                          key={c}
                          onClick={() => onSetPitCompound(activeDriver.driverId, c)}
                          className={`h-5 w-6 rounded font-mono-tabular text-[10px] font-bold ${
                            active ? 'ring-2 ring-white scale-105' : 'opacity-65 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: sp.color, color: '#0B0D12' }}
                          title={`Next pit compound: ${sp.label}`}
                        >
                          {sp.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* Driver Instructions */}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="w-10 font-bold text-slate-400">ORDER</span>
                    {INSTR_OPTIONS.map((ins) => (
                      <button
                        key={ins.id}
                        onClick={() => onSetInstruction(activeDriver.driverId, ins.id)}
                        className={`rounded px-1.5 py-0.5 font-semibold transition-colors ${
                          activeDriver.instruction === ins.id
                            ? ins.id === 'PIT_THIS_LAP' || ins.id === 'PIT_NEXT_LAP'
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'bg-[#E10600] text-white font-bold'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {ins.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded bg-red-950/40 p-2 text-center font-bold text-red-400">
                  CAR RETIRED — {activeDriver.dnfReason}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Double DNF Retirement Modal */}
      {managed.length > 0 && managed.every((d) => d.dnf) && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6">
          <div className="w-full max-w-md rounded-2xl border-2 border-red-600 bg-[#11151E] p-7 text-center shadow-2xl">
            <AlertTriangle className="mx-auto mb-3 h-12 w-12 text-red-500" />
            <div className="font-display text-4xl font-extrabold text-red-500">DOUBLE DNF</div>
            <div className="mt-1 text-sm font-bold text-white">
              BOTH TEAM CARS RETIRED — CRITICAL DAMAGE
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Both {team.name} cars reached 1000 / 1000 critical chassis damage.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                onClick={onRestart}
                className="flex items-center gap-2 rounded-lg bg-[#E10600] px-5 py-2.5 text-xs font-bold text-white hover:bg-red-600"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Grand Prix
              </button>
              <button
                onClick={onExitToMenu}
                className="rounded-lg border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Return to Paddock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#11151E] p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Pit Wall Paused</h2>
            <p className="mt-1 text-xs text-slate-400">
              Command both drivers from the compact bottom-right Pit Wall dock.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={onTogglePause}
                className="w-full rounded-lg bg-[#E10600] py-2.5 text-sm font-bold text-white hover:bg-red-600"
              >
                Resume Race Management
              </button>
              <button
                onClick={onRestart}
                className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Restart Grand Prix
              </button>
              <button
                onClick={onExitToMenu}
                className="w-full rounded-lg border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Exit to Paddock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
