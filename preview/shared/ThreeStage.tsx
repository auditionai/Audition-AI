import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export type ThreeStagePreset =
  | 'spatial-orbs'
  | 'cyber-terrain'
  | 'concert-prism'
  | 'orbital-planet'
  | 'isometric-cubes';

interface ThreeStageProps {
  preset: ThreeStagePreset;
  className?: string;
  accentColor?: string;
}

export const ThreeStage: React.FC<ThreeStageProps> = ({ preset, className = '', accentColor }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const width = Math.max(host.clientWidth || window.innerWidth, 1);
    const height = Math.max(host.clientHeight || window.innerHeight, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.pointerEvents = 'none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 120);
    camera.position.set(0, 0.6, 6.2);

    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 0.8;
      pointer.y = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 0.5;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const disposables: Array<{ dispose: () => void }> = [];
    const primaryHex =
      accentColor ||
      (preset === 'spatial-orbs'
        ? '#38BDF8'
        : preset === 'cyber-terrain'
          ? '#00F5A0'
          : preset === 'concert-prism'
            ? '#F43F5E'
            : preset === 'orbital-planet'
              ? '#60A5FA'
              : '#A855F7');

    scene.add(new THREE.AmbientLight('#ffffff', 0.9));
    const keyLight = new THREE.DirectionalLight(primaryHex, 2.2);
    keyLight.position.set(4, 5, 5);
    const rimLight = new THREE.DirectionalLight('#ffffff', 1.1);
    rimLight.position.set(-4, -2, 3);
    scene.add(keyLight, rimLight);

    let updateFn: (t: number) => void = () => {};

    if (preset === 'spatial-orbs') {
      const orbs: THREE.Mesh[] = [];
      const geo = new THREE.SphereGeometry(0.95, 28, 28);
      const wireMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        wireframe: true,
        transparent: true,
        opacity: 0.25,
      });
      const solidMat = new THREE.MeshStandardMaterial({
        color: '#818cf8',
        roughness: 0.15,
        metalness: 0.75,
        transparent: true,
        opacity: 0.35,
      });
      disposables.push(geo, wireMat, solidMat);
      [
        [-2.4, 0.8, -1.5, 1.1],
        [2.5, -0.5, -1.2, 0.95],
        [0.1, 1.3, -2.5, 1.3],
      ].forEach(([x, y, z, s], idx) => {
        const m = new THREE.Mesh(geo, idx % 2 === 0 ? wireMat : solidMat);
        m.position.set(x, y, z);
        m.scale.setScalar(s);
        scene.add(m);
        orbs.push(m);
      });
      updateFn = (t) => {
        orbs.forEach((m, i) => {
          m.rotation.y = t * (0.14 + i * 0.05);
          m.position.y += Math.sin(t * 0.9 + i) * 0.0018;
        });
      };
    } else if (preset === 'cyber-terrain') {
      const grid = new THREE.GridHelper(28, 36, primaryHex, '#1e293b');
      grid.position.y = -1.6;
      scene.add(grid);
      const ringGeo = new THREE.TorusGeometry(2.1, 0.025, 12, 72);
      const ringMat = new THREE.MeshBasicMaterial({ color: primaryHex, transparent: true, opacity: 0.5 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, 0.5, -2.4);
      scene.add(ring);
      disposables.push(grid.geometry, grid.material as THREE.Material, ringGeo, ringMat);
      updateFn = (t) => {
        grid.position.z = (t * 0.75) % 0.78;
        ring.rotation.z = t * 0.22;
        ring.rotation.x = Math.sin(t * 0.4) * 0.25;
      };
    } else if (preset === 'concert-prism') {
      const prismGeo = new THREE.OctahedronGeometry(1.45, 0);
      const prismMat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        wireframe: true,
        transparent: true,
        opacity: 0.5,
      });
      const coreGeo = new THREE.OctahedronGeometry(0.85, 0);
      const coreMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        metalness: 0.85,
        roughness: 0.2,
        transparent: true,
        opacity: 0.45,
      });
      const prism = new THREE.Mesh(prismGeo, prismMat);
      const core = new THREE.Mesh(coreGeo, coreMat);
      prism.position.z = -1.2;
      core.position.z = -1.2;
      scene.add(prism, core);
      disposables.push(prismGeo, prismMat, coreGeo, coreMat);
      updateFn = (t) => {
        prism.rotation.y = t * 0.3;
        prism.rotation.x = Math.sin(t * 0.35) * 0.2;
        core.rotation.y = -t * 0.45;
      };
    } else if (preset === 'orbital-planet') {
      const globeGeo = new THREE.SphereGeometry(1.5, 22, 18);
      const globeMat = new THREE.MeshBasicMaterial({ color: primaryHex, wireframe: true, transparent: true, opacity: 0.26 });
      const globe = new THREE.Mesh(globeGeo, globeMat);
      globe.position.set(1.4, -0.1, -1.6);
      const orbitGeo = new THREE.TorusGeometry(2.3, 0.018, 8, 80);
      const orbitMat = new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.45 });
      const orbit = new THREE.Mesh(orbitGeo, orbitMat);
      orbit.position.copy(globe.position);
      orbit.rotation.x = 1.15;
      scene.add(globe, orbit);
      disposables.push(globeGeo, globeMat, orbitGeo, orbitMat);
      updateFn = (t) => {
        globe.rotation.y = t * 0.16;
        orbit.rotation.z = t * 0.28;
      };
    } else {
      // isometric-cubes
      const cubes: THREE.Mesh[] = [];
      const geo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
      const mat = new THREE.MeshStandardMaterial({
        color: primaryHex,
        wireframe: true,
        transparent: true,
        opacity: 0.42,
      });
      disposables.push(geo, mat);
      for (let i = 0; i < 9; i++) {
        const c = new THREE.Mesh(geo, mat);
        c.position.set(((i % 3) - 1) * 2.3, (Math.floor(i / 3) - 1) * 1.4, -2.0 - (i % 2));
        scene.add(c);
        cubes.push(c);
      }
      updateFn = (t) => {
        cubes.forEach((c, idx) => {
          c.rotation.x = t * 0.22 + idx * 0.3;
          c.rotation.y = t * 0.3 + idx * 0.2;
        });
      };
    }

    const timer = new THREE.Timer();
    timer.connect(document);

    const animate = () => {
      timer.update();
      const t = timer.getElapsed();
      camera.position.x += (pointer.x - camera.position.x) * 0.04;
      camera.position.y += (0.4 + pointer.y - camera.position.y) * 0.04;
      camera.lookAt(0, 0, -1);
      updateFn(t);
      renderer?.render(scene, camera);
    };
    renderer.setAnimationLoop(animate);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || !renderer) return;
      const w = Math.max(entry.contentRect.width, 1);
      const h = Math.max(entry.contentRect.height, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      timer.disconnect();
      if (renderer) {
        renderer.setAnimationLoop(null);
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement);
        }
        renderer.dispose();
      }
      disposables.forEach((d) => d.dispose());
    };
  }, [preset, accentColor]);

  return <div ref={hostRef} aria-hidden="true" className={className} />;
};
