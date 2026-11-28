import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview5Shell: React.FC<PreviewShellComponentProps> = ({
  currentView,
  selectedFeature,
  isAuthenticated,
  userRole,
  showCheckin,
  setShowCheckin,
  onNavigate,
  onLogin,
  onLogout,
  onBackToLanding,
  children,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [atelierMenu, setAtelierMenu] = useState(false);
  const { profile, queueStats } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'silk-curtain'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'silk-curtain'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-5 min-h-screen flex flex-col lg:flex-row relative">
      <ThreeStage sceneKind="velvet-gold-wave" intensity={0.8} />

      {/* Vertical Rotated Editorial Rail (Desktop) */}
      <aside className="hidden lg:flex w-14 shrink-0 border-r border-[#D4AF37]/20 bg-[#14100E] flex-col items-center justify-between py-6 relative z-30">
        <button
          type="button"
          onClick={onBackToLanding}
          className="pv-display text-lg text-[#D4AF37] italic font-semibold"
          title="Atelier Home"
        >
          V·5
        </button>

        <div className="flex flex-col items-center gap-6">
          {navItems.slice(0, 6).map((item) => {
            const active = isPreviewNavActive(item.id, currentView, selectedFeature);
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#D4AF37'); onNavigate(item.id); }}
                style={{ writingMode: 'vertical-rl' }}
                className={`rotate-180 text-[11px] uppercase tracking-[0.2em] py-1 transition-colors ${
                  active ? 'text-[#D4AF37] font-bold' : 'text-[#B8AA99] hover:text-[#FAF6F0]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setAtelierMenu((p) => !p)}
          className="text-[#D4AF37]"
          title="Mở toàn bộ mục lục"
        >
          <PvIcon name="menu" previewId="preview5" size={18} />
        </button>
      </aside>

      {/* Main Atelier Canvas */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Centered Serif Crest Topbar */}
        <header className="border-b border-[#D4AF37]/20 px-4 md:px-10 py-3.5 flex items-center justify-between gap-4 bg-[#14100E]/85 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAtelierMenu(true)}
              className="lg:hidden text-[#D4AF37] p-1"
            >
              <PvIcon name="menu" previewId="preview5" size={18} />
            </button>
            <span className="text-[11px] uppercase tracking-[0.22em] text-[#B8AA99] hidden sm:inline">
              Q {queueStats.myImageProcessing + queueStats.myVideoProcessing} Active · {queueStats.myQueued} Wait
            </span>
          </div>

          <button type="button" onClick={() => onNavigate('home')} className="pv-display text-2xl md:text-3xl tracking-wide text-[#FAF6F0]">
            MAISON <span className="text-[#D4AF37] italic">AUDITION</span>
          </button>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('topup')}
                  className="border border-[#D4AF37]/40 px-3 py-1 text-xs text-[#D4AF37]"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="hidden sm:inline-flex text-xs text-[#E7D4B5] hover:text-[#D4AF37]"
                >
                  Điểm danh
                </button>
              </>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn pv-btn-primary px-4 py-1.5 text-xs font-semibold">
                Sign In
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="border border-[#D4AF37]/30 px-2.5 py-1 text-xs text-[#B8AA99]"
              >
                P5/10 ▾
              </button>
              {switcherOpen && (
                <div className="pv-surface absolute right-0 mt-2 w-64 p-2 z-50 space-y-1 max-h-80 overflow-y-auto">
                  {PREVIEW_LIST.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const sub = window.location.pathname.replace(/^\/preview(10|[1-9])/, '') || '/home';
                        window.location.href = `/${p.id}${sub}${window.location.search}`;
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs ${p.id === 'preview5' ? 'bg-[#D4AF37] text-[#14100E] font-bold' : 'hover:bg-white/5'}`}
                    >
                      {p.number}. {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        <main ref={stageRef} className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-10 py-8 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Atelier Full Slide-Over Menu */}
      {atelierMenu && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex">
          <div className="w-80 bg-[#1D1714] border-r border-[#D4AF37]/30 p-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
                <span className="pv-display text-2xl text-[#D4AF37] italic">Atelier Index</span>
                <button type="button" onClick={() => setAtelierMenu(false)} className="text-[#B8AA99]">
                  <PvIcon name="close" previewId="preview5" size={18} />
                </button>
              </div>
              <div className="space-y-1.5">
                {[...navItems, ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setAtelierMenu(false); onNavigate(item.id); }}
                    className={`w-full text-left px-3 py-2 text-xs tracking-wide flex items-center gap-2.5 ${
                      isPreviewNavActive(item.id, currentView, selectedFeature) ? 'text-[#D4AF37] font-bold' : 'text-[#FAF6F0]/80 hover:text-[#D4AF37]'
                    }`}
                  >
                    <PvIcon name={item.icon} previewId="preview5" size={15} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {isAuthenticated && (
              <button type="button" onClick={() => void onLogout()} className="border border-[#D4AF37]/40 py-2.5 text-xs text-[#D4AF37]">
                Đăng xuất
              </button>
            )}
          </div>
          <div className="flex-1" onClick={() => setAtelierMenu(false)} />
        </div>
      )}

      {/* Mobile Slim Atelier Bottom Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#14100E]/95 border-t border-[#D4AF37]/25 grid grid-cols-5">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2.5 flex flex-col items-center gap-0.5 text-[10px] ${
                active ? 'text-[#D4AF37] font-bold' : 'text-[#B8AA99]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview5" size={15} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {showCheckin && (
        <DailyCheckin
          lang="vi"
          onSuccess={() => { window.dispatchEvent(new Event('balance_updated')); setShowCheckin(false); }}
          onClose={() => setShowCheckin(false)}
        />
      )}
    </div>
  );
};
