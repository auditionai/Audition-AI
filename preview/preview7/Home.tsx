import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview7Home: React.FC<PreviewHomeComponentProps> = ({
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
    <div className="space-y-6 font-mono">
      <section data-pv-animate className="pv-surface p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="text-xs text-[#33FF66]">&gt; MODULE: {slide.eyebrow}</div>
          <h1 className="pv-display text-2xl md:text-4xl text-[#FFB000] font-bold">
            {slide.title} // {slide.highlight}
          </h1>
          <p className="text-xs text-[#7CB38A]">{slide.description}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate(slide.view)} className="bg-[#33FF66] text-[#0A0E0C] px-4 py-2 text-xs font-bold">
              [{slide.buttonLabel.toUpperCase()}]
            </button>
            <button type="button" onClick={onOpenCheckin} className="border border-[#FFB000] px-4 py-2 text-xs text-[#FFB000]">
              {isCheckedInToday ? '[CHECKED_IN]' : '[CLAIM_+5VC]'}
            </button>
          </div>
          <div className="flex gap-2 text-xs">
            {HERO_SLIDES.map((s, i) => (
              <button
                key={s.eyebrow}
                type="button"
                onClick={() => setSlideIdx(i)}
                className={`px-2 py-0.5 border ${i === slideIdx ? 'border-[#33FF66] text-[#33FF66]' : 'border-[#FFB000]/30 text-[#7CB38A]'}`}
              >
                0{i + 1}
              </button>
            ))}
          </div>
        </div>
        <div className="lg:col-span-5">
          <img src={slide.imageDark} alt={slide.title} className="w-full aspect-video object-cover border border-[#FFB000]/40" />
        </div>
      </section>

      <section data-pv-animate className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#FFB000] font-bold">&gt; EXECUTABLES ({filtered.length})</span>
          <div className="flex gap-1">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'crt-scan'));
                }}
                className={`px-3 py-1 border ${cat === t ? 'bg-[#FFB000] text-[#0A0E0C] border-[#FFB000] font-bold' : 'border-[#33FF66]/30 text-[#33FF66]'}`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((f, i) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFeature(f)}
                className="pv-surface p-4 text-left space-y-1.5 hover:border-[#33FF66]"
              >
                <div className="text-[10px] text-[#FFB000]">BIN_{String(i + 1).padStart(2, '0')} :: {locked ? 'LOCKED' : f.engine}</div>
                <div className="text-sm font-bold text-[#33FF66]">{f.name.vi}</div>
                <div className="text-xs text-[#7CB38A] line-clamp-2">{f.description.vi}</div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
