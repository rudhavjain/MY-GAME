import * as THREE from 'three';
import { TIRE_SPECS } from '../data/racingData';
import { TireCompound } from '../types/racing';

export interface PitCrewRig {
  group: THREE.Group;
  mechanics: Array<{
    mesh: THREE.Group;
    restOffset: THREE.Vector3;
    workOffset: THREE.Vector3;
    gunTip?: THREE.Mesh;
  }>;
  freshTires: THREE.Mesh[];
  freshTireMats: THREE.MeshStandardMaterial[];
  gantryLightMat: THREE.MeshStandardMaterial;
  setActiveState: (progress: number, isWorking: boolean, compound: TireCompound) => void;
  dispose: () => void;
}

export function buildPitCrew(teamColor: string): PitCrewRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const suitMat = track(
    new THREE.MeshStandardMaterial({
      color: teamColor,
      roughness: 0.6,
      metalness: 0.15,
    }),
  );
  const helmetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.25,
      metalness: 0.3,
    }),
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181b20,
      roughness: 0.7,
      metalness: 0.2,
    }),
  );

  // Overhead Pit Gantry Boom + Release Light
  const postGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 10));
  const post = new THREE.Mesh(postGeo, darkMat);
  post.position.set(2.4, 1.8, 0);
  group.add(post);

  const boomGeo = track(new THREE.BoxGeometry(2.6, 0.12, 0.16));
  const boom = new THREE.Mesh(boomGeo, darkMat);
  boom.position.set(1.2, 3.55, 0);
  group.add(boom);

  const gantryLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    }),
  );
  const lightBoxGeo = track(new THREE.BoxGeometry(0.45, 0.26, 0.18));
  const lightBox = new THREE.Mesh(lightBoxGeo, gantryLightMat);
  lightBox.position.set(0, 3.3, -0.5);
  group.add(lightBox);

  const createCrewMember = (hasGun: boolean): { mesh: THREE.Group; gunTip?: THREE.Mesh } => {
    const m = new THREE.Group();

    const legsGeo = track(new THREE.BoxGeometry(0.32, 0.85, 0.22));
    const legs = new THREE.Mesh(legsGeo, darkMat);
    legs.position.y = 0.425;
    m.add(legs);

    const torsoGeo = track(new THREE.BoxGeometry(0.42, 0.65, 0.28));
    const torso = new THREE.Mesh(torsoGeo, suitMat);
    torso.position.y = 1.15;
    m.add(torso);

    const headGeo = track(new THREE.SphereGeometry(0.16, 12, 10));
    const head = new THREE.Mesh(headGeo, helmetMat);
    head.position.y = 1.66;
    m.add(head);

    let gunTip: THREE.Mesh | undefined;
    if (hasGun) {
      const gunGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 0.36, 8));
      gunGeo.rotateX(Math.PI / 2);
      gunTip = new THREE.Mesh(gunGeo, darkMat);
      gunTip.position.set(0, 0.95, 0.3);
      m.add(gunTip);
    }

    group.add(m);
    return { mesh: m, gunTip };
  };

  // Positions around the car (car faces -Z inside pit box)
  const specs: Array<{ rest: [number, number, number]; work: [number, number, number]; gun: boolean; tire: boolean }> = [
    // Front Jack
    { rest: [1.8, 0, -3.1], work: [0, 0, -2.95], gun: false, tire: false },
    // Rear Jack
    { rest: [1.8, 0, 3.0], work: [0, 0, 2.85], gun: false, tire: false },
    // 4 Wheel Gunners
    { rest: [-2.1, 0, -1.5], work: [-1.25, 0, -1.48], gun: true, tire: false },
    { rest: [2.1, 0, -1.5], work: [1.25, 0, -1.48], gun: true, tire: false },
    { rest: [-2.1, 0, 1.55], work: [-1.25, 0, 1.56], gun: true, tire: false },
    { rest: [2.1, 0, 1.55], work: [1.25, 0, 1.56], gun: true, tire: false },
    // 4 Tire Carriers
    { rest: [-2.5, 0, -2.1], work: [-1.55, 0, -1.9], gun: false, tire: true },
    { rest: [2.5, 0, -2.1], work: [1.55, 0, -1.9], gun: false, tire: true },
    { rest: [-2.5, 0, 2.1], work: [-1.55, 0, 1.95], gun: false, tire: true },
    { rest: [2.5, 0, 2.1], work: [1.55, 0, 1.95], gun: false, tire: true },
  ];

  const mechanics: PitCrewRig['mechanics'] = [];
  const freshTires: THREE.Mesh[] = [];
  const freshTireMats: THREE.MeshStandardMaterial[] = [];

  for (const s of specs) {
    const { mesh, gunTip } = createCrewMember(s.gun);
    const restOffset = new THREE.Vector3(...s.rest);
    const workOffset = new THREE.Vector3(...s.work);
    mesh.position.copy(restOffset);
    mesh.lookAt(0, 0, s.work[2]);

    if (s.tire) {
      const tireGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.32, 16));
      tireGeo.rotateZ(Math.PI / 2);
      const tMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x16181c,
          roughness: 0.85,
        }),
      );
      const tireMesh = new THREE.Mesh(tireGeo, tMat);
      tireMesh.position.set(0, 0.72, 0.34);

      const stripeGeo = track(new THREE.TorusGeometry(0.24, 0.022, 6, 16));
      stripeGeo.rotateY(Math.PI / 2);
      const stripeMat = track(
        new THREE.MeshStandardMaterial({
          color: TIRE_SPECS.MEDIUM.color,
          emissive: TIRE_SPECS.MEDIUM.color,
          emissiveIntensity: 0.3,
        }),
      );
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.x = 0.16;
      tireMesh.add(stripe);

      mesh.add(tireMesh);
      freshTires.push(tireMesh);
      freshTireMats.push(stripeMat);
    }

    mechanics.push({ mesh, restOffset, workOffset, gunTip });
  }

  return {
    group,
    mechanics,
    freshTires,
    freshTireMats,
    gantryLightMat,
    setActiveState: (progress: number, isWorking: boolean, compound: TireCompound) => {
      const color = TIRE_SPECS[compound].color;
      for (const tm of freshTireMats) {
        tm.color.set(color);
        tm.emissive.set(color);
      }

      if (!isWorking) {
        for (const m of mechanics) {
          m.mesh.position.lerp(m.restOffset, 0.12);
          m.mesh.lookAt(0, 0, m.workOffset.z);
        }
        gantryLightMat.color.set(0x22c55e);
        gantryLightMat.emissive.set(0x22c55e);
        gantryLightMat.emissiveIntensity = 0.35;
        return;
      }

      // 0..0.2: rush in, 0.2..0.85: work & swap, 0.85..1.0: clear out + green light
      const engage = progress < 0.2 ? progress / 0.2 : progress > 0.85 ? Math.max(0, 1 - (progress - 0.85) / 0.15) : 1;

      for (const m of mechanics) {
        m.mesh.position.lerpVectors(m.restOffset, m.workOffset, engage);
        m.mesh.lookAt(0, 0, m.workOffset.z);
        if (m.gunTip && progress >= 0.2 && progress <= 0.82) {
          m.gunTip.rotation.z += 0.6;
        }
      }

      for (const ft of freshTires) {
        ft.visible = progress < 0.65;
      }

      if (progress >= 0.92) {
        gantryLightMat.color.set(0x22c55e);
        gantryLightMat.emissive.set(0x22c55e);
        gantryLightMat.emissiveIntensity = 2.2;
      } else {
        gantryLightMat.color.set(0xef4444);
        gantryLightMat.emissive.set(0xef4444);
        gantryLightMat.emissiveIntensity = 1.8;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
