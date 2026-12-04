import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAppToursConfig, type AppTourDefinition, type AppTourStep, type AppTourSurface } from '../services/economyService';

type AppTourProps = {
  surface: AppTourSurface;
  screen: string;
  featureId?: string | null;
  disabled?: boolean;
};

type TargetRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

const STORAGE_PREFIX = 'auditionai:tour:last-shown';
const TOUR_REFRESH_EVENT = 'auditionai:app-tours-updated';

const getTodayKey = () => new Date().toISOString().slice(0, 10);
const getStorageKey = (tour: AppTourDefinition, contentVersion?: number) =>
  `${STORAGE_PREFIX}:v${contentVersion || 1}:${tour.surface}:${tour.id}`;

const hasSeenTour = (tour: AppTourDefinition, frequency: string, contentVersion?: number) => {
  if (typeof window === 'undefined' || frequency === 'always') return false;
  const saved = window.localStorage.getItem(getStorageKey(tour, contentVersion));
  if (frequency === 'once') return !!saved;
  return saved === getTodayKey();
};

const markTourSeen = (tour: AppTourDefinition, contentVersion?: number) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(getStorageKey(tour, contentVersion), getTodayKey());
};

const isVisibleElement = (el: HTMLElement | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

const findTarget = (targetId: string): HTMLElement | null => {
  const direct = document.querySelector(`[data-tour-id="${CSS.escape(targetId)}"]`) as HTMLElement | null;
  if (isVisibleElement(direct)) return direct;

  if (targetId.startsWith('mobile.')) {
    const fallbackId = `desktop.${targetId.slice('mobile.'.length)}`;
    const fallback = document.querySelector(`[data-tour-id="${CSS.escape(fallbackId)}"]`) as HTMLElement | null;
    if (isVisibleElement(fallback)) return fallback;
    if (targetId === 'mobile.video.settings') {
      const modelFallback = document.querySelector('[data-tour-id="desktop.video.model"]') as HTMLElement | null;
      if (isVisibleElement(modelFallback)) return modelFallback;
    }
  } else if (targetId.startsWith('desktop.')) {
    const fallbackId = `mobile.${targetId.slice('desktop.'.length)}`;
    const fallback = document.querySelector(`[data-tour-id="${CSS.escape(fallbackId)}"]`) as HTMLElement | null;
    if (isVisibleElement(fallback)) return fallback;
  }

  return direct;
};

const getActiveSteps = (tour: AppTourDefinition) =>
  [...(tour.steps || [])]
    .filter((step) => step.isActive !== false && step.targetId)
    .sort((left, right) => (left.order || 0) - (right.order || 0));

const featureIdMatches = (tourFeatureId: string | undefined, featureId: string | null | undefined) => {
  if (!tourFeatureId) return true;
  return tourFeatureId
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .includes(String(featureId || ''));
};

const selectTour = (tours: AppTourDefinition[], surface: AppTourSurface, screen: string, featureId?: string | null) => {
  const active = tours.filter((tour) => {
    if (!tour.isActive || tour.surface !== surface) return false;
    if (tour.screen !== screen && tour.screen !== 'global') return false;
    if (!featureIdMatches(tour.featureId, featureId)) return false;
    return getActiveSteps(tour).length > 0;
  });

  return active.sort((left, right) => {
    const exactLeft = left.featureId === featureId ? 2 : 0;
    const exactRight = right.featureId === featureId ? 2 : 0;
    const leftScore = (left.featureId ? 2 : 0) + exactLeft + (left.screen === screen ? 1 : 0);
    const rightScore = (right.featureId ? 2 : 0) + exactRight + (right.screen === screen ? 1 : 0);
    return rightScore - leftScore;
  })[0] || null;
};

const getTooltipStyle = (
  rect: TargetRect,
  placement: AppTourStep['placement'],
  surface: AppTourSurface,
  measuredHeight?: number | null
) => {
  const margin = surface === 'mobile' ? 14 : 18;
  const tooltipWidth = surface === 'mobile'
    ? Math.min(320, window.innerWidth - 24)
    : Math.min(360, window.innerWidth - 32);
  const tooltipHeight = measuredHeight && measuredHeight > 80 ? measuredHeight : surface === 'mobile' ? 205 : 220;

  let resolved: 'top' | 'bottom' | 'left' | 'right' =
    placement && placement !== 'auto'
      ? placement
      : rect.top > window.innerHeight / 2
      ? 'top'
      : 'bottom';

  // Auto-flip if preferred side lacks space
  if (resolved === 'right' && rect.left + rect.width + margin + tooltipWidth > window.innerWidth - 12) {
    resolved = rect.top + rect.height + margin + tooltipHeight <= window.innerHeight - 12 ? 'bottom' : 'top';
  }
  if (resolved === 'left' && rect.left - margin - tooltipWidth < 12) {
    resolved = rect.top + rect.height + margin + tooltipHeight <= window.innerHeight - 12 ? 'bottom' : 'top';
  }
  if (resolved === 'bottom' && rect.top + rect.height + margin + tooltipHeight > window.innerHeight - 12) {
    resolved = 'top';
  }
  if (resolved === 'top' && rect.top - margin - tooltipHeight < 12) {
    resolved = 'bottom';
  }

  let top = rect.top + rect.height + margin;
  let left = rect.left + rect.width / 2 - tooltipWidth / 2;

  if (resolved === 'top') top = rect.top - tooltipHeight - margin;
  if (resolved === 'left') {
    top = rect.top + rect.height / 2 - tooltipHeight / 2;
    left = rect.left - tooltipWidth - margin;
  }
  if (resolved === 'right') {
    top = rect.top + rect.height / 2 - tooltipHeight / 2;
    left = rect.left + rect.width + margin;
  }

  top = Math.max(12, Math.min(top, window.innerHeight - tooltipHeight - 12));
  left = Math.max(12, Math.min(left, window.innerWidth - tooltipWidth - 12));

  const targetCenterX = rect.left + rect.width / 2;
  const targetCenterY = rect.top + rect.height / 2;
  const arrowStyle: React.CSSProperties =
    resolved === 'top' || resolved === 'bottom'
      ? { left: `${Math.max(20, Math.min(tooltipWidth - 34, targetCenterX - left - 7))}px` }
      : { top: `${Math.max(20, Math.min(tooltipHeight - 34, targetCenterY - top - 7))}px` };

  return { top, left, width: tooltipWidth, resolved, arrowStyle };
};

export const AppTour: React.FC<AppTourProps> = ({ surface, screen, featureId, disabled }) => {
  const [config, setConfig] = useState<any>(null);
  const [activeTour, setActiveTour] = useState<AppTourDefinition | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [ready, setReady] = useState(false);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [tooltipHeight, setTooltipHeight] = useState<number | null>(null);
  const [pvMode, setPvMode] = useState<'light' | 'dark'>(() => {
    if (typeof document === 'undefined') return 'light';
    return document.querySelector('.pv-theme-10')?.getAttribute('data-pv-mode') === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const el = document.querySelector('.pv-theme-10');
    if (!el) return;
    const syncMode = () => {
      setPvMode(el.getAttribute('data-pv-mode') === 'dark' ? 'dark' : 'light');
    };
    syncMode();
    const observer = new MutationObserver(syncMode);
    observer.observe(el, { attributes: true, attributeFilter: ['data-pv-mode'] });
    return () => observer.disconnect();
  }, [activeTour]);

  useEffect(() => {
    if (disabled) return;
    let disposed = false;
    const load = async () => {
      const next = await getAppToursConfig();
      if (!disposed) setConfig(next);
    };

    const handleRefresh = () => {
      void load();
    };

    void load();
    window.addEventListener(TOUR_REFRESH_EVENT, handleRefresh);
    return () => {
      disposed = true;
      window.removeEventListener(TOUR_REFRESH_EVENT, handleRefresh);
    };
  }, [disabled]);

  useEffect(() => {
    if (disabled || !config?.isActive) {
      setActiveTour(null);
      return;
    }

    const tour = selectTour(config.tours || [], surface, screen, featureId);
    if (!tour || hasSeenTour(tour, config.showFrequency, config.contentVersion)) {
      setActiveTour(null);
      return;
    }

    setActiveTour(tour);
    setStepIndex(0);
  }, [config, disabled, featureId, screen, surface]);

  const steps = useMemo(() => activeTour ? getActiveSteps(activeTour) : [], [activeTour]);
  const currentStep = steps[stepIndex] || null;
  const shownAnyStepRef = React.useRef(false);

  useEffect(() => {
    shownAnyStepRef.current = false;
  }, [activeTour?.id]);

  useEffect(() => {
    if (!activeTour || !currentStep) return;
    let disposed = false;
    let attempts = 0;

    const syncRect = () => {
      const target = findTarget(currentStep.targetId);
      if (!target) {
        attempts += 1;
        if (attempts < 15) {
          window.setTimeout(syncRect, 180);
          return;
        }
        goNext();
        return;
      }

      const pos = window.getComputedStyle(target).position;
      const isStickyOrFixed = pos === 'fixed' || pos === 'sticky';
      if (!isStickyOrFixed) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }
      const applyRect = () => {
        if (disposed) return;
        const nextRect = target.getBoundingClientRect();
        setRect({ top: nextRect.top, left: nextRect.left, width: nextRect.width, height: nextRect.height });
        shownAnyStepRef.current = true;
        setReady(true);
      };
      if (isStickyOrFixed) {
        window.requestAnimationFrame(applyRect);
      } else {
        window.setTimeout(applyRect, 220);
        window.setTimeout(applyRect, 450);
      }
    };

    setReady(false);
    syncRect();

    const handleResize = () => {
      const target = findTarget(currentStep.targetId);
      if (!target) return;
      const nextRect = target.getBoundingClientRect();
      setRect({ top: nextRect.top, left: nextRect.left, width: nextRect.width, height: nextRect.height });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);
    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize, true);
    };
  }, [activeTour, currentStep?.targetId, stepIndex]);

  const closeTour = (forceMark = true) => {
    if (activeTour && (forceMark || shownAnyStepRef.current)) {
      markTourSeen(activeTour, config?.contentVersion);
    }
    setActiveTour(null);
  };

  function goNext() {
    if (!activeTour) return;
    if (stepIndex >= steps.length - 1) {
      closeTour(false);
      return;
    }
    setStepIndex((current) => current + 1);
  }

  useEffect(() => {
    if (!activeTour || !ready) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTour(true);
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((c) => Math.max(0, c - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTour, ready, stepIndex, steps.length]);

  useLayoutEffect(() => {
    if (!ready || !tooltipRef.current) return;
    const h = tooltipRef.current.offsetHeight;
    if (h > 0 && h !== tooltipHeight) {
      setTooltipHeight(h);
    }
  }, [ready, stepIndex, currentStep?.id, tooltipHeight]);

  if (!activeTour || !currentStep || !rect || !ready || typeof document === 'undefined') return null;

  const { resolved, arrowStyle, ...tooltipPos } = getTooltipStyle(rect, currentStep.placement, surface, tooltipHeight);
  const isMobile = surface === 'mobile';
  const isDark = pvMode === 'dark';

  const highlightStyle: React.CSSProperties = {
    top: rect.top - (isMobile ? 5 : 7),
    left: rect.left - (isMobile ? 5 : 7),
    width: rect.width + (isMobile ? 10 : 14),
    height: rect.height + (isMobile ? 10 : 14),
    transition:
      'top 420ms cubic-bezier(0.22, 1, 0.36, 1), left 420ms cubic-bezier(0.22, 1, 0.36, 1), width 420ms cubic-bezier(0.22, 1, 0.36, 1), height 420ms cubic-bezier(0.22, 1, 0.36, 1)',
    boxShadow: isDark
      ? '0 0 0 9999px rgba(3, 7, 15, 0.68), 0 0 32px rgba(34, 211, 238, 0.52), inset 0 0 18px rgba(34, 211, 238, 0.14)'
      : '0 0 0 9999px rgba(15, 23, 42, 0.44), 0 0 28px rgba(14, 165, 173, 0.45), inset 0 0 14px rgba(14, 165, 173, 0.1)',
  };

  const arrowClasses =
    resolved === 'bottom'
      ? '-top-2 border-l border-t'
      : resolved === 'top'
      ? '-bottom-2 border-r border-b'
      : resolved === 'right'
      ? '-left-2 border-l border-b'
      : '-right-2 border-r border-t';

  return createPortal(
    <div className="fixed inset-0 z-[9998] pointer-events-none bg-transparent">
      {/* Spotlight Cutout */}
      <div
        className="absolute rounded-2xl border-2 border-[#22d3ee] bg-transparent"
        style={highlightStyle}
      >
        <div className="pointer-events-none absolute -inset-1.5 rounded-[20px] border border-[#22d3ee]/45 animate-pulse" />

        <div className="absolute -top-8 left-1 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#22d3ee] to-[#0ea5ad] px-2.5 py-0.5 text-[10px] font-black text-[#04212a] shadow-lg pv-mono">
          <span className="h-1.5 w-1.5 rounded-full bg-[#04212a] animate-ping" />
          <span>
            {stepIndex + 1}/{steps.length}
          </span>
        </div>
      </div>

      {/* Elevated Animated Tooltip Card */}
      <div
        ref={tooltipRef}
        data-pv-mode={pvMode}
        style={{
          ...tooltipPos,
          transition:
            'top 420ms cubic-bezier(0.22, 1, 0.36, 1), left 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`pv-theme-10 absolute pointer-events-auto rounded-2xl border p-4 shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45)] ${
          isDark
            ? 'border-[#22d3ee]/30 bg-[#141c2b]/95 text-white backdrop-blur-xl'
            : 'border-[#cbd5e1] bg-[#fcfdfe]/95 text-[#0f172a] backdrop-blur-xl'
        }`}
      >
        {/* Directional Pointer Arrow */}
        <div
          style={arrowStyle}
          className={`absolute h-3.5 w-3.5 rotate-45 ${arrowClasses} ${
            isDark ? 'border-[#22d3ee]/30 bg-[#141c2b]' : 'border-[#cbd5e1] bg-[#fcfdfe]'
          }`}
        />

        <div key={currentStep.id} className="pv-modal-pop relative space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22d3ee]/15 border border-[#22d3ee]/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0ea5ad] pv-mono">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22d3ee] animate-pulse" />
                Bước {stepIndex + 1}/{steps.length}
              </span>
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                Hướng dẫn
              </span>
            </div>

            <button
              type="button"
              onClick={() => closeTour(true)}
              className="rounded-full px-2.5 py-1 text-[11px] font-bold border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)] hover:border-[#0ea5ad]/50 transition-colors cursor-pointer"
            >
              Bỏ qua
            </button>
          </div>

          {/* Content */}
          <div className="space-y-1">
            <h3 className="text-[15px] sm:text-base font-extrabold leading-snug text-[var(--pv-text)]">
              {currentStep.title}
            </h3>
            <p className="text-[12.5px] leading-relaxed text-[var(--pv-muted)]">
              {currentStep.description}
            </p>
          </div>

          {/* Interactive Progress Stepper */}
          <div className="flex items-center gap-1.5 pt-0.5">
            {steps.map((step, index) => {
              const isCurrent = index === stepIndex;
              const isPassed = index < stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setStepIndex(index)}
                  aria-label={`Chuyển đến bước ${index + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isCurrent
                      ? 'flex-[2] bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] shadow-[0_0_10px_rgba(34,211,238,0.55)]'
                      : isPassed
                      ? 'flex-1 bg-[#0ea5ad]/60 hover:bg-[#0ea5ad]'
                      : 'flex-1 bg-[var(--pv-border)] hover:bg-[var(--pv-muted)]/40'
                  }`}
                />
              );
            })}
          </div>

          {/* Footer Controls */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
              disabled={stepIndex === 0}
              className="rounded-xl px-3 py-1.5 text-xs font-bold border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-text)] hover:border-[#0ea5ad] transition-all disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              ← Quay lại
            </button>

            <button
              type="button"
              onClick={goNext}
              className="rounded-xl px-4 py-1.5 text-xs font-extrabold bg-gradient-to-r from-[#22d3ee] to-[#0ea5ad] hover:brightness-105 text-[#04212a] shadow-[0_6px_18px_-6px_rgba(14,165,173,0.7)] hover:-translate-y-px active:translate-y-0 transition-all cursor-pointer"
            >
              {stepIndex >= steps.length - 1 ? 'Hoàn tất ✓' : 'Tiếp theo →'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
