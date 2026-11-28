import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview5Home: React.FC<PreviewHomeComponentProps> = ({
  onSelectFeature,
  onNavigate,
  onOpenCheckin,
  featureMaintenance,
}) => {
  const { isCheckedInToday, features } = useHomeData();
  const [slideIdx, setSlideIdx] = useState(0);
  const [cat, setCat] = useState<'all' | 'generation' | 'video' | 'editing'>('all');
  const gridRef = useRef<HTMLDivElement | null>(null);

  const slide = HERO_SLIDES[slideIdx];
  const filtered = features.filter((f) => (cat === 'all' ? true : f.toolType === cat));

  return (
    <div className="space-y-10">
      {/* Lookbook Hero Spread */}
      <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center border-b border-[#D4AF37]/20 pb-8">
        <div className="lg:col-span-6 space-y-4">
          <div className="text-[11px] uppercase tracking-[0.25em] text-[#D4AF37]">{slide.eyebrow}</div>
          <h1 className="pv-display text-4xl md:text-5xl leading-tight">
            {slide.title} <span className="italic text-[#D4AF37]">{slide.highlight}</span>
          </h1>
          <p className="text-sm text-[#B8AA99] leading-relaxed">{slide.description}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#D4AF37'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-6 py-2.5 text-xs uppercase tracking-widest font-bold"
            >
              {slide.buttonLabel}
            </button>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="border border-[#D4AF37]/40 px-4 py-2.5 text-xs text-[#D4AF37]"
            >
              {isCheckedInToday ? 'Đã điểm danh' : 'Điểm danh +5 VC'}
            </button>
          </div>
          <div className="flex gap-2 pt-2">
            {HERO_SLIDES.map((s, i) => (
              <button
                key={s.eyebrow}
                type="button"
                onClick={() => setSlideIdx(i)}
                className={`text-xs font-mono px-2 py-1 border ${i === slideIdx ? 'border-[#D4AF37] text-[#D4AF37]' : 'border-transparent text-[#B8AA99]'}`}
              >
                0{i + 1}
              </button>
            ))}
          </div>
        </div>
        <div className="lg:col-span-6">
          <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[16/10] object-cover border border-[#D4AF37]/30" />
        </div>
      </section>

      {/* Spacious 2-Column Atelier Catalog */}
      <section data-pv-animate className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="pv-display text-3xl">Bộ sưu tập Studio ({filtered.length})</h2>
          <div className="flex gap-3 text-xs uppercase tracking-widest">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'silk-curtain'));
                }}
                className={`pb-1 border-b-2 ${cat === t ? 'border-[#D4AF37] text-[#D4AF37] font-bold' : 'border-transparent text-[#B8AA99]'}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((f) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#D4AF37'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-6 text-left flex items-center justify-between gap-6"
              >
                <div className="space-y-1.5">
                  <div className="text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">{locked ? 'Maintenance' : f.engine}</div>
                  <h3 className="pv-display text-2xl">{f.name.vi}</h3>
                  <p className="text-xs text-[#B8AA99] line-clamp-2">{f.description.vi}</p>
                </div>
                <span className="text-[#D4AF37] text-lg shrink-0">→</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
