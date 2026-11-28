import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

const OS_REELS = [
  {
    code: '01',
    app: 'SquadStudio.app',
    tag: 'SQUAD 3–8 NV',
    title: 'Đội hình 3D đồng bộ khuôn mặt & trang phục',
    specs: 'GPT Image 2.6 · 4K UHD · Từ 5 Vcoin',
    image: '/assets/audition-characters/desktop-hero-squad-v2.webp',
  },
  {
    code: '02',
    app: 'CoupleMode.app',
    tag: 'COUPLE MODE',
    title: 'Khung hình đôi chuẩn dáng Audition',
    specs: 'Pose Ref Lock · Ánh sáng điện ảnh · 10 Vcoin',
    image: '/assets/audition-characters/desktop-hero-couple-v2.webp',
  },
  {
    code: '03',
    app: 'MotionDance.app',
    tag: 'MOTION DANCE',
    title: 'Video vũ đạo & Motion Control 3.0',
    specs: 'Grok · Seedance · Kling · Claude 4.6',
    image: '/assets/audition-characters/desktop-hero-crew.webp',
  },
  {
    code: '04',
    app: 'ProEditor.app',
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

  const reel = OS_REELS[reelIdx];
  const filteredTools = features.filter((f) => (toolFilter === 'all' ? true : f.toolType === toolFilter));

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full relative overflow-x-hidden">
      <ThreeStage sceneKind="topographic-horizon" intensity={1.05} />

      {/* 1. OS Menu Bar */}
      <header className="sticky top-0 z-40 w-full h-11 bg-[#0A0B0E]/82 backdrop-blur-xl border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#FF5C00]" />
            <span className="pv-display text-xs font-extrabold tracking-wide text-white">AUDITION OS</span>
          </div>
          <nav className="hidden md:flex items-center gap-4 text-[11px] pv-mono text-[#9CA3AF]">
            <a href="#desktop" className="hover:text-white transition-colors">Desktop</a>
            <a href="#finder" className="hover:text-white transition-colors">Finder (14 Apps)</a>
            <a href="#store" className="hover:text-white transition-colors">Vcoin Store</a>
            <a href="#manual" className="hover:text-white transition-colors">Manual</a>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activePromo && (
            <span className="hidden lg:inline-block pv-mono text-[10px] text-[#FF5C00] border border-[#FF5C00]/40 bg-[#FF5C00]/10 rounded-md px-2 py-0.5">
              +{activePromo.bonusPercent}% VCOIN
            </span>
          )}
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn-primary px-3.5 py-1 rounded-lg text-xs">
              Mở Studio OS →
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-ghost px-3 py-1 rounded-lg text-xs font-semibold">
                Đăng nhập
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn-primary px-3.5 py-1 rounded-lg text-xs">
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 w-full px-3 sm:px-6 py-5 sm:py-8 space-y-10">
        {/* 2. Spatial OS Desktop Hero — Interactive Multi-Window Stage */}
        <section id="desktop" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Main Floating Studio OS Window (8 cols) */}
          <div className="lg:col-span-8 rounded-2xl border border-white/15 bg-[#0E1016]/90 backdrop-blur-xl shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col">
            {/* Window Titlebar */}
            <div className="h-10 px-4 bg-[#141720] border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#FF5F56]" />
                <span className="w-3 h-3 rounded-full bg-[#FFBD2E]" />
                <span className="w-3 h-3 rounded-full bg-[#27C93F]" />
                <span className="ml-2 pv-mono text-[11px] text-[#9CA3AF] truncate">{reel.app}</span>
              </div>
              <div className="hidden sm:flex items-center gap-1">
                {OS_REELS.map((r, i) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => {
                      setReelIdx(i);
                      requestAnimationFrame(() => animateModuleSwitch(reelRef.current, 'monolith-precision'));
                    }}
                    className={`px-2.5 py-1 rounded-md pv-mono text-[10px] transition-colors ${
                      i === reelIdx ? 'bg-[#F4F4F6] text-[#0A0B0E] font-bold' : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {r.code} {r.tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Window Interior */}
            <div ref={reelRef} className="p-5 sm:p-8 flex-1 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#FF5C00]/12 border border-[#FF5C00]/35 pv-mono text-[10px] text-[#FF5C00]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5C00]" />
                  <span>AUDITION AI · SPATIAL STUDIO OS</span>
                </div>

                <h1 className="pv-display text-3xl sm:text-5xl font-extrabold leading-[1.02] tracking-tight text-white">
                  Xưởng sáng tạo ảnh 3D &amp; video Audition chuẩn 4K.
                </h1>

                <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">
                  {reel.title}. Dựng nhân vật đơn, Couple Mode, đội hình Squad 8 người, Đạo diễn Video Claude 4.6 và Motion Control ngay trên hệ điều hành sáng tạo.
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                    className="pv-btn-accent px-5 py-2.5 rounded-xl text-xs"
                  >
                    {isAuthenticated ? 'Mở Workspace →' : 'Khởi chạy Studio OS →'}
                  </button>
                  <a href="#finder" className="pv-btn-ghost px-4 py-2.5 rounded-xl text-xs font-semibold">
                    Xem 14 Ứng dụng
                  </a>
                </div>

                {/* Mobile Reel Tabs */}
                <div className="flex sm:hidden flex-wrap gap-1.5 pt-1">
                  {OS_REELS.map((r, i) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => setReelIdx(i)}
                      className={`px-2 py-1 rounded-md pv-mono text-[10px] ${
                        i === reelIdx ? 'bg-[#F4F4F6] text-[#0A0B0E] font-bold' : 'bg-white/5 text-[#9CA3AF]'
                      }`}
                    >
                      {r.code} {r.tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-5">
                <div className="rounded-xl border border-white/15 bg-[#0A0B0E] overflow-hidden">
                  <img src={reel.image} alt={reel.title} className="w-full aspect-[4/5] object-cover" />
                  <div className="px-3 py-2 border-t border-white/10 pv-mono text-[10px] text-[#9CA3AF] flex items-center justify-between">
                    <span className="text-white font-bold">{reel.tag}</span>
                    <span>{reel.specs}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Floating OS Widgets Stack (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            {/* Widget 1: ActivityMonitor.app */}
            <div className="rounded-2xl border border-white/12 bg-[#12141A]/90 backdrop-blur-xl overflow-hidden">
              <div className="h-9 px-3.5 bg-[#161922] border-b border-white/10 flex items-center justify-between">
                <span className="pv-mono text-[10px] text-[#9CA3AF]">ActivityMonitor.app</span>
                <span className="pv-mono text-[10px] text-emerald-400">● 4 ENGINES ONLINE</span>
              </div>
              <div className="p-4 grid grid-cols-2 gap-2.5">
                {[
                  { code: 'ENG-01', title: 'GPT Image 2.6', sub: '1K / 2K / 4K UHD' },
                  { code: 'ENG-02', title: 'Video & Motion', sub: 'Grok · Seedance · Kling' },
                  { code: 'ENG-03', title: 'Claude 4.6', sub: 'Đạo diễn kịch bản' },
                  { code: 'ENG-04', title: 'SePay 24/7', sub: 'Nạp Vcoin tự động' },
                ].map((eng) => (
                  <div key={eng.code} className="p-3 rounded-xl bg-[#0A0B0E] border border-white/10 space-y-1">
                    <div className="pv-mono text-[10px] text-[#FF5C00]">{eng.code}</div>
                    <div className="text-xs font-bold text-white">{eng.title}</div>
                    <div className="text-[11px] text-[#9CA3AF]">{eng.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Widget 2: Community Gallery.app */}
            <div className="rounded-2xl border border-white/12 bg-[#12141A]/90 backdrop-blur-xl overflow-hidden flex-1 flex flex-col">
              <div className="h-9 px-3.5 bg-[#161922] border-b border-white/10 flex items-center justify-between">
                <span className="pv-mono text-[10px] text-[#9CA3AF]">Showcase.app</span>
                <span className="pv-mono text-[10px] text-[#FF5C00]">4K RENDERS</span>
              </div>
              <div className="p-3 grid grid-cols-2 gap-2 flex-1">
                {showcase.slice(0, 4).map((item, idx) => (
                  <div key={`${item.author}-${idx}`} className="relative rounded-xl overflow-hidden border border-white/10 bg-[#0A0B0E] min-h-[100px]">
                    <img src={item.url} alt={item.author} className="w-full h-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 py-1.5">
                      <div className="text-[10px] font-bold text-white truncate">{item.author}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive OS App Dock Strip */}
        <section data-pv-animate className="w-full flex justify-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border border-white/15 bg-[#12141A]/85 backdrop-blur-xl shadow-2xl">
            {[
              { label: 'Ảnh Đơn', icon: 'image' as const },
              { label: 'Ảnh Đôi', icon: 'user' as const },
              { label: 'Squad 8', icon: 'sparkles' as const },
              { label: 'Video AI', icon: 'video' as const },
              { label: 'Motion Dance', icon: 'film' as const },
              { label: 'Chỉnh Sửa', icon: 'wand' as const },
              { label: 'Kho Prompt', icon: 'book' as const },
              { label: 'Nạp Vcoin', icon: 'coins' as const },
            ].map((app) => (
              <button
                key={app.label}
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="px-3 py-2 rounded-xl bg-[#0A0B0E] hover:bg-[#FF5C00] hover:text-[#0A0B0E] border border-white/10 text-xs font-semibold text-white flex items-center gap-2 transition-all hover:-translate-y-0.5"
              >
                <PvIcon name={app.icon} previewId="preview10" size={14} />
                <span>{app.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Finder.app Window — 14 AI Tools Directory */}
        <section id="finder" data-pv-animate className="w-full rounded-2xl border border-white/15 bg-[#0E1016]/90 backdrop-blur-xl overflow-hidden shadow-2xl">
          <div className="h-10 px-4 bg-[#141720] border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#FF5F56]" />
              <span className="w-3 h-3 rounded-full bg-[#FFBD2E]" />
              <span className="w-3 h-3 rounded-full bg-[#27C93F]" />
              <span className="ml-2 pv-mono text-[11px] text-[#9CA3AF]">Finder — /Applications/AuditionAI ({filteredTools.length})</span>
            </div>
            <span className="pv-mono text-[10px] text-[#FF5C00]">14 WORKBENCH APPS</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Finder Sidebar */}
            <div className="lg:col-span-3 p-4 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0A0B0E]/60 space-y-1.5">
              <div className="pv-mono text-[10px] text-[#6B7280] uppercase px-2 pb-1">Bộ lọc thư mục</div>
              {(['all', 'generation', 'video', 'editing'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setToolFilter(tab)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                    toolFilter === tab ? 'bg-[#F4F4F6] text-[#0A0B0E]' : 'text-[#9CA3AF] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span>
                    {tab === 'all' ? 'Tất cả ứng dụng' : tab === 'generation' ? 'Tạo Ảnh AI 3D' : tab === 'video' ? 'Video & Motion' : 'Chỉnh Sửa AI'}
                  </span>
                  <span className="pv-mono text-[10px] opacity-70">
                    {tab === 'all' ? features.length : features.filter((f) => f.toolType === tab).length}
                  </span>
                </button>
              ))}
            </div>

            {/* Finder App Grid */}
            <div className="lg:col-span-9 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredTools.map((f, i) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-panel pv-panel-interactive rounded-xl p-4 text-left flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between pv-mono text-[10px]">
                      <span className="text-[#FF5C00] font-bold">M-{String(i + 1).padStart(2, '0')}</span>
                      <span className="text-[#9CA3AF]">{f.engine}</span>
                    </div>
                    <div className="pv-display text-sm font-bold text-white">{f.name.vi}</div>
                    <div className="text-xs text-[#9CA3AF] line-clamp-2">{f.description.vi}</div>
                  </div>
                  <div className="pv-mono text-[10px] text-white/70 pt-2 border-t border-white/10">MỞ APP →</div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Vcoin Store Window & Manual Window Split */}
        <section id="store" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0E1016]/90 backdrop-blur-xl overflow-hidden">
            <div className="h-10 px-4 bg-[#141720] border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#FF5F56]" />
                <span className="w-3 h-3 rounded-full bg-[#FFBD2E]" />
                <span className="w-3 h-3 rounded-full bg-[#27C93F]" />
                <span className="ml-2 pv-mono text-[11px] text-[#9CA3AF]">VcoinStore.app</span>
              </div>
              <span className="pv-mono text-[10px] text-[#FF5C00]">SEPAY QR 24/7</span>
            </div>
            <div className="p-4 sm:p-5 divide-y divide-white/10">
              {packages.slice(0, 8).map((pkg: any) => {
                const vcoinAmount = pkg.vcoin ?? pkg.credits ?? 0;
                const vndPrice = pkg.price ?? pkg.price_vnd ?? 0;
                return (
                  <div key={pkg.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="pv-mono text-sm font-bold text-white">
                      {Number(vcoinAmount).toLocaleString('vi-VN')} Vcoin
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="pv-mono text-xs text-[#9CA3AF]">{Number(vndPrice).toLocaleString('vi-VN')}đ</span>
                      <button
                        type="button"
                        onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                        className="pv-btn-ghost px-3 py-1 rounded-lg text-xs font-bold text-white"
                      >
                        Nạp
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div id="manual" className="lg:col-span-6 rounded-2xl border border-white/15 bg-[#0E1016]/90 backdrop-blur-xl overflow-hidden">
            <div className="h-10 px-4 bg-[#141720] border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#FF5F56]" />
                <span className="w-3 h-3 rounded-full bg-[#FFBD2E]" />
                <span className="w-3 h-3 rounded-full bg-[#27C93F]" />
                <span className="ml-2 pv-mono text-[11px] text-[#9CA3AF]">Manual_FAQ.app</span>
              </div>
              <span className="pv-mono text-[10px] text-[#9CA3AF]">DOCUMENTATION</span>
            </div>
            <div className="p-4 sm:p-5 divide-y divide-white/10">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full text-left font-bold text-sm text-white flex items-center justify-between gap-3"
                    >
                      <span>{item.q}</span>
                      <span className="pv-mono text-[#FF5C00]">{isOpen ? '−' : '+'}</span>
                    </button>
                    {isOpen && <p className="text-xs text-[#9CA3AF] pt-2 leading-relaxed">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full px-6 py-5 text-xs text-[#6B7280] border-t border-white/10 bg-[#0A0B0E]/90 flex flex-col sm:flex-row items-center justify-between gap-3">
        <span className="font-semibold text-white">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
        <span className="pv-mono">AUDITION SPATIAL OS · SEPAY QR 24/7</span>
      </footer>
    </div>
  );
};
