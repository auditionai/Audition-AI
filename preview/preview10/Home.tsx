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
        <div className="pv-panel p-4 border-l-4 border-[#FF5C00] flex items-center gap-3 text-sm text-amber-200">
          <PvIcon name="activity" previewId="preview10" size={18} className="text-[#FF5C00]" />
          <span>{maintenanceMessage || 'Hệ thống đang bảo trì một số tính năng.'}</span>
        </div>
      )}

      {/* 1. Director's Stage + Video Manual */}
      <section data-pv-animate className="w-full grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 pv-panel p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between pv-mono text-[11px]">
              <span className="text-[#FF5C00] font-bold">{slide.eyebrow}</span>
              <span className="text-[#6B7280]">0{slideIdx + 1} / 0{HERO_SLIDES.length}</span>
            </div>
            <h1 className="pv-display text-2xl sm:text-4xl font-extrabold leading-tight text-white">
              {slide.title} — <span className="text-[#FF5C00]">{slide.highlight}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">{slide.description}</p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button type="button" onClick={() => onNavigate(slide.view)} className="pv-btn-primary px-5 py-2.5 text-xs">
                {slide.buttonLabel} →
              </button>
              <button type="button" onClick={() => onNavigate('prompt_library')} className="pv-btn-ghost px-4 py-2.5 text-xs font-semibold">
                Prompt Mẫu
              </button>
              <button type="button" onClick={onOpenCheckin} className="pv-btn-ghost px-4 py-2.5 text-xs font-semibold text-emerald-400">
                {isCheckedInToday ? '✓ Đã điểm danh' : '+5 Vcoin Hằng Ngày'}
              </button>
            </div>
            <div className="flex gap-1.5 pt-1">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`h-1.5 transition-all ${i === slideIdx ? 'w-8 bg-[#FF5C00]' : 'w-3 bg-white/15'}`}
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[4/3] object-cover border border-white/10" />
          </div>
        </div>

        {tutorialConfig.isActive && (
          <div className="xl:col-span-4 pv-panel p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between pv-mono text-[11px]">
              <span className="text-[#FF5C00] font-bold">VIDEO MANUAL</span>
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
            <div className="aspect-video overflow-hidden bg-black border border-white/10 relative flex items-center justify-center">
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
                  <span className="pv-btn-accent absolute w-12 h-12 flex items-center justify-center">
                    <PvIcon name="play" previewId="preview10" size={20} />
                  </span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 pv-mono text-[10px] text-[#9CA3AF]">
              <span className="px-2 py-0.5 border border-white/10">01. CHUẨN DÁNG AU</span>
              <span className="px-2 py-0.5 border border-white/10">02. TỐI ƯU VCOIN</span>
              <span className="px-2 py-0.5 border border-white/10">03. CODY CN</span>
            </div>
          </div>
        )}
      </section>

      {/* 2. Quick-Launch Strip */}
      <section data-pv-animate className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { title: 'Tạo Ảnh AI 3D', desc: 'Đơn, Couple & Squad 8', icon: 'image' as const, view: 'tools' as const, tag: 'TỪ 5 VC' },
          { title: 'Tạo Video AI', desc: 'Grok, Seedance & Kling', icon: 'video' as const, view: 'video' as const, tag: 'TỪ 15 VC' },
          { title: 'Đặt Làm Video', desc: 'Dance TikTok 15–30p', icon: 'film' as const, view: 'dance_video_orders' as const, tag: '24H SLA' },
          { title: 'Lịch Sử & Kho 4K', desc: 'Tác phẩm & Giao dịch', icon: 'layers' as const, view: 'gallery' as const, tag: 'CLOUD R2' },
        ].map((hub) => (
          <button
            key={hub.title}
            type="button"
            onClick={() => onNavigate(hub.view)}
            className="pv-panel pv-panel-interactive p-4 text-left flex items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="pv-mono text-[10px] text-[#FF5C00] font-bold">{hub.tag}</div>
              <div className="pv-display text-sm font-bold text-white">{hub.title}</div>
              <div className="text-xs text-[#9CA3AF]">{hub.desc}</div>
            </div>
            <PvIcon name={hub.icon} previewId="preview10" size={18} className="text-[#9CA3AF] shrink-0" />
          </button>
        ))}
      </section>

      {/* 3. Precision 14-Tool Catalog */}
      <section data-pv-animate className="w-full space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
          <h2 className="pv-display text-xl sm:text-2xl font-extrabold text-white">
            Danh mục công cụ ({filtered.length})
          </h2>

          <div className="flex flex-wrap gap-1.5 pv-mono text-xs">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'monolith-precision'));
                }}
                className={`px-3.5 py-1.5 border ${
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
                className="pv-panel pv-panel-interactive p-4 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between pv-mono text-[10px]">
                    <span className="text-[#FF5C00] font-bold">M-{String(idx + 1).padStart(2, '0')}</span>
                    <span className="text-[#9CA3AF]">{locked ? 'BẢO TRÌ' : f.engine}</span>
                  </div>
                  <h3 className="pv-display text-sm font-bold text-white">{f.name.vi}</h3>
                  <p className="text-xs text-[#9CA3AF] line-clamp-2">{f.description.vi}</p>
                </div>
                <div className="pv-mono text-[11px] text-white/75 flex items-center justify-between pt-2 border-t border-white/10">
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
            <div ref={modalRef} className="pv-root pv-theme-10 pv-panel w-full max-w-5xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="pv-display text-base font-bold text-white">Video Hướng Dẫn Audition AI</h3>
                <button type="button" onClick={() => setCinemaOpen(false)} className="pv-btn-ghost p-2">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="aspect-video overflow-hidden border border-white/10">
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
