import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview6Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'ocean-sine'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-6 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="bioluminescent-caustics" intensity={1.1} />

      <header className="relative z-20 max-w-6xl mx-auto px-4 pt-6 flex items-center justify-between">
        <div className="pv-display font-bold text-xl text-[#2DD4BF]">ABYSSAL // 06</div>
        <div className="flex gap-2">
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-5 py-2 rounded-full text-xs font-bold">
              Vào Đại Dương Studio
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="px-4 py-2 rounded-full border border-[#2DD4BF]/30 text-xs">
                Đăng nhập
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-4 py-2 rounded-full text-xs font-bold">
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 py-14 space-y-20">
        <section data-pv-animate className="text-center max-w-3xl mx-auto space-y-6">
          <span className="inline-block px-4 py-1.5 rounded-full bg-[#2DD4BF]/15 border border-[#2DD4BF]/30 text-[#2DD4BF] text-xs">
            {activePromo ? `Khuyến mãi +${activePromo.bonusPercent}% Vcoin` : 'Dòng chảy sáng tạo hữu cơ 4K'}
          </span>
          <h1 className="pv-display text-4xl sm:text-6xl font-extrabold leading-tight">
            Đánh thức ánh sáng <span className="text-[#2DD4BF]">bioluminescent</span> cho nhân vật Audition
          </h1>
          <p className="text-sm md:text-base text-[#7AB8B4] max-w-xl mx-auto">
            Chế tác ảnh 3D, Couple, Clan 8 người và video Motion Control trong môi trường chuyển động mềm mại như dòng nước.
          </p>
          <button
            type="button"
            onClick={(e) => { triggerClickRipple(e, '#2DD4BF'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
            className="pv-btn pv-btn-primary px-8 py-3.5 rounded-full text-sm font-bold"
          >
            Lặn vào Studio ngay
          </button>
        </section>

        {/* Staggered Masonry Showcase */}
        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-4 items-start">
          {showcase.slice(0, 4).map((item, idx) => (
            <div key={`${item.author}-${idx}`} className={`pv-surface p-2.5 ${idx % 2 === 1 ? 'md:mt-8' : ''}`}>
              <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover rounded-[20px]" />
              <div className="text-xs text-[#2DD4BF] px-2 pt-2">{item.author}</div>
            </div>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {features.slice(0, 6).map((f) => (
            <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface pv-card-interactive p-6 text-left space-y-2">
              <div className="text-xs text-[#FB7185] font-semibold">{f.engine}</div>
              <h3 className="pv-display text-xl font-bold">{f.name.vi}</h3>
              <p className="text-xs text-[#7AB8B4]">{f.description.vi}</p>
            </button>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {packages.slice(0, 8).map((pkg: any) => (
            <div key={pkg.id} className="pv-surface p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="pv-display text-2xl font-bold text-[#2DD4BF]">{pkg.credits} VC</div>
                <div className="text-xs text-[#7AB8B4]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
              </div>
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-btn pv-btn-primary py-2 rounded-full text-xs font-bold"
              >
                Chọn gói
              </button>
            </div>
          ))}
        </section>

        <section data-pv-animate className="max-w-2xl mx-auto space-y-3">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="pv-surface px-5 py-3">
              <button type="button" onClick={() => setOpenFaq(openFaq === idx ? null : idx)} className="w-full text-left font-bold text-sm flex justify-between">
                <span>{item.q}</span>
                <span className="text-[#2DD4BF]">{openFaq === idx ? '−' : '+'}</span>
              </button>
              {openFaq === idx && <p className="text-xs text-[#7AB8B4] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
