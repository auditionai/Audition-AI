import gsap from 'gsap';
import { AuthTransitionKind, MotionPresetKind } from './themes';

const isReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animatePageEntrance(container: HTMLElement | null, _preset: MotionPresetKind = 'monolith-precision') {
  if (!container || isReducedMotion()) return;
  const ctx = gsap.context(() => {
    gsap.fromTo(
      container,
      { autoAlpha: 0, y: 14 },
      { autoAlpha: 1, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'transform,opacity,visibility' }
    );
    const items = container.querySelectorAll('[data-pv-animate]');
    if (items.length > 0) {
      gsap.fromTo(
        items,
        { autoAlpha: 0, y: 24, scale: 0.97 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.6,
          stagger: 0.055,
          ease: 'back.out(1.3)',
          clearProps: 'transform,opacity,visibility',
        }
      );
    }
  }, container);

  return () => ctx.revert();
}

export function animateModuleSwitch(container: HTMLElement | null, _preset: MotionPresetKind = 'monolith-precision') {
  if (!container || isReducedMotion()) return;
  gsap.fromTo(
    container,
    { autoAlpha: 0, y: 14, scale: 0.985 },
    { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out', clearProps: 'transform,opacity,visibility' }
  );
}

export function animateModalPop(element: HTMLElement | null, _preset: MotionPresetKind = 'monolith-precision') {
  if (!element || isReducedMotion()) return;
  gsap.fromTo(
    element,
    { autoAlpha: 0, scale: 0.92, y: 18 },
    { autoAlpha: 1, scale: 1, y: 0, duration: 0.42, ease: 'back.out(1.6)', clearProps: 'transform,opacity,visibility' }
  );
}

export function animateAuthFormSwap(
  panel: HTMLElement | null,
  _kind: AuthTransitionKind = 'shutter-slide',
  direction: 1 | -1 = 1
) {
  if (!panel || isReducedMotion()) return;
  gsap.fromTo(
    panel,
    { autoAlpha: 0, x: 26 * direction, scale: 0.97 },
    { autoAlpha: 1, x: 0, scale: 1, duration: 0.45, ease: 'back.out(1.4)', clearProps: 'all' }
  );
}

export function triggerClickRipple(event: React.MouseEvent<HTMLElement>, accentColor = '#FF5C00') {
  if (isReducedMotion()) return;
  const target = event.currentTarget;
  const rect = target.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  const ripple = document.createElement('span');
  ripple.style.position = 'absolute';
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  ripple.style.width = '10px';
  ripple.style.height = '10px';
  ripple.style.marginLeft = '-5px';
  ripple.style.marginTop = '-5px';
  ripple.style.borderRadius = '9999px';
  ripple.style.pointerEvents = 'none';
  ripple.style.background = accentColor;
  ripple.style.opacity = '0.32';
  ripple.style.zIndex = '50';

  if (window.getComputedStyle(target).position === 'static') target.style.position = 'relative';
  target.appendChild(ripple);
  gsap.to(ripple, {
    scale: Math.max(rect.width, rect.height) / 5,
    opacity: 0,
    duration: 0.5,
    ease: 'power2.out',
    onComplete: () => ripple.remove(),
  });
}
