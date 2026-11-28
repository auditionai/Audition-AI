import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ThreeSceneKind } from './themes';

interface ThreeStageProps {
  sceneKind?: ThreeSceneKind;
  className?: string;
  intensity?: number;
}

/**
 * Architectural Topographic Horizon & Kinetic Wave Field.
 * Clean, calm, editorial 3D motion — zero generic blobs or torus knots.
 */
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
    scene.fog = new THREE.FogExp2(0x0a0b0e, 0.055);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 3.6, 11.5);
    camera.lookAt(0, -0.4, 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const register = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Sculpted Topographic Ribbon Lines (28 parallel horizon contours)
    const lineCount = 28;
    const segs = 90;
    const lines: Array<{
      geo: THREE.BufferGeometry;
      baseZ: number;
      phase: number;
    }> = [];

    const group = new THREE.Group();
    scene.add(group);

    for (let i = 0; i < lineCount; i++) {
      const geo = register(new THREE.BufferGeometry());
      const positions = new Float32Array((segs + 1) * 3);
      const z = (i - lineCount / 2) * 0.45;
      for (let j = 0; j <= segs; j++) {
        const x = (j / segs - 0.5) * 24;
        positions[j * 3] = x;
        positions[j * 3 + 1] = 0;
        positions[j * 3 + 2] = z;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const isAccent = i === Math.floor(lineCount * 0.42) || i === Math.floor(lineCount * 0.58);
      const mat = register(
        new THREE.LineBasicMaterial({
          color: isAccent ? 0xff5c00 : 0x9ca3af,
          transparent: true,
          opacity: isAccent ? 0.55 : 0.14 + (1 - Math.abs(i - lineCount / 2) / (lineCount / 2)) * 0.14,
        })
      );
      const line = new THREE.Line(geo, mat);
      group.add(line);
      lines.push({ geo, baseZ: z, phase: i * 0.24 });
    }

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 1.4;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 0.8;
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
        lines.forEach((item) => {
          const pos = item.geo.attributes.position as THREE.BufferAttribute;
          for (let j = 0; j <= segs; j++) {
            const x = pos.getX(j);
            const ridge =
              Math.sin(x * 0.35 + t * 0.55 + item.phase) * 0.65 +
              Math.cos(x * 0.18 - t * 0.35 + item.baseZ * 0.4) * 0.45;
            const envelope = Math.exp(-Math.pow(x * 0.09, 2));
            pos.setY(j, ridge * envelope);
          }
          pos.needsUpdate = true;
        });

        group.rotation.y += (pointerX * 0.08 * intensity - group.rotation.y) * 0.03;
        camera.position.y += (3.6 - pointerY * 0.6 * intensity - camera.position.y) * 0.03;
        camera.lookAt(0, -0.3, 0);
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
