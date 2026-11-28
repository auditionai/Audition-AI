import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview9Home: React.FC<PreviewHomeComponentProps> = ({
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
    <div className="space-y-6">
      <section data-pv-animate className="border-4 border-[#141414] bg-white grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 md:p-8 border-b-4 lg:border-b-0 lg:border-r-4 border-[#141414] space-y-4">
          <span className="pv-badge inline-block px-2.5 py-1 text-xs uppercase">{slide.eyebrow}</span>
          <h1 className="pv-display text-3xl md:text-5xl uppercase leading-none">
            {slide.title} <span className="text-[#D62828]">{slide.highlight}</span>
          </h1>
          <p className="text-sm text-[#4A4A46]">{slide.description}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#D62828'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-5 py-2.5 text-xs font-bold uppercase"
            >
              {slide.buttonLabel}
            </button>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="border-2 border-[#141414] bg-[#F77F00] px-4 py-2.5 text-xs font-bold uppercase"
            >
              {isCheckedInToday ? 'ĐÃ ĐIỂM DANH' : 'ĐIỂM DANH +5 VC'}
            </button>
          </div>
          <div className="flex gap-1.5">
            {HERO_SLIDES.map((s, i) => (
              <button
                key={s.eyebrow}
                type="button"
                onClick={() => setSlideIdx(i)}
                className={`w-7 h-7 border-2 border-[#141414] font-bold text-xs ${i === slideIdx ? 'bg-[#003049] text-white' : 'bg-white'}`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
        <div className="lg:col-span-5 bg-[#003049] p-4">
          <img src={slide.imageLight} alt={slide.title} className="w-full h-full min-h-[220px] object-cover border-2 border-[#141414]" />
        </div>
      </section>

      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="pv-display text-2xl uppercase">KHỐI CÔNG CỤ ({filtered.length})</h2>
          <div className="flex gap-1">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'bauhaus-lock'));
                }}
                className={`px-3 py-1.5 border-2 border-[#141414] text-xs font-bold uppercase ${
                  cat === t ? 'bg-[#003049] text-white' : 'bg-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filtered.map((f) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#D62828'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-5 text-left space-y-2"
              >
                <div className="text-[11px] font-bold text-[#D62828] uppercase">{locked ? 'BẢO TRÌ' : f.engine}</div>
                <h3 className="pv-display text-lg uppercase">{f.name.vi}</h3>
                <p className="text-xs text-[#4A4A46] line-clamp-2">{f.description.vi}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
