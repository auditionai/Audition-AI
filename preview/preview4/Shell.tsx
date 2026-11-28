import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview4Shell: React.FC<PreviewShellComponentProps> = ({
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
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'mechanical-detent'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'mechanical-detent'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-4 min-h-screen flex flex-col lg:flex-row relative">
      <ThreeStage sceneKind="wireframe-terrain" intensity={0.6} />

      {/* Slim Fixed Left Technical Index Rail */}
      <aside className="hidden lg:flex w-16 shrink-0 flex-col justify-between items-center py-4 border-r border-[#C8C8C2] bg-[#F7F7F5] relative z-30">
        <button
          type="button"
          onClick={onBackToLanding}
          className="w-10 h-10 bg-[#FF4F00] text-white font-mono text-xs font-bold flex items-center justify-center"
          title="Landing"
        >
          04
        </button>

        <nav className="flex flex-col gap-1.5">
          {navItems.map((item) => {
            const active = isPreviewNavActive(item.id, currentView, selectedFeature);
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#FF4F00'); onNavigate(item.id); }}
                title={`${item.code} ${item.label}`}
                className={`w-10 h-10 flex flex-col items-center justify-center border transition-colors ${
                  active
                    ? 'bg-[#1C1C1C] text-white border-[#1C1C1C]'
                    : 'bg-transparent text-[#5E5E58] border-transparent hover:border-[#C8C8C2]'
                }`}
              >
                <PvIcon name={item.icon} previewId="preview4" size={15} />
                <span className="text-[8px] font-mono mt-0.5">{item.code}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col gap-1.5">
          {SECONDARY_NAV.slice(0, 2).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              title={item.label}
              className="w-10 h-10 flex items-center justify-center text-[#5E5E58] hover:text-[#1C1C1C]"
            >
              <PvIcon name={item.icon} previewId="preview4" size={15} />
            </button>
          ))}
        </div>
      </aside>

      {/* Main Technical Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Hardware Spec Bar */}
        <header className="border-b border-[#C8C8C2] bg-[#F7F7F5] px-4 md:px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 font-mono text-xs">
            <span className="w-2 h-2 rounded-full bg-[#FF4F00]" />
            <span className="font-bold">TE-42 // SWISS INSTRUMENT</span>
            <span className="hidden md:inline text-[#5E5E58]">
              | IMG {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'} · VID {queueStats.myVideoProcessing} · Q {queueStats.myQueued}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('topup')}
                  className="border border-[#C8C8C2] bg-[#ECECE9] px-3 py-1 text-xs font-mono font-bold"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="hidden sm:inline-flex pv-btn pv-btn-primary px-3 py-1 text-xs font-mono font-bold"
                >
                  CHECK-IN
                </button>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="border border-[#C8C8C2] px-2.5 py-1 text-xs font-mono"
                >
                  EXIT
                </button>
              </>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn pv-btn-primary px-4 py-1 text-xs font-mono font-bold">
                AUTH
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="border border-[#C8C8C2] px-2.5 py-1 text-xs font-mono"
              >
                P4/10 ▾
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
                      className={`w-full text-left px-2.5 py-1.5 text-xs font-mono ${p.id === 'preview4' ? 'bg-[#FF4F00] text-white font-bold' : 'hover:bg-[#ECECE9]'}`}
                    >
                      {p.number}. {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        <main ref={stageRef} className="flex-1 p-4 md:p-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Compact Instrument Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#F7F7F5] border-t border-[#C8C8C2] grid grid-cols-5">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2.5 flex flex-col items-center gap-0.5 text-[10px] font-mono border-r last:border-r-0 border-[#C8C8C2] ${
                active ? 'bg-[#FF4F00] text-white font-bold' : 'text-[#5E5E58]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview4" size={15} />
              <span>{item.code}</span>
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
