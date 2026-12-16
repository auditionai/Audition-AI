import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getSeasonalThemeConfig } from '../services/economyService';
import {
  clampSeasonalSpeed,
  clampSeasonalVolume,
  getSeasonalThemeMeta,
  loadCachedSeasonalConfig,
  loadSeasonalUserPrefs,
  normalizeSeasonalThemeConfig,
  saveCachedSeasonalConfig,
  saveSeasonalUserPrefs,
  SEASONAL_THEME_EVENT,
  SEASONAL_USER_PREFS_EVENT,
  type SeasonalEffectIntensity,
  type SeasonalThemeConfig,
  type SeasonalThemeId,
  type SeasonalUserPrefs,
} from '../shared/seasonalTheme';

/* -------------------------------------------------------------------------- */
/* 0. YOUTUBE LINK DETECTOR & HIDDEN IFRAME AUDIO PLAYER                      */
/* -------------------------------------------------------------------------- */
export const extractYouTubeVideoId = (rawUrl?: string | null): string | null => {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    // ignore invalid URL
  }
  return null;
};

let ytApiPromise: Promise<any> | null = null;
const loadYouTubeIframeApi = (): Promise<any> => {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if ((window as any).YT?.Player) return Promise.resolve((window as any).YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prevReady = (window as any).onYouTubeIframeAPIReady;
    (window as any).onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve((window as any).YT);
    };
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
    window.setTimeout(() => resolve((window as any).YT || null), 8000);
  });
  return ytApiPromise;
};

/* -------------------------------------------------------------------------- */
/* 1. PROCEDURAL MUSIC-BOX FALLBACK (when Admin hasn't uploaded MP3 yet)      */
/* -------------------------------------------------------------------------- */
const MELODIES: Record<Exclude<SeasonalThemeId, 'none'>, number[]> = {
  christmas: [659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0, 659.25, 783.99, 523.25, 587.33, 659.25, 0, 698.46, 698.46, 698.46, 698.46, 698.46, 659.25, 659.25, 659.25, 587.33, 587.33, 659.25, 587.33, 783.99, 0],
  tet: [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 659.25, 783.99, 0, 880.0, 783.99, 659.25, 523.25],
  spring: [523.25, 659.25, 783.99, 987.77, 880.0, 783.99, 659.25, 0, 587.33, 698.46, 880.0, 783.99, 659.25, 523.25, 0],
  summer: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 783.99, 659.25, 0],
  valentine: [523.25, 659.25, 783.99, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 0],
  autumn: [440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 659.25, 0],
};

class GentleMusicBoxSynth {
  private ctx: AudioContext | null = null;
  private timer: number | null = null;
  private step = 0;
  private volume = 0.25;
  private theme: Exclude<SeasonalThemeId, 'none'> = 'christmas';

  start(theme: Exclude<SeasonalThemeId, 'none'>, volume: number) {
    this.stop();
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    this.theme = theme;
    this.volume = Math.max(0.02, Math.min(1, volume));
    this.step = 0;
    try {
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      const playNote = () => {
        if (!this.ctx || this.ctx.state === 'closed') return;
        const notes = MELODIES[this.theme] || MELODIES.christmas;
        const freq = notes[this.step % notes.length];
        this.step += 1;
        if (freq > 0) {
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          const peak = Math.min(0.14, this.volume * 0.16);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(peak, now + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.76);
        }
      };
      playNote();
      this.timer = window.setInterval(playNote, 520);
    } catch {
      this.stop();
    }
  }

  setVolume(volume: number) {
    this.volume = Math.max(0.02, Math.min(1, volume));
  }

  stop() {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* 2. SHARED STATE HOOK (used by Overlay + merged Light/Dark Theme Controls)  */
/* -------------------------------------------------------------------------- */
export const useSeasonalThemeState = () => {
  const [config, setConfig] = useState<SeasonalThemeConfig>(() => loadCachedSeasonalConfig());
  const [prefs, setPrefs] = useState<SeasonalUserPrefs>(() => loadSeasonalUserPrefs());

  useEffect(() => {
    const syncPrefsWithAdminVersion = (nextConfig: SeasonalThemeConfig) => {
      const nextVersion = nextConfig.updatedAt || '';
      if (!nextVersion) return;
      setPrefs((prev) => {
        if (prev.configVersion === nextVersion) return prev;
        // Admin saved a new global theme config -> reset stale local overrides so
        // Admin's music ON/OFF, volume, speed & effects sync immediately for everyone!
        const reset: SeasonalUserPrefs = { configVersion: nextVersion };
        saveSeasonalUserPrefs(reset);
        return reset;
      });
    };

    syncPrefsWithAdminVersion(config);

    const onThemeUpdated = (e: Event) => {
      const detail = (e as CustomEvent<SeasonalThemeConfig>).detail;
      if (detail) {
        const normalized = normalizeSeasonalThemeConfig(detail);
        setConfig(normalized);
        syncPrefsWithAdminVersion(normalized);
      }
    };
    const onPrefsUpdated = (e: Event) => {
      const detail = (e as CustomEvent<SeasonalUserPrefs>).detail;
      if (detail) setPrefs(detail);
    };
    window.addEventListener(SEASONAL_THEME_EVENT, onThemeUpdated);
    window.addEventListener(SEASONAL_USER_PREFS_EVENT, onPrefsUpdated);
    return () => {
      window.removeEventListener(SEASONAL_THEME_EVENT, onThemeUpdated);
      window.removeEventListener(SEASONAL_USER_PREFS_EVENT, onPrefsUpdated);
    };
  }, [config.updatedAt]);

  const updatePrefs = (patch: Partial<SeasonalUserPrefs>) => {
    setPrefs((prev) => {
      const next: SeasonalUserPrefs = {
        ...prev,
        ...patch,
        configVersion: config.updatedAt || prev.configVersion,
      };
      saveSeasonalUserPrefs(next);
      return next;
    });
  };

  const activeTheme = config.activeTheme;
  const isEnabled = activeTheme !== 'none';
  const effectsOn = prefs.effectsEnabled ?? config.effectsEnabledByDefault;
  const decorOn = prefs.decorationsEnabled ?? config.decorationsEnabledByDefault;
  const musicOn = prefs.musicEnabled ?? config.musicEnabledByDefault;
  const musicVolume = clampSeasonalVolume(prefs.musicVolume ?? config.musicVolume ?? 0.35);
  const effectSpeed = clampSeasonalSpeed(prefs.speed ?? config.speed ?? 1.0);
  const activeMusicUrl = isEnabled ? config.musicByTheme?.[activeTheme] || '' : '';

  return {
    config,
    setConfig,
    prefs,
    updatePrefs,
    activeTheme,
    isEnabled,
    effectsOn,
    decorOn,
    musicOn,
    musicVolume,
    effectSpeed,
    activeMusicUrl,
  };
};

/* -------------------------------------------------------------------------- */
/* 3. THEME ICON SVG (crisp 3D-feel icons for badges & theme switcher)        */
/* -------------------------------------------------------------------------- */
export const SeasonalThemeIcon: React.FC<{ theme: SeasonalThemeId; size?: number }> = ({
  theme,
  size = 16,
}) => {
  if (theme === 'christmas') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="2" x2="12" y2="22" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
        <line x1="19.07" y1="4.93" x2="4.93" y2="19.07" />
        <path d="M10 4l2 2 2-2M10 20l2-2 2 2M4 10l2 2-2 2M20 10l-2 2 2 2" />
      </svg>
    );
  }
  if (theme === 'tet') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="6" y="6" width="12" height="12" rx="6" />
        <line x1="12" y1="2" x2="12" y2="6" />
        <line x1="12" y1="18" x2="12" y2="22" />
        <line x1="9" y1="21" x2="15" y2="21" />
        <path d="M9 6c-1.5 3.5-1.5 8.5 0 12M15 6c1.5 3.5 1.5 8.5 0 12" />
      </svg>
    );
  }
  if (theme === 'spring') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="2.2" />
        <path d="M12 2.5c2 2.2 2 5.2 0 7.3-2-2.1-2-5.1 0-7.3z" />
        <path d="M21 9.5c-1.8 2.4-4.7 3.3-7.3 2.1 1.4-2.6 4.3-3.5 7.3-2.1z" />
        <path d="M17.8 20c-2.8-1-4.5-3.4-4.2-6.3 2.9.6 4.6 3.1 4.2 6.3z" />
        <path d="M6.2 20c-.4-3.2 1.3-5.7 4.2-6.3.3 2.9-1.4 5.3-4.2 6.3z" />
        <path d="M3 9.5c3-1.4 5.9-.5 7.3 2.1-2.6 1.2-5.5.3-7.3-2.1z" />
      </svg>
    );
  }
  if (theme === 'summer') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="4.5" />
        <line x1="12" y1="2" x2="12" y2="4.5" />
        <line x1="12" y1="19.5" x2="12" y2="22" />
        <line x1="4.93" y1="4.93" x2="6.7" y2="6.7" />
        <line x1="17.3" y1="17.3" x2="19.07" y2="19.07" />
        <line x1="2" y1="12" x2="4.5" y2="12" />
        <line x1="19.5" y1="12" x2="22" y2="12" />
        <line x1="4.93" y1="19.07" x2="6.7" y2="17.3" />
        <line x1="17.3" y1="6.7" x2="19.07" y2="4.93" />
      </svg>
    );
  }
  if (theme === 'valentine') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 21s-7-4.6-9.3-8.7C.8 8.9 2.7 5 6.5 5c2.1 0 3.7 1.2 4.5 2.6.8-1.4 2.4-2.6 4.5-2.6 3.8 0 5.7 3.9 3.8 7.3C19 16.4 12 21 12 21z" />
      </svg>
    );
  }
  if (theme === 'autumn') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2l2.4 5.2L19 5.5l-2.2 5 4.2 1.8-5 2.4.8 3.3-4.8-1.5-4.8 1.5.8-3.3-5-2.4 4.2-1.8-2.2-5 4.6 1.7L12 2z" />
        <line x1="12" y1="16.5" x2="12" y2="22" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
    </svg>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. MERGED SEASONAL SETTINGS CONTROLS (Embedded inside Light/Dark settings) */
/* -------------------------------------------------------------------------- */
export const SeasonalSettingsInline: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    activeTheme,
    isEnabled,
    effectsOn,
    decorOn,
    musicOn,
    musicVolume,
    effectSpeed,
    activeMusicUrl,
    updatePrefs,
  } = useSeasonalThemeState();

  if (!isEnabled) return null;
  const meta = getSeasonalThemeMeta(activeTheme);

  return (
    <div className={compact ? 'space-y-2.5 text-xs' : 'space-y-3 text-xs'}>
      <div className="flex items-center gap-2 pb-2 border-b border-[var(--pv-border)]">
        <span
          className="w-6 h-6 rounded-lg text-white flex items-center justify-center shrink-0 shadow-xs"
          style={{ background: meta.previewGradient }}
        >
          <SeasonalThemeIcon theme={activeTheme} size={13} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-extrabold text-[var(--pv-text)] truncate">{meta.name}</div>
          <div className="text-[10px] text-[var(--pv-muted)] truncate">{meta.tagline}</div>
        </div>
      </div>

      {/* Toggle: Falling effects */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--pv-text)]">{meta.effectLabel}</span>
        <button
          type="button"
          role="switch"
          aria-checked={effectsOn}
          onClick={() => updatePrefs({ effectsEnabled: !effectsOn })}
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
            effectsOn ? 'bg-[#0ea5ad]' : 'bg-slate-400/55'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
              effectsOn ? 'translate-x-[18px]' : 'translate-x-[3px]'
            }`}
          />
        </button>
      </div>

      {/* Speed slider */}
      {effectsOn && (
        <div className="flex items-center gap-2">
          <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">Tốc độ rơi</span>
          <input
            type="range"
            min={4}
            max={20}
            step={1}
            value={Math.round(effectSpeed * 10)}
            onChange={(e) => updatePrefs({ speed: Number(e.target.value) / 10 })}
            className="flex-1 h-1 accent-[#0ea5ad] cursor-pointer"
          />
          <span className="text-[10.5px] pv-mono font-bold text-[#0ea5ad] w-8 text-right">
            {effectSpeed.toFixed(1)}x
          </span>
        </div>
      )}

      {/* Toggle: 3D Caps & Icons */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--pv-text)]">Trang trí 3D &amp; dải tuyết</span>
        <button
          type="button"
          role="switch"
          aria-checked={decorOn}
          onClick={() => updatePrefs({ decorationsEnabled: !decorOn })}
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
            decorOn ? 'bg-[#0ea5ad]' : 'bg-slate-400/55'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
              decorOn ? 'translate-x-[18px]' : 'translate-x-[3px]'
            }`}
          />
        </button>
      </div>

      {/* Toggle: Background Music */}
      <div className="space-y-2 pt-1.5 border-t border-[var(--pv-border)]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-[var(--pv-text)]">Nhạc nền lễ hội</div>
            <div className="text-[10px] text-[var(--pv-muted)] truncate">
              {extractYouTubeVideoId(activeMusicUrl)
                ? 'Đang phát từ YouTube'
                : activeMusicUrl
                  ? 'Nhạc nền MP3 (CDN)'
                  : 'Hộp nhạc dịu nhẹ'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={musicOn}
            onClick={() => updatePrefs({ musicEnabled: !musicOn })}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
              musicOn ? 'bg-emerald-500' : 'bg-slate-400/55'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                musicOn ? 'translate-x-[18px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>

        {musicOn && (
          <div className="flex items-center gap-2">
            <span className="text-[10.5px] text-[var(--pv-muted)] shrink-0">Âm lượng</span>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(musicVolume * 100)}
              onChange={(e) => updatePrefs({ musicVolume: Number(e.target.value) / 100 })}
              className="flex-1 h-1 accent-emerald-500 cursor-pointer"
            />
            <span className="text-[10.5px] pv-mono font-bold text-[var(--pv-muted)] w-8 text-right">
              {Math.round(musicVolume * 100)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const SeasonalThemeTriggerButton: React.FC<{
  sizeClass?: string;
  align?: 'right' | 'left';
}> = ({ sizeClass = 'w-7 h-7', align = 'right' }) => {
  const { activeTheme, isEnabled, musicOn } = useSeasonalThemeState();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  if (!isEnabled) return null;
  const meta = getSeasonalThemeMeta(activeTheme);

  return (
    <div ref={wrapRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`Cài đặt chủ đề: ${meta.name}`}
        className={`${sizeClass} rounded-full flex items-center justify-center transition-all cursor-pointer relative ${
          open
            ? 'text-white shadow-sm'
            : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
        }`}
        style={open ? { background: meta.previewGradient } : undefined}
      >
        <SeasonalThemeIcon theme={activeTheme} size={14} />
        {musicOn && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[var(--pv-surface)]"
          />
        )}
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          } z-[9996] w-[264px] rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] text-[var(--pv-text)] shadow-[0_20px_50px_rgba(2,8,23,0.35)] p-3.5 animate-fade-in`}
          onClick={(e) => e.stopPropagation()}
        >
          <SeasonalSettingsInline compact />
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. HIGH-FPS 3D CANVAS ENGINE (Adaptive Light/Dark Contrast + Speed)        */
/* -------------------------------------------------------------------------- */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rotation: number;
  vRot: number;
  swayAmp: number;
  swayPhase: number;
  kind: number;
  color: string;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const SeasonalCanvasLayer: React.FC<{
  theme: Exclude<SeasonalThemeId, 'none'>;
  intensity: SeasonalEffectIntensity;
  speed: number;
  surfaceMode: 'light' | 'dark';
}> = ({ theme, intensity, speed, surfaceMode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const speedRef = useRef(speed);
  const modeRef = useRef(surfaceMode);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    modeRef.current = surfaceMode;
  }, [surfaceMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isMobile = width < 768;
    const baseCount =
      intensity === 'light'
        ? isMobile ? 22 : 44
        : intensity === 'festive'
          ? isMobile ? 56 : 112
          : isMobile ? 38 : 74;

    const getPalette = (m: 'light' | 'dark'): string[] => {
      if (theme === 'christmas') {
        return m === 'light'
          ? ['#0284c7', '#0ea5e9', '#38bdf8', '#0369a1'] // crisp icy blue on white bg!
          : ['#ffffff', '#e0f2fe', '#bae6fd', '#f8fafc'];
      }
      if (theme === 'tet') return ['#f59e0b', '#fbbf24', '#ec4899', '#f43f5e', '#fde047'];
      if (theme === 'spring') return ['#ec4899', '#f472b6', '#f9a8d4', '#db2777'];
      if (theme === 'summer') return ['#0284c7', '#06b6d4', '#f59e0b', '#38bdf8', '#eab308'];
      if (theme === 'valentine') return ['#e11d48', '#f43f5e', '#ec4899', '#fb7185', '#f59e0b'];
      return ['#ea580c', '#dc2626', '#d97706', '#f59e0b', '#b45309'];
    };

    const upward = theme === 'summer' || theme === 'valentine';

    const spawnParticle = (randomY = false): Particle => {
      const colors = getPalette(modeRef.current);
      const kind = Math.random();
      const size =
        theme === 'christmas'
          ? kind > 0.78
            ? 5.0 + Math.random() * 5.2 // 3D crystal snowflake
            : 1.6 + Math.random() * 3.0 // crisp glowing snow orb
          : theme === 'summer'
            ? 4.2 + Math.random() * 8.0
            : 5.5 + Math.random() * 6.0;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : upward ? height + 18 : -18,
        vx: (Math.random() - 0.5) * (theme === 'christmas' ? 0.35 : 0.65),
        vy: upward
          ? -(0.38 + Math.random() * 0.85)
          : theme === 'christmas'
            ? 0.45 + Math.random() * 1.15
            : 0.55 + Math.random() * 1.05,
        size,
        alpha: 0.48 + Math.random() * 0.48,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.032,
        swayAmp: 0.25 + Math.random() * 0.8,
        swayPhase: Math.random() * Math.PI * 2,
        kind,
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    };

    const particles: Particle[] = Array.from({ length: baseCount }, () => spawnParticle(true));
    const fireworks: FireworkSpark[] = [];
    let lastFireworkAt = performance.now();

    const spawnFireworkBurst = () => {
      const cx = width * (0.15 + Math.random() * 0.7);
      const cy = height * (0.1 + Math.random() * 0.28);
      const burstColors = ['#f59e0b', '#ef4444', '#ec4899', '#0ea5e9', '#eab308'];
      const color = burstColors[Math.floor(Math.random() * burstColors.length)];
      const count = isMobile ? 18 : 28;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const spd = 1.3 + Math.random() * 2.8;
        fireworks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 0,
          maxLife: 45 + Math.random() * 26,
          color,
          size: 2.0 + Math.random() * 1.8,
        });
      }
    };

    const draw3DCrystalSnowflake = (p: Particle, isLight: boolean) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = isLight ? Math.min(0.88, p.alpha + 0.15) : p.alpha;
      ctx.strokeStyle = isLight ? '#0284c7' : '#e0f2fe';
      ctx.shadowColor = isLight ? 'rgba(2, 132, 199, 0.35)' : 'rgba(186, 230, 253, 0.85)';
      ctx.shadowBlur = isLight ? 4 : 6;
      ctx.lineWidth = 1.25;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -p.size);
        // mini crystal branches
        ctx.moveTo(0, -p.size * 0.58);
        ctx.lineTo(-p.size * 0.28, -p.size * 0.82);
        ctx.moveTo(0, -p.size * 0.58);
        ctx.lineTo(p.size * 0.28, -p.size * 0.82);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.2, p.size * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const draw3DSnowOrb = (p: Particle, isLight: boolean) => {
      ctx.save();
      ctx.globalAlpha = isLight ? Math.min(0.85, p.alpha + 0.12) : p.alpha;
      const grad = ctx.createRadialGradient(
        p.x - p.size * 0.3,
        p.y - p.size * 0.3,
        p.size * 0.1,
        p.x,
        p.y,
        p.size,
      );
      if (isLight) {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#7dd3fc');
        grad.addColorStop(1, '#0284c7');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.65, '#e0f2fe');
        grad.addColorStop(1, 'rgba(125, 211, 252, 0.35)');
      }
      ctx.fillStyle = grad;
      ctx.shadowColor = isLight ? 'rgba(2, 132, 199, 0.35)' : 'rgba(186, 230, 253, 0.75)';
      ctx.shadowBlur = p.size * 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const draw3DBlossom = (p: Particle, isFivePetal: boolean) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;
      if (isFivePetal) {
        ctx.fillStyle = p.color;
        const r = p.size * 0.36;
        for (let i = 0; i < 5; i++) {
          ctx.rotate((Math.PI * 2) / 5);
          ctx.beginPath();
          ctx.ellipse(0, -r * 1.15, r * 0.78, r, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = theme === 'tet' ? '#dc2626' : '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const grad = ctx.createLinearGradient(-p.size, -p.size * 0.5, p.size, p.size * 0.5);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, p.color);
        grad.addColorStop(1, p.color);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.78, p.size * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const draw3DHeart = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(p.swayPhase) * 0.25);
      ctx.globalAlpha = p.alpha * 0.92;
      const s = p.size * 0.6;
      const grad = ctx.createRadialGradient(-s * 0.25, s * 0.2, s * 0.1, 0, s * 0.7, s * 1.5);
      grad.addColorStop(0, '#ffe4e6');
      grad.addColorStop(0.45, p.color);
      grad.addColorStop(1, '#9f1239');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.4);
      ctx.bezierCurveTo(-s, -s * 0.5, -s * 1.4, s * 0.9, 0, s * 1.8);
      ctx.bezierCurveTo(s * 1.4, s * 0.9, s, -s * 0.5, 0, s * 0.4);
      ctx.fill();
      ctx.restore();
    };

    const draw3DMapleLeaf = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;
      const s = p.size * 0.7;
      const grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, p.color);
      grad.addColorStop(1, '#9a3412');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.45, -s * 0.2);
      ctx.lineTo(s, -s * 0.1);
      ctx.lineTo(s * 0.35, s * 0.4);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.35, s * 0.4);
      ctx.lineTo(-s, -s * 0.1);
      ctx.lineTo(-s * 0.45, -s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    let rafId = 0;
    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden) return;

      const spd = speedRef.current;
      const isLight = modeRef.current === 'light';
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.swayPhase += 0.015 * spd;
        p.x += (p.vx + Math.sin(p.swayPhase) * p.swayAmp * 0.35) * spd;
        p.y += p.vy * spd;
        p.rotation += p.vRot * spd;

        if (!upward && p.y > height + 22) {
          Object.assign(p, spawnParticle(false));
        } else if (upward && p.y < -22) {
          Object.assign(p, spawnParticle(false));
        }
        if (p.x < -26) p.x = width + 22;
        if (p.x > width + 26) p.x = -22;

        if (theme === 'christmas') {
          if (p.kind > 0.78) {
            draw3DCrystalSnowflake(p, isLight);
          } else {
            draw3DSnowOrb(p, isLight);
          }
        } else if (theme === 'tet') {
          draw3DBlossom(p, p.kind > 0.45);
        } else if (theme === 'spring') {
          draw3DBlossom(p, p.kind > 0.65);
        } else if (theme === 'summer') {
          ctx.save();
          ctx.globalAlpha = p.alpha * 0.65;
          const grad = ctx.createRadialGradient(
            p.x - p.size * 0.3,
            p.y - p.size * 0.3,
            p.size * 0.1,
            p.x,
            p.y,
            p.size,
          );
          grad.addColorStop(0, 'rgba(255,255,255,0.9)');
          grad.addColorStop(0.65, 'rgba(56,189,248,0.22)');
          grad.addColorStop(1, p.color);
          ctx.fillStyle = grad;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (theme === 'valentine') {
          if (p.kind > 0.25) {
            draw3DHeart(p);
          } else {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.32, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        } else if (theme === 'autumn') {
          if (p.kind > 0.25) {
            draw3DMapleLeaf(p);
          } else {
            ctx.save();
            ctx.globalAlpha = 0.45 + Math.sin(p.swayPhase * 3) * 0.4;
            ctx.fillStyle = '#f59e0b';
            ctx.shadowColor = '#fbbf24';
            ctx.shadowBlur = 9;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      if (theme === 'tet') {
        const baseInterval = intensity === 'festive' ? 2200 : intensity === 'light' ? 4800 : 3400;
        if (now - lastFireworkAt > baseInterval / Math.max(0.5, spd)) {
          lastFireworkAt = now;
          spawnFireworkBurst();
        }
        for (let i = fireworks.length - 1; i >= 0; i--) {
          const f = fireworks[i];
          f.life += Math.max(0.6, spd);
          f.x += f.vx * spd;
          f.y += f.vy * spd;
          f.vy += 0.035 * spd;
          f.vx *= 0.985;
          const progress = f.life / f.maxLife;
          if (progress >= 1) {
            fireworks.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = (1 - progress) * 0.92;
          ctx.fillStyle = f.color;
          ctx.shadowColor = f.color;
          ctx.shadowBlur = 9;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.size * (1 - progress * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    };

    window.addEventListener('resize', resize);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [intensity, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9990]"
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 6. GLOBAL HEADLESS OVERLAY (Canvas + Audio + HTML Theme Attributes)        */
/* -------------------------------------------------------------------------- */
const detectCurrentSurfaceMode = (): 'light' | 'dark' => {
  if (typeof document === 'undefined') return 'dark';
  const pvEl = document.querySelector('[data-pv-mode]');
  if (pvEl) {
    return pvEl.getAttribute('data-pv-mode') === 'light' ? 'light' : 'dark';
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
};

export const SeasonalThemeOverlay: React.FC = () => {
  const {
    config,
    setConfig,
    activeTheme,
    isEnabled,
    effectsOn,
    decorOn,
    musicOn,
    musicVolume,
    effectSpeed,
    activeMusicUrl,
  } = useSeasonalThemeState();

  const [surfaceMode, setSurfaceMode] = useState<'light' | 'dark'>(() => detectCurrentSurfaceMode());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthRef = useRef<GentleMusicBoxSynth | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const volumeRef = useRef(musicVolume);

  useEffect(() => {
    volumeRef.current = musicVolume;
  }, [musicVolume]);

  // Sync remote Supabase config on boot
  useEffect(() => {
    let active = true;
    void getSeasonalThemeConfig().then((remote) => {
      if (!active || !remote) return;
      const normalized = normalizeSeasonalThemeConfig(remote);
      saveCachedSeasonalConfig(normalized);
      setConfig(normalized);
    });
    return () => {
      active = false;
    };
  }, [setConfig]);

  // Observe Light / Dark mode switches dynamically for high-contrast snow & caps!
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncMode = () => setSurfaceMode(detectCurrentSurfaceMode());
    syncMode();
    const obs = new MutationObserver(syncMode);
    obs.observe(document.documentElement, {
      attributes: true,
      subtree: true,
      attributeFilter: ['data-pv-mode', 'class'],
    });
    return () => obs.disconnect();
  }, []);

  // Apply global HTML attributes
  useEffect(() => {
    const html = document.documentElement;
    if (!isEnabled) {
      html.removeAttribute('data-seasonal-theme');
      html.removeAttribute('data-seasonal-caps');
      html.removeAttribute('data-seasonal-mode');
      return;
    }
    html.setAttribute('data-seasonal-theme', activeTheme);
    html.setAttribute('data-seasonal-caps', decorOn && config.showCardCaps ? 'on' : 'off');
    html.setAttribute('data-seasonal-mode', surfaceMode);
    return () => {
      html.removeAttribute('data-seasonal-theme');
      html.removeAttribute('data-seasonal-caps');
      html.removeAttribute('data-seasonal-mode');
    };
  }, [activeTheme, config.showCardCaps, decorOn, isEnabled, surfaceMode]);

  // Background Music Playback (supports YouTube link, R2/MP3 streaming, or built-in Music Box)
  useEffect(() => {
    let cancelled = false;
    let cleanupGesture: (() => void) | null = null;

    const stopAllAudio = () => {
      if (cleanupGesture) {
        cleanupGesture();
        cleanupGesture = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      if (synthRef.current) {
        synthRef.current.stop();
        synthRef.current = null;
      }
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.stopVideo?.();
          ytPlayerRef.current.destroy?.();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
      if (ytContainerRef.current) {
        ytContainerRef.current.remove();
        ytContainerRef.current = null;
      }
    };

    const bindFirstGestureUnlock = (fn: () => void) => {
      const handler = () => {
        fn();
        cleanup();
      };
      const cleanup = () => {
        window.removeEventListener('pointerdown', handler, true);
        window.removeEventListener('touchstart', handler, true);
        window.removeEventListener('keydown', handler, true);
      };
      window.addEventListener('pointerdown', handler, true);
      window.addEventListener('touchstart', handler, true);
      window.addEventListener('keydown', handler, true);
      cleanupGesture = cleanup;
    };

    if (activeTheme === 'none' || !musicOn) {
      stopAllAudio();
      return;
    }

    const ytId = extractYouTubeVideoId(activeMusicUrl);
    if (ytId) {
      void loadYouTubeIframeApi().then((YT) => {
        if (cancelled || !YT?.Player) return;
        const hostDiv = document.createElement('div');
        hostDiv.style.cssText =
          'position:fixed;width:1px;height:1px;opacity:0.001;pointer-events:none;bottom:0;left:0;overflow:hidden;z-index:-1;';
        const inner = document.createElement('div');
        hostDiv.appendChild(inner);
        document.body.appendChild(hostDiv);
        ytContainerRef.current = hostDiv;

        const player = new YT.Player(inner, {
          height: '1',
          width: '1',
          videoId: ytId,
          playerVars: {
            autoplay: 1,
            loop: 1,
            playlist: ytId,
            controls: 0,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: (ev: any) => {
              if (cancelled) return;
              try {
                ev.target.setVolume(Math.round(volumeRef.current * 100));
                ev.target.playVideo();
              } catch {
                // ignore
              }
              bindFirstGestureUnlock(() => {
                try {
                  ev.target.unMute?.();
                  ev.target.setVolume(Math.round(volumeRef.current * 100));
                  ev.target.playVideo();
                } catch {
                  // ignore
                }
              });
            },
          },
        });
        ytPlayerRef.current = player;
      });
    } else if (activeMusicUrl) {
      const audio = new Audio(activeMusicUrl);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = volumeRef.current;
      audioRef.current = audio;
      void audio.play().catch(() => {
        bindFirstGestureUnlock(() => {
          void audio.play().catch(() => {});
        });
      });
    } else {
      const synth = new GentleMusicBoxSynth();
      synthRef.current = synth;
      synth.start(activeTheme, volumeRef.current);
      bindFirstGestureUnlock(() => {
        synth.start(activeTheme, volumeRef.current);
      });
    }

    return () => {
      cancelled = true;
      stopAllAudio();
    };
  }, [activeMusicUrl, activeTheme, musicOn]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = musicVolume;
    if (synthRef.current) synthRef.current.setVolume(musicVolume);
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume?.(Math.round(musicVolume * 100));
      } catch {
        // ignore
      }
    }
  }, [musicVolume]);

  if (activeTheme === 'none' || !effectsOn) return null;

  return (
    <SeasonalCanvasLayer
      theme={activeTheme}
      intensity={config.intensity}
      speed={effectSpeed}
      surfaceMode={surfaceMode}
    />
  );
};
