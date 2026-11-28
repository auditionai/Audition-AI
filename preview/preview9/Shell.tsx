import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview9Shell: React.FC<PreviewShellComponentProps> = ({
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
  const { profile, queueStats } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'bauhaus-lock'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'bauhaus-lock'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-9 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="bauhaus-primitives" intensity={0.85} />

      {/* Bold Primary Color-Block Header */}
      <header className="relative z-30 border-b-4 border-[#141414] grid grid-cols-12 bg-white">
        <button
          type="button"
          onClick={onBackToLanding}
          className="col-span-5 md:col-span-3 bg-[#D62828] text-white px-4 py-3 text-left border-r-4 border-[#141414] font-bold"
        >
          <span className="pv-display text-lg md:text-xl block leading-none">BAUHAUS.09</span>
          <span className="text-[10px] uppercase tracking-widest">AUDITION AI</span>
        </button>

        <div className="col-span-3 md:col-span-5 bg-[#F77F00] text-[#141414] px-4 py-3 border-r-4 border-[#141414] flex items-center justify-between font-bold text-xs">
          <span className="hidden sm:inline uppercase">ACTIVE: {queueStats.myImageProcessing + queueStats.myVideoProcessing} · WAIT: {queueStats.myQueued}</span>
          {isAuthenticated && (
            <button type="button" onClick={() => setShowCheckin(true)} className="bg-[#141414] text-white px-2.5 py-1 text-[11px]">
              +5 VC
            </button>
          )}
        </div>

        <div className="col-span-4 bg-[#003049] text-white px-3 py-3 flex items-center justify-end gap-2 text-xs font-bold">
          {isAuthenticated ? (
            <button type="button" onClick={() => onNavigate('topup')} className="bg-white text-[#141414] px-2.5 py-1">
              {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
            </button>
          ) : (
            <button type="button" onClick={() => onLogin('login')} className="bg-[#D62828] px-3 py-1">
              LOGIN
            </button>
          )}

          <div className="relative">
            <button type="button" onClick={() => setSwitcherOpen((p) => !p)} className="border-2 border-white px-2 py-1">
              P9/10 ▾
            </button>
            {switcherOpen && (
              <div className="bg-white text-[#141414] border-4 border-[#141414] absolute right-0 mt-2 w-64 p-2 z-50 space-y-1 max-h-80 overflow-y-auto">
                {PREVIEW_LIST.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const sub = window.location.pathname.replace(/^\/preview(10|[1-9])/, '') || '/home';
                      window.location.href = `/${p.id}${sub}${window.location.search}`;
                    }}
                    className={`w-full text-left px-2.5 py-1.5 text-xs font-bold ${p.id === 'preview9' ? 'bg-[#D62828] text-white' : 'hover:bg-[#EAE5DA]'}`}
                  >
                    {p.number}. {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="relative z-10 flex-1 flex">
        {/* Thick-Bordered Geometric Block Left Rail */}
        <aside className="hidden lg:flex w-64 shrink-0 border-r-4 border-[#141414] bg-white flex-col justify-between">
          <div>
            {navItems.map((item, idx) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              const blockColors = ['bg-[#D62828] text-white', 'bg-[#003049] text-white', 'bg-[#F77F00] text-[#141414]'];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#D62828'); onNavigate(item.id); }}
                  className={`w-full text-left px-4 py-3.5 border-b-2 border-[#141414] flex items-center justify-between text-xs font-bold uppercase ${
                    active ? blockColors[idx % blockColors.length] : 'hover:bg-[#EAE5DA]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <PvIcon name={item.icon} previewId="preview9" size={16} />
                    <span>{item.label}</span>
                  </span>
                  <span>{item.code}</span>
                </button>
              );
            })}
          </div>
          <div className="p-3 space-y-1 bg-[#EAE5DA] border-t-4 border-[#141414]">
            {SECONDARY_NAV.map((item) => (
              <button key={item.id} type="button" onClick={() => onNavigate(item.id)} className="w-full text-left px-2 py-1 text-xs font-bold hover:text-[#D62828]">
                ■ {item.label}
              </button>
            ))}
            {isAuthenticated && (
              <button type="button" onClick={() => void onLogout()} className="w-full text-left px-2 py-1 text-xs font-bold text-[#D62828]">
                ✕ ĐĂNG XUẤT
              </button>
            )}
          </div>
        </aside>

        <main ref={stageRef} className="flex-1 min-w-0 p-4 md:p-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Geometric Grid Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t-4 border-[#141414] grid grid-cols-5">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2.5 flex flex-col items-center gap-0.5 text-[10px] font-bold border-r last:border-r-0 border-[#141414] ${
                active ? 'bg-[#D62828] text-white' : ''
              }`}
            >
              <PvIcon name={item.icon} previewId="preview9" size={15} />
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
