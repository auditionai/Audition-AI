import gsap from 'gsap';
import { AuthTransitionKind, MotionPresetKind } from './themes';

const isReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MOTION_CONFIGS: Record<
  MotionPresetKind,
  { duration: number; ease: string; y: number; x: number; scale: number; stagger: number }
> = {
  'brutalist-snap': { duration: 0.34, ease: 'power4.out', y: 18, x: -10, scale: 0.98, stagger: 0.04 },
  'spatial-parallax': { duration: 0.65, ease: 'expo.out', y: 26, x: 0, scale: 0.94, stagger: 0.06 },
  'arcade-beat': { duration: 0.38, ease: 'back.out(1.8)', y: 22, x: 12, scale: 0.92, stagger: 0.05 },
  'mechanical-detent': { duration: 0.28, ease: 'power3.out', y: 10, x: 0, scale: 0.99, stagger: 0.03 },
  'silk-curtain': { duration: 0.78, ease: 'power2.out', y: 30, x: 0, scale: 0.97, stagger: 0.07 },
  'ocean-sine': { duration: 0.7, ease: 'sine.out', y: 24, x: -8, scale: 0.95, stagger: 0.06 },
  'crt-scan': { duration: 0.24, ease: 'steps(6)', y: 0, x: 0, scale: 0.98, stagger: 0.025 },
  'nordic-spring': { duration: 0.58, ease: 'back.out(1.2)', y: 20, x: 0, scale: 0.96, stagger: 0.05 },
  'bauhaus-lock': { duration: 0.42, ease: 'power4.inOut', y: 0, x: 28, scale: 0.97, stagger: 0.045 },
  'pearl-elastic': { duration: 0.62, ease: 'elastic.out(1, 0.75)', y: 22, x: 0, scale: 0.93, stagger: 0.055 },
};

export function animatePageEntrance(container: HTMLElement | null, preset: MotionPresetKind) {
  if (!container || isReducedMotion()) return;
  const cfg = MOTION_CONFIGS[preset];
  const ctx = gsap.context(() => {
    gsap.fromTo(
      container,
      { autoAlpha: 0, y: cfg.y * 0.5, x: cfg.x * 0.5, scale: cfg.scale },
      { autoAlpha: 1, y: 0, x: 0, scale: 1, duration: cfg.duration, ease: cfg.ease, clearProps: 'transform,opacity,visibility' }
    );
    const items = container.querySelectorAll('[data-pv-animate]');
    if (items.length > 0) {
      gsap.fromTo(
        items,
        { autoAlpha: 0, y: cfg.y, scale: 0.97 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: cfg.duration * 0.95,
          stagger: cfg.stagger,
          ease: cfg.ease,
          clearProps: 'transform,opacity,visibility',
        }
      );
    }
  }, container);

  return () => ctx.revert();
}

export function animateModuleSwitch(container: HTMLElement | null, preset: MotionPresetKind) {
  if (!container || isReducedMotion()) return;
  const cfg = MOTION_CONFIGS[preset];
  gsap.fromTo(
    container,
    { autoAlpha: 0, y: 12, scale: 0.985 },
    { autoAlpha: 1, y: 0, scale: 1, duration: cfg.duration * 0.85, ease: cfg.ease, clearProps: 'transform,opacity,visibility' }
  );
}

export function animateModalPop(element: HTMLElement | null, preset: MotionPresetKind) {
  if (!element || isReducedMotion()) return;
  const cfg = MOTION_CONFIGS[preset];
  gsap.fromTo(
    element,
    { autoAlpha: 0, scale: 0.9, y: 20 },
    { autoAlpha: 1, scale: 1, y: 0, duration: Math.min(0.45, cfg.duration), ease: 'back.out(1.6)', clearProps: 'transform,opacity,visibility' }
  );
}

export function animateToastIn(element: HTMLElement | null) {
  if (!element || isReducedMotion()) return;
  gsap.fromTo(
    element,
    { autoAlpha: 0, x: 36, scale: 0.92 },
    { autoAlpha: 1, x: 0, scale: 1, duration: 0.36, ease: 'back.out(1.6)', clearProps: 'transform,opacity,visibility' }
  );
}

export function animateAuthFormSwap(
  panel: HTMLElement | null,
  kind: AuthTransitionKind,
  direction: 1 | -1
) {
  if (!panel || isReducedMotion()) return;
  switch (kind) {
    case 'card-flip':
      gsap.fromTo(panel, { rotationY: 28 * direction, autoAlpha: 0, scale: 0.95 }, { rotationY: 0, autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(1.4)', clearProps: 'all' });
      break;
    case 'cartridge-swap':
      gsap.fromTo(panel, { y: -32 * direction, autoAlpha: 0, scale: 0.94 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.38, ease: 'back.out(1.8)', clearProps: 'all' });
      break;
    case 'terminal-boot':
      gsap.fromTo(panel, { autoAlpha: 0, scaleY: 0.86 }, { autoAlpha: 1, scaleY: 1, duration: 0.28, ease: 'steps(5)', clearProps: 'all' });
      break;
    case 'depth-zoom':
      gsap.fromTo(panel, { autoAlpha: 0, scale: 0.88, z: -40 }, { autoAlpha: 1, scale: 1, z: 0, duration: 0.48, ease: 'expo.out', clearProps: 'all' });
      break;
    case 'geometric-split':
    case 'aperture-slide':
    case 'page-turn':
      gsap.fromTo(panel, { x: 42 * direction, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.38, ease: 'power3.out', clearProps: 'all' });
      break;
    default:
      gsap.fromTo(panel, { y: 18 * direction, autoAlpha: 0, scale: 0.97 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.45, ease: 'power3.out', clearProps: 'all' });
      break;
  }
}

export function triggerClickRipple(event: React.MouseEvent<HTMLElement>, accentColor: string) {
  if (isReducedMotion()) return;
  const target = event.currentTarget;
  const rect = target.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  gsap.fromTo(
    target,
    { scale: 0.965 },
    { scale: 1, duration: 0.28, ease: 'back.out(2)', clearProps: 'transform' }
  );

  const ripple = document.createElement('span');
  ripple.style.position = 'absolute';
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.style.width = '12px';
  ripple.style.height = '12px';
  ripple.style.marginLeft = '-6px';
  ripple.style.marginTop = '-6px';
  ripple.style.borderRadius = '9999px';
  ripple.style.pointerEvents = 'none';
  ripple.style.background = accentColor;
  ripple.style.opacity = '0.42';
  ripple.style.zIndex = '50';

  const prevPos = window.getComputedStyle(target).position;
  if (prevPos === 'static') {
    target.style.position = 'relative';
  }
  const prevOverflow = window.getComputedStyle(target).overflow;
  if (prevOverflow === 'visible') {
    target.style.overflow = 'hidden';
  }

  target.appendChild(ripple);
  gsap.to(ripple, {
    scale: Math.max(rect.width, rect.height) / 5,
    opacity: 0,
    duration: 0.55,
    ease: 'power2.out',
    onComplete: () => ripple.remove(),
  });
}
