import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview4Home: React.FC<PreviewHomeComponentProps> = ({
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
      {/* Top KPI Spec Strip */}
      <section data-pv-animate className="border border-[#C8C8C2] bg-[#F7F7F5] grid grid-cols-2 md:grid-cols-4 divide-x divide-[#C8C8C2] font-mono text-xs">
        <div className="p-3.5"><span className="text-[#5E5E58] block">MODULES</span><strong className="text-base">{features.length} ACTIVE</strong></div>
        <div className="p-3.5"><span className="text-[#5E5E58] block">RESOLUTION</span><strong className="text-base">UP TO 4K</strong></div>
        <div className="p-3.5"><span className="text-[#5E5E58] block">DAILY BONUS</span><strong className="text-base">{isCheckedInToday ? 'CLAIMED' : '+5 VCOIN'}</strong></div>
        <button type="button" onClick={onOpenCheckin} className="p-3.5 text-left hover:bg-[#ECECE9] text-[#FF4F00] font-bold">
          CHECK-IN CONSOLE →
        </button>
      </section>

      {/* Instrument Control Panel */}
      <section data-pv-animate className="border border-[#C8C8C2] bg-[#F7F7F5] grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-[#C8C8C2] space-y-4">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="text-[#FF4F00] font-bold">{slide.eyebrow}</span>
            <div className="flex gap-1">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`px-2 py-0.5 border border-[#C8C8C2] ${i === slideIdx ? 'bg-[#1C1C1C] text-white' : ''}`}
                >
                  0{i + 1}
                </button>
              ))}
            </div>
          </div>
          <h1 className="text-2xl md:text-4xl font-bold">{slide.title} — {slide.highlight}</h1>
          <p className="text-xs md:text-sm text-[#5E5E58]">{slide.description}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#ffffff'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-4 py-2 text-xs font-mono font-bold"
            >
              {slide.buttonLabel}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prompt_library')}
              className="border border-[#C8C8C2] px-4 py-2 text-xs font-mono"
            >
              PROMPT LIBRARY
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 p-4 bg-[#ECECE9]">
          <img src={slide.imageLight} alt={slide.title} className="w-full h-full min-h-[200px] object-cover border border-[#C8C8C2]" />
        </div>
      </section>

      {/* 1px Hairline Tool Matrix */}
      <section data-pv-animate className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span className="font-bold">STUDIO MATRIX ({filtered.length})</span>
          <div className="flex gap-1">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'mechanical-detent'));
                }}
                className={`px-3 py-1 border border-[#C8C8C2] ${cat === t ? 'bg-[#1C1C1C] text-white font-bold' : 'bg-[#F7F7F5]'}`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-[#C8C8C2] bg-[#F7F7F5]">
          {filtered.map((f, idx) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#FF4F00'); onSelectFeature(f); }}
                className="p-4 text-left border-r border-b border-[#C8C8C2] hover:bg-[#ECECE9] transition-colors flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-mono text-[10px] text-[#FF4F00]">{String(idx + 1).padStart(2, '0')} // {locked ? 'LOCKED' : f.engine}</div>
                  <div className="font-bold text-sm">{f.name.vi}</div>
                  <div className="text-xs text-[#5E5E58] line-clamp-2">{f.description.vi}</div>
                </div>
                <div className="font-mono text-[11px] font-bold">LAUNCH →</div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
