import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flag,
  Pause,
  Radio,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { TIRE_SPECS } from '../data/racingData';
import {
  AutoBrakeLevel,
  CameraMode,
  FuelMode,
  GameSettings,
  RaceTelemetry,
  RadioMessage,
  TireCompound,
} from '../types/racing';

interface BroadcastHUDProps {
  telemetry: RaceTelemetry | null;
  radioMessages: RadioMessage[];
  trackOutline: Array<{ x: number; z: number }>;
  cameraMode: CameraMode;
  settings: GameSettings;
  splitScreen: boolean;
  isReplayMode: boolean;
  paused: boolean;
  onCameraChange: (mode: CameraMode) => void;
  onPitCompoundChange: (compound: TireCompound) => void;
  onFuelModeChange: (mode: FuelMode) => void;
  onAutoBrakeChange: (level: AutoBrakeLevel) => void;
  onRequestPit: () => void;
  onAskStrategy: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onExitToMenu: () => void;
}

function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--.---';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function formatSectorTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--.--';
  return (ms / 1000).toFixed(2);
}

const CAMERA_OPTIONS: Array<{ id: CameraMode; label: string }> = [
  { id: 'COCKPIT', label: 'Cockpit' },
  { id: 'TCAM', label: 'T-Cam' },
  { id: 'CHASE', label: 'Chase' },
  { id: 'NOSE', label: 'Nose' },
  { id: 'SIDE', label: 'Side' },
  { id: 'BROADCAST', label: 'TV' },
  { id: 'REPLAY', label: 'Replay' },
];

const COMPOUNDS: TireCompound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];

export const BroadcastHUD: React.FC<BroadcastHUDProps> = ({
  telemetry,
  radioMessages,
  trackOutline,
  cameraMode,
  settings,
  splitScreen,
  isReplayMode,
  paused,
  onCameraChange,
  onPitCompoundChange,
  onFuelModeChange,
  onAutoBrakeChange,
  onRequestPit,
  onAskStrategy,
  onTogglePause,
  onRestart,
  onExitToMenu,
}) => {
  const [hudHidden, setHudHidden] = useState(false);
  const [nextCompound, setNextCompound] = useState<TireCompound>('MEDIUM');
  const [timingOpen, setTimingOpen] = useState(false);
  const [strategyCornerOpen, setStrategyCornerOpen] = useState(true);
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
          const sx = ((p.x - mapBounds.minX) / w) * 120 + 10;
          const sy = ((p.z - mapBounds.minZ) / h) * 100 + 10;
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
      cx: ((x - mapBounds.minX) / w) * 120 + 10,
      cy: ((z - mapBounds.minZ) / h) * 100 + 10,
    };
  };

  const pMap = mapCoord(telemetry.playerMapPos.x, telemetry.playerMapPos.z);

  const dmgColor =
    telemetry.damage >= 800
      ? 'bg-red-600'
      : telemetry.damage >= 600
      ? 'bg-orange-500'
      : telemetry.damage >= 400
      ? 'bg-amber-500'
      : telemetry.damage >= 200
      ? 'bg-yellow-400'
      : 'bg-emerald-500';

  const dmgTextColor =
    telemetry.damage >= 800
      ? 'text-red-400'
      : telemetry.damage >= 600
      ? 'text-orange-400'
      : telemetry.damage >= 400
      ? 'text-amber-400'
      : 'text-slate-200';

  const rpmRatio = Math.min(1, telemetry.rpm / telemetry.maxRpm);
  const tireSpec = TIRE_SPECS[telemetry.tireCompound];
  const visibleBoard = telemetry.leaderboard.slice(0, 10);

  const flagBannerStyle =
    telemetry.flagState === 'SAFETY_CAR'
      ? 'bg-amber-500 text-slate-950'
      : telemetry.flagState === 'YELLOW'
      ? 'bg-yellow-400 text-slate-950'
      : telemetry.flagState === 'CHECKERED'
      ? 'bg-white text-slate-950'
      : 'bg-[#11151E] text-emerald-400 border border-white/10';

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

  const repairBanner =
    telemetry.latestRepair && telemetry.latestRepair.id !== dismissedRepairId
      ? telemetry.latestRepair
      : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden text-slate-100">
      {/* Pit Stop Completed + 400-Point Repair Notification (compact top-center) */}
      {repairBanner && !hudHidden && (
        <div className="pointer-events-auto absolute left-1/2 top-3 -translate-x-1/2 rounded-lg border border-emerald-400/60 bg-[#0B0D12]/92 px-4 py-2 shadow-xl">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 font-display text-sm font-bold text-emerald-400">
              <Wrench className="h-3.5 w-3.5" />
              <span>PIT STOP COMPLETED</span>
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

      {/* Starting Lights Sequence Overlay (high center, clear of road view) */}
      {telemetry.countdownState !== 'RACING' && telemetry.countdownState !== 'FINISHED' && !isReplayMode && (
        <div className="absolute left-1/2 top-14 -translate-x-1/2 rounded-xl border border-white/15 bg-[#0B0D12]/92 px-5 py-3 shadow-2xl">
          <div className="mb-1.5 text-center font-display text-[11px] font-bold tracking-widest text-slate-400">
            STANDING START
          </div>
          <div className="flex items-center gap-3">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className={`h-6 w-6 rounded-full border-2 transition-colors ${
                  idx <= lightsLit
                    ? 'border-red-300 bg-red-600 shadow-[0_0_16px_rgba(239,68,68,0.9)]'
                    : 'border-slate-700 bg-slate-900'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Cockpit Virtual Mirror Strip (compact, high) */}
      {cameraMode === 'COCKPIT' && !hudHidden && !telemetry.dnf && (
        <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/15 bg-[#0B0D12]/88 px-3 py-1 text-[11px]">
          <span className="font-display font-bold text-slate-400">MIRROR</span>
          <span className="text-slate-600">|</span>
          <span className="font-mono-tabular text-slate-200">
            {telemetry.position > 1 ? `Ahead P${telemetry.position - 1}` : 'Clear Ahead'}
          </span>
          <span className="text-slate-600">·</span>
          <span className="font-mono-tabular text-amber-400">
            {telemetry.position < telemetry.totalCars
              ? `Behind P${telemetry.position + 1} (+${Math.max(
                  0.1,
                  (telemetry.leaderboard[telemetry.position]?.gapSeconds || 0.8) -
                    (telemetry.leaderboard[telemetry.position - 1]?.gapSeconds || 0),
                ).toFixed(2)}s)`
              : 'Tail'}
          </span>
        </div>
      )}

      {/* TOP-LEFT CORNER: Session, Position, Lap, Timing, Flag + Collapsible Timing Tower */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute left-3 top-3 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-white/10 bg-[#0B0D12]/88 px-3 py-1.5 shadow-lg text-xs">
            <span className="font-display font-bold tracking-wider text-[#E10600]">
              {telemetry.session}
            </span>
            <span className="font-mono-tabular font-bold">
              P{telemetry.position}
              <span className="text-[11px] font-normal text-slate-400">/{telemetry.totalCars}</span>
            </span>
            <span className="font-mono-tabular text-slate-300">
              L{telemetry.lap}/{telemetry.totalLaps}
            </span>
            <span className="hidden sm:inline font-mono-tabular text-white">
              {formatLapTime(telemetry.currentLapMs)}
            </span>
            <span className="hidden md:inline font-mono-tabular text-purple-400">
              B {formatLapTime(telemetry.bestLapMs)}
            </span>
            <div className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${flagBannerStyle}`}>
              <Flag className="h-3 w-3" />
              <span className="whitespace-nowrap">
                {telemetry.flagState === 'SAFETY_CAR' ? 'SC' : telemetry.flagState}
              </span>
            </div>
            {!splitScreen && (
              <button
                onClick={() => setTimingOpen((v) => !v)}
                className="flex items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-white/20 whitespace-nowrap"
              >
                Timing
                {timingOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            )}
          </div>

          {timingOpen && !splitScreen && (
            <div className="w-52 rounded-lg border border-white/10 bg-[#0B0D12]/90 p-2 text-xs shadow-xl">
              <div className="mb-1 flex items-center justify-between text-[10px] font-mono-tabular text-slate-400 border-b border-white/10 pb-1">
                <span>S1 {formatSectorTime(telemetry.sectorsMs[0])}</span>
                <span>S2 {formatSectorTime(telemetry.sectorsMs[1])}</span>
                <span>S3 {formatSectorTime(telemetry.sectorsMs[2])}</span>
              </div>
              <div className="space-y-0.5">
                {visibleBoard.map((row) => {
                  const tSpec = TIRE_SPECS[row.tireCompound];
                  return (
                    <div
                      key={row.driverId}
                      className={`flex items-center justify-between rounded px-1.5 py-0.5 ${
                        row.isPlayer ? 'bg-[#E10600]/25 font-bold text-white' : 'text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-4 text-right font-mono-tabular text-[10px] text-slate-400">
                          {row.position}
                        </span>
                        <span
                          className="h-2.5 w-1 rounded-xs"
                          style={{ backgroundColor: row.teamColor }}
                        />
                        <span className="font-mono-tabular text-[10px]">{row.code}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono-tabular text-[10px]">
                        {row.dnf ? (
                          <span className="text-red-400">DNF</span>
                        ) : row.inPit ? (
                          <span className="text-amber-400">PIT</span>
                        ) : row.pitStatusText === 'BOX THIS LAP' ? (
                          <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                            BOX
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            {row.position === 1 ? 'LDR' : `+${row.gapSeconds.toFixed(1)}`}
                          </span>
                        )}
                        <span
                          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold text-slate-950"
                          style={{ backgroundColor: tSpec.color }}
                        >
                          {tSpec.shortLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {telemetry.pitFeed.length > 0 && (
                <div className="mt-1.5 border-t border-white/10 pt-1 space-y-0.5">
                  {telemetry.pitFeed.slice(0, 2).map((ev) => (
                    <div
                      key={ev.id}
                      className={`truncate font-mono-tabular text-[10px] ${
                        ev.type === 'BOX'
                          ? 'text-amber-300'
                          : ev.type === 'COMPLETE'
                          ? 'text-emerald-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {ev.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOP-RIGHT CORNER: Compact Camera Bar + Hide HUD + Menu */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0D12]/88 p-1 shadow-lg">
          <Camera className="mx-1 hidden h-3.5 w-3.5 text-slate-400 lg:block" />
          <div className="hidden lg:flex items-center gap-0.5">
            {CAMERA_OPTIONS.map((cam) => (
              <button
                key={cam.id}
                onClick={() => onCameraChange(cam.id)}
                className={`whitespace-nowrap rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                  cameraMode === cam.id
                    ? 'bg-[#E10600] text-white'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {cam.label}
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
            title="Pause Race"
            className="rounded bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20 whitespace-nowrap"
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

      {/* BOTTOM-LEFT CORNER: Compact Radio, Track Radar, Next Pit Compound & Fuel */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute bottom-3 left-3 w-64 rounded-xl border border-white/10 bg-[#0B0D12]/88 p-2.5 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-400">
              <Radio className="h-3.5 w-3.5" />
              <span>PIT &amp; RADIO</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={onRequestPit}
                className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/30 whitespace-nowrap"
              >
                Box
              </button>
              <button
                onClick={onAskStrategy}
                className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-white/20 whitespace-nowrap"
              >
                Strat
              </button>
              <button
                onClick={() => setStrategyCornerOpen((v) => !v)}
                className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
                title={strategyCornerOpen ? 'Minimize' : 'Expand'}
              >
                {strategyCornerOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {strategyCornerOpen && (
            <>
              <div className="mt-1.5 max-h-10 overflow-y-auto text-[11px] leading-tight">
                {radioMessages.length === 0 ? (
                  <div className="text-slate-400">Engineer listening on channel 1.</div>
                ) : (
                  radioMessages.slice(-1).map((m) => (
                    <div
                      key={m.id}
                      className={
                        m.priority === 'ALERT'
                          ? 'text-amber-300 font-medium'
                          : m.priority === 'WARN'
                          ? 'text-yellow-300'
                          : 'text-slate-200'
                      }
                    >
                      <span className="text-[10px] font-bold text-slate-400">{m.sender}: </span>
                      {m.text}
                    </div>
                  ))
                )}
              </div>

              <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-2">
                <svg viewBox="0 0 140 120" className="h-14 w-16 shrink-0">
                  <path d={mapPath} fill="none" stroke="#334155" strokeWidth="6" strokeLinejoin="round" />
                  <path d={mapPath} fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinejoin="round" />
                  {telemetry.allCarMapPositions
                    .filter((car) => !car.isPlayer)
                    .map((ai, i) => {
                      const c = mapCoord(ai.x, ai.z);
                      return (
                        <circle
                          key={ai.driverId || i}
                          cx={c.cx}
                          cy={c.cy}
                          r={ai.isPlayer2 ? 3.5 : 2.3}
                          fill={ai.isPlayer2 ? '#38BDF8' : ai.color}
                        />
                      );
                    })}
                  <circle
                    cx={pMap.cx}
                    cy={pMap.cy}
                    r="4.2"
                    fill="#E10600"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                </svg>

                <div className="flex-1 space-y-1 text-[10px]">
                  <div className="flex gap-1">
                    {COMPOUNDS.map((c) => {
                      const sp = TIRE_SPECS[c];
                      const active = nextCompound === c;
                      return (
                        <button
                          key={c}
                          onClick={() => {
                            setNextCompound(c);
                            onPitCompoundChange(c);
                          }}
                          className={`h-5 w-5 rounded font-mono-tabular text-[10px] font-bold transition-transform ${
                            active ? 'scale-105 ring-2 ring-white' : 'opacity-65 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: sp.color, color: '#0B0D12' }}
                          title={`Set next pit tire: ${sp.label}`}
                        >
                          {sp.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-1">
                    {(['LEAN', 'STANDARD', 'RICH'] as FuelMode[]).map((fm) => (
                      <button
                        key={fm}
                        onClick={() => onFuelModeChange(fm)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          telemetry.fuelMode === fm
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {fm === 'STANDARD' ? 'STD' : fm}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* BOTTOM-RIGHT CORNER: Compact Telemetry Cluster */}
      {!hudHidden && (
        <div className="pointer-events-auto absolute bottom-3 right-3 w-64 rounded-xl border border-white/10 bg-[#0B0D12]/90 p-2.5 shadow-xl">
          <div className="mb-1.5 flex h-2 w-full overflow-hidden rounded bg-slate-800">
            <div
              className={`h-full transition-all duration-75 ${
                rpmRatio > 0.88 ? 'bg-red-500' : rpmRatio > 0.68 ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.round(rpmRatio * 100)}%` }}
            />
          </div>

          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <div className="font-mono-tabular text-2xl font-extrabold leading-none text-white">
                {telemetry.speedKmh}
              </div>
              <div className="text-[10px] font-semibold text-slate-400">
                KM/H · {telemetry.rpm}
              </div>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-900 font-mono-tabular text-xl font-black text-amber-400">
              {telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : telemetry.gear}
            </div>

            <div className="flex flex-col items-end gap-1">
              <button
                onClick={() => {
                  const order: AutoBrakeLevel[] = ['OFF', 'LOW', 'MEDIUM', 'HIGH'];
                  const next = order[(order.indexOf(settings.autoBrake) + 1) % order.length];
                  onAutoBrakeChange(next);
                }}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                  telemetry.autoBrakeLevel === 'OFF'
                    ? 'bg-slate-800 text-slate-400'
                    : telemetry.autoBrakeActive
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-sky-500/25 text-sky-300'
                }`}
                title="Click to cycle Autobrake Level"
              >
                AUTO BRAKE: {telemetry.autoBrakeLevel === 'OFF' ? 'OFF' : `ON (${telemetry.autoBrakeLevel})`}
              </button>
              <div
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${
                  telemetry.drsOpen
                    ? 'bg-emerald-500 text-slate-950'
                    : telemetry.drsAvailable
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'bg-slate-800 text-slate-500'
                }`}
              >
                DRS {telemetry.drsOpen ? 'OPEN' : telemetry.drsAvailable ? 'READY' : 'LOCK'}
              </div>
            </div>
          </div>

          {/* 0 - 1000 Damage Meter */}
          <div className="mb-1.5 rounded bg-slate-900/90 px-2 py-1.5">
            <div className="mb-1 flex items-center justify-between text-[10px]">
              <span className="font-semibold text-slate-300">DAMAGE</span>
              <span className={`font-mono-tabular font-bold ${dmgTextColor}`}>
                {Math.round(telemetry.damage)}/1000 · {telemetry.damageSeverity}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded bg-slate-800">
              <div
                className={`h-full transition-all duration-150 ${dmgColor}`}
                style={{ width: `${Math.min(100, telemetry.damage / 10)}%` }}
              />
            </div>
          </div>

          {/* Tire & Fuel Compact Row */}
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
            <div className="flex items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                style={{ backgroundColor: tireSpec.color }}
              >
                {tireSpec.shortLabel}
              </span>
              <span className="font-bold text-white">
                {Math.max(0, Math.round(100 - telemetry.tireWear))}%
              </span>
              <span className="text-slate-400">{telemetry.tireTemp}°C</span>
            </div>
            <div className="text-slate-300">
              {telemetry.fuelKg.toFixed(1)}kg · W{telemetry.recommendedPitWindow[0]}-
              {telemetry.recommendedPitWindow[1]}
            </div>
          </div>
        </div>
      )}

      {/* Split-Screen Player 2 Telemetry Strip */}
      {splitScreen && telemetry.p2Telemetry && !hudHidden && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-sky-400/30 bg-[#0B0D12]/92 px-3 py-1 text-[11px]">
          <span className="font-bold text-sky-400">P2</span>
          <span className="font-mono-tabular font-bold">P{telemetry.p2Telemetry.position}</span>
          <span className="font-mono-tabular">{telemetry.p2Telemetry.speedKmh} KM/H</span>
          <span className="font-mono-tabular text-amber-400">G{telemetry.p2Telemetry.gear}</span>
          <span className="font-mono-tabular text-slate-300">
            DMG {Math.round(telemetry.p2Telemetry.damage)}
          </span>
        </div>
      )}

      {/* Pit Lane & Pit Stop Live Overlay */}
      {(telemetry.inPitLane || telemetry.inPitBox) && !telemetry.dnf && (
        <div className="pointer-events-auto absolute left-1/2 top-14 -translate-x-1/2 rounded-xl border border-amber-400/50 bg-[#0B0D12]/94 px-5 py-3 text-center shadow-2xl">
          <div className="flex items-center justify-center gap-2 text-amber-400">
            <Wrench className="h-4 w-4" />
            <span className="font-display text-sm font-bold tracking-wider">
              {telemetry.inPitBox
                ? 'PIT CREW SERVICING CAR'
                : `PIT LANE — LIMIT ${telemetry.pitSpeedLimitKmh} KM/H`}
            </span>
          </div>
          {telemetry.inPitBox ? (
            <div className="mt-1.5 w-56">
              <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                <span>Fitting {nextCompound}</span>
                <span className="font-mono-tabular">{Math.round(telemetry.pitProgress * 100)}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all duration-75"
                  style={{ width: `${Math.round(telemetry.pitProgress * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-1 text-[11px] text-slate-300">
              Stop in your team&apos;s highlighted pit box ahead.
            </div>
          )}
        </div>
      )}

      {/* MASSIVE DNF CRITICAL DAMAGE RETIREMENT SCREEN */}
      {telemetry.dnf && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6">
          <div className="w-full max-w-lg rounded-2xl border-2 border-red-600 bg-[#11151E] p-8 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-600/20 text-red-500">
              <AlertTriangle className="h-10 w-10" />
            </div>
            <div className="font-display text-6xl font-extrabold tracking-tight text-red-500">
              DNF
            </div>
            <div className="mt-1 font-display text-xl font-bold tracking-wider text-white">
              RACE RETIRED — {telemetry.dnfReason}
            </div>
            <p className="mt-3 text-sm text-slate-300">
              Chassis structural damage reached 1000 / 1000. Race control has retired your car from the session.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-3 rounded-lg bg-[#0B0D12] p-4 text-xs">
              <div>
                <div className="text-slate-400">DAMAGE</div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-red-400">1000 / 1000</div>
              </div>
              <div>
                <div className="text-slate-400">LAPS COMPLETED</div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-white">{telemetry.lap}</div>
              </div>
              <div>
                <div className="text-slate-400">BEST LAP</div>
                <div className="mt-1 font-mono-tabular text-base font-bold text-purple-400">
                  {formatLapTime(telemetry.bestLapMs)}
                </div>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={onRestart}
                className="flex items-center gap-2 rounded-lg bg-[#E10600] px-6 py-3 text-sm font-bold text-white hover:bg-red-600"
              >
                <RotateCcw className="h-4 w-4" />
                Restart Race
              </button>
              <button
                onClick={onExitToMenu}
                className="rounded-lg border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10"
              >
                Return to Paddock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Menu Modal */}
      {paused && !telemetry.dnf && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#11151E] p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">
              Session Paused
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Controls: W/S or Up/Down throttle &amp; brake · A/D or Left/Right steer · Q/E shift gears · Space DRS · C camera
            </p>

            <div className="mt-5 space-y-4 text-xs">
              <div>
                <div className="mb-1.5 font-semibold text-slate-300">Autobrake Assist</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['OFF', 'LOW', 'MEDIUM', 'HIGH'] as AutoBrakeLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => onAutoBrakeChange(lvl)}
                      className={`rounded py-1.5 font-bold ${
                        settings.autoBrake === lvl
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-slate-300">Camera Angle</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      onClick={() => onCameraChange(cam.id)}
                      className={`rounded py-1.5 font-semibold ${
                        cameraMode === cam.id
                          ? 'bg-[#E10600] text-white'
                          : 'bg-white/10 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2">
              <button
                onClick={onTogglePause}
                className="w-full rounded-lg bg-[#E10600] py-2.5 text-sm font-bold text-white hover:bg-red-600"
              >
                Resume Driving
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onRestart}
                  className="rounded-lg border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  Restart Session
                </button>
                <button
                  onClick={onExitToMenu}
                  className="rounded-lg border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  Exit to Paddock
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
