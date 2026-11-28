import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview1Home: React.FC<PreviewHomeComponentProps> = ({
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
    <div className="space-y-8">
      {/* Magazine Cover Feature Story */}
      <section data-pv-animate className="border-2 border-[#111111] bg-[#FFFDF8] grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 md:p-8 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="bg-[#111111] text-white px-2.5 py-1 font-bold">{slide.eyebrow}</span>
            <div className="flex gap-1">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`w-6 h-6 border border-[#111111] font-bold ${i === slideIdx ? 'bg-[#E63946] text-white' : 'bg-[#EFECE3]'}`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h1 className="pv-display text-4xl md:text-5xl leading-[1.06]">
              {slide.title} — <span className="italic text-[#E63946]">{slide.highlight}</span>
            </h1>
            <p className="mt-3 text-sm text-[#52504A] leading-relaxed">{slide.description}</p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#ffffff'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-5 py-2.5 text-xs font-mono font-bold uppercase"
            >
              {slide.buttonLabel} →
            </button>
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#E63946'); onOpenCheckin(); }}
              className="pv-btn pv-btn-secondary px-4 py-2.5 text-xs font-mono font-bold"
            >
              {isCheckedInToday ? '✓ Đã điểm danh' : 'Điểm danh +5 VC'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prompt_library')}
              className="pv-btn pv-btn-secondary px-4 py-2.5 text-xs font-mono font-bold"
            >
              Thư viện Prompt
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 p-4 bg-[#EFECE3]">
          <img src={slide.imageLight} alt={slide.title} className="w-full h-full min-h-[240px] object-cover border-2 border-[#111111]" />
        </div>
      </section>

      {/* Numbered Magazine Index */}
      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] pb-3">
          <h2 className="pv-display text-3xl">Danh Mục Studio ({filtered.length})</h2>
          <div className="flex flex-wrap gap-1.5 font-mono text-xs">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'generation', label: 'Tạo Ảnh' },
                { id: 'video', label: 'Video AI' },
                { id: 'editing', label: 'Chỉnh Sửa' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#E63946');
                  setCat(t.id);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'brutalist-snap'));
                }}
                className={`px-3 py-1.5 border-2 border-[#111111] font-bold ${
                  cat === t.id ? 'bg-[#111111] text-white' : 'bg-[#FFFDF8]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((f, idx) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#E63946'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-bold text-[#E63946]">NO. {String(idx + 1).padStart(2, '0')}</span>
                    <span className="text-[#52504A]">{locked ? 'BẢO TRÌ' : f.engine}</span>
                  </div>
                  <h3 className="pv-display text-2xl leading-tight">{f.name.vi}</h3>
                  <p className="text-xs text-[#52504A] leading-relaxed">{f.description.vi}</p>
                </div>
                <div className="pt-3 border-t border-[#111111]/20 flex items-center justify-between font-mono text-xs font-bold">
                  <span>{locked ? 'TẠM KHÓA' : 'MỞ CÔNG CỤ'}</span>
                  <PvIcon name="arrowRight" previewId="preview1" size={14} />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
