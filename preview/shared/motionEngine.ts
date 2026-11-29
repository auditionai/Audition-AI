import gsap from 'gsap';

export interface MotionOptions {
  duration?: number;
  stagger?: number;
  y?: number;
  x?: number;
  scale?: number;
  ease?: string;
}

export const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/**
 * Runs a GSAP entrance animation scoped to a container element and returns a cleanup function.
 */
export function runScopedEntrance(
  container: HTMLElement | null,
  selector: string,
  options: MotionOptions = {},
): () => void {
  if (!container || prefersReducedMotion()) return () => {};

  const {
    duration = 0.45,
    stagger = 0.05,
    y = 14,
    x = 0,
    scale = 1,
    ease = 'power2.out',
  } = options;

  const ctx = gsap.context(() => {
    const targets = container.querySelectorAll(selector);
    if (!targets.length) return;
    gsap.fromTo(
      targets,
      { autoAlpha: 0, y, x, scale },
      {
        autoAlpha: 1,
        y: 0,
        x: 0,
        scale: 1,
        duration,
        stagger,
        ease,
        clearProps: 'transform,opacity,visibility',
      },
    );
  }, container);

  return () => ctx.revert();
}

export function runModalReveal(element: HTMLElement | null, ease = 'back.out(1.4)'): () => void {
  if (!element || prefersReducedMotion()) return () => {};
  const ctx = gsap.context(() => {
    gsap.fromTo(
      element,
      { autoAlpha: 0, y: 16, scale: 0.97 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 0.28, ease, clearProps: 'transform,opacity,visibility' },
    );
  }, element);
  return () => ctx.revert();
}
