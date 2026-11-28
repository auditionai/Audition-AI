import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview4Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'mechanical-detent'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-4 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="wireframe-terrain" intensity={0.8} />

      <header className="relative z-10 border-b border-[#C8C8C2] bg-[#F7F7F5]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex items-center justify-between font-mono text-xs">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 bg-[#FF4F00]" />
            <span className="font-bold">AUDITION // SWISS PRECISION 42.0</span>
          </div>
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-4 py-1.5 font-bold">
                OPEN STUDIO
              </button>
            ) : (
              <>
                <button type="button" onClick={() => onLogin('login')} className="border border-[#C8C8C2] px-3 py-1.5">
                  LOGIN
                </button>
                <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-3 py-1.5 font-bold">
                  REGISTER
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-12">
        {/* Exposed 12-Column Technical Blueprint Grid */}
        <section data-pv-animate className="border border-[#C8C8C2] bg-[#F7F7F5] grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 md:p-10 border-b lg:border-b-0 lg:border-r border-[#C8C8C2] space-y-6">
            <div className="font-mono text-xs text-[#FF4F00] font-bold">
              SPECIFICATION SHEET // {activePromo ? `PROMO +${activePromo.bonusPercent}%` : '4K RENDER PIPELINE'}
            </div>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.04]">
              Hệ thống sản xuất ảnh &amp; video 3D chuẩn kỹ thuật.
            </h1>
            <p className="text-sm text-[#5E5E58] max-w-xl leading-relaxed">
              Thiết kế công nghiệp tối giản: kiểm soát chính xác từng thông số model, tỷ lệ khung hình, độ phân giải 4K và hàng đợi realtime.
            </p>
            <button
              type="button"
              onClick={(e) => { triggerClickRipple(e, '#ffffff'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
              className="pv-btn pv-btn-primary px-6 py-3 text-xs font-mono font-bold"
            >
              INITIALIZE WORKSPACE →
            </button>
          </div>

          <div className="lg:col-span-4 divide-y divide-[#C8C8C2] font-mono text-xs">
            <div className="p-4 flex justify-between"><span className="text-[#5E5E58]">TOOLS</span><strong>14 MODULES</strong></div>
            <div className="p-4 flex justify-between"><span className="text-[#5E5E58]">OUTPUT</span><strong>UP TO 4K</strong></div>
            <div className="p-4 flex justify-between"><span className="text-[#5E5E58]">PAYMENT</span><strong>SEPAY QR 24/7</strong></div>
            <div className="p-4">
              <img src={showcase[0]?.url} alt="Sample" className="w-full aspect-video object-cover border border-[#C8C8C2]" />
            </div>
          </div>
        </section>

        {/* Mechanical Module Matrix */}
        <section data-pv-animate className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[#C8C8C2] bg-[#F7F7F5]">
          {features.slice(0, 6).map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={onEnterStudio}
              className="p-5 text-left border-r border-b border-[#C8C8C2] hover:bg-[#ECECE9] transition-colors space-y-2"
            >
              <div className="font-mono text-[11px] text-[#FF4F00]">MOD-0{i + 1} · {f.engine}</div>
              <div className="font-bold text-base">{f.name.vi}</div>
              <div className="text-xs text-[#5E5E58]">{f.description.vi}</div>
            </button>
          ))}
        </section>

        {/* Tabular Vcoin Matrix */}
        <section data-pv-animate className="border border-[#C8C8C2] bg-[#F7F7F5] p-6 space-y-4">
          <div className="font-mono text-xs font-bold">VCOIN ALLOCATION MATRIX</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {packages.slice(0, 8).map((pkg: any) => (
              <div key={pkg.id} className="border border-[#C8C8C2] p-4 bg-[#ECECE9] flex flex-col justify-between gap-3">
                <div className="font-mono">
                  <div className="text-xl font-bold">{pkg.credits} VC</div>
                  <div className="text-xs text-[#5E5E58]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
                </div>
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="pv-btn pv-btn-primary py-1.5 text-xs font-mono font-bold"
                >
                  SELECT
                </button>
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="border border-[#C8C8C2] bg-[#F7F7F5] divide-y divide-[#C8C8C2] max-w-3xl">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="p-4">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full text-left font-mono text-xs font-bold flex justify-between"
              >
                <span>0{idx + 1}. {item.q}</span>
                <span>{openFaq === idx ? '[-]' : '[+]'}</span>
              </button>
              {openFaq === idx && <p className="text-xs text-[#5E5E58] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
