import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview2Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'spatial-parallax'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-2 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="spatial-particles" intensity={1.2} />

      <header className="relative z-20 pt-6 px-4 flex justify-center">
        <div className="pv-surface px-5 py-2.5 rounded-full w-full max-w-4xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#38BDF8] to-[#A78BFA] text-[#04121E] font-bold text-xs flex items-center justify-center">
              S2
            </span>
            <span className="font-bold text-sm">Audition Spatial</span>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-4 py-1.5 rounded-full text-xs font-bold">
                Mở Không Gian
              </button>
            ) : (
              <>
                <button type="button" onClick={() => onLogin('login')} className="px-3.5 py-1.5 rounded-full text-xs text-[#94A3B8] hover:text-white">
                  Đăng nhập
                </button>
                <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-4 py-1.5 rounded-full text-xs font-bold">
                  Khởi tạo
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 py-14 space-y-24">
        {/* Centered Spatial Hero with Floating Glass Capsules */}
        <section data-pv-animate className="text-center max-w-3xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#38BDF8]/10 border border-[#38BDF8]/30 text-[#7DD3FC] text-xs font-mono">
            <PvIcon name="sparkles" previewId="preview2" size={14} />
            <span>{activePromo ? `ƯU ĐÃI +${activePromo.bonusPercent}% VCOIN` : 'VISIONARY 3D STUDIO · v42.0'}</span>
          </div>
          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight leading-[1.05] bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
            Sáng tạo nhân vật 3D trong không gian đa lớp
          </h1>
          <p className="text-[#94A3B8] text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Trải nghiệm phòng thu kính mờ chiều sâu cao: dựng ảnh 4K, ghép đôi Couple, Squad 8 người và điều khiển chuyển động Video AI.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#ffffff'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
              className="pv-btn pv-btn-primary px-7 py-3.5 rounded-full text-sm font-bold inline-flex items-center gap-2"
            >
              <PvIcon name="play" previewId="preview2" size={16} />
              <span>Bước vào không gian</span>
            </button>
          </div>

          {/* Floating Glass Orb Showcase */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-8 text-left">
            {showcase.slice(0, 4).map((item, idx) => (
              <div key={`${item.author}-${idx}`} className="pv-surface p-2.5 rounded-[24px] hover:-translate-y-2 transition-transform">
                <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover rounded-[18px]" />
                <div className="text-xs font-mono text-[#7DD3FC] px-2 pt-2">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Spatial Bento Capabilities */}
        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {features.slice(0, 6).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={onEnterStudio}
              className="pv-surface pv-card-interactive p-6 text-left space-y-3"
            >
              <span className="text-[11px] font-mono text-[#7DD3FC] uppercase">{f.toolType} · {f.engine}</span>
              <h3 className="text-lg font-bold text-white">{f.name.vi}</h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{f.description.vi}</p>
            </button>
          ))}
        </section>

        {/* Floating Glass Pricing Capsules */}
        <section data-pv-animate className="space-y-6">
          <h2 className="text-3xl font-bold text-center">Gói năng lượng Vcoin</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {packages.slice(0, 8).map((pkg: any) => (
              <div key={pkg.id} className="pv-surface pv-card-interactive p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="text-2xl font-extrabold text-[#7DD3FC]">{pkg.credits} VC</div>
                  <div className="text-xs font-mono text-[#94A3B8] mt-1">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
                </div>
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-btn pv-btn-primary w-full py-2 rounded-full text-xs font-bold"
                >
                  Nạp ngay
                </button>
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="max-w-2xl mx-auto space-y-3">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="pv-surface px-5 py-3">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full text-left font-semibold text-sm flex justify-between items-center"
              >
                <span>{item.q}</span>
                <PvIcon name="chevronDown" previewId="preview2" size={16} className={openFaq === idx ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
              {openFaq === idx && <p className="text-xs text-[#94A3B8] pt-2 leading-relaxed">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
