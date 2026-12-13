import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getSeasonalThemeConfig } from '../services/economyService';
import {
  getSeasonalThemeMeta,
  loadCachedSeasonalConfig,
  loadSeasonalUserPrefs,
  normalizeSeasonalThemeConfig,
  saveCachedSeasonalConfig,
  saveSeasonalUserPrefs,
  SEASONAL_THEME_EVENT,
  type SeasonalEffectIntensity,
  type SeasonalThemeConfig,
  type SeasonalThemeId,
  type SeasonalUserPrefs,
} from '../shared/seasonalTheme';

/* -------------------------------------------------------------------------- */
/* 1. PROCEDURAL MUSIC-BOX FALLBACK (when Admin hasn't uploaded MP3 yet)      */
/* -------------------------------------------------------------------------- */
const MELODIES: Record<Exclude<SeasonalThemeId, 'none'>, number[]> = {
  // Jingle Bells / soft Christmas celesta motif (Hz)
  christmas: [659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0, 659.25, 783.99, 523.25, 587.33, 659.25, 0, 698.46, 698.46, 698.46, 698.46, 698.46, 659.25, 659.25, 659.25, 587.33, 587.33, 659.25, 587.33, 783.99, 0],
  // Joyful pentatonic Spring / Tet motif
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
/* 2. THEME ICON SVG (crisp vector icons for floating button & badges)        */
/* -------------------------------------------------------------------------- */
export const SeasonalThemeIcon: React.FC<{ theme: SeasonalThemeId; size?: number }> = ({
  theme,
  size = 18,
}) => {
  if (theme === 'christmas') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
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
/* 3. TOP FESTIVE GARLAND (non-blocking subtle lights / lanterns / blossoms)  */
/* -------------------------------------------------------------------------- */
const SeasonalTopGarland: React.FC<{ theme: Exclude<SeasonalThemeId, 'none'> }> = ({ theme }) => {
  if (theme === 'christmas') {
    const bulbs = [
      { x: 4, color: '#ef4444' },
      { x: 11, color: '#facc15' },
      { x: 18, color: '#38bdf8' },
      { x: 25, color: '#22c55e' },
      { x: 32, color: '#f472b6' },
      { x: 39, color: '#facc15' },
      { x: 46, color: '#ef4444' },
      { x: 54, color: '#38bdf8' },
      { x: 61, color: '#22c55e' },
      { x: 68, color: '#facc15' },
      { x: 75, color: '#ef4444' },
      { x: 82, color: '#38bdf8' },
      { x: 89, color: '#f472b6' },
      { x: 96, color: '#22c55e' },
    ];
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 inset-x-0 z-[9985] h-7 overflow-hidden select-none opacity-85"
      >
        <svg viewBox="0 0 1000 32" preserveAspectRatio="none" className="w-full h-full">
          <path
            d="M0,2 Q125,18 250,4 T500,6 T750,5 T1000,2"
            fill="none"
            stroke="rgba(148,163,184,0.45)"
            strokeWidth="1.4"
          />
          {bulbs.map((b, i) => {
            const cx = b.x * 10;
            const cy = i % 2 === 0 ? 11 : 15;
            return (
              <g key={b.x}>
                <circle
                  cx={cx}
                  cy={cy}
                  r="6"
                  fill={b.color}
                  opacity="0.24"
                  style={{
                    animation: `pvSeasonalTwinkle ${2.2 + (i % 4) * 0.45}s ease-in-out infinite`,
                    animationDelay: `${i * 0.18}s`,
                  }}
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r="2.8"
                  fill={b.color}
                  style={{
                    animation: `pvSeasonalTwinkle ${2.2 + (i % 4) * 0.45}s ease-in-out infinite`,
                    animationDelay: `${i * 0.18}s`,
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  if (theme === 'tet') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 inset-x-0 z-[9985] flex items-start justify-between px-3 sm:px-8 select-none opacity-85"
      >
        {[0, 1].map((side) => (
          <svg
            key={side}
            width="44"
            height="58"
            viewBox="0 0 44 58"
            className="drop-shadow-[0_4px_10px_rgba(220,38,38,0.45)]"
            style={{ animation: 'pvSeasonalFloat 3.4s ease-in-out infinite', animationDelay: `${side * 0.7}s` }}
          >
            <line x1="22" y1="0" x2="22" y2="10" stroke="#f59e0b" strokeWidth="1.8" />
            <rect x="16" y="9" width="12" height="3.5" rx="1.5" fill="#f59e0b" />
            <ellipse cx="22" cy="25" rx="14" ry="13" fill="#dc2626" stroke="#fbbf24" strokeWidth="1.3" />
            <ellipse cx="22" cy="25" rx="7" ry="12.5" fill="none" stroke="#fbbf24" strokeWidth="0.9" opacity="0.8" />
            <rect x="16" y="37" width="12" height="3.5" rx="1.5" fill="#f59e0b" />
            <line x1="22" y1="41" x2="22" y2="54" stroke="#f59e0b" strokeWidth="1.6" />
            <line x1="18" y1="41" x2="17" y2="51" stroke="#ef4444" strokeWidth="1.2" />
            <line x1="26" y1="41" x2="27" y2="51" stroke="#ef4444" strokeWidth="1.2" />
          </svg>
        ))}
      </div>
    );
  }

  // Subtle top festive shimmer bar for spring / summer / valentine / autumn
  const gradientMap: Record<string, string> = {
    spring: 'linear-gradient(90deg, rgba(244,114,182,0.55), rgba(251,207,232,0.7), rgba(244,114,182,0.55))',
    summer: 'linear-gradient(90deg, rgba(6,182,212,0.6), rgba(250,204,21,0.65), rgba(6,182,212,0.6))',
    valentine: 'linear-gradient(90deg, rgba(236,72,153,0.55), rgba(251,113,133,0.7), rgba(236,72,153,0.55))',
    autumn: 'linear-gradient(90deg, rgba(234,88,12,0.55), rgba(251,191,36,0.7), rgba(234,88,12,0.55))',
  };
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 inset-x-0 z-[9985] h-[3px] select-none"
      style={{ background: gradientMap[theme] || gradientMap.spring }}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 4. HIGH-FPS CANVAS ENGINE (Snow, Tet Fireworks/Blossoms, Sakura, etc.)     */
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
}> = ({ theme, intensity }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
        ? isMobile ? 22 : 42
        : intensity === 'festive'
          ? isMobile ? 54 : 110
          : isMobile ? 36 : 72;

    const paletteByTheme: Record<Exclude<SeasonalThemeId, 'none'>, string[]> = {
      christmas: ['#ffffff', '#e0f2fe', '#bae6fd', '#f8fafc'],
      tet: ['#facc15', '#fbbf24', '#f472b6', '#fda4af', '#fef08a'],
      spring: ['#fbcfe8', '#f9a8d4', '#f472b6', '#fce7f3'],
      summer: ['#38bdf8', '#22d3ee', '#fef08a', '#bae6fd', '#ffffff'],
      valentine: ['#fb7185', '#f472b6', '#f43f5e', '#fda4af', '#fde68a'],
      autumn: ['#f97316', '#ea580c', '#fbbf24', '#dc2626', '#fde047'],
    };

    const colors = paletteByTheme[theme];
    const upward = theme === 'summer' || theme === 'valentine';

    const spawnParticle = (randomY = false): Particle => {
      const kind = Math.random();
      const size =
        theme === 'christmas'
          ? kind > 0.85
            ? 4.2 + Math.random() * 4.5 // crystal snowflake
            : 1.2 + Math.random() * 2.8 // Antigravity crisp snow dot
          : theme === 'summer'
            ? 3.5 + Math.random() * 7.5
            : 4.5 + Math.random() * 5.5;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : upward ? height + 16 : -16,
        vx: (Math.random() - 0.5) * (theme === 'christmas' ? 0.35 : 0.65),
        vy: upward
          ? -(0.35 + Math.random() * 0.85)
          : theme === 'christmas'
            ? 0.45 + Math.random() * 1.15
            : 0.55 + Math.random() * 1.05,
        size,
        alpha: 0.35 + Math.random() * 0.58,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.03,
        swayAmp: 0.25 + Math.random() * 0.75,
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
      const burstColors = ['#fbbf24', '#ef4444', '#f472b6', '#38bdf8', '#fde047'];
      const color = burstColors[Math.floor(Math.random() * burstColors.length)];
      const count = isMobile ? 16 : 26;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = 1.2 + Math.random() * 2.6;
        fireworks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 45 + Math.random() * 28,
          color,
          size: 1.8 + Math.random() * 1.6,
        });
      }
    };

    const drawCrystalSnowflake = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -p.size);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawPetal = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.75, p.size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawHeart = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(p.swayPhase) * 0.25);
      ctx.globalAlpha = p.alpha * 0.85;
      ctx.fillStyle = p.color;
      const s = p.size * 0.55;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.4);
      ctx.bezierCurveTo(-s, -s * 0.5, -s * 1.4, s * 0.9, 0, s * 1.8);
      ctx.bezierCurveTo(s * 1.4, s * 0.9, s, -s * 0.5, 0, s * 0.4);
      ctx.fill();
      ctx.restore();
    };

    const drawMapleLeaf = (p: Particle) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      const s = p.size * 0.65;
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

      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.swayPhase += 0.015;
        p.x += p.vx + Math.sin(p.swayPhase) * p.swayAmp * 0.35;
        p.y += p.vy;
        p.rotation += p.vRot;

        if (!upward && p.y > height + 20) {
          Object.assign(p, spawnParticle(false));
        } else if (upward && p.y < -20) {
          Object.assign(p, spawnParticle(false));
        }
        if (p.x < -24) p.x = width + 20;
        if (p.x > width + 24) p.x = -20;

        if (theme === 'christmas') {
          if (p.kind > 0.85) {
            drawCrystalSnowflake(p);
          } else {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            ctx.shadowColor = 'rgba(186, 230, 253, 0.75)';
            ctx.shadowBlur = p.size * 2.2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        } else if (theme === 'tet' || theme === 'spring') {
          drawPetal(p);
        } else if (theme === 'summer') {
          ctx.save();
          ctx.globalAlpha = p.alpha * 0.55;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = p.alpha * 0.45;
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, p.size * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (theme === 'valentine') {
          if (p.kind > 0.32) {
            drawHeart(p);
          } else {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 0.32, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        } else if (theme === 'autumn') {
          if (p.kind > 0.28) {
            drawMapleLeaf(p);
          } else {
            ctx.save();
            ctx.globalAlpha = 0.4 + Math.sin(p.swayPhase * 3) * 0.4;
            ctx.fillStyle = '#fef08a';
            ctx.shadowColor = '#fbbf24';
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Gentle festive fireworks for Tet
      if (theme === 'tet') {
        const intervalMs = intensity === 'festive' ? 2400 : intensity === 'light' ? 5200 : 3600;
        if (now - lastFireworkAt > intervalMs) {
          lastFireworkAt = now;
          spawnFireworkBurst();
        }
        for (let i = fireworks.length - 1; i >= 0; i--) {
          const f = fireworks[i];
          f.life += 1;
          f.x += f.vx;
          f.y += f.vy;
          f.vy += 0.035; // gentle gravity
          f.vx *= 0.985;
          const progress = f.life / f.maxLife;
          if (progress >= 1) {
            fireworks.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = (1 - progress) * 0.9;
          ctx.fillStyle = f.color;
          ctx.shadowColor = f.color;
          ctx.shadowBlur = 8;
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
/* 5. MAIN GLOBAL OVERLAY + MUSIC PLAYER + FLOATING USER CONTROLS             */
/* -------------------------------------------------------------------------- */
export const SeasonalThemeOverlay: React.FC = () => {
  const [config, setConfig] = useState<SeasonalThemeConfig>(() => loadCachedSeasonalConfig());
  const [prefs, setPrefs] = useState<SeasonalUserPrefs>(() => loadSeasonalUserPrefs());
  const [panelOpen, setPanelOpen] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthRef = useRef<GentleMusicBoxSynth | null>(null);

  // Sync from Supabase system_settings & live Admin updates
  useEffect(() => {
    let active = true;
    void getSeasonalThemeConfig().then((remote) => {
      if (!active || !remote) return;
      const normalized = normalizeSeasonalThemeConfig(remote);
      saveCachedSeasonalConfig(normalized);
      setConfig(normalized);
    });

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<SeasonalThemeConfig>).detail;
      if (detail) {
        setConfig(normalizeSeasonalThemeConfig(detail));
      } else {
        void getSeasonalThemeConfig(true).then((remote) => {
          if (remote) {
            const normalized = normalizeSeasonalThemeConfig(remote);
            saveCachedSeasonalConfig(normalized);
            setConfig(normalized);
          }
        });
      }
    };

    window.addEventListener(SEASONAL_THEME_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(SEASONAL_THEME_EVENT, onUpdated);
    };
  }, []);

  const activeTheme = config.activeTheme;
  const isEnabled = activeTheme !== 'none';

  const effectsOn = prefs.effectsEnabled ?? config.effectsEnabledByDefault;
  const decorOn = prefs.decorationsEnabled ?? config.decorationsEnabledByDefault;
  const musicOn = prefs.musicEnabled ?? config.musicEnabledByDefault;
  const musicVolume = typeof prefs.musicVolume === 'number' ? prefs.musicVolume : 0.35;

  const activeMusicUrl = useMemo(
    () => (isEnabled ? config.musicByTheme?.[activeTheme] || '' : ''),
    [activeTheme, config.musicByTheme, isEnabled],
  );

  // Apply data attributes on <html> so CSS snowdrift caps & icons work globally
  useEffect(() => {
    const html = document.documentElement;
    if (!isEnabled) {
      html.removeAttribute('data-seasonal-theme');
      html.removeAttribute('data-seasonal-caps');
      return;
    }
    html.setAttribute('data-seasonal-theme', activeTheme);
    html.setAttribute('data-seasonal-caps', decorOn && config.showCardCaps ? 'on' : 'off');
    return () => {
      html.removeAttribute('data-seasonal-theme');
      html.removeAttribute('data-seasonal-caps');
    };
  }, [activeTheme, config.showCardCaps, decorOn, isEnabled]);

  // Manage audio playback (uploaded MP3 from Admin or gentle Web Audio fallback)
  useEffect(() => {
    const stopAllAudio = () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      if (synthRef.current) {
        synthRef.current.stop();
        synthRef.current = null;
      }
    };

    if (!isEnabled || !musicOn) {
      stopAllAudio();
      return;
    }

    if (activeMusicUrl) {
      if (synthRef.current) {
        synthRef.current.stop();
        synthRef.current = null;
      }
      const audio = new Audio(activeMusicUrl);
      audio.loop = true;
      audio.volume = musicVolume;
      audioRef.current = audio;
      void audio.play().catch(() => {
        // Browser autoplay blocked until first user interaction; resume on next pointerdown
        const resumeOnce = () => {
          void audio.play().catch(() => {});
          window.removeEventListener('pointerdown', resumeOnce);
        };
        window.addEventListener('pointerdown', resumeOnce, { once: true });
      });
    } else {
      const synth = new GentleMusicBoxSynth();
      synthRef.current = synth;
      synth.start(activeTheme, musicVolume);
    }

    return stopAllAudio;
  }, [activeMusicUrl, activeTheme, isEnabled, musicOn]);

  // Live volume adjustment without restarting track
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = musicVolume;
    }
    if (synthRef.current) {
      synthRef.current.setVolume(musicVolume);
    }
  }, [musicVolume]);

  const updatePrefs = (patch: Partial<SeasonalUserPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveSeasonalUserPrefs(next);
      return next;
    });
  };

  if (!isEnabled) return null;

  const meta = getSeasonalThemeMeta(activeTheme);

  return (
    <>
      {decorOn && config.showTopGarland && <SeasonalTopGarland theme={activeTheme} />}
      {effectsOn && <SeasonalCanvasLayer theme={activeTheme} intensity={config.intensity} />}

      {/* Compact Floating Seasonal Settings Trigger & Popover */}
      <div className="fixed bottom-[82px] right-3 lg:bottom-5 lg:right-5 z-[9995] flex flex-col items-end gap-2">
        {panelOpen && (
          <div
            className="w-[268px] rounded-2xl border border-white/20 bg-[#0f172a]/92 text-white backdrop-blur-xl shadow-[0_20px_50px_rgba(2,8,23,0.65)] p-3.5 space-y-3 animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm"
                  style={{ background: meta.previewGradient }}
                >
                  <SeasonalThemeIcon theme={activeTheme} size={14} />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">{meta.name}</div>
                  <div className="text-[10px] text-slate-300 truncate">{meta.tagline}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Đóng"
              >
                ×
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              {/* Toggle: Falling effects */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">{meta.effectLabel}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={effectsOn}
                  onClick={() => updatePrefs({ effectsEnabled: !effectsOn })}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                    effectsOn ? 'bg-[#22d3ee]' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                      effectsOn ? 'translate-x-[18px]' : 'translate-x-[3px]'
                    }`}
                  />
                </button>
              </div>

              {/* Toggle: Decorative snow caps & icons */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">Trang trí khung &amp; viền</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={decorOn}
                  onClick={() => updatePrefs({ decorationsEnabled: !decorOn })}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                    decorOn ? 'bg-[#22d3ee]' : 'bg-slate-600'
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
              <div className="space-y-2 pt-1 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100">Nhạc nền lễ hội</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {activeMusicUrl ? 'Nhạc nền tùy chỉnh' : 'Hộp nhạc dịu nhẹ'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={musicOn}
                    onClick={() => updatePrefs({ musicEnabled: !musicOn })}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                      musicOn ? 'bg-emerald-400' : 'bg-slate-600'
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
                    <span className="text-[10px] text-slate-300 shrink-0">Âm lượng</span>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={Math.round(musicVolume * 100)}
                      onChange={(e) => updatePrefs({ musicVolume: Number(e.target.value) / 100 })}
                      className="flex-1 h-1 accent-[#22d3ee] cursor-pointer"
                    />
                    <span className="text-[10px] font-mono text-slate-300 w-7 text-right">
                      {Math.round(musicVolume * 100)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          title={`Cài đặt chủ đề: ${meta.name}`}
          className="group relative h-10 px-3 rounded-full border border-white/25 text-white shadow-[0_10px_28px_-6px_rgba(2,8,23,0.65)] backdrop-blur-md flex items-center gap-2 transition hover:scale-105 active:scale-95 cursor-pointer"
          style={{ background: meta.previewGradient }}
        >
          <SeasonalThemeIcon theme={activeTheme} size={16} />
          <span className="hidden sm:inline text-[11.5px] font-extrabold tracking-tight">{meta.shortLabel}</span>
          {musicOn && (
            <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
              <span className="pv-seasonal-sound-bar w-[2px] h-3 rounded-full bg-white" />
              <span className="pv-seasonal-sound-bar w-[2px] h-3 rounded-full bg-white" />
              <span className="pv-seasonal-sound-bar w-[2px] h-3 rounded-full bg-white" />
            </span>
          )}
        </button>
      </div>
    </>
  );
};
