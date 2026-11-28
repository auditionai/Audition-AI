import React, { useRef, useState } from 'react';
import { isFeatureInMaintenance } from '../../services/economyService';
import { PreviewHomeComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { animateModuleSwitch, triggerClickRipple } from '../shared/motionEngine';
import { HERO_SLIDES, useHomeData } from '../shared/usePreviewData';

export const Preview2Home: React.FC<PreviewHomeComponentProps> = ({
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
      {/* Spatial Panoramic Hero Card */}
      <section data-pv-animate className="pv-surface p-6 md:p-8 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="px-3 py-1 rounded-full bg-[#38BDF8]/15 text-[#7DD3FC] text-[11px] font-mono">
              {slide.eyebrow}
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold leading-tight">
              {slide.title} <span className="text-[#7DD3FC]">{slide.highlight}</span>
            </h1>
            <p className="text-sm text-[#94A3B8] max-w-xl">{slide.description}</p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#ffffff'); onNavigate(slide.view); }}
                className="pv-btn pv-btn-primary px-5 py-2.5 rounded-full text-xs font-bold"
              >
                {slide.buttonLabel}
              </button>
              <button
                type="button"
                onClick={() => onOpenCheckin()}
                className="px-4 py-2.5 rounded-full bg-white/10 text-xs font-semibold"
              >
                {isCheckedInToday ? 'Đã điểm danh (+5 VC)' : 'Điểm danh hằng ngày'}
              </button>
            </div>
          </div>
          <div className="lg:col-span-5">
            <img src={slide.imageDark} alt={slide.title} className="w-full aspect-[16/10] object-cover rounded-[20px]" />
          </div>
        </div>
        <div className="flex justify-center gap-2 mt-5">
          {HERO_SLIDES.map((s, i) => (
            <button
              key={s.eyebrow}
              type="button"
              onClick={() => setSlideIdx(i)}
              className={`h-1.5 rounded-full transition-all ${i === slideIdx ? 'w-8 bg-[#38BDF8]' : 'w-2 bg-white/20'}`}
            />
          ))}
        </div>
      </section>

      {/* Spatial Bento Tool Grid */}
      <section data-pv-animate className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">Không gian công cụ ({filtered.length})</h2>
          <div className="p-1 rounded-full bg-white/5 border border-white/10 flex gap-1">
            {(['all', 'generation', 'video', 'editing'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCat(t);
                  requestAnimationFrame(() => animateModuleSwitch(gridRef.current, 'spatial-parallax'));
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                  cat === t ? 'bg-[#38BDF8] text-[#04121E]' : 'text-[#94A3B8]'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'generation' ? 'Ảnh' : t === 'video' ? 'Video' : 'Sửa ảnh'}
              </button>
            ))}
          </div>
        </div>

        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filtered.map((f) => {
            const locked = isFeatureInMaintenance(featureMaintenance, f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#38BDF8'); onSelectFeature(f); }}
                className="pv-surface pv-card-interactive p-5 text-left flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-[#7DD3FC]">{locked ? 'BẢO TRÌ' : f.engine}</div>
                  <h3 className="text-base font-bold text-white">{f.name.vi}</h3>
                  <p className="text-xs text-[#94A3B8] line-clamp-3">{f.description.vi}</p>
                </div>
                <div className="text-xs font-bold text-[#7DD3FC] flex items-center justify-between">
                  <span>Mở lớp Studio</span>
                  <PvIcon name="arrowRight" previewId="preview2" size={14} />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
