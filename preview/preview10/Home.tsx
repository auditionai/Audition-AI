import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview10Home: React.FC<PreviewHomeComponentProps> = ({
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
    <div className="space-y-7">
      <section data-pv-animate className="pv-surface p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-indigo-50 text-[#6366F1] text-xs font-bold">
            {slide.eyebrow}
          </span>
          <h1 className="pv-display text-3xl md:text-5xl font-extrabold">
            {slide.title}{' '}
            <span className="bg-gradient-to-r from-[#6366F1] to-[#EC4899] bg-clip-text text-transparent">
              {slide.highlight}
            </span>
          </h1>
          <p className="text-sm text-[#64748B]">{slide.description}</p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#EC4899'); onNavigate(slide.view); }}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-xs font-bold shadow-md"
            >
              {slide.buttonLabel}
            </button>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="px-4 py-2.5 rounded-full bg-indigo-50 text-[#6366F1] text-xs font-bold"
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
                className={`h-2 rounded-full transition-all ${i === slideIdx ? 'w-8 bg-gradient-to-r from-[#6366F1] to-[#EC4899]' : 'w-2 bg-indigo-200'}`}
              />
            ))}
          </div>
        </div>
        <div className="lg:col-span-5">
          <img src={slide.imageLight} alt={slide.title} className="w-full aspect-[16/10] object-cover rounded-[18px]" />
        </div>
      </section>

      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="pv-display text-2xl font-bold">Pearl Studio Hub ({filtered.length})</h2>
          <div className="flex gap-1.5 bg-indigo-50 p-1 rounded-full">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'pearl-elastic'));
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold ${
                  cat === t ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white' : 'text-[#64748B]'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video' : 'Chỉnh Sửa'}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((f) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#6366F1'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-5 text-left space-y-2"
              >
                <div className="text-xs font-bold text-[#EC4899]">{locked ? 'Bảo trì' : f.engine}</div>
                <h3 className="pv-display text-lg font-bold">{f.name.vi}</h3>
                <p className="text-xs text-[#64748B] line-clamp-2">{f.description.vi}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
