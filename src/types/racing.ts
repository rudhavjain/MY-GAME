export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';
export type AutoBrakeLevel = 'OFF' | 'LOW' | 'MEDIUM' | 'HIGH';
export type TireCompound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET';
export type CameraMode = 'COCKPIT' | 'TCAM' | 'CHASE' | 'NOSE' | 'SIDE' | 'BROADCAST' | 'REPLAY';
export type WeatherType = 'CLEAR' | 'SUNSET' | 'NIGHT' | 'LIGHT_RAIN' | 'HEAVY_RAIN';
export type WeekendSession = 'FP1' | 'FP2' | 'FP3' | 'Q1' | 'Q2' | 'Q3' | 'RACE';
export type FuelMode = 'LEAN' | 'STANDARD' | 'RICH';
export type FlagState = 'GREEN' | 'YELLOW' | 'SAFETY_CAR' | 'CHECKERED';
export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH';
export type TransmissionMode = 'AUTO' | 'MANUAL';

export type GameMode = 'DRIVER' | 'TEAM_PRINCIPAL';

export type PaceCommand = 'FULL_PUSH' | 'PUSH' | 'STANDARD' | 'CONSERVE' | 'SAVE_FUEL';

export type DriverInstruction =
  | 'NONE'
  | 'DEFEND'
  | 'ATTACK'
  | 'HOLD'
  | 'LET_TEAMMATE_THROUGH'
  | 'PIT_THIS_LAP'
  | 'PIT_NEXT_LAP'
  | 'STAY_OUT';

export type AIStrategyType = 'ONE_STOP' | 'TWO_STOP' | 'UNDERCUT' | 'OVERCUT';

export type DamageSeverity =
  | 'MINOR'
  | 'MODERATE'
  | 'HEAVY'
  | 'SEVERE'
  | 'CRITICAL'
  | 'DNF';

export interface Team {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  identity: string;
  engineSupplier: string;
  powerRating: number; // 80 - 100
  aeroRating: number; // 80 - 100
  chassisRating: number; // 80 - 100
  pitCrewRating: number; // 80 - 100
  prestige: number; // 1 - 10
}

export interface Driver {
  id: string;
  name: string;
  code: string; // 3-letter broadcast code
  number: number;
  nationality: string;
  teamId: string;
  overallRating: number; // 70 - 99
  pace: number; // 0.88 - 1.03 (racing ability)
  consistency: number; // 0.80 - 0.99
  overtaking: number; // 70 - 99
  defending: number; // 70 - 99
  tireManagement: number; // 70 - 99
  qualifying: number; // 70 - 99
  wetSkill: number; // 0.85 - 0.99
  aggression: number; // 0.75 - 0.96
  helmetColor: string;
  visorColor?: string;
}

export interface CircuitPoint {
  x: number;
  y: number;
  z: number;
}

export interface CircuitDefinition {
  id: string;
  name: string;
  country: string;
  city: string;
  lengthKm: number;
  corners: number;
  description: string;
  theme: 'EUROPEAN' | 'HARBOR' | 'DESERT_NIGHT' | 'TECHNICAL';
  trackWidth: number;
  pitSide: 1 | -1;
  defaultWeather: WeatherType;
  controlPoints: CircuitPoint[];
  sectorSplits: [number, number];
}

export interface RaceStrategy {
  startingCompound: TireCompound;
  plannedStops: number;
  pitLap: number;
  alternativeCompound: TireCompound;
}

export interface TeamDriverSetup {
  driverId: string;
  strategy: RaceStrategy;
  initialPace: PaceCommand;
}

export interface CarUpgrades {
  engineLevel: number;
  aeroLevel: number;
  suspensionLevel: number;
  brakesLevel: number;
}

export interface CarTuning {
  frontWingAngle: number;
  rearWingAngle: number;
  suspensionStiffness: number;
  brakeBias: number;
  rideHeight: number;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  masterVolume: number;
  musicVolume: number;
  engineVolume: number;
  cameraMode: CameraMode;
  steeringSensitivity: number;
  difficulty: DifficultyLevel;
  autoBrake: AutoBrakeLevel;
  transmission: TransmissionMode;
  tractionControl: boolean;
  absAssist: boolean;
  raceLaps: number;
  aiCount: number; // 0 - 19
}

export interface RadioMessage {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
  priority: 'INFO' | 'WARN' | 'ALERT';
}

export interface PitRepairEvent {
  id: string;
  driverId: string;
  driverCode: string;
  driverName: string;
  compound: TireCompound;
  damageBefore: number;
  damageRepaired: number;
  damageAfter: number;
  reason: string;
  timestamp: number;
}

export interface PitStatusEvent {
  id: string;
  driverId: string;
  code: string;
  message: string;
  type: 'BOX' | 'COMPLETE' | 'STAY_OUT' | 'RETIRE';
  timestamp: number;
}

export interface StrategyRecommendation {
  id: string;
  driverId: string;
  driverCode: string;
  title: string;
  detail: string;
  suggestedAction: 'PIT_NOW' | 'SWITCH_INTER' | 'SWITCH_WET' | 'CONSERVE' | 'PUSH' | 'TEAM_ORDERS';
  suggestedCompound?: TireCompound;
}

export interface LeaderboardEntry {
  driverId: string;
  code: string;
  name: string;
  number: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  position: number;
  lap: number;
  speedKmh: number;
  progress: number;
  gapSeconds: number;
  intervalSeconds: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  tireCompound: TireCompound;
  tireWear: number;
  tireTemp: number;
  fuelKg: number;
  damage: number;
  damageSeverity: DamageSeverity;
  inPit: boolean;
  inPitBox: boolean;
  pitStops: number;
  pitWindow: [number, number];
  strategyLabel: string;
  paceCommand: PaceCommand;
  instruction: DriverInstruction;
  pendingPitCompound: TireCompound;
  pitStatusText: string;
  dnf: boolean;
  dnfReason: string;
  isPlayer: boolean;
  isPlayer2?: boolean;
  isManagedTeam: boolean;
}

export interface RaceTelemetry {
  gameMode: GameMode;
  managedTeamId: string;
  focusedDriverId: string;
  position: number;
  totalCars: number;
  lap: number;
  totalLaps: number;
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  throttle: number;
  brake: number;
  steerAngle: number;
  tireCompound: TireCompound;
  tireWear: number;
  tireTemp: number;
  fuelKg: number;
  fuelMaxKg: number;
  fuelMode: FuelMode;
  damage: number;
  damageSeverity: DamageSeverity;
  currentLapMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  sectorsMs: [number | null, number | null, number | null];
  bestSectorsMs: [number | null, number | null, number | null];
  flagState: FlagState;
  inPitLane: boolean;
  inPitBox: boolean;
  pitProgress: number;
  pitSpeedLimitKmh: number;
  autoBrakeActive: boolean;
  autoBrakeLevel: AutoBrakeLevel;
  drsAvailable: boolean;
  drsOpen: boolean;
  recommendedPitWindow: [number, number];
  pitSuggestion: string;
  countdownState: 'GRID' | 'LIGHTS_1' | 'LIGHTS_2' | 'LIGHTS_3' | 'LIGHTS_4' | 'LIGHTS_5' | 'RACING' | 'FINISHED';
  sessionTimerSec: number;
  weather: WeatherType;
  wetness: number;
  dnf: boolean;
  dnfReason: string;
  session: WeekendSession;
  leaderboard: LeaderboardEntry[];
  managedDrivers: LeaderboardEntry[];
  strategyRecommendations: StrategyRecommendation[];
  pitFeed: PitStatusEvent[];
  latestRepair: PitRepairEvent | null;
  playerMapPos: { x: number; z: number; heading: number };
  allCarMapPositions: Array<{
    driverId: string;
    code: string;
    x: number;
    z: number;
    color: string;
    isPlayer: boolean;
    isManaged: boolean;
    isPlayer2?: boolean;
  }>;
  p2Telemetry?: {
    speedKmh: number;
    gear: number;
    rpm: number;
    lap: number;
    position: number;
    damage: number;
    tireCompound: TireCompound;
    tireWear: number;
  };
}

export interface QualifyingResult {
  driverId: string;
  code: string;
  name: string;
  teamId: string;
  teamColor: string;
  q1Ms: number | null;
  q2Ms: number | null;
  q3Ms: number | null;
  gridPosition: number;
  isPlayer: boolean;
  isManaged?: boolean;
}

export interface RaceResultRecord {
  season: number;
  round: number;
  circuitId: string;
  circuitName: string;
  mode: GameMode;
  position: number;
  secondDriverPosition?: number;
  gridPosition: number;
  points: number;
  fastestLap: boolean;
  dnf: boolean;
  damage: number;
  weather: WeatherType;
}

export interface TeamOffer {
  teamId: string;
  salaryPerRace: number;
  objectivePosition: number;
  contractLength: number;
  message: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface CareerState {
  active: boolean;
  mode: GameMode;
  selectedDriverId: string; // real driver id or 'custom'
  driverName: string;
  driverCode: string;
  driverNumber: number;
  helmetColor: string;
  liveryAccent: string;
  teamId: string;
  season: number;
  round: number;
  reputation: number;
  credits: number;
  championshipsWon: number;
  constructorsTitlesWon: number;
  wins: number;
  podiums: number;
  poles: number;
  fastestLaps: number;
  racesCompleted: number;
  driverPoints: Record<string, number>;
  constructorPoints: Record<string, number>;
  upgrades: CarUpgrades;
  tuning: CarTuning;
  history: RaceResultRecord[];
  achievements: string[];
  pendingOffers: TeamOffer[];
  seasonObjective: string;
}

export interface ReplayFrame {
  time: number;
  cars: Array<{
    x: number;
    y: number;
    z: number;
    heading: number;
    pitch: number;
    roll: number;
    steer: number;
    wheelSpin: number;
  }>;
}
