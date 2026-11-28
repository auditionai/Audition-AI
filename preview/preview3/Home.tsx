import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview3Home: React.FC<PreviewHomeComponentProps> = ({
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
      {/* Rhythm Stage Banner */}
      <section data-pv-animate className="pv-surface p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-7 space-y-3">
          <div className="flex items-center gap-2">
            <span className="pv-badge px-2.5 py-0.5 text-[10px] font-mono">STAGE 0{slideIdx + 1}</span>
            <span className="font-mono text-xs text-[#2563EB] font-bold">{slide.eyebrow}</span>
          </div>
          <h1 className="pv-display text-3xl md:text-4xl font-extrabold">
            {slide.title} · <span className="text-[#2563EB]">{slide.highlight}</span>
          </h1>
          <p className="text-xs md:text-sm text-[#475569]">{slide.description}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#84CC16'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-4 py-2 text-xs font-mono font-bold"
            >
              {slide.buttonLabel}
            </button>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="pv-btn pv-btn-secondary px-4 py-2 text-xs font-mono font-bold"
            >
              {isCheckedInToday ? 'CHECKED IN' : 'DAILY +5 VC'}
            </button>
          </div>
        </div>
        <div className="md:col-span-5 space-y-2">
          <img src={slide.imageLight} alt={slide.title} className="w-full aspect-video object-cover" />
          <div className="flex gap-1.5">
            {HERO_SLIDES.map((s, i) => (
              <button
                key={s.eyebrow}
                type="button"
                onClick={() => setSlideIdx(i)}
                className={`flex-1 h-2 ${i === slideIdx ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'}`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Chamfered 2-Column Tool Deck */}
      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="pv-display text-2xl font-extrabold">ARCADE DECK ({filtered.length})</h2>
          <div className="flex gap-1.5 font-mono text-xs">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'arcade-beat'));
                }}
                className={`px-3 py-1.5 font-bold ${cat === t ? 'bg-[#0F172A] text-[#84CC16]' : 'bg-white border border-[#CBD5E1]'}`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((f, i) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#2563EB'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-5 text-left flex items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] text-[#2563EB] font-bold">
                    #{String(i + 1).padStart(2, '0')} · {locked ? 'LOCKED' : f.engine}
                  </div>
                  <h3 className="pv-display text-lg font-bold">{f.name.vi}</h3>
                  <p className="text-xs text-[#475569] line-clamp-2">{f.description.vi}</p>
                </div>
                <PvIcon name="play" previewId="preview3" size={20} className="shrink-0 text-[#2563EB]" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
