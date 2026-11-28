import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { APP_CONFIG } from '../../constants';
import {
  getTutorialVideo,
  isFeatureInMaintenance,
  subscribeCheckinStatus,
  type FeatureMaintenanceConfig,
} from '../../services/economyService';
import { Feature, ViewId } from '../../types';
import { animateModalPop, animateModuleSwitch, triggerClickRipple } from './motionEngine';
import { PvIcon } from './PreviewIcons';
import { PREVIEW_THEMES, PreviewId } from './themes';

interface PreviewHomeProps {
  previewId: PreviewId;
  onSelectFeature: (feature: Feature) => void;
  onNavigate: (view: ViewId) => void;
  onOpenCheckin: () => void;
  isMaintenance?: boolean;
  maintenanceMessage?: string;
  featureMaintenance?: FeatureMaintenanceConfig | null;
}

const HERO_SLIDES = [
  {
    eyebrow: 'MOTION CONTROL SERVICE',
    title: 'Đặt Làm Video AI',
    highlight: 'Copy Dance Mẫu',
    description:
      'Chọn video Dance AI mẫu, gửi ảnh nhân vật game và nhận video chuyển động đúng theo mẫu. Xử lý từ 15–30 phút, tối đa 24 giờ.',
    buttonLabel: 'Chọn video mẫu',
    view: 'dance_video_orders' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-squad-light-v2.webp',
    imageDark: '/assets/audition-characters/desktop-hero-squad-v2.webp',
  },
  {
    eyebrow: 'AUDITION AI STUDIO v42.0',
    title: 'Tạo Ảnh & Video AI',
    highlight: 'Nhân Vật Audition 3D',
    description:
      'Studio AI dành riêng cho cộng đồng Audition: tạo ảnh nhân vật 3D sắc nét, đội hình nhiều người và video chuyển động điện ảnh.',
    buttonLabel: 'Bắt đầu tạo ảnh',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-crew-light.webp',
    imageDark: '/assets/audition-characters/desktop-hero-crew.webp',
  },
  {
    eyebrow: 'COUPLE UNIVERSE',
    title: 'Kể Câu Chuyện',
    highlight: 'Của Hai Người',
    description:
      'Ghép đôi nhân vật Audition trong những khung hình hip-hop, ánh sáng sân khấu và bố cục 3D được tối ưu tự động.',
    buttonLabel: 'Mở Couple Mode',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-couple-light-v2.webp',
    imageDark: '/assets/audition-characters/desktop-hero-couple-v2.webp',
  },
  {
    eyebrow: 'CREATIVE SQUAD',
    title: 'Khám Phá Mọi',
    highlight: 'Công Cụ AI Nổi Bật',
    description:
      'Tạo đội hình, dựng video, chỉnh sửa ảnh và quản lý toàn bộ tác phẩm trong một hệ sinh thái sáng tạo thống nhất.',
    buttonLabel: 'Xem tất cả công cụ',
    view: 'tools' as ViewId,
    imageLight: '/assets/audition-characters/desktop-hero-squad-light-v2.webp',
    imageDark: '/assets/audition-characters/desktop-hero-squad-v2.webp',
  },
];

const extractYouTubeId = (url?: string): string => {
  if (!url) return 'ba2WR8txe_c';
  const clean = url.trim();
  const match = clean.match(/(?:[?&]v=|\/embed\/|\/live\/|\/shorts\/|^https?:\/\/youtu\.be\/|\/v\/)([^&#?]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
  return 'ba2WR8txe_c';
};

export const PreviewHome: React.FC<PreviewHomeProps> = ({
  previewId,
  onSelectFeature,
  onNavigate,
  onOpenCheckin,
  isMaintenance,
  maintenanceMessage,
  featureMaintenance,
}) => {
  const theme = PREVIEW_THEMES[previewId];
  const catalogRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const [activeSlide, setActiveSlide] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | 'generation' | 'video' | 'editing'>('all');
  const [isCheckedInToday, setIsCheckedInToday] = useState(false);
  const [tutorialConfig, setTutorialConfig] = useState({
    url: 'https://www.youtube.com/watch?v=ba2WR8txe_c',
    isActive: true,
  });
  const [isPlayingTutorial, setIsPlayingTutorial] = useState(false);
  const [isCinemaOpen, setIsCinemaOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    getTutorialVideo()
      .then((cfg) => {
        if (mounted && cfg) setTutorialConfig(cfg);
      })
      .catch(() => {});

    const unsub = subscribeCheckinStatus((status) => {
      setIsCheckedInToday(Boolean(status?.isCheckedInToday));
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (heroPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  useEffect(() => {
    if (isCinemaOpen) {
      animateModalPop(modalRef.current, theme.motionPreset);
    }
  }, [isCinemaOpen, theme.motionPreset]);

  const handleCategoryChange = (cat: 'all' | 'generation' | 'video' | 'editing', e: React.MouseEvent<HTMLButtonElement>) => {
    triggerClickRipple(e, theme.accent);
    setActiveCategory(cat);
    requestAnimationFrame(() => animateModuleSwitch(catalogRef.current, theme.motionPreset));
  };

  const slide = HERO_SLIDES[activeSlide];
  const youtubeId = extractYouTubeId(tutorialConfig.url);
  const filteredFeatures = APP_CONFIG.main_features.filter((f) =>
    activeCategory === 'all' ? true : f.toolType === activeCategory
  );

  const counts = {
    all: APP_CONFIG.main_features.length,
    generation: APP_CONFIG.main_features.filter((f) => f.toolType === 'generation').length,
    video: APP_CONFIG.main_features.filter((f) => f.toolType === 'video').length,
    editing: APP_CONFIG.main_features.filter((f) => f.toolType === 'editing').length,
  };

  return (
    <div className="space-y-8 pb-8">
      {isMaintenance && (
        <div data-pv-animate className="pv-surface p-4 border-l-4 border-amber-500 flex items-center gap-3 text-sm">
          <PvIcon name="activity" previewId={previewId} size={18} />
          <span>{maintenanceMessage || 'Hệ thống đang bảo trì một số tính năng.'}</span>
        </div>
      )}

      {/* Hero Carousel */}
      <section
        data-pv-animate
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="pv-surface p-5 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center relative overflow-hidden"
      >
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="pv-badge px-3 py-1 text-[11px] font-mono uppercase">{slide.eyebrow}</span>
            <span className="pv-pill px-3 py-1 text-[11px] font-mono">
              {activeSlide + 1} / {HERO_SLIDES.length}
            </span>
          </div>

          <h1 className="pv-display text-3xl md:text-5xl leading-[1.08] tracking-tight">
            {slide.title}{' '}
            <span className="pv-accent-text block sm:inline">{slide.highlight}</span>
          </h1>

          <p className="pv-muted text-sm md:text-base max-w-xl leading-relaxed">{slide.description}</p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={(e) => {
                triggerClickRipple(e, '#ffffff');
                onNavigate(slide.view);
              }}
              className="pv-btn pv-btn-primary px-5 py-2.5 text-xs md:text-sm font-bold inline-flex items-center gap-2"
            >
              <span>{slide.buttonLabel}</span>
              <PvIcon name="arrowRight" previewId={previewId} size={15} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                triggerClickRipple(e, theme.accent);
                onNavigate('prompt_library');
              }}
              className="pv-btn pv-btn-secondary px-4 py-2.5 text-xs md:text-sm font-semibold inline-flex items-center gap-2"
            >
              <PvIcon name="book" previewId={previewId} size={15} />
              <span>Xem Prompt Mẫu</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                triggerClickRipple(e, theme.accent);
                onOpenCheckin();
              }}
              className="pv-btn pv-btn-secondary px-4 py-2.5 text-xs md:text-sm font-semibold inline-flex items-center gap-2"
            >
              <PvIcon name="calendar" previewId={previewId} size={15} />
              <span>{isCheckedInToday ? 'Đã điểm danh (+5 VC)' : 'Điểm danh nhận Vcoin'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pt-2">
            {HERO_SLIDES.map((s, idx) => (
              <button
                key={s.eyebrow}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setActiveSlide(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === activeSlide ? 'w-8 pv-accent-bg' : 'w-2.5 pv-divider opacity-50'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-[var(--pv-radius-sm)] aspect-[16/10] relative">
            <img
              src={theme.mode === 'dark' ? slide.imageDark : slide.imageLight}
              alt={slide.title}
              className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
            />
          </div>
        </div>
      </section>

      {/* Quick Launch Hubs */}
      <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: 'Tạo Ảnh AI',
            desc: 'Ảnh đơn, Couple Mode & Đội hình 3–8 nhân vật chuẩn 4K.',
            icon: 'image' as const,
            view: 'tools' as ViewId,
          },
          {
            title: 'Tạo Video AI',
            desc: 'Grok, Seedance, Kling & Motion Control chuyển động mượt mà.',
            icon: 'video' as const,
            view: 'video' as ViewId,
          },
          {
            title: 'Đặt Làm Video AI',
            desc: 'Chọn mẫu Dance Hot TikTok, xử lý nhanh 15–30 phút.',
            icon: 'film' as const,
            view: 'dance_video_orders' as ViewId,
          },
        ].map((hub) => (
          <button
            key={hub.title}
            type="button"
            onClick={(e) => {
              triggerClickRipple(e, theme.accent);
              onNavigate(hub.view);
            }}
            className="pv-surface pv-card-interactive p-5 text-left flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="pv-badge inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold">
                <PvIcon name={hub.icon} previewId={previewId} size={14} />
                <span>Studio Hub</span>
              </div>
              <h2 className="pv-display text-lg font-bold">{hub.title}</h2>
              <p className="pv-muted text-xs leading-relaxed">{hub.desc}</p>
            </div>
            <PvIcon name="chevronRight" previewId={previewId} size={18} className="shrink-0 mt-1 pv-muted" />
          </button>
        ))}
      </section>

      {/* Official Video Guide */}
      {tutorialConfig.isActive && (
        <section data-pv-animate className="pv-surface p-5 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3">
            <span className="pv-badge px-2.5 py-1 text-[11px] font-mono uppercase">Video Hướng Dẫn Chính Thức</span>
            <h2 className="pv-display text-2xl font-bold">
              Hướng dẫn tạo ảnh &amp; video 3D Audition AI
            </h2>
            <div className="flex flex-wrap gap-2">
              {['01. Chuẩn dáng Au', '02. Tối ưu Vcoin', '03. Cody CN'].map((chip) => (
                <span key={chip} className="pv-pill px-3 py-1 text-[11px] font-mono">
                  {chip}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, theme.accent);
                  setIsCinemaOpen(true);
                }}
                className="pv-btn pv-btn-secondary px-4 py-2 text-xs font-semibold inline-flex items-center gap-2"
              >
                <PvIcon name="play" previewId={previewId} size={14} />
                <span>Rạp chiếu toàn màn hình</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#ffffff');
                  onNavigate('tools');
                }}
                className="pv-btn pv-btn-primary px-4 py-2 text-xs font-bold"
              >
                Bắt đầu tạo ảnh ngay
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="aspect-video overflow-hidden rounded-[var(--pv-radius-sm)] pv-subcard relative flex items-center justify-center">
              {isPlayingTutorial ? (
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
                  title="Audition AI Tutorial"
                  className="w-full h-full border-0"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPlayingTutorial(true)}
                  className="w-full h-full relative group flex items-center justify-center"
                >
                  <img
                    src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
                    alt="Video hướng dẫn"
                    className="w-full h-full object-cover"
                  />
                  <span className="pv-btn pv-btn-primary absolute w-14 h-14 rounded-full flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                    <PvIcon name="play" previewId={previewId} size={22} />
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Full 14-Tool Catalog */}
      <section data-pv-animate className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="pv-muted text-xs font-mono uppercase">Danh mục công cụ AI</div>
            <h2 className="pv-display text-2xl md:text-3xl font-bold mt-0.5">
              Toàn bộ {counts.all} Studio chuyên biệt
            </h2>
          </div>

          <div className="pv-segmented inline-flex flex-wrap p-1 gap-1">
            {(
              [
                { id: 'all', label: `Tất cả (${counts.all})` },
                { id: 'generation', label: `Tạo Ảnh (${counts.generation})` },
                { id: 'video', label: `Tạo Video (${counts.video})` },
                { id: 'editing', label: `Chỉnh Sửa (${counts.editing})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={(e) => handleCategoryChange(tab.id, e)}
                className={`pv-seg-btn px-3 py-1.5 text-xs font-semibold ${
                  activeCategory === tab.id ? 'is-active' : ''
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={catalogRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredFeatures.map((feature) => {
            const locked = isFeatureInMaintenance(featureMaintenance, feature.id);
            return (
              <button
                key={feature.id}
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, theme.accent);
                  onSelectFeature(feature);
                }}
                className="pv-surface pv-card-interactive p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="pv-badge px-2 py-0.5 text-[10px] font-mono uppercase">
                      {feature.toolType}
                    </span>
                    <span className="pv-muted text-[11px] font-mono">
                      {locked ? 'Bảo trì' : feature.engine}
                    </span>
                  </div>
                  <h3 className="pv-display text-base font-bold leading-snug">{feature.name.vi}</h3>
                  <p className="pv-muted text-xs leading-relaxed line-clamp-3">{feature.description.vi}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t pv-divider text-xs font-bold pv-accent-text">
                  <span>{locked ? 'Tạm khóa' : 'Trải nghiệm'}</span>
                  <PvIcon name="arrowRight" previewId={previewId} size={14} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {isCinemaOpen &&
        createPortal(
          <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <div
              ref={modalRef}
              className={`pv-root pv-theme-${theme.number} pv-surface w-full max-w-4xl p-4 md:p-6 space-y-4`}
            >
              <div className="flex items-center justify-between">
                <h3 className="pv-display text-lg font-bold">Video Hướng Dẫn Audition AI</h3>
                <button
                  type="button"
                  onClick={() => setIsCinemaOpen(false)}
                  className="pv-btn pv-btn-secondary p-2"
                >
                  <PvIcon name="close" previewId={previewId} size={16} />
                </button>
              </div>
              <div className="aspect-video overflow-hidden rounded-[var(--pv-radius-sm)]">
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
                  title="Audition AI Cinema"
                  className="w-full h-full border-0"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
