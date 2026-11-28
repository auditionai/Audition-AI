import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview3Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'arcade-beat'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-3 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="holo-prism" intensity={1.1} />

      <div className="relative z-20 bg-[#84CC16] text-[#0F172A] font-mono text-xs font-bold py-1.5 px-4 text-center">
        TOKYO ARCADE EDITION // {activePromo ? `BONUS +${activePromo.bonusPercent}% VCOIN` : 'SYNC RATE 100% · READY TO PLAY'}
      </div>

      <header className="relative z-20 max-w-7xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="bg-[#2563EB] text-white px-3 py-1 font-mono font-extrabold text-sm">AU//03</span>
          <span className="pv-display text-lg font-extrabold">TOKYO RHYTHM STUDIO</span>
        </div>
        <div className="flex gap-2">
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-4 py-2 text-xs font-mono font-bold">
              START GAME →
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="pv-btn pv-btn-secondary px-4 py-2 text-xs font-mono font-bold">
                LOGIN
              </button>
              <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-4 py-2 text-xs font-mono font-bold">
                NEW PLAYER
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-16">
        {/* Diagonal Y2K Poster Hero */}
        <section data-pv-animate className="pv-surface p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="pv-badge px-3 py-1 text-xs font-mono">COMBO x99 · 4K ENGINE</span>
            <h1 className="pv-display text-4xl md:text-6xl font-extrabold leading-[1.02]">
              ĐÁNH THỨC SÂN KHẤU AUDITION 3D
            </h1>
            <p className="text-sm md:text-base text-[#475569]">
              Giao diện Arcade nhịp độ cao: tạo ảnh nhân vật, ghép đôi Couple, Squad 8 người và Motion Control Video cực nhanh.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#84CC16'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
                className="pv-btn pv-btn-primary px-6 py-3 text-sm font-mono font-bold"
              >
                PLAY STUDIO NOW
              </button>
            </div>
          </div>
          <div className="lg:col-span-6 grid grid-cols-2 gap-3">
            {showcase.slice(0, 4).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="bg-[#0F172A] p-2 text-white">
                <img src={item.url} alt={item.author} className="w-full aspect-square object-cover" />
                <div className="font-mono text-[11px] text-[#84CC16] pt-1.5">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Arcade Cabinet Feature Selector */}
        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {features.slice(0, 6).map((f, i) => (
            <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface pv-card-interactive p-5 text-left space-y-2">
              <div className="flex justify-between font-mono text-xs">
                <span className="text-[#2563EB] font-bold">STAGE 0{i + 1}</span>
                <span>{f.engine}</span>
              </div>
              <h3 className="pv-display text-lg font-bold">{f.name.vi}</h3>
              <p className="text-xs text-[#475569]">{f.description.vi}</p>
            </button>
          ))}
        </section>

        {/* Stepped Pricing Tiers */}
        <section data-pv-animate className="space-y-4">
          <h2 className="pv-display text-3xl font-extrabold">COIN SHOP // SEPAY 24/7</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {packages.slice(0, 8).map((pkg: any) => (
              <div key={pkg.id} className="pv-surface p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="font-mono text-2xl font-extrabold text-[#2563EB]">{pkg.credits} VC</div>
                  <div className="text-xs font-mono text-[#475569]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
                </div>
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-btn pv-btn-primary py-2 text-xs font-mono font-bold"
                >
                  SELECT
                </button>
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="max-w-3xl space-y-2">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="pv-surface p-4">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full text-left font-bold text-sm flex justify-between"
              >
                <span>{item.q}</span>
                <PvIcon name="chevronDown" previewId="preview3" size={16} />
              </button>
              {openFaq === idx && <p className="text-xs text-[#475569] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
