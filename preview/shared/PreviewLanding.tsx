import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { getActivePromotion, getPackages } from '../../services/economyService';
import { getShowcaseImages } from '../../services/storageService';
import { CreditPackage, PromotionCampaign } from '../../types';
import { animatePageEntrance, triggerClickRipple } from './motionEngine';
import { PvIcon } from './PreviewIcons';
import { PREVIEW_THEMES, PreviewId } from './themes';
import { ThreeStage } from './ThreeStage';

interface PreviewLandingProps {
  previewId: PreviewId;
  isAuthenticated: boolean;
  onEnterStudio: () => void;
  onLogin: (mode?: 'login' | 'register') => void;
}

const FAQ_ITEMS = [
  {
    q: 'Audition AI Studio là gì?',
    a: 'Hệ sinh thái AI chuyên biệt cho cộng đồng Audition: tạo ảnh nhân vật 3D, ảnh couple, đội hình squad, chỉnh sửa ảnh 4K và dựng video chuyển động Motion Control.',
  },
  {
    q: 'Tôi có mất phí khi sử dụng không?',
    a: 'Mỗi lượt tạo ảnh/video sử dụng Vcoin linh hoạt (từ 3 Vcoin). Bạn có thể điểm danh hằng ngày để nhận thêm Vcoin hoặc nạp gói SePay QR tự động 24/7.',
  },
  {
    q: 'Ảnh và video tạo ra có giữ được nét nhân vật không?',
    a: 'Hệ thống hỗ trợ khóa đặc trưng nhân vật từ ảnh tham chiếu kết hợp bảng pose và các model thế hệ mới như GPT Image 2.6, Nano Banana Pro, Kling & Seedance.',
  },
  {
    q: 'Làm sao để nạp Vcoin và bắt đầu ngay?',
    a: 'Chỉ cần đăng nhập, chọn mục Nạp Vcoin và quét mã QR SePay. Hệ thống tự động đối soát và cộng Vcoin trong vài giây.',
  },
];

export const PreviewLanding: React.FC<PreviewLandingProps> = ({
  previewId,
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const theme = PREVIEW_THEMES[previewId];
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [activePromo, setActivePromo] = useState<PromotionCampaign | null>(null);
  const [showcase, setShowcase] = useState<Array<{ author: string; url: string }>>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    return animatePageEntrance(rootRef.current, theme.motionPreset);
  }, [theme.motionPreset]);

  useEffect(() => {
    let mounted = true;
    Promise.all([getPackages(), getActivePromotion(), getShowcaseImages()])
      .then(([pkgs, promo, imgs]) => {
        if (!mounted) return;
        setPackages(pkgs || []);
        setActivePromo(promo || null);
        if (imgs && imgs.length > 0) {
          setShowcase(
            imgs.slice(0, 8).map((img) => ({
              author: `@${img.userName || 'Creator'}`,
              url: img.url,
            }))
          );
        }
      })
      .catch(() => {
        // Fallback silently to static showcase
      });
    return () => {
      mounted = false;
    };
  }, []);

  const fallbackShowcase = useMemo(
    () => [
      { author: '@NeoArtist', url: '/assets/audition-characters/desktop-hero-squad-v2.webp' },
      { author: '@CoupleVibe', url: '/assets/audition-characters/desktop-hero-couple-v2.webp' },
      { author: '@StageLight', url: '/assets/audition-characters/desktop-hero-crew.webp' },
      { author: '@AuditionPro', url: '/assets/audition-characters/auth-login-dark.webp' },
    ],
    []
  );

  const displayShowcase = showcase.length > 0 ? showcase : fallbackShowcase;

  return (
    <div
      ref={rootRef}
      className={`pv-root pv-theme-${theme.number} pv-landing min-h-screen relative overflow-x-hidden`}
      data-preview-layout={theme.layoutKind}
    >
      <ThreeStage sceneKind={theme.threeScene} intensity={1} />

      {/* Top Promo Marquee */}
      <div className="pv-marquee-bar relative z-20 py-2 px-4 text-xs font-mono flex items-center justify-center gap-3 text-center">
        <PvIcon name="sparkles" previewId={previewId} size={14} />
        <span>
          {activePromo
            ? `${activePromo.marqueeText || 'Sự kiện khuyến mãi'} — Tặng thêm ${activePromo.bonusPercent}% Vcoin khi nạp`
            : 'AUDITION AI STUDIO 42.0 · Tạo ảnh 3D, Couple, Squad & Video Motion Control 4K'}
        </span>
      </div>

      {/* Header */}
      <header className="relative z-20 max-w-7xl mx-auto px-4 md:px-8 pt-5 pb-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="pv-brand-mark w-10 h-10 flex items-center justify-center font-bold text-sm">
            A{theme.number}
          </div>
          <div>
            <div className="pv-display text-lg md:text-xl font-bold leading-none">AUDITION AI</div>
            <div className="pv-muted text-[11px] font-mono mt-0.5">{theme.name}</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={(e) => {
                triggerClickRipple(e, theme.accent);
                onEnterStudio();
              }}
              className="pv-btn pv-btn-primary px-4 py-2.5 text-xs md:text-sm font-bold inline-flex items-center gap-2"
            >
              <span>Vào Studio</span>
              <PvIcon name="arrowRight" previewId={previewId} size={15} />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, theme.accent);
                  onLogin('login');
                }}
                className="pv-btn pv-btn-secondary px-4 py-2 text-xs md:text-sm font-semibold"
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#ffffff');
                  onLogin('register');
                }}
                className="pv-btn pv-btn-primary px-4 py-2 text-xs md:text-sm font-bold inline-flex items-center gap-1.5"
              >
                <span>Đăng ký</span>
                <PvIcon name="arrowRight" previewId={previewId} size={14} />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-14 space-y-16 md:space-y-24">
        {/* Hero Section */}
        <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="pv-pill inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold">
              <PvIcon name="zap" previewId={previewId} size={14} />
              <span>PREVIEW {String(theme.number).padStart(2, '0')} · {theme.tagline}</span>
            </div>

            <h1 className="pv-display text-4xl sm:text-5xl md:text-6xl leading-[1.04] tracking-tight">
              Thành phố vũ hội AI Photo &amp; Video Studio
            </h1>

            <p className="pv-muted text-base md:text-lg max-w-2xl leading-relaxed">
              Biến ảnh nhân vật Audition thành tác phẩm 3D điện ảnh, ảnh Couple lãng mạn, đội hình Clan 8 người và video Dance Motion Control sắc nét chuẩn 4K.
            </p>

            <div className="flex flex-wrap gap-2">
              {['Tạo ảnh 4K', 'Ghép mặt & Pose', 'Tách nền sạch', 'Motion Control'].map((tag) => (
                <span key={tag} className="pv-badge px-3 py-1 text-xs font-medium">
                  {tag}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#ffffff');
                  if (isAuthenticated) onEnterStudio();
                  else onLogin('login');
                }}
                className="pv-btn pv-btn-primary px-6 py-3.5 text-sm md:text-base font-bold inline-flex items-center gap-2.5"
              >
                <PvIcon name="play" previewId={previewId} size={16} />
                <span>{isAuthenticated ? 'Mở Studio Ngay' : 'Khám Phá Studio'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, theme.accent);
                  onEnterStudio();
                }}
                className="pv-btn pv-btn-secondary px-5 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
              >
                <PvIcon name="grid" previewId={previewId} size={16} />
                <span>Xem 14 Công Cụ</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="pv-surface p-4 md:p-5 space-y-4">
              <div className="overflow-hidden rounded-[var(--pv-radius-sm)] aspect-[4/3] relative">
                <img
                  src={
                    theme.mode === 'dark'
                      ? '/assets/audition-characters/desktop-hero-squad-v2.webp'
                      : '/assets/audition-characters/desktop-hero-squad-light-v2.webp'
                  }
                  alt="Audition AI Studio 3D Showcase"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="pv-subcard p-3">
                  <div className="pv-display text-xl font-bold">14+</div>
                  <div className="pv-muted text-[11px]">Công cụ AI</div>
                </div>
                <div className="pv-subcard p-3">
                  <div className="pv-display text-xl font-bold">15–30p</div>
                  <div className="pv-muted text-[11px]">Dance Video</div>
                </div>
                <div className="pv-subcard p-3">
                  <div className="pv-display text-xl font-bold">24/7</div>
                  <div className="pv-muted text-[11px]">SePay QR</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Steps */}
        <section data-pv-animate className="space-y-6">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <div className="pv-muted text-xs font-mono uppercase">Quy trình 4 bước</div>
              <h2 className="pv-display text-2xl md:text-4xl font-bold mt-1">Từ ảnh game đến tác phẩm 4K</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { step: '01', title: 'Chọn công cụ', desc: 'Ảnh đơn, Couple, Team 3–8 người, Video AI hoặc Chỉnh sửa.' },
              { step: '02', title: 'Tải ảnh & Prompt', desc: 'Tải ảnh nhân vật, chọn ảnh pose mẫu hoặc dùng Thư viện Prompt.' },
              { step: '03', title: 'AI xử lý ngầm', desc: 'Hàng đợi realtime tự động điều phối server nhanh và ổn định.' },
              { step: '04', title: 'Lưu & Chia sẻ', desc: 'Xem trực tiếp tại Thư viện lịch sử và tải về chất lượng cao.' },
            ].map((item) => (
              <div key={item.step} className="pv-surface pv-card-interactive p-5 space-y-3">
                <div className="pv-badge inline-block px-2.5 py-1 text-xs font-mono font-bold">{item.step}</div>
                <h3 className="pv-display text-lg font-bold">{item.title}</h3>
                <p className="pv-muted text-xs leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 14 Tools Preview */}
        <section data-pv-animate className="space-y-6">
          <div>
            <div className="pv-muted text-xs font-mono uppercase">Hệ sinh thái công cụ</div>
            <h2 className="pv-display text-2xl md:text-4xl font-bold mt-1">Danh mục Studio nổi bật</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {APP_CONFIG.main_features.slice(0, 6).map((feature) => (
              <button
                key={feature.id}
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, theme.accent);
                  onEnterStudio();
                }}
                className="pv-surface pv-card-interactive p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="pv-badge px-2.5 py-0.5 text-[11px] font-mono uppercase">{feature.toolType}</span>
                    <span className="pv-muted text-xs font-mono">{feature.engine}</span>
                  </div>
                  <h3 className="pv-display text-lg font-bold">{feature.name.vi}</h3>
                  <p className="pv-muted text-xs leading-relaxed">{feature.description.vi}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold pv-accent-text">
                  <span>Trải nghiệm ngay</span>
                  <PvIcon name="arrowRight" previewId={previewId} size={14} />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Community Showcase */}
        <section data-pv-animate className="space-y-6">
          <div>
            <div className="pv-muted text-xs font-mono uppercase">AI Showcase</div>
            <h2 className="pv-display text-2xl md:text-4xl font-bold mt-1">Tác phẩm cộng đồng</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {displayShowcase.slice(0, 4).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="pv-surface p-2.5 space-y-2">
                <div className="aspect-[3/4] overflow-hidden rounded-[var(--pv-radius-sm)]">
                  <img src={item.url} alt={item.author} className="w-full h-full object-cover" loading="lazy" />
                </div>
                <div className="text-xs font-mono font-semibold px-1">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Vcoin Shop */}
        <section data-pv-animate className="space-y-6">
          <div>
            <div className="pv-muted text-xs font-mono uppercase">Vcoin Shop · SePay QR 24/7</div>
            <h2 className="pv-display text-2xl md:text-4xl font-bold mt-1">Bảng gói nạp linh hoạt</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(packages.length > 0
              ? packages
              : [
                  { id: '10', name: '10 Vcoin', credits: 10, price_vnd: 10000, is_popular: false },
                  { id: '50', name: '50 Vcoin', credits: 50, price_vnd: 50000, is_popular: true },
                  { id: '100', name: '100 Vcoin', credits: 100, price_vnd: 100000, is_popular: true },
                  { id: '500', name: '500 Vcoin', credits: 500, price_vnd: 500000, is_popular: false },
                ]
            )
              .slice(0, 8)
              .map((pkg: any) => (
                <div key={pkg.id} className="pv-surface pv-card-interactive p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="pv-display text-xl font-bold">{pkg.credits} Vcoin</span>
                      {pkg.is_popular && <span className="pv-badge px-2 py-0.5 text-[10px] font-bold">HOT</span>}
                    </div>
                    <div className="pv-muted text-sm font-mono">
                      {Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerClickRipple(e, '#ffffff');
                      if (isAuthenticated) onEnterStudio();
                      else onLogin('login');
                    }}
                    className="pv-btn pv-btn-primary w-full py-2.5 text-xs font-bold"
                  >
                    Mua ngay
                  </button>
                </div>
              ))}
          </div>
        </section>

        {/* FAQ */}
        <section data-pv-animate className="space-y-5 max-w-3xl">
          <h2 className="pv-display text-2xl md:text-3xl font-bold">Câu hỏi thường gặp</h2>
          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="pv-surface overflow-hidden">
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerClickRipple(e, theme.accent);
                      setOpenFaq(isOpen ? null : idx);
                    }}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-semibold text-sm md:text-base"
                  >
                    <span>{item.q}</span>
                    <PvIcon
                      name="chevronDown"
                      previewId={previewId}
                      size={18}
                      className={`transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs md:text-sm pv-muted leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t pv-divider py-8 px-4 md:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs pv-muted">
        <span>{APP_CONFIG.app.copyright}</span>
        <span>Preview {theme.number} · {theme.name}</span>
      </footer>
    </div>
  );
};
