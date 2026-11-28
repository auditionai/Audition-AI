import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const explorerRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedToolIdx, setSelectedToolIdx] = useState(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);

  const explorerTools = features.slice(0, 6);
  const activeExplorerTool = explorerTools[selectedToolIdx] || explorerTools[0];

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen relative overflow-x-hidden w-full">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={1.2} />

      {/* Full-Width OS Top Promo Bar */}
      <div className="relative z-20 w-full bg-gradient-to-r from-[#0F172A] via-[#312E81] to-[#831843] text-white py-2 px-4 sm:px-8 text-xs font-medium flex items-center justify-center gap-3 text-center">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/15 font-mono text-[10px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          OS 42.0
        </span>
        <span>
          {activePromo
            ? `${activePromo.marqueeText || 'Sự kiện đặc biệt'} — Tặng thêm +${activePromo.bonusPercent}% Vcoin khi nạp SePay QR`
            : 'AUDITION SPATIAL OS v42.0 · Hệ điều hành sáng tạo ảnh 3D, Couple, Squad 8 người & Video Motion Control 4K'}
        </span>
      </div>

      {/* Full-Width Sticky Spatial OS Menu Bar */}
      <header className="sticky top-0 z-40 w-full px-3 sm:px-6 lg:px-10 xl:px-14 pt-3">
        <div className="pv-surface pv-prism-ring w-full rounded-full px-4 sm:px-7 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#0EA5E9] text-white font-extrabold text-xs flex items-center justify-center shadow-lg">
              AU
            </div>
            <div>
              <div className="pv-display font-extrabold text-sm sm:text-base leading-none">AUDITION SPATIAL OS</div>
              <div className="text-[10px] font-mono text-[#64748B] mt-0.5">Creative Suite v42.0</div>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-1 bg-indigo-50/80 p-1 rounded-full border border-indigo-100 text-xs font-bold text-[#475569]">
            {[
              { href: '#explorer', label: 'Studio OS' },
              { href: '#workflow', label: 'Quy trình' },
              { href: '#showcase', label: 'Showcase' },
              { href: '#pricing', label: 'Gói Vcoin' },
              { href: '#faq', label: 'FAQ' },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="px-3.5 py-1.5 rounded-full hover:bg-white hover:text-[#6366F1] transition-all"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onEnterStudio}
                className="pv-btn-3d px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-2"
              >
                <span>Mở Audition OS</span>
                <PvIcon name="arrowRight" previewId="preview10" size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onLogin('login')}
                  className="px-4 py-2 rounded-full bg-white border border-indigo-200 text-xs font-bold text-[#0F172A] hover:border-[#6366F1] transition-colors cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => onLogin('register')}
                  className="pv-btn-3d px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Đăng ký</span>
                  <PvIcon name="arrowRight" previewId="preview10" size={14} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 w-full px-3 sm:px-6 lg:px-10 xl:px-14 py-8 lg:py-12 space-y-20">
        {/* 1. Hero: Left Value Prop + Right Interactive 3D Spatial OS Window */}
        <section data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-indigo-200 shadow-sm text-xs font-bold text-[#6366F1]">
              <PvIcon name="sparkles" previewId="preview10" size={14} />
              <span>HỆ ĐIỀU HÀNH SÁNG TẠO 3D CHO CỘNG ĐỒNG AUDITION</span>
            </div>

            <h1 className="pv-display text-4xl sm:text-5xl xl:text-7xl font-extrabold leading-[1.03] tracking-tight text-[#0F172A]">
              Không gian{' '}
              <span className="bg-gradient-to-r from-[#6366F1] via-[#EC4899] to-[#0EA5E9] bg-clip-text text-transparent">
                Spatial OS 3D
              </span>{' '}
              tạo ảnh &amp; video 4K
            </h1>

            <p className="text-base md:text-lg text-[#475569] leading-relaxed max-w-2xl">
              Trải nghiệm phòng thu 3D thế hệ mới: dựng chân dung nhân vật Audition 4K, ghép đôi Couple, đội hình Squad 8 người và sao chép vũ đạo Motion Control theo thời gian thực.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-btn-3d px-7 py-4 rounded-full text-sm font-extrabold inline-flex items-center gap-2.5"
              >
                <PvIcon name="play" previewId="preview10" size={16} />
                <span>{isAuthenticated ? 'Mở Studio Ngay' : 'Khởi chạy Audition OS'}</span>
              </button>
              <a
                href="#explorer"
                className="px-6 py-4 rounded-full bg-white border border-indigo-200 text-sm font-bold text-[#0F172A] hover:border-[#6366F1] transition-all inline-flex items-center gap-2 shadow-sm"
              >
                <PvIcon name="grid" previewId="preview10" size={16} />
                <span>Khám phá 14 App</span>
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {[
                { label: 'Studio Apps', value: '14+' },
                { label: 'Render Max', value: '4K UHD' },
                { label: 'Dance Video', value: '15–30p' },
                { label: 'Thanh toán', value: 'SePay 24/7' },
              ].map((s) => (
                <div key={s.label} className="pv-surface pv-card-3d p-3.5">
                  <div className="pv-display text-xl font-extrabold text-[#6366F1]">{s.value}</div>
                  <div className="text-[11px] font-semibold text-[#64748B]">{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right 6-Col Interactive 3D Spatial OS Window Mockup */}
          <div className="lg:col-span-6 relative">
            <div className="pv-os-window pv-prism-ring pv-card-3d p-4 sm:p-5 space-y-4">
              {/* OS Window Chrome */}
              <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-rose-400" />
                  <span className="w-3 h-3 rounded-full bg-amber-400" />
                  <span className="w-3 h-3 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-xs font-mono font-bold text-[#475569]">AuditionStudio.app — 4K Render</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-mono font-bold">
                  GPU READY
                </span>
              </div>

              <div className="relative overflow-hidden rounded-[20px] aspect-[16/10] bg-slate-900">
                <img
                  src="/assets/audition-characters/desktop-hero-squad-light-v2.webp"
                  alt="Audition Spatial OS Preview"
                  className="w-full h-full object-cover"
                />
                {/* Floating OS HUD Widgets inside window */}
                <div className="pv-float-slow hidden sm:flex absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md border border-white/15 text-white rounded-2xl px-3.5 py-2 items-center gap-2.5 text-xs">
                  <span className="w-2 h-2 rounded-full bg-[#38BDF8] animate-pulse" />
                  <span className="font-mono font-bold">GPT Image 2.6 · Nano Banana Pro</span>
                </div>

                <div className="hidden sm:flex absolute bottom-3 left-3 right-3 bg-slate-950/80 backdrop-blur-md border border-white/15 text-white rounded-2xl p-3 items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src="/assets/audition-characters/desktop-hero-couple-light-v2.webp" alt="Couple" className="w-10 h-10 rounded-xl object-cover" />
                    <div>
                      <div className="text-xs font-bold">Couple &amp; Squad 8 Nhân Vật</div>
                      <div className="text-[10px] text-slate-300">Khóa khuôn mặt &amp; trang phục tự động</div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-[11px] font-bold">
                    4K Ready
                  </span>
                </div>
              </div>

              {/* Bottom OS Mini Dock inside Mockup */}
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { label: 'Ảnh 3D Đơn/Đôi', cost: 'Từ 5 VC', icon: 'image' as const },
                  { label: 'Video & Motion', cost: 'Từ 15 VC', icon: 'video' as const },
                  { label: 'Làm Nét & Tách Nền', cost: '3 VC', icon: 'wand' as const },
                ].map((item) => (
                  <div key={item.label} className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#0F172A]">{item.label}</div>
                      <div className="text-[10px] font-mono text-[#6366F1] font-bold">{item.cost}</div>
                    </div>
                    <PvIcon name={item.icon} previewId="preview10" size={16} className="text-[#EC4899] shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 2. Interactive Spatial Studio Explorer (Master-Detail OS Window) */}
        <section id="explorer" data-pv-animate className="w-full space-y-6">
          <div>
            <div className="text-xs font-mono font-bold text-[#6366F1] uppercase">Interactive OS Explorer</div>
            <h2 className="pv-display text-3xl md:text-4xl font-extrabold mt-1">Khám phá từng ứng dụng trong hệ sinh thái</h2>
          </div>

          <div className="pv-os-window p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-2">
              {explorerTools.map((tool, idx) => {
                const active = idx === selectedToolIdx;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setSelectedToolIdx(idx);
                      requestAnimationFrame(() => animateModuleSwitch(explorerRef.current, 'pearl-elastic'));
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'pv-btn-3d border-transparent text-white'
                        : 'bg-white/90 border-indigo-100 text-[#0F172A] hover:border-[#6366F1]'
                    }`}
                  >
                    <div>
                      <div className={`text-[10px] font-mono uppercase ${active ? 'text-white/80' : 'text-[#6366F1]'}`}>
                        {tool.toolType} · {tool.engine}
                      </div>
                      <div className="pv-display text-base font-bold mt-0.5">{tool.name.vi}</div>
                    </div>
                    <PvIcon name="chevronRight" previewId="preview10" size={18} />
                  </button>
                );
              })}
            </div>

            <div ref={explorerRef} className="lg:col-span-7 rounded-[22px] bg-[#0F172A] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-mono">
                    APP MODULE // {activeExplorerTool?.id}
                  </span>
                  <span className="text-xs font-mono text-pink-400 font-bold">{activeExplorerTool?.engine}</span>
                </div>
                <h3 className="pv-display text-2xl sm:text-3xl font-extrabold">{activeExplorerTool?.name.vi}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{activeExplorerTool?.description.vi}</p>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <div className="text-xs text-slate-400">Độ phân giải</div>
                  <div className="font-mono font-bold text-sm mt-0.5">1K / 2K / 4K</div>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <div className="text-xs text-slate-400">Hàng đợi</div>
                  <div className="font-mono font-bold text-sm mt-0.5 text-emerald-400">Realtime</div>
                </div>
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3">
                  <div className="text-xs text-slate-400">Lưu trữ</div>
                  <div className="font-mono font-bold text-sm mt-0.5">Cloud R2</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <span className="text-xs text-slate-400">Hỗ trợ đầy đủ cả Desktop &amp; Mobile</span>
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-btn-3d px-6 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2"
                >
                  <span>Mở ứng dụng này</span>
                  <PvIcon name="arrowRight" previewId="preview10" size={14} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Asymmetric 4-Step Pipeline */}
        <section id="workflow" data-pv-animate className="w-full space-y-6">
          <h2 className="pv-display text-3xl md:text-4xl font-extrabold">Quy trình 4 bước chuẩn Studio</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { step: '01', title: 'Chọn App Studio', desc: 'Ảnh đơn, Couple, Squad 3–8 người, Video AI, Motion Control hoặc Chỉnh sửa.' },
              { step: '02', title: 'Upload & Chọn Pose', desc: 'Tải ảnh nhân vật game, chọn dáng mẫu hoặc nạp prompt từ Thư viện.' },
              { step: '03', title: 'Render Hàng Đợi', desc: 'Hệ thống tự điều phối server VIP và đồng bộ tiến độ realtime.' },
              { step: '04', title: 'Tải Tác Phẩm 4K', desc: 'Lưu trực tiếp vào Thư viện cá nhân và tải về độ nét cao.' },
            ].map((item) => (
              <div key={item.step} className="pv-surface pv-card-3d p-6 space-y-3">
                <span className="inline-block px-3 py-1 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white font-mono text-xs font-bold">
                  STEP {item.step}
                </span>
                <h3 className="pv-display text-lg font-bold">{item.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Community Showcase */}
        <section id="showcase" data-pv-animate className="w-full space-y-6">
          <h2 className="pv-display text-3xl md:text-4xl font-extrabold">Tác phẩm cộng đồng</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {showcase.slice(0, 6).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="pv-surface pv-card-3d p-2.5 space-y-2">
                <div className="aspect-[3/4] overflow-hidden rounded-[16px]">
                  <img src={item.url} alt={item.author} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="text-xs font-bold text-[#6366F1] px-1 truncate">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Vcoin Shop */}
        <section id="pricing" data-pv-animate className="w-full space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold text-[#6366F1] uppercase">Vcoin Shop · SePay QR 24/7</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold mt-1">Bảng gói nạp linh hoạt</h2>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              Tự động đối soát &amp; cộng Vcoin trong vài giây
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {packages.slice(0, 8).map((pkg: any) => {
              const vcoinAmount = pkg.vcoin ?? pkg.credits ?? 0;
              const vndPrice = pkg.price ?? pkg.price_vnd ?? 0;
              const popular = Boolean(pkg.isPopular ?? pkg.is_popular);
              return (
                <div key={pkg.id} className={`pv-surface pv-card-3d p-5 flex flex-col justify-between gap-4 ${popular ? 'pv-prism-ring' : ''}`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="pv-display text-2xl font-extrabold text-[#6366F1]">
                        {Number(vcoinAmount).toLocaleString('vi-VN')} VC
                      </span>
                      {popular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-[10px] font-bold">
                          PHỔ BIẾN
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-mono font-bold text-[#334155]">
                      {Number(vndPrice).toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                    className="pv-btn-3d py-2.5 rounded-full text-xs font-bold w-full"
                  >
                    Nạp gói này
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. FAQ */}
        <section id="faq" data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 space-y-3">
            <div className="text-xs font-mono font-bold text-[#EC4899] uppercase">FAQ</div>
            <h2 className="pv-display text-3xl font-extrabold">Câu hỏi thường gặp</h2>
          </div>
          <div className="lg:col-span-8 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="pv-surface px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full text-left font-bold text-sm md:text-base flex items-center justify-between gap-4"
                  >
                    <span>{item.q}</span>
                    <PvIcon name="chevronDown" previewId="preview10" size={18} className={`transition-transform ${isOpen ? 'rotate-180 text-[#6366F1]' : ''}`} />
                  </button>
                  {isOpen && <p className="text-xs md:text-sm text-[#475569] pt-3 leading-relaxed">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full border-t border-indigo-200/60 bg-white/75 backdrop-blur-md px-4 sm:px-6 lg:px-10 xl:px-14 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span className="font-bold text-[#0F172A]">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
          <span>Spatial OS 2.0 · Hỗ trợ 24/7 · SePay QR</span>
        </div>
      </footer>
    </div>
  );
};
