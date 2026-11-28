import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview9Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'bauhaus-lock'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-9 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="bauhaus-primitives" intensity={1.1} />

      <header className="relative z-20 border-b-4 border-[#141414] bg-white px-4 md:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-6 h-6 bg-[#D62828] inline-block" />
          <span className="w-6 h-6 rounded-full bg-[#F77F00] inline-block" />
          <span className="pv-display text-xl">BAUHAUS AUDITION</span>
        </div>
        <div className="flex gap-2">
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-5 py-2 text-xs font-bold uppercase">
              Mở Studio →
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="border-2 border-[#141414] px-4 py-2 text-xs font-bold uppercase bg-white">
                Đăng nhập
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-4 py-2 text-xs font-bold uppercase">
                Đăng ký
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-14">
        {/* Constructivist Color-Block Poster Hero */}
        <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 border-4 border-[#141414] bg-white">
          <div className="lg:col-span-7 p-8 md:p-12 border-b-4 lg:border-b-0 lg:border-r-4 border-[#141414] space-y-6">
            <div className="pv-badge inline-block px-3 py-1 text-xs uppercase">
              {activePromo ? `KHUYẾN MÃI +${activePromo.bonusPercent}% VCOIN` : 'HÌNH HỌC KIẾN TẠO · 4K STUDIO'}
            </div>
            <h1 className="pv-display text-4xl sm:text-6xl leading-[0.98] uppercase">
              Kiến tạo nhân vật 3D theo ngôn ngữ Bauhaus.
            </h1>
            <p className="text-sm md:text-base text-[#4A4A46] max-w-xl">
              Màu khối mạnh mẽ, đường nét dứt khoát và quy trình dựng ảnh – video AI Audition siêu tốc.
            </p>
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#D62828'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
              className="pv-btn pv-btn-primary px-7 py-3.5 text-sm font-bold uppercase"
            >
              Khởi chạy Studio →
            </button>
          </div>
          <div className="lg:col-span-5 bg-[#003049] p-6 grid grid-cols-2 gap-3">
            {showcase.slice(0, 4).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="bg-white border-2 border-[#141414] p-1.5">
                <img src={item.url} alt={item.author} className="w-full aspect-square object-cover" />
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {features.slice(0, 6).map((f) => (
            <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface pv-card-interactive p-6 text-left space-y-2">
              <div className="text-xs font-bold text-[#D62828] uppercase">{f.engine}</div>
              <h3 className="pv-display text-xl uppercase">{f.name.vi}</h3>
              <p className="text-xs text-[#4A4A46]">{f.description.vi}</p>
            </button>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {packages.slice(0, 8).map((pkg: any) => (
            <div key={pkg.id} className="pv-surface p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="pv-display text-2xl text-[#003049]">{pkg.credits} VC</div>
                <div className="text-xs font-bold text-[#4A4A46]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
              </div>
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="pv-btn pv-btn-primary py-2 text-xs font-bold uppercase"
              >
                Chọn gói
              </button>
            </div>
          ))}
        </section>

        <section data-pv-animate className="max-w-3xl space-y-2">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="pv-surface p-4">
              <button type="button" onClick={() => setOpenFaq(openFaq === idx ? null : idx)} className="w-full text-left font-bold text-sm flex justify-between uppercase">
                <span>{item.q}</span>
                <span>{openFaq === idx ? '−' : '+'}</span>
              </button>
              {openFaq === idx && <p className="text-xs text-[#4A4A46] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
