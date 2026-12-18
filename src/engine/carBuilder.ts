import * as THREE from 'three';
import { TIRE_SPECS } from '../data/racingData';
import { TireCompound } from '../types/racing';

export interface FormulaCarRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheelSpinGroups: THREE.Group[];
  tireSidewallMats: THREE.MeshStandardMaterial[];
  steeringWheelGroup: THREE.Group;
  drsFlap: THREE.Mesh;
  rainLightMat: THREE.MeshStandardMaterial;
  mirrorLeftMat: THREE.MeshStandardMaterial;
  mirrorRightMat: THREE.MeshStandardMaterial;
  cockpitCanvas: HTMLCanvasElement;
  cockpitCtx: CanvasRenderingContext2D;
  cockpitTex: THREE.CanvasTexture;
  driverNumber: number;
  dispose: () => void;
}

export interface CockpitTelemetryData {
  speedKmh: number;
  gear: number;
  rpm: number;
  maxRpm: number;
  tireCompound: TireCompound;
  tireWear: number;
  fuelKg: number;
  position: number;
  damage: number;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;

export function buildFormulaCar(options: {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  helmetColor: string;
  driverNumber: number;
  tireCompound: TireCompound;
  isDetailedPlayer: boolean;
}): FormulaCarRig {
  const {
    primaryColor,
    secondaryColor,
    accentColor,
    helmetColor,
    driverNumber,
    tireCompound,
    isDetailedPlayer,
  } = options;

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Materials with calibrated roughness/metalness contrast
  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: primaryColor,
      roughness: 0.24,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );
  const secondaryPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: secondaryColor,
      roughness: 0.3,
      metalness: 0.25,
      clearcoat: 0.75,
      clearcoatRoughness: 0.15,
    }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.25,
      metalness: 0.4,
    }),
  );
  const carbonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181b20,
      roughness: 0.58,
      metalness: 0.15,
    }),
  );
  const titaniumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f3a,
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x091526,
      roughness: 0.05,
      metalness: 0.9,
      clearcoat: 1.0,
    }),
  );
  const helmetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: helmetColor,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 0.9,
    }),
  );
  const gloveMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.75,
      metalness: 0.05,
    }),
  );

  // Contact shadow grounding plane
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  const shadowGeo = track(new THREE.PlaneGeometry(2.5, 5.6));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  root.add(shadowMesh);

  // 1. Carbon Floor & Venturi Diffuser (z: -2.45 forward to +2.35 rear)
  const floorGeo = track(new THREE.BoxGeometry(1.78, 0.05, 3.85));
  const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
  floorMesh.position.set(0, 0.1, 0.15);
  floorMesh.castShadow = isDetailedPlayer;
  floorMesh.receiveShadow = true;
  chassisGroup.add(floorMesh);

  // Rear diffuser strakes
  const diffGeo = track(new THREE.BoxGeometry(1.25, 0.18, 0.55));
  const diffMesh = new THREE.Mesh(diffGeo, carbonMat);
  diffMesh.position.set(0, 0.15, 2.2);
  diffMesh.rotation.x = -0.24;
  chassisGroup.add(diffMesh);

  // 2. Sculpted Monocoque Tub & Nose Cone (-Z is forward)
  const tubGeo = track(new THREE.BoxGeometry(0.68, 0.44, 2.15));
  const tubMesh = new THREE.Mesh(tubGeo, bodyPaintMat);
  tubMesh.position.set(0, 0.36, -0.35);
  tubMesh.castShadow = true;
  chassisGroup.add(tubMesh);

  // Tapered Nose Cone
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.32, 0);
  noseShape.lineTo(0.32, 0);
  noseShape.lineTo(0.14, 1.38);
  noseShape.lineTo(-0.14, 1.38);
  noseShape.closePath();

  const noseGeo = track(
    new THREE.ExtrudeGeometry(noseShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    }),
  );
  noseGeo.rotateX(Math.PI / 2);
  const noseMesh = new THREE.Mesh(noseGeo, bodyPaintMat);
  noseMesh.position.set(0, 0.39, -1.35);
  noseMesh.rotation.x = 0.12;
  noseMesh.castShadow = true;
  chassisGroup.add(noseMesh);

  // Nose accent stripe
  const noseStripeGeo = track(new THREE.BoxGeometry(0.18, 0.03, 1.25));
  const noseStripe = new THREE.Mesh(noseStripeGeo, accentMat);
  noseStripe.position.set(0, 0.41, -1.9);
  noseStripe.rotation.x = 0.12;
  chassisGroup.add(noseStripe);

  // 3. Engine Cover, Airbox & Shark Fin
  const engineCoverGeo = track(new THREE.BoxGeometry(0.54, 0.52, 1.65));
  const engineCover = new THREE.Mesh(engineCoverGeo, bodyPaintMat);
  engineCover.position.set(0, 0.49, 1.05);
  engineCover.castShadow = true;
  chassisGroup.add(engineCover);

  // Overhead Airbox Scoop (T-Cam mount sits above this)
  const airboxGeo = track(new THREE.CylinderGeometry(0.17, 0.22, 0.45, 12));
  airboxGeo.rotateX(Math.PI / 2);
  const airbox = new THREE.Mesh(airboxGeo, secondaryPaintMat);
  airbox.position.set(0, 0.84, 0.56);
  chassisGroup.add(airbox);

  // T-Cam Pod on top of airbox
  const tcamStemGeo = track(new THREE.BoxGeometry(0.05, 0.16, 0.12));
  const tcamStem = new THREE.Mesh(tcamStemGeo, carbonMat);
  tcamStem.position.set(0, 1.05, 0.52);
  chassisGroup.add(tcamStem);
  const tcamBarGeo = track(new THREE.BoxGeometry(0.36, 0.045, 0.08));
  const tcamBar = new THREE.Mesh(tcamBarGeo, carbonMat);
  tcamBar.position.set(0, 1.13, 0.52);
  chassisGroup.add(tcamBar);

  // Shark Fin
  const finGeo = track(new THREE.BoxGeometry(0.03, 0.36, 1.1));
  const sharkFin = new THREE.Mesh(finGeo, secondaryPaintMat);
  sharkFin.position.set(0, 0.83, 1.32);
  chassisGroup.add(sharkFin);

  // 4. Sculpted Sidepods (Left & Right)
  for (const side of [-1, 1]) {
    const podGeo = track(new THREE.BoxGeometry(0.46, 0.36, 1.78));
    const pod = new THREE.Mesh(podGeo, bodyPaintMat);
    pod.position.set(side * 0.55, 0.33, 0.48);
    pod.castShadow = true;
    chassisGroup.add(pod);

    const intakeGeo = track(new THREE.BoxGeometry(0.42, 0.26, 0.12));
    const intake = new THREE.Mesh(intakeGeo, carbonMat);
    intake.position.set(side * 0.54, 0.36, -0.41);
    chassisGroup.add(intake);

    const podStripeGeo = track(new THREE.BoxGeometry(0.03, 0.09, 1.55));
    const podStripe = new THREE.Mesh(podStripeGeo, accentMat);
    podStripe.position.set(side * 0.785, 0.34, 0.48);
    chassisGroup.add(podStripe);
  }

  // 5. Front Wing Assembly (multi-element + endplates)
  const fwMainGeo = track(new THREE.BoxGeometry(1.94, 0.04, 0.42));
  const fwMain = new THREE.Mesh(fwMainGeo, carbonMat);
  fwMain.position.set(0, 0.12, -2.56);
  fwMain.castShadow = isDetailedPlayer;
  chassisGroup.add(fwMain);

  const fwFlapGeo = track(new THREE.BoxGeometry(1.88, 0.035, 0.2));
  const fwFlap = new THREE.Mesh(fwFlapGeo, secondaryPaintMat);
  fwFlap.position.set(0, 0.17, -2.42);
  fwFlap.rotation.x = 0.24;
  chassisGroup.add(fwFlap);

  for (const side of [-1, 1]) {
    const epGeo = track(new THREE.BoxGeometry(0.04, 0.24, 0.5));
    const ep = new THREE.Mesh(epGeo, bodyPaintMat);
    ep.position.set(side * 0.97, 0.2, -2.54);
    chassisGroup.add(ep);
  }

  // 6. Rear Wing Assembly + DRS Flap + Rain Light
  const rwPillarGeo = track(new THREE.BoxGeometry(0.04, 0.5, 0.25));
  const rwPillar = new THREE.Mesh(rwPillarGeo, carbonMat);
  rwPillar.position.set(0, 0.55, 2.22);
  chassisGroup.add(rwPillar);

  const rwMainGeo = track(new THREE.BoxGeometry(1.16, 0.05, 0.34));
  const rwMain = new THREE.Mesh(rwMainGeo, carbonMat);
  rwMain.position.set(0, 0.82, 2.28);
  rwMain.rotation.x = 0.18;
  chassisGroup.add(rwMain);

  const drsGeo = track(new THREE.BoxGeometry(1.14, 0.04, 0.22));
  const drsFlap = new THREE.Mesh(drsGeo, accentMat);
  drsFlap.position.set(0, 0.94, 2.38);
  drsFlap.rotation.x = 0.42;
  chassisGroup.add(drsFlap);

  for (const side of [-1, 1]) {
    const rwEpGeo = track(new THREE.BoxGeometry(0.035, 0.62, 0.48));
    const rwEp = new THREE.Mesh(rwEpGeo, secondaryPaintMat);
    rwEp.position.set(side * 0.59, 0.68, 2.28);
    chassisGroup.add(rwEp);
  }

  const rainLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff1111,
      emissive: 0xff0000,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    }),
  );
  const rainLightGeo = track(new THREE.BoxGeometry(0.08, 0.11, 0.05));
  const rainLight = new THREE.Mesh(rainLightGeo, rainLightMat);
  rainLight.position.set(0, 0.34, 2.46);
  chassisGroup.add(rainLight);

  // 7. Halo Safety Structure & Driver Helmet
  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.58, 0.34),
    new THREE.Vector3(-0.24, 0.76, -0.05),
    new THREE.Vector3(0, 0.78, -0.45),
    new THREE.Vector3(0.24, 0.76, -0.05),
    new THREE.Vector3(0.27, 0.58, 0.34),
  ]);
  const haloTubeGeo = track(new THREE.TubeGeometry(haloCurve, 24, 0.032, 8, false));
  const haloTube = new THREE.Mesh(haloTubeGeo, carbonMat);
  chassisGroup.add(haloTube);

  const haloStemGeo = track(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 8));
  const haloStem = new THREE.Mesh(haloStemGeo, carbonMat);
  haloStem.position.set(0, 0.67, -0.46);
  haloStem.rotation.x = 0.22;
  chassisGroup.add(haloStem);

  // Driver Helmet + Visor
  const helmetGeo = track(new THREE.SphereGeometry(0.15, 16, 14));
  const helmet = new THREE.Mesh(helmetGeo, helmetMat);
  helmet.position.set(0, 0.63, 0.05);
  chassisGroup.add(helmet);

  const visorGeo = track(new THREE.BoxGeometry(0.21, 0.07, 0.16));
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.64, -0.04);
  chassisGroup.add(visor);

  // 8. Cockpit Steering Wheel + Live Telemetry Canvas + Animated Gloves
  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(0, 0.53, -0.34);
  steeringWheelGroup.rotation.x = -0.32;
  chassisGroup.add(steeringWheelGroup);

  const cockpitCanvas = document.createElement('canvas');
  cockpitCanvas.width = 256;
  cockpitCanvas.height = 160;
  const cockpitCtx = cockpitCanvas.getContext('2d')!;
  const cockpitTex = track(new THREE.CanvasTexture(cockpitCanvas));
  cockpitTex.colorSpace = THREE.SRGBColorSpace;

  // Steering wheel body
  const wheelPlateGeo = track(new THREE.BoxGeometry(0.28, 0.15, 0.025));
  const wheelPlate = new THREE.Mesh(wheelPlateGeo, carbonMat);
  steeringWheelGroup.add(wheelPlate);

  // Grips on left and right of steering wheel + driver gloved hands
  for (const side of [-1, 1]) {
    const gripGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10));
    const grip = new THREE.Mesh(gripGeo, rubberMat);
    grip.position.set(side * 0.135, 0, 0.005);
    steeringWheelGroup.add(grip);

    if (isDetailedPlayer) {
      const gloveGeo = track(new THREE.SphereGeometry(0.032, 10, 10));
      const glove = new THREE.Mesh(gloveGeo, gloveMat);
      glove.position.set(side * 0.138, 0, 0.025);
      steeringWheelGroup.add(glove);

      const forearmGeo = track(new THREE.CylinderGeometry(0.024, 0.03, 0.28, 8));
      const forearm = new THREE.Mesh(forearmGeo, secondaryPaintMat);
      forearm.position.set(side * 0.15, -0.04, 0.16);
      forearm.rotation.x = Math.PI / 2.2;
      forearm.rotation.z = side * -0.15;
      steeringWheelGroup.add(forearm);
    }
  }

  // Digital LCD Screen on the steering wheel facing driver (+Z)
  const screenGeo = track(new THREE.PlaneGeometry(0.18, 0.1));
  const screenMat = track(
    new THREE.MeshBasicMaterial({
      map: cockpitTex,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0.01, 0.015);
  steeringWheelGroup.add(screenMesh);

  // 9. Side Mirrors (left & right, angled toward cockpit driver)
  const mirrorLeftMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.96,
      roughness: 0.06,
      envMapIntensity: 1.8,
    }),
  );
  const mirrorRightMat = track(mirrorLeftMat.clone());

  for (const side of [-1, 1]) {
    const stalkGeo = track(new THREE.BoxGeometry(0.16, 0.02, 0.03));
    const stalk = new THREE.Mesh(stalkGeo, carbonMat);
    stalk.position.set(side * 0.42, 0.56, -0.25);
    chassisGroup.add(stalk);

    const housingGeo = track(new THREE.BoxGeometry(0.17, 0.085, 0.07));
    const housing = new THREE.Mesh(housingGeo, bodyPaintMat);
    housing.position.set(side * 0.5, 0.59, -0.25);
    housing.rotation.y = side * -0.22;
    chassisGroup.add(housing);

    const glassGeo = track(new THREE.PlaneGeometry(0.145, 0.065));
    const glass = new THREE.Mesh(glassGeo, side === -1 ? mirrorLeftMat : mirrorRightMat);
    glass.position.set(side * 0.5, 0.59, -0.212);
    glass.rotation.y = side * -0.22;
    chassisGroup.add(glass);
  }

  // 10. Suspension Wishbones (carbon struts connecting tub to wheels)
  const wishbonePositions: Array<[number, number, number]> = [
    [-0.5, 0.31, -1.48],
    [0.5, 0.31, -1.48],
    [-0.5, 0.31, 1.56],
    [0.5, 0.31, 1.56],
  ];
  for (const [wx, wy, wz] of wishbonePositions) {
    const strutGeo = track(new THREE.BoxGeometry(0.65, 0.025, 0.05));
    const strut1 = new THREE.Mesh(strutGeo, carbonMat);
    strut1.position.set(wx, wy, wz - 0.08);
    strut1.rotation.y = wx < 0 ? 0.18 : -0.18;
    chassisGroup.add(strut1);

    const strut2 = new THREE.Mesh(strutGeo, carbonMat);
    strut2.position.set(wx, wy - 0.07, wz + 0.08);
    strut2.rotation.y = wx < 0 ? -0.18 : 0.18;
    chassisGroup.add(strut2);
  }

  // 11. 4 Open-Wheel Tires + Sidewall Compound Rings
  const frontLeftSteer = new THREE.Group();
  const frontRightSteer = new THREE.Group();
  frontLeftSteer.position.set(-0.84, 0.34, -1.48);
  frontRightSteer.position.set(0.84, 0.34, -1.48);
  root.add(frontLeftSteer);
  root.add(frontRightSteer);

  const rearLeftMount = new THREE.Group();
  const rearRightMount = new THREE.Group();
  rearLeftMount.position.set(-0.86, 0.36, 1.56);
  rearRightMount.position.set(0.86, 0.36, 1.56);
  root.add(rearLeftMount);
  root.add(rearRightMount);

  const wheelSpinGroups: THREE.Group[] = [];
  const tireSidewallMats: THREE.MeshStandardMaterial[] = [];

  const compoundColor = TIRE_SPECS[tireCompound].color;

  const createWheel = (parent: THREE.Group, isRear: boolean, side: number) => {
    const spinGroup = new THREE.Group();
    parent.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    const radius = isRear ? 0.36 : 0.34;
    const width = isRear ? 0.42 : 0.33;

    const tireGeo = track(new THREE.CylinderGeometry(radius, radius, width, 24));
    tireGeo.rotateZ(Math.PI / 2);
    const tireMesh = new THREE.Mesh(tireGeo, rubberMat);
    tireMesh.castShadow = isDetailedPlayer;
    spinGroup.add(tireMesh);

    const rimGeo = track(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.015, 14));
    rimGeo.rotateZ(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rimMesh);

    const hubGeo = track(new THREE.CylinderGeometry(0.06, 0.06, width + 0.03, 10));
    hubGeo.rotateZ(Math.PI / 2);
    const hubMesh = new THREE.Mesh(hubGeo, titaniumMat);
    spinGroup.add(hubMesh);

    // Sidewall compound color ring (outer & inner visibility)
    const ringGeo = track(new THREE.TorusGeometry(radius * 0.72, 0.018, 6, 24));
    ringGeo.rotateY(Math.PI / 2);
    const ringMat = track(
      new THREE.MeshStandardMaterial({
        color: compoundColor,
        emissive: compoundColor,
        emissiveIntensity: 0.25,
        roughness: 0.4,
      }),
    );
    tireSidewallMats.push(ringMat);
    const ringOuter = new THREE.Mesh(ringGeo, ringMat);
    ringOuter.position.x = side * (width * 0.5 + 0.005);
    spinGroup.add(ringOuter);
  };

  createWheel(frontLeftSteer, false, -1);
  createWheel(frontRightSteer, false, 1);
  createWheel(rearLeftMount, true, -1);
  createWheel(rearRightMount, true, 1);

  const rig: FormulaCarRig = {
    root,
    chassisGroup,
    frontLeftSteer,
    frontRightSteer,
    wheelSpinGroups,
    tireSidewallMats,
    steeringWheelGroup,
    drsFlap,
    rainLightMat,
    mirrorLeftMat,
    mirrorRightMat,
    cockpitCanvas,
    cockpitCtx,
    cockpitTex,
    driverNumber,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };

  updateCockpitDisplay(rig, {
    speedKmh: 0,
    gear: 0,
    rpm: 3500,
    maxRpm: 15000,
    tireCompound,
    tireWear: 0,
    fuelKg: 100,
    position: 1,
    damage: 0,
  });

  return rig;
}

export function updateCarTireCompoundColor(rig: FormulaCarRig, compound: TireCompound): void {
  const colorHex = TIRE_SPECS[compound].color;
  for (const mat of rig.tireSidewallMats) {
    mat.color.set(colorHex);
    mat.emissive.set(colorHex);
  }
}

export function updateCockpitDisplay(rig: FormulaCarRig, data: CockpitTelemetryData): void {
  const ctx = rig.cockpitCtx;
  const w = rig.cockpitCanvas.width;
  const h = rig.cockpitCanvas.height;

  ctx.fillStyle = '#090C12';
  ctx.fillRect(0, 0, w, h);

  // RPM Shift LED Strip at top
  const rpmRatio = Math.min(1, Math.max(0, data.rpm / data.maxRpm));
  const totalLeds = 15;
  const activeLeds = Math.round(rpmRatio * totalLeds);
  for (let i = 0; i < totalLeds; i++) {
    const x = 14 + i * 15.5;
    if (i < activeLeds) {
      ctx.fillStyle = i < 5 ? '#22C55E' : i < 10 ? '#EF4444' : '#3B82F6';
    } else {
      ctx.fillStyle = '#1E2430';
    }
    ctx.beginPath();
    ctx.arc(x, 16, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center Gear Box
  ctx.fillStyle = '#151B26';
  ctx.fillRect(92, 34, 72, 72);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(92, 34, 72, 72);

  const gearText = data.gear === -1 ? 'R' : data.gear === 0 ? 'N' : String(data.gear);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(gearText, 128, 72);

  // Left: Speed + Position
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('KM/H', 14, 48);
  ctx.fillStyle = '#FACC15';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(String(Math.round(data.speedKmh)).padStart(3, '0'), 14, 76);

  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`P${data.position}`, 14, 108);

  // Right: Tire + Fuel
  ctx.textAlign = 'right';
  const tireSpec = TIRE_SPECS[data.tireCompound];
  ctx.fillStyle = tireSpec.color;
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`${tireSpec.shortLabel} ${Math.max(0, Math.round(100 - data.tireWear))}%`, w - 14, 54);

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`FUEL ${data.fuelKg.toFixed(1)}kg`, w - 14, 82);

  ctx.fillStyle = data.damage > 600 ? '#EF4444' : '#E2E8F0';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`DMG ${Math.round(data.damage)}`, w - 14, 108);

  // Bottom bar: RPM text
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(14, 128, w - 28, 18);
  ctx.fillStyle = rpmRatio > 0.88 ? '#EF4444' : '#22C55E';
  ctx.fillRect(14, 128, (w - 28) * rpmRatio, 18);

  rig.cockpitTex.needsUpdate = true;
}
