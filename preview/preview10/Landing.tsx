import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

const CAPABILITY_PILLARS = [
  {
    id: 'image3d',
    title: 'Ảnh Nhân Vật 3D & Couple / Squad 8',
    tag: 'IMAGE ENGINE',
    summary: 'Dựng ảnh nhân vật Audition 3D siêu thực ở độ phân giải lên tới 4K UHD. Hỗ trợ chế độ Ảnh Đơn, Couple Mode và Đội hình Squad từ 3 đến 8 nhân vật đồng bộ khuôn mặt & trang phục.',
    models: ['GPT Image 2.5 Flare / Sunburst', 'GPT Image 2.6 Flare / Sunburst', 'Nano Banana 2 & Pro'],
    specs: ['8 Tỷ lệ khung hình (1:1 → 2.35:1)', 'Khóa đặc trưng khuôn mặt & Pose Ref', 'Từ 5 Vcoin / ảnh'],
    image: '/assets/audition-characters/desktop-hero-squad-v2.webp',
  },
  {
    id: 'videoai',
    title: 'Video AI & Đạo Diễn Kịch Bản Claude 4.6',
    tag: 'VIDEO SUITE',
    summary: 'Biến ảnh nhân vật tĩnh thành video chuyển động điện ảnh mượt mà. Tích hợp trợ lý Đạo diễn kịch bản AI (Claude Sonnet 4.6) tự động viết prompt chuyển động chuẩn xác.',
    models: ['Grok Video', 'Seedance 1080P', 'Kling AI', 'Veo 3'],
    specs: ['Tùy chỉnh thời lượng & tốc độ', 'Chọn Server VIP tối ưu hàng đợi', 'Từ 15 Vcoin / video'],
    image: '/assets/audition-characters/desktop-hero-crew.webp',
  },
  {
    id: 'motion',
    title: 'Motion Control & Đặt Làm Dance TikTok',
    tag: 'DANCE MOTION',
    summary: 'Tải lên video vũ đạo mẫu (<30s) để AI sao chép từng bước nhảy cho nhân vật của bạn, hoặc đặt trực tiếp từ kho mẫu Dance Hot TikTok được xử lý trong 15–30 phút.',
    models: ['Motion Control 2.6', 'Motion Control 3.0', 'Dịch vụ Đặt Làm Video 24h SLA'],
    specs: ['Hoàn Vcoin tự động nếu lỗi', 'Khớp chuyển động 100%', 'Từ 3–25 Vcoin'],
    image: '/assets/audition-characters/desktop-hero-couple-v2.webp',
  },
  {
    id: 'editing',
    title: 'Chỉnh Sửa Ảnh AI, Tách Nền & Làm Nét 4K',
    tag: 'PRO EDITOR',
    summary: 'Bộ 3 công cụ hậu kỳ chuyên sâu: thay trang phục/bối cảnh bằng câu lệnh, tách nền sạch giữ nguyên chi tiết tóc & phụ kiện, nâng cấp ảnh mờ lên 4K sắc nét.',
    models: ['Magic Editor Flash / Pro', 'Remove BG Pro', 'Upscale 4K Character-Lock'],
    specs: ['8 Preset chỉnh sửa nhanh', 'Giữ nguyên gương mặt gốc', 'Chỉ 3–5 Vcoin / lần'],
    image: '/assets/audition-characters/auth-login-dark.webp',
  },
];

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activePillar, setActivePillar] = useState(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);

  const pillar = CAPABILITY_PILLARS[activePillar];

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen relative overflow-x-hidden w-full">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={1.15} />

      {/* Full-Width Top Status & Promo Ribbon */}
      <div className="relative z-20 w-full bg-gradient-to-r from-indigo-950 via-fuchsia-950 to-sky-950 border-b border-white/10 text-slate-200 py-2 px-4 sm:px-8 text-xs flex items-center justify-center gap-3 text-center">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-mono text-[10px] font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          SYSTEM ONLINE · v42.0
        </span>
        <span>
          {activePromo
            ? `${activePromo.marqueeText || 'Sự kiện đặc biệt'} — Tặng thêm +${activePromo.bonusPercent}% Vcoin khi nạp SePay QR`
            : 'AUDITION SPATIAL OS · 14 Công cụ AI 3D, Couple, Squad 8 người, Video Motion Control & SePay QR 24/7'}
        </span>
      </div>

      {/* Full-Width Sticky Spatial OS Navbar */}
      <header className="sticky top-0 z-40 w-full px-3 sm:px-6 lg:px-10 xl:px-14 pt-3">
        <div className="pv-os-window w-full rounded-full px-4 sm:px-7 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#38BDF8] text-white font-extrabold text-xs flex items-center justify-center shadow-lg">
              AU
            </div>
            <div>
              <div className="pv-display font-extrabold text-sm sm:text-base leading-none text-white">
                AUDITION SPATIAL OS
              </div>
              <div className="text-[10px] font-mono text-indigo-300 mt-0.5">3D Creative Operating System</div>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-1 bg-white/5 p-1 rounded-full border border-white/10 text-xs font-bold text-slate-300">
            {[
              { href: '#capabilities', label: 'Hệ sinh thái' },
              { href: '#tools', label: '14 Công cụ' },
              { href: '#showcase', label: 'Showcase' },
              { href: '#pricing', label: 'Vcoin Shop' },
              { href: '#faq', label: 'Hỏi đáp' },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="px-3.5 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition-all"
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
                  className="px-4 py-2 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-white hover:bg-white/15 transition-colors cursor-pointer"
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
        {/* 1. Asymmetric 12-Col Spatial Hero + Interactive OS Stage */}
        <section data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-xs font-mono font-bold">
              <PvIcon name="sparkles" previewId="preview10" size={14} />
              <span>THẾ HỆ STUDIO 3D &amp; VIDEO AI CHUYÊN BIỆT CHO AUDITION</span>
            </div>

            <h1 className="pv-display text-4xl sm:text-5xl xl:text-7xl font-extrabold leading-[1.03] tracking-tight text-white">
              Kiến tạo thế giới{' '}
              <span className="bg-gradient-to-r from-[#818CF8] via-[#F472B6] to-[#38BDF8] bg-clip-text text-transparent">
                Audition 3D 4K
              </span>{' '}
              trong một hệ điều hành
            </h1>

            <p className="text-base md:text-lg text-slate-300 leading-relaxed max-w-2xl">
              Không chỉ là tạo ảnh — Audition Spatial OS kết hợp 14 công cụ chuyên sâu: dựng ảnh đơn, Couple, đội hình Squad 8 người, Đạo diễn Video AI (Claude Sonnet 4.6), Motion Control copy dance và kho Prompt mẫu cộng đồng.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-btn-3d px-7 py-4 rounded-full text-sm font-extrabold inline-flex items-center gap-2.5"
              >
                <PvIcon name="play" previewId="preview10" size={16} />
                <span>{isAuthenticated ? 'Vào Studio Ngay' : 'Khởi chạy Audition OS'}</span>
              </button>
              <a
                href="#capabilities"
                className="px-6 py-4 rounded-full bg-white/5 border border-white/15 text-sm font-bold text-white hover:bg-white/10 transition-all inline-flex items-center gap-2"
              >
                <PvIcon name="layers" previewId="preview10" size={16} />
                <span>Xem chi tiết tính năng</span>
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {[
                { label: 'Công cụ AI', value: '14 Apps', color: 'text-indigo-400' },
                { label: 'Model thế hệ mới', value: 'GPT 2.6 · Kling', color: 'text-pink-400' },
                { label: 'Độ phân giải', value: '4K UHD', color: 'text-sky-400' },
                { label: 'Nạp tự động', value: 'SePay 24/7', color: 'text-emerald-400' },
              ].map((s) => (
                <div key={s.label} className="pv-surface pv-card-3d p-3.5">
                  <div className={`pv-display text-base xl:text-lg font-extrabold ${s.color}`}>{s.value}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right 6-Col Interactive Spatial OS Studio Preview */}
          <div className="lg:col-span-6">
            <div className="pv-os-window pv-prism-ring p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-rose-400" />
                  <span className="w-3 h-3 rounded-full bg-amber-400" />
                  <span className="w-3 h-3 rounded-full bg-emerald-400" />
                  <span className="ml-2 text-xs font-mono font-bold text-slate-300">AuditionOS · Pro Studio</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10px] font-mono font-bold">
                  REALTIME QUEUE
                </span>
              </div>

              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-12 sm:col-span-8 relative overflow-hidden rounded-[18px] aspect-[16/10] bg-slate-950">
                  <img
                    src="/assets/audition-characters/desktop-hero-squad-v2.webp"
                    alt="Audition AI Studio 3D"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-3 left-3 right-3 bg-slate-950/85 backdrop-blur-md border border-white/10 rounded-xl p-2.5 flex items-center justify-between text-xs">
                    <span className="font-bold text-white">Squad 8 Nhân Vật · 4K</span>
                    <span className="font-mono text-pink-400 font-bold">GPT Image 2.6</span>
                  </div>
                </div>
                <div className="col-span-12 sm:col-span-4 flex sm:flex-col gap-3">
                  <div className="flex-1 rounded-[18px] overflow-hidden relative bg-slate-950">
                    <img src="/assets/audition-characters/desktop-hero-couple-v2.webp" alt="Couple" className="w-full h-full object-cover" />
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-bold text-white">Couple</span>
                  </div>
                  <div className="flex-1 rounded-[18px] bg-white/5 border border-white/10 p-3 flex flex-col justify-between">
                    <span className="text-[10px] font-mono text-sky-300">MOTION AI</span>
                    <span className="text-xs font-bold text-white">Copy Dance TikTok 15–30p</span>
                    <span className="text-[10px] text-emerald-400 font-mono">100% Sync</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Deep Capability Explorer (4 Core Pillars with Detailed Specs) */}
        <section id="capabilities" data-pv-animate className="w-full space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold text-indigo-400 uppercase">Kiến trúc 4 phân hệ lõi</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold text-white mt-1">
                Chi tiết công nghệ &amp; thông số vận hành
              </h2>
            </div>
            <p className="text-sm text-slate-400 max-w-md">
              Chọn từng phân hệ để xem danh sách AI Engine, độ phân giải và tính năng chuyên biệt.
            </p>
          </div>

          <div className="pv-os-window p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-2.5">
              {CAPABILITY_PILLARS.map((item, idx) => {
                const active = idx === activePillar;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePillar(idx);
                      requestAnimationFrame(() => animateModuleSwitch(detailRef.current, 'pearl-elastic'));
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'pv-btn-3d border-transparent text-white'
                        : 'bg-white/5 border-white/10 text-slate-200 hover:border-indigo-400/50'
                    }`}
                  >
                    <div>
                      <div className={`text-[10px] font-mono font-bold ${active ? 'text-white/80' : 'text-indigo-400'}`}>
                        {item.tag}
                      </div>
                      <div className="pv-display text-sm sm:text-base font-bold mt-0.5">{item.title}</div>
                    </div>
                    <PvIcon name="chevronRight" previewId="preview10" size={16} className="shrink-0" />
                  </button>
                );
              })}
            </div>

            <div ref={detailRef} className="lg:col-span-8 rounded-[22px] bg-slate-950/75 border border-white/10 p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7 space-y-4">
                <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-mono font-bold">
                  {pillar.tag}
                </span>
                <h3 className="pv-display text-2xl sm:text-3xl font-extrabold text-white">{pillar.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{pillar.summary}</p>

                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-slate-400 uppercase">AI Models tích hợp</div>
                  <div className="flex flex-wrap gap-2">
                    {pillar.models.map((m) => (
                      <span key={m} className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-sky-300">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  {pillar.specs.map((sp) => (
                    <div key={sp} className="flex items-center gap-2 text-xs text-slate-200">
                      <PvIcon name="check" previewId="preview10" size={14} className="text-emerald-400 shrink-0" />
                      <span>{sp}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="md:col-span-5 space-y-3">
                <img src={pillar.image} alt={pillar.title} className="w-full aspect-[4/3] object-cover rounded-2xl border border-white/10" />
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-btn-3d w-full py-3 rounded-full text-xs font-bold"
                >
                  Trải nghiệm phân hệ này →
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Full 14-Tool Directory */}
        <section id="tools" data-pv-animate className="w-full space-y-6">
          <h2 className="pv-display text-3xl md:text-4xl font-extrabold text-white">
            Toàn bộ {features.length} công cụ trong Audition OS
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {features.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-surface pv-card-3d p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 uppercase">{f.toolType}</span>
                    <span className="text-pink-400 font-bold">{f.engine}</span>
                  </div>
                  <h3 className="pv-display text-base font-bold text-white">{f.name.vi}</h3>
                  <p className="text-xs text-slate-400 line-clamp-2">{f.description.vi}</p>
                </div>
                <span className="text-xs font-bold text-indigo-400">Mở Studio →</span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Community Showcase */}
        <section id="showcase" data-pv-animate className="w-full space-y-6">
          <h2 className="pv-display text-3xl md:text-4xl font-extrabold text-white">Tác phẩm cộng đồng</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {showcase.slice(0, 6).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="pv-surface pv-card-3d p-2.5 space-y-2">
                <div className="aspect-[3/4] overflow-hidden rounded-[14px]">
                  <img src={item.url} alt={item.author} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="text-xs font-bold text-indigo-300 px-1 truncate">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Vcoin Shop */}
        <section id="pricing" data-pv-animate className="w-full space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold text-sky-400 uppercase">Vcoin Shop · SePay QR 24/7</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold text-white mt-1">Bảng gói nạp linh hoạt</h2>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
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
                      <span className="pv-display text-2xl font-extrabold text-indigo-300">
                        {Number(vcoinAmount).toLocaleString('vi-VN')} VC
                      </span>
                      {popular && (
                        <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-[10px] font-bold">
                          PHỔ BIẾN
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-mono font-bold text-slate-300">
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
            <div className="text-xs font-mono font-bold text-pink-400 uppercase">FAQ</div>
            <h2 className="pv-display text-3xl font-extrabold text-white">Câu hỏi thường gặp</h2>
          </div>
          <div className="lg:col-span-8 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="pv-surface px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full text-left font-bold text-sm md:text-base text-white flex items-center justify-between gap-4"
                  >
                    <span>{item.q}</span>
                    <PvIcon name="chevronDown" previewId="preview10" size={18} className={`transition-transform ${isOpen ? 'rotate-180 text-indigo-400' : ''}`} />
                  </button>
                  {isOpen && <p className="text-xs md:text-sm text-slate-300 pt-3 leading-relaxed">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full border-t border-white/10 bg-slate-950/70 backdrop-blur-md px-4 sm:px-6 lg:px-10 xl:px-14 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span className="font-bold text-white">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
          <span>Spatial OS 3.0 · Hỗ trợ 24/7 · SePay QR</span>
        </div>
      </footer>
    </div>
  );
};
