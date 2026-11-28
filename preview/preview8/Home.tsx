import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview8Home: React.FC<PreviewHomeComponentProps> = ({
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
      {/* Asymmetric 7/5 Bento Hero + Check-in Card */}
      <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 pv-surface p-6 md:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <span className="pv-badge px-3 py-1 text-xs font-semibold">{slide.eyebrow}</span>
            <h1 className="pv-display text-3xl md:text-5xl leading-tight">
              {slide.title} <span className="text-[#C86D51]">{slide.highlight}</span>
            </h1>
            <p className="text-sm text-[#6F6A61]">{slide.description}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#C86D51'); onNavigate(slide.view); }}
              className="pv-btn pv-btn-primary px-5 py-2.5 rounded-full text-xs font-bold"
            >
              {slide.buttonLabel}
            </button>
            <div className="flex gap-1.5">
              {HERO_SLIDES.map((s, i) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`h-2 rounded-full transition-all ${i === slideIdx ? 'w-7 bg-[#C86D51]' : 'w-2 bg-[#E2DDD2]'}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 pv-surface p-5 flex flex-col justify-between gap-4 bg-[#EFECE4]">
          <img src={slide.imageLight} alt={slide.title} className="w-full aspect-video object-cover rounded-[16px]" />
          <button
            type="button"
            onClick={onOpenCheckin}
            className="w-full py-2.5 rounded-full bg-[#5F7A61] text-white text-xs font-bold"
          >
            {isCheckedInToday ? 'Đã điểm danh hôm nay' : 'Điểm danh nhận +5 Vcoin'}
          </button>
        </div>
      </section>

      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="pv-display text-3xl">Bộ công cụ sáng tạo ({filtered.length})</h2>
          <div className="flex gap-1.5 bg-[#EFECE4] p-1 rounded-full">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'nordic-spring'));
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                  cat === t ? 'bg-[#C86D51] text-white' : 'text-[#6F6A61]'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Tạo Ảnh' : t === 'video' ? 'Video' : 'Chỉnh Sửa'}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {filtered.map((f) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#C86D51'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-6 text-left space-y-2"
              >
                <div className="text-xs text-[#5F7A61] font-semibold">{locked ? 'Đang bảo trì' : f.engine}</div>
                <h3 className="pv-display text-xl">{f.name.vi}</h3>
                <p className="text-xs text-[#6F6A61] line-clamp-2">{f.description.vi}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
