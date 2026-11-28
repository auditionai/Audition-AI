import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ThreeSceneKind } from './themes';

interface ThreeStageProps {
  sceneKind?: ThreeSceneKind;
  className?: string;
  intensity?: number;
}

export const ThreeStage: React.FC<ThreeStageProps> = ({
  className = '',
  intensity = 1,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0.3, 9.2);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const register = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Studio 3-point prismatic lighting
    const ambient = new THREE.AmbientLight(0xc7d2fe, 0.85);
    const keyLight = new THREE.DirectionalLight(0xe0e7ff, 2.2);
    keyLight.position.set(5, 7, 6);
    const pinkRim = new THREE.PointLight(0xec4899, 2.8, 26);
    pinkRim.position.set(-5, -2, 4);
    const cyanFill = new THREE.PointLight(0x38bdf8, 2.4, 26);
    cyanFill.position.set(5, -3, 3);
    scene.add(ambient, keyLight, pinkRim, cyanFill);

    // 1. Central Iridescent Pearl Ribbon
    const knotGeo = register(new THREE.TorusKnotGeometry(1.75, 0.42, 180, 28));
    const knotMat = register(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        metalness: 0.25,
        roughness: 0.08,
        iridescence: 1,
        iridescenceIOR: 1.45,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.48,
      })
    );
    const centerKnot = new THREE.Mesh(knotGeo, knotMat);
    centerKnot.position.set(2.4, 0.2, -1.2);
    worldGroup.add(centerKnot);

    // 2. Counter-rotating Prismatic Orbital Rings
    const ring1 = new THREE.Mesh(
      register(new THREE.TorusGeometry(3.2, 0.025, 16, 120)),
      register(new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.28 }))
    );
    ring1.position.copy(centerKnot.position);
    ring1.rotation.x = Math.PI / 3;

    const ring2 = new THREE.Mesh(
      register(new THREE.TorusGeometry(4.0, 0.02, 16, 120)),
      register(new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.22 }))
    );
    ring2.position.copy(centerKnot.position);
    ring2.rotation.y = Math.PI / 4;
    worldGroup.add(ring1, ring2);

    // 3. Floating 3D Pearl Spheres distributed across wide desktop canvas
    const pearlSpecs = [
      { pos: [-4.6, 2.1, -1.8], r: 0.72, color: 0xe0e7ff },
      { pos: [-3.2, -2.2, -0.8], r: 0.48, color: 0xfce7f3 },
      { pos: [4.8, -2.1, -1.4], r: 0.62, color: 0xe0f2fe },
      { pos: [0.4, 2.7, -2.5], r: 0.42, color: 0xf3e8ff },
      { pos: [-1.2, -2.5, -2.8], r: 0.54, color: 0xdbeafe },
    ];
    const pearls = pearlSpecs.map((spec) => {
      const mesh = new THREE.Mesh(
        register(new THREE.SphereGeometry(spec.r, 36, 36)),
        register(
          new THREE.MeshPhysicalMaterial({
            color: spec.color,
            metalness: 0.15,
            roughness: 0.06,
            iridescence: 1,
            iridescenceIOR: 1.5,
            clearcoat: 1,
            transparent: true,
            opacity: 0.55,
          })
        )
      );
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      worldGroup.add(mesh);
      return { mesh, baseY: spec.pos[1] };
    });

    // 4. Soft Iridescent Particle Nebula
    const pCount = 340;
    const positions = new Float32Array(pCount * 3);
    const colors = new Float32Array(pCount * 3);
    const palette = [new THREE.Color(0x6366f1), new THREE.Color(0xec4899), new THREE.Color(0x0ea5e9)];
    for (let i = 0; i < pCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 7 - 1;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const pGeo = register(new THREE.BufferGeometry());
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const pMat = register(
      new THREE.PointsMaterial({ size: 0.065, vertexColors: true, transparent: true, opacity: 0.55 })
    );
    const particles = new THREE.Points(pGeo, pMat);
    worldGroup.add(particles);

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 0.9;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 0.6;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      const t = clock.getElapsedTime();
      if (!prefersReducedMotion) {
        centerKnot.rotation.y = t * 0.2;
        centerKnot.rotation.x = Math.sin(t * 0.25) * 0.22;
        ring1.rotation.z = t * 0.14;
        ring2.rotation.x = -t * 0.12;
        particles.rotation.y = t * 0.03;

        pearls.forEach((p, idx) => {
          p.mesh.position.y = p.baseY + Math.sin(t * 0.8 + idx * 1.4) * 0.25;
        });

        worldGroup.position.x += (pointerX * intensity - worldGroup.position.x) * 0.04;
        worldGroup.position.y += (-pointerY * intensity - worldGroup.position.y) * 0.04;
        worldGroup.rotation.y += (pointerX * 0.08 - worldGroup.rotation.y) * 0.03;
      }

      renderer?.render(scene, camera);
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    animate();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      disposables.forEach((d) => d.dispose());
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentElement === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, [intensity]);

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${className}`}
      aria-hidden="true"
    />
  );
};
