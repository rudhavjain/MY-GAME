import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TIRE_SPECS } from '../data/racingData';
import {
  AIStrategyType,
  CameraMode,
  CarTuning,
  CarUpgrades,
  CircuitDefinition,
  Driver,
  DriverInstruction,
  FlagState,
  FuelMode,
  GameMode,
  GameSettings,
  LeaderboardEntry,
  PaceCommand,
  PitRepairEvent,
  PitStatusEvent,
  RaceStrategy,
  RaceTelemetry,
  RadioMessage,
  ReplayFrame,
  StrategyRecommendation,
  Team,
  TireCompound,
  WeatherType,
  WeekendSession,
} from '../types/racing';
import { RacingAudioEngine } from './audioEngine';
import {
  buildFormulaCar,
  FormulaCarRig,
  updateCarTireCompoundColor,
  updateCockpitDisplay,
} from './carBuilder';
import { buildPitCrew, PitCrewRig } from './pitCrewBuilder';
import {
  CarSimState,
  getDamageSeverity,
  PitCompletionInfo,
  PlayerInputState,
  resolveCarToCarCollisions,
  runAITeamPrincipals,
  stepAICar,
  stepPlayerCar,
} from './physicsAndAI';
import { buildTrack, BuiltTrack } from './trackBuilder';

export interface RaceLaunchConfig {
  gameMode: GameMode;
  circuit: CircuitDefinition;
  session: WeekendSession;
  weather: WeatherType;
  settings: GameSettings;
  strategy: RaceStrategy;
  secondDriverStrategy?: RaceStrategy;
  upgrades: CarUpgrades;
  tuning: CarTuning;
  teams: Team[];
  drivers: Driver[];
  selectedDriverId: string; // real driver id or 'custom'
  playerName: string;
  playerCode: string;
  playerNumber: number;
  playerTeamId: string;
  playerHelmetColor: string;
  playerAccentColor: string;
  startingGridPos: number;
  splitScreen: boolean;
}

export interface RaceCallbacks {
  onTelemetry: (t: RaceTelemetry) => void;
  onRadioMessage: (msg: RadioMessage) => void;
  onRaceFinish: (results: LeaderboardEntry[], fastestLapDriverId: string | null) => void;
  onDNF: (reason: string, damage: number) => void;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: number;
}

const _vec3 = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class RaceEngine {
  private container: HTMLElement;
  private config: RaceLaunchConfig;
  private callbacks: RaceCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private cameraP2!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private track!: BuiltTrack;
  private pitCrew!: PitCrewRig;
  private safetyCarRig!: FormulaCarRig;

  private carRigs: Map<string, FormulaCarRig> = new Map();
  private cars: CarSimState[] = [];
  private playerCar: CarSimState | null = null;
  private player2Car: CarSimState | null = null;
  private focusedCar!: CarSimState;

  private audio = new RacingAudioEngine();

  private fxInstanced!: THREE.InstancedMesh;
  private fxParticles: Particle[] = [];
  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;

  private replayFrames: ReplayFrame[] = [];
  private replayCaptureTimer = 0;
  private replayPlaybackIdx = 0;
  private isPostRaceReplay = false;

  private keys: Set<string> = new Set();
  private shiftUpQueue = false;
  private shiftDownQueue = false;
  private drsToggleQueue = false;

  private paused = false;
  private destroyed = false;
  private frameId = 0;
  private lastTime = 0;
  private simTime = 0;
  private countdownTimer = 0;
  private countdownState: RaceTelemetry['countdownState'] = 'GRID';
  private lastLightBeep = 0;
  private flagState: FlagState = 'GREEN';
  private flagTimer = 0;
  private wetness = 0;
  private cameraMode: CameraMode;
  private telemetryTimer = 0;
  private aiPrincipalTimer = 0;
  private finishNotified = false;
  private dnfNotified = false;

  private pitFeed: PitStatusEvent[] = [];
  private latestRepair: PitRepairEvent | null = null;
  private radioSent = new Set<string>();
  private lastLeaderId = '';

  constructor(container: HTMLElement, config: RaceLaunchConfig, callbacks: RaceCallbacks) {
    this.container = container;
    this.config = config;
    this.callbacks = callbacks;
    this.cameraMode = config.settings.cameraMode;
    this.wetness =
      config.weather === 'HEAVY_RAIN'
        ? 0.95
        : config.weather === 'LIGHT_RAIN'
        ? 0.55
        : 0.0;

    this.initRendererAndScene();
    this.initTrackAndCars();
    this.initParticles();
    this.bindEvents();
    this.applyWeatherLighting();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.audio.setVolumes(
      config.settings.masterVolume,
      config.settings.engineVolume,
      config.settings.musicVolume,
    );

    this.lastTime = performance.now();
    this.startLoop();
  }

  private initRendererAndScene(): void {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) {
      this.isSoftwareGl = true;
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.config.settings.graphicsQuality !== 'LOW',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : this.config.settings.graphicsQuality === 'HIGH'
        ? Math.min(window.devicePixelRatio, 2)
        : 1,
    );
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.config.settings.graphicsQuality !== 'LOW';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.15, 1600);
    this.cameraP2 = new THREE.PerspectiveCamera(64, w / (h * 0.5), 0.15, 1600);

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.75);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    this.sunLight.position.set(120, 180, 90);
    this.sunLight.castShadow = !this.isSoftwareGl && this.config.settings.graphicsQuality !== 'LOW';
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 520;
    const d = 160;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
  }

  private initTrackAndCars(): void {
    const teams = this.config.teams;
    const drivers = this.config.drivers;
    const playerTeam = teams.find((t) => t.id === this.config.playerTeamId) || teams[0];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.track = buildTrack(
      this.config.circuit,
      maxAniso,
      this.config.settings.graphicsQuality,
      playerTeam.primaryColor,
    );
    this.scene.add(this.track.group);

    this.pitCrew = buildPitCrew(playerTeam.primaryColor);
    this.pitCrew.group.position.copy(this.track.pitBoxWorldPos);
    this.pitCrew.group.rotation.y = this.track.pitBoxHeading;
    this.scene.add(this.pitCrew.group);

    this.safetyCarRig = buildFormulaCar({
      primaryColor: '#DC2626',
      secondaryColor: '#FACC15',
      accentColor: '#F8FAFC',
      helmetColor: '#F8FAFC',
      driverNumber: 0,
      tireCompound: 'MEDIUM',
      isDetailedPlayer: false,
    });
    this.safetyCarRig.root.visible = false;
    this.scene.add(this.safetyCarRig.root);

    interface GridSlot {
      id: string;
      code: string;
      name: string;
      number: number;
      teamId: string;
      teamName: string;
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      helmetColor: string;
      pace: number;
      overtaking: number;
      defending: number;
      tireMgmt: number;
      consistency: number;
      wetSkill: number;
      isPlayer: boolean;
      isPlayer2?: boolean;
      isManagedTeam: boolean;
      managedOrder: number; // 0 for lead, 1 for second
    }

    const slots: GridSlot[] = [];

    if (this.config.gameMode === 'DRIVER') {
      // Remove the driver being replaced by the player if real-world driver picked, or replace teammate #2 if custom
      let replacedDriverId = this.config.selectedDriverId;
      if (replacedDriverId === 'custom') {
        const teamDrivers = drivers.filter((d) => d.teamId === playerTeam.id);
        replacedDriverId = teamDrivers[teamDrivers.length - 1]?.id || drivers[0].id;
      }

      const aiRoster = drivers.filter((d) => d.id !== replacedDriverId).slice(0, this.config.settings.aiCount);
      const totalCars = Math.min(20, 1 + (this.config.splitScreen ? 1 : 0) + aiRoster.length);
      const playerGridIdx = Math.min(totalCars - 1, Math.max(0, this.config.startingGridPos - 1));

      let aiCursor = 0;
      for (let i = 0; i < totalCars; i++) {
        if (i === playerGridIdx) {
          slots.push({
            id: 'player-1',
            code: this.config.playerCode,
            name: this.config.playerName,
            number: this.config.playerNumber,
            teamId: playerTeam.id,
            teamName: playerTeam.shortName,
            primaryColor: playerTeam.primaryColor,
            secondaryColor: playerTeam.secondaryColor,
            accentColor: this.config.playerAccentColor || playerTeam.accentColor,
            helmetColor: this.config.playerHelmetColor,
            pace: 1.0,
            overtaking: 95,
            defending: 95,
            tireMgmt: 95,
            consistency: 0.96,
            wetSkill: 0.95,
            isPlayer: true,
            isManagedTeam: true,
            managedOrder: 0,
          });
        } else if (this.config.splitScreen && i === (playerGridIdx === 0 ? 1 : playerGridIdx - 1)) {
          const t2 = teams[(teams.indexOf(playerTeam) + 1) % teams.length];
          slots.push({
            id: 'player-2',
            code: 'P2',
            name: 'Challenger P2',
            number: 99,
            teamId: t2.id,
            teamName: t2.shortName,
            primaryColor: t2.primaryColor,
            secondaryColor: t2.secondaryColor,
            accentColor: t2.accentColor,
            helmetColor: '#38BDF8',
            pace: 1.0,
            overtaking: 92,
            defending: 92,
            tireMgmt: 92,
            consistency: 0.94,
            wetSkill: 0.94,
            isPlayer: true,
            isPlayer2: true,
            isManagedTeam: false,
            managedOrder: 0,
          });
        } else {
          const d = aiRoster[aiCursor++];
          const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
          slots.push({
            id: d.id,
            code: d.code,
            name: d.name,
            number: d.number,
            teamId: t.id,
            teamName: t.shortName,
            primaryColor: t.primaryColor,
            secondaryColor: t.secondaryColor,
            accentColor: t.accentColor,
            helmetColor: d.helmetColor,
            pace: d.pace * (t.powerRating / 95),
            overtaking: d.overtaking,
            defending: d.defending,
            tireMgmt: d.tireManagement,
            consistency: d.consistency,
            wetSkill: d.wetSkill,
            isPlayer: false,
            isManagedTeam: false,
            managedOrder: 0,
          });
        }
      }
    } else {
      // TEAM PRINCIPAL MODE: ALL 20 drivers are AI-controlled; player manages both drivers of playerTeam!
      const ordered = [...drivers]
        .sort((a, b) => b.overallRating - a.overallRating)
        .slice(0, Math.max(2, Math.min(20, this.config.settings.aiCount + 1)));

      // Ensure both managed team drivers are always included
      const managedDrivers = drivers.filter((d) => d.teamId === playerTeam.id);
      for (const md of managedDrivers) {
        if (!ordered.some((o) => o.id === md.id)) {
          ordered.pop();
          ordered.push(md);
        }
      }

      let managedIndex = 0;
      ordered.forEach((d) => {
        const t = teams.find((tm) => tm.id === d.teamId) || teams[0];
        const isManaged = d.teamId === playerTeam.id;
        slots.push({
          id: d.id,
          code: d.code,
          name: d.name,
          number: d.number,
          teamId: t.id,
          teamName: t.shortName,
          primaryColor: t.primaryColor,
          secondaryColor: t.secondaryColor,
          accentColor: t.accentColor,
          helmetColor: d.helmetColor,
          pace: d.pace * (t.powerRating / 95),
          overtaking: d.overtaking,
          defending: d.defending,
          tireMgmt: d.tireManagement,
          consistency: d.consistency,
          wetSkill: d.wetSkill,
          isPlayer: false,
          isManagedTeam: isManaged,
          managedOrder: isManaged ? managedIndex++ : 0,
        });
      });
    }

    const totalLen = this.track.totalLength;
    const N = this.track.samples.length;
    const strategyTypes: AIStrategyType[] = ['ONE_STOP', 'TWO_STOP', 'UNDERCUT', 'OVERCUT'];

    slots.forEach((entry, idx) => {
      const isStandingStart = this.config.session === 'RACE';
      const distBack = isStandingStart ? 10 + idx * 8 : 65 + idx * 14;
      const tGrid = (1 - distBack / totalLen + 1) % 1;
      const sampleIdx = Math.floor(tGrid * N) % N;
      const gs = this.track.samples[sampleIdx];
      const lat = (idx % 2 === 0 ? -1 : 1) * (this.track.halfWidth * 0.36);

      const x = gs.pos.x + gs.right.x * lat;
      const z = gs.pos.z + gs.right.z * lat;
      const heading = Math.atan2(-gs.tangent.x, -gs.tangent.z);

      const stratForManaged =
        entry.managedOrder === 1 && this.config.secondDriverStrategy
          ? this.config.secondDriverStrategy
          : this.config.strategy;

      const startCompound: TireCompound =
        this.config.weather === 'HEAVY_RAIN'
          ? 'WET'
          : this.config.weather === 'LIGHT_RAIN'
          ? 'INTERMEDIATE'
          : entry.isManagedTeam
          ? stratForManaged.startingCompound
          : idx % 3 === 0
          ? 'SOFT'
          : idx % 3 === 1
          ? 'MEDIUM'
          : 'HARD';

      const rig = buildFormulaCar({
        primaryColor: entry.primaryColor,
        secondaryColor: entry.secondaryColor,
        accentColor: entry.accentColor,
        helmetColor: entry.helmetColor,
        driverNumber: entry.number,
        tireCompound: startCompound,
        isDetailedPlayer: entry.isPlayer && !entry.isPlayer2,
      });
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = heading;
      this.scene.add(rig.root);
      this.carRigs.set(entry.id, rig);

      // Stagger AI pit target laps realistically so not everyone pits at once
      const laps = this.config.settings.raceLaps;
      const stratType = strategyTypes[idx % strategyTypes.length];
      const basePitLap =
        stratType === 'UNDERCUT'
          ? Math.max(2, Math.floor(laps * 0.36))
          : stratType === 'OVERCUT'
          ? Math.max(2, Math.min(laps - 1, Math.ceil(laps * 0.62)))
          : stratType === 'TWO_STOP'
          ? Math.max(2, Math.floor(laps * 0.33))
          : Math.max(2, Math.min(laps - 1, Math.round(laps * 0.5) + (idx % 3) - 1));

      const carState: CarSimState = {
        id: entry.id,
        code: entry.code,
        name: entry.name,
        number: entry.number,
        teamId: entry.teamId,
        teamName: entry.teamName,
        teamColor: entry.primaryColor,
        isPlayer: entry.isPlayer,
        isPlayer2: entry.isPlayer2,
        isManagedTeam: entry.isManagedTeam,
        x,
        y: 0,
        z,
        heading,
        speed: isStandingStart ? 0 : 48,
        lateralVel: 0,
        steerAngle: 0,
        pitch: 0,
        roll: 0,
        wheelSpin: 0,
        gear: isStandingStart ? 0 : 4,
        rpm: 4200,
        maxRpm: 15000,
        lap: 0,
        sampleIndex: sampleIdx,
        lastT: gs.t,
        totalProgress: gs.t - 1,
        finished: false,
        finishTimeMs: null,
        currentLapMs: 0,
        lastLapMs: null,
        bestLapMs: null,
        currentSector: 0,
        sectorStartMs: 0,
        sectorsMs: [null, null, null],
        bestSectorsMs: [null, null, null],
        tireCompound: startCompound,
        tireWear: 0,
        tireTemp: TIRE_SPECS[startCompound].optimalTemp[0] + 6,
        fuelKg: 105,
        fuelMode: 'STANDARD',
        damage: 0,
        dnf: false,
        dnfReason: '',
        collisionCooldown: 0,
        inPitLane: false,
        inPitBox: false,
        pitTimer: 0,
        pitDuration: 2.5,
        pitStops: 0,
        pendingPitCompound: entry.isManagedTeam
          ? stratForManaged.alternativeCompound
          : startCompound === 'SOFT'
          ? 'MEDIUM'
          : 'HARD',
        pitCompletedThisVisit: false,
        pitReason: '',
        pitStatusText: 'ON TRACK',
        drsOpen: false,
        autoBrakeActive: false,
        aiPace: entry.pace,
        overtakingSkill: entry.overtaking,
        defendingSkill: entry.defending,
        tireMgmtSkill: entry.tireMgmt,
        consistencySkill: entry.consistency,
        wetSkill: entry.wetSkill,
        aiTargetLane: lat,
        aiStrategyType: stratType,
        aiPitTargetLap: entry.isManagedTeam ? stratForManaged.pitLap : basePitLap,
        paceCommand: 'STANDARD',
        instruction: 'NONE',
        boxAnnouncedThisStint: false,
        pitNextLapQueued: false,
        outLapPushTimer: 0,
      };

      this.cars.push(carState);
      if (entry.isPlayer && !entry.isPlayer2) this.playerCar = carState;
      if (entry.isPlayer2) this.player2Car = carState;
    });

    if (this.config.gameMode === 'DRIVER' && this.playerCar) {
      this.focusedCar = this.playerCar;
    } else {
      this.focusedCar = this.cars.find((c) => c.isManagedTeam) || this.cars[0];
    }

    if (this.config.session !== 'RACE') {
      this.countdownState = 'RACING';
      this.track.setStartLights(0, true);
    } else {
      this.countdownState = 'GRID';
      this.countdownTimer = 0;
    }
  }

  private initParticles(): void {
    const fxCount = 260;
    const fxGeo = new THREE.BoxGeometry(0.16, 0.16, 0.36);
    const fxMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
    });
    this.fxInstanced = new THREE.InstancedMesh(fxGeo, fxMat, fxCount);
    this.fxInstanced.frustumCulled = false;
    this.fxInstanced.count = 0;
    this.scene.add(this.fxInstanced);

    const rainCount = this.config.settings.graphicsQuality === 'LOW' ? 300 : 900;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 3 + 1] = Math.random() * 28;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.24,
      transparent: true,
      opacity: 0.65,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = this.wetness > 0.2;
    this.scene.add(this.rainPoints);
  }

  private applyWeatherLighting(): void {
    const w = this.config.weather;
    let skyColor = 0x70a9dc;
    let fogDensity = 0.0012;

    if (w === 'SUNSET') {
      skyColor = 0xc26a4a;
      this.sunLight.color.setHex(0xffb478);
      this.sunLight.intensity = 1.9;
      this.sunLight.position.set(-140, 65, -120);
      this.hemiLight.color.setHex(0xfdba74);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.7;
      fogDensity = 0.0018;
    } else if (w === 'NIGHT') {
      skyColor = 0x070b14;
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.45;
      this.hemiLight.color.setHex(0x1e293b);
      this.hemiLight.groundColor.setHex(0x090d16);
      this.hemiLight.intensity = 0.55;
      fogDensity = 0.0022;
    } else if (w === 'LIGHT_RAIN') {
      skyColor = 0x475569;
      this.sunLight.color.setHex(0xdbeafe);
      this.sunLight.intensity = 1.15;
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.8;
      fogDensity = 0.0028;
    } else if (w === 'HEAVY_RAIN') {
      skyColor = 0x283242;
      this.sunLight.color.setHex(0xcbd5e1);
      this.sunLight.intensity = 0.85;
      this.hemiLight.color.setHex(0x64748b);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.75;
      fogDensity = 0.0042;
    } else {
      skyColor = 0x70a9dc;
      this.sunLight.color.setHex(0xfff7e6);
      this.sunLight.intensity = 2.35;
      this.hemiLight.color.setHex(0xbae6fd);
      this.hemiLight.groundColor.setHex(0x334155);
      this.hemiLight.intensity = 0.8;
      fogDensity = 0.0012;
    }

    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, fogDensity);
    this.track.setWeatherVisuals(w, this.wetness);
    if (this.rainPoints) {
      this.rainPoints.visible = this.wetness > 0.2;
    }
  }

  private spawnBurst(pos: THREE.Vector3, count: number, color: number, speedScale: number): void {
    for (let i = 0; i < count; i++) {
      if (this.fxParticles.length > 240) this.fxParticles.shift();
      this.fxParticles.push({
        x: pos.x + (Math.random() - 0.5) * 0.6,
        y: pos.y + Math.random() * 0.4,
        z: pos.z + (Math.random() - 0.5) * 0.6,
        vx: (Math.random() - 0.5) * speedScale,
        vy: 1.5 + Math.random() * speedScale * 0.65,
        vz: (Math.random() - 0.5) * speedScale,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        color,
      });
    }
  }

  private pushPitEvent(driverId: string, code: string, message: string, type: PitStatusEvent['type']): void {
    this.pitFeed.unshift({
      id: `${driverId}-${Date.now()}-${Math.random()}`,
      driverId,
      code,
      message,
      type,
      timestamp: Date.now(),
    });
    if (this.pitFeed.length > 10) this.pitFeed.length = 10;
  }

  private emitRadio(
    idKey: string,
    text: string,
    priority: RadioMessage['priority'] = 'INFO',
    sender = 'RACE ENGINEER',
    allowRepeat = false,
  ): void {
    if (!allowRepeat && this.radioSent.has(idKey)) return;
    this.radioSent.add(idKey);
    this.audio.playRadioBeep();
    this.callbacks.onRadioMessage({
      id: `${idKey}-${Date.now()}`,
      sender,
      text,
      timestamp: Date.now(),
      priority,
    });
  }

  private handlePitCompletion = (info: PitCompletionInfo): void => {
    const rig = this.carRigs.get(info.car.id);
    if (rig) updateCarTireCompoundColor(rig, info.newCompound);

    this.pushPitEvent(
      info.car.id,
      info.car.code,
      `${info.car.code} — PIT STOP COMPLETED (${info.newCompound}${
        info.damageRepaired > 0 ? `, -${info.damageRepaired} DMG` : ''
      })`,
      'COMPLETE',
    );

    if (info.car.isPlayer || info.car.isManagedTeam) {
      this.latestRepair = {
        id: `repair-${info.car.id}-${Date.now()}`,
        driverId: info.car.id,
        driverCode: info.car.code,
        driverName: info.car.name,
        compound: info.newCompound,
        damageBefore: info.damageBefore,
        damageRepaired: info.damageRepaired,
        damageAfter: info.damageAfter,
        reason: info.reason,
        timestamp: Date.now(),
      };

      const repairTxt =
        info.damageRepaired > 0
          ? ` Damage repaired by ${info.damageRepaired} pts (${info.damageBefore} -> ${info.damageAfter}).`
          : '';
      this.emitRadio(
        `pit-done-${info.car.id}-${info.car.pitStops}`,
        `Pit stop complete! Fresh ${info.newCompound} tires fitted.${repairTxt}`,
        'INFO',
        `${info.car.code} ENGINEER`,
        true,
      );
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.init();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (this.config.gameMode === 'DRIVER') e.preventDefault();
    }
    if (!this.keys.has(code)) {
      if (code === 'KeyE' || code === 'Period') this.shiftUpQueue = true;
      if (code === 'KeyQ' || code === 'Comma') this.shiftDownQueue = true;
      if (code === 'KeyF' || code === 'Space') this.drsToggleQueue = true;
      if (code === 'KeyC') this.cycleCamera();
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleResize = (): void => {
    if (this.destroyed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private startLoop(): void {
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.paused) {
        this.stepSimulation(dt);
      }
      this.renderFrame(dt);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    if (this.isPostRaceReplay && this.replayFrames.length > 0) {
      this.replayPlaybackIdx = (this.replayPlaybackIdx + 1) % this.replayFrames.length;
      const rf = this.replayFrames[this.replayPlaybackIdx];
      rf.cars.forEach((cState, idx) => {
        const car = this.cars[idx];
        const rig = car && this.carRigs.get(car.id);
        if (!car || !rig) return;
        rig.root.position.set(cState.x, cState.y, cState.z);
        rig.root.rotation.y = cState.heading;
        rig.chassisGroup.rotation.x = cState.pitch;
        rig.chassisGroup.rotation.z = cState.roll;
        rig.frontLeftSteer.rotation.y = cState.steer;
        rig.frontRightSteer.rotation.y = cState.steer;
        for (const w of rig.wheelSpinGroups) w.rotation.x = -cState.wheelSpin;
      });
      return;
    }

    this.simTime += dt;

    // Starting Lights Sequence
    if (this.countdownState !== 'RACING' && this.countdownState !== 'FINISHED') {
      this.countdownTimer += dt;
      const t = this.countdownTimer;
      if (t < 0.8) {
        this.countdownState = 'GRID';
      } else if (t < 1.6) {
        this.countdownState = 'LIGHTS_1';
        this.track.setStartLights(1);
        if (this.lastLightBeep < 1) { this.lastLightBeep = 1; this.audio.playStartBeep(false); }
      } else if (t < 2.4) {
        this.countdownState = 'LIGHTS_2';
        this.track.setStartLights(2);
        if (this.lastLightBeep < 2) { this.lastLightBeep = 2; this.audio.playStartBeep(false); }
      } else if (t < 3.2) {
        this.countdownState = 'LIGHTS_3';
        this.track.setStartLights(3);
        if (this.lastLightBeep < 3) { this.lastLightBeep = 3; this.audio.playStartBeep(false); }
      } else if (t < 4.0) {
        this.countdownState = 'LIGHTS_4';
        this.track.setStartLights(4);
        if (this.lastLightBeep < 4) { this.lastLightBeep = 4; this.audio.playStartBeep(false); }
      } else if (t < 5.0) {
        this.countdownState = 'LIGHTS_5';
        this.track.setStartLights(5);
        if (this.lastLightBeep < 5) { this.lastLightBeep = 5; this.audio.playStartBeep(false); }
      } else {
        this.countdownState = 'RACING';
        this.track.setStartLights(0, true);
        this.audio.playStartBeep(true);
        this.emitRadio('lights-out', 'Lights out and away we go! Keep it clean into Turn 1.', 'INFO');
      }
    }

    const canMove = this.countdownState === 'RACING';

    // Dynamic Flag / Safety Car Logic
    if (canMove && this.config.session === 'RACE') {
      this.flagTimer += dt;
      if (this.flagState === 'GREEN' && this.flagTimer > 36 && Math.random() < 0.0025) {
        this.flagState = 'YELLOW';
        this.flagTimer = 0;
        this.emitRadio(`yellow-${Math.floor(this.simTime)}`, 'Yellow flag in Sector 2. Hold pace.', 'WARN', 'RACE DIRECTOR', true);
      } else if (this.flagState === 'YELLOW' && this.flagTimer > 8) {
        if (Math.random() < 0.5 && (this.focusedCar.lap < this.config.settings.raceLaps)) {
          this.flagState = 'SAFETY_CAR';
          this.flagTimer = 0;
          this.safetyCarRig.root.visible = true;
          this.emitRadio(`sc-${Math.floor(this.simTime)}`, 'Safety car deployed! Strategy window open for cheap pit stops.', 'ALERT', 'RACE DIRECTOR', true);
        } else {
          this.flagState = 'GREEN';
          this.flagTimer = 0;
        }
      } else if (this.flagState === 'SAFETY_CAR' && this.flagTimer > 12) {
        this.flagState = 'GREEN';
        this.flagTimer = 0;
        this.safetyCarRig.root.visible = false;
        this.emitRadio(`sc-in-${Math.floor(this.simTime)}`, 'Safety car ending this lap. Prepare for restart!', 'INFO', 'RACE DIRECTOR', true);
      }
    }

    // Periodically run AI Team Principals for rival teams
    if (canMove) {
      this.aiPrincipalTimer += dt;
      if (this.aiPrincipalTimer >= 2.2) {
        this.aiPrincipalTimer = 0;
        runAITeamPrincipals(
          this.cars,
          this.config.settings.raceLaps,
          this.wetness,
          this.flagState,
          this.config.settings.difficulty,
          this.config.gameMode === 'TEAM_PRINCIPAL' ? this.config.playerTeamId : null,
        );
      }
    }

    let p1AudioRes = { tireSlip: 0, brakingAmount: 0, throttleAmount: 0.4 };

    // Driver Mode: step Player 1 (and optional P2) manually
    if (this.config.gameMode === 'DRIVER' && this.playerCar) {
      const p1Input: PlayerInputState = {
        throttle: this.keys.has('KeyW') || (!this.config.splitScreen && this.keys.has('ArrowUp')),
        brake: this.keys.has('KeyS') || (!this.config.splitScreen && this.keys.has('ArrowDown')),
        steerLeft: this.keys.has('KeyA') || (!this.config.splitScreen && this.keys.has('ArrowLeft')),
        steerRight: this.keys.has('KeyD') || (!this.config.splitScreen && this.keys.has('ArrowRight')),
        shiftUp: this.shiftUpQueue,
        shiftDown: this.shiftDownQueue,
        drsToggle: this.drsToggleQueue,
      };
      this.shiftUpQueue = false;
      this.shiftDownQueue = false;
      this.drsToggleQueue = false;

      p1AudioRes = stepPlayerCar(this.playerCar, p1Input, dt, this.track, {
        difficulty: this.config.settings.difficulty,
        autoBrake: this.config.settings.autoBrake,
        steeringSensitivity: this.config.settings.steeringSensitivity,
        transmission: this.config.settings.transmission,
        tractionControl: this.config.settings.tractionControl,
        absAssist: this.config.settings.absAssist,
        upgrades: this.config.upgrades,
        tuning: this.config.tuning,
        weather: this.config.weather,
        wetness: this.wetness,
        flagState: this.flagState,
        canMove,
        onCollision: (dmg, pos, heavy) => {
          this.audio.playCollision(dmg / 300);
          this.spawnBurst(pos, heavy ? 22 : 10, 0xfbbf24, heavy ? 16 : 9);
        },
        onShift: () => this.audio.playShift(),
        onPitFinish: this.handlePitCompletion,
      });

      if (this.player2Car) {
        const p2Input: PlayerInputState = {
          throttle: this.keys.has('ArrowUp'),
          brake: this.keys.has('ArrowDown'),
          steerLeft: this.keys.has('ArrowLeft'),
          steerRight: this.keys.has('ArrowRight'),
          shiftUp: false,
          shiftDown: false,
          drsToggle: false,
        };
        stepPlayerCar(this.player2Car, p2Input, dt, this.track, {
          difficulty: this.config.settings.difficulty,
          autoBrake: this.config.settings.autoBrake,
          steeringSensitivity: this.config.settings.steeringSensitivity,
          transmission: 'AUTO',
          tractionControl: true,
          absAssist: true,
          upgrades: this.config.upgrades,
          tuning: this.config.tuning,
          weather: this.config.weather,
          wetness: this.wetness,
          flagState: this.flagState,
          canMove,
          onCollision: (_dmg, pos) => this.spawnBurst(pos, 10, 0xfbbf24, 10),
          onShift: () => {},
          onPitFinish: this.handlePitCompletion,
        });
      }
    }

    // Step all AI cars (in Team Principal mode, this includes BOTH managed team cars!)
    for (const car of this.cars) {
      if (car.isPlayer) continue;
      stepAICar(car, this.cars, dt, this.track, {
        difficulty: this.config.settings.difficulty,
        wetness: this.wetness,
        flagState: this.flagState,
        canMove,
        totalLaps: this.config.settings.raceLaps,
        onPitBoxAnnounce: (c, reason) => {
          this.pushPitEvent(c.id, c.code, `${c.code} — BOX THIS LAP (${reason})`, 'BOX');
          if (c.isManagedTeam) {
            this.emitRadio(`box-${c.id}-${c.lap}`, `${c.name}: Copy, boxing this lap (${reason}).`, 'ALERT', c.code, true);
          }
        },
        onPitFinish: this.handlePitCompletion,
      });
    }

    // Car-to-car collisions (both Driver & AI cars can sustain 0-1000 damage!)
    resolveCarToCarCollisions(this.cars, this.config.settings.difficulty, (car, dmg, pos) => {
      if (car.id === this.focusedCar.id || car.isManagedTeam) {
        this.audio.playCollision(dmg / 260);
      }
      this.spawnBurst(pos, 14, 0xfacc15, 12);
      if (car.dnf) {
        this.pushPitEvent(car.id, car.code, `${car.code} — RETIRED (CRITICAL DAMAGE)`, 'RETIRE');
        if (car.isManagedTeam) {
          this.emitRadio(`dnf-${car.id}`, `${car.name} has retired with critical damage!`, 'ALERT', 'RACE CONTROL', true);
        }
      }
    });

    // Check Finish Condition
    const targetLaps = this.config.settings.raceLaps;
    const managedCars = this.cars.filter((c) => c.isManagedTeam);

    for (const car of this.cars) {
      if (!car.finished && !car.dnf && car.lap > targetLaps) {
        car.finished = true;
        car.finishTimeMs = this.simTime * 1000;

        const shouldTriggerEnd =
          this.config.gameMode === 'DRIVER'
            ? this.playerCar && car.id === this.playerCar.id
            : managedCars.every((mc) => mc.finished || mc.dnf);

        if (shouldTriggerEnd && !this.finishNotified) {
          this.finishNotified = true;
          this.flagState = 'CHECKERED';
          this.countdownState = 'FINISHED';
          this.emitRadio('checkered', 'Checkered flag! Great job by the entire team.', 'INFO');
          const board = this.buildLeaderboard();
          const fastest = this.findFastestLapDriverId();
          window.setTimeout(() => {
            if (!this.destroyed) {
              this.callbacks.onRaceFinish(board, fastest);
            }
          }, 1800);
        }
      }
    }

    // Check DNF Retirement Condition (1000 Critical Damage)
    if (this.config.gameMode === 'DRIVER' && this.playerCar && this.playerCar.dnf && !this.dnfNotified) {
      this.dnfNotified = true;
      this.audio.updateDrivingAudio(0, 15000, 0, 0, false);
      this.callbacks.onDNF(this.playerCar.dnfReason || 'CRITICAL DAMAGE', this.playerCar.damage);
    } else if (
      this.config.gameMode === 'TEAM_PRINCIPAL' &&
      managedCars.length > 0 &&
      managedCars.every((mc) => mc.dnf) &&
      !this.dnfNotified
    ) {
      this.dnfNotified = true;
      this.audio.updateDrivingAudio(0, 15000, 0, 0, false);
      this.callbacks.onDNF('BOTH TEAM CARS RETIRED (CRITICAL DAMAGE)', 1000);
    }

    // Update 3D Visuals
    for (const car of this.cars) {
      const rig = this.carRigs.get(car.id);
      if (!rig) continue;

      const jackLift = car.inPitBox && car.pitTimer > 0.3 && car.pitTimer < car.pitDuration - 0.3 ? 0.14 : 0;
      rig.root.position.set(car.x, jackLift, car.z);
      rig.root.rotation.y = car.heading;
      rig.chassisGroup.rotation.x = car.pitch;
      rig.chassisGroup.rotation.z = car.roll;

      rig.frontLeftSteer.rotation.y = car.steerAngle;
      rig.frontRightSteer.rotation.y = car.steerAngle;
      for (const wg of rig.wheelSpinGroups) {
        wg.rotation.x = -car.wheelSpin;
      }

      rig.steeringWheelGroup.rotation.z = car.steerAngle * 1.65;
      rig.drsFlap.rotation.x = car.drsOpen ? 0.05 : 0.42;
      rig.rainLightMat.emissiveIntensity =
        this.wetness > 0.25 || this.config.weather === 'NIGHT'
          ? 0.8 + Math.sin(this.simTime * 16) * 0.8
          : 0.15;

      if (car.speed > 18 && this.wetness > 0.25 && Math.random() < 0.35) {
        _vec3.set(
          car.x + Math.sin(car.heading) * 2.1,
          0.35,
          car.z + Math.cos(car.heading) * 2.1,
        );
        this.spawnBurst(_vec3, 1, 0xcbd5e1, 3.2);
      } else if (car.id === this.focusedCar.id && p1AudioRes.tireSlip > 0.45 && Math.random() < 0.5) {
        _vec3.set(
          car.x + Math.sin(car.heading) * 1.9,
          0.25,
          car.z + Math.cos(car.heading) * 1.9,
        );
        this.spawnBurst(_vec3, 1, 0xe2e8f0, 2.2);
      }
    }

    // Pit Crew Animation when any managed/player car is in pit box
    const pitBoxCar = this.cars.find((c) => (c.isPlayer || c.isManagedTeam) && c.inPitBox);
    if (pitBoxCar) {
      const prog = Math.min(1, pitBoxCar.pitTimer / pitBoxCar.pitDuration);
      this.pitCrew.setActiveState(prog, true, pitBoxCar.pendingPitCompound);
      if (Math.random() < 0.22 && prog > 0.2 && prog < 0.8) {
        this.audio.playPitWheelGun();
      }
    } else {
      this.pitCrew.setActiveState(0, false, this.focusedCar.pendingPitCompound);
    }

    // Safety Car positioning
    const leaderboard = this.buildLeaderboard();
    if (this.flagState === 'SAFETY_CAR' && this.safetyCarRig.root.visible) {
      const p1 = this.cars.find((c) => c.id === leaderboard[0]?.driverId) || this.focusedCar;
      const scSampleIdx = (p1.sampleIndex + 18) % this.track.samples.length;
      const scS = this.track.samples[scSampleIdx];
      this.safetyCarRig.root.position.set(scS.pos.x, 0, scS.pos.z);
      this.safetyCarRig.root.rotation.y = Math.atan2(-scS.tangent.x, -scS.tangent.z);
    }

    // Cockpit LCD update on focused car
    const fRig = this.carRigs.get(this.focusedCar.id);
    const focusedPos = leaderboard.find((e) => e.driverId === this.focusedCar.id)?.position || 1;
    if (fRig) {
      updateCockpitDisplay(fRig, {
        speedKmh: Math.abs(this.focusedCar.speed) * 3.6,
        gear: this.focusedCar.gear,
        rpm: this.focusedCar.rpm,
        maxRpm: this.focusedCar.maxRpm,
        tireCompound: this.focusedCar.tireCompound,
        tireWear: this.focusedCar.tireWear,
        fuelKg: this.focusedCar.fuelKg,
        position: focusedPos,
        damage: this.focusedCar.damage,
      });
    }

    // Driver Mode Contextual Radio Messages
    if (canMove && this.config.gameMode === 'DRIVER' && this.playerCar && !this.playerCar.dnf) {
      if (focusedPos === 1 && this.lastLeaderId !== this.playerCar.id && this.playerCar.lap >= 1) {
        this.emitRadio(`p1-${this.playerCar.lap}`, "You're P1! Keep your head down and manage the gap.", 'INFO', 'RACE ENGINEER', true);
      }
      this.lastLeaderId = leaderboard[0]?.driverId || '';

      if (this.playerCar.tireWear > 55) {
        this.emitRadio('tire-watch', 'Watch your tires — surface temperatures and wear are climbing.', 'WARN');
      }
      if (
        (this.playerCar.tireWear > 70 || this.playerCar.lap === this.config.strategy.pitLap) &&
        this.playerCar.pitStops === 0 &&
        this.config.session === 'RACE' &&
        targetLaps > 2
      ) {
        this.emitRadio('box-box', 'Box, box! Pit window is open, come in this lap.', 'ALERT');
      }
      if (this.playerCar.lap === targetLaps && targetLaps > 1) {
        this.emitRadio('final-lap', 'Final lap! Bring it home!', 'INFO');
      }
    }

    this.stepParticles(dt);

    // Replay recording
    this.replayCaptureTimer += dt;
    if (this.replayCaptureTimer >= 0.066) {
      this.replayCaptureTimer = 0;
      if (this.replayFrames.length > 450) this.replayFrames.shift();
      this.replayFrames.push({
        time: this.simTime,
        cars: this.cars.map((c) => ({
          x: c.x,
          y: c.y,
          z: c.z,
          heading: c.heading,
          pitch: c.pitch,
          roll: c.roll,
          steer: c.steerAngle,
          wheelSpin: c.wheelSpin,
        })),
      });
    }

    // Audio
    this.audio.updateDrivingAudio(
      this.focusedCar.rpm,
      this.focusedCar.maxRpm,
      this.config.gameMode === 'DRIVER' ? p1AudioRes.throttleAmount : 0.45,
      this.config.gameMode === 'DRIVER' ? p1AudioRes.tireSlip : 0,
      !this.paused && !this.focusedCar.dnf && !this.isPostRaceReplay,
    );

    // Telemetry emit (~20Hz)
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.05) {
      this.telemetryTimer = 0;
      this.emitTelemetry(leaderboard, focusedPos);
    }
  }

  private stepParticles(dt: number): void {
    let aliveCount = 0;
    for (let i = this.fxParticles.length - 1; i >= 0; i--) {
      const p = this.fxParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.fxParticles.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;

      _dummy.position.set(p.x, p.y, p.z);
      const s = 1 - p.life / p.maxLife;
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.fxInstanced.setMatrixAt(aliveCount, _dummy.matrix);
      _color.setHex(p.color);
      this.fxInstanced.setColorAt(aliveCount, _color);
      aliveCount++;
    }
    this.fxInstanced.count = aliveCount;
    this.fxInstanced.instanceMatrix.needsUpdate = true;
    if (this.fxInstanced.instanceColor) this.fxInstanced.instanceColor.needsUpdate = true;

    if (this.rainPoints.visible) {
      this.rainPoints.position.set(this.focusedCar.x, 0, this.focusedCar.z);
      const posAttr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const dropSpeed = this.config.weather === 'HEAVY_RAIN' ? 38 : 26;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dropSpeed * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 28;
      }
      posAttr.needsUpdate = true;
    }
  }

  private positionCameraForCar(cam: THREE.PerspectiveCamera, car: CarSimState, mode: CameraMode, dt: number): void {
    const fwdX = -Math.sin(car.heading);
    const fwdZ = -Math.cos(car.heading);
    const rightX = Math.cos(car.heading);
    const rightZ = -Math.sin(car.heading);

    const speedRatio = Math.min(1, Math.abs(car.speed) / 92);

    if (mode === 'COCKPIT') {
      _camPos.set(car.x - fwdX * 0.06, car.y + 0.78, car.z - fwdZ * 0.06);
      _camLook.set(car.x + fwdX * 22, car.y + 0.58, car.z + fwdZ * 22);
      cam.position.copy(_camPos);
      cam.lookAt(_camLook);
      cam.fov = 68 + speedRatio * 7;
    } else if (mode === 'TCAM') {
      _camPos.set(car.x - fwdX * 0.55, car.y + 1.24, car.z - fwdZ * 0.55);
      _camLook.set(car.x + fwdX * 24, car.y + 0.45, car.z + fwdZ * 24);
      cam.position.copy(_camPos);
      cam.lookAt(_camLook);
      cam.fov = 66 + speedRatio * 8;
    } else if (mode === 'NOSE') {
      _camPos.set(car.x + fwdX * 2.15, car.y + 0.42, car.z + fwdZ * 2.15);
      _camLook.set(car.x + fwdX * 25, car.y + 0.35, car.z + fwdZ * 25);
      cam.position.copy(_camPos);
      cam.lookAt(_camLook);
      cam.fov = 72 + speedRatio * 10;
    } else if (mode === 'SIDE') {
      _camPos.set(car.x + rightX * 2.6 - fwdX * 1.4, car.y + 0.85, car.z + rightZ * 2.6 - fwdZ * 1.4);
      _camLook.set(car.x + fwdX * 12, car.y + 0.45, car.z + fwdZ * 12);
      cam.position.lerp(_camPos, Math.min(1, 14 * dt));
      cam.lookAt(_camLook);
      cam.fov = 64 + speedRatio * 6;
    } else if (mode === 'BROADCAST') {
      let bestCam = this.track.broadcastCameras[0];
      let bestDist = Infinity;
      for (const bc of this.track.broadcastCameras) {
        const d = (bc.x - car.x) ** 2 + (bc.z - car.z) ** 2;
        if (d < bestDist) {
          bestDist = d;
          bestCam = bc;
        }
      }
      cam.position.copy(bestCam);
      cam.lookAt(car.x, car.y + 0.6, car.z);
      cam.fov = 44;
    } else if (mode === 'REPLAY') {
      const orbitAngle = this.simTime * 0.45;
      _camPos.set(
        car.x + Math.cos(orbitAngle) * 8.5,
        car.y + 2.6,
        car.z + Math.sin(orbitAngle) * 8.5,
      );
      cam.position.lerp(_camPos, Math.min(1, 8 * dt));
      cam.lookAt(car.x, car.y + 0.5, car.z);
      cam.fov = 56;
    } else {
      _camPos.set(car.x - fwdX * 6.8, car.y + 2.45, car.z - fwdZ * 6.8);
      _camLook.set(car.x + fwdX * 10, car.y + 0.65, car.z + fwdZ * 10);
      cam.position.lerp(_camPos, Math.min(1, 12 * dt));
      cam.lookAt(_camLook);
      cam.fov = 62 + speedRatio * 11;
    }

    cam.updateProjectionMatrix();
  }

  private renderFrame(dt: number): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.sunLight.position.set(this.focusedCar.x + 80, 140, this.focusedCar.z + 60);
    this.sunLight.target.position.set(this.focusedCar.x, 0, this.focusedCar.z);
    this.sunLight.target.updateMatrixWorld();

    if (this.config.splitScreen && this.player2Car && this.playerCar && !this.isPostRaceReplay) {
      this.renderer.setScissorTest(true);
      const halfH = Math.floor(h / 2);

      this.camera.aspect = w / halfH;
      this.positionCameraForCar(this.camera, this.playerCar, this.cameraMode, dt);
      this.renderer.setViewport(0, halfH, w, halfH);
      this.renderer.setScissor(0, halfH, w, halfH);
      this.renderer.render(this.scene, this.camera);

      this.cameraP2.aspect = w / halfH;
      this.positionCameraForCar(this.cameraP2, this.player2Car, 'CHASE', dt);
      this.renderer.setViewport(0, 0, w, halfH);
      this.renderer.setScissor(0, 0, w, halfH);
      this.renderer.render(this.scene, this.cameraP2);

      this.renderer.setScissorTest(false);
    } else {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.camera.aspect = w / h;

      if (this.isPostRaceReplay && this.replayFrames.length > 0) {
        const rf = this.replayFrames[this.replayPlaybackIdx];
        const fc = rf.cars[this.cars.indexOf(this.focusedCar)];
        if (fc) {
          const fakeCar = { ...this.focusedCar, x: fc.x, y: fc.y, z: fc.z, heading: fc.heading };
          this.positionCameraForCar(this.camera, fakeCar, 'REPLAY', dt);
        }
      } else {
        this.positionCameraForCar(this.camera, this.focusedCar, this.cameraMode, dt);
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  private buildLeaderboard(): LeaderboardEntry[] {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
      if (a.finished && b.finished) return (a.finishTimeMs || 0) - (b.finishTimeMs || 0);
      return b.totalProgress - a.totalProgress;
    });

    const leaderProg = sorted[0]?.totalProgress || 0;
    const avgLapTimeSec = (this.config.circuit.lengthKm / 215) * 3600;
    const totalLaps = this.config.settings.raceLaps;

    return sorted.map((c, idx) => {
      const prevProg = idx > 0 ? sorted[idx - 1].totalProgress : c.totalProgress;
      const winStart = Math.max(1, c.aiPitTargetLap - 1);
      const winEnd = Math.min(totalLaps, c.aiPitTargetLap + 1);
      return {
        driverId: c.id,
        code: c.code,
        name: c.name,
        number: c.number,
        teamId: c.teamId,
        teamName: c.teamName,
        teamColor: c.teamColor,
        position: idx + 1,
        lap: Math.max(1, c.lap),
        speedKmh: Math.round(Math.abs(c.speed) * 3.6),
        progress: c.totalProgress,
        gapSeconds: idx === 0 ? 0 : Math.max(0.08, (leaderProg - c.totalProgress) * avgLapTimeSec),
        intervalSeconds: idx === 0 ? 0 : Math.max(0.05, (prevProg - c.totalProgress) * avgLapTimeSec),
        lastLapMs: c.lastLapMs,
        bestLapMs: c.bestLapMs,
        tireCompound: c.tireCompound,
        tireWear: c.tireWear,
        tireTemp: Math.round(c.tireTemp),
        fuelKg: c.fuelKg,
        damage: c.damage,
        damageSeverity: getDamageSeverity(c.damage),
        inPit: c.inPitLane || c.inPitBox,
        inPitBox: c.inPitBox,
        pitStops: c.pitStops,
        pitWindow: [winStart, winEnd],
        strategyLabel: `${c.aiStrategyType.replace('_', ' ')} (Lap ${c.aiPitTargetLap})`,
        paceCommand: c.paceCommand,
        instruction: c.instruction,
        pendingPitCompound: c.pendingPitCompound,
        pitStatusText: c.dnf ? 'DNF' : c.inPitBox ? 'SERVICING' : c.pitStatusText,
        dnf: c.dnf,
        dnfReason: c.dnfReason,
        isPlayer: c.isPlayer && !c.isPlayer2,
        isPlayer2: c.isPlayer2,
        isManagedTeam: c.isManagedTeam,
      };
    });
  }

  private buildStrategyRecommendations(managedEntries: LeaderboardEntry[]): StrategyRecommendation[] {
    const recs: StrategyRecommendation[] = [];
    for (const d of managedEntries) {
      if (d.dnf) continue;
      if (this.wetness > 0.55 && d.tireCompound !== 'WET') {
        recs.push({
          id: `rec-wet-${d.driverId}`,
          driverId: d.driverId,
          driverCode: d.code,
          title: `${d.code}: Heavy Rain — Box for Full Wet`,
          detail: 'Standing water on circuit. Slick/Inter tires losing grip rapidly.',
          suggestedAction: 'SWITCH_WET',
          suggestedCompound: 'WET',
        });
      } else if (this.wetness > 0.22 && this.wetness <= 0.55 && d.tireCompound !== 'INTERMEDIATE') {
        recs.push({
          id: `rec-inter-${d.driverId}`,
          driverId: d.driverId,
          driverCode: d.code,
          title: `${d.code}: Damp Track — Switch to Intermediates`,
          detail: 'Light rain is reducing slick grip. Intermediate compound is optimal.',
          suggestedAction: 'SWITCH_INTER',
          suggestedCompound: 'INTERMEDIATE',
        });
      } else if (d.damage >= 380) {
        recs.push({
          id: `rec-dmg-${d.driverId}`,
          driverId: d.driverId,
          driverCode: d.code,
          title: `${d.code}: High Damage (${Math.round(d.damage)}/1000) — Pit for -400 Repair`,
          detail: 'A pit stop repairs 400 damage points and protects from 1000 DNF.',
          suggestedAction: 'PIT_NOW',
          suggestedCompound: 'MEDIUM',
        });
      } else if (d.tireWear >= 65) {
        recs.push({
          id: `rec-wear-${d.driverId}`,
          driverId: d.driverId,
          driverCode: d.code,
          title: `${d.code}: High Tire Wear (${Math.round(d.tireWear)}%) — Pit Window Open`,
          detail: 'Box this lap for fresh rubber or switch driver to Conserve.',
          suggestedAction: 'PIT_NOW',
          suggestedCompound: d.tireCompound === 'SOFT' ? 'MEDIUM' : 'SOFT',
        });
      }
    }

    if (
      managedEntries.length === 2 &&
      !managedEntries[0].dnf &&
      !managedEntries[1].dnf &&
      Math.abs(managedEntries[0].intervalSeconds) < 1.2 &&
      managedEntries[1].tireWear + 15 < managedEntries[0].tireWear
    ) {
      recs.push({
        id: 'rec-team-orders',
        driverId: managedEntries[0].driverId,
        driverCode: managedEntries[0].code,
        title: `Team Orders: Swap ${managedEntries[0].code} & ${managedEntries[1].code}`,
        detail: `${managedEntries[1].code} has fresher tires and is closing rapidly behind ${managedEntries[0].code}.`,
        suggestedAction: 'TEAM_ORDERS',
      });
    }

    return recs;
  }

  private findFastestLapDriverId(): string | null {
    let bestId: string | null = null;
    let bestMs = Infinity;
    for (const c of this.cars) {
      if (c.bestLapMs !== null && c.bestLapMs < bestMs) {
        bestMs = c.bestLapMs;
        bestId = c.id;
      }
    }
    return bestId;
  }

  private emitTelemetry(leaderboard: LeaderboardEntry[], focusedPos: number): void {
    const c = this.focusedCar;
    const curLap = Math.max(1, c.lap);
    const totalLaps = this.config.settings.raceLaps;
    const winStart = Math.max(1, c.aiPitTargetLap - 1);
    const winEnd = Math.min(totalLaps, c.aiPitTargetLap + 1);

    let pitSuggestion = 'Pace & tire temps nominal.';
    if (this.wetness > 0.5 && c.tireCompound !== 'WET') {
      pitSuggestion = 'Heavy rain! Box for Full Wet tires.';
    } else if (this.wetness > 0.2 && this.wetness <= 0.5 && c.tireCompound !== 'INTERMEDIATE') {
      pitSuggestion = 'Damp track — switch to Intermediates.';
    } else if (c.damage >= 400) {
      pitSuggestion = `Damage ${Math.round(c.damage)}/1000 — Box to repair 400 damage!`;
    } else if (c.tireWear > 68) {
      pitSuggestion = `High tire wear (${Math.round(c.tireWear)}%) — Box for ${c.pendingPitCompound}.`;
    } else if (curLap >= winStart && curLap <= winEnd && c.pitStops === 0) {
      pitSuggestion = `Pit window open (Lap ${winStart}-${winEnd}). Target: ${c.pendingPitCompound}.`;
    }

    const managedDrivers = leaderboard.filter((e) => e.isManagedTeam);
    const strategyRecommendations = this.buildStrategyRecommendations(managedDrivers);

    const p2 = this.player2Car
      ? {
          speedKmh: Math.round(Math.abs(this.player2Car.speed) * 3.6),
          gear: this.player2Car.gear,
          rpm: Math.round(this.player2Car.rpm),
          lap: Math.max(1, this.player2Car.lap),
          position: leaderboard.find((e) => e.driverId === this.player2Car!.id)?.position || 2,
          damage: this.player2Car.damage,
          tireCompound: this.player2Car.tireCompound,
          tireWear: this.player2Car.tireWear,
        }
      : undefined;

    this.callbacks.onTelemetry({
      gameMode: this.config.gameMode,
      managedTeamId: this.config.playerTeamId,
      focusedDriverId: this.focusedCar.id,
      position: focusedPos,
      totalCars: this.cars.length,
      lap: Math.min(totalLaps, curLap),
      totalLaps,
      speedKmh: Math.round(Math.abs(c.speed) * 3.6),
      rpm: Math.round(c.rpm),
      maxRpm: c.maxRpm,
      gear: c.gear,
      throttle: this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0,
      brake: this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0,
      steerAngle: c.steerAngle,
      tireCompound: c.tireCompound,
      tireWear: c.tireWear,
      tireTemp: Math.round(c.tireTemp),
      fuelKg: c.fuelKg,
      fuelMaxKg: 110,
      fuelMode: c.fuelMode,
      damage: c.damage,
      damageSeverity: getDamageSeverity(c.damage),
      currentLapMs: c.currentLapMs,
      bestLapMs: c.bestLapMs,
      lastLapMs: c.lastLapMs,
      sectorsMs: [...c.sectorsMs],
      bestSectorsMs: [...c.bestSectorsMs],
      flagState: this.flagState,
      inPitLane: c.inPitLane,
      inPitBox: c.inPitBox,
      pitProgress: c.inPitBox ? Math.min(1, c.pitTimer / c.pitDuration) : 0,
      pitSpeedLimitKmh: 80,
      autoBrakeActive: c.autoBrakeActive,
      autoBrakeLevel: this.config.settings.autoBrake,
      drsAvailable: Math.abs(this.track.samples[c.sampleIndex].curvature) < 0.0035 && this.wetness < 0.35,
      drsOpen: c.drsOpen,
      recommendedPitWindow: [winStart, winEnd],
      pitSuggestion,
      countdownState: this.countdownState,
      sessionTimerSec: this.simTime,
      weather: this.config.weather,
      wetness: this.wetness,
      dnf: c.dnf,
      dnfReason: c.dnfReason,
      session: this.config.session,
      leaderboard,
      managedDrivers,
      strategyRecommendations,
      pitFeed: [...this.pitFeed],
      latestRepair: this.latestRepair,
      playerMapPos: { x: c.x, z: c.z, heading: c.heading },
      allCarMapPositions: this.cars
        .filter((other) => !other.dnf)
        .map((other) => ({
          driverId: other.id,
          code: other.code,
          x: other.x,
          z: other.z,
          color: other.teamColor,
          isPlayer: other.id === this.focusedCar.id,
          isManaged: other.isManagedTeam,
          isPlayer2: other.isPlayer2,
        })),
      p2Telemetry: p2,
    });
  }

  // Public Controls (Driver Mode & Team Principal Mode)
  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['CHASE', 'TCAM', 'COCKPIT', 'NOSE', 'SIDE', 'BROADCAST', 'REPLAY'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    return next;
  }

  public setFocusedDriver(driverId: string): void {
    const found = this.cars.find((c) => c.id === driverId);
    if (found) this.focusedCar = found;
  }

  public setDriverPace(driverId: string, pace: PaceCommand): void {
    const car = this.cars.find((c) => c.id === driverId);
    if (!car) return;
    car.paceCommand = pace;
    const firstName = car.name.split(' ')[0];
    const ack =
      pace === 'FULL_PUSH'
        ? `Understood. Full push now!`
        : pace === 'PUSH'
        ? `Copy, pushing harder.`
        : pace === 'CONSERVE'
        ? `Copy that, managing the tires.`
        : pace === 'SAVE_FUEL'
        ? `Understood, lifting and coasting to save fuel.`
        : `Roger, returning to standard race pace.`;
    this.emitRadio(`cmd-pace-${driverId}-${Date.now()}`, `${firstName}, switch to ${pace.replace('_', ' ')}.`, 'INFO', 'RACE ENGINEER', true);
    this.emitRadio(`ack-pace-${driverId}-${Date.now()}`, ack, 'INFO', car.code, true);
  }

  public setDriverInstruction(driverId: string, instr: DriverInstruction): void {
    const car = this.cars.find((c) => c.id === driverId);
    if (!car) return;

    const firstName = car.name.split(' ')[0];

    if (instr === 'PIT_NEXT_LAP') {
      car.pitNextLapQueued = true;
      car.instruction = 'PIT_NEXT_LAP';
      car.pitStatusText = 'PIT NEXT LAP';
      this.emitRadio(`cmd-pitnext-${driverId}-${Date.now()}`, `${firstName}, prepare to box next lap.`, 'WARN', 'RACE ENGINEER', true);
      this.emitRadio(`ack-pitnext-${driverId}-${Date.now()}`, `Copy, boxing next time by.`, 'INFO', car.code, true);
      return;
    }

    car.pitNextLapQueued = false;
    car.instruction = instr;

    if (instr === 'PIT_THIS_LAP') {
      car.pitReason = 'TEAM ORDER';
      car.pitStatusText = 'BOX THIS LAP';
      this.pushPitEvent(car.id, car.code, `${car.code} — BOX THIS LAP`, 'BOX');
      this.emitRadio(`cmd-box-${driverId}-${Date.now()}`, `${firstName}, box this lap! Box, box.`, 'ALERT', 'RACE ENGINEER', true);
      this.emitRadio(`ack-box-${driverId}-${Date.now()}`, `Copy. Box, box!`, 'ALERT', car.code, true);
    } else if (instr === 'STAY_OUT') {
      car.pitStatusText = 'STAYING OUT';
      this.pushPitEvent(car.id, car.code, `${car.code} — STAYING OUT`, 'STAY_OUT');
      this.emitRadio(`cmd-stay-${driverId}-${Date.now()}`, `${firstName}, stay out, stay out!`, 'WARN', 'RACE ENGINEER', true);
      this.emitRadio(`ack-stay-${driverId}-${Date.now()}`, `Understood, staying out on track.`, 'INFO', car.code, true);
    } else if (instr === 'LET_TEAMMATE_THROUGH') {
      this.emitRadio(`cmd-swap-${driverId}-${Date.now()}`, `${firstName}, please let your teammate through cleanly.`, 'WARN', 'RACE ENGINEER', true);
      this.emitRadio(`ack-swap-${driverId}-${Date.now()}`, `Copy, letting teammate past.`, 'INFO', car.code, true);
    } else if (instr === 'DEFEND') {
      this.emitRadio(`cmd-def-${driverId}-${Date.now()}`, `${firstName}, defend position! Keep them behind.`, 'WARN', 'RACE ENGINEER', true);
      this.emitRadio(`ack-def-${driverId}-${Date.now()}`, `Copy, defending hard.`, 'INFO', car.code, true);
    } else if (instr === 'ATTACK') {
      this.emitRadio(`cmd-att-${driverId}-${Date.now()}`, `${firstName}, attack the car ahead!`, 'INFO', 'RACE ENGINEER', true);
      this.emitRadio(`ack-att-${driverId}-${Date.now()}`, `Understood, hunting them down.`, 'INFO', car.code, true);
    } else if (instr === 'HOLD') {
      this.emitRadio(`cmd-hold-${driverId}-${Date.now()}`, `${firstName}, hold position and bring it home safely.`, 'INFO', 'RACE ENGINEER', true);
      this.emitRadio(`ack-hold-${driverId}-${Date.now()}`, `Copy, holding position.`, 'INFO', car.code, true);
    }
  }

  public setDriverPitCompound(driverId: string, compound: TireCompound): void {
    const car = this.cars.find((c) => c.id === driverId);
    if (!car) return;
    car.pendingPitCompound = compound;
    this.emitRadio(
      `pit-choice-${driverId}-${compound}-${Date.now()}`,
      `Copy that, preparing ${compound} tires for ${car.code}'s next pit stop.`,
      'INFO',
      'RACE ENGINEER',
      true,
    );
  }

  public setNextPitCompound(compound: TireCompound): void {
    if (this.playerCar) {
      this.setDriverPitCompound(this.playerCar.id, compound);
    } else {
      this.setDriverPitCompound(this.focusedCar.id, compound);
    }
  }

  public setFuelMode(mode: FuelMode): void {
    const target = this.playerCar || this.focusedCar;
    target.fuelMode = mode;
    this.emitRadio(`fuel-${mode}`, `Engine mode switched to ${mode}.`, 'INFO', 'RACE ENGINEER', true);
  }

  public requestPitNow(): void {
    if (this.playerCar) {
      this.pushPitEvent(this.playerCar.id, this.playerCar.code, `${this.playerCar.code} — BOX THIS LAP`, 'BOX');
      this.emitRadio('box-request', 'Box this lap! Pit crew is ready — stop on your pit box.', 'ALERT', 'RACE ENGINEER', true);
    }
  }

  public askStrategy(): void {
    const c = this.playerCar || this.focusedCar;
    const msg =
      c.damage >= 400
        ? `Damage is ${Math.round(c.damage)}/1000. Pit stop will repair 400 damage.`
        : c.tireWear > 60
        ? `Tires at ${Math.round(c.tireWear)}% wear. Box within 1-2 laps for ${c.pendingPitCompound}.`
        : `Tires holding at ${Math.round(c.tireWear)}% wear. Stay out and push!`;
    this.emitRadio('ask-strat', msg, 'INFO', 'RACE ENGINEER', true);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public updateSettings(s: GameSettings): void {
    this.config.settings = s;
    this.audio.setVolumes(s.masterVolume, s.engineVolume, s.musicVolume);
  }

  public startPostRaceReplay(): void {
    this.isPostRaceReplay = true;
    this.replayPlaybackIdx = 0;
    this.paused = false;
  }

  public getTrackOutlinePoints(): Array<{ x: number; z: number }> {
    const pts: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < this.track.samples.length; i += 12) {
      pts.push({ x: this.track.samples[i].pos.x, z: this.track.samples[i].pos.z });
    }
    return pts;
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);

    this.audio.dispose();
    this.track.dispose();
    this.pitCrew.dispose();
    this.safetyCarRig.dispose();
    this.carRigs.forEach((r) => r.dispose());
    this.carRigs.clear();

    this.fxInstanced.geometry.dispose();
    (this.fxInstanced.material as THREE.Material).dispose();
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
