import * as THREE from 'three';
import { CircuitDefinition, GraphicsQuality, WeatherType } from '../types/racing';

export interface TrackSample {
  t: number;
  arcLen: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  curvature: number;
  sector: 0 | 1 | 2;
}

export interface BuiltTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  samples: TrackSample[];
  totalLength: number;
  halfWidth: number;
  pitSide: 1 | -1;
  pitLaneCenterOffset: number;
  pitStartT: number;
  pitEndT: number;
  pitBoxT: number;
  pitBoxWorldPos: THREE.Vector3;
  pitBoxHeading: number;
  asphaltMaterial: THREE.MeshPhysicalMaterial;
  startLights: THREE.MeshStandardMaterial[];
  floodLights: THREE.PointLight[];
  broadcastCameras: THREE.Vector3[];
  projectPoint: (x: number, z: number, hintIndex?: number) => {
    sampleIndex: number;
    sample: TrackSample;
    lateralOffset: number;
    distSq: number;
  };
  setWeatherVisuals: (weather: WeatherType, wetness: number) => void;
  setStartLights: (litCount: number, isGreen?: boolean) => void;
  dispose: () => void;
}

const SAMPLE_COUNT = 1200;

function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#24272e';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle racing groove darkened in center
  const groove = ctx.createLinearGradient(0, 0, 512, 0);
  groove.addColorStop(0, 'rgba(0,0,0,0.0)');
  groove.addColorStop(0.25, 'rgba(0,0,0,0.12)');
  groove.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  groove.addColorStop(0.75, 'rgba(0,0,0,0.12)');
  groove.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = groove;
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt mineral grain
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp white track edge boundary lines
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(10, 0, 10, 512);
  ctx.fillRect(492, 0, 10, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 140);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createKerbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 128, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 220);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      const even = ((x / size) + (y / size)) % 2 === 0;
      ctx.fillStyle = even ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPitSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1E232B';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(6, 0, 8, 512);
  ctx.fillRect(242, 0, 8, 512);
  // Pit speed limit markings
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('80', 128, 160);
  ctx.fillText('PIT', 128, 340);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildTrack(
  circuit: CircuitDefinition,
  maxAnisotropy: number,
  quality: GraphicsQuality,
  teamColor: string,
): BuiltTrack {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackRes = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const controlVecs = circuit.controlPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(controlVecs, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();
  const halfWidth = circuit.trackWidth * 0.5;
  const pitSide = circuit.pitSide;

  // Pit lane runs parallel to main straight around t in [0.89..1.0] and [0.0..0.11]
  // Using unwrapped s in [-0.11..0.11] centered on start/finish (t=0)
  const pitStartT = 0.88;
  const pitEndT = 0.12;
  const pitBoxT = 0.025;
  const pitLaneCenterOffset = pitSide * (halfWidth + 7.5);

  const samples: TrackSample[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const sector: 0 | 1 | 2 =
      t < circuit.sectorSplits[0] ? 0 : t < circuit.sectorSplits[1] ? 1 : 2;
    samples.push({
      t,
      arcLen: t * totalLength,
      pos,
      tangent,
      right,
      curvature: 0,
      sector,
    });
  }

  // Compute signed curvature at each sample
  const stepDist = totalLength / SAMPLE_COUNT;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 2) % SAMPLE_COUNT];
    const dTan = next.tangent.clone().sub(prev.tangent);
    const signedCurv = dTan.dot(samples[i].right) / (4 * stepDist);
    samples[i].curvature = signedCurv;
  }

  // Build Continuous Track Ribbon + Kerbs + Barriers
  const ribbonPositions: number[] = [];
  const ribbonUvs: number[] = [];
  const ribbonIndices: number[] = [];

  const leftKerbPos: number[] = [];
  const leftKerbUv: number[] = [];
  const leftKerbIdx: number[] = [];

  const rightKerbPos: number[] = [];
  const rightKerbUv: number[] = [];
  const rightKerbIdx: number[] = [];

  const kerbWidth = 1.4;

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const s = samples[i % SAMPLE_COUNT];
    const v = (i / SAMPLE_COUNT);

    const lx = s.pos.x - s.right.x * halfWidth;
    const lz = s.pos.z - s.right.z * halfWidth;
    const rx = s.pos.x + s.right.x * halfWidth;
    const rz = s.pos.z + s.right.z * halfWidth;

    ribbonPositions.push(lx, 0.01, lz, rx, 0.01, rz);
    ribbonUvs.push(0, v, 1, v);

    // Left kerb
    const lkxOut = s.pos.x - s.right.x * (halfWidth + kerbWidth);
    const lkzOut = s.pos.z - s.right.z * (halfWidth + kerbWidth);
    leftKerbPos.push(lkxOut, 0.025, lkzOut, lx, 0.025, lz);
    leftKerbUv.push(0, v, 1, v);

    // Right kerb
    const rkxOut = s.pos.x + s.right.x * (halfWidth + kerbWidth);
    const rkzOut = s.pos.z + s.right.z * (halfWidth + kerbWidth);
    rightKerbPos.push(rx, 0.025, rz, rkxOut, 0.025, rkzOut);
    rightKerbUv.push(0, v, 1, v);

    if (i < SAMPLE_COUNT) {
      const base = i * 2;
      ribbonIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      leftKerbIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      rightKerbIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const trackGeo = trackRes(new THREE.BufferGeometry());
  trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPositions, 3));
  trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribbonUvs, 2));
  trackGeo.setIndex(ribbonIndices);
  trackGeo.computeVertexNormals();

  const asphaltTex = trackRes(createAsphaltTexture(maxAnisotropy));
  const asphaltMaterial = trackRes(
    new THREE.MeshPhysicalMaterial({
      map: asphaltTex,
      roughness: 0.78,
      metalness: 0.05,
      clearcoat: 0.0,
      clearcoatRoughness: 0.4,
    }),
  );
  const trackMesh = new THREE.Mesh(trackGeo, asphaltMaterial);
  trackMesh.receiveShadow = true;
  group.add(trackMesh);

  // Kerbs
  const kerbTex = trackRes(createKerbTexture(maxAnisotropy));
  const kerbMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: kerbTex,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );
  for (const [kPos, kUv, kIdx] of [
    [leftKerbPos, leftKerbUv, leftKerbIdx],
    [rightKerbPos, rightKerbUv, rightKerbIdx],
  ] as const) {
    const kGeo = trackRes(new THREE.BufferGeometry());
    kGeo.setAttribute('position', new THREE.Float32BufferAttribute(kPos, 3));
    kGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kUv, 2));
    kGeo.setIndex(kIdx as unknown as number[]);
    kGeo.computeVertexNormals();
    const kMesh = new THREE.Mesh(kGeo, kerbMat);
    kMesh.receiveShadow = true;
    group.add(kMesh);
  }

  // Natural Outer Terrain extending to horizon (grass, desert, or harbor water)
  const groundColor =
    circuit.theme === 'DESERT_NIGHT'
      ? 0x3b3124
      : circuit.theme === 'HARBOR'
      ? 0x0b3a53
      : 0x1e3824;
  const groundGeo = trackRes(new THREE.CircleGeometry(1400, 48));
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: circuit.theme === 'HARBOR' ? 0.18 : 0.94,
      metalness: circuit.theme === 'HARBOR' ? 0.45 : 0.0,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.y = -0.06;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Runoff apron band slightly wider than track
  const runoffPositions: number[] = [];
  const runoffIndices: number[] = [];
  const runoffExtra = circuit.theme === 'HARBOR' ? 3.2 : 8.5;
  for (let i = 0; i <= SAMPLE_COUNT; i += 2) {
    const s = samples[i % SAMPLE_COUNT];
    const lx = s.pos.x - s.right.x * (halfWidth + runoffExtra);
    const lz = s.pos.z - s.right.z * (halfWidth + runoffExtra);
    const rx = s.pos.x + s.right.x * (halfWidth + runoffExtra);
    const rz = s.pos.z + s.right.z * (halfWidth + runoffExtra);
    runoffPositions.push(lx, -0.02, lz, rx, -0.02, rz);
  }
  const rCount = runoffPositions.length / 6 - 1;
  for (let i = 0; i < rCount; i++) {
    const b = i * 2;
    runoffIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const runoffGeo = trackRes(new THREE.BufferGeometry());
  runoffGeo.setAttribute('position', new THREE.Float32BufferAttribute(runoffPositions, 3));
  runoffGeo.setIndex(runoffIndices);
  runoffGeo.computeVertexNormals();
  const runoffMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: circuit.theme === 'HARBOR' ? 0x334155 : circuit.theme === 'DESERT_NIGHT' ? 0x252a34 : 0x3b4439,
      roughness: 0.92,
    }),
  );
  const runoffMesh = new THREE.Mesh(runoffGeo, runoffMat);
  runoffMesh.receiveShadow = true;
  group.add(runoffMesh);

  // Track Barriers (skip outer barrier on pitSide along pit opening!)
  const barrierOffset = halfWidth + (circuit.theme === 'HARBOR' ? 2.4 : 4.2);
  const barrierMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.4,
      metalness: 0.6,
    }),
  );
  const barrierTopMat = trackRes(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.45,
      metalness: 0.2,
    }),
  );

  const barrierGeo = trackRes(new THREE.BoxGeometry(0.45, 1.05, 6.2));
  const barrierCapGeo = trackRes(new THREE.BoxGeometry(0.52, 0.22, 6.2));
  const barrierDummy = new THREE.Object3D();

  const barrierMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 4) {
    const s = samples[i];
    const inPitWindow = s.t >= pitStartT - 0.02 || s.t <= pitEndT + 0.02;

    for (const side of [-1, 1] as const) {
      if (inPitWindow && side === pitSide) continue; // Leave gap for pit lane!
      const bx = s.pos.x + s.right.x * side * barrierOffset;
      const bz = s.pos.z + s.right.z * side * barrierOffset;
      barrierDummy.position.set(bx, 0.52, bz);
      barrierDummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      barrierDummy.updateMatrix();
      barrierMatrices.push(barrierDummy.matrix.clone());
    }
  }

  const barrierInst = new THREE.InstancedMesh(barrierGeo, barrierMat, barrierMatrices.length);
  const barrierCapInst = new THREE.InstancedMesh(barrierCapGeo, barrierTopMat, barrierMatrices.length);
  barrierMatrices.forEach((m, idx) => {
    barrierInst.setMatrixAt(idx, m);
    const capM = m.clone();
    const pos = new THREE.Vector3().setFromMatrixPosition(capM);
    pos.y += 0.56;
    capM.setPosition(pos);
    barrierCapInst.setMatrixAt(idx, capM);
  });
  barrierInst.computeBoundingSphere();
  barrierCapInst.computeBoundingSphere();
  group.add(barrierInst);
  group.add(barrierCapInst);

  // Start / Finish Line & Grid Gantry with 5 Red Starting Lights
  const sfSample = samples[0];
  const sfAngle = Math.atan2(sfSample.tangent.x, sfSample.tangent.z);

  const checkTex = trackRes(createCheckeredTexture(maxAnisotropy));
  const checkGeo = trackRes(new THREE.PlaneGeometry(circuit.trackWidth, 3.2));
  const checkMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: checkTex,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const checkLine = new THREE.Mesh(checkGeo, checkMat);
  checkLine.rotation.x = -Math.PI / 2;
  checkLine.rotation.z = sfAngle;
  checkLine.position.set(sfSample.pos.x, 0.03, sfSample.pos.z);
  group.add(checkLine);

  // Starting Grid Boxes (20 slots staggered behind start line)
  const gridBoxGeo = trackRes(new THREE.PlaneGeometry(2.2, 0.25));
  const gridBoxMat = trackRes(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  for (let g = 0; g < 20; g++) {
    const distBack = 10 + g * 8;
    const tGrid = (1 - distBack / totalLength + 1) % 1;
    const idx = Math.floor(tGrid * SAMPLE_COUNT) % SAMPLE_COUNT;
    const gs = samples[idx];
    const lat = (g % 2 === 0 ? -1 : 1) * (halfWidth * 0.36);
    const gMesh = new THREE.Mesh(gridBoxGeo, gridBoxMat);
    gMesh.rotation.x = -Math.PI / 2;
    gMesh.rotation.z = Math.atan2(gs.tangent.x, gs.tangent.z);
    gMesh.position.set(gs.pos.x + gs.right.x * lat, 0.028, gs.pos.z + gs.right.z * lat);
    group.add(gMesh);
  }

  // Starting Gantry Bridge + 5 Red Light Pods
  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(sfSample.pos);
  gantryGroup.rotation.y = sfAngle;
  group.add(gantryGroup);

  const gantryDarkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.6 }));
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(trackRes(new THREE.BoxGeometry(0.9, 7.2, 0.9)), gantryDarkMat);
    pillar.position.set(side * (halfWidth + 1.5), 3.6, 0);
    gantryGroup.add(pillar);
  }
  const bridge = new THREE.Mesh(
    trackRes(new THREE.BoxGeometry(circuit.trackWidth + 4, 1.3, 1.1)),
    gantryDarkMat,
  );
  bridge.position.set(0, 6.8, 0);
  gantryGroup.add(bridge);

  const startLights: THREE.MeshStandardMaterial[] = [];
  const podGeo = trackRes(new THREE.CylinderGeometry(0.28, 0.28, 0.35, 16));
  podGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const lMat = trackRes(
      new THREE.MeshStandardMaterial({
        color: 0x280505,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.2,
      }),
    );
    startLights.push(lMat);
    const pod = new THREE.Mesh(podGeo, lMat);
    pod.position.set(-2.4 + i * 1.2, 5.9, 0.5);
    gantryGroup.add(pod);
  }

  // Physical Pit Lane Ribbon + Pit Buildings + Pit Box Marker
  const pitPositions: number[] = [];
  const pitUvs: number[] = [];
  const pitIndices: number[] = [];
  const pitHalfW = 4.2;

  // Walk from pitStartT (0.88) -> 1.0 -> pitEndT (0.12)
  const pitStepCount = 120;
  for (let i = 0; i <= pitStepCount; i++) {
    const u = i / pitStepCount; // 0 to 1
    const rawT = pitStartT + u * (1 - pitStartT + pitEndT);
    const t = rawT >= 1 ? rawT - 1 : rawT;
    const sIdx = Math.floor(t * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = samples[sIdx];

    // Taper smoothly at entry (0..0.15) and exit (0.85..1.0)
    let taper = 1;
    if (u < 0.15) taper = u / 0.15;
    else if (u > 0.85) taper = (1 - u) / 0.15;

    const centerOff = pitSide * (halfWidth + 1.5 + taper * 6.0);
    const cx = s.pos.x + s.right.x * centerOff;
    const cz = s.pos.z + s.right.z * centerOff;

    const lx = cx - s.right.x * pitHalfW;
    const lz = cz - s.right.z * pitHalfW;
    const rx = cx + s.right.x * pitHalfW;
    const rz = cz + s.right.z * pitHalfW;

    pitPositions.push(lx, 0.015, lz, rx, 0.015, rz);
    pitUvs.push(0, u, 1, u);

    if (i < pitStepCount) {
      const b = i * 2;
      pitIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const pitGeo = trackRes(new THREE.BufferGeometry());
  pitGeo.setAttribute('position', new THREE.Float32BufferAttribute(pitPositions, 3));
  pitGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pitUvs, 2));
  pitGeo.setIndex(pitIndices);
  pitGeo.computeVertexNormals();

  const pitTex = trackRes(createPitSurfaceTexture(maxAnisotropy));
  const pitMat = trackRes(
    new THREE.MeshStandardMaterial({
      map: pitTex,
      roughness: 0.72,
    }),
  );
  const pitMesh = new THREE.Mesh(pitGeo, pitMat);
  pitMesh.receiveShadow = true;
  group.add(pitMesh);

  // Pit Buildings & Team Garages parallel to pit lane
  const pitBuildingSample = samples[Math.floor(0.01 * SAMPLE_COUNT)];
  const buildingDist = pitSide * (halfWidth + 16.5);
  const pitBuildingGroup = new THREE.Group();
  pitBuildingGroup.position.set(
    pitBuildingSample.pos.x + pitBuildingSample.right.x * buildingDist,
    0,
    pitBuildingSample.pos.z + pitBuildingSample.right.z * buildingDist,
  );
  pitBuildingGroup.rotation.y = Math.atan2(pitBuildingSample.tangent.x, pitBuildingSample.tangent.z);
  group.add(pitBuildingGroup);

  const pbWallMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.2 }));
  const pbGlassMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.25, roughness: 0.1, metalness: 0.8 }));
  const pbMain = new THREE.Mesh(trackRes(new THREE.BoxGeometry(9.5, 8.5, 95)), pbWallMat);
  pbMain.position.y = 4.25;
  pitBuildingGroup.add(pbMain);

  const pbGlass = new THREE.Mesh(trackRes(new THREE.BoxGeometry(9.7, 2.4, 88)), pbGlassMat);
  pbGlass.position.y = 6.2;
  pitBuildingGroup.add(pbGlass);

  // Player Pit Box World Pos & Highlighted Stop Pad
  const pitBoxSample = samples[Math.floor(pitBoxT * SAMPLE_COUNT) % SAMPLE_COUNT];
  const pitBoxWorldPos = new THREE.Vector3(
    pitBoxSample.pos.x + pitBoxSample.right.x * pitLaneCenterOffset,
    0,
    pitBoxSample.pos.z + pitBoxSample.right.z * pitLaneCenterOffset,
  );
  const pitBoxHeading = Math.atan2(-pitBoxSample.tangent.x, -pitBoxSample.tangent.z);

  const pitPadGeo = trackRes(new THREE.PlaneGeometry(3.4, 6.2));
  const pitPadMat = trackRes(
    new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const pitPad = new THREE.Mesh(pitPadGeo, pitPadMat);
  pitPad.rotation.x = -Math.PI / 2;
  pitPad.rotation.z = pitBoxHeading;
  pitPad.position.set(pitBoxWorldPos.x, 0.035, pitBoxWorldPos.z);
  group.add(pitPad);

  // Pit Speed Limit "80" Sign Boards at pit entry & exit
  const makePitBoard = (tPos: number, label: string) => {
    const s = samples[Math.floor(tPos * SAMPLE_COUNT) % SAMPLE_COUNT];
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 66);
    const tex = trackRes(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      trackRes(new THREE.BoxGeometry(1.5, 1.5, 0.15)),
      trackRes(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })),
    );
    board.position.set(
      s.pos.x + s.right.x * pitSide * (halfWidth + 2.5),
      2.3,
      s.pos.z + s.right.z * pitSide * (halfWidth + 2.5),
    );
    board.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
    group.add(board);
  };
  makePitBoard(0.905, '80');
  makePitBoard(0.095, 'END');

  // Grandstands + Instanced Spectators along straights & iconic corners
  const standPositions = [0.02, 0.18, 0.42, 0.72, 0.88];
  const standMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
  const roofMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }));
  const specGeo = trackRes(new THREE.BoxGeometry(0.45, 0.7, 0.4));
  const specMat = trackRes(new THREE.MeshStandardMaterial({ roughness: 0.7 }));
  const specPalette = [0xef4444, 0xfacc15, 0x3b82f6, 0x22c55e, 0xf97316, 0xf8fafc, 0xa855f7];

  const specTransforms: Array<{ matrix: THREE.Matrix4; color: number }> = [];
  const specDummy = new THREE.Object3D();

  for (const st of standPositions) {
    const s = samples[Math.floor(st * SAMPLE_COUNT) % SAMPLE_COUNT];
    const side = st === 0.02 ? (-pitSide as 1 | -1) : 1;
    const standCenter = new THREE.Vector3(
      s.pos.x + s.right.x * side * (halfWidth + 14),
      0,
      s.pos.z + s.right.z * side * (halfWidth + 14),
    );
    const standYaw = Math.atan2(s.tangent.x, s.tangent.z) + (side === 1 ? Math.PI : 0);

    const standGroup = new THREE.Group();
    standGroup.position.copy(standCenter);
    standGroup.rotation.y = standYaw;
    group.add(standGroup);

    const base = new THREE.Mesh(trackRes(new THREE.BoxGeometry(8, 5, 34)), standMat);
    base.position.set(0, 2.5, 0);
    standGroup.add(base);

    const roof = new THREE.Mesh(trackRes(new THREE.BoxGeometry(9.5, 0.4, 35)), roofMat);
    roof.position.set(-1, 7.2, 0);
    standGroup.add(roof);

    // Populate spectators on bleachers
    const rows = quality === 'LOW' ? 2 : 4;
    const cols = quality === 'LOW' ? 12 : 24;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        specDummy.position.set(-2.5 + r * 1.4, 1.5 + r * 0.9, -15 + (c / cols) * 30);
        specDummy.rotation.set(0, 0, 0);
        specDummy.updateMatrix();
        const worldMat = new THREE.Matrix4().multiplyMatrices(
          new THREE.Matrix4().compose(standCenter, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, standYaw, 0)), new THREE.Vector3(1, 1, 1)),
          specDummy.matrix,
        );
        specTransforms.push({
          matrix: worldMat,
          color: specPalette[Math.floor(Math.random() * specPalette.length)],
        });
      }
    }
  }

  if (specTransforms.length > 0) {
    const specInst = new THREE.InstancedMesh(specGeo, specMat, specTransforms.length);
    specTransforms.forEach((item, idx) => {
      specInst.setMatrixAt(idx, item.matrix);
      specInst.setColorAt(idx, new THREE.Color(item.color));
    });
    specInst.computeBoundingSphere();
    group.add(specInst);
  }

  // Environmental Props (Trees for European/Technical, Yachts/Towers for Harbor/Desert)
  if (circuit.theme === 'EUROPEAN' || circuit.theme === 'TECHNICAL') {
    const treeCount = quality === 'LOW' ? 60 : 140;
    const trunkGeo = trackRes(new THREE.CylinderGeometry(0.35, 0.55, 3.2, 6));
    const trunkMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 }));
    const crownGeo = trackRes(new THREE.ConeGeometry(2.6, 7.2, 7));
    const crownMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.85 }));

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const tDummy = new THREE.Object3D();
    let placed = 0;

    for (let i = 0; i < treeCount * 3 && placed < treeCount; i++) {
      const s = samples[Math.floor(Math.random() * SAMPLE_COUNT)];
      const side = Math.random() > 0.5 ? 1 : -1;
      const dist = halfWidth + 24 + Math.random() * 140;
      const px = s.pos.x + s.right.x * side * dist;
      const pz = s.pos.z + s.right.z * side * dist;

      // Ensure tree isn't overlapping another segment of track
      let tooClose = false;
      for (let j = 0; j < SAMPLE_COUNT; j += 20) {
        const dx = px - samples[j].pos.x;
        const dz = pz - samples[j].pos.z;
        if (dx * dx + dz * dz < (halfWidth + 20) ** 2) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scale = 0.85 + Math.random() * 0.5;
      tDummy.position.set(px, 1.6 * scale, pz);
      tDummy.scale.set(scale, scale, scale);
      tDummy.updateMatrix();
      trunks.setMatrixAt(placed, tDummy.matrix);

      tDummy.position.set(px, 5.2 * scale, pz);
      tDummy.updateMatrix();
      crowns.setMatrixAt(placed, tDummy.matrix);
      crowns.setColorAt(placed, new THREE.Color().setHSL(0.33 + (Math.random() - 0.5) * 0.05, 0.45, 0.18 + Math.random() * 0.08));
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    group.add(trunks);
    group.add(crowns);
  } else {
    // Architectural towers for Harbor / Desert Night circuits
    const bCount = 24;
    const bGeo = trackRes(new THREE.BoxGeometry(16, 1, 16));
    const bMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 }));
    const bInst = new THREE.InstancedMesh(bGeo, bMat, bCount);
    const bDummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < bCount * 3 && placed < bCount; i++) {
      const s = samples[Math.floor((i / (bCount * 3)) * SAMPLE_COUNT)];
      const side = placed % 2 === 0 ? 1 : -1;
      const dist = halfWidth + 36 + Math.random() * 80;
      const px = s.pos.x + s.right.x * side * dist;
      const pz = s.pos.z + s.right.z * side * dist;
      let tooClose = false;
      for (let j = 0; j < SAMPLE_COUNT; j += 24) {
        const dx = px - samples[j].pos.x;
        const dz = pz - samples[j].pos.z;
        if (dx * dx + dz * dz < (halfWidth + 24) ** 2) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      const h = 24 + Math.random() * 55;
      bDummy.position.set(px, h * 0.5, pz);
      bDummy.scale.set(1, h, 1);
      bDummy.updateMatrix();
      bInst.setMatrixAt(placed, bDummy.matrix);
      placed++;
    }
    bInst.count = placed;
    bInst.computeBoundingSphere();
    group.add(bInst);
  }

  // Trackside Floodlights (illuminate at Night/Sunset!)
  const floodLights: THREE.PointLight[] = [];
  const towerMat = trackRes(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 }));
  const bulbMat = trackRes(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 0 }));

  const floodIndices = [0, 200, 400, 600, 800, 1000];
  for (const idx of floodIndices) {
    const s = samples[idx];
    const side = -pitSide;
    const fx = s.pos.x + s.right.x * side * (halfWidth + 11);
    const fz = s.pos.z + s.right.z * side * (halfWidth + 11);
    const pole = new THREE.Mesh(trackRes(new THREE.CylinderGeometry(0.25, 0.35, 16, 8)), towerMat);
    pole.position.set(fx, 8, fz);
    group.add(pole);

    const head = new THREE.Mesh(trackRes(new THREE.BoxGeometry(3.2, 0.9, 0.8)), bulbMat);
    head.position.set(fx, 16, fz);
    head.lookAt(s.pos.x, 0, s.pos.z);
    group.add(head);

    if (quality !== 'LOW') {
      const pl = new THREE.PointLight(0xfffbeb, 0, 140, 1.4);
      pl.position.set(fx, 15, fz);
      group.add(pl);
      floodLights.push(pl);
    }
  }

  // Broadcast TV Camera positions around the circuit
  const broadcastCameras: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const s = samples[Math.floor((i / 8) * SAMPLE_COUNT)];
    const side = i % 2 === 0 ? 1 : -1;
    broadcastCameras.push(
      new THREE.Vector3(
        s.pos.x + s.right.x * side * (halfWidth + 16),
        6.5,
        s.pos.z + s.right.z * side * (halfWidth + 16),
      ),
    );
  }

  // Closest-point projection helper with optional local hint for O(1) tracking
  const projectPoint = (x: number, z: number, hintIndex?: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined) {
      const windowRadius = 40;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
        const p = samples[idx].pos;
        const dSq = (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      // Fallback full scan if too far from hint
      if (bestDistSq > 1600) {
        bestDistSq = Infinity;
      }
    }

    if (bestDistSq === Infinity) {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const p = samples[i].pos;
        const dSq = (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const s = samples[bestIdx];
    const dx = x - s.pos.x;
    const dz = z - s.pos.z;
    const lateralOffset = dx * s.right.x + dz * s.right.z;

    return {
      sampleIndex: bestIdx,
      sample: s,
      lateralOffset,
      distSq: bestDistSq,
    };
  };

  const setWeatherVisuals = (weather: WeatherType, wetness: number) => {
    // Wet asphalt reflects sky/floodlights via clearcoat & low roughness!
    asphaltMaterial.roughness = THREE.MathUtils.lerp(0.78, 0.14, wetness);
    asphaltMaterial.clearcoat = THREE.MathUtils.lerp(0.0, 0.92, wetness);
    asphaltMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.4, 0.08, wetness);

    const nightMode = weather === 'NIGHT' || weather === 'SUNSET';
    bulbMat.emissiveIntensity = nightMode ? 2.5 : 0;
    const flIntensity = weather === 'NIGHT' ? 280 : weather === 'SUNSET' ? 110 : 0;
    for (const fl of floodLights) {
      fl.intensity = flIntensity;
    }
  };

  const setStartLights = (litCount: number, isGreen = false) => {
    for (let i = 0; i < 5; i++) {
      const m = startLights[i];
      if (isGreen) {
        m.color.setHex(0x052e16);
        m.emissive.setHex(0x22c55e);
        m.emissiveIntensity = 3.0;
      } else if (i < litCount) {
        m.color.setHex(0x450a0a);
        m.emissive.setHex(0xef4444);
        m.emissiveIntensity = 3.2;
      } else {
        m.color.setHex(0x1f0505);
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  };

  return {
    group,
    curve,
    samples,
    totalLength,
    halfWidth,
    pitSide,
    pitLaneCenterOffset,
    pitStartT,
    pitEndT,
    pitBoxT,
    pitBoxWorldPos,
    pitBoxHeading,
    asphaltMaterial,
    startLights,
    floodLights,
    broadcastCameras,
    projectPoint,
    setWeatherVisuals,
    setStartLights,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
