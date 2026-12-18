import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildFormulaCar } from '../engine/carBuilder';
import { TireCompound } from '../types/racing';

interface CarShowroom3DProps {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  helmetColor: string;
  driverNumber: number;
  tireCompound?: TireCompound;
  className?: string;
}

export const CarShowroom3D: React.FC<CarShowroom3DProps> = ({
  primaryColor,
  secondaryColor,
  accentColor,
  helmetColor,
  driverNumber,
  tireCompound = 'SOFT',
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const gl = document.createElement('canvas').getContext('webgl2');
    let isSoft = !gl;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    }

    const w = container.clientWidth || 480;
    const h = container.clientHeight || 280;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoft, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.set(4.2, 2.0, 4.4);
    camera.lookAt(0, 0.45, 0);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.8);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff7ed, 2.2);
    key.position.set(6, 9, 5);
    scene.add(key);

    // Showroom turntable platform
    const discGeo = new THREE.CylinderGeometry(3.3, 3.5, 0.14, 48);
    const discMat = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.35, metalness: 0.65 });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.07;
    scene.add(disc);

    const ringGeo = new THREE.TorusGeometry(3.28, 0.03, 8, 64);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: accentColor });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.01;
    scene.add(ring);

    const carRig = buildFormulaCar({
      primaryColor,
      secondaryColor,
      accentColor,
      helmetColor,
      driverNumber,
      tireCompound,
      isDetailedPlayer: true,
    });
    scene.add(carRig.root);

    let frameId = 0;
    let angle = 0.6;
    let destroyed = false;

    const renderOnce = () => {
      if (destroyed) return;
      angle += isSoft ? 0.04 : 0.006;
      carRig.root.rotation.y = angle;
      renderer.render(scene, camera);

      if (isSoft) {
        frameId = window.setTimeout(() => requestAnimationFrame(renderOnce), 120);
      } else {
        frameId = requestAnimationFrame(renderOnce);
      }
    };
    renderOnce();

    const handleResize = () => {
      if (!container || destroyed) return;
      const nw = container.clientWidth || 480;
      const nh = container.clientHeight || 280;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      destroyed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      carRig.dispose();
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [primaryColor, secondaryColor, accentColor, helmetColor, driverNumber, tireCompound]);

  return <div ref={mountRef} className={`w-full h-full ${className}`} />;
};
