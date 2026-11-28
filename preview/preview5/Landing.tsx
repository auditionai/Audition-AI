import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview5Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'silk-curtain'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-5 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="velvet-gold-wave" intensity={1} />

      <header className="relative z-20 border-b border-[#D4AF37]/20 px-6 md:px-12 py-5 flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-[0.25em] text-[#D4AF37]">
          {activePromo ? `PRIVILEGE +${activePromo.bonusPercent}%` : 'ATELIER COLLECTION 42'}
        </span>
        <span className="pv-display text-2xl md:text-3xl tracking-wider">MAISON AUDITION</span>
        <div className="flex gap-3">
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-5 py-2 text-xs font-semibold">
              Enter Atelier
            </button>
          ) : (
            <button type="button" onClick={() => onLogin('login')} className="border border-[#D4AF37]/50 px-5 py-2 text-xs text-[#D4AF37]">
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* 50/50 Luxury Lookbook Split */}
      <main className="relative z-10 max-w-7xl mx-auto px-6 md:px-12 py-12 space-y-20">
        <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="text-xs uppercase tracking-[0.3em] text-[#D4AF37]">Haute Couture 3D Studio</div>
            <h1 className="pv-display text-5xl md:text-7xl leading-[1.02]">
              Nghệ thuật chân dung <span className="italic text-[#D4AF37]">3D xa xỉ</span>.
            </h1>
            <p className="text-sm md:text-base text-[#B8AA99] leading-relaxed max-w-lg">
              Chế tác hình ảnh nhân vật Audition, cặp đôi Couple và vũ đạo Motion Control với ánh sáng điện ảnh tinh tế.
            </p>
            <div className="flex gap-4 pt-2">
              <button
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#D4AF37'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
                className="pv-btn pv-btn-primary px-7 py-3.5 text-xs uppercase tracking-widest font-bold"
              >
                Khám phá bộ sưu tập
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-4">
            {showcase.slice(0, 2).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className={`border border-[#D4AF37]/30 p-2 bg-[#1D1714] ${idx === 1 ? 'mt-8' : ''}`}>
                <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover" />
                <div className="text-xs text-[#D4AF37] italic pv-display text-center py-2">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Gold-Hairline Atelier Services */}
        <section data-pv-animate className="space-y-6">
          <h2 className="pv-display text-4xl text-center">Dịch vụ chế tác AI</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {features.slice(0, 6).map((f) => (
              <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface pv-card-interactive p-6 text-left space-y-3">
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#D4AF37]">{f.engine}</div>
                <h3 className="pv-display text-2xl">{f.name.vi}</h3>
                <p className="text-xs text-[#B8AA99] leading-relaxed">{f.description.vi}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Minimalist Gold-Hairline Vcoin Menu */}
        <section data-pv-animate className="pv-surface p-8 space-y-4">
          <h2 className="pv-display text-3xl text-[#D4AF37]">Bảng đặc quyền Vcoin</h2>
          <div className="divide-y divide-[#D4AF37]/20">
            {packages.slice(0, 6).map((pkg: any) => (
              <div key={pkg.id} className="py-3.5 flex items-center justify-between">
                <span className="pv-display text-xl">{pkg.credits} Vcoin</span>
                <div className="flex items-center gap-6">
                  <span className="text-sm text-[#B8AA99]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</span>
                  <button
                    type="button"
                    onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                    className="border border-[#D4AF37] px-4 py-1.5 text-xs text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#14100E] transition-colors"
                  >
                    Chọn gói
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="max-w-2xl mx-auto space-y-3">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="border-b border-[#D4AF37]/20 pb-3">
              <button type="button" onClick={() => setOpenFaq(openFaq === idx ? null : idx)} className="w-full text-left pv-display text-xl flex justify-between">
                <span>{item.q}</span>
                <span className="text-[#D4AF37]">{openFaq === idx ? '−' : '+'}</span>
              </button>
              {openFaq === idx && <p className="text-xs text-[#B8AA99] pt-2 leading-relaxed">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
