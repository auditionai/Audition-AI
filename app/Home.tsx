import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getGenerationProviderConfig, isFeatureInMaintenance } from '../services/economyService';
import { getVisibleVideoInterfaces, type VideoInterfaceId } from '../shared/providerRouting';
import { caulenhauClient, supabase } from '../services/supabaseClient';
import {
  CaulenhauSamplePrompt,
  fetchCaulenhauNewest10,
  fetchCaulenhauTop10,
  getPromptLibraryFeatureId,
  stashPromptForGenerator,
  trackPromptLibrarySampleUse,
} from '../shared/caulenhauSamples';
import { PreviewHomeComponentProps } from '../preview/shared/PreviewInstance';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animateModalPop, animateModuleSwitch } from '../preview/shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../preview/shared/usePreviewData';

const TOOL_CATEGORY_META: Record<
  string,
  { label: string; icon: 'image' | 'video' | 'settings'; iconCls: string; dotCls: string }
> = {
  generation: {
    label: 'Ảnh AI',
    icon: 'image',
    iconCls: 'bg-sky-500/12 text-sky-600 dark:text-sky-300 border-sky-500/25',
    dotCls: 'bg-sky-400',
  },
  video: {
    label: 'Video AI',
    icon: 'video',
    iconCls: 'bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/25',
    dotCls: 'bg-violet-400',
  },
  editing: {
    label: 'Edit Ảnh',
    icon: 'settings',
    iconCls: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
    dotCls: 'bg-emerald-400',
  },
};

export const Preview10Home: React.FC<PreviewHomeComponentProps> = ({
  onSelectFeature,
  onNavigate,
  onOpenCheckin,
  isMaintenance,
  maintenanceMessage,
  featureMaintenance,
}) => {
  const { isCheckedInToday, tutorialConfig, youtubeId, features } = useHomeData();
  const [slideIdx, setSlideIdx] = useState(0);
  const [cat, setCat] = useState<'all' | 'generation' | 'video' | 'editing'>('all');
  const [toolSearch, setToolSearch] = useState('');
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [visibleVideoInterfaces, setVisibleVideoInterfaces] = useState<VideoInterfaceId[]>(['tst', 'maxh3']);

  useEffect(() => {
    const syncVideoInterfaces = () => {
      void getGenerationProviderConfig()
        .then((cfg) => setVisibleVideoInterfaces(getVisibleVideoInterfaces(cfg)))
        .catch(() => {});
    };
    syncVideoInterfaces();
    window.addEventListener('pv10:provider-config-updated', syncVideoInterfaces);
    return () => window.removeEventListener('pv10:provider-config-updated', syncVideoInterfaces);
  }, []);
  const [topPrompts, setTopPrompts] = useState<CaulenhauSamplePrompt[]>([]);
  const [newestPrompts, setNewestPrompts] = useState<CaulenhauSamplePrompt[]>([]);
  const [totalPromptCount, setTotalPromptCount] = useState<number>(0);
  const [topPromptsLoading, setTopPromptsLoading] = useState<boolean>(true);
  const [isLight, setIsLight] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.querySelector('.pv-theme-10')?.getAttribute('data-pv-mode') === 'light';
  });
  const gridRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [topPromptsPaused, setTopPromptsPaused] = useState(false);
  const [newestPromptsPaused, setNewestPromptsPaused] = useState(false);

  useEffect(() => {
    const el = document.querySelector('.pv-theme-10');
    if (!el) return;
    const syncMode = () => setIsLight(el.getAttribute('data-pv-mode') === 'light');
    syncMode();
    const observer = new MutationObserver(syncMode);
    observer.observe(el, { attributes: true, attributeFilter: ['data-pv-mode'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const loadTopPrompts = async () => {
      if (!caulenhauClient) {
        if (active) setTopPromptsLoading(false);
        return;
      }
      try {
        const [top10, newest10, countRes] = await Promise.all([
          fetchCaulenhauTop10(caulenhauClient),
          fetchCaulenhauNewest10(caulenhauClient).catch(() => []),
          caulenhauClient.from('images').select('id', { count: 'exact', head: true }),
        ]);
        if (!active) return;
        setTopPrompts(top10);
        setNewestPrompts(newest10);
        if (typeof countRes?.count === 'number' && countRes.count > 0) {
          setTotalPromptCount(countRes.count);
        } else {
          setTotalPromptCount(top10.length);
        }
      } catch {
        if (active) setTopPrompts([]);
      } finally {
        if (active) setTopPromptsLoading(false);
      }
    };
    void loadTopPrompts();
    return () => {
      active = false;
    };
  }, []);

  const handleUseTopPrompt = (item: CaulenhauSamplePrompt) => {
    const featureId = getPromptLibraryFeatureId(item);
    stashPromptForGenerator(item.prompt);
    void trackPromptLibrarySampleUse(supabase, item);
    const targetFeature = features.find((f) => f.id === featureId);
    if (targetFeature) {
      onSelectFeature(targetFeature);
    } else {
      onNavigate('tools');
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const slide = HERO_SLIDES[slideIdx];
  const q = toolSearch.trim().toLowerCase();
  const filtered = features.filter((f) => {
    if (f.id === 'video_ai_gen' && !visibleVideoInterfaces.includes('tst')) return false;
    if (f.id === 'video_maxh3_gen' && !visibleVideoInterfaces.includes('maxh3')) return false;
    if (cat !== 'all' && f.toolType !== cat) return false;
    if (q) {
      return (
        f.name.vi.toLowerCase().includes(q) ||
        f.description.vi.toLowerCase().includes(q) ||
        f.engine.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const visualStudios = [
    {
      title: 'Tạo Ảnh AI 3D',
      sub: 'Nhân vật đơn, Couple & Squad 8 người',
      badge: 'Từ 5 VC',
      imageDark: '/assets/audition-characters/feature-image-ai.webp',
      imageLight: '/assets/audition-characters/feature-image-ai-light.webp',
      objectPosition: '76% 10%',
      view: 'tools' as const,
      accentRing: 'hover:border-[#0ea5ad]',
      badgeClsDark: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
      badgeClsLight: 'bg-cyan-50/95 text-[#076f77] border-cyan-500/35 shadow-sm',
    },
    ...(visibleVideoInterfaces.includes('tst')
      ? [{
          title: visibleVideoInterfaces.length > 1 ? 'Tạo Video AI (TST)' : 'Tạo Video AI',
          sub: 'Grok, Kling & Seedance điện ảnh',
          badge: 'Từ 15 VC',
          imageDark: '/assets/audition-characters/feature-video-ai.webp',
          imageLight: '/assets/audition-characters/feature-video-ai-light.webp',
          objectPosition: '78% 8%',
          view: 'video' as const,
          featureId: 'video_ai_gen',
          accentRing: 'hover:border-violet-400',
          badgeClsDark: 'bg-violet-500/25 text-violet-200 border-violet-400/40',
          badgeClsLight: 'bg-violet-50/95 text-violet-700 border-violet-400/35 shadow-sm',
        }]
      : []),
    ...(visibleVideoInterfaces.includes('maxh3')
      ? [{
          title: visibleVideoInterfaces.length > 1 ? 'Tạo Video AI (Pro)' : 'Tạo Video AI',
          sub: 'MiniMax H3, Kling V3 Pro & LTX 2.5',
          badge: 'Từ 10 VC',
          imageDark: '/assets/audition-characters/feature-video-ai.webp',
          imageLight: '/assets/audition-characters/feature-video-ai-light.webp',
          objectPosition: '78% 8%',
          view: 'video' as const,
          featureId: 'video_maxh3_gen',
          accentRing: 'hover:border-amber-400',
          badgeClsDark: 'bg-amber-500/25 text-amber-200 border-amber-400/40',
          badgeClsLight: 'bg-amber-50/95 text-amber-700 border-amber-400/35 shadow-sm',
        }]
      : []),
    {
      title: 'Edit Ảnh 4K',
      sub: 'Tách nền, nâng nét & phục hồi chi tiết',
      badge: 'Siêu tốc',
      imageDark: '/assets/audition-characters/feature-edit-ai.webp',
      imageLight: '/assets/audition-characters/feature-edit-ai-light.webp',
      objectPosition: '76% 10%',
      view: 'tools' as const,
      accentRing: 'hover:border-emerald-400',
      badgeClsDark: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40',
      badgeClsLight: 'bg-emerald-50/95 text-emerald-700 border-emerald-400/35 shadow-sm',
      selectEditTool: true,
    },
    {
      title: 'Motion Control',
      sub: 'Nhân vật nhảy theo video mẫu AI',
      badge: 'HOT',
      imageDark: '/assets/audition-characters/desktop-hero-couple-v2.webp',
      imageLight: '/assets/audition-characters/desktop-hero-couple-light-v2.webp',
      objectPosition: '76% 10%',
      view: 'video' as const,
      featureId: 'motion_control_gen',
      accentRing: 'hover:border-amber-400',
      badgeClsDark: 'bg-amber-500/25 text-amber-200 border-amber-400/40',
      badgeClsLight: 'bg-amber-50/95 text-amber-700 border-amber-400/35 shadow-sm',
    },
    {
      title: 'Đặt làm video AI',
      sub: 'Nhảy theo video mẫu TikTok & theo yêu cầu',
      badge: 'Từ 50 VC',
      imageDark: '/assets/audition-characters/desktop-hero-crew.webp',
      imageLight: '/assets/audition-characters/desktop-hero-crew-light.webp',
      objectPosition: '72% 10%',
      view: 'dance_video_orders' as const,
      accentRing: 'hover:border-pink-400',
      badgeClsDark: 'bg-pink-500/25 text-pink-200 border-pink-400/40',
      badgeClsLight: 'bg-pink-50/95 text-pink-700 border-pink-400/35 shadow-sm',
    },
  ];

  const handleStudioClick = (studio: (typeof visualStudios)[number]) => {
    if ('featureId' in studio && studio.featureId) {
      const targetFeature = features.find((f) => f.id === studio.featureId);
      if (targetFeature) {
        onSelectFeature(targetFeature);
        return;
      }
    }
    if (studio.selectEditTool) {
      const editTool = features.find((f) => f.toolType === 'editing');
      if (editTool) {
        onSelectFeature(editTool);
        return;
      }
    }
    onNavigate(studio.view);
  };

  return (
    <div className="w-full p-4 sm:p-6 space-y-7">
      {isMaintenance && (
        <div className="tst-card rounded-2xl p-4 border-l-4 border-amber-500 flex items-center gap-3 text-sm text-[var(--pv-text)]">
          <PvIcon name="activity" previewId="preview10" size={18} className="text-amber-500 shrink-0" />
          <span>{maintenanceMessage || 'Hệ thống đang bảo trì một số tính năng.'}</span>
        </div>
      )}

      {/* 1. Full-Bleed Cinematic Hero Canvas */}
      <section
        data-pv-animate
        data-tour-id="desktop.home.hero"
        className={`pv-seasonal-banner relative rounded-[22px] md:rounded-[28px] overflow-hidden border min-h-[196px] sm:min-h-[260px] md:min-h-[400px] lg:min-h-[430px] flex flex-col justify-between transition-colors ${
          isLight
            ? 'border-[#cfd9e2] shadow-[0_18px_44px_-18px_rgba(15,23,42,0.18)] bg-[#f4f9fc]'
            : 'border-[var(--pv-border-strong)] shadow-2xl bg-[#0b111c]'
        }`}
      >
        {/* Adaptive Landscape Artwork Stage (Desktop & Mobile): anchored right at exact banner height so heads/faces/people are NEVER cropped */}
        <div className="flex absolute inset-0 justify-end pointer-events-none select-none overflow-hidden">
          <img
            key={`hero-${isLight ? slide.imageLight : slide.imageDark}`}
            src={isLight ? slide.imageLight : slide.imageDark}
            alt={slide.title}
            className="h-full w-auto max-w-none object-contain object-right transition-opacity duration-500"
          />
        </div>

        {/* Directional Left-to-Right Scrim: readable copy on left, crisp uncropped characters on right */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${
            isLight
              ? 'bg-gradient-to-r from-[#f4f9fc] via-[#f4f9fc]/90 via-46% to-transparent to-72%'
              : 'bg-gradient-to-r from-[#0b111c] via-[#0b111c]/88 via-46% to-transparent to-72%'
          }`}
        />

        {/* Top Bar inside Hero */}
        <div className="relative z-10 px-3.5 pt-3 sm:p-6 lg:p-7 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 md:px-3.5 md:py-1.5 rounded-full backdrop-blur-md border text-[9.5px] md:text-[11px] font-extrabold tracking-wider uppercase ${
              isLight
                ? 'bg-[#d6f0f3]/90 border-[#076f77]/25 text-[#076f77] shadow-sm'
                : 'bg-black/45 border-white/15 text-[#67e8f9]'
            }`}
          >
            <span className="tst-active-dot" />
            {slide.eyebrow}
          </span>

          {/* Slide Dots */}
          <div className="flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-2.5 md:py-1.5 rounded-full backdrop-blur-md border border-white/15 bg-black/25">
            {HERO_SLIDES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Banner ${idx + 1}`}
                onClick={() => setSlideIdx(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx ? 'w-4 md:w-5 bg-[#22d3ee]' : 'w-1.5 bg-white/50 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Bottom Copy + Actions */}
        <div className="relative z-10 px-3.5 pb-3.5 pt-3 sm:p-6 lg:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 sm:space-y-2.5 md:space-y-3 max-w-[60%] sm:max-w-[58%] md:max-w-xl">
            <h1
              className={`pv-display text-[17px] sm:text-3xl lg:text-5xl font-extrabold leading-[1.12] tracking-tight ${
                isLight ? 'text-[#0f172a]' : 'text-white'
              }`}
            >
              {slide.title}{' '}
              <span className={`block sm:inline ${isLight ? 'text-[#076f77]' : 'text-[#22d3ee]'}`}>
                {slide.highlight}
              </span>
            </h1>
            <p className={`text-[11px] sm:text-sm leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none max-w-lg ${isLight ? 'text-[#334155] font-medium' : 'text-slate-300'}`}>
              {slide.description}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 sm:pt-1">
              <button
                type="button"
                onClick={() => onNavigate(slide.view)}
                className="tst-btn-cyan px-3.5 py-1.5 sm:px-6 sm:py-3 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 sm:gap-2 shadow-lg cursor-pointer"
              >
                <span>{slide.buttonLabel}</span>
                <span>→</span>
              </button>
            </div>
          </div>

          {/* Floating Engine Strip */}
          <div className={`hidden xl:flex flex-col items-end gap-1.5 text-[11px] pv-mono ${isLight ? 'text-[#0f172a]' : 'text-slate-300'}`}>
            <span
              className={`px-3 py-1.5 rounded-full backdrop-blur-md border font-semibold ${
                isLight ? 'bg-white/85 border-[#cfd9e2] shadow-sm' : 'bg-black/45 border-white/10'
              }`}
            >
              ⚡ GPT Image 2.6 · Nano Banana 3
            </span>
            <span
              className={`px-3 py-1.5 rounded-full backdrop-blur-md border font-semibold ${
                isLight ? 'bg-white/85 border-[#cfd9e2] shadow-sm' : 'bg-black/45 border-white/10'
              }`}
            >
              🎬 MiniMax H3 · Kling · Seedance
            </span>
          </div>
        </div>
      </section>

      {/* 2. Top 10 CauLenhAu Prompts Showcase */}
      {(topPromptsLoading || topPrompts.length > 0) && (
        <section
          data-pv-animate
          className="tst-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-[#22d3ee]/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--pv-accent-soft)] border border-[#22d3ee]/30 text-[var(--pv-accent-deep)] text-xs font-extrabold">
              <span className="tst-active-dot" />
              <span>Top 10 Tuyển Chọn Hôm Nay</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('prompt_library')}
                className="px-3 py-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#22d3ee]/60 text-[11px] font-bold text-[var(--pv-accent-deep)] cursor-pointer transition"
              >
                Xem tất cả →
              </button>
            </div>
          </div>

          {topPromptsLoading ? (
            <div className="flex gap-3.5 overflow-hidden">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="shrink-0 w-[172px] sm:w-[196px] lg:w-[214px] aspect-[3/4] rounded-2xl bg-[var(--pv-panel)] animate-pulse border border-[var(--pv-border)]"
                />
              ))}
            </div>
          ) : (
            <div
              className="overflow-hidden py-1"
              onMouseEnter={() => setTopPromptsPaused(true)}
              onMouseLeave={() => setTopPromptsPaused(false)}
            >
              <style>{`
                @keyframes pv10-marquee-ltr {
                  0% { transform: translate3d(-50%, 0, 0); }
                  100% { transform: translate3d(0%, 0, 0); }
                }
                @keyframes pv10-marquee-rtl {
                  0% { transform: translate3d(0%, 0, 0); }
                  100% { transform: translate3d(-50%, 0, 0); }
                }
              `}</style>
              <div
                className="flex w-max"
                style={{
                  animation: 'pv10-marquee-ltr 42s linear infinite',
                  animationPlayState: topPromptsPaused ? 'paused' : 'running',
                  willChange: 'transform',
                }}
              >
                {[0, 1].map((dupIdx) => (
                  <div key={dupIdx} className="flex gap-3.5 pr-3.5 shrink-0">
                    {topPrompts.map((item, idx) => (
                      <button
                        key={`${dupIdx}-${item.id}`}
                        type="button"
                        onClick={() => handleUseTopPrompt(item)}
                        title={item.prompt}
                        className="group relative shrink-0 w-[172px] sm:w-[196px] lg:w-[214px] aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--pv-border)] hover:border-[#22d3ee]/70 bg-[var(--pv-panel)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer text-left"
                      >
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={`HOT ${idx + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (item.thumbnail_url && img.src !== item.thumbnail_url) {
                                img.src = item.thumbnail_url;
                                return;
                              }
                              setTopPrompts((prev) => prev.filter((candidate) => candidate.id !== item.id));
                            }}
                            className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[var(--pv-muted)]">
                            <PvIcon name="image" previewId="preview10" size={20} />
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

                        {/* Top-left HOT badge */}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white text-[10px] font-extrabold inline-flex items-center gap-1.5 pv-mono">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                          HOT {idx + 1}
                        </span>

                        {/* Bottom-left count + hover CTA */}
                        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1">
                          <span className="px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[#67e8f9] text-[10px] font-bold inline-flex items-center gap-1 pv-mono">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            {(item.views ?? item.total_use_count ?? 0) > 0
                              ? (item.views ?? item.total_use_count ?? 0).toLocaleString('vi-VN')
                              : 'Mới'}
                          </span>

                          <span className="px-2 py-0.5 rounded-full bg-[#22d3ee] text-[#04212a] text-[10px] font-extrabold opacity-0 group-hover:opacity-100 transition-opacity">
                            Dùng
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2B. Top 10 Câu Lệnh Mới Nhất (CauLenhAu) */}
      {(topPromptsLoading || newestPrompts.length > 0) && (
        <section
          data-pv-animate
          className="tst-card rounded-3xl p-4 sm:p-5 space-y-3.5 border border-emerald-400/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-400/35 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
              <span>Top 10 Câu Lệnh Mới Nhất</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('prompt_library')}
                className="px-3 py-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-emerald-400/60 text-[11px] font-bold text-[var(--pv-accent-deep)] cursor-pointer transition"
              >
                Xem tất cả →
              </button>
            </div>
          </div>

          {topPromptsLoading ? (
            <div className="flex gap-3.5 overflow-hidden">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="shrink-0 w-[172px] sm:w-[196px] lg:w-[214px] aspect-[3/4] rounded-2xl bg-[var(--pv-panel)] animate-pulse border border-[var(--pv-border)]"
                />
              ))}
            </div>
          ) : (
            <div
              className="overflow-hidden py-1"
              onMouseEnter={() => setNewestPromptsPaused(true)}
              onMouseLeave={() => setNewestPromptsPaused(false)}
            >
              <div
                className="flex w-max"
                style={{
                  animation: 'pv10-marquee-rtl 44s linear infinite',
                  animationPlayState: newestPromptsPaused ? 'paused' : 'running',
                  willChange: 'transform',
                }}
              >
                {[0, 1].map((dupIdx) => (
                  <div key={dupIdx} className="flex gap-3.5 pr-3.5 shrink-0">
                    {newestPrompts.map((item, idx) => (
                      <button
                        key={`${dupIdx}-new-${item.id}`}
                        type="button"
                        onClick={() => handleUseTopPrompt(item)}
                        title={item.prompt}
                        className="group relative shrink-0 w-[172px] sm:w-[196px] lg:w-[214px] aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--pv-border)] hover:border-emerald-400/70 bg-[var(--pv-panel)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer text-left"
                      >
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={`NEW ${idx + 1}`}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (item.thumbnail_url && img.src !== item.thumbnail_url) {
                                img.src = item.thumbnail_url;
                                return;
                              }
                              setNewestPrompts((prev) => prev.filter((candidate) => candidate.id !== item.id));
                            }}
                            className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[var(--pv-muted)]">
                            <PvIcon name="image" previewId="preview10" size={20} />
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

                        {/* Top-left NEW badge */}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-emerald-400/35 text-white text-[10px] font-extrabold inline-flex items-center gap-1.5 pv-mono">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          NEW {idx + 1}
                        </span>

                        {/* Bottom-left views + hover CTA */}
                        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1">
                          <span className="px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 pv-mono">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            {(item.views ?? item.total_use_count ?? 0) > 0
                              ? (item.views ?? item.total_use_count ?? 0).toLocaleString('vi-VN')
                              : 'Mới'}
                          </span>

                          <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-[#04212a] text-[10px] font-extrabold opacity-0 group-hover:opacity-100 transition-opacity">
                            Dùng
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Promo Strip: Nhận Vcoin Miễn Phí */}
      <button
        type="button"
        onClick={() => onNavigate('free_vcoin')}
        className="w-full text-left tst-card rounded-2xl p-4 border border-emerald-500/35 bg-gradient-to-r from-emerald-500/10 via-[var(--pv-surface)] to-[#0ea5ad]/10 hover:border-emerald-500/60 transition-all flex items-center justify-between gap-3 cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 flex items-center justify-center shrink-0">
            <PvIcon name="gift" previewId="preview10" size={18} />
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-[var(--pv-text)] truncate">
              Nhận Vcoin Miễn Phí — Bookmark, Điểm danh, Mời bạn &amp; Mốc nạp
            </div>
            <div className="text-[11px] sm:text-xs text-[var(--pv-muted)] truncate">
              Hoàn thành nhiệm vụ hoặc mời bạn bè nhận 10% hoa hồng trọn đời + thưởng mốc lớn.
            </div>
          </div>
        </div>
        <span className="tst-btn-teal px-3.5 py-2 text-xs font-extrabold shrink-0 whitespace-nowrap">
          Nhận ngay →
        </span>
      </button>

      {/* 3. Visual Studio Showcase (4 Artwork-Backed Cards) */}
      <section data-pv-animate className="tst-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="pv-display text-lg sm:text-xl font-extrabold text-[var(--pv-text)]">
              Không gian sáng tạo chính
            </h2>
            <p className="text-xs text-[var(--pv-muted)]">
              Chọn studio phù hợp để bắt đầu tạo ảnh, dựng video hoặc chỉnh sửa nhân vật 4K.
            </p>
          </div>
        </div>

        <div
          data-tour-id="desktop.home.features"
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            visualStudios.length >= 5 ? 'lg:grid-cols-3 xl:grid-cols-5' : 'xl:grid-cols-4'
          } gap-4`}
        >
          {visualStudios.map((studio) => (
            <button
              key={studio.title}
              type="button"
              onClick={() => handleStudioClick(studio)}
              className={`group relative h-56 rounded-2xl overflow-hidden border ${
                isLight ? 'border-[#cfd9e2] bg-white shadow-sm' : 'border-[var(--pv-border)] bg-[#0e1522] shadow-md'
              } ${studio.accentRing} text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-xl cursor-pointer`}
            >
              <img
                src={isLight ? studio.imageLight : studio.imageDark}
                alt={studio.title}
                style={{ objectPosition: studio.objectPosition }}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div
                className={`absolute inset-0 ${
                  isLight
                    ? 'bg-gradient-to-t from-white/95 via-white/30 to-transparent'
                    : 'bg-gradient-to-t from-[#070b14]/95 via-[#070b14]/45 to-black/15'
                }`}
              />

              <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2.5 py-0.5 rounded-full border backdrop-blur-md text-[10px] font-extrabold pv-mono ${
                      isLight ? studio.badgeClsLight : studio.badgeClsDark
                    }`}
                  >
                    {studio.badge}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-full backdrop-blur-md flex items-center justify-center transition-all text-xs font-bold ${
                      isLight
                        ? 'bg-white/90 text-[#0f172a] border border-[#cfd9e2] shadow-sm group-hover:bg-[#0ea5ad] group-hover:text-white group-hover:border-[#0ea5ad]'
                        : 'bg-white/15 text-white opacity-80 group-hover:opacity-100 group-hover:bg-[#22d3ee] group-hover:text-[#04212a]'
                    }`}
                  >
                    →
                  </span>
                </div>

                <div
                  className={
                    isLight
                      ? 'rounded-xl bg-white/80 backdrop-blur-md border border-white/70 px-3 py-2 shadow-sm'
                      : ''
                  }
                >
                  <div
                    className={`pv-display text-base font-extrabold transition-colors ${
                      isLight
                        ? 'text-[#0f172a] group-hover:text-[#076f77]'
                        : 'text-white group-hover:text-[#67e8f9]'
                    }`}
                  >
                    {studio.title}
                  </div>
                  <div className={`text-xs mt-0.5 line-clamp-1 ${isLight ? 'text-[#475569]' : 'text-slate-300'}`}>
                    {studio.sub}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Sleek Compact Tool Dock */}
      <section data-pv-animate className="tst-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
              Công cụ chuyên sâu
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-extrabold pv-mono">
              {filtered.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={toolSearch}
              onChange={(e) => setToolSearch(e.target.value)}
              placeholder="Tìm công cụ..."
              className="w-full sm:w-48 h-9 px-3.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-xs text-[var(--pv-text)] outline-none"
            />

            <div className="flex flex-wrap p-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)]">
              {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setCat(t);
                    requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'monolith-precision'));
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    cat === t
                      ? 'bg-[var(--pv-surface)] text-[var(--pv-accent-deep)] shadow-sm'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video AI' : 'Edit Ảnh'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--pv-muted)]">
            Không tìm thấy công cụ nào phù hợp với "{toolSearch}".
          </div>
        ) : (
          <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {filtered.map((f) => {
              const locked = isFeatureInMaintenance(featureMaintenance, f.id);
              const meta = TOOL_CATEGORY_META[f.toolType] || TOOL_CATEGORY_META.generation;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFeature(f)}
                  className="group rounded-2xl p-3.5 border border-[var(--pv-border)] bg-[var(--pv-panel)]/70 hover:bg-[var(--pv-surface)] hover:border-[#22d3ee]/60 text-left flex items-center gap-3 transition-all cursor-pointer"
                >
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${meta.iconCls}`}>
                    <PvIcon name={meta.icon} previewId="preview10" size={16} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="pv-display text-xs sm:text-sm font-extrabold text-[var(--pv-text)] truncate group-hover:text-[var(--pv-accent-deep)] transition-colors">
                        {f.name.vi}
                      </h3>
                      {locked && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold shrink-0">
                          Bảo trì
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--pv-muted)] truncate mt-0.5">{f.description.vi}</p>
                  </div>

                  <span className="text-[var(--pv-dim)] group-hover:text-[var(--pv-accent-deep)] group-hover:translate-x-0.5 transition-all text-xs font-bold shrink-0">
                    →
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Minimal Bottom Action Strip */}
      <section
        data-pv-animate
        className="tst-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-[#0ea5ad]/10 via-transparent to-violet-500/10"
      >
        <div className="space-y-1">
          <div className="pv-display text-sm sm:text-base font-extrabold text-[var(--pv-text)]">
            Cần ý tưởng Prompt đẹp hoặc thêm Vcoin sáng tạo?
          </div>
          <p className="text-xs text-[var(--pv-muted)]">
            Khám phá kho Prompt mẫu chuẩn Audition 3D hoặc nạp Vcoin tự động qua SePay QR trong vài giây.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('prompt_library')}
            className="h-9 px-4 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] hover:border-[#22d3ee]/60 text-xs font-bold text-[var(--pv-text)] transition cursor-pointer"
          >
            Thư viện Prompt
          </button>
          <button
            type="button"
            onClick={() => onNavigate('topup')}
            className="h-9 px-5 rounded-full tst-btn-cyan text-xs font-extrabold cursor-pointer"
          >
            Nạp Vcoin ngay →
          </button>
        </div>
      </section>

      {cinemaOpen &&
        createPortal(
          <div className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              ref={modalRef}
              className="pv-root pv-theme-10 tst-card rounded-3xl w-full max-w-5xl p-5 space-y-4"
              data-pv-mode={isLight ? 'light' : 'dark'}
            >
              <div className="flex items-center justify-between">
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                  Video Hướng Dẫn Audition AI
                </h3>
                <button
                  type="button"
                  onClick={() => setCinemaOpen(false)}
                  className="p-2 rounded-full border border-[var(--pv-border)] text-[var(--pv-text)] cursor-pointer"
                >
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="aspect-video rounded-2xl overflow-hidden border border-[var(--pv-border)]">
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
