import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview7Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'crt-scan'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-7 min-h-screen relative overflow-x-hidden font-mono">
      <ThreeStage sceneKind="crt-vector-grid" intensity={0.9} />

      <header className="relative z-20 border-b border-[#FFB000]/40 px-4 md:px-8 py-3 flex items-center justify-between text-xs bg-[#0A0E0C]/90">
        <span className="text-[#33FF66] font-bold">AUDITION_OS v42.0 [TERMINAL_EDITION]</span>
        <div className="flex gap-2">
          {isAuthenticated ? (
            <button type="button" onClick={onEnterStudio} className="bg-[#33FF66] text-[#0A0E0C] px-4 py-1.5 font-bold">
              [EXEC_STUDIO]
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onLogin('login')} className="border border-[#FFB000] px-3 py-1.5 text-[#FFB000]">
                [LOGIN]
              </button>
              <button type="button" onClick={() => onLogin('register')} className="bg-[#FFB000] text-[#0A0E0C] px-3 py-1.5 font-bold">
                [REGISTER]
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 md:px-8 py-10 space-y-12">
        {/* Terminal Boot Hero */}
        <section data-pv-animate className="pv-surface p-6 md:p-8 space-y-5">
          <div className="text-xs text-[#33FF66]">
            &gt; BOOT_SEQUENCE: OK | {activePromo ? `PROMO_ACTIVE: +${activePromo.bonusPercent}% VCOIN` : 'RENDER_ENGINE: 4K_READY'}
          </div>
          <h1 className="pv-display text-3xl sm:text-5xl text-[#FFB000] font-bold leading-tight">
            &gt;_ TRẠM ĐIỀU KHIỂN SÁNG TẠO AUDITION AI
          </h1>
          <p className="text-xs md:text-sm text-[#7CB38A] max-w-2xl leading-relaxed">
            Thực thi lệnh tạo ảnh 3D, Couple, Clan 8 nhân vật, chỉnh sửa 4K và Motion Control Video trực tiếp từ giao diện command-center cổ điển.
          </p>
          <button
            type="button"
            onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
            className="bg-[#33FF66] text-[#0A0E0C] px-6 py-3 text-xs font-bold"
          >
            &gt; RUN_AUDITION_STUDIO.EXE
          </button>
        </section>

        <section data-pv-animate className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {showcase.slice(0, 4).map((item, idx) => (
            <div key={`${item.author}-${idx}`} className="pv-surface p-2">
              <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover" />
              <div className="text-[11px] text-[#33FF66] pt-1.5">&gt; {item.author}</div>
            </div>
          ))}
        </section>

        <section data-pv-animate className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {features.slice(0, 6).map((f, i) => (
            <button key={f.id} type="button" onClick={onEnterStudio} className="pv-surface p-4 text-left space-y-1.5 hover:border-[#33FF66]">
              <div className="text-[10px] text-[#FFB000]">CMD_0{i + 1} // {f.engine}</div>
              <div className="text-sm font-bold text-[#33FF66]">{f.name.vi}</div>
              <div className="text-xs text-[#7CB38A]">{f.description.vi}</div>
            </button>
          ))}
        </section>

        <section data-pv-animate className="pv-surface p-5 space-y-3">
          <div className="text-xs text-[#FFB000] font-bold">&gt; VCOIN_PACKS.DAT</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {packages.slice(0, 8).map((pkg: any) => (
              <div key={pkg.id} className="border border-[#33FF66]/40 p-3 space-y-2">
                <div className="text-lg font-bold text-[#33FF66]">{pkg.credits} VC</div>
                <div className="text-xs text-[#FFB000]">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</div>
                <button
                  type="button"
                  onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                  className="w-full bg-[#FFB000] text-[#0A0E0C] py-1 text-xs font-bold"
                >
                  [BUY]
                </button>
              </div>
            ))}
          </div>
        </section>

        <section data-pv-animate className="space-y-2 max-w-3xl">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q} className="pv-surface p-3 text-xs">
              <button type="button" onClick={() => setOpenFaq(openFaq === idx ? null : idx)} className="w-full text-left font-bold text-[#FFB000] flex justify-between">
                <span>&gt; {item.q}</span>
                <span>{openFaq === idx ? '[-]' : '[+]'}</span>
              </button>
              {openFaq === idx && <p className="text-[#7CB38A] pt-2">{item.a}</p>}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
