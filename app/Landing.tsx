import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../preview/shared/PreviewInstance';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animatePageEntrance } from '../preview/shared/motionEngine';
import { getLandingMediaConfig } from '../services/economyService';
import { Preview10Logo } from './components/Preview10Logo';
import {
  DEFAULT_LANDING_MEDIA,
  LandingMediaConfig,
  normalizeLandingMediaConfig,
} from './landingMediaConfig';

const PARTNER_LOGOS = [
  { name: 'Midjourney', mark: 'M' },
  { name: 'Black Forest', mark: '▲' },
  { name: 'Google', mark: 'G' },
  { name: 'OpenAI', mark: '◎' },
  { name: 'Anthropic', mark: 'A\\' },
  { name: 'Kling', mark: '◈' },
  { name: 'ByteDance', mark: '|||' },
  { name: 'xAI', mark: 'X' },
  { name: 'Luma', mark: '◆' },
  { name: 'Minimax', mark: '≋' },
  { name: 'Runway', mark: 'R' },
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
    a: 'Chỉ cần tải lên 1 video chuyển động mẫu (3–30 giây) và 1 ảnh nhân vật Audition, AI sẽ đồng bộ vũ đạo, biểu cảm và chuyển động sang nhân vật của bạn.',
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
  const [spotlightPrompt, setSpotlightPrompt] = useState(
    'Chụp chân dung editorial ánh sáng cửa sổ tự nhiên, tông màu film điện ảnh, độ phân giải 4K...'
  );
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

  return (
    <div
      ref={rootRef}
      data-pv-mode={themeMode}
      className="pv-root pv-theme-10 min-h-screen w-full relative overflow-x-hidden pb-16 md:pb-0"
    >
      {/* ==================== DESKTOP HEADER (80px) ==================== */}
      <header className="hidden md:flex sticky top-0 z-40 h-20 w-full bg-[var(--pv-bg)]/85 backdrop-blur-xl border-b border-[var(--pv-border)]/70 px-6 xl:px-10 items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <Preview10Logo className="w-11 h-11 rounded-[14px] shadow-sm" />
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
            {isAuthenticated ? 'Truy cập Studio' : 'Truy cập app'}
          </button>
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
            onClick={() => toggleTheme(themeMode === 'light' ? 'dark' : 'light')}
            className="w-9 h-9 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-text)] flex items-center justify-center"
          >
            <PvIcon name={themeMode === 'light' ? 'moon' : 'sun'} previewId="preview10" size={15} />
          </button>
          <button type="button" onClick={goStudio} className="tst-btn-teal px-4 py-2 text-xs">
            {isAuthenticated ? 'Vào App' : 'Đăng nhập'}
          </button>
        </div>
      </header>

      <main className="w-full">
        {/* ==================== 1. DESKTOP HERO (Exact 7-Node Flow around Centered Copy + Partner Marquee) ==================== */}
        <section className="hidden md:flex relative min-h-[calc(100vh-80px)] w-full tst-bg-grid flex-col items-center justify-between pt-6 pb-5 overflow-hidden">
          <div className="tst-hero-glow absolute inset-0 pointer-events-none" />

          <div className="relative w-full max-w-[1320px] mx-auto px-6 flex-1 flex flex-col justify-center">
            {/* SVG Bezier Wires connecting all 7 nodes */}
            <svg
              viewBox="0 0 1320 620"
              className="absolute inset-0 w-full h-full pointer-events-none hidden lg:block"
              preserveAspectRatio="none"
            >
              <path d="M 190 120 C 260 120, 275 95, 345 95" className="tst-wire" />
              <path d="M 185 450 C 275 450, 310 185, 385 185" className="tst-wire" />
              <path d="M 480 95 C 535 95, 550 85, 600 85" className="tst-wire" />
              <path d="M 730 85 C 790 85, 815 110, 875 110" className="tst-wire" />
              <path d="M 1110 155 C 1065 155, 1045 140, 1005 140" className="tst-wire" />
              <path d="M 1005 180 C 1085 180, 1110 325, 1125 360" className="tst-wire" />
            </svg>

            {/* Top 5 Nodes Row */}
            <div className="relative z-10 w-full grid grid-cols-12 gap-3 items-start">
              {/* Node 1: Prompt */}
              <div className="col-span-2 pt-14">
                <div className="tst-card rounded-2xl p-2.5 space-y-1.5 -rotate-2">
                  <div className="flex items-center justify-between text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Prompt</span>
                    <span>text</span>
                  </div>
                  <div className="rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] px-2.5 py-2 text-[11px] text-[var(--pv-muted)]">
                    Create a girl model...
                  </div>
                </div>
              </div>

              {/* Node 2: Người mẫu */}
              <div className="col-span-2">
                <div className="tst-card rounded-2xl p-1.5 -rotate-1">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Nhân vật</span>
                    <span>Nano Banana</span>
                  </div>
                  <img
                    src={media.heroChar}
                    alt="Nhân vật"
                    className="w-full h-36 object-cover rounded-xl"
                  />
                </div>
              </div>

              {/* Node 3: Trang phục / Style */}
              <div className="col-span-3 flex justify-center">
                <div className="tst-card rounded-2xl p-1.5 w-44">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Ảnh 3D</span>
                    <span>GPT Image 2.6</span>
                  </div>
                  <img
                    src={media.heroTryon}
                    alt="Ảnh 3D"
                    className="w-full h-40 object-cover rounded-xl"
                  />
                </div>
              </div>

              {/* Node 4: Motion Control (Real Video) */}
              <div className="col-span-3 flex justify-center pt-2">
                <div className="tst-card rounded-2xl p-1.5 w-44 rotate-1">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Motion Control</span>
                    <span>Kling 3.0</span>
                  </div>
                  <video
                    src={media.heroMotionVideo}
                    poster={media.heroMotionPoster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-40 object-cover rounded-xl"
                  />
                </div>
              </div>

              {/* Node 5: Video tham chiếu (Real Video) */}
              <div className="col-span-2 pt-8">
                <div className="tst-card rounded-2xl p-1.5 rotate-2">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Video mẫu</span>
                    <span>Upload</span>
                  </div>
                  <video
                    src={media.heroInputVideo}
                    poster={media.heroInputVideoPoster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-32 object-cover rounded-xl"
                  />
                </div>
              </div>
            </div>

            {/* Middle Row: Node 6 (Bottom-Left) + Centered H1 & CTA + Node 7 (Bottom-Right) */}
            <div className="relative z-20 w-full grid grid-cols-12 gap-4 items-center -mt-4">
              {/* Node 6: Ảnh tham chiếu */}
              <div className="col-span-2 hidden lg:block">
                <div className="tst-card rounded-2xl p-1.5 -rotate-3">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Ảnh tham chiếu</span>
                    <span>Upload</span>
                  </div>
                  <img
                    src={media.heroProduct}
                    alt="Ảnh tham chiếu"
                    className="w-full h-40 object-cover rounded-xl"
                  />
                </div>
              </div>

              {/* Center Copy */}
              <div className="col-span-12 lg:col-span-8 text-center space-y-5 py-4">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full tst-card text-xs font-semibold text-[var(--pv-muted)]">
                  <span className="w-2 h-2 rounded-full bg-[var(--pv-accent)]" />
                  <span>Studio AI all in one · 36+ model AI</span>
                </div>

                <h1 className="pv-display text-[50px] lg:text-[64px] xl:text-[74px] font-extrabold leading-[1.03] tracking-[-0.03em] text-[var(--pv-text)]">
                  Tạo ảnh, video AI
                  <br />
                  <span className="italic pr-3 inline-block bg-gradient-to-r from-[#076f77] via-[#0ea5ad] to-[#22d3ee] bg-clip-text text-transparent">
                    chỉ cần Audition AI
                  </span>
                </h1>

                <p className="text-base text-[var(--pv-muted)] max-w-2xl mx-auto leading-relaxed">
                  Audition AI là nền tảng tạo ảnh 3D, video AI và Motion Control dành riêng cho cộng đồng Audition Việt Nam — tích hợp GPT Image 2.6, Nano Banana, Seedance 2.0, Kling và Grok trong một tài khoản.
                </p>

                <div className="flex items-center justify-center gap-3 pt-1">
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

              {/* Node 7: Tạo video Output (Real Video) */}
              <div className="col-span-2 hidden lg:block">
                <div className="tst-card rounded-2xl p-1.5 rotate-2">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Tạo video</span>
                    <span>Seedance 2.0</span>
                  </div>
                  <video
                    src={media.heroOutputVideo}
                    poster={media.heroOutputVideoPoster}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-44 object-cover rounded-xl"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Infinite Partner Marquee with SVG Marks */}
          <div className="relative z-10 w-full border-t border-[var(--pv-border)]/70 pt-4 mt-4 overflow-hidden">
            <div className="text-center text-[11px] font-bold tracking-[0.18em] text-[var(--pv-dim)] uppercase mb-3">
              TÍCH HỢP VỚI CÁC MODEL AI HÀNG ĐẦU
            </div>
            <div className="tst-marquee-track flex items-center gap-10 px-6">
              {[...PARTNER_LOGOS, ...PARTNER_LOGOS].map((logo, idx) => (
                <div key={`${logo.name}-${idx}`} className="flex items-center gap-2 text-[var(--pv-muted)] whitespace-nowrap opacity-85">
                  <span className="w-6 h-6 rounded-md bg-[var(--pv-surface)] border border-[var(--pv-border)] flex items-center justify-center text-[11px] font-extrabold text-[var(--pv-text)]">
                    {logo.mark}
                  </span>
                  <span className="pv-display text-sm font-extrabold">{logo.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 1B. MOBILE-FIRST HERO (390x844 — Exact tramsangtao.com mobile) ==================== */}
        <section className="md:hidden px-4 pt-4 pb-8 space-y-4 tst-bg-grid">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-accent-deep)]">
            Từ ảnh tới cinematic video
          </div>

          <div className="rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-[var(--pv-surface)] shadow-md">
            <video
              src={media.mobileBrandFilmVideo}
              poster={media.mobileBrandFilmPoster}
              autoPlay
              loop
              muted
              playsInline
              className="w-full aspect-video object-cover"
            />
          </div>

          <h1 className="pv-display text-[26px] font-extrabold leading-[1.12] text-[var(--pv-text)]">
            Tạo ảnh 3D & video Audition chỉ trong vài giây
          </h1>

          {/* Mode Toggle: Ảnh 3D | Video AI */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
            <button
              type="button"
              onClick={() => setMobileIndustry('fashion')}
              className={`py-2 rounded-full text-xs font-bold ${mobileIndustry === 'fashion' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'}`}
            >
              Ảnh 3D Audition
            </button>
            <button
              type="button"
              onClick={() => setMobileIndustry('beauty')}
              className={`py-2 rounded-full text-xs font-bold ${mobileIndustry === 'beauty' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'}`}
            >
              Video & Motion
            </button>
          </div>

          {/* 3-Step Pipeline Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="tst-card rounded-xl p-1.5 space-y-1 text-center">
              <img
                src={mobileIndustry === 'fashion' ? media.mobileFashionProduct : media.mobileBeautyProduct}
                alt="Ảnh gốc"
                className="w-full aspect-[3/4] object-cover rounded-lg"
              />
              <div className="text-[10px] font-bold text-[var(--pv-text)]">Ảnh gốc</div>
            </div>
            <div className="tst-card rounded-xl p-1.5 space-y-1 text-center">
              <img
                src={mobileIndustry === 'fashion' ? media.mobileFashionTryon : media.mobileBeautyTryon}
                alt="Ảnh 3D"
                className="w-full aspect-[3/4] object-cover rounded-lg"
              />
              <div className="text-[10px] font-bold text-[var(--pv-text)]">
                {mobileIndustry === 'fashion' ? 'Ảnh 3D' : 'Studio AI'}
              </div>
            </div>
            <div className="tst-card rounded-xl p-1.5 space-y-1 text-center">
              <video
                src={mobileIndustry === 'fashion' ? media.mobileFashionVideo : media.mobileBeautyVideo}
                poster={mobileIndustry === 'fashion' ? media.mobileFashionVideoPoster : media.mobileBeautyVideoPoster}
                autoPlay
                loop
                muted
                playsInline
                className="w-full aspect-[3/4] object-cover rounded-lg"
              />
              <div className="text-[10px] font-bold text-[var(--pv-text)]">Video</div>
            </div>
          </div>

          <button type="button" onClick={goStudio} className="tst-btn-teal w-full py-3.5 text-sm shadow-md">
            Tạo ảnh đầu tiên →
          </button>

          <div className="flex items-center justify-between text-[11px] text-[var(--pv-muted)] px-1">
            <span>✓ Trả bằng QR · Lỗi được hoàn credit</span>
            <a href="#pricing" className="font-bold text-[var(--pv-accent-deep)]">Xem bảng giá</a>
          </div>
        </section>

        {/* ==================== 2. SPOTLIGHT MODEL MỚI ==================== */}
        <section id="spotlight" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                <span>Vừa ra mắt · Google</span>
              </div>

              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold leading-[1.08] text-[var(--pv-text)]">
                Trải nghiệm model mới
                <br />
                <span className="text-[var(--pv-accent-deep)]">G Nano Banana 2.1</span>
              </h2>

              <p className="text-sm sm:text-base text-[var(--pv-muted)] max-w-xl">
                Thế hệ tạo ảnh mới nhất từ Google với ánh sáng tự nhiên, chi tiết chân thực và khả năng hiểu tiếng Việt xuất sắc.
              </p>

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
              <div className="tst-card rounded-3xl p-2 shadow-[0_20px_50px_rgba(34,211,238,0.22)]">
                <img
                  src={media.spotlightPortrait}
                  alt="Model AI mới"
                  className="w-full aspect-[9/16] object-cover rounded-2xl"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 3. DIVIDER "HOẶC" + AI APPS SHOWCASE (Before/After Split Marquee) ==================== */}
        <section id="apps" className="w-full py-14 sm:py-20 space-y-12 overflow-hidden">
          <div className="text-center px-4">
            <div className="pv-display italic font-extrabold text-6xl sm:text-8xl lg:text-[124px] leading-none bg-gradient-to-r from-[#076f77] via-[#0ea5ad] to-[#22d3ee] bg-clip-text text-transparent select-none">
              HOẶC
            </div>
          </div>

          <div className="max-w-6xl mx-auto px-4 relative text-center space-y-6">
            {/* 6 Floating Tilted Pills */}
            <div className="hidden lg:flex justify-between items-center pointer-events-none">
              <div className="flex gap-3">
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-6">Tạo Ảnh Đơn 3D</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-3 translate-y-4">Tạo Ảnh Đôi</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-3">Motion Control</span>
              </div>
              <div className="flex gap-3">
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-6">Tách Nền Ảnh</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-3 translate-y-4">Làm Nét 4K</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-3">Chỉnh Sửa Ảnh AI</span>
              </div>
            </div>

            <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
              Đậm chất Audition
              <br />
              <span className="text-[var(--pv-accent-deep)]">chọn chế độ - tạo ngay</span>
            </h2>
            <p className="text-sm text-[var(--pv-muted)] max-w-xl mx-auto">
              Đầy đủ công cụ tạo ảnh 3D đơn/đôi/nhóm, làm nét 4K, tách nền và tạo video chuyển động — chỉ cần tải ảnh nhân vật lên và nhận kết quả.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 max-w-3xl mx-auto pt-2">
              {[
                { num: '8+', label: 'CHẾ ĐỘ ẢNH 3D' },
                { num: '1.400+', label: 'VIDEO MẪU' },
                { num: '10+', label: 'MODEL ẢNH & VIDEO' },
                { num: '100%', label: 'HOÀN VC KHI LỖI' },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="pv-display text-3xl font-extrabold text-[var(--pv-accent-deep)]">{stat.num}</div>
                  <div className="text-[11px] font-bold tracking-wider text-[var(--pv-muted)] mt-1">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button type="button" onClick={goStudio} className="tst-btn-cyan px-6 py-3 text-sm">
                Khám phá Studio →
              </button>
              <button type="button" onClick={goStudio} className="px-6 py-3 rounded-full tst-card text-sm font-bold text-[var(--pv-text)]">
                Xem Kho Video Mẫu
              </button>
            </div>
          </div>

          <div className="w-full overflow-hidden py-2">
            <div className="tst-marquee-track flex items-stretch gap-4 px-4">
              {[...media.beforeAfter, ...media.beforeAfter].map((item, idx) => (
                <button
                  key={`${item.title}-${idx}`}
                  type="button"
                  onClick={goStudio}
                  className="tst-card rounded-2xl w-72 shrink-0 overflow-hidden text-left group"
                >
                  <div className="h-44 grid grid-cols-2 gap-0.5 bg-[var(--pv-border)] relative">
                    <div className="relative overflow-hidden">
                      <span className="absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded bg-black/65 text-white text-[9px] font-bold">
                        Before
                      </span>
                      {item.type === 'video' ? (
                        <video src={item.beforeVideo} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                      ) : (
                        <img src={item.before} alt={`${item.title} before`} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="relative overflow-hidden">
                      <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded bg-[#0ea5ad] text-white text-[9px] font-bold">
                        After
                      </span>
                      {item.type === 'image' ? (
                        <img src={item.after} alt={`${item.title} after`} className="w-full h-full object-cover" />
                      ) : (
                        <video src={item.afterVideo} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                      )}
                    </div>
                  </div>
                  <div className="p-3.5 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold text-[var(--pv-accent-deep)]">{item.tag}</div>
                      <div className="pv-display text-sm font-bold text-[var(--pv-text)]">{item.title}</div>
                    </div>
                    <span className="text-xs font-bold text-[var(--pv-muted)] group-hover:text-[var(--pv-accent-deep)]">→</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 4. VIDEO AI CINEMA (Real Video Player) ==================== */}
        <section id="video-ai" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto text-center space-y-8">
            <div className="space-y-3">
              <span className="inline-block px-3.5 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                Video AI · 20+ models
              </span>
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
                Từ ảnh tới cinematic video
              </h2>
            </div>

            <div className="tst-card rounded-3xl p-2 max-w-4xl mx-auto">
              <video
                src={media.videoStudioDemoVideo}
                poster={media.videoStudioDemoPoster}
                autoPlay
                loop
                muted
                playsInline
                controls
                className="w-full aspect-video object-cover rounded-2xl"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              {[
                { title: 'Text → Video / Image → Video', desc: 'Tạo video mượt mà từ kịch bản văn bản hoặc ảnh sản phẩm tĩnh.' },
                { title: '20+ model: Kling 3.0, Veo 3.1, Seedance 2.0', desc: 'Chuyển đổi linh hoạt giữa các engine video mạnh nhất hiện nay.' },
                { title: 'Chất lượng video lên tới 4K - có audio', desc: 'Hỗ trợ đồng bộ âm thanh và Motion Control giữ trọn chuyển động.' },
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

        {/* ==================== 5. PERSONA CASE STUDY (Center Product + 4 Orbiting Cards + 3 Personas) ==================== */}
        <section id="persona" className="w-full py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 8 Cols: Orbit Graphic */}
            <div className="lg:col-span-8 tst-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                  Phong cách #{activePersona + 1} · {activePersona === 0 ? 'Game thủ Audition' : activePersona === 1 ? 'Content Creator' : 'Designer & Cộng đồng'}
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
                  4K · Siêu nét
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center py-2">
                <div className="md:col-span-4 flex justify-center">
                  <div className="tst-card rounded-2xl p-2 w-44">
                    <img
                      src={media.personaMain}
                      alt="Ảnh gốc"
                      className="w-full aspect-square object-cover rounded-xl"
                    />
                    <div className="text-center text-[11px] font-bold text-[var(--pv-muted)] pt-1.5">Ảnh gốc</div>
                  </div>
                </div>
                <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {media.personaGallery.map((imgUrl, idx) => (
                    <div
                      key={`${imgUrl}-${idx}`}
                      className={`tst-card rounded-2xl p-1.5 ${idx % 2 === 0 ? '-rotate-2' : 'rotate-2'}`}
                    >
                      <img src={imgUrl} alt={`Biến thể ${idx + 1}`} className="w-full aspect-[3/4] object-cover rounded-xl" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)]">
                  1 ảnh nhân vật — Biến hóa vô hạn phong cách
                </h3>
                <div className="flex flex-wrap gap-2">
                  {['Ảnh Đơn 3D', 'Couple Mode', 'Nhóm 3–8 người', 'Motion Control'].map((tag) => (
                    <span key={tag} className="px-3 py-1 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-semibold text-[var(--pv-muted)]">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 4 Cols: 3 Persona Selector Cards */}
            <div className="lg:col-span-4 flex flex-col gap-3.5">
              {[
                {
                  badge: 'Game thủ Audition',
                  title: 'Tạo ảnh nhân vật 3D & Couple',
                  desc: 'Biến ảnh chụp nhân vật in-game thành poster 3D điện ảnh, ảnh đôi lãng mạn hoặc ảnh team cực chất.',
                },
                {
                  badge: 'Phổ biến nhất · Content Creator',
                  title: 'Sáng tạo video dance & trend',
                  desc: 'Dựng video chuyển động từ ảnh nhân vật với Seedance 2.0, Kling và Motion Control 2.6 / 3.0.',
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
                  className={`tst-card rounded-3xl p-5 text-left flex-1 space-y-1.5 transition-all ${
                    activePersona === idx ? 'border-2 border-[var(--pv-accent)]' : 'hover:border-[var(--pv-accent)]/60'
                  }`}
                >
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10px] font-bold">
                    {p.badge}
                  </span>
                  <div className="pv-display text-base font-extrabold text-[var(--pv-text)]">{p.title}</div>
                  <p className="text-xs text-[var(--pv-muted)] leading-relaxed">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 7. CHƯƠNG TRÌNH THƯỞNG VCOIN ==================== */}
        <section className="w-full py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div className="space-y-5">
              <span className="inline-block px-3.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                Điểm danh & Nhiệm vụ
              </span>
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold leading-tight text-[var(--pv-text)]">
                Nhận thưởng <span className="text-[var(--pv-accent-deep)]">Vcoin miễn phí</span> mỗi ngày
              </h2>
              <p className="text-sm sm:text-base text-[var(--pv-muted)]">
                Điểm danh hằng ngày, hoàn thành nhiệm vụ tạo ảnh/video theo chuỗi ngày và sử dụng giftcode ưu đãi để tích lũy Vcoin miễn phí.
              </p>
              <button type="button" onClick={goStudio} className="tst-btn-cyan px-7 py-3.5 text-sm">
                Nhận Vcoin ngay →
              </button>
            </div>
            <div className="tst-card rounded-3xl p-2">
              <img
                src={media.rewardsHero}
                alt="Chương trình thưởng"
                className="w-full aspect-video object-cover rounded-2xl"
              />
            </div>
          </div>
        </section>

        {/* ==================== 8. BẢNG GIÁ 3 CỘT ==================== */}
        <section id="pricing" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto space-y-8">
            <div className="text-center space-y-2">
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
                Bảng giá Vcoin minh bạch
              </h2>
              <p className="text-sm text-[var(--pv-muted)]">1 Vcoin = 1.000đ — Nạp tự động qua QR SePay 24/7, Vcoin không giới hạn thời hạn.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  name: 'Gói Starter',
                  price: '10.000đ',
                  popular: false,
                  perks: ['Nhận 10 Vcoin sử dụng ngay', 'Tạo ảnh 3D GPT Image 2.6 / Nano Banana', 'Đầy đủ công cụ làm nét 4K & tách nền', 'Thanh toán QR SePay 24/7'],
                  cta: 'Nạp gói Starter →',
                },
                {
                  name: 'Gói Pro',
                  price: '50.000đ',
                  popular: true,
                  perks: ['Nhận 50 Vcoin (không hết hạn)', 'Tạo ảnh 3D 4K & Video AI (Seedance / Kling / Grok)', 'Hỗ trợ Motion Control 2.6 / 3.0', 'Hoàn 100% Vcoin ngay nếu render lỗi'],
                  cta: 'Nạp gói Pro →',
                },
                {
                  name: 'Business / Enterprise',
                  price: '100.000đ – 500.000đ',
                  popular: false,
                  perks: ['Nhận 100 – 500 Vcoin cho nhu cầu lớn', 'Áp dụng mã giảm giá trực tiếp 10% – 20%', 'Lưu trữ ảnh/video kết quả 7 ngày trên R2', 'Hỗ trợ kỹ thuật trực tiếp 24/7'],
                  cta: 'Xem tất cả gói nạp →',
                },
              ].map((plan) => (
                <div
                  key={plan.name}
                  className={`tst-card rounded-3xl p-6 flex flex-col justify-between gap-6 relative ${
                    plan.popular ? 'border-2 border-[var(--pv-accent)]' : ''
                  }`}
                >
                  {plan.popular && (
                    <span className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-[var(--pv-accent)] text-[#03151c] text-[10px] font-extrabold uppercase">
                      PHỔ BIẾN NHẤT
                    </span>
                  )}
                  <div className="space-y-4">
                    <div>
                      <div className="text-sm font-bold text-[var(--pv-muted)]">{plan.name}</div>
                      <div className="pv-display text-3xl font-extrabold text-[var(--pv-text)] mt-1">{plan.price}</div>
                    </div>
                    <ul className="space-y-2 text-xs text-[var(--pv-muted)]">
                      {plan.perks.map((perk) => (
                        <li key={perk} className="flex items-center gap-2">
                          <span className="text-[var(--pv-accent-deep)] font-bold">✓</span>
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={goStudio}
                    className={plan.popular ? 'tst-btn-cyan w-full py-3 text-xs' : 'w-full py-3 rounded-full border border-[var(--pv-border-strong)] text-xs font-bold text-[var(--pv-text)]'}
                  >
                    {plan.cta}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 9. ABOUT & FAQ (8 QUESTIONS) ==================== */}
        <section id="about" className="w-full py-14 sm:py-16 px-4 sm:px-8 border-b border-[var(--pv-border)]">
          <div className="max-w-5xl mx-auto space-y-4">
            <h2 className="pv-display text-2xl sm:text-4xl font-extrabold text-[var(--pv-text)]">Về Audition AI</h2>
            <p className="text-sm sm:text-base text-[var(--pv-muted)] leading-relaxed">
              Audition AI được xây dựng và thiết kế bởi CodyCN dành riêng cho cộng đồng yêu thích phong cách Audition và sáng tạo 3D tại Việt Nam — tích hợp các model tạo ảnh, video AI hàng đầu trong một giao diện tiếng Việt trực quan, thanh toán QR nội địa nhanh chóng.
            </p>
          </div>
        </section>

        <section className="w-full py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-3xl mx-auto space-y-6">
            <h2 className="pv-display text-2xl sm:text-4xl font-extrabold text-center text-[var(--pv-text)]">
              Câu hỏi thường gặp
            </h2>
            <div className="space-y-3">
              {TST_FAQ.map((item, idx) => {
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

      {/* ==================== 10. 5-COLUMN FOOTER ==================== */}
      <footer className="w-full border-t border-[var(--pv-border)] bg-[var(--pv-surface)] py-12 px-6 sm:px-10">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="grid grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-8 text-xs">
            <div className="col-span-2 lg:col-span-1 space-y-3">
              <div className="flex items-center gap-2.5">
                <Preview10Logo className="w-8 h-8 rounded-lg" />
                <span className="pv-display text-base font-extrabold text-[var(--pv-text)]">Audition AI</span>
              </div>
              <p className="text-[var(--pv-muted)] leading-relaxed">
                Nền tảng tạo ảnh 3D & video AI phong cách Audition hàng đầu Việt Nam.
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
                        className="hover:text-[var(--pv-accent-deep)] transition-colors cursor-pointer text-left"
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
          <span>Menu</span>
        </button>
      </nav>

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
            summary: 'Chuyển đổi ảnh hoặc mô tả văn bản thành video chuyển động mượt mà với Seedance 2.0, Kling 2.6 / 3.0 Omni và Grok Imagine.',
            bullets: [
              'Hỗ trợ tạo video từ ảnh tham chiếu (Image-to-Video) và từ prompt.',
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
              'Hỗ trợ Motion 2.6 và Motion 3.0 độ mượt cao.',
              'Tự động kiểm tra và tối ưu thời lượng video mẫu.',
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
            summary: 'Tích lũy Vcoin thưởng thông qua điểm danh hằng ngày và chuỗi nhiệm vụ sáng tạo.',
            bullets: [
              'Điểm danh hằng ngày nhận ngay Vcoin miễn phí.',
              'Hoàn thành mốc chuỗi ngày liên tiếp để nhận phần thưởng lớn.',
              'Nhập giftcode sự kiện trực tiếp trong trang Tài khoản hoặc Nạp Vcoin.',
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
              'Cập nhật liên tục các phiên bản model mới (GPT Image 2.6, Seedance 2.0, Kling 3.0).',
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
