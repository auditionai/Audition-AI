import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

const FILMSTRIP_REELS = [
  {
    code: '01',
    tag: 'SQUAD 3–8 NV',
    title: 'Đội hình 3D đồng bộ khuôn mặt & trang phục',
    specs: 'GPT Image 2.6 · 4K UHD · Từ 5 Vcoin',
    image: '/assets/audition-characters/desktop-hero-squad-v2.webp',
  },
  {
    code: '02',
    tag: 'COUPLE MODE',
    title: 'Khung hình đôi chuẩn dáng Audition',
    specs: 'Pose Ref Lock · Ánh sáng điện ảnh · 10 Vcoin',
    image: '/assets/audition-characters/desktop-hero-couple-v2.webp',
  },
  {
    code: '03',
    tag: 'MOTION DANCE',
    title: 'Video vũ đạo & Motion Control 3.0',
    specs: 'Grok · Seedance · Kling · Claude 4.6',
    image: '/assets/audition-characters/desktop-hero-crew.webp',
  },
  {
    code: '04',
    tag: 'PRO EDITOR',
    title: 'Chỉnh sửa ảnh AI, Tách nền & Làm nét 4K',
    specs: '8 Preset nhanh · Giữ nguyên nét gốc · 3–5 Vcoin',
    image: '/assets/audition-characters/auth-login-dark.webp',
  },
];

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const reelRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [reelIdx, setReelIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [toolFilter, setToolFilter] = useState<'all' | 'generation' | 'video' | 'editing'>('all');

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);

  const reel = FILMSTRIP_REELS[reelIdx];
  const filteredTools = features.filter((f) => (toolFilter === 'all' ? true : f.toolType === toolFilter));

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full relative overflow-x-hidden">
      <ThreeStage sceneKind="topographic-horizon" intensity={1.1} />

      {/* 1. Ultra-Clean 48px Architectural Top Hairline Bar */}
      <header className="sticky top-0 z-40 w-full h-12 bg-[#0A0B0E]/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 bg-[#FF5C00]" />
            <span className="pv-display text-sm font-extrabold tracking-tight text-white">AUDITION // 42.0</span>
          </div>
          <nav className="hidden md:flex items-center gap-5 text-[11px] pv-mono uppercase tracking-wider text-[#9CA3AF]">
            <a href="#stage" className="hover:text-white transition-colors">01. Stage</a>
            <a href="#engines" className="hover:text-white transition-colors">02. Engines</a>
            <a href="#directory" className="hover:text-white transition-colors">03. 14 Tools</a>
            <a href="#shop" className="hover:text-white transition-colors">04. Vcoin &amp; FAQ</a>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {activePromo && (
            <span className="hidden lg:inline-block pv-mono text-[10px] text-[#FF5C00] border border-[#FF5C00]/40 px-2.5 py-0.5">
              +{activePromo.bonusPercent}% VCOIN
            </span>
          )}
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn-primary px-4 py-1.5 text-xs">
              Mở Studio →
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-ghost px-3.5 py-1.5 text-xs font-semibold">
                Đăng nhập
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn-primary px-4 py-1.5 text-xs">
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 w-full">
        {/* 2. Full-Viewport Architectural Split Hero (55% / 45%) */}
        <section id="stage" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 border-b border-white/10">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-14 flex flex-col justify-between gap-10 border-b lg:border-b-0 lg:border-r border-white/10">
            <div className="space-y-6">
              <div className="pv-mono text-[11px] uppercase tracking-[0.2em] text-[#FF5C00]">
                MONOLITH CREATIVE WORKBENCH · AUDITION AI
              </div>

              <h1 className="pv-display text-4xl sm:text-6xl xl:text-[68px] font-extrabold leading-[0.98] tracking-tight text-white">
                Xưởng sáng tạo ảnh 3D &amp; video Audition chuẩn 4K.
              </h1>

              <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed max-w-xl">
                Dựng nhân vật đơn, Couple Mode, đội hình Squad 8 người, Đạo diễn kịch bản Video Claude 4.6 và Motion Control copy dance trong một giao diện kỹ thuật tối giản, chính xác.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-btn-primary px-6 py-3.5 text-xs sm:text-sm uppercase tracking-wider inline-flex items-center gap-2.5"
                >
                  <span>{isAuthenticated ? 'Vào Studio Ngay' : 'Khởi chạy Studio'}</span>
                  <PvIcon name="arrowRight" previewId="preview10" size={16} />
                </button>
                <a href="#directory" className="pv-btn-ghost px-5 py-3.5 text-xs sm:text-sm font-semibold">
                  Xem 14 công cụ
                </a>
              </div>
            </div>

            {/* Bottom 3-Column Technical Telemetry Strip */}
            <div className="grid grid-cols-3 border-t border-white/10 pt-6 gap-4 pv-mono">
              <div>
                <div className="text-xl sm:text-2xl font-bold text-white">14</div>
                <div className="text-[10px] text-[#6B7280] uppercase mt-0.5">AI Studio Apps</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold text-[#FF5C00]">4K</div>
                <div className="text-[10px] text-[#6B7280] uppercase mt-0.5">UHD Render</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold text-white">24/7</div>
                <div className="text-[10px] text-[#6B7280] uppercase mt-0.5">SePay Auto QR</div>
              </div>
            </div>
          </div>

          {/* Right Interactive Filmstrip Frame Switcher */}
          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-5 bg-[#0D0E12]/70">
            <div ref={reelRef} className="relative aspect-[16/10] w-full overflow-hidden border border-white/10 bg-[#07080A]">
              <img src={reel.image} alt={reel.title} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E] via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4">
                <div>
                  <span className="pv-mono text-[10px] text-[#FF5C00] uppercase font-bold">{reel.code} // {reel.tag}</span>
                  <div className="pv-display text-lg sm:text-xl font-bold text-white mt-0.5">{reel.title}</div>
                  <div className="pv-mono text-[11px] text-[#9CA3AF] mt-0.5">{reel.specs}</div>
                </div>
              </div>
            </div>

            {/* Clickable 4-Reel Filmstrip Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {FILMSTRIP_REELS.map((item, idx) => {
                const active = idx === reelIdx;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      setReelIdx(idx);
                      requestAnimationFrame(() => animateModuleSwitch(reelRef.current, 'monolith-precision'));
                    }}
                    className={`p-3 text-left border transition-colors ${
                      active
                        ? 'border-[#FF5C00] bg-[#181B23]'
                        : 'border-white/10 bg-[#12141A] hover:border-white/25'
                    }`}
                  >
                    <div className={`pv-mono text-[10px] font-bold ${active ? 'text-[#FF5C00]' : 'text-[#6B7280]'}`}>
                      {item.code}
                    </div>
                    <div className="text-xs font-bold text-white mt-1 truncate">{item.tag}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Architectural 4-Column Engine Specification Strip */}
        <section id="engines" data-pv-animate className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-white/10">
          {[
            { code: 'ENG-01', title: 'Ảnh 3D Đơn & Squad 8', desc: 'GPT Image 2.5/2.6 & Nano Banana Pro. Giữ nét khuôn mặt & trang phục từ ảnh game.', price: 'Từ 5 Vcoin' },
            { code: 'ENG-02', title: 'Video AI & Đạo Diễn', desc: 'Grok, Seedance 1080P, Kling AI tích hợp viết kịch bản Claude Sonnet 4.6.', price: 'Từ 15 Vcoin' },
            { code: 'ENG-03', title: 'Motion Control Dance', desc: 'Sao chép chuyển động từ video TikTok (<30s) hoặc đặt làm trả trong 15–30 phút.', price: '3–25 Vcoin' },
            { code: 'ENG-04', title: 'Hậu Kỳ & Làm Nét 4K', desc: 'Chỉnh sửa ảnh bằng câu lệnh, tách nền sạch và nâng cấp ảnh mờ lên 4K.', price: '3–5 Vcoin' },
          ].map((eng, idx) => (
            <div key={eng.code} className={`p-6 sm:p-8 space-y-3 ${idx < 3 ? 'border-b lg:border-b-0 lg:border-r border-white/10' : ''}`}>
              <div className="flex items-center justify-between pv-mono text-[11px]">
                <span className="text-[#FF5C00] font-bold">{eng.code}</span>
                <span className="text-[#9CA3AF]">{eng.price}</span>
              </div>
              <h2 className="pv-display text-xl font-bold text-white">{eng.title}</h2>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">{eng.desc}</p>
            </div>
          ))}
        </section>

        {/* 4. Edge-to-Edge Community Filmstrip */}
        <section data-pv-animate className="w-full px-6 sm:px-10 py-12 border-b border-white/10 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="pv-mono text-[11px] text-[#FF5C00] uppercase">AI SHOWCASE</div>
              <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white mt-1">Tác phẩm từ cộng đồng</h2>
            </div>
            <button type="button" onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))} className="pv-mono text-xs text-white hover:text-[#FF5C00]">
              MỞ STUDIO →
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {showcase.slice(0, 4).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="border border-white/10 bg-[#12141A]">
                <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover" loading="lazy" />
                <div className="px-3 py-2.5 pv-mono text-[11px] text-[#9CA3AF] border-t border-white/10 truncate">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Filterable 14-Tool Directory */}
        <section id="directory" data-pv-animate className="w-full px-6 sm:px-10 py-12 border-b border-white/10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="pv-mono text-[11px] text-[#FF5C00] uppercase">SYSTEM MODULES ({filteredTools.length})</div>
              <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white mt-1">Danh mục 14 công cụ</h2>
            </div>
            <div className="flex flex-wrap gap-1.5 pv-mono text-xs">
              {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setToolFilter(t)}
                  className={`px-3.5 py-1.5 border ${
                    toolFilter === t ? 'bg-[#F4F4F6] text-[#0A0B0E] border-white font-bold' : 'border-white/15 text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {t === 'all' ? 'ALL' : t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredTools.map((f, i) => (
              <button
                key={f.id}
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-panel pv-panel-interactive p-4 text-left flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between pv-mono text-[10px]">
                    <span className="text-[#FF5C00] font-bold">M-{String(i + 1).padStart(2, '0')}</span>
                    <span className="text-[#9CA3AF]">{f.engine}</span>
                  </div>
                  <div className="pv-display text-sm font-bold text-white">{f.name.vi}</div>
                  <div className="text-xs text-[#9CA3AF] line-clamp-2">{f.description.vi}</div>
                </div>
                <div className="pv-mono text-[11px] text-white/70">KHỞI CHẠY →</div>
              </button>
            ))}
          </div>
        </section>

        {/* 6. Precision Vcoin Shop & FAQ Split */}
        <section id="shop" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 border-b border-white/10">
          <div className="lg:col-span-6 p-6 sm:p-10 border-b lg:border-b-0 lg:border-r border-white/10 space-y-5">
            <div>
              <div className="pv-mono text-[11px] text-[#FF5C00] uppercase">SEPAY QR 24/7</div>
              <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white mt-1">Bảng gói Vcoin</h2>
            </div>
            <div className="divide-y divide-white/10 border border-white/10 bg-[#12141A]">
              {packages.slice(0, 8).map((pkg: any) => {
                const vcoinAmount = pkg.vcoin ?? pkg.credits ?? 0;
                const vndPrice = pkg.price ?? pkg.price_vnd ?? 0;
                return (
                  <div key={pkg.id} className="px-4 py-3 flex items-center justify-between gap-4">
                    <div className="pv-mono text-sm font-bold text-white">
                      {Number(vcoinAmount).toLocaleString('vi-VN')} Vcoin
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="pv-mono text-xs text-[#9CA3AF]">{Number(vndPrice).toLocaleString('vi-VN')}đ</span>
                      <button
                        type="button"
                        onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                        className="pv-btn-ghost px-3 py-1 text-xs font-bold text-white"
                      >
                        Nạp
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 p-6 sm:p-10 space-y-5">
            <div>
              <div className="pv-mono text-[11px] text-[#FF5C00] uppercase">DOCUMENTATION</div>
              <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white mt-1">Câu hỏi thường gặp</h2>
            </div>
            <div className="divide-y divide-white/10 border border-white/10 bg-[#12141A]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="px-5 py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full text-left font-bold text-sm text-white flex items-center justify-between gap-3"
                    >
                      <span>{item.q}</span>
                      <span className="pv-mono text-[#FF5C00]">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && <p className="text-xs text-[#9CA3AF] pt-2.5 leading-relaxed">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full px-6 sm:px-10 py-6 text-xs text-[#6B7280] flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#0A0B0E]">
        <span className="font-semibold text-white">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
        <span className="pv-mono">MONOLITH STUDIO OS · SEPAY QR 24/7</span>
      </footer>
    </div>
  );
};
