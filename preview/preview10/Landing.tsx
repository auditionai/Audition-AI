import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

const MODEL_LOGOS = [
  'GPT Image 2.6',
  'Nano Banana Pro',
  'Seedream 5 Pro',
  'Kling 3.0',
  'Seedance 2.0',
  'Grok Video',
  'Claude 4.6',
  'Black Forest FLUX',
  'Midjourney',
  'Runway',
];

const SHOWCASE_CARDS = [
  { tag: 'SQUAD 3–8 NV', title: 'Đội hình 3D đồng bộ', img: '/assets/audition-characters/desktop-hero-squad-v2.webp' },
  { tag: 'COUPLE MODE', title: 'Khung hình đôi chuẩn Audition', img: '/assets/audition-characters/desktop-hero-couple-v2.webp' },
  { tag: 'MOTION DANCE', title: 'Video vũ đạo 4K có âm thanh', img: '/assets/audition-characters/desktop-hero-crew.webp' },
  { tag: 'PRO EDITOR', title: 'Tách nền & Làm nét 4K', img: '/assets/audition-characters/auth-login-dark.webp' },
];

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pv10_theme_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [spotlightPrompt, setSpotlightPrompt] = useState(
    'Nhân vật Audition 3D đứng dưới ánh đèn sân khấu neon xanh cyan, trang phục lấp lánh, chuẩn 4K...'
  );
  const [mobileTab, setMobileTab] = useState<'image' | 'video'>('image');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);

  const toggleTheme = (next: 'light' | 'dark') => {
    setThemeMode(next);
    try {
      localStorage.setItem('pv10_theme_mode', next);
    } catch {
      // ignore
    }
  };

  const goStudio = () => (isAuthenticated ? onEnterStudio() : onLogin('login'));

  return (
    <div
      ref={rootRef}
      data-pv-mode={themeMode}
      className="pv-root pv-theme-10 min-h-screen w-full relative overflow-x-hidden pb-16 md:pb-0"
    >
      {/* ==================== DESKTOP HEADER (80px) ==================== */}
      <header className="hidden md:flex sticky top-0 z-40 h-20 w-full bg-[var(--pv-bg)]/85 backdrop-blur-xl border-b border-[var(--pv-border)]/70 px-6 xl:px-10 items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <span className="w-11 h-11 rounded-[14px] bg-[#0f1318] text-[#22d3ee] font-extrabold text-lg flex items-center justify-center pv-display shadow-md">
            A
          </span>
          <span className="pv-display text-lg font-extrabold text-[var(--pv-text)]">Audition AI</span>
        </div>

        <nav className="flex items-center gap-1 text-sm font-semibold text-[var(--pv-muted)]">
          <a href="#apps" className="px-3.5 py-2 rounded-full hover:bg-[var(--pv-surface)] hover:text-[var(--pv-text)] transition-colors">
            AI Apps
          </a>
          <a href="#spotlight" className="px-3.5 py-2 rounded-full hover:bg-[var(--pv-surface)] hover:text-[var(--pv-text)] transition-colors">
            Tạo ảnh
          </a>
          <a href="#video-ai" className="px-3.5 py-2 rounded-full hover:bg-[var(--pv-surface)] hover:text-[var(--pv-text)] transition-colors">
            Tạo video
          </a>
          <a href="#persona" className="px-3.5 py-2 rounded-full hover:bg-[var(--pv-surface)] hover:text-[var(--pv-text)] transition-colors">
            Workflow
          </a>
          <a href="#pricing" className="px-3.5 py-2 rounded-full hover:bg-[var(--pv-surface)] hover:text-[var(--pv-text)] transition-colors">
            Bảng giá
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => toggleTheme(themeMode === 'light' ? 'dark' : 'light')}
            title="Chuyển Sáng / Tối"
            className="w-10 h-10 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] text-[var(--pv-text)] flex items-center justify-center hover:border-[var(--pv-accent)]"
          >
            <PvIcon name={themeMode === 'light' ? 'moon' : 'sun'} previewId="preview10" size={16} />
          </button>

          {!isAuthenticated && (
            <button type="button" onClick={() => onLogin('login')} className="text-sm font-bold text-[var(--pv-text)] hover:text-[var(--pv-accent-deep)] px-2">
              Đăng nhập
            </button>
          )}
          <button type="button" onClick={goStudio} className="tst-btn-cyan px-5 py-2.5 text-sm">
            {isAuthenticated ? 'Mở Studio OS' : 'Truy cập app'}
          </button>
        </div>
      </header>

      {/* ==================== MOBILE STICKY HEADER (65px) ==================== */}
      <header className="md:hidden sticky top-0 z-40 h-[65px] w-full bg-[var(--pv-surface)]/95 backdrop-blur-md border-b border-[var(--pv-border)] px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#0f1318] text-[#22d3ee] font-extrabold text-sm flex items-center justify-center pv-display">
            A
          </span>
          <span className="pv-display text-base font-extrabold text-[var(--pv-text)]">Audition AI</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleTheme(themeMode === 'light' ? 'dark' : 'light')}
            className="w-9 h-9 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-text)] flex items-center justify-center"
          >
            <PvIcon name={themeMode === 'light' ? 'moon' : 'sun'} previewId="preview10" size={15} />
          </button>
          <button type="button" onClick={goStudio} className="tst-btn-teal px-4 py-2 text-xs">
            {isAuthenticated ? 'Vào Studio' : 'Đăng nhập'}
          </button>
        </div>
      </header>

      <main className="w-full">
        {/* ==================== 1. DESKTOP HERO (SVG Bezier Pipeline + Centered H1 + Model Marquee) ==================== */}
        <section className="hidden md:flex relative min-h-[calc(100vh-80px)] w-full tst-bg-grid flex-col items-center justify-between pt-10 pb-6 overflow-hidden">
          <div className="tst-hero-glow absolute inset-0 pointer-events-none" />

          {/* Floating React-Flow-style Node Graph Canvas */}
          <div className="relative w-full max-w-[1280px] mx-auto px-6 flex-1 flex flex-col items-center justify-center">
            {/* SVG Bezier Wires behind Nodes */}
            <svg
              viewBox="0 0 1280 540"
              className="absolute inset-0 w-full h-full pointer-events-none hidden lg:block"
              preserveAspectRatio="none"
            >
              <path d="M 155 125 C 245 125, 250 110, 320 110" className="tst-wire" />
              <path d="M 165 385 C 250 385, 290 155, 360 155" className="tst-wire" />
              <path d="M 455 110 C 520 110, 540 100, 600 100" className="tst-wire" />
              <path d="M 730 100 C 790 100, 815 118, 880 118" className="tst-wire" />
              <path d="M 1015 135 C 1070 135, 1085 330, 1070 360" className="tst-wire" />
              <path d="M 1110 155 C 1075 155, 1040 155, 1000 155" className="tst-wire" />
            </svg>

            {/* Top Floating Flow Cards */}
            <div className="relative z-10 w-full grid grid-cols-12 gap-4 items-start mb-6">
              <div className="col-span-2 pt-10">
                <div className="tst-card rounded-2xl p-2.5 space-y-1.5 -rotate-2">
                  <div className="flex items-center justify-between text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold">Prompt</span>
                    <span>text</span>
                  </div>
                  <div className="rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] px-2.5 py-2 text-[11px] text-[var(--pv-muted)]">
                    Nhân vật Audition 3D...
                  </div>
                </div>
              </div>

              <div className="col-span-2">
                <div className="tst-card rounded-2xl p-1.5 -rotate-1">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Nhân vật</span>
                    <span>GPT 2.6</span>
                  </div>
                  <img
                    src="/assets/audition-characters/desktop-hero-couple-v2.webp"
                    alt="Nhân vật"
                    className="w-full h-36 object-cover rounded-xl"
                  />
                </div>
              </div>

              <div className="col-span-3 flex justify-center">
                <div className="tst-card rounded-2xl p-1.5 w-44">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Squad 8</span>
                    <span>4K UHD</span>
                  </div>
                  <img
                    src="/assets/audition-characters/desktop-hero-squad-v2.webp"
                    alt="Squad"
                    className="w-full h-40 object-cover rounded-xl"
                  />
                </div>
              </div>

              <div className="col-span-3 flex justify-center pt-3">
                <div className="tst-card rounded-2xl p-1.5 w-44 rotate-1">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Motion Control</span>
                    <span>Kling 3.0</span>
                  </div>
                  <img
                    src="/assets/audition-characters/desktop-hero-crew.webp"
                    alt="Motion Control"
                    className="w-full h-40 object-cover rounded-xl"
                  />
                </div>
              </div>

              <div className="col-span-2 pt-8">
                <div className="tst-card rounded-2xl p-1.5 rotate-2">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Video mẫu</span>
                    <span>Upload</span>
                  </div>
                  <img
                    src="/assets/audition-characters/auth-login-dark.webp"
                    alt="Video mẫu"
                    className="w-full h-32 object-cover rounded-xl"
                  />
                </div>
              </div>
            </div>

            {/* Center Editorial Headline */}
            <div className="relative z-20 text-center max-w-4xl mx-auto space-y-5 py-4">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full tst-card text-xs font-semibold text-[var(--pv-muted)]">
                <span className="w-2 h-2 rounded-full bg-[var(--pv-accent)]" />
                <span>Studio AI all in one · 14+ công cụ Audition 4K</span>
              </div>

              <h1 className="pv-display text-[52px] lg:text-[68px] xl:text-[76px] font-extrabold leading-[1.03] tracking-[-0.03em] text-[var(--pv-text)]">
                Tạo ảnh, video AI
                <br />
                <span className="italic pr-3 inline-block bg-gradient-to-r from-[#076f77] via-[#0ea5ad] to-[#22d3ee] bg-clip-text text-transparent">
                  chỉ cần Audition AI
                </span>
              </h1>

              <p className="text-base text-[var(--pv-muted)] max-w-2xl mx-auto leading-relaxed">
                Nền tảng AI tạo ảnh 3D và video Audition all-in-one — GPT Image 2.6, Kling, Seedance, Grok và Claude 4.6 trong một tài khoản duy nhất.
              </p>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button type="button" onClick={goStudio} className="tst-btn-cyan px-7 py-3.5 text-sm shadow-lg">
                  Trải nghiệm ngay →
                </button>
                <a
                  href="#video-ai"
                  className="px-6 py-3.5 rounded-full tst-card text-sm font-bold text-[var(--pv-text)] hover:border-[var(--pv-accent)] flex items-center gap-2"
                >
                  <PvIcon name="play" previewId="preview10" size={14} />
                  <span>Xem Demo</span>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Infinite Model Marquee */}
          <div className="relative z-10 w-full border-t border-[var(--pv-border)]/70 pt-5 mt-6 overflow-hidden">
            <div className="text-center text-[11px] font-bold tracking-[0.18em] text-[var(--pv-dim)] uppercase mb-3">
              TÍCH HỢP VỚI CÁC MODEL AI HÀNG ĐẦU
            </div>
            <div className="tst-marquee-track flex items-center gap-12 px-6">
              {[...MODEL_LOGOS, ...MODEL_LOGOS].map((logo, idx) => (
                <span key={`${logo}-${idx}`} className="pv-display text-sm font-extrabold text-[var(--pv-muted)] whitespace-nowrap opacity-80">
                  {logo}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 1B. MOBILE-FIRST HERO (390x844 — matching tramsangtao.com mobile) ==================== */}
        <section className="md:hidden px-4 pt-4 pb-8 space-y-5 tst-bg-grid">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-accent-deep)]">
            Từ ảnh tới cinematic video
          </div>

          <div className="rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-[var(--pv-surface)] shadow-md">
            <img
              src={mobileTab === 'image' ? '/assets/audition-characters/desktop-hero-squad-v2.webp' : '/assets/audition-characters/desktop-hero-crew.webp'}
              alt="Audition AI Demo"
              className="w-full aspect-video object-cover"
            />
          </div>

          <h1 className="pv-display text-[26px] font-extrabold leading-[1.15] text-[var(--pv-text)]">
            Có ảnh nhân vật là có ảnh &amp; video Audition 4K
          </h1>

          {/* 2 Mode Switch Pills */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
            <button
              type="button"
              onClick={() => setMobileTab('image')}
              className={`py-2 rounded-full text-xs font-bold ${mobileTab === 'image' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'}`}
            >
              Tạo Ảnh 3D
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('video')}
              className={`py-2 rounded-full text-xs font-bold ${mobileTab === 'video' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'}`}
            >
              Video &amp; Dance
            </button>
          </div>

          {/* 3-Step Pipeline Cards */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { step: '1. Ảnh gốc', img: '/assets/audition-characters/desktop-hero-couple-v2.webp' },
              { step: '2. Dựng 3D', img: '/assets/audition-characters/desktop-hero-squad-v2.webp' },
              { step: '3. Video 4K', img: '/assets/audition-characters/desktop-hero-crew.webp' },
            ].map((item) => (
              <div key={item.step} className="tst-card rounded-xl p-1.5 space-y-1 text-center">
                <img src={item.img} alt={item.step} className="w-full aspect-[3/4] object-cover rounded-lg" />
                <div className="text-[10px] font-bold text-[var(--pv-text)]">{item.step}</div>
              </div>
            ))}
          </div>

          <button type="button" onClick={goStudio} className="tst-btn-teal w-full py-3.5 text-sm shadow-md">
            Tạo ảnh đầu tiên →
          </button>
        </section>

        {/* ==================== 2. SPOTLIGHT MODEL MỚI ==================== */}
        <section id="spotlight" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                <span>Vừa ra mắt · GPT Image 2.6 &amp; Kling 3.0</span>
              </div>

              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold leading-[1.08] text-[var(--pv-text)]">
                Trải nghiệm model mới
                <br />
                <span className="text-[var(--pv-accent-deep)]">GPT Image 2.6 Flare</span>
              </h2>

              <p className="text-sm sm:text-base text-[var(--pv-muted)] max-w-xl">
                Giữ chuẩn khuôn mặt nhân vật Audition, ánh sáng sân khấu điện ảnh và xuất trực tiếp tới 4K UHD chỉ với 1 câu mô tả.
              </p>

              {/* Interactive Prompt Box */}
              <div className="tst-card rounded-2xl p-4 space-y-3 max-w-2xl">
                <div className="text-xs font-bold text-[var(--pv-muted)]">Mô tả ý tưởng của bạn</div>
                <textarea
                  value={spotlightPrompt}
                  onChange={(e) => setSpotlightPrompt(e.target.value)}
                  rows={2}
                  className="w-full bg-[var(--pv-panel)] border border-[var(--pv-border)] rounded-xl p-3 text-sm text-[var(--pv-text)] outline-none resize-none"
                />
                <div className="flex justify-end">
                  <button type="button" onClick={goStudio} className="tst-btn-cyan px-6 py-2.5 text-xs">
                    Tạo ngay →
                  </button>
                </div>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[320px]">
              <div className="tst-card rounded-3xl p-2 shadow-[0_20px_50px_rgba(34,211,238,0.2)]">
                <img
                  src="/assets/audition-characters/desktop-hero-couple-v2.webp"
                  alt="Spotlight 9:16"
                  className="w-full aspect-[9/16] object-cover rounded-2xl"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 3. DIVIDER "HOẶC" + AI APPS SHOWCASE ==================== */}
        <section id="apps" className="w-full py-14 sm:py-20 space-y-12 overflow-hidden">
          <div className="text-center px-4">
            <div className="pv-display italic font-extrabold text-6xl sm:text-8xl lg:text-[116px] leading-none bg-gradient-to-r from-[#076f77] via-[#0ea5ad] to-[#22d3ee] bg-clip-text text-transparent select-none">
              HOẶC
            </div>
          </div>

          <div className="max-w-6xl mx-auto px-4 relative text-center space-y-6">
            {/* Floating Tilted Pills (Desktop) */}
            <div className="hidden lg:flex justify-between items-center pointer-events-none mb-[-20px]">
              <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-6">Xóa Nền Ảnh</span>
              <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-6">Tạo Video Dance</span>
            </div>

            <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
              Không cần prompt
              <br />
              <span className="text-[var(--pv-accent-deep)]">chọn app - tạo ngay</span>
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto pt-2">
              {[
                { num: `${features.length}+`, label: 'AI STUDIO APPS' },
                { num: '15.000+', label: 'PROMPT MẪU' },
                { num: '4K UHD', label: 'CHẤT LƯỢNG RENDER' },
                { num: '24/7', label: 'SEPAY AUTO QR' },
              ].map((stat) => (
                <div key={stat.label} className="tst-card rounded-2xl p-4">
                  <div className="pv-display text-2xl font-extrabold text-[var(--pv-accent-deep)]">{stat.num}</div>
                  <div className="text-[10px] font-bold tracking-wider text-[var(--pv-muted)] mt-1">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button type="button" onClick={goStudio} className="tst-btn-cyan px-6 py-3 text-sm">
                Xem tất cả {features.length} apps →
              </button>
              <button type="button" onClick={goStudio} className="px-6 py-3 rounded-full tst-card text-sm font-bold text-[var(--pv-text)]">
                Khám phá Kho Prompt
              </button>
            </div>
          </div>

          {/* Horizontal Showcase Marquee */}
          <div className="w-full overflow-hidden py-2">
            <div className="tst-marquee-track flex items-stretch gap-4 px-4">
              {[...SHOWCASE_CARDS, ...showcase.slice(0, 4).map((s) => ({ tag: 'CỘNG ĐỒNG', title: s.author, img: s.url })), ...SHOWCASE_CARDS].map(
                (card, idx) => (
                  <button
                    key={`${card.title}-${idx}`}
                    type="button"
                    onClick={goStudio}
                    className="tst-card rounded-2xl w-64 shrink-0 overflow-hidden text-left group"
                  >
                    <div className="h-44 overflow-hidden">
                      <img src={card.img} alt={card.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    </div>
                    <div className="p-3.5">
                      <div className="text-[10px] font-bold text-[var(--pv-accent-deep)]">{card.tag}</div>
                      <div className="pv-display text-sm font-bold text-[var(--pv-text)] truncate">{card.title}</div>
                    </div>
                  </button>
                )
              )}
            </div>
          </div>
        </section>

        {/* ==================== 4. VIDEO AI CINEMA ==================== */}
        <section id="video-ai" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto text-center space-y-8">
            <div className="space-y-3">
              <span className="inline-block px-3.5 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                Video AI · Motion Control 3.0
              </span>
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
                Từ ảnh tới cinematic video
              </h2>
            </div>

            <div className="tst-card rounded-3xl p-2 max-w-4xl mx-auto">
              <img
                src="/assets/audition-characters/desktop-hero-crew.webp"
                alt="Video AI Stage"
                className="w-full aspect-video object-cover rounded-2xl"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              {[
                { title: 'Text → Video / Image → Video', desc: 'Tạo chuyển động nhân vật Audition mượt mà từ 1 tấm ảnh keyframe.' },
                { title: 'Grok · Seedance · Kling · Claude', desc: 'Đạo diễn Claude 4.6 tự viết kịch bản chuyển động chuyên nghiệp.' },
                { title: 'Chất lượng lên tới 4K · Có Audio', desc: 'Copy vũ đạo từ video mẫu TikTok với Motion Control 3.0.' },
              ].map((item) => (
                <div key={item.title} className="tst-card rounded-2xl p-5 space-y-1.5">
                  <div className="w-8 h-8 rounded-xl bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center mb-2">
                    <PvIcon name="video" previewId="preview10" size={16} />
                  </div>
                  <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">{item.title}</div>
                  <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 5. PERSONA BENTO (8/4 COLS) ==================== */}
        <section id="persona" className="w-full py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 tst-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-2">
                <span className="px-3 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                  Persona #1 · Audition Creator
                </span>
                <h3 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)]">
                  1 ảnh nhân vật — 100 biến thể ảnh &amp; video
                </h3>
                <p className="text-sm text-[var(--pv-muted)]">
                  Giữ nguyên nét mặt, bộ đồ Audition và biến hóa qua hàng chục bối cảnh sân khấu, couple, squad 8 người.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <img src="/assets/audition-characters/desktop-hero-couple-v2.webp" alt="Couple" className="rounded-2xl aspect-[3/4] object-cover -rotate-2 border border-[var(--pv-border)]" />
                <img src="/assets/audition-characters/desktop-hero-squad-v2.webp" alt="Squad" className="rounded-2xl aspect-[3/4] object-cover border-2 border-[var(--pv-accent)] shadow-lg" />
                <img src="/assets/audition-characters/desktop-hero-crew.webp" alt="Dance" className="rounded-2xl aspect-[3/4] object-cover rotate-2 border border-[var(--pv-border)]" />
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-5">
              <div className="tst-card rounded-3xl p-6 flex-1 space-y-2">
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">Phổ biến nhất</span>
                <h3 className="pv-display text-xl font-extrabold text-[var(--pv-text)]">Couple &amp; Fam Audition</h3>
                <p className="text-xs text-[var(--pv-muted)] leading-relaxed">
                  Ghép đôi chuẩn dáng hoặc dựng đội hình Fam tới 8 nhân vật đồng bộ ánh sáng.
                </p>
              </div>
              <div className="tst-card rounded-3xl p-6 flex-1 space-y-2">
                <span className="px-2.5 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[11px] font-bold">Dịch vụ VIP</span>
                <h3 className="pv-display text-xl font-extrabold text-[var(--pv-text)]">Đặt Làm Video Dance</h3>
                <p className="text-xs text-[var(--pv-muted)] leading-relaxed">
                  Gửi ảnh nhân vật &amp; link nhạc TikTok, nhận video 4K hoàn chỉnh trong 24h.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 6. BẢNG GIÁ 3 CỘT ==================== */}
        <section id="pricing" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto space-y-8">
            <div className="text-center space-y-2">
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">Bảng giá Vcoin minh bạch</h2>
              <p className="text-sm text-[var(--pv-muted)]">
                Nạp tự động qua SePay QR 24/7 — chỉ từ 5 Vcoin mỗi lượt tạo ảnh 4K.
                {activePromo && <strong className="text-[var(--pv-accent-deep)] ml-1">(Đang tặng +{activePromo.bonusPercent}% Vcoin!)</strong>}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Starter */}
              <div className="tst-card rounded-3xl p-6 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-sm font-bold text-[var(--pv-muted)]">Khởi đầu</div>
                  <div className="pv-display text-3xl font-extrabold text-[var(--pv-text)]">
                    {packages[0] ? `${Number(packages[0].price).toLocaleString('vi-VN')}đ` : '10.000đ'}
                  </div>
                  <p className="text-xs text-[var(--pv-muted)]">Điểm danh nhận Vcoin miễn phí mỗi ngày, trải nghiệm đầy đủ công cụ.</p>
                </div>
                <button type="button" onClick={goStudio} className="w-full py-3 rounded-full border border-[var(--pv-border-strong)] text-xs font-bold text-[var(--pv-text)] hover:border-[var(--pv-accent)]">
                  Bắt đầu ngay →
                </button>
              </div>

              {/* Popular */}
              <div className="tst-card rounded-3xl p-6 border-2 border-[var(--pv-accent)] flex flex-col justify-between gap-6 relative">
                <span className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-[var(--pv-accent)] text-[#03151c] text-[10px] font-extrabold uppercase">
                  Phổ biến nhất
                </span>
                <div className="space-y-3">
                  <div className="text-sm font-bold text-[var(--pv-accent-deep)]">Gói Vcoin Creator</div>
                  <div className="pv-display text-3xl font-extrabold text-[var(--pv-text)]">
                    {packages[2] ? `${Number(packages[2].price).toLocaleString('vi-VN')}đ` : '100.000đ'}
                  </div>
                  <p className="text-xs text-[var(--pv-muted)]">Dùng cho tất cả 14+ công cụ Ảnh 3D, Video AI, Motion Control và Đạo diễn Claude.</p>
                </div>
                <button type="button" onClick={goStudio} className="tst-btn-cyan w-full py-3 text-xs">
                  Xem các gói Vcoin →
                </button>
              </div>

              {/* Pro */}
              <div className="tst-card rounded-3xl p-6 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-sm font-bold text-[var(--pv-muted)]">Fam &amp; Studio VIP</div>
                  <div className="pv-display text-3xl font-extrabold text-[var(--pv-text)]">
                    {packages[packages.length - 1] ? `${Number(packages[packages.length - 1].price).toLocaleString('vi-VN')}đ` : '500.000đ'}
                  </div>
                  <p className="text-xs text-[var(--pv-muted)]">Ưu tiên hàng đợi tốc độ cao, xuất Squad 8 người và Video 4K không giới hạn.</p>
                </div>
                <button type="button" onClick={goStudio} className="tst-btn-teal w-full py-3 text-xs">
                  Nạp gói VIP →
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 7. FAQ ACCORDION ==================== */}
        <section className="w-full py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-3xl mx-auto space-y-6">
            <h2 className="pv-display text-2xl sm:text-4xl font-extrabold text-center text-[var(--pv-text)]">
              Câu hỏi thường gặp
            </h2>
            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="tst-card rounded-2xl px-5 py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full text-left font-bold text-sm text-[var(--pv-text)] flex items-center justify-between gap-3"
                    >
                      <span>{item.q}</span>
                      <span className="pv-mono text-[var(--pv-accent-deep)]">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && <p className="text-xs sm:text-sm text-[var(--pv-muted)] pt-2.5 leading-relaxed">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* ==================== FOOTER ==================== */}
      <footer className="w-full border-t border-[var(--pv-border)] bg-[var(--pv-surface)] py-8 px-6 sm:px-10">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--pv-muted)]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#0f1318] text-[#22d3ee] font-extrabold text-xs flex items-center justify-center pv-display">
              A
            </span>
            <span className="font-bold text-[var(--pv-text)]">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex p-0.5 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)]">
              <button
                type="button"
                onClick={() => toggleTheme('light')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold ${themeMode === 'light' ? 'bg-white text-[#263043] shadow-sm' : ''}`}
              >
                Sáng
              </button>
              <button
                type="button"
                onClick={() => toggleTheme('dark')}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold ${themeMode === 'dark' ? 'bg-[#0f1318] text-[#22d3ee]' : ''}`}
              >
                Tối
              </button>
            </div>
            <span className="pv-mono">SEPAY QR 24/7</span>
          </div>
        </div>
      </footer>

      {/* ==================== MOBILE LANDING BOTTOM TAB BAR ==================== */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[61px] bg-[var(--pv-surface)] border-t border-[var(--pv-border)] px-2 grid grid-cols-5 items-center">
        <a href="#" className="flex flex-col items-center gap-0.5 text-[10px] font-bold text-[var(--pv-accent-deep)]">
          <PvIcon name="home" previewId="preview10" size={18} />
          <span>Trang chủ</span>
        </a>
        <button type="button" onClick={goStudio} className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-[var(--pv-muted)]">
          <PvIcon name="image" previewId="preview10" size={18} />
          <span>Ảnh</span>
        </button>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={goStudio}
            className="w-11 h-11 rounded-full bg-[var(--pv-accent-soft)] border border-[var(--pv-accent)]/45 text-[var(--pv-accent-deep)] flex items-center justify-center shadow-md -mt-2"
          >
            <PvIcon name="plus" previewId="preview10" size={22} />
          </button>
        </div>
        <button type="button" onClick={goStudio} className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-[var(--pv-muted)]">
          <PvIcon name="video" previewId="preview10" size={18} />
          <span>Video</span>
        </button>
        <button type="button" onClick={() => onLogin('login')} className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-[var(--pv-muted)]">
          <PvIcon name="user" previewId="preview10" size={18} />
          <span>Tài khoản</span>
        </button>
      </nav>
    </div>
  );
};
