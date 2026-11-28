import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { animatePageEntrance } from '../shared/motionEngine';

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

const BEFORE_AFTER_APPS = [
  {
    title: 'Xóa Vật Thể',
    tag: 'AI Tool',
    type: 'image' as const,
    before: 'https://cdn.tramsangtao.com/tools/covers/xoa-vat-the-before.png?v=1775206619',
    after: 'https://cdn.tramsangtao.com/tools/covers/xoa-vat-the-after.png?v=1775206619',
  },
  {
    title: 'Ảnh Sản Phẩm AI',
    tag: 'AI Tool',
    type: 'image' as const,
    before: 'https://cdn.tramsangtao.com/tools/covers/tao-anh-san-pham-before.png?v=1775206619',
    after: 'https://cdn.tramsangtao.com/tools/covers/tao-anh-san-pham-after.png?v=1775206619',
  },
  {
    title: 'AI Clone Video',
    tag: 'Video AI',
    type: 'video' as const,
    beforeVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-clone-video-aff-before.mp4#t=0.1',
    afterVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-clone-video-aff-after.mp4#t=0.1',
  },
  {
    title: 'Tạo Nền Sản Phẩm',
    tag: 'AI Tool',
    type: 'image' as const,
    before: 'https://cdn.tramsangtao.com/tools/covers/tao-nen-san-pham-before.png?v=1775206619',
    after: 'https://cdn.tramsangtao.com/tools/covers/tao-nen-san-pham-after.png?v=1775206619',
  },
  {
    title: 'AI Animal Dancing',
    tag: 'Trending',
    type: 'video' as const,
    beforeVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-animal-dancing-before.mp4#t=0.1',
    afterVideo: 'https://cdn.tramsangtao.com/tools/covers/ai-animal-dancing-after.mp4#t=0.1',
  },
  {
    title: 'Ảnh Thẻ AI',
    tag: 'AI Tool',
    type: 'image' as const,
    before: 'https://cdn.tramsangtao.com/tools/covers/anh-the-ai-before.png?v=1775206619',
    after: 'https://cdn.tramsangtao.com/tools/covers/anh-the-ai-after.png?v=1775206619',
  },
  {
    title: 'Nâng Cấp Ảnh 4K',
    tag: 'Upscale',
    type: 'image' as const,
    before: 'https://cdn.tramsangtao.com/tools/covers/nang-cap-anh-4k-before.png?v=1775206619',
    after: 'https://cdn.tramsangtao.com/tools/covers/nang-cap-anh-4k-after.png?v=1775206619',
  },
  {
    title: 'Video Sản Phẩm',
    tag: 'Video AI',
    type: 'video-after' as const,
    before: 'https://cdn.tramsangtao.com/tools/covers/tao-video-san-pham-before.png',
    afterVideo: 'https://cdn.tramsangtao.com/tools/covers/tao-video-san-pham-after-v3.mp4#t=0.1',
  },
];

const TST_FAQ = [
  {
    q: 'Trạm Sáng Tạo hỗ trợ những model AI nào?',
    a: 'Nền tảng tích hợp hơn 50+ model tạo ảnh và video hàng đầu như Nano Banana 2.1, Seedream 4.5/5 Pro, GPT Image 2.6, FLUX, Midjourney, Kling 3.0, Seedance 2.0, Veo 3.1 và Motion Control trong cùng một tài khoản.',
  },
  {
    q: 'Tôi có cần biết viết prompt tiếng Anh phức tạp không?',
    a: 'Không. Bạn có thể gõ tiếng Việt tự nhiên, sử dụng Kho 15.000+ Prompt Mẫu có sẵn, hoặc chọn trực tiếp hơn 36+ AI Apps dựng sẵn quy trình chỉ với 1 click.',
  },
  {
    q: 'Credits là gì và thanh toán như thế nào?',
    a: 'Credits là đơn vị dùng chung cho mọi model ảnh và video. Bạn có thể thanh toán tự động 24/7 qua QR ngân hàng, và được hoàn lại credit nếu lượt tạo gặp lỗi hệ thống.',
  },
  {
    q: 'Ảnh và video tạo ra có bản quyền thương mại không?',
    a: 'Có. Toàn bộ ảnh và video bạn tạo ra từ các gói trả phí đều thuộc quyền sở hữu của bạn và được phép sử dụng cho quảng cáo, TikTok Shop, Shopee Affiliate.',
  },
  {
    q: 'Tính năng Motion Control hoạt động như thế nào?',
    a: 'Chỉ cần tải lên 1 video chuyển động mẫu (3–30 giây) và 1 ảnh nhân vật/người mẫu, AI sẽ chuyển toàn bộ vũ đạo, biểu cảm và góc máy sang nhân vật của bạn.',
  },
  {
    q: 'Workflow Builder dành cho ai?',
    a: 'Dành cho team sáng tạo, seller và affiliate cần tự động hóa hàng loạt: nối nhiều node Prompt -> Ảnh -> Try-on -> Video 4K và chạy fan-out chỉ với 1 lần kích hoạt.',
  },
  {
    q: 'Tôi có thể dùng thử miễn phí trước khi nạp không?',
    a: 'Có. Tài khoản mới nhận ngay credits miễn phí trải nghiệm và có thể tham gia chương trình thưởng để nhận thêm tới 250.000 credits.',
  },
  {
    q: 'Có hỗ trợ API và MCP cho lập trình viên không?',
    a: 'Có. Gói Credits và Unlimited hỗ trợ API Access và kết nối MCP chuẩn để tích hợp trực tiếp vào hệ thống tự động hóa của bạn.',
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
          <img src="https://tramsangtao.com/logo.png" alt="Logo" className="w-11 h-11 rounded-[14px] object-cover shadow-sm" />
          <span className="pv-display text-lg font-extrabold text-[var(--pv-text)]">Trạm Sáng Tạo</span>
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
          <a href="#workflow" className="px-3.5 py-2 rounded-full hover:bg-[var(--pv-surface)] hover:text-[var(--pv-text)] transition-colors">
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
            {isAuthenticated ? 'Truy cập Studio' : 'Truy cập app'}
          </button>
        </div>
      </header>

      {/* ==================== MOBILE STICKY HEADER (65px) ==================== */}
      <header className="md:hidden sticky top-0 z-40 h-[65px] w-full bg-[var(--pv-surface)]/95 backdrop-blur-md border-b border-[var(--pv-border)] px-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="https://tramsangtao.com/logo.png" alt="Logo" className="w-9 h-9 rounded-xl object-cover" />
          <span className="pv-display text-base font-extrabold text-[var(--pv-text)]">Trạm Sáng Tạo</span>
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
                    <span className="font-bold text-[var(--pv-text)]">Người mẫu</span>
                    <span>Nano Banana</span>
                  </div>
                  <img
                    src="https://tramsangtao.com/hero/hero-card-char.webp"
                    alt="Người mẫu"
                    className="w-full h-36 object-cover rounded-xl"
                  />
                </div>
              </div>

              {/* Node 3: Try-on */}
              <div className="col-span-3 flex justify-center">
                <div className="tst-card rounded-2xl p-1.5 w-44">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Try-on</span>
                    <span>Seedream 4.5</span>
                  </div>
                  <img
                    src="https://tramsangtao.com/hero/hero-card-tryon.webp"
                    alt="Try-on"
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
                    src="https://tramsangtao.com/hero/hero-card-i2v.mp4"
                    poster="https://tramsangtao.com/hero/hero-card-i2v-poster.webp"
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
                    src="https://tramsangtao.com/hero/hero-input-video.mp4"
                    poster="https://tramsangtao.com/hero/hero-input-video-poster.webp"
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
              {/* Node 6: Ảnh sản phẩm */}
              <div className="col-span-2 hidden lg:block">
                <div className="tst-card rounded-2xl p-1.5 -rotate-3">
                  <div className="flex items-center justify-between px-1.5 pb-1 text-[10px] text-[var(--pv-muted)]">
                    <span className="font-bold text-[var(--pv-text)]">Ảnh sản phẩm</span>
                    <span>Upload</span>
                  </div>
                  <img
                    src="https://tramsangtao.com/hero/hero-input-product.webp"
                    alt="Ảnh sản phẩm"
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
                    chỉ cần Trạm Sáng Tạo
                  </span>
                </h1>

                <p className="text-base text-[var(--pv-muted)] max-w-2xl mx-auto leading-relaxed">
                  Trạm Sáng Tạo là nền tảng AI tạo ảnh và video all-in-one cho creator Việt Nam — Nano Banana, Kling, Seedance, FLUX, GPT Image trong một tài khoản.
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
                    src="https://tramsangtao.com/hero/hero-card-output.mp4"
                    poster="https://tramsangtao.com/hero/hero-card-output-poster.webp"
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
              src="https://tramsangtao.com/landing-mobile/brand-film.mp4"
              poster="https://tramsangtao.com/landing-mobile/brand-film-poster.webp"
              autoPlay
              loop
              muted
              playsInline
              className="w-full aspect-video object-cover"
            />
          </div>

          <h1 className="pv-display text-[26px] font-extrabold leading-[1.12] text-[var(--pv-text)]">
            Có ảnh sản phẩm là có video bán hàng
          </h1>

          {/* Industry Toggle: Thời trang | Mỹ phẩm */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
            <button
              type="button"
              onClick={() => setMobileIndustry('fashion')}
              className={`py-2 rounded-full text-xs font-bold ${mobileIndustry === 'fashion' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'}`}
            >
              Thời trang
            </button>
            <button
              type="button"
              onClick={() => setMobileIndustry('beauty')}
              className={`py-2 rounded-full text-xs font-bold ${mobileIndustry === 'beauty' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'}`}
            >
              Mỹ phẩm
            </button>
          </div>

          {/* 3-Step Pipeline Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="tst-card rounded-xl p-1.5 space-y-1 text-center">
              <img
                src={mobileIndustry === 'fashion' ? 'https://tramsangtao.com/landing-mobile/product.webp' : 'https://tramsangtao.com/landing-mobile/serum-phone.webp'}
                alt="Ảnh gốc"
                className="w-full aspect-[3/4] object-cover rounded-lg"
              />
              <div className="text-[10px] font-bold text-[var(--pv-text)]">Ảnh gốc</div>
            </div>
            <div className="tst-card rounded-xl p-1.5 space-y-1 text-center">
              <img
                src={mobileIndustry === 'fashion' ? 'https://tramsangtao.com/landing-mobile/tryon.webp' : 'https://tramsangtao.com/landing-mobile/serum-studio.webp'}
                alt="Mặc thử"
                className="w-full aspect-[3/4] object-cover rounded-lg"
              />
              <div className="text-[10px] font-bold text-[var(--pv-text)]">
                {mobileIndustry === 'fashion' ? 'Mặc thử' : 'Ảnh studio'}
              </div>
            </div>
            <div className="tst-card rounded-xl p-1.5 space-y-1 text-center">
              <video
                src={mobileIndustry === 'fashion' ? 'https://tramsangtao.com/hero/hero-card-i2v.mp4' : 'https://tramsangtao.com/landing-mobile/serum-ad.mp4'}
                poster={mobileIndustry === 'fashion' ? 'https://tramsangtao.com/landing-mobile/video-poster.webp' : 'https://tramsangtao.com/landing-mobile/serum-ad-poster.webp'}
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
                  src="https://tramsangtao.com/latest-model/nano-banana-2.1/hero-portrait.webp"
                  alt="Nano Banana 2.1 Portrait"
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
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-6">Xóa Nền Ảnh</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-3 translate-y-4">Tạo video AI</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-3">Tạo giọng nói AI</span>
              </div>
              <div className="flex gap-3">
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-6">Đổi Background</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] -rotate-3 translate-y-4">Upscale ảnh</span>
                <span className="tst-card px-4 py-2 rounded-full text-xs font-bold text-[var(--pv-text)] rotate-3">Thay Trang Phục AI</span>
              </div>
            </div>

            <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
              Không cần prompt
              <br />
              <span className="text-[var(--pv-accent-deep)]">chọn app - tạo ngay</span>
            </h2>
            <p className="text-sm text-[var(--pv-muted)] max-w-xl mx-auto">
              Hơn 36 ứng dụng AI chuyên biệt đã được cấu hình sẵn quy trình — chỉ cần tải ảnh lên và nhận kết quả.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 max-w-3xl mx-auto pt-2">
              {[
                { num: '36+', label: 'AI APPS' },
                { num: '15.000+', label: 'PROMPTS' },
                { num: '50+', label: 'AI MODELS' },
                { num: '10.000+', label: 'CREATORS' },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="pv-display text-3xl font-extrabold text-[var(--pv-accent-deep)]">{stat.num}</div>
                  <div className="text-[11px] font-bold tracking-wider text-[var(--pv-muted)] mt-1">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button type="button" onClick={goStudio} className="tst-btn-cyan px-6 py-3 text-sm">
                Xem tất cả 36 apps →
              </button>
              <button type="button" onClick={goStudio} className="px-6 py-3 rounded-full tst-card text-sm font-bold text-[var(--pv-text)]">
                Khám phá Kho Prompt
              </button>
            </div>
          </div>

          {/* Before / After Split Marquee (Images + Videos from cdn.tramsangtao.com) */}
          <div className="w-full overflow-hidden py-2">
            <div className="tst-marquee-track flex items-stretch gap-4 px-4">
              {[...BEFORE_AFTER_APPS, ...BEFORE_AFTER_APPS].map((item, idx) => (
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
                src="https://tramsangtao.com/video-studio/seedance-demo.mp4"
                poster="https://tramsangtao.com/video-studio/seedance-demo-poster.webp"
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
                  Persona #{activePersona + 1} · {activePersona === 0 ? 'Affiliate Marketer' : activePersona === 1 ? 'Content Creator' : 'Automation Lover'}
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold">
                  ×100 video
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center py-2">
                <div className="md:col-span-4 flex justify-center">
                  <div className="tst-card rounded-2xl p-2 w-44">
                    <img
                      src="https://tramsangtao.com/personas/serum/main.webp"
                      alt="Sản phẩm gốc"
                      className="w-full aspect-square object-cover rounded-xl"
                    />
                    <div className="text-center text-[11px] font-bold text-[var(--pv-muted)] pt-1.5">Ảnh gốc</div>
                  </div>
                </div>
                <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    'https://tramsangtao.com/personas/serum/01.webp',
                    'https://tramsangtao.com/personas/serum/02.webp',
                    'https://tramsangtao.com/personas/serum/03.webp',
                    'https://tramsangtao.com/personas/serum/04.webp',
                  ].map((imgUrl, idx) => (
                    <div
                      key={imgUrl}
                      className={`tst-card rounded-2xl p-1.5 ${idx % 2 === 0 ? '-rotate-2' : 'rotate-2'}`}
                    >
                      <img src={imgUrl} alt={`Biến thể ${idx + 1}`} className="w-full aspect-[3/4] object-cover rounded-xl" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="pv-display text-2xl sm:text-3xl font-extrabold text-[var(--pv-text)]">
                  1 ảnh sản phẩm — 100 video review
                </h3>
                <div className="flex flex-wrap gap-2">
                  {['Shopee Affiliate', 'TikTok Shop', 'Bulk export', 'Watermark riêng'].map((tag) => (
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
                  badge: 'Affiliate Marketer',
                  title: 'Nhân bản video review sản phẩm',
                  desc: 'Biến 1 ảnh chụp điện thoại thành hàng chục video KOC cầm sản phẩm và bối cảnh studio.',
                },
                {
                  badge: 'Phổ biến nhất · Content Creator',
                  title: 'Sáng tạo nội dung đa kênh',
                  desc: 'Dựng ảnh lookbook, video dance Motion Control và lồng tiếng AI đồng bộ.',
                },
                {
                  badge: 'Power User · Automation Lover',
                  title: 'Chạy quy trình tự động hóa',
                  desc: 'Kết hợp Workflow Builder & API để xuất hàng loạt nội dung mỗi ngày.',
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

        {/* ==================== 6. WORKFLOW BUILDER ==================== */}
        <section id="workflow" className="w-full bg-[var(--pv-bg-alt)] border-y border-[var(--pv-border)] py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto space-y-8 text-center">
            <div className="space-y-3">
              <span className="inline-block px-3.5 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                Workflow Builder · Power user
              </span>
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold text-[var(--pv-text)]">
                Bạn ngủ, công việc vẫn được tự động hoàn thành
              </h2>
            </div>

            <div className="tst-card rounded-3xl p-2 bg-[#0f1318]">
              <img
                src="https://tramsangtao.com/workflow/builder-hero.webp"
                alt="Workflow Builder Canvas"
                className="w-full rounded-2xl object-cover"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              {[
                { title: 'Kéo thả node trực quan', desc: 'Thiết kế pipeline từ Prompt → Tạo ảnh → Try-on → Video 4K trên cùng 1 canvas.' },
                { title: 'Chạy Fan-out hàng loạt', desc: '1 đầu vào sinh ra nhiều nhánh kết quả song song tiết kiệm thời gian.' },
                { title: '36+ nodes sẵn có', desc: 'Tích hợp sẵn toàn bộ model ảnh, video, upscale, xóa nền và lồng tiếng.' },
              ].map((card) => (
                <div key={card.title} className="tst-card rounded-2xl p-5 space-y-1.5">
                  <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">{card.title}</div>
                  <p className="text-xs text-[var(--pv-muted)]">{card.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== 7. CHƯƠNG TRÌNH THƯỞNG 250.000 CREDITS ==================== */}
        <section className="w-full py-14 sm:py-20 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            <div className="space-y-5">
              <span className="inline-block px-3.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                Chương trình thưởng
              </span>
              <h2 className="pv-display text-3xl sm:text-5xl font-extrabold leading-tight text-[var(--pv-text)]">
                Nhận tới <span className="text-[var(--pv-accent-deep)]">250.000 credits</span> để sáng tạo ngay
              </h2>
              <p className="text-sm sm:text-base text-[var(--pv-muted)]">
                Điểm danh hằng ngày, chia sẻ tác phẩm và giới thiệu bạn bè để tích lũy credits miễn phí dùng cho mọi model AI.
              </p>
              <button type="button" onClick={goStudio} className="tst-btn-cyan px-7 py-3.5 text-sm">
                Nhận credits ngay →
              </button>
            </div>
            <div className="tst-card rounded-3xl p-2">
              <img
                src="https://tramsangtao.com/rewards/hero.webp"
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
                Bí kíp tăng 150% hiệu suất
              </h2>
              <p className="text-sm text-[var(--pv-muted)]">Chọn gói phù hợp cho nhu cầu sáng tạo cá nhân hoặc đội nhóm.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  name: 'Dùng thử',
                  price: 'Miễn phí',
                  popular: false,
                  perks: ['10 credits miễn phí trải nghiệm', 'Truy cập 36+ AI Apps', 'Hỗ trợ các model cơ bản', 'Thanh toán QR linh hoạt'],
                  cta: 'Bắt đầu miễn phí →',
                },
                {
                  name: 'Credits',
                  price: 'Từ 99.000đ',
                  popular: true,
                  perks: ['Mua 1 lần, dùng cho mọi model', 'Hỗ trợ Workflow tự động hóa', 'Video 4K có âm thanh', 'API Access & hoàn credit khi lỗi'],
                  cta: 'Xem các gói credits →',
                },
                {
                  name: 'Unlimited',
                  price: 'Từ 149.000đ/tháng',
                  popular: false,
                  perks: ['Render không giới hạn lượt', '30+ models & Premium models', 'API Access tốc độ cao', 'Hỗ trợ ưu tiên 24/7'],
                  cta: 'Xem các gói unlimited →',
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
            <h2 className="pv-display text-2xl sm:text-4xl font-extrabold text-[var(--pv-text)]">Về Trạm Sáng Tạo</h2>
            <p className="text-sm sm:text-base text-[var(--pv-muted)] leading-relaxed">
              Trạm Sáng Tạo được xây dựng để giúp creator, designer và doanh nghiệp Việt Nam tiếp cận sức mạnh của các model AI tạo ảnh, video hàng đầu thế giới chỉ trong một giao diện tiếng Việt trực quan, thanh toán QR nội địa dễ dàng.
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
                <img src="https://tramsangtao.com/logo.png" alt="Logo" className="w-8 h-8 rounded-lg object-cover" />
                <span className="pv-display text-base font-extrabold text-[var(--pv-text)]">Trạm Sáng Tạo</span>
              </div>
              <p className="text-[var(--pv-muted)] leading-relaxed">
                Studio AI all-in-one tạo ảnh và video dành cho creator Việt Nam.
              </p>
            </div>

            {[
              { title: 'Sản phẩm', links: ['Tạo ảnh AI', 'Tạo video AI', 'Motion Control', 'AI Apps', 'Workflow'] },
              { title: 'Hỗ trợ', links: ['Bảng giá', 'Hướng dẫn', 'Kho Prompt', 'Nhận credits', 'Liên hệ'] },
              { title: 'Công ty', links: ['Về chúng tôi', 'Blog', 'Developers API'] },
              { title: 'Pháp lý', links: ['Điều khoản', 'Bảo mật', 'Chính sách hoàn tiền'] },
            ].map((col) => (
              <div key={col.title} className="space-y-2.5">
                <div className="font-extrabold text-[var(--pv-text)]">{col.title}</div>
                <ul className="space-y-1.5 text-[var(--pv-muted)]">
                  {col.links.map((l) => (
                    <li key={l}>
                      <button type="button" onClick={goStudio} className="hover:text-[var(--pv-accent-deep)]">
                        {l}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-[var(--pv-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--pv-muted)]">
            <span>© 2026 Trạm Sáng Tạo · Made in Vietnam</span>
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
    </div>
  );
};
