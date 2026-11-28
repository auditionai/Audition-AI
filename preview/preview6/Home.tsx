import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview6Home: React.FC<PreviewHomeComponentProps> = ({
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
      <section data-pv-animate className="pv-surface p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-[#2DD4BF]/15 text-[#2DD4BF] text-xs font-semibold">
            {slide.eyebrow}
          </span>
          <h1 className="pv-display text-3xl md:text-5xl font-extrabold">
            {slide.title} <span className="text-[#2DD4BF]">{slide.highlight}</span>
          </h1>
          <p className="text-sm text-[#7AB8B4]">{slide.description}</p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#2DD4BF'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-5 py-2.5 rounded-full text-xs font-bold"
            >
              {slide.buttonLabel}
            </button>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="px-4 py-2.5 rounded-full border border-[#FB7185]/40 text-[#FB7185] text-xs font-bold"
            >
              {isCheckedInToday ? 'Đã điểm danh' : 'Điểm danh +5 VC'}
            </button>
          </div>
          <div className="flex gap-2">
            {HERO_SLIDES.map((s, i) => (
              <button
                key={s.eyebrow}
                type="button"
                onClick={() => setSlideIdx(i)}
                className={`h-2 rounded-full transition-all ${i === slideIdx ? 'w-8 bg-[#2DD4BF]' : 'w-2 bg-white/20'}`}
              />
            ))}
          </div>
        </div>
        <div className="lg:col-span-5">
          <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[16/10] object-cover rounded-[22px]" />
        </div>
      </section>

      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="pv-display text-2xl font-bold">Dòng chảy công cụ ({filtered.length})</h2>
          <div className="flex gap-1.5">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'ocean-sine'));
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                  cat === t ? 'bg-[#2DD4BF] text-[#03221F]' : 'bg-[#082026] text-[#7AB8B4]'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video' : 'Chỉnh Sửa'}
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
                onClick={(e) => { triggerClickRipple(e, '#2DD4BF'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-5 text-left space-y-2"
              >
                <div className="text-[11px] text-[#FB7185] font-semibold">{locked ? 'BẢO TRÌ' : f.engine}</div>
                <h3 className="pv-display text-lg font-bold">{f.name.vi}</h3>
                <p className="text-xs text-[#7AB8B4] line-clamp-2">{f.description.vi}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
