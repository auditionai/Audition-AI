import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../preview/shared/PreviewInstance';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animatePageEntrance } from '../preview/shared/motionEngine';
import { getLandingMediaConfig } from '../services/economyService';
import { Preview10Logo } from './components/Logo';
import {
  DEFAULT_LANDING_MEDIA,
  getLandingMediaFrame,
  LandingMediaConfig,
  normalizeLandingMediaConfig,
} from './landingMediaConfig';

const BrandMark: React.FC<{ brand: string; size?: number }> = ({ brand, size = 18 }) => {
  switch (brand) {
    case 'Google':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.5Z" fill="#4285F4" />
          <path d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.2 10.2 0 0 0 12 22Z" fill="#34A853" />
          <path d="M6.28 13.74A6.14 6.14 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10.2 10.2 0 0 0 1.8 12c0 1.65.4 3.21 1.07 4.38l3.41-2.64Z" fill="#FBBC05" />
          <path d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2 8.01 2 4.56 4.29 2.87 7.62l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21Z" fill="#EA4335" />
        </svg>
      );
    case 'OpenAI':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 3a4.5 4.5 0 0 1 4.5 4.5M21 12a4.5 4.5 0 0 1-4.5 4.5M12 21a4.5 4.5 0 0 1-4.5-4.5M3 12a4.5 4.5 0 0 1 4.5-4.5" />
        </svg>
      );
    case 'Kling':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8.5" stroke="url(#klingGrad)" strokeWidth="2.8" />
          <circle cx="12" cy="12" r="3" fill="#22d3ee" />
          <defs>
            <linearGradient id="klingGrad" x1="3" y1="3" x2="21" y2="21">
              <stop stopColor="#4ade80" />
              <stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'ByteDance':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <rect x="4" y="6" width="3" height="12" rx="1.5" fill="#38bdf8" />
          <rect x="9" y="10" width="3" height="8" rx="1.5" fill="#22d3ee" />
          <rect x="14" y="7" width="3" height="10" rx="1.5" fill="#60a5fa" />
          <rect x="19" y="4" width="3" height="14" rx="1.5" fill="#3b82f6" />
        </svg>
      );
    case 'Minimax':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M4 15c1.5-5 3.5-7 5-7s2.5 8 4 8 2.5-9 4-9 2 4 3 8" stroke="#f43f5e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'Luma':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <path d="M12 3 20 8.5v7L12 21l-8-5.5v-7L12 3Z" fill="url(#lumaGrad)" />
          <defs>
            <linearGradient id="lumaGrad" x1="4" y1="3" x2="20" y2="21">
              <stop stopColor="#38bdf8" />
              <stop offset="1" stopColor="#818cf8" />
            </linearGradient>
          </defs>
        </svg>
      );
    case 'xAI':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M4 4h3.5l5.1 6.9L17.8 4H20l-6.3 8.4L20.5 20H17l-5.5-7.4L5.9 20H3.7l6.6-8.8L4 4Z" />
        </svg>
      );
    case 'Anthropic':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M14.6 5h2.7l5.2 14h-2.8l-1.1-3.1h-4.7L12.8 19H10l4.6-14Zm.1 8.5h3.1L16.3 9l-1.6 4.5ZM6.7 5h2.6l5.1 14h-2.8L6.7 5Z" />
        </svg>
      );
    case 'Runway':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M9 16V8h4a2.5 2.5 0 0 1 0 5H9m3.5 0 3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'Midjourney':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c3-2 13-2 16 0M7 15c1-4 4-8 8-10-1 4-1 7 0 10M12 15c.5-3 2-6 4-8" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 4 20 19H4L12 4Z" />
        </svg>
      );
  }
};

const PARTNER_LOGOS = [
  { name: 'Luma' },
  { name: 'Minimax' },
  { name: 'Runway' },
  { name: 'Midjourney' },
  { name: 'Black Forest' },
  { name: 'Google' },
  { name: 'OpenAI' },
  { name: 'Anthropic' },
  { name: 'Kling' },
  { name: 'ByteDance' },
  { name: 'xAI' },
];

const TST_FAQ = [
  {
    q: 'Audition AI Studio là gì?',
    a: 'Là nền tảng tạo ảnh và video 3D AI chuyên biệt cho cộng đồng Audition, cho phép bạn tạo ảnh nhân vật đơn/đôi/nhóm, video AI và Motion Control giữ đúng gương mặt và trang phục chỉ từ ảnh tham chiếu.',
  },
  {
    q: 'Tôi có cần biết viết prompt tiếng Anh phức tạp không?',
    a: 'Không. Bạn có thể gõ tiếng Việt tự nhiên, sử dụng Đạo diễn Claude AI hỗ trợ viết kịch bản, hoặc chọn trực tiếp các mẫu prompt & video mẫu có sẵn chỉ với 1 lần chạm.',
  },
  {
    q: 'Vcoin là gì và thanh toán như thế nào?',
    a: 'Vcoin (1 Vcoin = 1.000đ) là đơn vị dùng chung cho mọi tính năng tạo ảnh và video trên Audition AI. Bạn có thể nạp tự động 24/7 qua mã QR SePay, và được hoàn lại 100% Vcoin nếu lượt tạo gặp lỗi hệ thống.',
  },
  {
    q: 'Ảnh và video tạo ra được lưu trữ bao lâu?',
    a: 'Ảnh và video kết quả được lưu trữ trên hệ thống R2 trong vòng 7 ngày kể từ khi tạo. Bạn nên tải về thiết bị sớm để lưu giữ lâu dài.',
  },
  {
    q: 'Tính năng Motion Control hoạt động như thế nào?',
    a: 'Chỉ cần tải lên 1 video chuyển động mẫu (tối đa 15 giây) và ảnh nhân vật Audition, AI sẽ đồng bộ vũ đạo, biểu cảm và chuyển động sang nhân vật của bạn.',
  },
  {
    q: 'Tôi có mất phí khi sử dụng không?',
    a: 'Bạn có thể đăng ký miễn phí, điểm danh nhận Vcoin hằng ngày, hoàn thành chuỗi nhiệm vụ để nhận thưởng và nạp thêm Vcoin từ 10.000đ khi cần dùng các model cao cấp.',
  },
  {
    q: 'Ảnh tạo ra có giữ được nét nhân vật Audition không?',
    a: 'Có. Công nghệ Reference Preservation giúp giữ nguyên khuôn mặt, kiểu tóc, phụ kiện và phong cách 3D đặc trưng của nhân vật Audition.',
  },
  {
    q: 'Liên hệ hỗ trợ khi gặp sự cố nạp Vcoin ở đâu?',
    a: 'Bạn có thể liên hệ trực tiếp qua Email support@auditionai.io.vn hoặc Hotline 0824.280.497 để được đội ngũ Audition AI hỗ trợ 24/7.',
  },
];

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pv10_theme_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [spotlightPrompt, setSpotlightPrompt] = useState('');
  const [mobileIndustry, setMobileIndustry] = useState<'fashion' | 'beauty'>('fashion');
  const [activePersona, setActivePersona] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [footerInfoKey, setFooterInfoKey] = useState<string | null>(null);
  const [media, setMedia] = useState<LandingMediaConfig>(DEFAULT_LANDING_MEDIA);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => {
    let mounted = true;
    void getLandingMediaConfig()
      .then((raw) => {
        if (mounted && raw) {
          setMedia(normalizeLandingMediaConfig(raw));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const toggleTheme = (next: 'light' | 'dark') => {
    setThemeMode(next);
    try {
      localStorage.setItem('pv10_theme_mode', next);
    } catch {
      // ignore
    }
  };

  const goStudio = () => (isAuthenticated ? onEnterStudio() : onLogin('login'));
  const isDark = themeMode === 'dark';

  const heroBrandGradient = isDark
    ? 'bg-gradient-to-r from-white via-[#67e8f9] to-[#22d3ee] bg-clip-text text-transparent'
    : 'bg-gradient-to-r from-[#076f77] via-[#0ea5ad] to-[#22d3ee] bg-clip-text text-transparent';

  return (
    <div
      ref={rootRef}
      data-pv-mode={themeMode}
      className="pv-root pv-theme-10 min-h-screen w-full relative overflow-x-hidden"
    >
      {/* ==================== DESKTOP FLOATING HEADER (80px, transparent over hero) ==================== */}
      <header className="hidden md:block absolute inset-x-0 top-0 z-40">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6 xl:px-8 gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-11 h-11 rounded-[14px] border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/40 p-1 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.9)] backdrop-blur-sm flex items-center justify-center">
              <Preview10Logo className="w-full h-full rounded-[10px]" />
            </div>
            <span className="pv-display text-lg md:text-xl font-bold tracking-tight text-[var(--pv-text)]">
              Audition AI
            </span>
          </div>

          <nav className="flex items-center gap-1 text-sm font-medium text-[var(--pv-muted)]">
            <a href="#apps" className="rounded-full px-3.5 py-2 transition-colors hover:text-[var(--pv-text)]">
              AI Apps
            </a>
            <a href="#spotlight" className="rounded-full px-3.5 py-2 transition-colors hover:text-[var(--pv-text)]">
              Tạo ảnh
            </a>
            <a href="#video-ai" className="rounded-full px-3.5 py-2 transition-colors hover:text-[var(--pv-text)]">
              Tạo video
            </a>
            <a href="#persona" className="rounded-full px-3.5 py-2 transition-colors hover:text-[var(--pv-text)]">
              Workflow
            </a>
            <a href="#pricing" className="rounded-full px-3.5 py-2 transition-colors hover:text-[var(--pv-text)]">
              Bảng giá
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleTheme(isDark ? 'light' : 'dark')}
              title="Chuyển Sáng / Tối"
              className="w-10 h-10 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/60 text-[var(--pv-muted)] hover:text-[var(--pv-text)] hover:border-[#22d3ee]/50 backdrop-blur-sm flex items-center justify-center transition-colors cursor-pointer"
            >
              <PvIcon name={isDark ? 'sun' : 'moon'} previewId="preview10" size={16} />
            </button>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => onLogin('login')}
                className="px-3.5 py-2 text-sm font-medium text-[var(--pv-muted)] hover:text-[var(--pv-text)] transition-colors cursor-pointer"
              >
                Đăng nhập
              </button>
            )}
            <button
              type="button"
              onClick={goStudio}
              className="rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] px-5 py-2.5 text-[14.5px] font-bold text-[#041d24] transition-all hover:shadow-[0_0_28px_rgba(34,211,238,0.45)] active:scale-[0.97] cursor-pointer"
            >
              {isAuthenticated ? 'Mở app' : 'Truy cập app'}
            </button>
          </div>
        </div>
      </header>

      {/* ==================== MOBILE STICKY HEADER (65px) ==================== */}
      <header className="md:hidden sticky top-0 z-40 h-[65px] w-full bg-[var(--pv-surface)]/95 backdrop-blur-md border-b border-[var(--pv-border)] px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Preview10Logo className="w-9 h-9 rounded-xl" />
          <span className="pv-display text-base font-extrabold text-[var(--pv-text)]">Audition AI</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleTheme(isDark ? 'light' : 'dark')}
            className="w-9 h-9 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-text)] flex items-center justify-center"
          >
            <PvIcon name={isDark ? 'sun' : 'moon'} previewId="preview10" size={15} />
          </button>
          <button type="button" onClick={goStudio} className="tst-btn-teal px-4 py-2 text-xs">
            {isAuthenticated ? 'Vào App' : 'Đăng nhập'}
          </button>
        </div>
      </header>

      <main className="w-full">
        {/* ==================== 1. DESKTOP HERO (Tramsangtao-polished 7-Node Portrait Canvas + Glow + Marquee) ==================== */}
        <section className="hidden md:flex relative min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[var(--pv-bg)] pt-20 pb-4">
          {/* Smooth ambient cyan radial glow (no heavy dark-mode grid) */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isDark
                ? 'radial-gradient(50% 42% at 50% 58%, rgba(34,211,238,0.16) 0%, transparent 66%), radial-gradient(30% 30% at 8% 42%, rgba(14,165,173,0.12) 0%, transparent 70%)'
                : 'radial-gradient(45% 34% at 50% 58%, rgba(34,211,238,0.13) 0%, transparent 70%)',
            }}
          />
          {!isDark && (
            <div
              className="pointer-events-none absolute inset-0 opacity-75"
              style={{
                backgroundImage: 'radial-gradient(rgba(38,48,67,0.16) 1px, transparent 1.3px)',
                backgroundSize: '22px 22px',
              }}
            />
          )}

          {/* Floating Workflow Canvas Layer (behind centered Hero Copy) */}
          <div className="relative mx-auto w-full max-w-[1340px] flex-1 flex flex-col justify-end px-6">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-4 hidden lg:block">
              {/* Thin smooth solid bezier connector wires */}
              <svg
                viewBox="0 0 1320 680"
                className="absolute inset-0 w-full h-full"
                preserveAspectRatio="none"
              >
                <g
                  fill="none"
                  stroke={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(120,144,168,0.48)'}
                  strokeWidth="1.25"
                >
                  {/* Prompt -> Nhân vật */}
                  <path d="M 218 148 C 275 148, 285 130, 340 130" />
                  {/* Ảnh tham chiếu -> Ảnh 3D */}
                  <path d="M 232 415 C 365 415, 420 180, 560 175" />
                  {/* Nhân vật -> Ảnh 3D */}
                  <path d="M 462 128 C 508 128, 520 132, 562 132" />
                  {/* Ảnh 3D -> Motion Control */}
                  <path d="M 692 142 C 755 142, 775 162, 835 162" />
                  {/* Motion Control -> Video mẫu */}
                  <path d="M 982 175 C 1030 175, 1052 162, 1098 162" />
                  {/* Motion Control -> Tạo video */}
                  <path d="M 976 230 C 1045 230, 1058 430, 1098 445" />
                </g>
              </svg>

              {/* Node 1: Prompt Pill (top-left) */}
              <div className="pointer-events-auto absolute left-[4.5%] top-[16%] w-[178px]">
                <div className="mb-1.5 flex items-center justify-between px-1 text-[11px]">
                  <span className="font-medium text-[var(--pv-muted)]">Prompt</span>
                  <span className="text-[var(--pv-dim)]">text</span>
                </div>
                <div className="rounded-full border border-[#22d3ee]/30 bg-[var(--pv-surface)]/65 px-3.5 py-2 text-[12px] italic text-[var(--pv-muted)] backdrop-blur-md shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)] flex items-center">
                  <span className="truncate">Create a girl model..</span>
                  <span className="ml-0.5 inline-block h-3.5 w-[1.5px] animate-pulse bg-[#22d3ee] shrink-0" />
                </div>
              </div>

              {/* Node 2: Nhân vật · Nano Banana (portrait 9:16, borderless label above) */}
              <div className="pointer-events-auto group absolute left-[24%] top-[2%] w-[132px] xl:w-[144px] rotate-[2deg]">
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <span className="font-medium text-[var(--pv-muted)] truncate">Nhân vật</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--pv-text)]/80 shrink-0">
                    <span>Nano Banana</span>
                    <BrandMark brand="Google" size={11} />
                  </span>
                </div>
                <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <img src={media.heroChar} alt="Nhân vật" className="w-full h-full object-cover" />
                </div>
              </div>

              {/* Node 3: Ảnh 3D · GPT Image 2.6 (portrait 9:16) */}
              <div className="pointer-events-auto group absolute left-[42%] top-[3%] w-[140px] xl:w-[152px] rotate-[1deg]">
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <span className="font-medium text-[var(--pv-muted)] truncate">Ảnh 3D</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--pv-text)]/80 shrink-0">
                    <span>GPT Image 2.6</span>
                    <BrandMark brand="OpenAI" size={11} />
                  </span>
                </div>
                <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <img src={media.heroTryon} alt="Ảnh 3D" className="w-full h-full object-cover" />
                </div>
              </div>

              {/* Node 4: Motion Control · Kling 3.0 (highlighted cyan halo, portrait 9:16) */}
              <div className="pointer-events-auto group absolute left-[62%] top-[4%] w-[158px] xl:w-[174px] -rotate-[2deg]">
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <span className="font-medium text-[var(--pv-muted)] truncate">Motion Control</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--pv-text)]/85 shrink-0">
                    <span>Kling 3.0</span>
                    <BrandMark brand="Kling" size={11} />
                  </span>
                </div>
                <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-[#22d3ee]/35 bg-[var(--pv-surface)] shadow-[0_30px_90px_-20px_rgba(34,211,238,0.28),0_0_0_1px_rgba(34,211,238,0.22)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <video
                    src={media.heroMotionVideo}
                    poster={media.heroMotionPoster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Node 5: Video mẫu · Upload (top-right, portrait 9:16) */}
              <div className="pointer-events-auto group absolute right-[4.5%] top-[5%] w-[124px] xl:w-[134px] -rotate-[2deg]">
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <span className="font-medium text-[var(--pv-muted)] truncate">Video mẫu</span>
                  <span className="text-[var(--pv-dim)] shrink-0">Upload</span>
                </div>
                <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <video
                    src={media.heroInputVideo}
                    poster={media.heroInputVideoPoster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Node 6: Ảnh tham chiếu · Upload (bottom-left, portrait 9:16) */}
              <div className="pointer-events-auto group absolute left-[5.5%] bottom-[6%] w-[144px] xl:w-[162px] rotate-[2deg]">
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <span className="font-medium text-[var(--pv-muted)] truncate">Ảnh tham chiếu</span>
                  <span className="text-[var(--pv-dim)] shrink-0">Upload</span>
                </div>
                <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <img src={media.heroProduct} alt="Ảnh tham chiếu" className="w-full h-full object-cover" />
                </div>
              </div>

              {/* Node 7: Tạo video · Seedance 2.0 (bottom-right, portrait 9:16) */}
              <div className="pointer-events-auto group absolute right-[4.5%] bottom-[3%] w-[144px] xl:w-[162px] -rotate-[2deg]">
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <span className="font-medium text-[var(--pv-muted)] truncate">Tạo video</span>
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--pv-text)]/85 shrink-0">
                    <span>Seedance 2.0</span>
                    <BrandMark brand="ByteDance" size={11} />
                  </span>
                </div>
                <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.02]">
                  <video
                    src={media.heroOutputVideo}
                    poster={media.heroOutputVideoPoster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Centered Hero Copy & CTAs (overlapping cleanly in lower center like Tramsangtao) */}
            <div className="relative z-30 mx-auto flex w-full max-w-4xl flex-col items-center text-center pt-[34vh] xl:pt-[33vh] pb-6">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/65 px-3.5 py-1.5 text-xs font-medium text-[var(--pv-muted)] backdrop-blur-md">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee] animate-pulse" />
                <span>Studio AI all in one · 36+ model AI</span>
              </div>

              <h1 className="pv-display text-[48px] lg:text-[64px] xl:text-[78px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[var(--pv-text)]">
                Tạo ảnh, video AI
                <br />
                <span className="italic">chỉ cần </span>
                <span className={`italic inline-block pr-2 pb-1 ${heroBrandGradient}`}>
                  Audition AI
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-sm sm:text-base lg:text-[17px] leading-relaxed text-[var(--pv-muted)]">
                Audition AI là nền tảng tạo ảnh 3D, video AI và Motion Control all-in-one cho cộng đồng Audition Việt Nam — GPT Image 2.6, Nano Banana, MiniMax H3 Max, Kling và Seedance trong một tài khoản.
              </p>

              <div className="mt-8 flex items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={goStudio}
                  className="rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] px-7 py-3.5 text-[15px] font-bold text-[#041d24] transition-all hover:shadow-[0_0_40px_rgba(34,211,238,0.45)] active:scale-[0.97] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Trải nghiệm ngay</span>
                  <span>→</span>
                </button>
                <a
                  href="#video-ai"
                  className="rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/45 hover:bg-[var(--pv-surface)]/75 hover:border-[#22d3ee]/40 px-7 py-3.5 text-[15px] font-semibold text-[var(--pv-text)] backdrop-blur-md transition-all inline-flex items-center gap-2"
                >
                  <span className="w-5 h-5 rounded-full border border-[#22d3ee]/60 text-[#22d3ee] inline-flex items-center justify-center text-[10px]">
                    ▶
                  </span>
                  <span>Xem Demo</span>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Infinite Partner Logo Marquee with Colored Brand Marks & Edge Fade Masks */}
          <div className="relative z-20 mt-auto w-full overflow-hidden pt-4 pb-2">
            <div className="mb-3.5 text-center text-[11px] font-medium uppercase tracking-[0.24em] text-[var(--pv-dim)]">
              TÍCH HỢP VỚI CÁC MODEL AI HÀNG ĐẦU
            </div>
            <div className="relative">
              <div
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24"
                style={{ background: 'linear-gradient(to right, var(--pv-bg), transparent)' }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24"
                style={{ background: 'linear-gradient(to left, var(--pv-bg), transparent)' }}
              />
              <div className="tst-marquee-track flex w-max items-center gap-10 whitespace-nowrap px-6">
                {[...PARTNER_LOGOS, ...PARTNER_LOGOS, ...PARTNER_LOGOS].map((logo, idx) => (
                  <div
                    key={`${logo.name}-${idx}`}
                    className="inline-flex items-center gap-2 text-sm font-medium tracking-tight text-[var(--pv-muted)] opacity-80 hover:opacity-100 transition-opacity"
                  >
                    <BrandMark brand={logo.name} size={18} />
                    <span>{logo.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 1B. MOBILE-FIRST HERO (Polished Premium Editorial + 3-Step Visual Flow) ==================== */}
        <section className="md:hidden relative overflow-hidden bg-[var(--pv-bg)] px-4 pt-5 pb-9 space-y-5">
          {/* Smooth ambient cyan radial glow */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isDark
                ? 'radial-gradient(80% 34% at 50% 18%, rgba(34,211,238,0.16) 0%, transparent 72%), radial-gradient(60% 30% at 85% 68%, rgba(14,165,173,0.12) 0%, transparent 72%)'
                : 'radial-gradient(80% 34% at 50% 18%, rgba(34,211,238,0.13) 0%, transparent 72%)',
            }}
          />
          {!isDark && (
            <div
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                backgroundImage: 'radial-gradient(rgba(38,48,67,0.15) 1px, transparent 1.3px)',
                backgroundSize: '20px 20px',
              }}
            />
          )}

          {/* Top Badge + Headline */}
          <div className="relative z-10 text-center space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#22d3ee]/35 bg-[var(--pv-surface)]/70 px-3.5 py-1 text-[11px] font-semibold text-[var(--pv-muted)] backdrop-blur-md">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee] animate-pulse" />
              <span>Từ ảnh tới Cinematic Video · 36+ Model AI</span>
            </div>

            <h1 className="pv-display text-[29px] font-extrabold leading-[1.1] tracking-[-0.025em] text-[var(--pv-text)]">
              Tạo ảnh 3D &amp; video
              <br />
              <span className={`italic inline-block pr-1.5 ${heroBrandGradient}`}>
                chỉ cần Audition AI
              </span>
            </h1>

            <p className="text-xs leading-relaxed text-[var(--pv-muted)] max-w-xs mx-auto">
              Giữ trọn gương mặt, trang phục nhân vật Audition — tạo ảnh 4K &amp; video Motion Control chỉ trong vài giây.
            </p>
          </div>

          {/* Showcase Cinema Video Frame with Cyan Halo */}
          <div className="relative z-10 rounded-2xl overflow-hidden border border-[#22d3ee]/35 bg-[#0b111b] shadow-[0_24px_60px_-16px_rgba(34,211,238,0.28),0_0_0_1px_rgba(34,211,238,0.16)]">
            <video
              src={media.mobileBrandFilmVideo}
              poster={media.mobileBrandFilmPoster}
              autoPlay
              loop
              muted
              playsInline
              className="w-full aspect-video object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <span
              className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide backdrop-blur-md border border-white/15 inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'rgba(10, 16, 28, 0.72)', color: '#ffffff' }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee] animate-pulse" />
              <span>Cinematic AI · 4K</span>
            </span>
          </div>

          {/* Mode Segmented Control */}
          <div className="relative z-10 grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[var(--pv-surface)]/80 border border-[var(--pv-border-strong)] backdrop-blur-md">
            <button
              type="button"
              onClick={() => setMobileIndustry('fashion')}
              className={`py-2.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mobileIndustry === 'fashion'
                  ? 'bg-[#22d3ee] text-[#041d24] shadow-[0_6px_20px_-6px_rgba(34,211,238,0.55)]'
                  : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              ✦ Ảnh 3D Audition
            </button>
            <button
              type="button"
              onClick={() => setMobileIndustry('beauty')}
              className={`py-2.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mobileIndustry === 'beauty'
                  ? 'bg-[#22d3ee] text-[#041d24] shadow-[0_6px_20px_-6px_rgba(34,211,238,0.55)]'
                  : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              ▶ Video &amp; Motion
            </button>
          </div>

          {/* 3-Step Visual Transformation Pipeline (Edge-to-edge cards + step badges + flow arrows) */}
          <div className="relative z-10 grid grid-cols-3 gap-2.5 items-stretch">
            {/* Step 1: Ảnh gốc */}
            <div className="relative rounded-2xl overflow-hidden border border-[var(--pv-border-strong)] bg-[#0b111b] aspect-[3/4] shadow-[0_14px_34px_-14px_rgba(0,0,0,0.65)]">
              <img
                src={mobileIndustry === 'fashion' ? media.mobileFashionProduct : media.mobileBeautyProduct}
                alt="Ảnh gốc"
                className="w-full h-full object-contain bg-[#0b111b]"
              />
              <span
                className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center border border-white/15 backdrop-blur-md"
                style={{ backgroundColor: 'rgba(10, 16, 28, 0.78)', color: '#ffffff' }}
              >
                1
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center">
                <div className="text-[10.5px] font-bold" style={{ color: '#ffffff' }}>Ảnh gốc</div>
              </div>
            </div>

            {/* Step 2: Ảnh 3D / Video mẫu */}
            <div className="relative rounded-2xl overflow-hidden border border-[var(--pv-border-strong)] bg-[#0b111b] aspect-[3/4] shadow-[0_14px_34px_-14px_rgba(0,0,0,0.65)]">
              {mobileIndustry === 'beauty' && !/\.(webp|png|jpe?g|gif)(\?|$)/i.test(media.mobileBeautyTryon) ? (
                <video
                  src={media.mobileBeautyTryon}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={mobileIndustry === 'fashion' ? media.mobileFashionTryon : media.mobileBeautyTryon}
                  alt={mobileIndustry === 'fashion' ? 'Ảnh 3D' : 'Video mẫu'}
                  className="w-full h-full object-cover object-top"
                />
              )}
              <span
                className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center border border-white/15 backdrop-blur-md"
                style={{ backgroundColor: 'rgba(10, 16, 28, 0.78)', color: '#ffffff' }}
              >
                2
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center">
                <div className="text-[10.5px] font-bold" style={{ color: '#ffffff' }}>
                  {mobileIndustry === 'fashion' ? 'Ảnh 3D' : 'Video mẫu'}
                </div>
              </div>
            </div>

            {/* Step 3: Video AI Output (Highlighted Cyan Halo) */}
            <div className="relative rounded-2xl overflow-hidden border border-[#22d3ee]/45 bg-[#0b111b] aspect-[3/4] shadow-[0_18px_40px_-12px_rgba(34,211,238,0.32)]">
              <video
                src={mobileIndustry === 'fashion' ? media.mobileFashionVideo : media.mobileBeautyVideo}
                poster={mobileIndustry === 'fashion' ? media.mobileFashionVideoPoster : media.mobileBeautyVideoPoster}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              <span
                className="absolute top-1.5 left-1.5 px-1.5 h-5 rounded-full text-[9.5px] font-extrabold flex items-center justify-center"
                style={{ backgroundColor: '#22d3ee', color: '#041d24' }}
              >
                AI
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 py-1.5 text-center">
                <div className="text-[10.5px] font-bold" style={{ color: '#67e8f9' }}>Video AI</div>
              </div>
            </div>

            {/* Floating Flow Arrows between 1 -> 2 -> 3 */}
            <span
              className="pointer-events-none absolute left-[33.33%] top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full border border-[#22d3ee]/50 flex items-center justify-center text-[10px] font-extrabold shadow-md"
              style={{ backgroundColor: '#0c1524', color: '#22d3ee' }}
            >
              →
            </span>
            <span
              className="pointer-events-none absolute left-[66.66%] top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-5 h-5 rounded-full border border-[#22d3ee]/50 flex items-center justify-center text-[10px] font-extrabold shadow-md"
              style={{ backgroundColor: '#0c1524', color: '#22d3ee' }}
            >
              →
            </span>
          </div>

          {/* Primary CTA + Trust Strip */}
          <div className="relative z-10 space-y-3 pt-1">
            <button
              type="button"
              onClick={goStudio}
              className="w-full rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] py-3.5 text-[15px] font-extrabold text-[#041d24] shadow-[0_12px_36px_-8px_rgba(34,211,238,0.5)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Tạo ảnh đầu tiên ngay</span>
              <span>→</span>
            </button>

            <div className="flex items-center justify-between text-[11px] text-[var(--pv-muted)] px-1">
              <span className="inline-flex items-center gap-1">
                <span className="text-[#22d3ee] font-bold">✓</span>
                <span>QR SePay 24/7 · Hoàn 100% VC nếu lỗi</span>
              </span>
              <a href="#pricing" className="font-bold text-[#22d3ee] hover:underline shrink-0">
                Bảng giá →
              </a>
            </div>
          </div>

          {/* Compact Partner Model Marquee on Mobile */}
          <div className="relative z-10 pt-2 overflow-hidden">
            <div className="relative">
              <div
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10"
                style={{ background: 'linear-gradient(to right, var(--pv-bg), transparent)' }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10"
                style={{ background: 'linear-gradient(to left, var(--pv-bg), transparent)' }}
              />
              <div className="tst-marquee-track flex w-max items-center gap-6 whitespace-nowrap px-2">
                {[...PARTNER_LOGOS, ...PARTNER_LOGOS].map((logo, idx) => (
                  <div
                    key={`m-${logo.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--pv-muted)] opacity-80"
                  >
                    <BrandMark brand={logo.name} size={15} />
                    <span>{logo.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. SPOTLIGHT MODEL MỚI (Nano Banana 2.1 — Exact Tramsangtao Layout) ==================== */}
        <section id="spotlight" className="relative w-full bg-[var(--pv-bg)] py-20 sm:py-28 px-4 sm:px-8 overflow-hidden">
          {isDark && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(36% 44% at 10% 56%, rgba(14,165,173,0.14) 0%, transparent 70%), radial-gradient(34% 44% at 76% 52%, rgba(34,211,238,0.1) 0%, transparent 70%)',
              }}
            />
          )}
          <div className="relative z-10 max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-10 lg:gap-12 items-center">
            <div className="flex flex-col items-center text-center space-y-6">
              <div className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#22d3ee]/35 bg-[#22d3ee]/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#67e8f9]">
                <span className="text-[#22d3ee]">✦</span>
                <span>Vừa ra mắt · Google</span>
              </div>

              <h2 className="pv-display text-[36px] sm:text-[50px] xl:text-[58px] font-extrabold leading-[1.06] tracking-[-0.03em] text-[var(--pv-text)]">
                Trải nghiệm model mới
                <br />
                <span className="inline-flex items-center justify-center gap-3 mt-1.5">
                  <BrandMark brand="Google" size={38} />
                  <span className={`italic pr-2 ${heroBrandGradient}`}>Nano Banana 2.1</span>
                </span>
              </h2>

              <p className="text-sm sm:text-[15px] text-[var(--pv-muted)] max-w-xl mx-auto leading-relaxed">
                Model tạo ảnh mới nhất của Google: ảnh chân thực tới 4K, kết hợp được nhiều ảnh tham chiếu trong một lần tạo · Có thể sử dụng ngay hôm nay
              </p>

              <div className="w-full text-left rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/45 p-4 sm:p-5 backdrop-blur-md space-y-3 transition-all focus-within:border-[#22d3ee]/50 focus-within:shadow-[0_0_0_1px_rgba(34,211,238,0.25)]">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[var(--pv-dim)]">
                  <span className="text-[#22d3ee]">✦</span>
                  <span>Mô tả ý tưởng của bạn</span>
                </div>
                <textarea
                  value={spotlightPrompt}
                  onChange={(e) => setSpotlightPrompt(e.target.value)}
                  rows={3}
                  placeholder="Ví dụ: cô gái áo dài bên hàng tre, ánh nắng giờ vàng, chất liệu lụa tự nhiên..."
                  className="w-full bg-transparent text-sm text-[var(--pv-text)] placeholder:text-[var(--pv-dim)] outline-none resize-none leading-relaxed"
                />
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs font-medium text-[var(--pv-dim)]">
                    Nano Banana 2.1
                  </span>
                  <button
                    type="button"
                    onClick={goStudio}
                    className="rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] px-5 py-2 text-xs font-bold text-[#041d24] transition-all hover:shadow-[0_0_24px_rgba(34,211,238,0.45)] active:scale-[0.97] cursor-pointer"
                  >
                    Tạo ngay →
                  </button>
                </div>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[300px] sm:max-w-[320px]">
              <div className="overflow-hidden rounded-2xl border border-[#22d3ee]/30 bg-[var(--pv-surface)] shadow-[0_30px_90px_-20px_rgba(34,211,238,0.32),0_0_0_1px_rgba(34,211,238,0.22)]">
                <img
                  src={media.spotlightPortrait}
                  alt="Model AI mới"
                  className="w-full aspect-[9/16] object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 3. DIVIDER "HOẶC" + AI APPS SHOWCASE (Exact Tramsangtao Layout) ==================== */}
        <section id="apps" className="relative w-full py-20 sm:py-28 space-y-20 sm:space-y-24 overflow-hidden">
          {isDark && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(28% 24% at 50% 10%, rgba(34,211,238,0.14) 0%, transparent 70%), radial-gradient(30% 34% at 10% 42%, rgba(14,165,173,0.14) 0%, transparent 70%)',
              }}
            />
          )}

          {/* Giant Italic White-to-Cyan "HOẶC" Divider */}
          <div className="relative z-10 text-center px-4 pt-2">
            <span
              className={`pv-display italic font-extrabold text-[72px] sm:text-[112px] lg:text-[148px] leading-none tracking-[-0.04em] select-none inline-block pr-4 pb-2 ${heroBrandGradient}`}
            >
              HOẶC
            </span>
          </div>

          {/* Center Copy Surrounded by 6 Floating Flank Pills + Sparkles */}
          <div className="relative z-10 max-w-6xl mx-auto px-4 py-6 sm:py-10">
            {/* Left Flank Floating Pills + Sparkles */}
            <div className="hidden lg:block pointer-events-none">
              <span className="absolute left-[11%] top-[6%] -rotate-6 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/55 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--pv-muted)] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                Tách Nền Ảnh
              </span>
              <span className="absolute left-[22%] top-[9%] text-[#22d3ee]/80 text-sm">✦</span>

              <span className="absolute left-[6%] top-[48%] rotate-3 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/55 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--pv-muted)] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                Tạo Ảnh Đơn 3D
              </span>

              <span className="absolute left-[12%] bottom-[6%] -rotate-6 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/55 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--pv-muted)] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                Motion Control
              </span>
              <span className="absolute left-[24%] bottom-[19%] text-[#22d3ee]/70 text-xs">✦</span>

              {/* Right Flank Floating Pills + Sparkles */}
              <span className="absolute right-[10%] top-[14%] rotate-6 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/55 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--pv-muted)] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                Tạo Ảnh Đôi
              </span>
              <span className="absolute right-[21%] top-[27%] text-violet-400/85 text-sm">✦</span>

              <span className="absolute right-[6%] top-[36%] -rotate-3 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/55 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--pv-muted)] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                Làm Nét 4K
              </span>

              <span className="absolute right-[11%] bottom-[18%] rotate-6 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/55 backdrop-blur-md px-3.5 py-1.5 text-[11.5px] font-medium text-[var(--pv-muted)] opacity-85 shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                Chỉnh Sửa Ảnh AI
              </span>
              <span className="absolute right-[21%] bottom-[10%] text-[#22d3ee]/80 text-xs">✦</span>
            </div>

            <div className="max-w-3xl mx-auto text-center space-y-6">
              <h2 className="pv-display text-[34px] sm:text-[48px] xl:text-[58px] font-extrabold leading-[1.06] tracking-[-0.03em] text-[var(--pv-text)]">
                Đậm chất Audition
                <br />
                <span className={`italic inline-block pr-2 pb-1 ${heroBrandGradient}`}>
                  chọn chế độ - tạo ngay
                </span>
              </h2>
              <p className="text-sm sm:text-[15px] text-[var(--pv-muted)] max-w-xl mx-auto leading-relaxed">
                Đầy đủ công cụ tạo ảnh 3D đơn/đôi/nhóm, làm nét 4K, tách nền và tạo video chuyển động — chỉ cần tải ảnh nhân vật lên và nhận kết quả.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 max-w-2xl mx-auto pt-3">
                {[
                  { num: '8', suffix: '+', label: 'CHẾ ĐỘ ẢNH 3D' },
                  { num: '1.400', suffix: '+', label: 'VIDEO MẪU' },
                  { num: '10', suffix: '+', label: 'MODEL ẢNH & VIDEO' },
                  { num: '100', suffix: '%', label: 'HOÀN VC KHI LỖI' },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="pv-display text-[28px] sm:text-[34px] font-extrabold text-[var(--pv-text)] leading-none">
                      {stat.num}
                      <span className="text-[#22d3ee]">{stat.suffix}</span>
                    </div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--pv-muted)] mt-2">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={goStudio}
                  className="rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] px-6 py-3 text-sm font-bold text-[#041d24] transition-all hover:shadow-[0_0_32px_rgba(34,211,238,0.4)] active:scale-[0.97] cursor-pointer"
                >
                  Khám phá Studio →
                </button>
                <button
                  type="button"
                  onClick={goStudio}
                  className="rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/50 hover:bg-[var(--pv-surface)]/80 px-6 py-3 text-sm font-semibold text-[var(--pv-text)] backdrop-blur-sm transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <span className="text-[#22d3ee]">✦</span>
                  <span>Xem Kho Video Mẫu</span>
                </button>
              </div>
            </div>
          </div>

          {/* Portrait 3:4 Split Before/After Marquee Cards (Tramsangtao-style dark overlay) */}
          <div className="w-full overflow-hidden py-3">
            <div className="tst-marquee-track flex items-stretch gap-5 px-4">
              {[...media.beforeAfter, ...media.beforeAfter].map((item, idx) => (
                <button
                  key={`${item.title}-${idx}`}
                  type="button"
                  onClick={goStudio}
                  className="group relative w-[272px] aspect-[3/4] shrink-0 overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[#0f141e] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.6)] transition-transform duration-300 ease-out hover:-translate-y-1.5 text-left cursor-pointer"
                >
                  <div className="absolute inset-0 grid grid-cols-2">
                    <div className="relative overflow-hidden border-r border-black/50">
                      {item.type === 'video' ? (
                        <video src={item.beforeVideo} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                      ) : (
                        <img src={item.before} alt={`${item.title} before`} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="relative overflow-hidden">
                      {item.type === 'image' ? (
                        <img src={item.after} alt={`${item.title} after`} className="w-full h-full object-cover" />
                      ) : (
                        <video src={item.afterVideo} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                      )}
                    </div>
                  </div>

                  {/* Top badges */}
                  <span
                    className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(0, 0, 0, 0.58)', color: '#ffffff' }}
                  >
                    {item.tag}
                  </span>
                  <span
                    className="absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase"
                    style={{ backgroundColor: '#22d3ee', color: '#041d24' }}
                  >
                    AI
                  </span>

                  {/* Bottom dark gradient caption overlay */}
                  <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 pt-12 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="pv-display text-sm font-bold truncate" style={{ color: '#ffffff' }}>
                        {item.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'rgba(255,255,255,0.72)' }}>
                        Before → After 3D AI
                      </div>
                    </div>
                    <span
                      className="text-sm font-bold transition-transform group-hover:translate-x-1"
                      style={{ color: '#22d3ee' }}
                    >
                      →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 4. VIDEO AI CINEMA ==================== */}
        <section id="video-ai" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-20 sm:py-28 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto text-center space-y-10">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/60 px-3.5 py-1.5 text-xs font-medium text-[var(--pv-muted)] backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee]" />
                <span>Video AI · 20+ models</span>
              </div>
              <h2 className="pv-display text-[32px] sm:text-[46px] xl:text-[54px] font-extrabold leading-[1.06] tracking-[-0.02em] text-[var(--pv-text)]">
                Từ ảnh tới{' '}
                <span className={`italic pr-2 ${heroBrandGradient}`}>cinematic video</span>
              </h2>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#22d3ee]/30 bg-[var(--pv-surface)] max-w-4xl mx-auto shadow-[0_30px_90px_-20px_rgba(34,211,238,0.24),0_0_0_1px_rgba(34,211,238,0.2)]">
              <video
                src={media.videoStudioDemoVideo}
                poster={media.videoStudioDemoPoster}
                autoPlay
                loop
                muted
                playsInline
                controls
                className="w-full aspect-video object-cover"
              />
            </div>

            <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 text-left">
              {[
                { title: 'Text → Video / Image → Video', desc: 'Tạo video mượt mà từ kịch bản văn bản hoặc ảnh nhân vật tĩnh.' },
                { title: 'MiniMax H3 Max, Kling 3.0, Seedance 2.0', desc: 'Chuyển đổi linh hoạt giữa các engine video mạnh nhất hiện nay.' },
                { title: 'Chất lượng cao lên tới 4K · có audio', desc: 'Hỗ trợ đồng bộ âm thanh và Motion Control giữ trọn chuyển động.' },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/45 backdrop-blur-sm p-5 space-y-2">
                  <div className="w-7 h-7 rounded-md border border-[#22d3ee]/35 bg-[#22d3ee]/10 text-[#22d3ee] flex items-center justify-center mb-2">
                    <PvIcon name="video" previewId="preview10" size={14} />
                  </div>
                  <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">{item.title}</div>
                  <p className="text-[13px] text-[var(--pv-muted)] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 5. PERSONA CASE STUDY ==================== */}
        <section id="persona" className="w-full py-20 sm:py-28 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            {/* Left 8 Cols: Featured Fan-out Card with Cyan Halo */}
            <div className="lg:col-span-8 rounded-2xl border border-[#22d3ee]/25 bg-[var(--pv-surface)]/55 backdrop-blur-md p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-[0_30px_90px_-20px_rgba(34,211,238,0.18),0_0_0_1px_rgba(34,211,238,0.14)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-panel)] px-3 py-1 text-xs font-semibold text-[var(--pv-muted)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee]" />
                  <span>Phong cách #{activePersona + 1} · {activePersona === 0 ? 'Game thủ Audition' : activePersona === 1 ? 'Content Creator' : 'Designer & Cộng đồng'}</span>
                </span>
                <span className="px-3 py-1 rounded-full bg-[#22d3ee]/15 border border-[#22d3ee]/35 text-[#22d3ee] text-[11px] font-bold">
                  Featured · 4K Siêu nét
                </span>
              </div>

              <div className="relative grid grid-cols-1 md:grid-cols-12 gap-4 items-center py-4">
                <div className="md:col-span-4 flex justify-center relative z-10">
                  {(() => {
                    const frame = getLandingMediaFrame(media, 'personaMain', '9:16', 'cover', 15);
                    return (
                      <div className="rounded-2xl border border-[#22d3ee]/35 bg-[var(--pv-surface)] p-1.5 w-44 shadow-[0_20px_50px_-15px_rgba(34,211,238,0.28)]">
                        <img
                          src={media.personaMain}
                          alt="Ảnh gốc"
                          className={`w-full ${frame.aspectClass} ${frame.fitClass} rounded-xl`}
                          style={frame.style}
                        />
                        <div className="text-center text-[11px] font-bold text-[var(--pv-muted)] pt-1.5">Ảnh gốc</div>
                      </div>
                    );
                  })()}
                </div>
                <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3 relative z-10">
                  {media.personaGallery.map((imgUrl, idx) => {
                    const frame = getLandingMediaFrame(media, `personaGallery-${idx}`, '3:4', 'cover', 20);
                    return (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.55)] transition-transform duration-300 hover:-translate-y-1 ${idx % 2 === 0 ? '-rotate-3' : 'rotate-3'}`}
                      >
                        <img
                          src={imgUrl}
                          alt={`Biến thể ${idx + 1}`}
                          className={`w-full ${frame.aspectClass} ${frame.fitClass}`}
                          style={frame.style}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)]">
                  1 ảnh nhân vật — Biến hóa vô hạn phong cách
                </h3>
                <div className="flex flex-wrap gap-2">
                  {['Ảnh Đơn 3D', 'Couple Mode', 'Nhóm 3–8 người', 'Motion Control'].map((tag) => (
                    <span key={tag} className="px-3 py-1 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border-strong)] text-xs font-medium text-[var(--pv-muted)]">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 4 Cols: 3 Persona Selector Cards */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              {[
                {
                  badge: 'Game thủ Audition',
                  title: 'Tạo ảnh nhân vật 3D & Couple',
                  desc: 'Biến ảnh chụp nhân vật in-game thành poster 3D điện ảnh, ảnh đôi lãng mạn hoặc ảnh team cực chất.',
                },
                {
                  badge: 'Phổ biến nhất · Content Creator',
                  title: 'Sáng tạo video dance & trend',
                  desc: 'Dựng video chuyển động từ ảnh nhân vật với MiniMax H3 Max, Seedance 2.0 và Motion Control.',
                },
                {
                  badge: 'Designer & Cộng đồng',
                  title: 'Chỉnh sửa & nâng cấp 4K siêu nét',
                  desc: 'Tách nền, làm nét 4K và chỉnh sửa chi tiết trang phục, ánh sáng chỉ trong vài giây.',
                },
              ].map((p, idx) => (
                <button
                  key={p.badge}
                  type="button"
                  onClick={() => setActivePersona(idx)}
                  className={`rounded-2xl p-5 text-left flex-1 space-y-2 backdrop-blur-sm transition-all cursor-pointer ${
                    activePersona === idx
                      ? 'border border-[#22d3ee]/50 bg-[var(--pv-surface)]/80 shadow-[0_20px_50px_-20px_rgba(34,211,238,0.28)]'
                      : 'border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/45 hover:border-[#22d3ee]/30 hover:bg-[var(--pv-surface)]/65'
                  }`}
                >
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#22d3ee]/12 border border-[#22d3ee]/30 text-[#22d3ee] text-[10.5px] font-bold">
                    {p.badge}
                  </span>
                  <div className="pv-display text-base font-extrabold text-[var(--pv-text)]">{p.title}</div>
                  <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 6. CHƯƠNG TRÌNH THƯỞNG VCOIN ==================== */}
        <section className="w-full py-20 sm:py-24 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-10 lg:gap-14 items-center">
            <div className="space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#22d3ee]/35 bg-[#22d3ee]/10 px-3.5 py-1.5 text-xs font-bold text-[#22d3ee]">
                <PvIcon name="gift" previewId="preview10" size={14} />
                <span>Chương trình thưởng</span>
              </span>
              <h2 className="pv-display text-[32px] sm:text-[46px] font-extrabold leading-[1.08] tracking-[-0.02em] text-[var(--pv-text)]">
                Nhận thưởng{' '}
                <span className={`italic pr-2 ${heroBrandGradient}`}>Vcoin miễn phí</span> mỗi ngày
              </h2>
              <p className="text-sm sm:text-base text-[var(--pv-muted)] leading-relaxed">
                Điểm danh hằng ngày, hoàn thành nhiệm vụ tạo ảnh/video theo chuỗi ngày, mời bạn bè nhận hoa hồng 10% trọn đời và mở khóa mốc thưởng nạp lớn.
              </p>
              <button
                type="button"
                onClick={goStudio}
                className="rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] px-7 py-3.5 text-sm font-bold text-[#041d24] transition-all hover:shadow-[0_0_32px_rgba(34,211,238,0.45)] active:scale-[0.97] cursor-pointer"
              >
                Nhận Vcoin ngay →
              </button>
            </div>
            {(() => {
              const frame = getLandingMediaFrame(media, 'rewardsHero', '16:9', 'cover', 50);
              return (
                <div className="overflow-hidden rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_70px_-20px_rgba(0,0,0,0.5)]">
                  <img
                    src={media.rewardsHero}
                    alt="Chương trình thưởng"
                    className={`w-full ${frame.aspectClass} ${frame.fitClass}`}
                    style={frame.style}
                  />
                </div>
              );
            })()}
          </div>
        </section>

        {/* ==================== 7. BẢNG GIÁ 3 CỘT (Tramsangtao-polished 3-tier cards with top accent bar & ambient glow) ==================== */}
        <section id="pricing" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-20 sm:py-28 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto space-y-10">
            <div className="text-center space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)]/60 px-3.5 py-1.5 text-xs font-medium text-[var(--pv-muted)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee]" />
                <span>Minh bạch · Không hết hạn</span>
              </div>
              <h2 className="pv-display text-[32px] sm:text-[48px] font-extrabold leading-[1.06] tracking-[-0.02em] text-[var(--pv-text)]">
                Bảng giá Vcoin{' '}
                <span className={`italic pr-2 ${heroBrandGradient}`}>linh hoạt</span>
              </h2>
              <p className="text-sm text-[var(--pv-muted)]">
                1 Vcoin = 1.000đ — Nạp tự động qua QR SePay 24/7, Vcoin không giới hạn thời hạn.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-5 lg:gap-6 items-stretch">
              {[
                {
                  name: 'Gói Starter',
                  price: '10.000đ',
                  tier: 'neutral' as const,
                  badge: 'Khởi động',
                  perks: ['Nhận 10 Vcoin sử dụng ngay', 'Tạo ảnh 3D GPT Image 2.6 / Nano Banana', 'Đầy đủ công cụ làm nét 4K & tách nền', 'Thanh toán QR SePay 24/7'],
                  cta: 'Nạp gói Starter →',
                },
                {
                  name: 'Gói Pro',
                  price: '50.000đ',
                  tier: 'cyan' as const,
                  badge: 'Phổ biến nhất',
                  perks: ['Nhận 50 Vcoin (không hết hạn)', 'Tạo ảnh 3D 4K & Video AI (MiniMax H3 / Seedance / Kling)', 'Hỗ trợ Motion Control thế hệ mới', 'Hoàn 100% Vcoin ngay nếu render lỗi'],
                  cta: 'Nạp gói Pro →',
                },
                {
                  name: 'Business / Enterprise',
                  price: 'Từ 100.000đ',
                  tier: 'violet' as const,
                  badge: 'Tối ưu chi phí',
                  perks: ['Nhận 100 – 500 Vcoin cho nhu cầu lớn', 'Áp dụng mã giảm giá trực tiếp 10% – 20%', 'Mở khóa mốc thưởng nạp lên tới 2.000 VC', 'Hỗ trợ kỹ thuật trực tiếp 24/7'],
                  cta: 'Xem tất cả gói nạp →',
                },
              ].map((plan) => (
                <div key={plan.name} className="relative flex">
                  {plan.tier === 'cyan' && (
                    <div
                      className="pointer-events-none absolute -inset-2 rounded-3xl blur-2xl opacity-60"
                      style={{ background: 'radial-gradient(ellipse at center, rgba(34,211,238,0.28), transparent 70%)' }}
                    />
                  )}
                  <div
                    className={`relative flex-1 rounded-2xl bg-[var(--pv-surface)]/65 backdrop-blur-md p-6 sm:p-7 flex flex-col justify-between gap-6 transition-all duration-300 hover:-translate-y-1.5 overflow-hidden ${
                      plan.tier === 'cyan'
                        ? 'border border-[#22d3ee]/45 ring-1 ring-[#22d3ee]/30 shadow-[0_30px_90px_-20px_rgba(34,211,238,0.35)]'
                        : plan.tier === 'violet'
                          ? 'border border-violet-400/35 shadow-[0_24px_70px_-20px_rgba(167,139,250,0.22)]'
                          : 'border border-[var(--pv-border-strong)]'
                    }`}
                  >
                    {/* Top 3px gradient accent bar */}
                    <div
                      className={`absolute inset-x-0 top-0 h-[3px] ${
                        plan.tier === 'cyan'
                          ? 'bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent'
                          : plan.tier === 'violet'
                            ? 'bg-gradient-to-r from-transparent via-violet-400 to-transparent'
                            : 'bg-gradient-to-r from-transparent via-[var(--pv-border-strong)] to-transparent'
                      }`}
                    />

                    <div className="space-y-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                          {plan.name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            plan.tier === 'cyan'
                              ? 'bg-[#22d3ee] text-[#041d24]'
                              : plan.tier === 'violet'
                                ? 'bg-violet-500/15 border border-violet-400/35 text-violet-400'
                                : 'bg-[#22d3ee]/10 border border-[#22d3ee]/30 text-[#22d3ee]'
                          }`}
                        >
                          {plan.badge}
                        </span>
                      </div>

                      <div className="pv-display text-3xl sm:text-4xl font-extrabold text-[var(--pv-text)] tracking-tight">
                        {plan.price}
                      </div>

                      <ul className="space-y-2.5 text-xs sm:text-[13px] text-[var(--pv-muted)]">
                        {plan.perks.map((perk) => (
                          <li key={perk} className="flex items-start gap-2.5">
                            <span className={`font-bold mt-0.5 ${plan.tier === 'violet' ? 'text-violet-400' : 'text-[#22d3ee]'}`}>✓</span>
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={goStudio}
                      className={
                        plan.tier === 'cyan'
                          ? 'w-full rounded-full bg-[#22d3ee] hover:bg-[#38e0f7] py-3 text-xs font-extrabold text-[#041d24] transition-all hover:shadow-[0_0_28px_rgba(34,211,238,0.45)] cursor-pointer'
                          : 'w-full rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-panel)] hover:border-[#22d3ee]/45 py-3 text-xs font-bold text-[var(--pv-text)] transition-all cursor-pointer'
                      }
                    >
                      {plan.cta}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 8. ABOUT & FAQ (8 QUESTIONS) ==================== */}
        <section id="about" className="w-full py-20 sm:py-24 px-4 sm:px-8 border-b border-[var(--pv-border)]">
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#22d3ee]">
              Về Audition AI
            </div>
            <h2 className="pv-display text-[28px] sm:text-[38px] md:text-[44px] font-extrabold leading-[1.1] text-[var(--pv-text)]">
              Studio AI chuyên biệt cho cộng đồng Audition Việt Nam
            </h2>
            <p className="text-sm sm:text-base md:text-lg text-[var(--pv-muted)] leading-relaxed max-w-4xl">
              Audition AI được xây dựng và thiết kế bởi CodyCN dành riêng cho cộng đồng yêu thích phong cách Audition và sáng tạo 3D tại Việt Nam — tích hợp các model tạo ảnh, video AI và Motion Control hàng đầu trong một giao diện tiếng Việt trực quan, thanh toán QR nội địa nhanh chóng.
            </p>
          </div>
        </section>

        <section className="w-full py-20 sm:py-28 px-4 sm:px-8">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="pv-display text-[28px] sm:text-[42px] font-extrabold text-center text-[var(--pv-text)] tracking-[-0.02em]">
              Câu hỏi thường gặp
            </h2>
            <div className="space-y-3">
              {TST_FAQ.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-xl border bg-[var(--pv-surface)]/45 backdrop-blur-sm transition-colors ${
                      isOpen ? 'border-[#22d3ee]/40' : 'border-[var(--pv-border-strong)] hover:border-[#22d3ee]/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 sm:px-6 sm:py-5 text-left font-semibold text-[14px] sm:text-[15px] text-[var(--pv-text)] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <PvIcon
                        name="chevronDown"
                        previewId="preview10"
                        size={16}
                        className={`text-[var(--pv-muted)] shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#22d3ee]' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <p className="px-5 sm:px-6 pb-5 text-xs sm:text-sm text-[var(--pv-muted)] leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* ==================== 9. 5-COLUMN FOOTER ==================== */}
      <footer className="w-full border-t border-[var(--pv-border)] bg-[var(--pv-bg)] py-14 sm:py-16 px-6 sm:px-10">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-8 text-xs">
            <div className="col-span-2 lg:col-span-1 space-y-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-[10px] overflow-hidden shadow-[0_0_24px_rgba(34,211,238,0.35)]">
                  <Preview10Logo className="w-full h-full" />
                </div>
                <span className="pv-display text-base font-extrabold text-[var(--pv-text)]">Audition AI</span>
              </div>
              <p className="text-[var(--pv-muted)] leading-relaxed max-w-xs">
                Nền tảng tạo ảnh 3D &amp; video AI phong cách Audition hàng đầu Việt Nam.
              </p>
              <div className="space-y-0.5 text-[11px] text-[var(--pv-muted)]">
                <div>Email: <strong className="text-[var(--pv-text)]">support@auditionai.io.vn</strong></div>
                <div>Hotline: <strong className="text-[var(--pv-text)]">0824.280.497</strong></div>
              </div>
            </div>

            {[
              { title: 'Sản phẩm', links: ['Tạo ảnh AI', 'Tạo video AI', 'Motion Control', 'AI Apps'] },
              { title: 'Hỗ trợ', links: ['Bảng giá', 'Hướng dẫn', 'Kho Prompt', 'Nhận credits', 'Liên hệ'] },
              { title: 'Công ty', links: ['Về chúng tôi', 'Blog', 'Developers API'] },
              { title: 'Pháp lý', links: ['Điều khoản', 'Bảo mật', 'Chính sách hoàn tiền'] },
            ].map((col) => (
              <div key={col.title} className="space-y-2.5">
                <div className="font-extrabold text-[var(--pv-text)]">{col.title}</div>
                <ul className="space-y-1.5 text-[var(--pv-muted)]">
                  {col.links.map((l) => (
                    <li key={l}>
                      <button
                        type="button"
                        onClick={() => setFooterInfoKey(l)}
                        className="hover:text-[#22d3ee] transition-colors cursor-pointer text-left"
                      >
                        {l}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-[var(--pv-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--pv-muted)]">
            <span>© 2027 AUDITION AI Photo Studio. All rights reserved. · Designed by CodyCN</span>
            <div className="flex p-0.5 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-panel)]">
              <button
                type="button"
                onClick={() => toggleTheme('light')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${!isDark ? 'bg-white text-[#263043] shadow-sm' : ''}`}
              >
                Sáng
              </button>
              <button
                type="button"
                onClick={() => toggleTheme('dark')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${isDark ? 'bg-[#0f1318] text-[#22d3ee]' : ''}`}
              >
                Tối
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* ==================== FOOTER INFO MODAL ==================== */}
      {footerInfoKey && (() => {
        const FOOTER_INFO_CONTENT: Record<string, { category: string; title: string; summary: string; bullets: string[] }> = {
          'Tạo ảnh AI': {
            category: 'Sản phẩm',
            title: 'Tạo ảnh AI 3D & Chân dung',
            summary: 'Tạo ảnh nhân vật 3D Audition và chân dung siêu thực với GPT Image 2.6, Nano Banana Pro và nhiều model hàng đầu.',
            bullets: [
              'Hỗ trợ ảnh đơn, ảnh đôi và ảnh nhóm từ 3–8 nhân vật.',
              'Giữ nguyên khuôn mặt, kiểu tóc và trang phục từ ảnh tham chiếu.',
              'Tùy chọn độ phân giải 1K, 2K, 4K sắc nét.',
            ],
          },
          'Tạo video AI': {
            category: 'Sản phẩm',
            title: 'Tạo video AI chất lượng cao',
            summary: 'Chuyển đổi ảnh hoặc mô tả văn bản thành video chuyển động mượt mà với MiniMax H3 Max, Seedance 2.0, Kling 3.0 và Grok.',
            bullets: [
              'Hỗ trợ tạo video từ ảnh tham chiếu (Image-to-Video) và nhiều ảnh.',
              'Tùy chỉnh tỷ lệ khung hình, thời lượng và chất lượng đầu ra.',
              'Tích hợp Đạo diễn Claude AI hỗ trợ viết kịch bản chuyển động.',
            ],
          },
          'Motion Control': {
            category: 'Sản phẩm',
            title: 'Điều khiển chuyển động (Motion Control)',
            summary: 'Đồng bộ động tác nhảy, biểu cảm và chuyển động từ video mẫu sang nhân vật 3D của bạn.',
            bullets: [
              'Giữ nguyên ngoại hình nhân vật từ ảnh gốc.',
              'Hỗ trợ MiniMax H3 Max (nhiều ảnh) và Motion 2.6 / 3.0 dự phòng.',
              'Tự động đồng bộ thời lượng và tỷ lệ khung hình theo video mẫu.',
            ],
          },
          'AI Apps': {
            category: 'Sản phẩm',
            title: 'Bộ công cụ AI Apps chuyên biệt',
            summary: 'Tổng hợp các công cụ xử lý ảnh thông minh giúp hoàn thiện sản phẩm chỉ với vài cú nhấp.',
            bullets: [
              'Chỉnh sửa ảnh theo yêu cầu (Magic Editor Pro).',
              'Làm nét & nâng cấp độ phân giải ảnh lên 4K.',
              'Tách nền sạch, giữ chi tiết tóc và phụ kiện.',
            ],
          },
          'Bảng giá': {
            category: 'Hỗ trợ',
            title: 'Bảng giá Vcoin linh hoạt',
            summary: 'Chỉ trả phí cho đúng lượt tạo bạn sử dụng — không ràng buộc gói cước hằng tháng, Vcoin không giới hạn thời hạn.',
            bullets: [
              'Nạp tiền tự động 24/7 qua mã QR SePay, cộng Vcoin trong vài giây.',
              'Thường xuyên có mã giảm giá trực tiếp 10% – 20% trên gói nạp.',
              'Hoàn 100% Vcoin ngay lập tức nếu tác vụ render gặp lỗi.',
            ],
          },
          'Hướng dẫn': {
            category: 'Hỗ trợ',
            title: 'Hướng dẫn sử dụng nhanh',
            summary: 'Bắt đầu tạo ảnh và video AI chỉ với 3 bước đơn giản trên giao diện tiếng Việt.',
            bullets: [
              'Bước 1: Chọn công cụ (Tạo ảnh, Tạo video hoặc Motion Control) trong Studio.',
              'Bước 2: Tải lên ảnh tham chiếu và nhập mô tả (hoặc chọn mẫu có sẵn).',
              'Bước 3: Nhấn Tạo và tải kết quả về thiết bị trong vòng 7 ngày.',
            ],
          },
          'Kho Prompt': {
            category: 'Hỗ trợ',
            title: 'Kho Prompt & Video mẫu',
            summary: 'Thư viện ý tưởng tạo ảnh và video mẫu được tuyển chọn sẵn để bạn tham khảo và áp dụng ngay.',
            bullets: [
              'Hơn 1.400+ video mẫu từ Seedance, Kling và Grok.',
              'Nhấn "Sử dụng" để điền nhanh prompt và thiết lập vào Studio.',
              'Tìm kiếm theo từ khóa hoặc lọc theo từng model AI.',
            ],
          },
          'Nhận credits': {
            category: 'Hỗ trợ',
            title: 'Nhận Vcoin miễn phí mỗi ngày',
            summary: 'Tích lũy Vcoin thưởng thông qua điểm danh hằng ngày, mời bạn bè và chuỗi nhiệm vụ sáng tạo.',
            bullets: [
              'Điểm danh hằng ngày nhận ngay Vcoin miễn phí.',
              'Hoàn thành mốc chuỗi ngày liên tiếp để nhận phần thưởng lớn.',
              'Nhập giftcode sự kiện trực tiếp trong trang Hồ sơ.',
            ],
          },
          'Liên hệ': {
            category: 'Hỗ trợ',
            title: 'Liên hệ & Hỗ trợ khách hàng',
            summary: 'Đội ngũ Audition AI luôn sẵn sàng giải đáp thắc mắc về tính năng và giao dịch nạp Vcoin 24/7.',
            bullets: [
              'Email hỗ trợ: support@auditionai.io.vn',
              'Hotline: 0824.280.497',
              'Tra cứu lịch sử tạo và giao dịch Vcoin trực tiếp tại mục Hồ sơ.',
            ],
          },
          'Về chúng tôi': {
            category: 'Công ty',
            title: 'Về Audition AI',
            summary: 'AUDITION AI Photo Studio — được thiết kế và phát triển bởi CodyCN dành cho cộng đồng Audition & sáng tạo 3D Việt Nam.',
            bullets: [
              'Tích hợp các model AI tạo ảnh 3D và video hàng đầu trong 1 tài khoản.',
              'Giao diện tiếng Việt trực quan, tối ưu cho cả máy tính và điện thoại.',
              'Thanh toán QR SePay nhanh chóng, minh bạch chi phí từng lượt tạo.',
            ],
          },
          'Blog': {
            category: 'Công ty',
            title: 'Blog & Cập nhật tính năng',
            summary: 'Nơi chia sẻ mẹo viết prompt, cập nhật model AI mới và các xu hướng sáng tạo nội dung 3D.',
            bullets: [
              'Cập nhật liên tục các phiên bản model mới (GPT Image 2.6, MiniMax H3 Max, Kling 3.0).',
              'Hướng dẫn giữ nét nhân vật và phối ánh sáng điện ảnh.',
              'Thông báo các chương trình ưu đãi giờ vàng và giftcode mới.',
            ],
          },
          'Developers API': {
            category: 'Công ty',
            title: 'Hạ tầng & Hàng đợi xử lý AI',
            summary: 'Hệ thống điều phối hàng đợi đa luồng giúp xử lý đồng thời nhiều tác vụ ảnh và video ổn định.',
            bullets: [
              'Hỗ trợ chạy song song nhiều luồng tạo ảnh và video.',
              'Tự động định tuyến nguồn xử lý tối ưu tốc độ và độ ổn định.',
              'Theo dõi tiến độ render theo thời gian thực ngay trong Studio.',
            ],
          },
          'Điều khoản': {
            category: 'Pháp lý',
            title: 'Điều khoản sử dụng',
            summary: 'Khi sử dụng Audition AI, người dùng cam kết tuân thủ quy định về nội dung an toàn và quyền sở hữu trí tuệ.',
            bullets: [
              'Không sử dụng dịch vụ để tạo nội dung vi phạm pháp luật, bạo lực hoặc phản cảm.',
              'Người dùng chịu trách nhiệm đối với hình ảnh tham chiếu và nội dung tải lên.',
              'Audition AI có quyền tạm khóa tài khoản nếu phát hiện hành vi gian lận hoặc lạm dụng.',
            ],
          },
          'Bảo mật': {
            category: 'Pháp lý',
            title: 'Chính sách bảo mật & Lưu trữ',
            summary: 'Chúng tôi tôn trọng quyền riêng tư của bạn và bảo vệ dữ liệu tài khoản theo tiêu chuẩn an toàn.',
            bullets: [
              'Ảnh/Video kết quả được lưu trữ tạm tối đa 7 ngày trên R2 để bạn tải về thiết bị.',
              'Sau 7 ngày, file media trên hệ thống sẽ được tự động dọn dẹp.',
              'Thông tin giao dịch và lịch sử sử dụng Vcoin được bảo mật theo từng tài khoản.',
            ],
          },
          'Chính sách hoàn tiền': {
            category: 'Pháp lý',
            title: 'Chính sách hoàn Vcoin',
            summary: 'Bảo vệ quyền lợi người dùng với cơ chế hoàn Vcoin tự động khi tác vụ gặp sự cố.',
            bullets: [
              'Hoàn lại 100% Vcoin ngay lập tức nếu tác vụ render thất bại hoặc lỗi hệ thống.',
              'Có thể hủy job đang chờ trong hàng đợi để nhận lại Vcoin theo quy định.',
              'Vcoin đã nạp không hết hạn sử dụng và được bảo lưu toàn vẹn trong tài khoản.',
            ],
          },
        };
        const info = FOOTER_INFO_CONTENT[footerInfoKey] || {
          category: 'Thông tin',
          title: footerInfoKey,
          summary: 'Khám phá đầy đủ tính năng tạo ảnh và video AI trên Audition AI.',
          bullets: [],
        };
        return (
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setFooterInfoKey(null)}
          >
            <div
              className="pv-modal-pop w-full max-w-lg rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-5 sm:p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--pv-border)] pb-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10.5px] font-bold mb-1.5">
                    {info.category}
                  </span>
                  <h3 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">{info.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFooterInfoKey(null)}
                  className="p-1.5 rounded-lg border border-[var(--pv-border)] text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                >
                  <PvIcon name="close" previewId="preview10" size={14} />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-[var(--pv-text)] leading-relaxed">{info.summary}</p>

              {info.bullets.length > 0 && (
                <ul className="space-y-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 text-xs text-[var(--pv-muted)]">
                  {info.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[var(--pv-accent)] shrink-0" />
                      <span className="leading-relaxed text-[var(--pv-text)]/90">{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFooterInfoKey(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--pv-border)] text-xs font-semibold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFooterInfoKey(null);
                    goStudio();
                  }}
                  className="tst-btn-cyan px-4 py-2 text-xs font-extrabold cursor-pointer"
                >
                  Truy cập Studio →
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
