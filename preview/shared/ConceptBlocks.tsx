import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../../components/Icons';
import { APP_CONFIG } from '../../constants';
import { getShowcaseImages } from '../../services/storageService';
import type { Feature } from '../../types';
import { runScopedEntrance } from './motionEngine';
import { ThreeStage, type ThreeStagePreset } from './ThreeStage';
import type { PreviewAppContextValue } from './usePreviewApp';
import type { PreviewPageKey } from './types';
import { useSortedPackages } from './useStudioData';

/* -------------------------------------------------------------------------- */
/* 1. AUTH SCREEN (LOGIN / REGISTER / GOOGLE / GUEST)                         */
/* -------------------------------------------------------------------------- */
export const PreviewAuthView: React.FC<{
  app: PreviewAppContextValue;
  initialMode: 'login' | 'register';
  title: string;
  subtitle: string;
  threePreset?: ThreeStagePreset;
  onSuccess: () => void;
  onGuest: () => void;
}> = ({ app, initialMode, title, subtitle, threePreset, onSuccess, onGuest }) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => runScopedEntrance(boxRef.current, '.pv-auth-anim', { y: 12, stagger: 0.05 }), [mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await app.loginEmail(email.trim(), password);
        if (res?.error) throw res.error;
        app.notify('Đăng nhập thành công!', 'success');
        onSuccess();
      } else {
        const res = await app.registerEmail(email.trim(), password, displayName.trim());
        if (res?.error) throw res.error;
        app.notify('Đăng ký thành công! Vui lòng kiểm tra email hoặc đăng nhập.', 'success');
        setMode('login');
      }
    } catch (err: any) {
      setError(err?.message || 'Xác thực thất bại, vui lòng kiểm tra lại thông tin.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={boxRef}
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        alignItems: 'center',
        padding: 24,
        gap: 24,
        maxWidth: 1120,
        margin: '0 auto',
      }}
    >
      <div className="pv-auth-anim pv-surface pv-panel" style={{ position: 'relative', overflow: 'hidden', minHeight: 340, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        {threePreset && (
          <ThreeStage preset={threePreset} className="p1-hero-3d" />
        )}
        <div style={{ position: 'relative', zIndex: 2 }}>
          <span className="pv-badge">AUDITION AI STUDIO 2027</span>
          <h1 className="pv-page-title" style={{ marginTop: 14, fontSize: 'clamp(28px, 4vw, 42px)' }}>
            {title}
          </h1>
          <p className="pv-page-sub" style={{ maxWidth: 420, lineHeight: 1.6 }}>{subtitle}</p>
        </div>
        <div style={{ position: 'relative', zIndex: 2, marginTop: 24, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span className="pv-badge">14 Công cụ AI</span>
          <span className="pv-badge">Nhân vật 3D</span>
          <span className="pv-badge">Motion Control</span>
        </div>
      </div>

      <div className="pv-auth-anim pv-surface pv-panel" style={{ maxWidth: 460, width: '100%', margin: '0 auto' }}>
        <div className="pv-segmented" style={{ width: '100%', marginBottom: 18 }}>
          <button type="button" className={mode === 'login' ? 'is-active' : ''} onClick={() => setMode('login')}>
            Đăng nhập
          </button>
          <button type="button" className={mode === 'register' ? 'is-active' : ''} onClick={() => setMode('register')}>
            Đăng ký mới
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mode === 'register' && (
            <input
              type="text"
              className="pv-input"
              placeholder="Tên hiển thị"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
          <input
            type="email"
            required
            className="pv-input"
            placeholder="Email tài khoản"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            required
            className="pv-input"
            placeholder="Mật khẩu"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && <div style={{ color: '#EF4444', fontSize: 13 }}>{error}</div>}

          <button type="submit" className="pv-btn pv-btn-primary pv-btn-lg" disabled={loading}>
            {loading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập ngay' : 'Tạo tài khoản'}
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
          <button type="button" className="pv-btn pv-btn-ghost" onClick={() => void app.loginGoogle()}>
            Tiếp tục với Google
          </button>
          <button type="button" className="pv-btn pv-btn-ghost" onClick={onGuest}>
            Bỏ qua & Dùng thử (Chế độ Khách)
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. LANDING SCREEN                                                          */
/* -------------------------------------------------------------------------- */
export const PreviewLandingView: React.FC<{
  app: PreviewAppContextValue;
  brandTitle: string;
  tagline: string;
  heroClassName: string;
  threePreset?: ThreeStagePreset;
  onNavigate: (page: PreviewPageKey) => void;
}> = ({ app, brandTitle, tagline, heroClassName, threePreset, onNavigate }) => {
  const { packages } = useSortedPackages();
  const [showcase, setShowcase] = useState<any[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void getShowcaseImages().then((imgs) => setShowcase(imgs.slice(0, 6))).catch(() => {});
  }, []);

  useEffect(() => runScopedEntrance(rootRef.current, '.pv-land-anim', { y: 16, stagger: 0.06 }), []);

  const faqs = [
    { q: 'Audition AI hỗ trợ tạo tối đa bao nhiêu nhân vật?', a: 'Hỗ trợ đầy đủ từ Ảnh Đơn (1 NV), Ảnh Đôi (2 NV) đến Nhóm 3–8 nhân vật và Tạo Ảnh Tự Do.' },
    { q: 'Tôi có thể nạp Vcoin bằng hình thức nào?', a: 'Hỗ trợ nạp tự động 24/7 qua mã QR SePay và áp dụng Giftcode giảm giá trực tiếp.' },
    { q: 'Tác phẩm tạo xong lưu giữ trong bao lâu?', a: 'Ảnh/video chưa publish được lưu 7 ngày trong Lịch sử tạo; bạn có thể tải về hoặc Publish lên Showcase.' },
    { q: 'Có hỗ trợ đặt làm Video nhảy theo trend TikTok không?', a: 'Có, mục Đặt Làm Video AI cho phép chọn mẫu Dance TikTok và nhận video thành phẩm chỉ trong 15–30 phút.' },
  ];

  return (
    <div ref={rootRef} style={{ maxWidth: 1360, margin: '0 auto', padding: '18px 18px 60px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 12 }}>
        <strong style={{ fontFamily: 'var(--pv-font-display)', fontSize: 20 }}>{brandTitle}</strong>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="pv-btn pv-btn-ghost pv-btn-sm" onClick={() => onNavigate('home')}>
            Vào Studio
          </button>
          <button type="button" className="pv-btn pv-btn-primary pv-btn-sm" onClick={() => onNavigate(app.isAuthenticated ? 'home' : 'login')}>
            {app.isAuthenticated ? 'Bảng điều khiển' : 'Đăng nhập'}
          </button>
        </div>
      </header>

      <section className={`${heroClassName} pv-land-anim`}>
        {threePreset && <ThreeStage preset={threePreset} className="p1-hero-3d" />}
        <div style={{ position: 'relative', zIndex: 2, maxWidth: 720 }}>
          <span className="pv-badge">THÀNH PHỐ VŨ HỘI • AI STUDIO 2027</span>
          <h1 className="pv-page-title" style={{ marginTop: 14, fontSize: 'clamp(30px, 5vw, 52px)', lineHeight: 1.08 }}>
            {tagline}
          </h1>
          <p className="pv-page-sub" style={{ fontSize: 15, marginTop: 12, lineHeight: 1.6 }}>
            Biến ảnh nhân vật của bạn thành tác phẩm 3D sắc nét, video điện ảnh và điệu nhảy Motion Control chuẩn xác.
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
            <button type="button" className="pv-btn pv-btn-primary pv-btn-lg" onClick={() => onNavigate('home')}>
              Vào Studio Ngay
            </button>
            <button type="button" className="pv-btn pv-btn-ghost pv-btn-lg" onClick={() => onNavigate('prompt_library')}>
              Khám phá Thư viện Prompt
            </button>
          </div>
        </div>
      </section>

      {showcase.length > 0 && (
        <section className="pv-land-anim" style={{ marginTop: 28 }}>
          <h2 className="pv-panel-title" style={{ marginBottom: 14 }}>AI Showcase Cộng Đồng</h2>
          <div className="pv-media-grid">
            {showcase.map((img: any) => (
              <div key={img.id} className="pv-surface pv-media-card">
                <div className="pv-media-thumb">
                  <img src={img.url || img.image_url} alt={img.toolName || 'Showcase'} loading="lazy" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {packages.length > 0 && (
        <section className="pv-land-anim" style={{ marginTop: 32 }}>
          <h2 className="pv-panel-title" style={{ marginBottom: 14 }}>Vcoin Shop</h2>
          <div className="pv-pkg-grid">
            {packages.slice(0, 4).map((pkg) => (
              <div key={pkg.id} className="pv-surface pv-pkg-card">
                <span className="pv-badge">{pkg.isPopular ? 'HOT' : 'Vcoin'}</span>
                <h3 style={{ margin: '10px 0 4px', fontSize: 22 }}>{pkg.vcoin} Vcoin</h3>
                <p style={{ margin: '0 0 12px', color: 'var(--pv-muted)' }}>{pkg.price.toLocaleString('vi-VN')} ₫</p>
                <button type="button" className="pv-btn pv-btn-primary pv-btn-sm" onClick={() => onNavigate('topup')}>
                  Chọn gói
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="pv-land-anim" style={{ marginTop: 32 }}>
        <h2 className="pv-panel-title" style={{ marginBottom: 14 }}>Câu hỏi thường gặp</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {faqs.map((f, i) => (
            <div key={i} className="pv-surface" style={{ padding: '14px 16px' }}>
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'none',
                  border: 'none',
                  color: 'var(--pv-text)',
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span>{f.q}</span>
                <span>{openFaq === i ? '−' : '+'}</span>
              </button>
              {openFaq === i && <p style={{ margin: '10px 0 0', fontSize: 13.5, color: 'var(--pv-muted)' }}>{f.a}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. HOME DASHBOARD                                                          */
/* -------------------------------------------------------------------------- */
const HERO_SLIDES = [
  { title: 'ĐẶT LÀM VIDEO AI COPY DANCE MẪU', desc: 'Chọn điệu nhảy TikTok yêu thích, tải ảnh nhân vật và nhận video 3D sắc nét.', cta: 'Chọn video mẫu', target: 'dance_orders' as PreviewPageKey },
  { title: 'STUDIO ẢNH AUDITION 3D ĐA NHÂN VẬT', desc: 'Hỗ trợ từ Ảnh Đơn, Ảnh Đôi đến Nhóm 8 nhân vật với trợ lý tách nền & làm nét.', cta: 'Mở Studio Ảnh', target: 'image' as PreviewPageKey },
  { title: 'THƯ VIỆN CÂU LỆNH PROMPT HUB', desc: 'Hàng trăm mẫu prompt phối đồ, bối cảnh sân khấu và ánh sáng chuẩn Audition.', cta: 'Xem Prompt Mẫu', target: 'prompt_library' as PreviewPageKey },
  { title: 'ĐIỂM DANH NHẬN +5 VCOIN MỖI NGÀY', desc: 'Tích lũy chuỗi điểm danh hàng ngày để trải nghiệm miễn phí các công cụ AI.', cta: 'Điểm danh ngay', target: 'checkin' as const },
];

export const PreviewHomeView: React.FC<{
  app: PreviewAppContextValue;
  heroClassName: string;
  threePreset?: ThreeStagePreset;
  numberedCards?: boolean;
  onNavigate: (page: PreviewPageKey, opts?: { toolId?: string | null }) => void;
  onNavigateToFeature: (feature: Feature) => void;
}> = ({ app, heroClassName, threePreset, numberedCards, onNavigate, onNavigateToFeature }) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [category, setCategory] = useState<'all' | 'generation' | 'video' | 'editing'>('all');
  const [showVideoModal, setShowVideoModal] = useState(false);
  const homeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => runScopedEntrance(homeRef.current, '.pv-home-anim', { y: 12, stagger: 0.04 }), []);

  const features = APP_CONFIG.main_features.filter((f) => category === 'all' || f.toolType === category);
  const slide = HERO_SLIDES[slideIdx];

  return (
    <div ref={homeRef}>
      {/* Hero Carousel (fixed arrow layout, zero clipping) */}
      <section className={`${heroClassName} pv-home-anim`}>
        {threePreset && <ThreeStage preset={threePreset} className="p1-hero-3d" />}
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="pv-badge">STUDIO WORKSPACE • {slideIdx + 1}/{HERO_SLIDES.length}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                aria-label="Banner trước"
                className="pv-btn pv-btn-ghost pv-btn-xs"
                onClick={() => setSlideIdx((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
              >
                <Icons.ChevronLeft size={14} />
              </button>
              <button
                type="button"
                aria-label="Banner sau"
                className="pv-btn pv-btn-ghost pv-btn-xs"
                onClick={() => setSlideIdx((i) => (i + 1) % HERO_SLIDES.length)}
              >
                <Icons.ChevronRight size={14} />
              </button>
            </div>
          </div>

          <h2 className="pv-page-title" style={{ fontSize: 'clamp(22px, 3.6vw, 36px)' }}>{slide.title}</h2>
          <p className="pv-page-sub" style={{ maxWidth: 640, fontSize: 14.5, lineHeight: 1.55 }}>{slide.desc}</p>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <button
              type="button"
              className="pv-btn pv-btn-primary"
              onClick={() => (slide.target === 'checkin' ? app.setShowCheckin(true) : onNavigate(slide.target))}
            >
              {slide.cta}
            </button>
            {app.tutorialVideoUrl && (
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setShowVideoModal(true)}>
                <Icons.Video size={15} /> Video hướng dẫn A–Z
              </button>
            )}
            <button type="button" className="pv-btn pv-btn-ghost" onClick={() => app.setShowCheckin(true)}>
              Điểm danh (+5 VC)
            </button>
          </div>
        </div>
      </section>

      {/* Quick Explore 3 Cards */}
      <div className="pv-home-anim" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 24 }}>
        <button type="button" className="pv-surface pv-panel" style={{ textAlign: 'left', cursor: 'pointer', color: 'var(--pv-text)' }} onClick={() => onNavigate('image')}>
          <span className="pv-badge">HOT</span>
          <h3 className="pv-panel-title" style={{ marginTop: 10 }}>Tạo Ảnh AI 3D</h3>
          <p className="pv-panel-sub">Ảnh đơn, ảnh đôi, nhóm 3–8 nhân vật & tự do</p>
        </button>
        <button type="button" className="pv-surface pv-panel" style={{ textAlign: 'left', cursor: 'pointer', color: 'var(--pv-text)' }} onClick={() => onNavigate('video')}>
          <span className="pv-badge">VIDEO</span>
          <h3 className="pv-panel-title" style={{ marginTop: 10 }}>Tạo Video & Motion</h3>
          <p className="pv-panel-sub">Kling, Veo 3, AI Script Director & Motion Control</p>
        </button>
        <button type="button" className="pv-surface pv-panel" style={{ textAlign: 'left', cursor: 'pointer', color: 'var(--pv-text)' }} onClick={() => onNavigate('edit', { toolId: 'magic_editor_pro' })}>
          <span className="pv-badge">EDIT</span>
          <h3 className="pv-panel-title" style={{ marginTop: 10 }}>Chỉnh Sửa Ảnh AI</h3>
          <p className="pv-panel-sub">Magic Editor, Tách Nền Pro, Làm Nét 4K</p>
        </button>
      </div>

      {/* 14 AI Tools Filterable Catalog */}
      <div className="pv-home-anim">
        <div className="pv-section-head">
          <div>
            <h3 className="pv-panel-title" style={{ fontSize: 20 }}>Danh mục 14 Công cụ AI</h3>
            <p className="pv-page-sub">Chọn công cụ phù hợp để mở không gian sáng tạo.</p>
          </div>
          <div className="pv-pill-row">
            {(
              [
                ['all', 'Tất cả (14)'],
                ['generation', 'Tạo Ảnh (9)'],
                ['video', 'Video AI (2)'],
                ['editing', 'Chỉnh sửa (3)'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" className={`pv-pill ${category === k ? 'is-active' : ''}`} onClick={() => setCategory(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
          {features.map((f, idx) => {
            const locked = app.checkFeatureDisabled(f.id);
            return (
              <button
                key={f.id}
                type="button"
                disabled={locked}
                className="pv-surface pv-panel"
                style={{
                  textAlign: 'left',
                  cursor: locked ? 'not-allowed' : 'pointer',
                  color: 'var(--pv-text)',
                  opacity: locked ? 0.55 : 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
                onClick={() => onNavigateToFeature(f)}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontFamily: 'var(--pv-font-mono)', fontSize: 12, color: 'var(--pv-muted)' }}>
                      {numberedCards ? `${String(idx + 1).padStart(2, '0')}.` : f.toolType.toUpperCase()}
                    </span>
                    {locked ? (
                      <span className="pv-badge">Bảo trì</span>
                    ) : f.tag ? (
                      <span className="pv-badge">{f.tag}</span>
                    ) : null}
                  </div>
                  <strong style={{ fontSize: 15.5, display: 'block', marginBottom: 4 }}>{f.name.vi}</strong>
                  <p className="pv-panel-sub" style={{ fontSize: 12.5 }}>{f.description.vi}</p>
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--pv-accent)' }}>Mở công cụ →</span>
              </button>
            );
          })}
        </div>
      </div>

      {showVideoModal && app.tutorialVideoUrl && (
        <div role="dialog" aria-modal="true" aria-label="Video hướng dẫn" className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 780 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Video Hướng Dẫn A–Z</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setShowVideoModal(false)}>
                <Icons.X size={16} />
              </button>
            </div>
            <iframe
              src={app.tutorialVideoUrl.replace('watch?v=', 'embed/')}
              title="Hướng dẫn Audition AI"
              style={{ width: '100%', aspectRatio: '16/9', border: 'none', borderRadius: 'var(--pv-radius-sm)' }}
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
};
