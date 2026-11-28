import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [toolTab, setToolTab] = useState<'all' | 'generation' | 'video' | 'editing'>('all');

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);

  const filteredTools = features.filter((f) => (toolTab === 'all' ? true : f.toolType === toolTab));

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen relative overflow-x-hidden w-full">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={1.15} />

      {/* Full-Width Top Promo Strip */}
      <div className="relative z-20 w-full bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#EC4899] text-white py-2 px-4 sm:px-8 text-xs font-semibold flex items-center justify-center gap-2.5 text-center">
        <PvIcon name="sparkles" previewId="preview10" size={14} />
        <span>
          {activePromo
            ? `${activePromo.marqueeText || 'Sự kiện đặc biệt'} — Tặng thêm +${activePromo.bonusPercent}% Vcoin khi nạp qua SePay QR`
            : 'AUDITION AI STUDIO v42.0 · Nền tảng sáng tạo ảnh 3D, Couple, Squad 8 người & Video Motion Control 4K'}
        </span>
      </div>

      {/* Full-Width Sticky Pearl Glass Navbar */}
      <header className="sticky top-0 z-30 w-full px-4 sm:px-6 lg:px-10 xl:px-14 pt-3">
        <div className="pv-surface pv-prism-ring w-full rounded-full px-5 sm:px-7 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#0EA5E9] text-white font-extrabold text-sm flex items-center justify-center shadow-lg">
              AU
            </div>
            <div>
              <div className="pv-display font-extrabold text-base sm:text-lg leading-none bg-gradient-to-r from-[#0F172A] via-[#6366F1] to-[#EC4899] bg-clip-text text-transparent">
                AUDITION AI STUDIO
              </div>
              <div className="text-[11px] font-mono text-[#64748B] mt-0.5">Iridescent Pearl 3D · v42.0</div>
            </div>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#475569]">
            <a href="#workflow" className="hover:text-[#6366F1] transition-colors">Quy trình</a>
            <a href="#tools" className="hover:text-[#6366F1] transition-colors">14 Công cụ AI</a>
            <a href="#showcase" className="hover:text-[#6366F1] transition-colors">Tác phẩm</a>
            <a href="#pricing" className="hover:text-[#6366F1] transition-colors">Bảng giá Vcoin</a>
            <a href="#faq" className="hover:text-[#6366F1] transition-colors">Hỏi đáp</a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onEnterStudio}
                className="pv-btn-3d px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2"
              >
                <span>Vào Studio</span>
                <PvIcon name="arrowRight" previewId="preview10" size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onLogin('login')}
                  className="px-4 py-2 rounded-full bg-white/90 border border-indigo-200 text-xs font-bold text-[#0F172A] hover:border-[#6366F1] transition-colors cursor-pointer"
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => onLogin('register')}
                  className="pv-btn-3d px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Đăng ký ngay</span>
                  <PvIcon name="arrowRight" previewId="preview10" size={14} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Full-Width Main Content */}
      <main className="relative z-10 w-full px-4 sm:px-6 lg:px-10 xl:px-14 py-10 lg:py-14 space-y-20">
        {/* 1. Full-Width 12-Col 3D Hero */}
        <section data-pv-animate className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 border border-indigo-200/80 shadow-sm text-xs font-bold text-[#6366F1]">
              <PvIcon name="zap" previewId="preview10" size={14} />
              <span>THẾ HỆ STUDIO 3D MỚI NHẤT DÀNH CHO CỘNG ĐỒNG AUDITION</span>
            </div>

            <h1 className="pv-display text-4xl sm:text-5xl xl:text-7xl font-extrabold leading-[1.04] tracking-tight text-[#0F172A]">
              Thành phố vũ hội{' '}
              <span className="bg-gradient-to-r from-[#6366F1] via-[#EC4899] to-[#0EA5E9] bg-clip-text text-transparent">
                AI 3D &amp; Motion Studio
              </span>
            </h1>

            <p className="text-base md:text-lg text-[#475569] leading-relaxed max-w-2xl">
              Biến ảnh nhân vật game Audition thành chân dung 3D siêu thực 4K, ảnh Couple lãng mạn, đội hình Squad 8 người và video vũ đạo Motion Control sắc nét chỉ trong vài bước.
            </p>

            <div className="flex flex-wrap gap-2">
              {['Tạo Ảnh Đơn 3D', 'Couple Mode', 'Team 3–8 Người', 'Motion Control', 'Làm Nét 4K', 'Tách Nền Pro'].map((chip) => (
                <span key={chip} className="px-3.5 py-1.5 rounded-full bg-white/80 border border-indigo-100 text-xs font-bold text-[#334155] shadow-sm">
                  {chip}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#ffffff');
                  if (isAuthenticated) onEnterStudio();
                  else onLogin('login');
                }}
                className="pv-btn-3d px-7 py-4 rounded-full text-sm font-extrabold inline-flex items-center gap-2.5"
              >
                <PvIcon name="play" previewId="preview10" size={16} />
                <span>{isAuthenticated ? 'Mở Studio Ngay' : 'Khám Phá Studio Miễn Phí'}</span>
              </button>
              <a
                href="#tools"
                className="px-6 py-4 rounded-full bg-white/85 border border-indigo-200 text-sm font-bold text-[#0F172A] hover:border-[#6366F1] transition-all inline-flex items-center gap-2 shadow-sm"
              >
                <PvIcon name="grid" previewId="preview10" size={16} />
                <span>Xem 14 Công Cụ</span>
              </a>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              {[
                { label: 'Công cụ AI', value: '14+' },
                { label: 'Độ phân giải', value: '4K UHD' },
                { label: 'Dance Video', value: '15–30p' },
                { label: 'SePay QR', value: '24/7' },
              ].map((stat) => (
                <div key={stat.label} className="pv-surface pv-card-3d p-3.5 text-center">
                  <div className="pv-display text-xl xl:text-2xl font-extrabold text-[#6366F1]">{stat.value}</div>
                  <div className="text-[11px] font-semibold text-[#64748B] mt-0.5">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right 6-Col Layered 3D Showcase Stack */}
          <div className="lg:col-span-6 relative">
            <div className="pv-surface pv-prism-ring pv-card-3d p-4 sm:p-5 space-y-4">
              <div className="relative overflow-hidden rounded-[20px] aspect-[16/10]">
                <img
                  src="/assets/audition-characters/desktop-hero-squad-light-v2.webp"
                  alt="Audition AI Studio 3D Showcase"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/90 backdrop-blur text-[11px] font-bold text-[#6366F1] shadow">
                  4K 3D Render Engine
                </div>
                <div className="absolute bottom-3 right-3 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-[11px] font-bold shadow-lg">
                  GPT Image 2.6 · Nano Banana Pro · Kling 3.0
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3 flex items-center gap-3">
                  <img src="/assets/audition-characters/desktop-hero-couple-light-v2.webp" alt="Couple" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">Couple Mode</div>
                    <div className="text-[11px] text-[#64748B]">Chỉ từ 10 Vcoin</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-pink-50/70 border border-pink-100 p-3 flex items-center gap-3">
                  <img src="/assets/audition-characters/desktop-hero-crew-light.webp" alt="Squad" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">Squad 3–8 NV</div>
                    <div className="text-[11px] text-[#64748B]">Đồng bộ đội hình</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-sky-50/70 border border-sky-100 p-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">Motion Control</div>
                    <div className="text-[11px] text-[#64748B]">Copy Dance Mẫu</div>
                  </div>
                  <PvIcon name="video" previewId="preview10" size={20} className="text-[#0EA5E9]" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Full-Width 4-Step Pipeline */}
        <section id="workflow" data-pv-animate className="w-full space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold text-[#6366F1] uppercase">Quy trình sáng tạo 4 bước</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold mt-1">Từ ảnh nhân vật đến tác phẩm 4K</h2>
            </div>
            <p className="text-sm text-[#64748B] max-w-md">Tối ưu hoàn toàn cho người chơi Audition — không cần biết viết prompt phức tạp.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { step: '01', title: 'Chọn công cụ Studio', desc: 'Tạo ảnh đơn, Couple, Team 3–8 người, Video AI, Motion Control hoặc Chỉnh sửa ảnh.', icon: 'grid' as const },
              { step: '02', title: 'Tải ảnh & Chọn Pose', desc: 'Upload ảnh nhân vật game, chọn ảnh mẫu bố cục hoặc lấy prompt từ Thư viện mẫu.', icon: 'image' as const },
              { step: '03', title: 'Xử lý hàng đợi Realtime', desc: 'Hệ thống tự động điều phối server VIP nhanh, cập nhật tiến độ trực tiếp về trình duyệt.', icon: 'cpu' as const },
              { step: '04', title: 'Lưu & Tải về 4K', desc: 'Xem lại toàn bộ tác phẩm tại Thư viện Lịch sử và tải về chất lượng gốc sắc nét.', icon: 'award' as const },
            ].map((item) => (
              <div key={item.step} className="pv-surface pv-card-3d p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white font-mono text-xs font-bold">
                    BƯỚC {item.step}
                  </span>
                  <PvIcon name={item.icon} previewId="preview10" size={20} className="text-[#6366F1]" />
                </div>
                <h3 className="pv-display text-lg font-bold">{item.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Full-Width 14-Tool Interactive Catalog */}
        <section id="tools" data-pv-animate className="w-full space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold text-[#EC4899] uppercase">Hệ sinh thái đầy đủ</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold mt-1">
                Toàn bộ {APP_CONFIG.main_features.length} công cụ AI chuyên biệt
              </h2>
            </div>

            <div className="pv-surface p-1.5 rounded-full inline-flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: `Tất cả (${APP_CONFIG.main_features.length})` },
                  { id: 'generation', label: 'Tạo Ảnh AI' },
                  { id: 'video', label: 'Video & Motion' },
                  { id: 'editing', label: 'Chỉnh Sửa 4K' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={(e) => {
                    triggerClickRipple(e, '#6366F1');
                    setToolTab(tab.id);
                    requestAnimationFrame(() => animateModuleSwitch(toolsRef.current, 'pearl-elastic'));
                  }}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${
                    toolTab === tab.id ? 'pv-btn-3d' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div ref={toolsRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredTools.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#6366F1');
                  if (isAuthenticated) onEnterStudio();
                  else onLogin('login');
                }}
                className="pv-surface pv-card-3d p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#6366F1] text-[10px] font-mono font-bold uppercase">
                      {f.toolType}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-[#EC4899]">{f.engine}</span>
                  </div>
                  <h3 className="pv-display text-base font-bold text-[#0F172A]">{f.name.vi}</h3>
                  <p className="text-xs text-[#64748B] leading-relaxed line-clamp-2">{f.description.vi}</p>
                </div>
                <div className="text-xs font-bold text-[#6366F1] flex items-center justify-between pt-2 border-t border-indigo-100">
                  <span>Mở công cụ</span>
                  <PvIcon name="arrowRight" previewId="preview10" size={14} />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Community Showcase */}
        <section id="showcase" data-pv-animate className="w-full space-y-6">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-xs font-mono font-bold text-[#0EA5E9] uppercase">AI Showcase</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold mt-1">Tác phẩm nổi bật từ cộng đồng</h2>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {showcase.slice(0, 6).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="pv-surface pv-card-3d p-2.5 space-y-2">
                <div className="aspect-[3/4] overflow-hidden rounded-[16px]">
                  <img src={item.url} alt={item.author} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="text-xs font-bold text-[#6366F1] px-1.5 truncate">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Vcoin Shop */}
        <section id="pricing" data-pv-animate className="w-full space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold text-[#6366F1] uppercase">Vcoin Shop · SePay QR Tự Động 24/7</div>
              <h2 className="pv-display text-3xl md:text-4xl font-extrabold mt-1">Bảng gói nạp linh hoạt</h2>
            </div>
            <span className="px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              Đối soát ngân hàng tự động trong vài giây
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
                    <span className="pv-display text-2xl font-extrabold text-[#6366F1]">{Number(vcoinAmount).toLocaleString('vi-VN')} VC</span>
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
                  onClick={() => {
                    if (isAuthenticated) onEnterStudio();
                    else onLogin('login');
                  }}
                  className="pv-btn-3d py-2.5 rounded-full text-xs font-bold w-full cursor-pointer"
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
            <div className="text-xs font-mono font-bold text-[#EC4899] uppercase">Hỏi đáp nhanh</div>
            <h2 className="pv-display text-3xl font-extrabold">Câu hỏi thường gặp</h2>
            <p className="text-sm text-[#64748B]">
              Mọi thắc mắc về cách sử dụng Studio, Vcoin, bản quyền ảnh và thanh toán SePay đều được giải đáp tại đây.
            </p>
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
                    <PvIcon
                      name="chevronDown"
                      previewId="preview10"
                      size={18}
                      className={`transition-transform duration-300 ${isOpen ? 'rotate-180 text-[#6366F1]' : ''}`}
                    />
                  </button>
                  {isOpen && <p className="text-xs md:text-sm text-[#475569] pt-3 leading-relaxed">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full border-t border-indigo-200/60 bg-white/70 backdrop-blur-md px-4 sm:px-6 lg:px-10 xl:px-14 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <span className="font-bold text-[#0F172A]">{APP_CONFIG.app.name} — {APP_CONFIG.app.copyright}</span>
          <span>Hỗ trợ 24/7 · Thanh toán SePay QR · Render 4K Realtime</span>
        </div>
      </footer>
    </div>
  );
};
