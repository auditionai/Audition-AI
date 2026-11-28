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
    <div className="w-full space-y-5">
      {isMaintenance && (
        <div className="pv-panel rounded-xl p-3.5 border-l-4 border-[#FF5C00] flex items-center gap-3 text-sm text-amber-200">
          <PvIcon name="activity" previewId="preview10" size={18} className="text-[#FF5C00]" />
          <span>{maintenanceMessage || 'Hệ thống đang bảo trì một số tính năng.'}</span>
        </div>
      )}

      {/* 1. OS Control Center Bento */}
      <section data-pv-animate className="w-full grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Featured Stage Card (7 cols) */}
        <div className="xl:col-span-7 pv-panel rounded-2xl p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-7 space-y-3.5">
            <div className="flex items-center justify-between pv-mono text-[10px]">
              <span className="px-2 py-0.5 rounded bg-[#FF5C00]/12 border border-[#FF5C00]/35 text-[#FF5C00] font-bold">
                {slide.eyebrow}
              </span>
              <span className="text-[#6B7280]">0{slideIdx + 1} / 0{HERO_SLIDES.length}</span>
            </div>
            <h1 className="pv-display text-2xl sm:text-3xl font-extrabold leading-tight text-white">
              {slide.title} — <span className="text-[#FF5C00]">{slide.highlight}</span>
            </h1>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">{slide.description}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={() => onNavigate(slide.view)} className="pv-btn-accent px-4 py-2 rounded-xl text-xs">
                {slide.buttonLabel} →
              </button>
              <button type="button" onClick={onOpenCheckin} className="pv-btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold text-emerald-400">
                {isCheckedInToday ? '✓ Đã điểm danh' : '+5 Vcoin'}
              </button>
            </div>
            <div className="flex gap-1.5">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`h-1.5 rounded-full transition-all ${i === slideIdx ? 'w-8 bg-[#FF5C00]' : 'w-3 bg-white/15'}`}
                />
              ))}
            </div>
          </div>

          <div className="md:col-span-5">
            <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[4/3] rounded-xl object-cover border border-white/10" />
          </div>
        </div>

        {/* Right Bento: PiP Video Manual + 2x2 Quick Actions (5 cols) */}
        <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
          {tutorialConfig.isActive && (
            <div className="pv-panel rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between pv-mono text-[10px]">
                <span className="text-[#FF5C00] font-bold">VIDEO_MANUAL.MOV</span>
                <button
                  type="button"
                  onClick={() => {
                    setCinemaOpen(true);
                    requestAnimationFrame(() => animateModalPop(modalRef.current, 'monolith-precision'));
                  }}
                  className="text-[#9CA3AF] hover:text-white"
                >
                  Toàn màn hình ↗
                </button>
              </div>
              <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/10 relative flex items-center justify-center">
                {isPlayingTutorial ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
                    title="Audition AI Guide"
                    className="w-full h-full border-0"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <button type="button" onClick={() => setIsPlayingTutorial(true)} className="w-full h-full relative flex items-center justify-center">
                    <img src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`} alt="Tutorial" className="w-full h-full object-cover" />
                    <span className="pv-btn-accent absolute w-11 h-11 rounded-full flex items-center justify-center shadow-lg">
                      <PvIcon name="play" previewId="preview10" size={18} />
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {[
              { title: 'Tạo Ảnh 3D', view: 'tools' as const, tag: 'TỪ 5 VC', icon: 'image' as const },
              { title: 'Video AI', view: 'video' as const, tag: 'TỪ 15 VC', icon: 'video' as const },
              { title: 'Đặt Video', view: 'dance_video_orders' as const, tag: '24H SLA', icon: 'film' as const },
              { title: 'Kho 4K', view: 'gallery' as const, tag: 'CLOUD R2', icon: 'layers' as const },
            ].map((hub) => (
              <button
                key={hub.title}
                type="button"
                onClick={() => onNavigate(hub.view)}
                className="pv-panel pv-panel-interactive rounded-xl p-3 text-left flex items-center justify-between gap-2"
              >
                <div>
                  <div className="pv-mono text-[9px] text-[#FF5C00] font-bold">{hub.tag}</div>
                  <div className="pv-display text-xs font-bold text-white mt-0.5">{hub.title}</div>
                </div>
                <PvIcon name={hub.icon} previewId="preview10" size={16} className="text-[#9CA3AF] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. OS Launchpad — 14 Apps Grid */}
      <section data-pv-animate className="w-full space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="pv-mono text-[11px] text-[#FF5C00] font-bold">LAUNCHPAD</span>
            <h2 className="pv-display text-lg sm:text-xl font-extrabold text-white">
              Ứng dụng Studio ({filtered.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5 pv-mono text-xs">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'monolith-precision'));
                }}
                className={`px-3 py-1.5 rounded-lg border transition-colors ${
                  cat === t ? 'bg-[#F4F4F6] text-[#0A0B0E] border-white font-bold' : 'border-white/15 text-[#9CA3AF] hover:text-white'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video AI' : 'Chỉnh Sửa'}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((f, idx) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFeature(f)}
                className="pv-panel pv-panel-interactive rounded-xl p-4 text-left flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between pv-mono text-[10px]">
                    <span className="text-[#FF5C00] font-bold">M-{String(idx + 1).padStart(2, '0')}</span>
                    <span className="text-[#9CA3AF]">{locked ? 'BẢO TRÌ' : f.engine}</span>
                  </div>
                  <h3 className="pv-display text-sm font-bold text-white">{f.name.vi}</h3>
                  <p className="text-xs text-[#9CA3AF] line-clamp-2">{f.description.vi}</p>
                </div>
                <div className="pv-mono text-[10px] text-white/75 flex items-center justify-between pt-2 border-t border-white/10">
                  <span>{locked ? 'TẠM KHÓA' : 'MỞ WORKBENCH'}</span>
                  <span>→</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {cinemaOpen &&
        createPortal(
          <div className="fixed inset-0 z-[140] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div ref={modalRef} className="pv-root pv-theme-10 pv-panel rounded-2xl w-full max-w-5xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="pv-display text-base font-bold text-white">Video Hướng Dẫn Audition AI</h3>
                <button type="button" onClick={() => setCinemaOpen(false)} className="pv-btn-ghost p-2 rounded-lg">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="aspect-video rounded-xl overflow-hidden border border-white/10">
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
