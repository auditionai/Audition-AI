import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { animateModalPop, animateModuleSwitch } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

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
  const [isPlayingTutorial, setIsPlayingTutorial] = useState(false);
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const slide = HERO_SLIDES[slideIdx];
  const filtered = features.filter((f) => (cat === 'all' ? true : f.toolType === cat));

  return (
    <div className="w-full space-y-6">
      {isMaintenance && (
        <div className="pv-surface p-4 border-l-4 border-amber-400 flex items-center gap-3 text-sm font-semibold text-amber-200">
          <PvIcon name="activity" previewId="preview10" size={18} className="text-amber-400" />
          <span>{maintenanceMessage || 'Hệ thống đang bảo trì một số tính năng.'}</span>
        </div>
      )}

      {/* 1. OS Spatial Hero Stage + Integrated Video Guide */}
      <section data-pv-animate className="w-full grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 pv-os-window pv-prism-ring p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[11px] font-mono font-bold">
                {slide.eyebrow}
              </span>
              <span className="text-xs font-mono text-slate-400">{slideIdx + 1}/{HERO_SLIDES.length}</span>
            </div>
            <h1 className="pv-display text-2xl sm:text-4xl xl:text-5xl font-extrabold leading-tight text-white">
              {slide.title}{' '}
              <span className="bg-gradient-to-r from-[#818CF8] to-[#F472B6] bg-clip-text text-transparent">
                {slide.highlight}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{slide.description}</p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(slide.view)}
                className="pv-btn-3d px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2"
              >
                <span>{slide.buttonLabel}</span>
                <PvIcon name="arrowRight" previewId="preview10" size={14} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('prompt_library')}
                className="px-4 py-2.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-white hover:bg-white/15"
              >
                Prompt Mẫu
              </button>
              <button
                type="button"
                onClick={onOpenCheckin}
                className="px-4 py-2.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold"
              >
                {isCheckedInToday ? '✓ Đã điểm danh' : 'Điểm danh +5 VC'}
              </button>
            </div>
            <div className="flex gap-2 pt-1">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`h-2 rounded-full transition-all ${i === slideIdx ? 'w-8 bg-gradient-to-r from-[#6366F1] to-[#EC4899]' : 'w-2.5 bg-white/20'}`}
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[4/3] object-cover rounded-[18px] border border-white/10 shadow-xl" />
          </div>
        </div>

        {/* Official Video Guide OS Widget */}
        {tutorialConfig.isActive && (
          <div className="xl:col-span-4 pv-os-window p-5 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-pink-400 uppercase">Video Hướng Dẫn</span>
              <button
                type="button"
                onClick={() => {
                  setCinemaOpen(true);
                  requestAnimationFrame(() => animateModalPop(modalRef.current, 'pearl-elastic'));
                }}
                className="text-xs font-bold text-indigo-300 hover:text-white"
              >
                Toàn màn hình ↗
              </button>
            </div>
            <div className="aspect-video overflow-hidden rounded-[16px] bg-slate-950 relative flex items-center justify-center border border-white/10">
              {isPlayingTutorial ? (
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
                  title="Audition AI Guide"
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
                  <img src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`} alt="Tutorial" className="w-full h-full object-cover" />
                  <span className="pv-btn-3d absolute w-12 h-12 rounded-full flex items-center justify-center">
                    <PvIcon name="play" previewId="preview10" size={20} />
                  </span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['01. Chuẩn dáng Au', '02. Tối ưu Vcoin', '03. Cody CN'].map((tag) => (
                <span key={tag} className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono font-bold text-slate-300">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. Quick-Launch OS Widgets */}
      <section data-pv-animate className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { title: 'Tạo Ảnh AI 3D', desc: 'Ảnh đơn, Couple & Team 3–8 NV', icon: 'image' as const, view: 'tools' as const, badge: 'Từ 5 VC' },
          { title: 'Tạo Video AI', desc: 'Grok, Seedance, Kling & Motion', icon: 'video' as const, view: 'video' as const, badge: 'Từ 15 VC' },
          { title: 'Đặt Làm Video', desc: 'Copy Dance Hot TikTok 15–30p', icon: 'film' as const, view: 'dance_video_orders' as const, badge: '24h SLA' },
          { title: 'Lịch Sử & Kho 4K', desc: 'Quản lý tác phẩm & giao dịch', icon: 'layers' as const, view: 'gallery' as const, badge: 'Cloud R2' },
        ].map((hub) => (
          <button
            key={hub.title}
            type="button"
            onClick={() => onNavigate(hub.view)}
            className="pv-surface pv-card-3d p-5 text-left flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center">
                <PvIcon name={hub.icon} previewId="preview10" size={18} />
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-pink-500/20 border border-pink-400/30 text-pink-300 text-[10px] font-mono font-bold">
                {hub.badge}
              </span>
            </div>
            <div>
              <h2 className="pv-display text-base font-bold text-white">{hub.title}</h2>
              <p className="text-xs text-slate-400 mt-0.5">{hub.desc}</p>
            </div>
          </button>
        ))}
      </section>

      {/* 3. Full Creative Suite App Store Bento */}
      <section data-pv-animate className="w-full space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-bold text-indigo-400 uppercase">Creative Suite</div>
            <h2 className="pv-display text-2xl sm:text-3xl font-extrabold text-white">Toàn bộ {filtered.length} ứng dụng AI</h2>
          </div>

          <div className="pv-surface p-1 rounded-full flex flex-wrap gap-1">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'pearl-elastic'));
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold ${
                  cat === t ? 'pv-btn-3d' : 'text-slate-300 hover:text-white'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video AI' : 'Chỉnh Sửa'}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((f) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFeature(f)}
                className="pv-surface pv-card-3d p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-mono font-bold uppercase">
                      {f.toolType}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-pink-400">
                      {locked ? 'Bảo trì' : f.engine}
                    </span>
                  </div>
                  <h3 className="pv-display text-base font-bold text-white">{f.name.vi}</h3>
                  <p className="text-xs text-slate-400 line-clamp-2">{f.description.vi}</p>
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs font-bold text-indigo-300">
                  <span>{locked ? 'Tạm khóa' : 'Mở ứng dụng'}</span>
                  <PvIcon name="arrowRight" previewId="preview10" size={14} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {cinemaOpen &&
        createPortal(
          <div className="fixed inset-0 z-[140] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <div ref={modalRef} className="pv-root pv-theme-10 pv-os-window w-full max-w-5xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="pv-display text-lg font-bold text-white">Video Hướng Dẫn Audition AI</h3>
                <button type="button" onClick={() => setCinemaOpen(false)} className="p-2 rounded-full bg-white/10 text-white">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="aspect-video overflow-hidden rounded-[18px]">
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
