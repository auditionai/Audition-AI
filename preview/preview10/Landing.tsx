import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview10Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="iridescent-torus-knot" intensity={1.15} />

      <header className="relative z-20 pt-6 px-4 flex justify-center">
        <div className="pv-surface rounded-full px-6 py-3 w-full max-w-5xl flex items-center justify-between">
          <span className="pv-display font-bold text-lg bg-gradient-to-r from-[#6366F1] to-[#EC4899] bg-clip-text text-transparent">
            AUDITION PEARL
          </span>
          <div className="flex gap-2">
            {isAuthenticated ? (
              <button type="button" onClick={onEnterStudio} className="px-5 py-2 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-xs font-bold">
                Mở Studio
              </button>
            ) : (
              <>
                <button type="button" onClick={() => onLogin('login')} className="px-4 py-2 rounded-full border border-indigo-200 text-xs font-bold">
                  Đăng nhập
                </button>
                <button type="button" onClick={() => onLogin('register')} className="px-4 py-2 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-xs font-bold">
                  Đăng ký
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 py-14 space-y-20">
        <section data-pv-animate className="text-center max-w-3xl mx-auto space-y-6">
          <span className="inline-block px-4 py-1.5 rounded-full bg-white border border-indigo-200 text-xs font-bold text-[#6366F1]">
            {activePromo ? `Khuyến mãi +${activePromo.bonusPercent}% Vcoin` : 'IRIDESCENT PEARL · FUTURE-POP 4K'}
          </span>
          <h1 className="pv-display text-4xl sm:text-6xl font-extrabold leading-tight">
            Ánh sắc ngọc trai cho thế hệ sáng tạo <span className="bg-gradient-to-r from-[#6366F1] via-[#EC4899] to-[#0EA5E9] bg-clip-text text-transparent">Audition 3D</span>
          </h1>
          <p className="text-sm md:text-base text-[#64748B] max-w-xl mx-auto">
            Nền sáng tinh khiết kết hợp chuyển động đàn hồi mượt mà, biến mọi khoảnh khắc nhân vật thành tác phẩm tương lai.
          </p>
          <button
            type="button"
            onClick={(e) => { triggerClickRipple(e, '#EC4899'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
            className="px-8 py-3.5 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-sm font-bold shadow-lg"
          >
            Khám phá Pearl Studio
          </button>
        </section>

        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {showcase.slice(0, 4).map((item, idx) => (
            <div key={`${item.author}-${idx}`} className="pv-surface p-2.5">
              <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover rounded-[16px]" />
              <div className="text-xs font-bold text-[#6366F1] px-2 pt-2">{item.author}</div>
            </div>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {features.slice(0, 6).map((f) => (
            <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface pv-card-interactive p-6 text-left space-y-2">
              <div className="text-xs font-bold text-[#EC4899]">{f.engine}</div>
              <h3 className="pv-display text-lg font-bold">{f.name.vi}</h3>
              <p className="text-xs text-[#64748B]">{f.description.vi}</p>
            </button>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {packages.slice(0, 8).map((pkg: any) => (
            <div key={pkg.id} className="pv-surface p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="pv-display text-2xl font-bold text-[#6366F1]">{pkg.credits} VC</div>
                <div className="text-xs text-[#64748B]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
              </div>
              <button
                type="button"
                onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                className="py-2 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-xs font-bold"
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
              {openFaq === idx && <p className="text-xs text-[#64748B] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
