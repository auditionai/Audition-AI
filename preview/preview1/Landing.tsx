import React, { useEffect, useRef, useState } from 'react';
import { PreviewLandingComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { FAQ_ITEMS, useLandingData } from '../shared/usePreviewData';

export const Preview1Landing: React.FC<PreviewLandingComponentProps> = ({
  isAuthenticated,
  onEnterStudio,
  onLogin,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { packages, activePromo, showcase, features } = useLandingData();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => animatePageEntrance(rootRef.current, 'brutalist-snap'), []);

  return (
    <div ref={rootRef} className="pv-root pv-theme-1 min-h-screen relative overflow-x-hidden">
      <ThreeStage sceneKind="wireframe-sculpture" intensity={0.9} />

      {/* Newspaper Frontpage Masthead */}
      <header className="relative z-10 border-b-4 border-[#111111] bg-[#FFFDF8]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-4 flex items-center justify-between gap-4 border-b border-[#111111]">
          <span className="font-mono text-xs uppercase tracking-widest">VOL. 42 · VIETNAM EDITION</span>
          <span className="font-mono text-xs text-[#E63946] font-bold">
            {activePromo ? `PROMO +${activePromo.bonusPercent}% VCOIN` : 'STUDIO AI 4K · 24/7'}
          </span>
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button type="button" onClick={onEnterStudio} className="pv-btn pv-btn-primary px-4 py-1.5 text-xs font-bold">
                Mở Studio →
              </button>
            ) : (
              <>
                <button type="button" onClick={() => onLogin('login')} className="pv-btn pv-btn-secondary px-3 py-1.5 text-xs font-bold">
                  Đăng nhập
                </button>
                <button type="button" onClick={() => onLogin('register')} className="pv-btn pv-btn-primary px-3 py-1.5 text-xs font-bold">
                  Đăng ký
                </button>
              </>
            )}
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 text-center">
          <h1 className="pv-display text-5xl sm:text-7xl md:text-8xl tracking-tight leading-none">
            AUDITION CHRONICLE
          </h1>
          <p className="font-mono text-xs uppercase tracking-[0.25em] mt-3 text-[#52504A]">
            ẤN PHẨM SÁNG TẠO ẢNH 3D · COUPLE · SQUAD &amp; MOTION CONTROL VIDEO
          </p>
        </div>
      </header>

      {/* 3-Column Broadsheet Hero */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-14">
        <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 border-2 border-[#111111] bg-[#FFFDF8]">
          <div className="lg:col-span-4 p-6 md:p-8 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] flex flex-col justify-between gap-6">
            <div>
              <span className="inline-block bg-[#E63946] text-white font-mono text-[11px] px-2.5 py-1 font-bold uppercase mb-4">
                Trang nhất · Chuyên đề AI
              </span>
              <h2 className="pv-display text-3xl md:text-4xl leading-[1.08]">
                Khi nhân vật game bước ra khỏi màn hình ở chuẩn 4K.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#52504A]">
                Từ ảnh chụp màn hình Audition đơn giản, hệ thống tự động dựng lại ánh sáng sân khấu, khóa khuôn mặt và tạo video vũ đạo chuẩn xác.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#ffffff'); isAuthenticated ? onEnterStudio() : onLogin('login'); }}
                className="pv-btn pv-btn-primary w-full py-3 text-sm font-bold flex items-center justify-center gap-2"
              >
                <span>Bắt đầu xuất bản ngay</span>
                <PvIcon name="arrowRight" previewId="preview1" size={16} />
              </button>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#111111]/20 font-mono text-center text-xs">
                <div><strong>14+</strong><br /><span className="text-[10px]">Công cụ</span></div>
                <div><strong>4K</strong><br /><span className="text-[10px]">Độ nét</span></div>
                <div><strong>24/7</strong><br /><span className="text-[10px]">SePay</span></div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-4 border-b-2 lg:border-b-0 lg:border-r-2 border-[#111111] bg-[#EFECE3]">
            <img
              src="/assets/audition-characters/desktop-hero-squad-light-v2.webp"
              alt="Audition AI Broadsheet Cover"
              className="w-full h-full min-h-[300px] object-cover border-2 border-[#111111]"
            />
          </div>

          <div className="lg:col-span-3 p-6 flex flex-col justify-between gap-4">
            <div className="font-mono text-xs uppercase font-bold border-b-2 border-[#111111] pb-2">
              Mục lục công cụ nổi bật
            </div>
            <div className="divide-y divide-[#111111]/20">
              {features.slice(0, 5).map((f, idx) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={onEnterStudio}
                  className="w-full py-3 text-left flex items-start justify-between gap-2 hover:text-[#E63946] transition-colors"
                >
                  <div>
                    <div className="font-mono text-[10px] text-[#52504A]">0{idx + 1} · {f.toolType}</div>
                    <div className="font-bold text-sm">{f.name.vi}</div>
                  </div>
                  <span className="font-mono text-xs">→</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Showcase Gallery Strip */}
        <section data-pv-animate className="space-y-4">
          <div className="flex items-baseline justify-between border-b-2 border-[#111111] pb-2">
            <h2 className="pv-display text-3xl">Tác phẩm cộng đồng</h2>
            <span className="font-mono text-xs">BỘ SƯU TẬP TUYỂN CHỌN</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {showcase.slice(0, 4).map((item, i) => (
              <div key={`${item.author}-${i}`} className="pv-surface p-2.5">
                <img src={item.url} alt={item.author} className="w-full aspect-[3/4] object-cover border border-[#111111]" />
                <div className="font-mono text-xs font-bold mt-2">{item.author}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Tabular Vcoin Price List */}
        <section data-pv-animate className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 pv-surface p-6">
            <h2 className="pv-display text-3xl border-b-2 border-[#111111] pb-3 mb-4">Bảng Giá Vcoin Chính Thức</h2>
            <div className="divide-y-2 divide-[#111111]">
              {packages.map((pkg: any) => (
                <div key={pkg.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-bold text-base">{pkg.credits} Vcoin</span>
                    {pkg.is_popular && <span className="ml-2 bg-[#E63946] text-white font-mono text-[10px] px-2 py-0.5">HOT</span>}
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-sm font-bold">{Number(pkg.price_vnd || 0).toLocaleString('vi-VN')}đ</span>
                    <button
                      type="button"
                      onClick={() => (isAuthenticated ? onEnterStudio() : onLogin('login'))}
                      className="pv-btn pv-btn-primary px-3 py-1.5 text-xs font-bold"
                    >
                      Mua
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 pv-surface p-6 space-y-3">
            <h2 className="pv-display text-3xl border-b-2 border-[#111111] pb-3">Hỏi &amp; Đáp Nhanh</h2>
            {FAQ_ITEMS.map((item, idx) => (
              <div key={item.q} className="border-b border-[#111111]/25 pb-2">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="w-full text-left py-2 font-bold text-sm flex justify-between items-center"
                >
                  <span>{item.q}</span>
                  <span className="font-mono">{openFaq === idx ? '−' : '+'}</span>
                </button>
                {openFaq === idx && <p className="text-xs text-[#52504A] pb-2 leading-relaxed">{item.a}</p>}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
