import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Flag,
  Play,
  Settings,
  Sliders,
  Trophy,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { BroadcastHUD } from './components/BroadcastHUD';
import { CareerScreen } from './components/CareerScreen';
import { CarShowroom3D } from './components/CarShowroom3D';
import { DriverPortrait } from './components/DriverPortrait';
import { GarageScreen } from './components/GarageScreen';
import { PodiumScreen } from './components/PodiumScreen';
import { RosterEditorModal } from './components/RosterEditorModal';
import { SettingsModal } from './components/SettingsModal';
import { TeamPrincipalHUD } from './components/TeamPrincipalHUD';
import { WeekendPrepModal } from './components/WeekendPrepModal';
import {
  CIRCUITS,
  DEFAULT_DRIVERS,
  DEFAULT_SETTINGS,
  DEFAULT_STRATEGY,
  DEFAULT_TEAMS,
  DEFAULT_TUNING,
  DEFAULT_UPGRADES,
  POINTS_TABLE,
} from './data/racingData';
import { RaceEngine } from './engine/RaceEngine';
import {
  AutoBrakeLevel,
  CameraMode,
  CareerState,
  CircuitDefinition,
  Driver,
  DriverInstruction,
  FuelMode,
  GameMode,
  GameSettings,
  LeaderboardEntry,
  PaceCommand,
  RaceStrategy,
  RaceTelemetry,
  RadioMessage,
  Team,
  TireCompound,
  WeatherType,
  WeekendSession,
} from './types/racing';

const STORAGE_CAREER_KEY = 'apexgp_career_v1';
const STORAGE_SETTINGS_KEY = 'apexgp_settings_v1';
const STORAGE_TEAMS_KEY = 'apexgp_teams_v1';
const STORAGE_DRIVERS_KEY = 'apexgp_drivers_v1';

const INITIAL_CAREER: CareerState = {
  active: false,
  mode: 'DRIVER',
  selectedDriverId: DEFAULT_DRIVERS[0].id,
  driverName: DEFAULT_DRIVERS[0].name,
  driverCode: DEFAULT_DRIVERS[0].code,
  driverNumber: DEFAULT_DRIVERS[0].number,
  helmetColor: DEFAULT_DRIVERS[0].helmetColor,
  liveryAccent: DEFAULT_TEAMS[0].accentColor,
  teamId: DEFAULT_TEAMS[0].id,
  season: 1,
  round: 0,
  reputation: 45,
  credits: 1500,
  championshipsWon: 0,
  constructorsTitlesWon: 0,
  wins: 0,
  podiums: 0,
  poles: 0,
  fastestLaps: 0,
  racesCompleted: 0,
  driverPoints: {},
  constructorPoints: {},
  upgrades: DEFAULT_UPGRADES,
  tuning: DEFAULT_TUNING,
  history: [],
  achievements: [],
  pendingOffers: [],
  seasonObjective: 'Compete for Grand Prix Wins',
};

type ActiveView = 'MENU' | 'WEEKEND' | 'CAREER' | 'GARAGE' | 'RACING' | 'PODIUM';

interface ActiveRaceConfig {
  gameMode: GameMode;
  circuit: CircuitDefinition;
  session: WeekendSession;
  weather: WeatherType;
  gridPos: number;
  splitScreen: boolean;
  playerTeamId: string;
  selectedDriverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  helmetColor: string;
  accentColor: string;
}

export default function App() {
  const [teams, setTeams] = useState<Team[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TEAMS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 10) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_TEAMS;
  });

  const [drivers, setDrivers] = useState<Driver[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DRIVERS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 20) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_DRIVERS;
  });

  const [career, setCareer] = useState<CareerState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CAREER_KEY);
      if (saved) return { ...INITIAL_CAREER, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return INITIAL_CAREER;
  });

  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [quickMode, setQuickMode] = useState<GameMode>(career.mode || 'DRIVER');
  const [strategy, setStrategy] = useState<RaceStrategy>(DEFAULT_STRATEGY);
  const [secondDriverStrategy, setSecondDriverStrategy] = useState<RaceStrategy>({
    ...DEFAULT_STRATEGY,
    startingCompound: 'MEDIUM',
    pitLap: 4,
    alternativeCompound: 'HARD',
  });
  const [view, setView] = useState<ActiveView>('MENU');
  const [showSettings, setShowSettings] = useState(false);
  const [showRosterEditor, setShowRosterEditor] = useState(false);
  const [isCareerWeekend, setIsCareerWeekend] = useState(false);

  const [selectedCircuit, setSelectedCircuit] = useState<CircuitDefinition>(CIRCUITS[0]);
  const [activeRaceConfig, setActiveRaceConfig] = useState<ActiveRaceConfig | null>(null);

  // Live Race Engine refs & state
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const [telemetry, setTelemetry] = useState<RaceTelemetry | null>(null);
  const [radioMessages, setRadioMessages] = useState<RadioMessage[]>([]);
  const [trackOutline, setTrackOutline] = useState<Array<{ x: number; z: number }>>([]);
  const [cameraMode, setCameraMode] = useState<CameraMode>(settings.cameraMode);
  const [paused, setPaused] = useState(false);
  const [isReplayMode, setIsReplayMode] = useState(false);
  const [raceRunNonce, setRaceRunNonce] = useState(0);

  // Podium results state
  const [podiumData, setPodiumData] = useState<{
    results: LeaderboardEntry[];
    fastestLapDriverId: string | null;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CAREER_KEY, JSON.stringify(career));
    } catch {
      // ignore
    }
  }, [career]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TEAMS_KEY, JSON.stringify(teams));
    } catch {
      // ignore
    }
  }, [teams]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRIVERS_KEY, JSON.stringify(drivers));
    } catch {
      // ignore
    }
  }, [drivers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  const activeTeam = teams.find((t) => t.id === career.teamId) || teams[0];
  const activeRealDriver =
    drivers.find((d) => d.id === career.selectedDriverId) || null;
  const activeTeamDrivers = drivers.filter((d) => d.teamId === activeTeam.id);

  const selectQuickRealDriver = (driverId: string) => {
    const d = drivers.find((dr) => dr.id === driverId);
    if (!d) return;
    const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
    setCareer((prev) => ({
      ...prev,
      selectedDriverId: d.id,
      driverName: d.name,
      driverCode: d.code,
      driverNumber: d.number,
      helmetColor: d.helmetColor,
      teamId: t.id,
      liveryAccent: t.accentColor,
    }));
  };

  const selectQuickTeam = (teamId: string) => {
    const t = teams.find((tm) => tm.id === teamId) || teams[0];
    const td = drivers.filter((d) => d.teamId === t.id);
    const lead = td[0] || drivers[0];
    setCareer((prev) => ({
      ...prev,
      teamId: t.id,
      liveryAccent: t.accentColor,
      selectedDriverId: prev.mode === 'TEAM_PRINCIPAL' ? lead.id : prev.selectedDriverId,
      driverName: prev.mode === 'TEAM_PRINCIPAL' ? lead.name : prev.driverName,
      driverCode: prev.mode === 'TEAM_PRINCIPAL' ? lead.code : prev.driverCode,
      driverNumber: prev.mode === 'TEAM_PRINCIPAL' ? lead.number : prev.driverNumber,
      helmetColor: prev.mode === 'TEAM_PRINCIPAL' ? lead.helmetColor : prev.helmetColor,
    }));
  };

  const handleRaceComplete = useCallback(
    (results: LeaderboardEntry[], fastestLapDriverId: string | null) => {
      setPodiumData({ results, fastestLapDriverId });
      setView('PODIUM');

      if (!activeRaceConfig || activeRaceConfig.session !== 'RACE') return;

      const mode = activeRaceConfig.gameMode;
      const managedTeamId = activeRaceConfig.playerTeamId;

      const driverPtsGained = (r: LeaderboardEntry) => {
        if (r.dnf) return 0;
        const base = POINTS_TABLE[r.position - 1] || 0;
        const fl = r.position <= 10 && r.driverId === fastestLapDriverId ? 1 : 0;
        return base + fl;
      };

      if (mode === 'TEAM_PRINCIPAL') {
        const managedRows = results
          .filter((r) => r.isManagedTeam || r.teamId === managedTeamId)
          .sort((a, b) => a.position - b.position);
        const leadRow = managedRows[0];
        const secondRow = managedRows[1];
        if (!leadRow) return;

        const teamRacePts = managedRows.reduce((acc, r) => acc + driverPtsGained(r), 0);
        const bestPos = leadRow.position;
        const anyFL = managedRows.some(
          (r) => !r.dnf && r.position <= 10 && r.driverId === fastestLapDriverId,
        );

        setCareer((prev) => {
          const nextDriverPts = { ...prev.driverPoints };
          const nextConstructorPts = { ...prev.constructorPoints };

          results.forEach((r) => {
            const sum = driverPtsGained(r);
            nextDriverPts[r.driverId] = (nextDriverPts[r.driverId] || 0) + sum;
            nextConstructorPts[r.teamId] = (nextConstructorPts[r.teamId] || 0) + sum;
          });

          const unlocked = new Set(prev.achievements);
          if (managedRows.some((r) => !r.dnf)) unlocked.add('first_race');
          if (teamRacePts > 0) unlocked.add('first_points');
          if (managedRows.some((r) => !r.dnf && r.position <= 3)) unlocked.add('first_podium');
          if (managedRows.some((r) => !r.dnf && r.position === 1)) unlocked.add('first_win');
          if (
            managedRows.length >= 2 &&
            !managedRows[0].dnf &&
            !managedRows[1].dnf &&
            managedRows[0].position <= 3 &&
            managedRows[1].position <= 3
          ) {
            unlocked.add('double_podium');
          }
          if (
            managedRows.some((r) => !r.dnf && r.position === 1) &&
            activeRaceConfig.weather.includes('RAIN')
          ) {
            unlocked.add('rain_master');
          }

          const nextRep = Math.min(
            100,
            Math.max(5, prev.reputation + (bestPos <= 3 ? 9 : teamRacePts > 0 ? 4 : -1)),
          );
          const prizeCredits = Math.max(300, teamRacePts * 85 + (bestPos === 1 ? 750 : 0));

          const nextRound = isCareerWeekend ? prev.round + 1 : prev.round;
          let nextWdc = prev.championshipsWon;
          let nextWcc = prev.constructorsTitlesWon;
          const offers = [...prev.pendingOffers];

          if (isCareerWeekend && nextRound >= CIRCUITS.length) {
            const myTeamPts = nextConstructorPts[managedTeamId] || 0;
            const maxTeamPts = Math.max(
              0,
              ...teams.map((t) => nextConstructorPts[t.id] || 0),
            );
            if (myTeamPts >= maxTeamPts) {
              nextWcc += 1;
              unlocked.add('constructors_champ');
            }
            const topDriverPts = Math.max(0, ...Object.values(nextDriverPts));
            const teamDriversWonWdc = drivers
              .filter((d) => d.teamId === managedTeamId)
              .some((d) => (nextDriverPts[d.id] || 0) >= topDriverPts);
            if (teamDriversWonWdc) {
              nextWdc += 1;
              unlocked.add('champion');
            }

            const eligibleTeams = teams
              .filter((t) => t.id !== prev.teamId && t.prestige <= Math.ceil(nextRep / 10) + 3)
              .slice(0, 2);
            eligibleTeams.forEach((et) => {
              if (!offers.some((o) => o.teamId === et.id)) {
                offers.push({
                  teamId: et.id,
                  salaryPerRace: et.prestige * 320,
                  objectivePosition: Math.max(1, 11 - et.prestige),
                  contractLength: 1,
                  message: `${et.name} wants you as Team Principal for Season ${prev.season + 1}.`,
                });
              }
            });
          }

          return {
            ...prev,
            round: nextRound,
            reputation: nextRep,
            credits: prev.credits + prizeCredits,
            championshipsWon: nextWdc,
            constructorsTitlesWon: nextWcc,
            wins: prev.wins + managedRows.filter((r) => !r.dnf && r.position === 1).length,
            podiums: prev.podiums + managedRows.filter((r) => !r.dnf && r.position <= 3).length,
            fastestLaps: prev.fastestLaps + (anyFL ? 1 : 0),
            racesCompleted: prev.racesCompleted + 1,
            driverPoints: nextDriverPts,
            constructorPoints: nextConstructorPts,
            achievements: Array.from(unlocked),
            pendingOffers: offers,
            history: [
              ...prev.history,
              {
                season: prev.season,
                round: isCareerWeekend ? prev.round + 1 : 0,
                circuitId: activeRaceConfig.circuit.id,
                circuitName: activeRaceConfig.circuit.name,
                mode: 'TEAM_PRINCIPAL',
                position: bestPos,
                secondDriverPosition: secondRow?.position,
                gridPosition: activeRaceConfig.gridPos,
                points: teamRacePts,
                fastestLap: anyFL,
                dnf: managedRows.every((r) => r.dnf),
                damage: leadRow.damage,
                weather: activeRaceConfig.weather,
              },
            ],
          };
        });
        return;
      }

      // DRIVER MODE
      const playerRow = results.find((r) => r.isPlayer);
      if (!playerRow) return;

      const pos = playerRow.position;
      const totalPlayerPts = driverPtsGained(playerRow);
      const flBonus = !playerRow.dnf && pos <= 10 && fastestLapDriverId === playerRow.driverId ? 1 : 0;

      setCareer((prev) => {
        const nextDriverPts = { ...prev.driverPoints };
        const nextConstructorPts = { ...prev.constructorPoints };

        results.forEach((r) => {
          const sum = driverPtsGained(r);
          if (r.isPlayer) {
            const targetKey = prev.selectedDriverId !== 'custom' ? prev.selectedDriverId : 'player-1';
            nextDriverPts[targetKey] = (nextDriverPts[targetKey] || 0) + sum;
            nextDriverPts['player-1'] = nextDriverPts[targetKey];
            nextConstructorPts[prev.teamId] = (nextConstructorPts[prev.teamId] || 0) + sum;
          } else {
            nextDriverPts[r.driverId] = (nextDriverPts[r.driverId] || 0) + sum;
            nextConstructorPts[r.teamId] = (nextConstructorPts[r.teamId] || 0) + sum;
          }
        });

        const unlocked = new Set(prev.achievements);
        if (!playerRow.dnf) unlocked.add('first_race');
        if (!playerRow.dnf && pos <= 10) unlocked.add('first_points');
        if (!playerRow.dnf && pos <= 3) unlocked.add('first_podium');
        if (!playerRow.dnf && pos === 1) unlocked.add('first_win');
        if (!playerRow.dnf && pos === 1 && activeRaceConfig.weather.includes('RAIN')) {
          unlocked.add('rain_master');
        }
        if (activeRaceConfig.gridPos === 1) unlocked.add('pole_position');
        if (!playerRow.dnf && (telemetry?.damage || 0) >= 600) unlocked.add('survivor');

        const teamRows = results.filter((r) => r.teamId === prev.teamId);
        if (
          teamRows.length >= 2 &&
          !teamRows[0].dnf &&
          !teamRows[1].dnf &&
          teamRows[0].position <= 3 &&
          teamRows[1].position <= 3
        ) {
          unlocked.add('double_podium');
        }

        const nextRep = Math.min(
          100,
          Math.max(5, prev.reputation + (pos <= 3 ? 9 : pos <= 10 ? 4 : -1)),
        );
        const prizeCredits = Math.max(250, (21 - pos) * 140 + (pos === 1 ? 800 : 0));

        const nextRound = isCareerWeekend ? prev.round + 1 : prev.round;
        let nextChamps = prev.championshipsWon;
        let nextWcc = prev.constructorsTitlesWon;
        const offers = [...prev.pendingOffers];

        if (isCareerWeekend && nextRound >= CIRCUITS.length) {
          const playerTotal = nextDriverPts['player-1'] || 0;
          const topAiPts = Math.max(0, ...drivers.map((d) => nextDriverPts[d.id] || 0));
          if (playerTotal >= topAiPts) {
            nextChamps += 1;
            unlocked.add('champion');
          }
          const myTeamPts = nextConstructorPts[prev.teamId] || 0;
          const maxTeamPts = Math.max(0, ...teams.map((t) => nextConstructorPts[t.id] || 0));
          if (myTeamPts >= maxTeamPts) {
            nextWcc += 1;
            unlocked.add('constructors_champ');
          }

          const eligibleTeams = teams
            .filter((t) => t.id !== prev.teamId && t.prestige <= Math.ceil(nextRep / 10) + 2)
            .slice(0, 2);
          eligibleTeams.forEach((et) => {
            if (!offers.some((o) => o.teamId === et.id)) {
              offers.push({
                teamId: et.id,
                salaryPerRace: et.prestige * 250,
                objectivePosition: Math.max(2, 12 - et.prestige),
                contractLength: 1,
                message: `${et.name} wants you to lead their ${et.engineSupplier} program next season.`,
              });
            }
          });
        }

        return {
          ...prev,
          round: nextRound,
          reputation: nextRep,
          credits: prev.credits + prizeCredits,
          championshipsWon: nextChamps,
          constructorsTitlesWon: nextWcc,
          wins: prev.wins + (!playerRow.dnf && pos === 1 ? 1 : 0),
          podiums: prev.podiums + (!playerRow.dnf && pos <= 3 ? 1 : 0),
          poles: prev.poles + (activeRaceConfig.gridPos === 1 ? 1 : 0),
          fastestLaps: prev.fastestLaps + (flBonus > 0 ? 1 : 0),
          racesCompleted: prev.racesCompleted + 1,
          driverPoints: nextDriverPts,
          constructorPoints: nextConstructorPts,
          achievements: Array.from(unlocked),
          pendingOffers: offers,
          history: [
            ...prev.history,
            {
              season: prev.season,
              round: isCareerWeekend ? prev.round + 1 : 0,
              circuitId: activeRaceConfig.circuit.id,
              circuitName: activeRaceConfig.circuit.name,
              mode: 'DRIVER',
              position: pos,
              gridPosition: activeRaceConfig.gridPos,
              points: totalPlayerPts,
              fastestLap: flBonus > 0,
              dnf: playerRow.dnf,
              damage: telemetry?.damage || 0,
              weather: activeRaceConfig.weather,
            },
          ],
        };
      });
    },
    [activeRaceConfig, drivers, isCareerWeekend, teams, telemetry?.damage],
  );

  // Mount & clean up 3D RaceEngine when entering RACING view
  useEffect(() => {
    if (view !== 'RACING' && view !== 'PODIUM') {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    if (view === 'RACING' && activeRaceConfig && canvasHostRef.current && !engineRef.current) {
      setTelemetry(null);
      setRadioMessages([]);
      setPaused(false);
      setIsReplayMode(false);
      const initialCam =
        activeRaceConfig.gameMode === 'TEAM_PRINCIPAL' && settings.cameraMode === 'COCKPIT'
          ? 'BROADCAST'
          : settings.cameraMode;
      setCameraMode(initialCam);

      const engine = new RaceEngine(
        canvasHostRef.current,
        {
          gameMode: activeRaceConfig.gameMode,
          circuit: activeRaceConfig.circuit,
          session: activeRaceConfig.session,
          weather: activeRaceConfig.weather,
          settings: { ...settings, cameraMode: initialCam },
          strategy,
          secondDriverStrategy,
          upgrades: career.upgrades,
          tuning: career.tuning,
          teams,
          drivers,
          selectedDriverId: activeRaceConfig.selectedDriverId,
          playerName: activeRaceConfig.driverName,
          playerCode: activeRaceConfig.driverCode,
          playerNumber: activeRaceConfig.driverNumber,
          playerTeamId: activeRaceConfig.playerTeamId,
          playerHelmetColor: activeRaceConfig.helmetColor,
          playerAccentColor: activeRaceConfig.accentColor,
          startingGridPos: activeRaceConfig.gridPos,
          splitScreen: activeRaceConfig.splitScreen,
        },
        {
          onTelemetry: (t) => setTelemetry(t),
          onRadioMessage: (m) => setRadioMessages((prev) => [...prev.slice(-20), m]),
          onRaceFinish: handleRaceComplete,
          onDNF: () => {
            // Handled via telemetry.dnf modal in BroadcastHUD / TeamPrincipalHUD
          },
        },
      );
      engineRef.current = engine;
      setTrackOutline(engine.getTrackOutlinePoints());
    }
  }, [view, activeRaceConfig, raceRunNonce]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && view === 'RACING' && !telemetry?.dnf) {
        setPaused((prev) => {
          const next = !prev;
          engineRef.current?.setPaused(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, telemetry?.dnf]);

  const launchSession = (
    session: WeekendSession,
    weather: WeatherType,
    gridPos: number,
    splitScreen: boolean,
  ) => {
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
    }
    const modeToUse = isCareerWeekend ? career.mode : quickMode;
    setActiveRaceConfig({
      gameMode: modeToUse,
      circuit: selectedCircuit,
      session,
      weather,
      gridPos,
      splitScreen: modeToUse === 'DRIVER' ? splitScreen : false,
      playerTeamId: career.teamId,
      selectedDriverId: career.selectedDriverId,
      driverName: career.driverName,
      driverCode: career.driverCode,
      driverNumber: career.driverNumber,
      helmetColor: career.helmetColor,
      accentColor: career.liveryAccent,
    });
    setRaceRunNonce((n) => n + 1);
    setView('RACING');
  };

  const restartCurrentRace = () => {
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
    }
    setPodiumData(null);
    setRaceRunNonce((n) => n + 1);
    setView('RACING');
  };

  const exitRaceToMenu = () => {
    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
    }
    setPodiumData(null);
    setIsReplayMode(false);
    setView(isCareerWeekend ? 'CAREER' : 'MENU');
  };

  const handleCameraChange = (mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const handleAutoBrakeChange = (lvl: AutoBrakeLevel) => {
    const next = { ...settings, autoBrake: lvl };
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handlePitCompoundChange = (comp: TireCompound) => {
    engineRef.current?.setNextPitCompound(comp);
  };

  const handleFuelModeChange = (fm: FuelMode) => {
    engineRef.current?.setFuelMode(fm);
  };

  const handleWatchReplay = () => {
    if (!engineRef.current) return;
    setIsReplayMode(true);
    setCameraMode('REPLAY');
    engineRef.current.setCameraMode('REPLAY');
    engineRef.current.startPostRaceReplay();
    setView('RACING');
  };

  const currentWeekendMode = isCareerWeekend ? career.mode : quickMode;
  const raceManagedTeam =
    teams.find((t) => t.id === (activeRaceConfig?.playerTeamId || career.teamId)) || teams[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0B0D12] text-slate-100">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasHostRef}
        className={`fixed inset-0 ${view === 'RACING' || view === 'PODIUM' ? 'block' : 'hidden'}`}
      />

      {/* Racing HUD (Driver Mode vs Team Principal Mode) */}
      {view === 'RACING' && activeRaceConfig?.gameMode === 'TEAM_PRINCIPAL' && (
        <TeamPrincipalHUD
          telemetry={telemetry}
          radioMessages={radioMessages}
          trackOutline={trackOutline}
          team={raceManagedTeam}
          drivers={drivers}
          cameraMode={cameraMode}
          paused={paused}
          onCameraChange={handleCameraChange}
          onFocusDriver={(driverId: string) => engineRef.current?.setFocusedDriver(driverId)}
          onSetPace={(driverId: string, pace: PaceCommand) =>
            engineRef.current?.setDriverPace(driverId, pace)
          }
          onSetInstruction={(driverId: string, instr: DriverInstruction) =>
            engineRef.current?.setDriverInstruction(driverId, instr)
          }
          onSetPitCompound={(driverId: string, comp: TireCompound) =>
            engineRef.current?.setDriverPitCompound(driverId, comp)
          }
          onTogglePause={() => {
            const next = !paused;
            setPaused(next);
            engineRef.current?.setPaused(next);
          }}
          onRestart={restartCurrentRace}
          onExitToMenu={exitRaceToMenu}
        />
      )}

      {view === 'RACING' && activeRaceConfig?.gameMode !== 'TEAM_PRINCIPAL' && (
        <BroadcastHUD
          telemetry={telemetry}
          radioMessages={radioMessages}
          trackOutline={trackOutline}
          cameraMode={cameraMode}
          settings={settings}
          splitScreen={Boolean(activeRaceConfig?.splitScreen)}
          isReplayMode={isReplayMode}
          paused={paused}
          onCameraChange={handleCameraChange}
          onPitCompoundChange={handlePitCompoundChange}
          onFuelModeChange={handleFuelModeChange}
          onAutoBrakeChange={handleAutoBrakeChange}
          onRequestPit={() => engineRef.current?.requestPitNow()}
          onAskStrategy={() => engineRef.current?.askStrategy()}
          onTogglePause={() => {
            const next = !paused;
            setPaused(next);
            engineRef.current?.setPaused(next);
          }}
          onRestart={restartCurrentRace}
          onExitToMenu={exitRaceToMenu}
        />
      )}

      {/* Podium Ceremony */}
      {view === 'PODIUM' && podiumData && activeRaceConfig && (
        <PodiumScreen
          circuitName={activeRaceConfig.circuit.name}
          results={podiumData.results}
          fastestLapDriverId={podiumData.fastestLapDriverId}
          gameMode={activeRaceConfig.gameMode}
          managedTeamId={activeRaceConfig.playerTeamId}
          teams={teams}
          onWatchReplay={handleWatchReplay}
          onRestart={restartCurrentRace}
          onContinue={exitRaceToMenu}
        />
      )}

      {/* Main Paddock Hub */}
      {view === 'MENU' && (
        <div className="flex h-full flex-col">
          {/* Clean 3-Zone Top Bar */}
          <header className="flex items-center justify-between gap-6 border-b border-white/10 bg-[#0B0D12] px-6 py-4">
            <div className="font-display text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
              APEX <span className="text-[#E10600]">GP</span>
            </div>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
              <button
                onClick={() => {
                  setIsCareerWeekend(false);
                  setView('WEEKEND');
                }}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Race Weekend
              </button>
              <button
                onClick={() => setView('CAREER')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Career
              </button>
              <button
                onClick={() => setView('GARAGE')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Garage
              </button>
              <button
                onClick={() => setShowRosterEditor(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                F1 Roster
              </button>
              <button
                onClick={() => setShowSettings(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Settings
              </button>
            </nav>

            <button
              onClick={() => {
                setIsCareerWeekend(false);
                setView('WEEKEND');
              }}
              className="rounded-lg bg-[#E10600] px-5 py-2.5 text-xs font-bold text-white hover:bg-red-600 transition-colors whitespace-nowrap shrink-0"
            >
              {quickMode === 'TEAM_PRINCIPAL' ? 'Enter Pit Wall' : 'Start Grand Prix'}
            </button>
          </header>

          {/* Hero Split Layout */}
          <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 overflow-y-auto p-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <div className="text-xs font-semibold text-amber-400">
                {activeTeam.name} ·{' '}
                {quickMode === 'TEAM_PRINCIPAL'
                  ? `Pit Wall (${activeTeamDrivers.map((d) => d.code).join(' & ')})`
                  : `#${career.driverNumber} ${career.driverName}`}
              </div>

              <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl text-balance">
                Formula 1 Racing &amp; Pit Wall Sim
              </h1>

              {/* Two Distinct Mode Switcher Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  onClick={() => setQuickMode('DRIVER')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    quickMode === 'DRIVER'
                      ? 'border-[#E10600] bg-[#E10600]/15'
                      : 'border-white/10 bg-[#11151E] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-extrabold text-white">
                      DRIVER MODE
                    </span>
                    <UserCheck className="h-4 w-4 text-[#E10600]" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    Drive any F1 car yourself · 7 cameras · Autobrake · Pit stops · 0–1000 damage
                  </div>
                </button>

                <button
                  onClick={() => setQuickMode('TEAM_PRINCIPAL')}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    quickMode === 'TEAM_PRINCIPAL'
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-[#11151E] hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-extrabold text-white">
                      TEAM PRINCIPAL
                    </span>
                    <Briefcase className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-300">
                    Manage both F1 drivers · Pace, Team Orders &amp; Pit Strategy · Live Pit Wall
                  </div>
                </button>
              </div>

              {/* Quick Driver / Team Selector */}
              <div className="grid gap-3 rounded-xl border border-white/10 bg-[#11151E] p-3.5 sm:grid-cols-2 text-xs">
                {quickMode === 'DRIVER' ? (
                  <>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-slate-400">
                        SELECT F1 DRIVER
                      </label>
                      <select
                        value={
                          drivers.some((d) => d.id === career.selectedDriverId)
                            ? career.selectedDriverId
                            : 'custom'
                        }
                        onChange={(e) => {
                          if (e.target.value === 'custom') {
                            setCareer((prev) => ({
                              ...prev,
                              selectedDriverId: 'custom',
                            }));
                          } else {
                            selectQuickRealDriver(e.target.value);
                          }
                        }}
                        className="w-full rounded-lg border border-white/15 bg-[#0B0D12] px-2.5 py-2 text-xs text-white"
                      >
                        {drivers.map((d) => {
                          const t = teams.find((tm) => tm.id === d.teamId);
                          return (
                            <option key={d.id} value={d.id}>
                              #{d.number} {d.name} ({t?.shortName} · {d.overallRating})
                            </option>
                          );
                        })}
                        <option value="custom">Custom Driver ({career.driverName})</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-slate-400">
                        TEAM CONSTRUCTOR
                      </label>
                      <select
                        value={career.teamId}
                        onChange={(e) => selectQuickTeam(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#0B0D12] px-2.5 py-2 text-xs text-white"
                      >
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} (PWR {t.powerRating})
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10px] font-bold text-amber-400">
                      SELECT F1 TEAM TO MANAGE AS TEAM PRINCIPAL
                    </label>
                    <select
                      value={career.teamId}
                      onChange={(e) => selectQuickTeam(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#0B0D12] px-3 py-2 text-xs font-semibold text-white"
                    >
                      {teams.map((t) => {
                        const td = drivers.filter((d) => d.teamId === t.id);
                        return (
                          <option key={t.id} value={t.id}>
                            {t.name} — {td.map((d) => d.name).join(' & ')} (PWR {t.powerRating} / AERO {t.aeroRating})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
              </div>

              {/* Primary Action Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  onClick={() => {
                    setIsCareerWeekend(false);
                    setView('WEEKEND');
                  }}
                  className="flex items-center justify-between rounded-xl bg-[#E10600] p-4 text-left text-white shadow-lg hover:bg-red-600 transition-colors"
                >
                  <div>
                    <div className="font-display text-xl font-bold">
                      {quickMode === 'TEAM_PRINCIPAL'
                        ? 'Launch Pit Wall Weekend'
                        : 'Quick Race Weekend'}
                    </div>
                    <div className="text-xs text-red-100">Practice, Quali, Strategy &amp; GP</div>
                  </div>
                  <Play className="h-6 w-6 shrink-0" />
                </button>

                <button
                  onClick={() => setView('CAREER')}
                  className="flex items-center justify-between rounded-xl border border-white/15 bg-[#11151E] p-4 text-left text-white hover:bg-white/10 transition-colors"
                >
                  <div>
                    <div className="font-display text-xl font-bold">
                      {career.active ? `Career · Season ${career.season}` : 'Championship Career'}
                    </div>
                    <div className="text-xs text-slate-400">
                      {career.active
                        ? `${career.mode === 'TEAM_PRINCIPAL' ? 'Principal' : 'Driver'} · R${Math.min(
                            career.round + 1,
                            CIRCUITS.length,
                          )}/${CIRCUITS.length} · ${career.wins} Wins`
                        : 'Driver or Team Principal Career'}
                    </div>
                  </div>
                  <Trophy className="h-6 w-6 text-amber-400 shrink-0" />
                </button>

                <button
                  onClick={() => setShowRosterEditor(true)}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#11151E] p-4 text-left text-white hover:bg-white/10 transition-colors"
                >
                  <div>
                    <div className="font-display text-lg font-bold">F1 Roster Editor</div>
                    <div className="text-xs text-slate-400">Edit 20 Drivers, Transfers &amp; Teams</div>
                  </div>
                  <Users className="h-5 w-5 text-emerald-400 shrink-0" />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setView('GARAGE')}
                    className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#11151E] p-3.5 text-left text-white hover:bg-white/10 transition-colors"
                  >
                    <Wrench className="h-4 w-4 text-sky-400" />
                    <div className="mt-2">
                      <div className="font-display text-base font-bold">Garage</div>
                      <div className="text-[11px] text-slate-400">R&amp;D Setup</div>
                    </div>
                  </button>
                  <button
                    onClick={() => setShowSettings(true)}
                    className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#11151E] p-3.5 text-left text-white hover:bg-white/10 transition-colors"
                  >
                    <Settings className="h-4 w-4 text-slate-300" />
                    <div className="mt-2">
                      <div className="font-display text-base font-bold">Settings</div>
                      <div className="text-[11px] text-slate-400">{settings.difficulty}</div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Right 6 Cols: Live 3D Showroom + Active Driver/Lineup Card */}
            <div className="space-y-4 lg:col-span-6">
              <div className="relative h-88 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#171D2B] to-[#0B0D12]">
                <CarShowroom3D
                  primaryColor={activeTeam.primaryColor}
                  secondaryColor={activeTeam.secondaryColor}
                  accentColor={career.liveryAccent || activeTeam.accentColor}
                  helmetColor={career.helmetColor}
                  driverNumber={career.driverNumber}
                  tireCompound={strategy.startingCompound}
                />
                <div className="pointer-events-none absolute left-5 top-4">
                  <div className="text-xs font-bold text-slate-400">{activeTeam.engineSupplier}</div>
                  <div className="font-display text-2xl font-bold text-white">{activeTeam.name}</div>
                </div>
                <div className="pointer-events-none absolute bottom-4 right-5 text-right font-mono-tabular text-xs text-slate-400">
                  <div>
                    POWER {activeTeam.powerRating} · AERO {activeTeam.aeroRating}
                  </div>
                  <div>NEXT: {selectedCircuit.city.toUpperCase()}</div>
                </div>
              </div>

              {/* Team Lineup / Selected Driver Ratings Strip */}
              <div className="grid gap-3 sm:grid-cols-2">
                {(quickMode === 'TEAM_PRINCIPAL'
                  ? activeTeamDrivers.slice(0, 2)
                  : activeRealDriver
                  ? [activeRealDriver]
                  : []
                ).map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#11151E] p-3"
                  >
                    <DriverPortrait
                      name={d.name}
                      number={d.number}
                      teamColor={activeTeam.primaryColor}
                      accentColor={activeTeam.accentColor}
                      helmetColor={d.helmetColor}
                      size="md"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-bold text-white truncate">{d.name}</div>
                      <div className="text-[11px] text-slate-400">
                        #{d.number} · OVR{' '}
                        <span className="font-mono-tabular font-bold text-amber-400">
                          {d.overallRating}
                        </span>
                      </div>
                      <div className="mt-1 flex gap-2 font-mono-tabular text-[10px] text-slate-300">
                        <span>OVT {d.overtaking}</span>
                        <span>DEF {d.defending}</span>
                        <span>TIR {d.tireManagement}</span>
                      </div>
                    </div>
                  </div>
                ))}
                {quickMode === 'DRIVER' && (
                  <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#11151E] p-3 text-xs text-slate-300">
                    <div className="font-bold text-white mb-1">Controls Quick Guide</div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
                      <span>W/↑ Throttle</span>
                      <span>S/↓ Brake</span>
                      <span>A/D Steer</span>
                      <span>Q/E Shift</span>
                      <span>Space DRS</span>
                      <span>C 7 Cameras</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="rounded-xl border border-white/10 bg-[#11151E] p-3">
                  <Flag className="mx-auto mb-1 h-4 w-4 text-[#E10600]" />
                  <div className="font-bold text-white">{CIRCUITS.length} Circuits</div>
                  <div className="text-[11px] text-slate-400">Day, Night &amp; Rain</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#11151E] p-3">
                  <Users className="mx-auto mb-1 h-4 w-4 text-sky-400" />
                  <div className="font-bold text-white">10 F1 Teams · 20 Drivers</div>
                  <div className="text-[11px] text-slate-400">Editable Roster</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#11151E] p-3">
                  <Sliders className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
                  <div className="font-bold text-white">400-PT Pit Repair</div>
                  <div className="text-[11px] text-slate-400">0–1000 Non-Slowing Damage</div>
                </div>
              </div>
            </div>
          </main>
        </div>
      )}

      {/* Weekend Preparation Screen */}
      {view === 'WEEKEND' && (
        <WeekendPrepModal
          gameMode={currentWeekendMode}
          circuit={selectedCircuit}
          teams={teams}
          drivers={drivers}
          selectedDriverId={career.selectedDriverId}
          playerTeamId={career.teamId}
          playerName={career.driverName}
          playerCode={career.driverCode}
          settings={settings}
          strategy={strategy}
          secondDriverStrategy={secondDriverStrategy}
          allowCircuitPick={!isCareerWeekend}
          onChangeGameMode={(m) => setQuickMode(m)}
          onSelectCircuit={setSelectedCircuit}
          onUpdateSettings={setSettings}
          onUpdateStrategy={setStrategy}
          onUpdateSecondDriverStrategy={setSecondDriverStrategy}
          onLaunchSession={launchSession}
          onBack={() => setView(isCareerWeekend ? 'CAREER' : 'MENU')}
        />
      )}

      {/* Career Mode */}
      {view === 'CAREER' && (
        <CareerScreen
          career={career}
          teams={teams}
          drivers={drivers}
          onCreateCareer={(data) => {
            const t = teams.find((tm) => tm.id === data.teamId) || teams[0];
            setQuickMode(data.mode);
            setCareer({
              ...INITIAL_CAREER,
              active: true,
              mode: data.mode,
              selectedDriverId: data.selectedDriverId,
              driverName: data.driverName,
              driverCode: data.driverCode,
              driverNumber: data.driverNumber,
              helmetColor: data.helmetColor,
              liveryAccent: t.accentColor,
              teamId: data.teamId,
              seasonObjective:
                data.mode === 'TEAM_PRINCIPAL'
                  ? `Finish Top ${Math.max(1, 11 - t.prestige)} in Constructors`
                  : `Finish Top ${Math.max(3, 14 - t.prestige)} in Drivers`,
            });
          }}
          onResetCareer={() => {
            setCareer((prev) => ({ ...INITIAL_CAREER, mode: prev.mode, active: false }));
          }}
          onAcceptOffer={(teamId, objective) => {
            const t = teams.find((tm) => tm.id === teamId) || teams[0];
            setCareer((prev) => ({
              ...prev,
              teamId,
              liveryAccent: t.accentColor,
              seasonObjective: objective,
              pendingOffers: prev.pendingOffers.filter((o) => o.teamId !== teamId),
            }));
          }}
          onStartNextSeason={() => {
            setCareer((prev) => ({
              ...prev,
              season: prev.season + 1,
              round: 0,
              driverPoints: {},
              constructorPoints: {},
            }));
          }}
          onLaunchNextRound={() => {
            const roundCircuit = CIRCUITS[Math.min(career.round, CIRCUITS.length - 1)];
            setSelectedCircuit(roundCircuit);
            setIsCareerWeekend(true);
            setView('WEEKEND');
          }}
          onOpenGarage={() => setView('GARAGE')}
          onBack={() => setView('MENU')}
        />
      )}

      {/* Garage & Upgrades */}
      {view === 'GARAGE' && (
        <GarageScreen
          career={career}
          teams={teams}
          onUpdateUpgrades={(u, newCredits) =>
            setCareer((prev) => ({ ...prev, upgrades: u, credits: newCredits }))
          }
          onUpdateTuning={(t) => setCareer((prev) => ({ ...prev, tuning: t }))}
          onUpdateCustomization={(helmetColor, liveryAccent) =>
            setCareer((prev) => ({ ...prev, helmetColor, liveryAccent }))
          }
          onBack={() => setView(career.active ? 'CAREER' : 'MENU')}
        />
      )}

      {/* Roster Editor Modal */}
      {showRosterEditor && (
        <RosterEditorModal
          teams={teams}
          drivers={drivers}
          onUpdateDrivers={setDrivers}
          onUpdateTeams={setTeams}
          onResetRoster={() => {
            setTeams(DEFAULT_TEAMS);
            setDrivers(DEFAULT_DRIVERS);
          }}
          onClose={() => setShowRosterEditor(false)}
        />
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdate={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
