import React, { useId } from 'react';

interface Preview10LogoProps {
  className?: string;
}

export const Preview10Logo: React.FC<Preview10LogoProps> = ({ className = 'w-9 h-9 rounded-xl' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `pv10-lbg-${uid}`;
  const leftBladeId = `pv10-lblade-${uid}`;
  const rightBladeId = `pv10-rblade-${uid}`;
  const bridgeId = `pv10-bridge-${uid}`;
  const sparkGlowId = `pv10-spark-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 transition-transform duration-300 hover:scale-105 ${className}`}
      aria-label="Audition AI Logo"
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="55%" stopColor="#0b1324" />
          <stop offset="100%" stopColor="#070b14" />
        </linearGradient>

        {/* Left Prism Ribbon of the A */}
        <linearGradient id={leftBladeId} x1="14" y1="50" x2="36" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0891B2" />
          <stop offset="50%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#A5F3FC" />
          <animate
            attributeName="x1"
            values="14;20;14"
            dur="4s"
            repeatCount="indefinite"
          />
        </linearGradient>

        {/* Right Prism Ribbon of the A */}
        <linearGradient id={rightBladeId} x1="30" y1="12" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>

        {/* Energy Crossbar Wave */}
        <linearGradient id={bridgeId} x1="20" y1="38" x2="44" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="50%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>

        <radialGradient id={sparkGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Deep Obsidian Rounded Badge */}
      <rect width="64" height="64" rx="18" fill={`url(#${bgId})`} />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" stroke="rgba(34, 211, 238, 0.28)" strokeWidth="1.5" />

      {/* Ambient Cyan Glow */}
      <circle cx="32" cy="33" r="22" fill={`url(#${sparkGlowId})`}>
        <animate attributeName="opacity" values="0.6;1;0.6" dur="3.2s" repeatCount="indefinite" />
      </circle>

      {/* Left Wing of the Prism A */}
      <path
        d="M14.5 49.5L28.6 15.2C29.4 13.3 31.3 12 33.4 12H34.2L23.8 49.5H14.5Z"
        fill={`url(#${leftBladeId})`}
      />

      {/* Right Wing of the Prism A */}
      <path
        d="M33.4 12C35.2 12 36.8 13.1 37.6 14.8L50.2 49.5H40.6L31.4 22.8L33.4 12Z"
        fill={`url(#${rightBladeId})`}
      />

      {/* Dynamic Rhythm Crossbar */}
      <rect x="23" y="36" width="18" height="4.8" rx="2.4" fill={`url(#${bridgeId})`}>
        <animate attributeName="width" values="16;20;16" dur="2.8s" repeatCount="indefinite" />
        <animate attributeName="x" values="24;22;24" dur="2.8s" repeatCount="indefinite" />
      </rect>

      {/* Orbiting / Breathing 4-Point AI Sparkle at Top-Right */}
      <g transform="translate(48 16)">
        <path
          d="M0 -6.2L1.5 -1.5L6.2 0L1.5 1.5L0 6.2L-1.5 1.5L-6.2 0L-1.5 -1.5Z"
          fill="#67E8F9"
        >
          <animateTransform
            attributeName="transform"
            type="scale"
            values="0.82;1.18;0.82"
            dur="2.4s"
            repeatCount="indefinite"
          />
        </path>
      </g>
    </svg>
  );
};
