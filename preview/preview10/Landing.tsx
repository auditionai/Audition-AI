import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

const OS_WINDOWS = [
  {
    id: 'render3d',
    app: 'ImageStudio.app',
    title: 'Tạo Ảnh Nhân Vật 3D & Squad 8',
    subtitle: 'GPT Image 2.6 · Nano Banana Pro · 4K UHD',
    desc: 'Dựng chân dung nhân vật Audition siêu thực, giữ nguyên khuôn mặt & trang phục từ ảnh game, hỗ trợ từ 1 đến 8 nhân vật cùng lúc.',
    badge: 'Từ 5 Vcoin',
    image: '/assets/audition-characters/desktop-hero-squad-v2.webp',
    metrics: [
      { label: 'Chế độ', val: 'Đơn / Đôi / Team 8' },
      { label: 'Độ nét', val: '1K · 2K · 4K' },
      { label: 'Tỷ lệ', val: '8 Khung hình' },
    ],
  },
  {
    id: 'couple',
    app: 'CoupleMode.app',
    title: 'Couple Universe & Pose Lock',
    subtitle: 'Khóa đặc trưng hai nhân vật · Ánh sáng sân khấu',
    desc: 'Ghép đôi hai nhân vật Audition vào cùng một khung hình lãng mạn hoặc hip-hop đường phố với ảnh mẫu bố cục (Pose Ref).',
    badge: '10 Vcoin',
    image: '/assets/audition-characters/desktop-hero-couple-v2.webp',
    metrics: [
      { label: 'Nhân vật', val: '2 Slots Nam/Nữ' },
      { label: 'Pose Ref', val: 'Tự động khớp dáng' },
      { label: 'Prompt', val: 'Kho mẫu có sẵn' },
    ],
  },
  {
    id: 'video',
    app: 'MotionStudio.app',
    title: 'Video AI & Motion Control Dance',
    subtitle: 'Grok · Seedance · Kling · Claude Sonnet 4.6',
    desc: 'Biến ảnh nhân vật thành video vũ đạo mượt mà theo video TikTok mẫu (<30s) hoặc nhờ Đạo diễn Claude AI viết kịch bản điện ảnh.',
    badge: 'Từ 15 Vcoin',
    image: '/assets/audition-characters/desktop-hero-crew.webp',
    metrics: [
      { label: 'Đạo diễn AI', val: 'Claude Sonnet 4.6' },
      { label: 'Motion', val: 'Copy Dance 2.6 / 3.0' },
      { label: 'Dịch vụ', val: 'Đặt làm 15–30p' },
    ],
  },
  {
    id: 'editor',
    app: 'ProEditor4K.app',
    title: 'Chỉnh Sửa AI, Tách Nền & Làm Nét 4K',
    subtitle: '8 Preset nhanh · Character-Lock Upscale',
    desc: 'Thay trang phục, đổi bối cảnh bằng câu lệnh tiếng Việt, tách nền sạch giữ chi tiết tóc và khôi phục ảnh mờ lên 4K.',
    badge: '3–5 Vcoin',
    image: '/assets/audition-characters/auth-login-dark.webp',
    metrics: [
      { label: 'Magic Edit', val: '8 Preset 1-click' },
      { label: 'Tách nền', val: '3 Vcoin / ảnh' },
      { label: 'Làm nét', val: '4K Character-Lock' },
    ],
  },
];

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const windowStageRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [activeWinIdx, setActiveWinIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [toolFilter, setToolFilter] = useState<'all' | 'generation' | 'video' | 'editing'>('all');

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);

  const activeWin = OS_WINDOWS[activeWinIdx];
  const filteredTools = features.filter((f) => (toolFilter === 'all' ? true : f.toolType === toolFilter));

  const switchWindow = (idx: number) => {
    setActiveWinIdx(idx);
    requestAnimationFrame(() => animateModuleSwitch(windowStageRef.current, 'pearl-elastic'));
  };

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen relative overflow-x-hidden w-full">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={1.15} />

      {/* 1. Slim Apple-style Top OS Menu Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#060913]/85 backdrop-blur-xl border-b border-white/10 px-4 sm:px-8 py-2.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#38BDF8] text-white font-extrabold text-[11px] flex items-center justify-center">
              AU
            </span>
            <span className="pv-display font-extrabold text-sm text-white">Audition OS</span>
          </div>
          <nav className="hidden md:flex items-center gap-4 text-xs font-semibold text-slate-300">
            <a href="#os-desktop" className="hover:text-white">Desktop OS</a>
            <a href="#bento-suite" className="hover:text-white">Hệ sinh thái</a>
            <a href="#app-store" className="hover:text-white">14 Apps</a>
            <a href="#wallet" className="hover:text-white">Vcoin &amp; FAQ</a>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {activePromo ? `PROMO +${activePromo.bonusPercent}% VC` : 'v42.0 READY'}
          </span>
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn-3d px-4 py-1.5 rounded-full text-xs font-bold">
              Mở Studio →
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-bold text-white hover:bg-white/15">
                Đăng nhập
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn-3d px-4 py-1.5 rounded-full text-xs font-bold">
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 w-full px-4 sm:px-8 lg:px-12 py-8 lg:py-12 space-y-20">
        {/* 2. Interactive Spatial OS Desktop Hero (Full-Width Centered Statement + Live Switchable OS Window + Dock) */}
        <section id="os-desktop" data-pv-animate className="w-full space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-[11px] font-mono font-bold">
                SPATIAL CREATIVE OPERATING SYSTEM · AUDITION AI 42.0
              </div>
              <h1 className="pv-display text-4xl sm:text-5xl xl:text-6xl font-extrabold leading-[1.05] text-white">
                Phòng thu 3D &amp; Video AI{' '}
                <span className="bg-gradient-to-r from-[#818CF8] via-[#F472B6] to-[#38BDF8] bg-clip-text text-transparent">
                  thế hệ hệ điều hành
                </span>
              </h1>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-btn-3d px-6 py-3.5 rounded-full text-sm font-extrabold inline-flex items-center gap-2"
              >
                <PvIcon name="play" previewId="preview10" size={16} />
                <span>{isAuthenticated ? 'Vào Không Gian Studio' : 'Khởi chạy Audition OS'}</span>
              </button>
            </div>
          </div>

          {/* Interactive Switchable OS Desktop Window */}
          <div className="pv-os-window pv-prism-ring overflow-hidden">
            {/* OS Window Titlebar with Interactive Tabs */}
            <div className="border-b border-white/10 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-950/60">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-rose-400" />
                <span className="w-3 h-3 rounded-full bg-amber-400" />
                <span className="w-3 h-3 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs font-mono font-bold text-slate-300">{activeWin.app}</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {OS_WINDOWS.map((w, idx) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => switchWindow(idx)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                      idx === activeWinIdx ? 'pv-btn-3d' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {w.app.replace('.app', '')}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Window Body */}
            <div ref={windowStageRef} className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-white/10">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-indigo-300">{activeWin.subtitle}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 text-[11px] font-mono font-bold">
                      {activeWin.badge}
                    </span>
                  </div>
                  <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white">{activeWin.title}</h2>
                  <p className="text-sm text-slate-300 leading-relaxed">{activeWin.desc}</p>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2.5">
                    {activeWin.metrics.map((m) => (
                      <div key={m.label} className="rounded-xl bg-white/5 border border-white/10 p-3">
                        <div className="text-[10px] text-slate-400 font-mono">{m.label}</div>
                        <div className="text-xs font-bold text-white mt-0.5">{m.val}</div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                    className="pv-btn-3d w-full py-3 rounded-2xl text-xs font-extrabold uppercase tracking-wider"
                  >
                    Mở {activeWin.app} Ngay →
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 relative bg-slate-950 min-h-[300px] sm:min-h-[380px]">
                <img src={activeWin.image} alt={activeWin.title} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="px-3.5 py-2 rounded-xl bg-slate-950/80 backdrop-blur border border-white/10 text-xs text-white font-semibold">
                    Render 4K · Khóa đặc trưng nhân vật Audition
                  </div>
                  <div className="px-3.5 py-2 rounded-xl bg-indigo-500/25 backdrop-blur border border-indigo-400/30 text-xs font-mono text-indigo-200 font-bold">
                    Realtime Queue 24/7
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Asymmetric Bento Showcase & Specs Collage */}
        <section id="bento-suite" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 pv-surface p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-pink-400 font-bold">COMMUNITY GALLERY</div>
                <h2 className="pv-display text-2xl font-extrabold text-white">Tác phẩm nổi bật từ cộng đồng</h2>
              </div>
              <button type="button" onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))} className="text-xs font-bold text-indigo-300 hover:text-white">
                Tạo ảnh ngay →
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {showcase.slice(0, 4).map((item, idx) => (
                <div key={`${item.author}-${idx}`} className="rounded-2xl overflow-hidden bg-slate-950 border border-white/10">
                  <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover" loading="lazy" />
                  <div className="px-2.5 py-2 text-[11px] font-bold text-indigo-300 truncate">{item.author}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
            <div className="pv-surface p-6 flex flex-col justify-between gap-4">
              <div className="text-xs font-mono text-sky-400 font-bold">WORKFLOW 4 BƯỚC</div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {[
                  { n: '01', t: 'Chọn Studio App' },
                  { n: '02', t: 'Tải ảnh & Pose' },
                  { n: '03', t: 'Render Realtime' },
                  { n: '04', t: 'Lưu ảnh 4K' },
                ].map((s) => (
                  <div key={s.n} className="rounded-xl bg-white/5 border border-white/10 p-3">
                    <span className="font-mono text-indigo-400 font-bold">{s.n}</span>
                    <div className="font-bold text-white mt-0.5">{s.t}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pv-surface p-6 flex items-center justify-between gap-4 bg-gradient-to-r from-indigo-950/80 to-fuchsia-950/70">
              <div>
                <div className="text-xs font-mono text-emerald-300 font-bold">ĐẶT LÀM VIDEO DANCE</div>
                <div className="pv-display text-lg font-extrabold text-white mt-1">Trả video trong 15–30 phút</div>
                <div className="text-xs text-slate-300 mt-1">Cam kết 24h · Hoàn Vcoin tự động nếu lỗi</div>
              </div>
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-btn-3d px-4 py-2.5 rounded-full text-xs font-bold shrink-0"
              >
                Xem mẫu
              </button>
            </div>
          </div>
        </section>

        {/* 4. OS App Store Directory (Filterable) */}
        <section id="app-store" data-pv-animate className="w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-indigo-400 font-bold">APP STORE // 14 MODULES</div>
              <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white">Tất cả ứng dụng trong Audition OS</h2>
            </div>
            <div className="pv-surface p-1 rounded-full flex flex-wrap gap-1">
              {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setToolFilter(t)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold ${
                    toolFilter === t ? 'pv-btn-3d' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video AI' : 'Chỉnh Sửa'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredTools.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-surface pv-card-3d p-4 text-left flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-pink-400 font-bold">{f.engine}</div>
                  <div className="pv-display text-sm font-bold text-white">{f.name.vi}</div>
                  <div className="text-xs text-slate-400 line-clamp-2">{f.description.vi}</div>
                </div>
                <PvIcon name="arrowRight" previewId="preview10" size={16} className="text-indigo-400 shrink-0 mt-1" />
              </button>
            ))}
          </div>
        </section>

        {/* 5. Split Wallet & FAQ */}
        <section id="wallet" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 pv-surface p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-sky-400 font-bold">VCOIN SHOP · SEPAY QR 24/7</div>
                <h2 className="pv-display text-2xl font-extrabold text-white">Bảng gói nạp tự động</h2>
              </div>
              <span className="text-xs text-emerald-300 font-semibold">Cộng Vcoin tức thì</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {packages.slice(0, 8).map((pkg: any) => {
                const vcoinAmount = pkg.vcoin ?? pkg.credits ?? 0;
                const vndPrice = pkg.price ?? pkg.price_vnd ?? 0;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                    className="rounded-2xl bg-white/5 border border-white/10 hover:border-indigo-400 p-3.5 text-left transition-all"
                  >
                    <div className="pv-display text-lg font-extrabold text-indigo-300">
                      {Number(vcoinAmount).toLocaleString('vi-VN')} VC
                    </div>
                    <div className="text-xs font-mono text-slate-300 mt-1">
                      {Number(vndPrice).toLocaleString('vi-VN')}đ
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 pv-surface p-6 space-y-3">
            <div className="text-xs font-mono text-pink-400 font-bold">FAQ</div>
            <h2 className="pv-display text-2xl font-extrabold text-white">Câu hỏi thường gặp</h2>
            <div className="space-y-2">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="rounded-xl bg-white/5 border border-white/10 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full text-left font-bold text-xs sm:text-sm text-white flex items-center justify-between gap-3"
                    >
                      <span>{item.q}</span>
                      <PvIcon name="chevronDown" previewId="preview10" size={16} className={isOpen ? 'rotate-180 text-indigo-400' : ''} />
                    </button>
                    {isOpen && <p className="text-xs text-slate-300 pt-2 leading-relaxed">{item.a}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full border-t border-white/10 bg-slate-950/70 px-4 sm:px-8 lg:px-12 py-6 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-3">
        <span className="font-bold text-white">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
        <span>Audition Spatial OS · SePay QR 24/7</span>
      </footer>
    </div>
  );
};
