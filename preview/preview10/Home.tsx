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
    <div className="w-full p-4 sm:p-6 space-y-6">
      {isMaintenance && (
        <div className="tst-card rounded-2xl p-4 border-l-4 border-amber-500 flex items-center gap-3 text-sm text-[var(--pv-text)]">
          <PvIcon name="activity" previewId="preview10" size={18} className="text-amber-500" />
          <span>{maintenanceMessage || 'Hệ thống đang bảo trì một số tính năng.'}</span>
        </div>
      )}

      {/* 1. Featured Stage + Video Manual */}
      <section data-pv-animate className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 tst-card rounded-3xl p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-7 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="px-3 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] font-bold">
                {slide.eyebrow}
              </span>
              <span className="pv-mono text-[var(--pv-dim)]">0{slideIdx + 1} / 0{HERO_SLIDES.length}</span>
            </div>
            <h2 className="pv-display text-2xl sm:text-3xl font-extrabold leading-tight text-[var(--pv-text)]">
              {slide.title} — <span className="text-[var(--pv-accent-deep)]">{slide.highlight}</span>
            </h2>
            <p className="text-xs sm:text-sm text-[var(--pv-muted)] leading-relaxed">{slide.description}</p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button type="button" onClick={() => onNavigate(slide.view)} className="tst-btn-cyan px-5 py-2.5 text-xs">
                {slide.buttonLabel} →
              </button>
              <button
                type="button"
                onClick={onOpenCheckin}
                className="px-4 py-2.5 rounded-full border border-[var(--pv-border-strong)] bg-[var(--pv-panel)] text-xs font-bold text-[var(--pv-text)]"
              >
                {isCheckedInToday ? '✓ Đã điểm danh' : '+5 Vcoin Hằng Ngày'}
              </button>
            </div>
            <div className="flex gap-1.5">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`h-1.5 rounded-full transition-all ${i === slideIdx ? 'w-8 bg-[#0ea5ad]' : 'w-3 bg-[var(--pv-border-strong)]'}`}
                />
              ))}
            </div>
          </div>

          <div className="md:col-span-5">
            <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[4/3] rounded-2xl object-cover border border-[var(--pv-border)]" />
          </div>
        </div>

        {tutorialConfig.isActive && (
          <div className="xl:col-span-4 tst-card rounded-3xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--pv-accent-deep)]">Video Hướng Dẫn</span>
              <button
                type="button"
                onClick={() => {
                  setCinemaOpen(true);
                  requestAnimationFrame(() => animateModalPop(modalRef.current, 'monolith-precision'));
                }}
                className="text-[var(--pv-muted)] hover:text-[var(--pv-text)] font-semibold"
              >
                Toàn màn hình ↗
              </button>
            </div>
            <div className="aspect-video rounded-2xl overflow-hidden bg-black border border-[var(--pv-border)] relative flex items-center justify-center">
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
                  <span className="tst-btn-cyan absolute w-12 h-12 flex items-center justify-center shadow-lg">
                    <PvIcon name="play" previewId="preview10" size={18} />
                  </span>
                </button>
              )}
            </div>
            <div className="text-[11px] text-[var(--pv-muted)]">
              Xem nhanh 1 phút để tối ưu ảnh nhân vật Audition chuẩn 4K.
            </div>
          </div>
        )}
      </section>

      {/* 2. Quick Hub Strip */}
      <section data-pv-animate className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { title: 'Tạo Ảnh AI 3D', desc: 'Đơn, Couple & Squad 8', view: 'tools' as const, tag: 'Từ 5 VC', icon: 'image' as const },
          { title: 'Tạo Video AI', desc: 'Grok, Seedance & Kling', view: 'video' as const, tag: 'Từ 15 VC', icon: 'video' as const },
          { title: 'Đặt Làm Video', desc: 'Dance TikTok theo yêu cầu', view: 'dance_video_orders' as const, tag: '24h SLA', icon: 'film' as const },
          { title: 'Kho Ảnh & Lịch Sử', desc: 'Lưu trữ Cloud R2 4K', view: 'gallery' as const, tag: 'Miễn phí', icon: 'layers' as const },
        ].map((hub) => (
          <button
            key={hub.title}
            type="button"
            onClick={() => onNavigate(hub.view)}
            className="tst-card rounded-2xl p-4 text-left flex items-center justify-between gap-3 hover:border-[var(--pv-accent)] transition-colors"
          >
            <div className="space-y-1">
              <span className="inline-block px-2 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10px] font-bold">
                {hub.tag}
              </span>
              <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">{hub.title}</div>
              <div className="text-xs text-[var(--pv-muted)]">{hub.desc}</div>
            </div>
            <PvIcon name={hub.icon} previewId="preview10" size={18} className="text-[var(--pv-accent-deep)] shrink-0" />
          </button>
        ))}
      </section>

      {/* 3. 14 AI Tools Directory */}
      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="pv-display text-xl font-extrabold text-[var(--pv-text)]">
            Tất cả công cụ ({filtered.length})
          </h2>
          <div className="flex flex-wrap p-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)]">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'monolith-precision'));
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  cat === t ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video AI' : 'Chỉnh Sửa'}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filtered.map((f, idx) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFeature(f)}
                className="tst-card rounded-2xl p-4 text-left flex flex-col justify-between gap-3 hover:border-[var(--pv-accent)] transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] pv-mono">
                    <span className="font-bold text-[var(--pv-accent-deep)]">#{String(idx + 1).padStart(2, '0')}</span>
                    <span className="text-[var(--pv-dim)]">{locked ? 'BẢO TRÌ' : f.engine}</span>
                  </div>
                  <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">{f.name.vi}</h3>
                  <p className="text-xs text-[var(--pv-muted)] line-clamp-2">{f.description.vi}</p>
                </div>
                <div className="text-[11px] font-bold text-[var(--pv-accent-deep)] pt-2 border-t border-[var(--pv-border)]">
                  {locked ? 'Tạm khóa' : 'Mở công cụ →'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {cinemaOpen &&
        createPortal(
          <div className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div ref={modalRef} className="pv-root pv-theme-10 tst-card rounded-3xl w-full max-w-5xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">Video Hướng Dẫn Audition AI</h3>
                <button type="button" onClick={() => setCinemaOpen(false)} className="p-2 rounded-full border border-[var(--pv-border)] text-[var(--pv-text)]">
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
