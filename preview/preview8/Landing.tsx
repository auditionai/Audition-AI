import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview8Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'nordic-spring'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-8 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="nordic-clay-spheres" intensity={1} />

      <header className="relative z-20 max-w-6xl mx-auto px-4 md:px-8 py-6 flex items-center justify-between">
        <span className="pv-display text-2xl text-[#23201C]">Audition Nordic</span>
        <div className="flex gap-2">
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-5 py-2 rounded-full text-xs font-bold">
              Mở Studio
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="px-4 py-2 rounded-full bg-[#EFECE4] text-xs font-semibold">
                Đăng nhập
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-4 py-2 rounded-full text-xs font-bold">
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 md:px-8 py-8 space-y-16">
        <section data-pv-animate className="pv-surface p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="pv-badge px-3 py-1 text-xs font-semibold">
              {activePromo ? `Ưu đãi +${activePromo.bonusPercent}% Vcoin` : 'Ánh sáng tự nhiên · Tối giản Bắc Âu'}
            </span>
            <h1 className="pv-display text-4xl md:text-6xl leading-[1.08]">
              Không gian sáng tạo ấm áp cho nhân vật 3D.
            </h1>
            <p className="text-sm md:text-base text-[#6F6A61] leading-relaxed">
              Thiết kế thanh lịch, dịu mắt, tập trung trọn vẹn vào tác phẩm ảnh 4K và video vũ đạo Audition AI.
            </p>
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#C86D51'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
              className="pv-btn pv-btn-primary px-7 py-3.5 rounded-full text-sm font-bold"
            >
              Trải nghiệm ngay
            </button>
          </div>
          <div className="lg:col-span-6 grid grid-cols-2 gap-3">
            {showcase.slice(0, 4).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="bg-[#EFECE4] p-2 rounded-[20px]">
                <img src={item.url} alt={item.author} className="w-full aspect-square object-cover rounded-[14px]" />
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {features.slice(0, 6).map((f) => (
            <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface pv-card-interactive p-6 text-left space-y-2">
              <div className="text-xs text-[#5F7A61] font-semibold">{f.engine}</div>
              <h3 className="pv-display text-2xl">{f.name.vi}</h3>
              <p className="text-xs text-[#6F6A61]">{f.description.vi}</p>
            </button>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {packages.slice(0, 8).map((pkg: any) => (
            <div key={pkg.id} className="pv-surface p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="pv-display text-2xl text-[#C86D51]">{pkg.credits} VC</div>
                <div className="text-xs text-[#6F6A61]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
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

        <section data-pv-animate className="max-w-2xl mx-auto space-y-2.5">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="pv-surface px-5 py-3.5">
              <button type="button" onClick={() => setOpenFaq(openFaq === idx ? null : idx)} className="w-full text-left font-bold text-sm flex justify-between">
                <span>{item.q}</span>
                <span>{openFaq === idx ? '−' : '+'}</span>
              </button>
              {openFaq === idx && <p className="text-xs text-[#6F6A61] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
