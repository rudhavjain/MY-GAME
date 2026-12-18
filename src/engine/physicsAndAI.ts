import * as THREE from 'three';
import { TIRE_SPECS } from '../data/racingData';
import {
  AIStrategyType,
  AutoBrakeLevel,
  CarTuning,
  CarUpgrades,
  DamageSeverity,
  DifficultyLevel,
  DriverInstruction,
  FlagState,
  FuelMode,
  PaceCommand,
  TireCompound,
  WeatherType,
} from '../types/racing';
import { BuiltTrack } from './trackBuilder';

export interface PlayerInputState {
  throttle: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
  drsToggle: boolean;
}

export interface PitCompletionInfo {
  car: CarSimState;
  newCompound: TireCompound;
  damageBefore: number;
  damageRepaired: number;
  damageAfter: number;
  reason: string;
}

export interface CarSimState {
  id: string;
  code: string;
  name: string;
  number: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  isPlayer: boolean;
  isPlayer2?: boolean;
  isManagedTeam: boolean;

  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number; // m/s
  lateralVel: number;
  steerAngle: number;
  pitch: number;
  roll: number;
  wheelSpin: number;

  gear: number; // -1, 0, 1..8
  rpm: number;
  maxRpm: number;

  lap: number;
  sampleIndex: number;
  lastT: number;
  totalProgress: number; // lap + t
  finished: boolean;
  finishTimeMs: number | null;

  currentLapMs: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  currentSector: 0 | 1 | 2;
  sectorStartMs: number;
  sectorsMs: [number | null, number | null, number | null];
  bestSectorsMs: [number | null, number | null, number | null];

  tireCompound: TireCompound;
  tireWear: number; // 0 - 100
  tireTemp: number; // C
  fuelKg: number;
  fuelMode: FuelMode;

  damage: number; // 0 - 1000
  dnf: boolean;
  dnfReason: string;
  collisionCooldown: number;

  inPitLane: boolean;
  inPitBox: boolean;
  pitTimer: number;
  pitDuration: number;
  pitStops: number;
  pendingPitCompound: TireCompound;
  pitCompletedThisVisit: boolean;
  pitReason: string;
  pitStatusText: string;

  drsOpen: boolean;
  autoBrakeActive: boolean;

  // Driver skills & AI / Team Principal management state
  aiPace: number;
  overtakingSkill: number;
  defendingSkill: number;
  tireMgmtSkill: number;
  consistencySkill: number;
  wetSkill: number;

  aiTargetLane: number;
  aiStrategyType: AIStrategyType;
  aiPitTargetLap: number;
  paceCommand: PaceCommand;
  instruction: DriverInstruction;
  boxAnnouncedThisStint: boolean;
  pitNextLapQueued: boolean;
  outLapPushTimer: number;
}

export function getDamageSeverity(damage: number): DamageSeverity {
  if (damage >= 1000) return 'DNF';
  if (damage >= 800) return 'CRITICAL';
  if (damage >= 600) return 'SEVERE';
  if (damage >= 400) return 'HEAVY';
  if (damage >= 200) return 'MODERATE';
  return 'MINOR';
}

const MAX_SPEED_BY_GEAR = [0, 128, 174, 218, 256, 288, 314, 336, 355];

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function isInPitArc(t: number, pitStartT: number, pitEndT: number): boolean {
  return t >= pitStartT || t <= pitEndT;
}

function getPaceMultipliers(pace: PaceCommand): {
  speedMult: number;
  wearMult: number;
  fuelMult: number;
  tempDelta: number;
} {
  switch (pace) {
    case 'FULL_PUSH':
      return { speedMult: 1.052, wearMult: 1.45, fuelMult: 1.28, tempDelta: 7 };
    case 'PUSH':
      return { speedMult: 1.026, wearMult: 1.22, fuelMult: 1.14, tempDelta: 3.5 };
    case 'CONSERVE':
      return { speedMult: 0.962, wearMult: 0.70, fuelMult: 0.90, tempDelta: -5 };
    case 'SAVE_FUEL':
      return { speedMult: 0.938, wearMult: 0.78, fuelMult: 0.65, tempDelta: -6 };
    default:
      return { speedMult: 1.0, wearMult: 1.0, fuelMult: 1.0, tempDelta: 0 };
  }
}

export function applyCompletedPitStop(
  car: CarSimState,
  newCompound: TireCompound,
  reason: string,
): PitCompletionInfo {
  const damageBefore = Math.round(car.damage);
  // IMPORTANT RULE: Every completed pit stop reduces damage by 400 points (clamped >= 0)
  const damageAfter = Math.max(0, damageBefore - 400);
  const damageRepaired = damageBefore - damageAfter;

  car.damage = damageAfter;
  car.tireCompound = newCompound;
  car.tireWear = 0;
  car.tireTemp = TIRE_SPECS[newCompound].optimalTemp[0] + 4;
  car.fuelKg = Math.min(110, car.fuelKg + 36);
  car.pitStops += 1;
  car.pitTimer = 0;
  car.inPitBox = false;
  car.pitCompletedThisVisit = true;
  car.boxAnnouncedThisStint = false;
  car.pitNextLapQueued = false;
  if (car.instruction === 'PIT_THIS_LAP' || car.instruction === 'PIT_NEXT_LAP') {
    car.instruction = 'NONE';
  }
  car.pitStatusText = 'PIT STOP COMPLETED';
  car.speed = 20; // Clean pit exit release

  return {
    car,
    newCompound,
    damageBefore,
    damageRepaired,
    damageAfter,
    reason,
  };
}

export function stepPlayerCar(
  car: CarSimState,
  input: PlayerInputState,
  dt: number,
  track: BuiltTrack,
  params: {
    difficulty: DifficultyLevel;
    autoBrake: AutoBrakeLevel;
    steeringSensitivity: number;
    transmission: 'AUTO' | 'MANUAL';
    tractionControl: boolean;
    absAssist: boolean;
    upgrades: CarUpgrades;
    tuning: CarTuning;
    weather: WeatherType;
    wetness: number;
    flagState: FlagState;
    canMove: boolean;
    onCollision: (addedDamage: number, worldPos: THREE.Vector3, isHeavy: boolean) => void;
    onShift: () => void;
    onPitFinish: (info: PitCompletionInfo) => void;
  },
): { tireSlip: number; brakingAmount: number; throttleAmount: number } {
  if (car.dnf || car.finished) {
    car.speed = THREE.MathUtils.damp(car.speed, 0, 2.5, dt);
    car.rpm = 3200;
    return { tireSlip: 0, brakingAmount: 0, throttleAmount: 0 };
  }

  if (!params.canMove) {
    car.rpm = input.throttle ? 11500 : 4200;
    return { tireSlip: 0, brakingAmount: 0, throttleAmount: input.throttle ? 1 : 0 };
  }

  const proj = track.projectPoint(car.x, car.z, car.sampleIndex);
  car.sampleIndex = proj.sampleIndex;
  const s = proj.sample;
  const lat = proj.lateralOffset;

  // Pit lane detection
  const inPitArc = isInPitArc(s.t, track.pitStartT, track.pitEndT);
  const pitInnerBound = track.halfWidth + 0.5;
  const pitOuterBound = track.halfWidth + 12.2;
  const onPitSide = lat * track.pitSide > pitInnerBound && lat * track.pitSide < pitOuterBound;
  car.inPitLane = inPitArc && onPitSide;
  if (!car.inPitLane) {
    car.pitCompletedThisVisit = false;
  }

  const dxPit = car.x - track.pitBoxWorldPos.x;
  const dzPit = car.z - track.pitBoxWorldPos.z;
  const distToPitBox = Math.hypot(dxPit, dzPit);
  car.inPitBox = car.inPitLane && distToPitBox < 4.8 && !car.pitCompletedThisVisit;

  if (car.inPitBox && car.speed < 11) {
    car.speed = 0;
    car.x = THREE.MathUtils.lerp(car.x, track.pitBoxWorldPos.x, 0.2);
    car.z = THREE.MathUtils.lerp(car.z, track.pitBoxWorldPos.z, 0.2);
    car.heading = THREE.MathUtils.lerp(car.heading, track.pitBoxHeading, 0.2);
    car.pitTimer += dt;
    car.rpm = 4800;

    if (car.pitTimer >= car.pitDuration) {
      const info = applyCompletedPitStop(car, car.pendingPitCompound, 'SCHEDULED STOP');
      params.onPitFinish(info);
    }
    return { tireSlip: 0, brakingAmount: 0, throttleAmount: 0 };
  }

  // NOTE: Damage NEVER slows down the car before reaching 1000 DNF!
  const engineBoost = 1 + (params.upgrades.engineLevel - 1) * 0.025;
  const aeroBoost = 1 + (params.upgrades.aeroLevel - 1) * 0.03;
  const suspBoost = 1 + (params.upgrades.suspensionLevel - 1) * 0.025;
  const brakeBoost = 1 + (params.upgrades.brakesLevel - 1) * 0.04;

  const wingDrag = (params.tuning.frontWingAngle + params.tuning.rearWingAngle) * 0.004;
  const wingDownforce = 1 + (params.tuning.frontWingAngle + params.tuning.rearWingAngle) * 0.016;

  const fuelPowerMult = car.fuelMode === 'RICH' ? 1.045 : car.fuelMode === 'LEAN' ? 0.94 : 1.0;
  const fuelBurnMult = car.fuelMode === 'RICH' ? 1.35 : car.fuelMode === 'LEAN' ? 0.72 : 1.0;

  const tireSpec = TIRE_SPECS[car.tireCompound];
  const dryPart = tireSpec.dryGrip * (1 - params.wetness);
  const wetPart = tireSpec.wetGrip * params.wetness;
  const wearPenalty = 1 - Math.pow(car.tireWear / 100, 1.5) * 0.24;
  const diffCornerHelper = params.difficulty === 'EASY' ? 1.12 : params.difficulty === 'HARD' ? 0.96 : 1.02;
  const aeroDownforceGrip = 1 + Math.min(0.65, (car.speed / 90) ** 2 * 0.42 * aeroBoost * wingDownforce);

  const offTrack = !car.inPitLane && Math.abs(lat) > track.halfWidth + 1.4;
  const surfaceGrip = offTrack ? 0.62 : 1.0;

  const effectiveGrip =
    (dryPart + wetPart) * wearPenalty * diffCornerHelper * aeroDownforceGrip * suspBoost * surfaceGrip;

  const drsZone = Math.abs(s.curvature) < 0.0035 && params.wetness < 0.35 && !car.inPitLane;
  if (input.drsToggle && drsZone) {
    car.drsOpen = !car.drsOpen;
  }
  if (!drsZone || input.brake) {
    car.drsOpen = false;
  }

  // AUTOBRAKE SYSTEM
  let autoBrakePressure = 0;
  car.autoBrakeActive = false;
  if (params.autoBrake !== 'OFF' && !car.inPitLane) {
    const speedKmh = car.speed * 3.6;
    const lookSteps = Math.min(48, Math.max(8, Math.floor(speedKmh / 6)));
    let maxCurv = 0;
    for (let k = 2; k <= lookSteps; k += 2) {
      const idx = (car.sampleIndex + k) % track.samples.length;
      const c = Math.abs(track.samples[idx].curvature);
      if (c > maxCurv) maxCurv = c;
    }

    if (maxCurv > 0.0052 && speedKmh > 65) {
      const wetFactor = 1 - params.wetness * 0.24;
      const baseSafeMs = Math.sqrt((effectiveGrip * wetFactor * 16.5) / maxCurv);
      const levelTolerance =
        params.autoBrake === 'LOW' ? 1.24 : params.autoBrake === 'MEDIUM' ? 1.05 : 0.92;
      const maxAssistBrake =
        params.autoBrake === 'LOW' ? 0.5 : params.autoBrake === 'MEDIUM' ? 0.82 : 1.0;

      const targetSpeedMs = Math.max(18, baseSafeMs * levelTolerance);
      if (car.speed > targetSpeedMs) {
        const overspeedRatio = (car.speed - targetSpeedMs) / 14;
        autoBrakePressure = Math.min(maxAssistBrake, Math.max(0.18, overspeedRatio));
        car.autoBrakeActive = true;
      }
    }
  }

  const manualBrake = input.brake ? 1.0 : 0;
  const totalBrake = Math.max(manualBrake, autoBrakePressure);
  const rawThrottle = input.throttle && totalBrake < 0.35 ? 1.0 : 0;

  const steerInput = (input.steerLeft ? 1 : 0) - (input.steerRight ? 1 : 0);
  const speedSteerFactor = THREE.MathUtils.clamp(1.12 - (car.speed / 115) * 0.55, 0.42, 1.05);
  const targetSteer = steerInput * 0.52 * params.steeringSensitivity * speedSteerFactor;
  car.steerAngle = THREE.MathUtils.damp(car.steerAngle, targetSteer, 11, dt);

  const maxTopSpeedMs =
    ((car.drsOpen ? 98.5 : 93.5) * engineBoost * fuelPowerMult * (1 - wingDrag * 0.35)) /
    (offTrack ? 1.25 : 1.0);
  const pitLimitMs = 22.2;

  let accel = 0;
  if (car.fuelKg <= 0.1) {
    accel = -4.5;
  } else if (rawThrottle > 0) {
    const speedRatio = Math.min(1, car.speed / maxTopSpeedMs);
    const torqueCurve = (1 - speedRatio * 0.72) * 26.5 * engineBoost * fuelPowerMult;
    accel += torqueCurve * rawThrottle;
  }

  if (totalBrake > 0) {
    const brakeDiffBonus = params.difficulty === 'EASY' ? 1.15 : 1.0;
    const decel = 44.0 * brakeBoost * brakeDiffBonus * Math.min(1.15, effectiveGrip) * totalBrake;
    accel -= decel;
  }

  const drag = 0.0024 * car.speed * car.speed + 0.85;
  if (rawThrottle === 0 && totalBrake === 0) {
    accel -= drag * 1.65;
  } else {
    accel -= drag * 0.45;
  }

  car.speed += accel * dt;

  if (car.inPitLane && car.speed > pitLimitMs) {
    car.speed = THREE.MathUtils.damp(car.speed, pitLimitMs, 8, dt);
  }

  if (car.speed < 0 && input.brake && !car.autoBrakeActive) {
    car.speed = Math.max(-16, car.speed);
  } else if (car.speed < 0 && !input.brake) {
    car.speed = 0;
  }

  car.speed = Math.min(maxTopSpeedMs, car.speed);

  const angularTurn = car.steerAngle * Math.min(1, Math.abs(car.speed) / 9) * 3.15 * Math.min(1.25, effectiveGrip);
  const dirSign = car.speed >= -0.1 ? 1 : -1;
  car.heading = normalizeAngle(car.heading + angularTurn * dirSign * dt);

  const forwardX = -Math.sin(car.heading);
  const forwardZ = -Math.cos(car.heading);
  const lateralG = Math.abs(angularTurn * car.speed) / 9.81;
  const maxLateralG = 2.6 * effectiveGrip;
  const slipExcess = Math.max(0, lateralG - maxLateralG * 0.72);
  const tireSlip = Math.min(1, slipExcess * 0.65 + (totalBrake > 0.75 && !params.absAssist ? 0.45 : 0));

  car.x += forwardX * car.speed * dt;
  car.z += forwardZ * car.speed * dt;

  const targetPitch = THREE.MathUtils.clamp(-accel * 0.0018, -0.045, 0.045);
  const targetRoll = THREE.MathUtils.clamp(-car.steerAngle * (car.speed / 70) * 0.12, -0.055, 0.055);
  car.pitch = THREE.MathUtils.damp(car.pitch, targetPitch, 10, dt);
  car.roll = THREE.MathUtils.damp(car.roll, targetRoll, 10, dt);
  car.wheelSpin += (car.speed / 0.35) * dt;

  const speedKmh = Math.abs(car.speed) * 3.6;
  if (car.speed < -0.5) {
    car.gear = -1;
  } else if (speedKmh < 3 && rawThrottle === 0) {
    car.gear = 0;
  } else if (params.transmission === 'AUTO') {
    let targetGear = 1;
    for (let g = 1; g <= 8; g++) {
      if (speedKmh > MAX_SPEED_BY_GEAR[g] * 0.88 && g < 8) {
        targetGear = g + 1;
      } else {
        break;
      }
    }
    if (targetGear !== car.gear) {
      car.gear = targetGear;
      params.onShift();
    }
  } else {
    if (car.gear <= 0 && speedKmh >= 3) car.gear = 1;
    if (input.shiftUp && car.gear < 8) {
      car.gear += 1;
      params.onShift();
    }
    if (input.shiftDown && car.gear > 1) {
      car.gear -= 1;
      params.onShift();
    }
  }

  const activeGear = Math.max(1, car.gear);
  const gearTop = MAX_SPEED_BY_GEAR[activeGear];
  const gearMin = activeGear === 1 ? 0 : MAX_SPEED_BY_GEAR[activeGear - 1] * 0.62;
  const gearRatioNorm = THREE.MathUtils.clamp((speedKmh - gearMin) / Math.max(20, gearTop - gearMin), 0, 1);
  const targetRpm = 4500 + gearRatioNorm * (car.maxRpm - 4500);
  car.rpm = THREE.MathUtils.damp(car.rpm, targetRpm, 14, dt);

  const distanceKm = (Math.abs(car.speed) * dt) / 1000;
  const stressFactor = 1 + tireSlip * 0.8 + (car.speed > 75 ? 0.15 : 0);
  car.tireWear = Math.min(100, car.tireWear + distanceKm * tireSpec.wearRate * stressFactor * 1.45);

  const targetTemp =
    tireSpec.optimalTemp[0] +
    (tireSpec.optimalTemp[1] - tireSpec.optimalTemp[0]) * 0.55 +
    tireSlip * 18 -
    params.wetness * 22;
  car.tireTemp = THREE.MathUtils.damp(car.tireTemp, targetTemp, 0.35, dt);
  car.fuelKg = Math.max(0, car.fuelKg - distanceKm * 1.45 * fuelBurnMult);

  if (car.collisionCooldown > 0) car.collisionCooldown = Math.max(0, car.collisionCooldown - dt);

  const newProj = track.projectPoint(car.x, car.z, car.sampleIndex);
  car.sampleIndex = newProj.sampleIndex;
  const ns = newProj.sample;
  const nLat = newProj.lateralOffset;

  const allowPitLaneHere = isInPitArc(ns.t, track.pitStartT, track.pitEndT);
  const barrierLimit = track.halfWidth + 3.6;

  let hitBarrier = false;
  let clampedLat = nLat;

  if (allowPitLaneHere && nLat * track.pitSide > track.halfWidth + 0.5) {
    const pitWallLimit = track.halfWidth + 11.4;
    if (Math.abs(nLat) > pitWallLimit) {
      hitBarrier = true;
      clampedLat = Math.sign(nLat) * (pitWallLimit - 0.35);
    }
  } else if (Math.abs(nLat) > barrierLimit) {
    hitBarrier = true;
    clampedLat = Math.sign(nLat) * (barrierLimit - 0.35);
  }

  if (hitBarrier) {
    // Reposition smoothly WITHOUT slowing the car down!
    car.x = ns.pos.x + ns.right.x * clampedLat;
    car.z = ns.pos.z + ns.right.z * clampedLat;

    const trackYaw = Math.atan2(-ns.tangent.x, -ns.tangent.z);
    const angleDiff = normalizeAngle(trackYaw - car.heading);
    car.heading = normalizeAngle(car.heading + angleDiff * 0.45);

    if (car.collisionCooldown <= 0) {
      const impactAngleFactor = Math.min(1.5, Math.abs(angleDiff) + 0.25);
      const speedFactor = Math.max(0.25, car.speed / 65);
      const diffDmgMult =
        params.difficulty === 'EASY' ? 0.6 : params.difficulty === 'HARD' ? 1.25 : 1.0;

      const rawDamage = (25 + impactAngleFactor * speedFactor * 165) * diffDmgMult;
      const addedDamage = Math.round(THREE.MathUtils.clamp(rawDamage, 15, 480));

      car.damage = Math.min(1000, car.damage + addedDamage);
      car.collisionCooldown = 0.55;

      params.onCollision(addedDamage, new THREE.Vector3(car.x, 0.5, car.z), addedDamage >= 160);

      if (car.damage >= 1000) {
        car.dnf = true;
        car.dnfReason = 'CRITICAL DAMAGE';
      }
    }
  }

  const prevLap = car.lap;
  updateLapAndSectors(car, ns.t, ns.sector, dt);
  if (car.lap > prevLap && car.pitNextLapQueued) {
    car.pitNextLapQueued = false;
    car.instruction = 'PIT_THIS_LAP';
  }

  return {
    tireSlip,
    brakingAmount: totalBrake,
    throttleAmount: rawThrottle,
  };
}

export function stepAICar(
  car: CarSimState,
  allCars: CarSimState[],
  dt: number,
  track: BuiltTrack,
  params: {
    difficulty: DifficultyLevel;
    wetness: number;
    flagState: FlagState;
    canMove: boolean;
    totalLaps: number;
    onPitBoxAnnounce: (car: CarSimState, reason: string) => void;
    onPitFinish: (info: PitCompletionInfo) => void;
  },
): void {
  if (car.dnf || car.finished) {
    car.speed = THREE.MathUtils.damp(car.speed, 0, 2.0, dt);
    car.rpm = 3200;
    return;
  }
  if (!params.canMove) {
    car.rpm = 6500;
    return;
  }

  if (car.collisionCooldown > 0) car.collisionCooldown = Math.max(0, car.collisionCooldown - dt);
  if (car.outLapPushTimer > 0) car.outLapPushTimer = Math.max(0, car.outLapPushTimer - dt);

  // Handle Active Pit Box Service
  if (car.inPitBox) {
    car.speed = 0;
    car.rpm = 4800;
    car.pitTimer += dt;
    if (car.pitTimer >= car.pitDuration) {
      const targetComp =
        car.pendingPitCompound ||
        (params.wetness > 0.55 ? 'WET' : params.wetness > 0.2 ? 'INTERMEDIATE' : 'MEDIUM');
      const info = applyCompletedPitStop(car, targetComp, car.pitReason || 'STRATEGY');
      car.outLapPushTimer = 14; // Strong out-lap push after pit stop
      params.onPitFinish(info);
    }
    return;
  }

  const N = track.samples.length;
  const lookIdx = (car.sampleIndex + 10) % N;
  const farIdx = (car.sampleIndex + 24) % N;

  const sCur = track.samples[car.sampleIndex];
  const sLook = track.samples[lookIdx];
  const sFar = track.samples[farIdx];

  // Evaluate Independent Pit Stop Triggers (unless driver instructed STAY_OUT)
  let wantsPit = false;
  let pitReason = 'STRATEGY';

  const wrongWeatherDry = params.wetness > 0.22 && !['INTERMEDIATE', 'WET'].includes(car.tireCompound);
  const wrongWeatherWet = params.wetness <= 0.15 && ['INTERMEDIATE', 'WET'].includes(car.tireCompound);

  if (car.instruction === 'PIT_THIS_LAP') {
    wantsPit = true;
    pitReason = 'TEAM ORDER';
  } else if (car.instruction !== 'STAY_OUT' && car.lap >= 1 && car.lap < params.totalLaps) {
    if (car.damage >= 420 && !car.pitCompletedThisVisit) {
      wantsPit = true;
      pitReason = 'DAMAGE REPAIR';
    } else if (wrongWeatherDry || wrongWeatherWet) {
      wantsPit = true;
      pitReason = 'WEATHER CHANGE';
      car.pendingPitCompound =
        params.wetness > 0.55 ? 'WET' : params.wetness > 0.22 ? 'INTERMEDIATE' : 'MEDIUM';
    } else if (
      params.flagState === 'SAFETY_CAR' &&
      car.tireWear > 30 &&
      car.pitStops === 0 &&
      !car.pitCompletedThisVisit
    ) {
      wantsPit = true;
      pitReason = 'SAFETY CAR';
    } else if (
      !car.pitCompletedThisVisit &&
      (car.lap >= car.aiPitTargetLap || car.tireWear >= 74) &&
      car.pitStops < (car.aiStrategyType === 'TWO_STOP' ? 2 : 1)
    ) {
      wantsPit = true;
      pitReason = car.aiStrategyType === 'UNDERCUT' ? 'UNDERCUT' : 'STRATEGY';
    }
  }

  if (wantsPit && !car.boxAnnouncedThisStint) {
    car.boxAnnouncedThisStint = true;
    car.pitReason = pitReason;
    car.pitStatusText = 'BOX THIS LAP';
    params.onPitBoxAnnounce(car, pitReason);
  }

  const inPitWindow = isInPitArc(sCur.t, track.pitStartT, track.pitEndT);
  if (wantsPit && inPitWindow && !car.pitCompletedThisVisit) {
    car.inPitLane = true;
    car.aiTargetLane = track.pitLaneCenterOffset;
    if (Math.abs(sCur.t - track.pitBoxT) < 0.012) {
      car.inPitBox = true;
      car.pitTimer = 0;
      return;
    }
  } else {
    if (!inPitWindow) car.pitCompletedThisVisit = false;
    car.inPitLane = false;

    // Wheel-to-Wheel Overtaking, Defensive Driving, and Teammate Team Orders
    let desiredLane = 0;
    let teammateYieldMult = 1.0;

    for (const other of allCars) {
      if (other.id === car.id || other.dnf) continue;
      const dist = Math.hypot(other.x - car.x, other.z - car.z);

      // LET_TEAMMATE_THROUGH instruction
      if (
        car.instruction === 'LET_TEAMMATE_THROUGH' &&
        other.teamId === car.teamId &&
        other.totalProgress < car.totalProgress &&
        car.totalProgress - other.totalProgress < 0.06
      ) {
        desiredLane = track.halfWidth * 0.55;
        teammateYieldMult = 0.78;
        break;
      }
      if (
        car.instruction === 'LET_TEAMMATE_THROUGH' &&
        other.teamId === car.teamId &&
        other.totalProgress > car.totalProgress
      ) {
        car.instruction = 'NONE';
      }

      if (dist < 18) {
        const otherProj = track.projectPoint(other.x, other.z, other.sampleIndex);
        if (other.totalProgress > car.totalProgress) {
          // Attacking / Overtaking car ahead
          const attackBias =
            car.instruction === 'ATTACK' ? 1.25 : car.instruction === 'HOLD' ? 0.2 : 1.0;
          if (attackBias > 0.5 && (car.overtakingSkill > 82 || car.paceCommand === 'FULL_PUSH')) {
            desiredLane =
              otherProj.lateralOffset > 0 ? -track.halfWidth * 0.5 : track.halfWidth * 0.5;
            break;
          }
        } else {
          // Defending against car behind
          const shouldDefend =
            car.instruction === 'DEFEND' ||
            (params.difficulty === 'HARD' && car.defendingSkill >= 86) ||
            (params.difficulty === 'MEDIUM' && car.defendingSkill >= 92);
          if (shouldDefend) {
            desiredLane = THREE.MathUtils.clamp(
              otherProj.lateralOffset * 0.72,
              -track.halfWidth * 0.48,
              track.halfWidth * 0.48,
            );
            break;
          }
        }
      }
    }

    car.aiTargetLane = THREE.MathUtils.damp(car.aiTargetLane, desiredLane, 4.0, dt);

    // Apply pace command + driver instruction speed modifiers
    const paceCfg = getPaceMultipliers(car.paceCommand);
    const instrSpeedBonus =
      car.instruction === 'ATTACK'
        ? 1.022
        : car.instruction === 'DEFEND'
        ? 1.008
        : car.instruction === 'HOLD'
        ? 0.985
        : 1.0;
    const outLapBonus = car.outLapPushTimer > 0 ? 1.025 : 1.0;

    const targetX = sLook.pos.x + sLook.right.x * car.aiTargetLane;
    const targetZ = sLook.pos.z + sLook.right.z * car.aiTargetLane;
    const desiredHeading = Math.atan2(-(targetX - car.x), -(targetZ - car.z));
    const headingErr = normalizeAngle(desiredHeading - car.heading);
    car.steerAngle = THREE.MathUtils.clamp(headingErr * 0.7, -0.5, 0.5);
    car.heading = normalizeAngle(car.heading + headingErr * Math.min(1, 7.8 * dt));

    const maxCurv = Math.max(Math.abs(sLook.curvature), Math.abs(sFar.curvature));
    const diffSpeedScale =
      params.difficulty === 'EASY' ? 0.83 : params.difficulty === 'MEDIUM' ? 0.95 : 1.055;
    const tireSpec = TIRE_SPECS[car.tireCompound];
    const wetBlend = params.wetness * (1 - (car.wetSkill - 0.85) * 0.5);
    const grip =
      (tireSpec.dryGrip * (1 - params.wetness) + tireSpec.wetGrip * params.wetness) *
      (1 - (car.tireWear / 100) * 0.2) *
      (1 - wetBlend * 0.08);

    const fuelBonus = car.fuelKg <= 0.2 ? 0.6 : 1.0;

    let targetSpeed =
      90.5 *
      car.aiPace *
      diffSpeedScale *
      paceCfg.speedMult *
      instrSpeedBonus *
      outLapBonus *
      teammateYieldMult *
      fuelBonus;

    if (maxCurv > 0.004) {
      const cornerSpeed =
        Math.sqrt((grip * 17.8) / maxCurv) *
        car.aiPace *
        diffSpeedScale *
        paceCfg.speedMult *
        teammateYieldMult;
      targetSpeed = Math.min(targetSpeed, cornerSpeed);
    }

    if (car.inPitLane) targetSpeed = Math.min(targetSpeed, 21.8);
    if (params.flagState === 'SAFETY_CAR') targetSpeed = Math.min(targetSpeed, 42);
    else if (params.flagState === 'YELLOW') targetSpeed = Math.min(targetSpeed, 58);

    const accelRate = targetSpeed > car.speed ? 21.0 : 34.0;
    car.speed = THREE.MathUtils.damp(car.speed, Math.max(12, targetSpeed), accelRate * 0.14, dt);

    car.x += -Math.sin(car.heading) * car.speed * dt;
    car.z += -Math.cos(car.heading) * car.speed * dt;
    car.wheelSpin += (car.speed / 0.35) * dt;

    // Gear & RPM telemetry for Team Principal live display
    const speedKmh = Math.abs(car.speed) * 3.6;
    car.gear = Math.max(
      1,
      Math.min(8, MAX_SPEED_BY_GEAR.findIndex((sMax) => speedKmh <= sMax) || 8),
    );
    car.rpm = Math.round(7000 + Math.min(1, speedKmh / 335) * 7600);

    const proj = track.projectPoint(car.x, car.z, car.sampleIndex);
    car.sampleIndex = proj.sampleIndex;

    const distKm = (car.speed * dt) / 1000;
    const tireSkillSave = 1 - ((car.tireMgmtSkill - 80) / 100) * 0.22;
    car.tireWear = Math.min(
      100,
      car.tireWear + distKm * tireSpec.wearRate * 1.15 * paceCfg.wearMult * tireSkillSave,
    );
    car.tireTemp = THREE.MathUtils.damp(
      car.tireTemp,
      tireSpec.optimalTemp[0] + 10 + paceCfg.tempDelta - params.wetness * 18,
      0.35,
      dt,
    );
    car.fuelKg = Math.max(0, car.fuelKg - distKm * 1.38 * paceCfg.fuelMult);

    const prevLap = car.lap;
    updateLapAndSectors(car, proj.sample.t, proj.sample.sector, dt);
    if (car.lap > prevLap && car.pitNextLapQueued) {
      car.pitNextLapQueued = false;
      car.instruction = 'PIT_THIS_LAP';
    }
    return;
  }

  // Pit lane approach driving
  const targetX = sLook.pos.x + sLook.right.x * car.aiTargetLane;
  const targetZ = sLook.pos.z + sLook.right.z * car.aiTargetLane;
  const desiredHeading = Math.atan2(-(targetX - car.x), -(targetZ - car.z));
  const headingErr = normalizeAngle(desiredHeading - car.heading);
  car.heading = normalizeAngle(car.heading + headingErr * Math.min(1, 9 * dt));
  car.speed = THREE.MathUtils.damp(car.speed, 21.5, 4.5, dt);
  car.x += -Math.sin(car.heading) * car.speed * dt;
  car.z += -Math.cos(car.heading) * car.speed * dt;
  car.wheelSpin += (car.speed / 0.35) * dt;

  const proj = track.projectPoint(car.x, car.z, car.sampleIndex);
  car.sampleIndex = proj.sampleIndex;
  updateLapAndSectors(car, proj.sample.t, proj.sample.sector, dt);
}

export function resolveCarToCarCollisions(
  cars: CarSimState[],
  difficulty: DifficultyLevel,
  onImpact: (car: CarSimState, dmg: number, pos: THREE.Vector3) => void,
): void {
  const minSep = 2.45;
  const diffMult = difficulty === 'EASY' ? 0.55 : difficulty === 'HARD' ? 1.2 : 0.95;

  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.dnf || a.inPitBox) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (b.dnf || b.inPitBox) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001 && distSq < minSep * minSep) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minSep - dist) * 0.52;

        // Separate without slowing either car down!
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const relSpeed = Math.abs(a.speed - b.speed) + 9;
        const rawDmg = Math.round(THREE.MathUtils.clamp(relSpeed * 2.4 * diffMult, 14, 240));

        if (a.collisionCooldown <= 0) {
          a.damage = Math.min(1000, a.damage + rawDmg);
          a.collisionCooldown = 0.7;
          onImpact(a, rawDmg, new THREE.Vector3(a.x, 0.5, a.z));
          if (a.damage >= 1000) {
            a.dnf = true;
            a.dnfReason = 'CRITICAL DAMAGE';
          }
        }
        if (b.collisionCooldown <= 0) {
          b.damage = Math.min(1000, b.damage + rawDmg);
          b.collisionCooldown = 0.7;
          onImpact(b, rawDmg, new THREE.Vector3(b.x, 0.5, b.z));
          if (b.damage >= 1000) {
            b.dnf = true;
            b.dnfReason = 'CRITICAL DAMAGE';
          }
        }
      }
    }
  }
}

export function runAITeamPrincipals(
  cars: CarSimState[],
  totalLaps: number,
  wetness: number,
  flagState: FlagState,
  difficulty: DifficultyLevel,
  managedTeamId: string | null,
): void {
  // Group AI cars by team (excluding player's managed team in Team Principal mode)
  const byTeam = new Map<string, CarSimState[]>();
  for (const c of cars) {
    if (c.isPlayer || c.dnf || c.finished) continue;
    if (managedTeamId && c.teamId === managedTeamId) continue;
    const list = byTeam.get(c.teamId) || [];
    list.push(c);
    byTeam.set(c.teamId, list);
  }

  byTeam.forEach((teamCars) => {
    teamCars.sort((a, b) => b.totalProgress - a.totalProgress);
    const lead = teamCars[0];
    const second = teamCars[1];

    for (let idx = 0; idx < teamCars.length; idx++) {
      const c = teamCars[idx];
      if (c.inPitLane || c.inPitBox) continue;

      // 1. Weather strategy override
      if (wetness > 0.55 && c.tireCompound !== 'WET') {
        c.pendingPitCompound = 'WET';
        if (difficulty === 'HARD' || (difficulty === 'MEDIUM' && Math.random() < 0.7)) {
          c.instruction = 'PIT_THIS_LAP';
          continue;
        }
      } else if (wetness > 0.22 && wetness <= 0.55 && c.tireCompound !== 'INTERMEDIATE') {
        c.pendingPitCompound = 'INTERMEDIATE';
        if (difficulty === 'HARD' || (difficulty === 'MEDIUM' && Math.random() < 0.65)) {
          c.instruction = 'PIT_THIS_LAP';
          continue;
        }
      } else if (wetness <= 0.12 && (c.tireCompound === 'WET' || c.tireCompound === 'INTERMEDIATE')) {
        c.pendingPitCompound = c.lap < totalLaps - 2 ? 'MEDIUM' : 'SOFT';
        c.instruction = 'PIT_THIS_LAP';
        continue;
      }

      // 2. Damage Repair Pit Decision (-400 points per pit stop)
      const dmgThreshold = difficulty === 'HARD' ? 350 : difficulty === 'MEDIUM' ? 430 : 580;
      if (c.damage >= dmgThreshold && c.lap < totalLaps) {
        c.pendingPitCompound = wetness > 0.25 ? 'INTERMEDIATE' : 'MEDIUM';
        c.instruction = 'PIT_THIS_LAP';
        continue;
      }

      // 3. Hard Difficulty Intelligent Undercuts & Teammate Staggering
      if (difficulty === 'HARD') {
        // Avoid double-stacking both teammates on exact same lap
        if (idx === 1 && lead && lead.instruction === 'PIT_THIS_LAP') {
          c.instruction = 'STAY_OUT';
          c.pitStatusText = 'STAYING OUT';
          continue;
        }

        // Check if stuck closely behind slower car near pit window -> execute undercut!
        const rivalAhead = cars.find(
          (r) =>
            r.id !== c.id &&
            !r.dnf &&
            r.totalProgress > c.totalProgress &&
            r.totalProgress - c.totalProgress < 0.045,
        );
        if (
          rivalAhead &&
          c.pitStops === 0 &&
          c.tireWear > 36 &&
          c.lap >= 2 &&
          c.lap < totalLaps - 1
        ) {
          c.aiStrategyType = 'UNDERCUT';
          c.pendingPitCompound = 'SOFT';
          c.instruction = 'PIT_THIS_LAP';
          c.paceCommand = 'FULL_PUSH';
          continue;
        }

        // Safety car opportunistic pit
        if (flagState === 'SAFETY_CAR' && c.tireWear > 26 && c.pitStops === 0 && c.lap < totalLaps) {
          c.pendingPitCompound = 'MEDIUM';
          c.instruction = 'PIT_THIS_LAP';
          continue;
        }

        // Dynamic pace management
        if (c.fuelKg < (totalLaps - c.lap + 1) * 5.2) {
          c.paceCommand = 'SAVE_FUEL';
        } else if (c.tireWear > 66) {
          c.paceCommand = 'CONSERVE';
        } else if (c.outLapPushTimer > 0 || c.lap >= totalLaps - 1) {
          c.paceCommand = 'FULL_PUSH';
        } else {
          c.paceCommand = 'PUSH';
        }
      } else if (difficulty === 'MEDIUM') {
        if (c.tireWear > 70) c.paceCommand = 'CONSERVE';
        else if (c.outLapPushTimer > 0) c.paceCommand = 'PUSH';
        else c.paceCommand = 'STANDARD';
      } else {
        c.paceCommand = c.tireWear > 78 ? 'CONSERVE' : 'STANDARD';
      }

      // Team orders if second driver is significantly faster and stuck right behind lead
      if (
        difficulty === 'HARD' &&
        lead &&
        second &&
        c.id === lead.id &&
        lead.tireWear > second.tireWear + 28 &&
        lead.totalProgress - second.totalProgress < 0.025
      ) {
        lead.instruction = 'LET_TEAMMATE_THROUGH';
      }
    }
  });
}

function updateLapAndSectors(car: CarSimState, t: number, sector: 0 | 1 | 2, dt: number): void {
  car.currentLapMs += dt * 1000;

  if (sector !== car.currentSector) {
    const prevSec = car.currentSector;
    const secElapsed = car.currentLapMs - car.sectorStartMs;
    if (secElapsed > 2000) {
      car.sectorsMs[prevSec] = secElapsed;
      const prevBest = car.bestSectorsMs[prevSec];
      if (prevBest === null || secElapsed < prevBest) {
        car.bestSectorsMs[prevSec] = secElapsed;
      }
    }
    car.sectorStartMs = car.currentLapMs;
    car.currentSector = sector;
  }

  if (car.lastT > 0.85 && t < 0.15) {
    if (car.lap >= 1 && car.currentLapMs > 8000) {
      const completedLapMs = car.currentLapMs;
      car.lastLapMs = completedLapMs;
      if (car.bestLapMs === null || completedLapMs < car.bestLapMs) {
        car.bestLapMs = completedLapMs;
      }
    }
    car.lap += 1;
    car.currentLapMs = 0;
    car.sectorStartMs = 0;
    car.currentSector = 0;
  } else if (car.lastT < 0.15 && t > 0.85) {
    car.lap = Math.max(0, car.lap - 1);
  }

  car.lastT = t;
  car.totalProgress = car.lap + t;
}
