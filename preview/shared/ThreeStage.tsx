import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ThreeSceneKind } from './themes';

interface ThreeStageProps {
  sceneKind: ThreeSceneKind;
  className?: string;
  intensity?: number;
}

export const ThreeStage: React.FC<ThreeStageProps> = ({
  sceneKind,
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
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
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
    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 7.5);

    const group = new THREE.Group();
    scene.add(group);

    const disposables: Array<{ dispose: () => void }> = [];
    const register = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(4, 6, 5);
    const rimLight = new THREE.PointLight(0xffffff, 1.2, 20);
    rimLight.position.set(-4, -2, 3);
    scene.add(ambient, keyLight, rimLight);

    const updateObjects: Array<(t: number) => void> = [];

    switch (sceneKind) {
      case 'wireframe-sculpture': {
        const geo1 = register(new THREE.IcosahedronGeometry(2.1, 1));
        const mat1 = register(new THREE.MeshBasicMaterial({ color: 0x111111, wireframe: true, transparent: true, opacity: 0.22 }));
        const mesh1 = new THREE.Mesh(geo1, mat1);
        const geo2 = register(new THREE.TorusGeometry(2.8, 0.04, 12, 64));
        const mat2 = register(new THREE.MeshBasicMaterial({ color: 0xe63946, transparent: true, opacity: 0.5 }));
        const ring = new THREE.Mesh(geo2, mat2);
        ring.rotation.x = Math.PI / 3;
        group.add(mesh1, ring);
        updateObjects.push((t) => {
          mesh1.rotation.y = t * 0.22;
          mesh1.rotation.x = Math.sin(t * 0.3) * 0.2;
          ring.rotation.z = -t * 0.3;
        });
        break;
      }

      case 'spatial-particles': {
        const count = 420;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 14;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 9;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 8;
        }
        const geo = register(new THREE.BufferGeometry());
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = register(new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.06, transparent: true, opacity: 0.72 }));
        const pts = new THREE.Points(geo, mat);
        const orbGeo = register(new THREE.SphereGeometry(1.5, 32, 32));
        const orbMat = register(new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.25, wireframe: true }));
        const orb = new THREE.Mesh(orbGeo, orbMat);
        group.add(pts, orb);
        updateObjects.push((t) => {
          pts.rotation.y = t * 0.05;
          orb.rotation.y = -t * 0.18;
          orb.position.y = Math.sin(t * 0.8) * 0.25;
        });
        break;
      }

      case 'holo-prism': {
        const geo = register(new THREE.OctahedronGeometry(2.0, 0));
        const mat = register(new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.6, roughness: 0.2, transparent: true, opacity: 0.3 }));
        const prism = new THREE.Mesh(geo, mat);
        const wire = new THREE.LineSegments(
          register(new THREE.WireframeGeometry(geo)),
          register(new THREE.LineBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.85 }))
        );
        group.add(prism, wire);
        updateObjects.push((t) => {
          prism.rotation.y = t * 0.45;
          prism.rotation.z = t * 0.22;
          wire.rotation.copy(prism.rotation);
          const beat = 1 + Math.pow(Math.abs(Math.sin(t * 2.4)), 6) * 0.12;
          group.scale.setScalar(beat);
        });
        break;
      }

      case 'wireframe-terrain': {
        const geo = register(new THREE.PlaneGeometry(16, 12, 26, 20));
        geo.rotateX(-Math.PI / 2.3);
        const mat = register(new THREE.MeshBasicMaterial({ color: 0x1c1c1c, wireframe: true, transparent: true, opacity: 0.14 }));
        const plane = new THREE.Mesh(geo, mat);
        plane.position.y = -1.6;
        const pos = geo.attributes.position;
        const baseZ = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) baseZ[i] = pos.getZ(i);
        group.add(plane);
        updateObjects.push((t) => {
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i);
            pos.setZ(i, baseZ[i] + Math.sin(x * 0.5 + t) * Math.cos(y * 0.5 + t * 0.7) * 0.35);
          }
          pos.needsUpdate = true;
        });
        break;
      }

      case 'velvet-gold-wave': {
        keyLight.color.setHex(0xd4af37);
        const count = 300;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 12;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 8;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 5;
        }
        const pGeo = register(new THREE.BufferGeometry());
        pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const pMat = register(new THREE.PointsMaterial({ color: 0xd4af37, size: 0.055, transparent: true, opacity: 0.65 }));
        const dust = new THREE.Points(pGeo, pMat);
        const ribbonGeo = register(new THREE.TorusKnotGeometry(1.7, 0.32, 120, 16));
        const ribbonMat = register(new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.28, transparent: true, opacity: 0.25 }));
        const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
        group.add(dust, ribbon);
        updateObjects.push((t) => {
          dust.rotation.y = t * 0.04;
          ribbon.rotation.y = t * 0.14;
          ribbon.rotation.x = Math.sin(t * 0.2) * 0.3;
        });
        break;
      }

      case 'bioluminescent-caustics': {
        const meshes: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i++) {
          const geo = register(new THREE.IcosahedronGeometry(0.55 + (i % 3) * 0.3, 2));
          const mat = register(new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? 0x2dd4bf : 0xfb7185,
            emissive: i % 2 === 0 ? 0x0d9488 : 0xbe123c,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.38,
            wireframe: i % 2 === 1,
          }));
          const m = new THREE.Mesh(geo, mat);
          m.position.set((i - 2.5) * 1.9, Math.sin(i) * 1.4, -i * 0.4);
          group.add(m);
          meshes.push(m);
        }
        updateObjects.push((t) => {
          meshes.forEach((m, idx) => {
            m.position.y += Math.sin(t * 0.9 + idx) * 0.004;
            m.rotation.y = t * (0.2 + idx * 0.05);
            m.rotation.x = t * 0.12;
          });
        });
        break;
      }

      case 'crt-vector-grid': {
        const grid = new THREE.GridHelper(22, 22, 0xffb000, 0x1a3a24);
        grid.position.y = -2.2;
        const wireGeo = register(new THREE.BoxGeometry(2.2, 2.2, 2.2));
        const wire = new THREE.LineSegments(
          register(new THREE.WireframeGeometry(wireGeo)),
          register(new THREE.LineBasicMaterial({ color: 0x33ff66, transparent: true, opacity: 0.65 }))
        );
        group.add(grid, wire);
        updateObjects.push((t) => {
          grid.position.z = (t * 0.8) % 1;
          wire.rotation.y = t * 0.35;
          wire.rotation.x = t * 0.2;
        });
        break;
      }

      case 'nordic-clay-spheres': {
        const colors = [0xc86d51, 0x5f7a61, 0xe2d5c4, 0xd89a7a];
        const spheres: THREE.Mesh[] = [];
        for (let i = 0; i < 5; i++) {
          const geo = register(new THREE.SphereGeometry(0.65 + (i % 2) * 0.35, 32, 32));
          const mat = register(new THREE.MeshStandardMaterial({
            color: colors[i % colors.length],
            roughness: 0.85,
            metalness: 0.05,
            transparent: true,
            opacity: 0.42,
          }));
          const s = new THREE.Mesh(geo, mat);
          s.position.set((i - 2) * 2.1, (i % 2 === 0 ? 1 : -0.8) * 1.1, -1 - i * 0.3);
          group.add(s);
          spheres.push(s);
        }
        updateObjects.push((t) => {
          spheres.forEach((s, idx) => {
            s.position.y += Math.sin(t * 0.7 + idx * 1.3) * 0.003;
          });
        });
        break;
      }

      case 'bauhaus-primitives': {
        const box = new THREE.Mesh(
          register(new THREE.BoxGeometry(1.5, 1.5, 1.5)),
          register(new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.4, transparent: true, opacity: 0.35 }))
        );
        box.position.set(-2.4, 0.8, -1);
        const cone = new THREE.Mesh(
          register(new THREE.ConeGeometry(1.0, 2.0, 24)),
          register(new THREE.MeshStandardMaterial({ color: 0x003049, roughness: 0.4, transparent: true, opacity: 0.35 }))
        );
        cone.position.set(2.4, -0.6, -0.5);
        const torus = new THREE.Mesh(
          register(new THREE.TorusGeometry(1.1, 0.25, 16, 48)),
          register(new THREE.MeshStandardMaterial({ color: 0xf77f00, roughness: 0.4, transparent: true, opacity: 0.4 }))
        );
        group.add(box, cone, torus);
        updateObjects.push((t) => {
          box.rotation.x = t * 0.25;
          box.rotation.y = t * 0.3;
          cone.rotation.z = Math.sin(t * 0.5) * 0.4;
          torus.rotation.y = -t * 0.35;
        });
        break;
      }

      case 'iridescent-torus-knot':
      default: {
        const geo = register(new THREE.TorusKnotGeometry(1.7, 0.48, 140, 24));
        const mat = register(new THREE.MeshPhysicalMaterial({
          color: 0xe0e7ff,
          metalness: 0.35,
          roughness: 0.12,
          iridescence: 1,
          iridescenceIOR: 1.5,
          transparent: true,
          opacity: 0.38,
        }));
        const knot = new THREE.Mesh(geo, mat);
        group.add(knot);
        updateObjects.push((t) => {
          knot.rotation.y = t * 0.22;
          knot.rotation.x = t * 0.14;
        });
        break;
      }
    }

    let pointerX = 0;
    let pointerY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 0.7;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 0.5;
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

    const timer = new THREE.Clock();
    let rafId = 0;

    const renderFrame = () => {
      const elapsed = timer.getElapsedTime();
      if (!prefersReducedMotion) {
        updateObjects.forEach((fn) => fn(elapsed));
        group.position.x += (pointerX * intensity - group.position.x) * 0.04;
        group.position.y += (-pointerY * intensity - group.position.y) * 0.04;
      }
      renderer?.render(scene, camera);
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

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
  }, [sceneKind, intensity]);

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${className}`}
      aria-hidden="true"
    />
  );
};
