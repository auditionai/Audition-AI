import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview7Shell: React.FC<PreviewShellComponentProps> = ({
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

  useEffect(() => animatePageEntrance(rootRef.current, 'crt-scan'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'crt-scan'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-7 min-h-screen flex flex-col relative font-mono">
      <ThreeStage sceneKind="crt-vector-grid" intensity={0.7} />

      {/* Top CRT Command Bar */}
      <header className="relative z-30 border-b border-[#FFB000]/40 bg-[#0A0E0C] px-4 py-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBackToLanding} className="text-[#33FF66] font-bold">
            root@audition-ai:~#
          </button>
          <span className="hidden md:inline text-[#FFB000]">
            [PROC: IMG={queueStats.myImageProcessing} VID={queueStats.myVideoProcessing} Q={queueStats.myQueued}]
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <>
              <button type="button" onClick={() => onNavigate('topup')} className="border border-[#FFB000] px-2.5 py-1 text-[#FFB000]">
                BAL:{Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')}VC
              </button>
              <button type="button" onClick={() => setShowCheckin(true)} className="hidden sm:inline-flex border border-[#33FF66] px-2.5 py-1 text-[#33FF66]">
                [+5VC]
              </button>
              <button type="button" onClick={() => void onLogout()} className="border border-red-500/50 px-2 py-1 text-red-400">
                LOGOUT
              </button>
            </>
          ) : (
            <button type="button" onClick={() => onLogin('login')} className="bg-[#FFB000] text-[#0A0E0C] px-3 py-1 font-bold">
              LOGIN
            </button>
          )}

          <div className="relative">
            <button type="button" onClick={() => setSwitcherOpen((p) => !p)} className="border border-[#33FF66]/50 px-2 py-1 text-[#33FF66]">
              P7/10 ▾
            </button>
            {switcherOpen && (
              <div className="bg-[#101713] border border-[#FFB000] absolute right-0 mt-2 w-64 p-2 z-50 space-y-1 max-h-80 overflow-y-auto">
                {PREVIEW_LIST.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const sub = window.location.pathname.replace(/^\/preview(10|[1-9])/, '') || '/home';
                      window.location.href = `/${p.id}${sub}${window.location.search}`;
                    }}
                    className={`w-full text-left px-2 py-1 text-xs ${p.id === 'preview7' ? 'bg-[#FFB000] text-[#0A0E0C] font-bold' : 'text-[#33FF66] hover:bg-white/5'}`}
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
        {/* Left File-Tree Directory */}
        <aside className="hidden lg:flex w-60 shrink-0 border-r border-[#FFB000]/30 bg-[#0A0E0C]/90 p-3 flex-col justify-between text-xs">
          <div className="space-y-1">
            <div className="text-[#FFB000] pb-2 border-b border-[#FFB000]/25 mb-2">~/DIRECTORY</div>
            {[...navItems, ...SECONDARY_NAV].map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between ${
                    active ? 'bg-[#33FF66] text-[#0A0E0C] font-bold' : 'text-[#7CB38A] hover:text-[#FFB000]'
                  }`}
                >
                  <span>&gt; ./{item.shortLabel.toLowerCase()}</span>
                  <span>[{item.code}]</span>
                </button>
              );
            })}
          </div>
          <div className="text-[10px] text-[#7CB38A] border-t border-[#FFB000]/20 pt-2">
            SYS_STATUS: ONLINE<br />VER: 42.0-CRT
          </div>
        </aside>

        <main ref={stageRef} className="flex-1 min-w-0 p-4 md:p-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Function-Key Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0A0E0C] border-t border-[#FFB000] grid grid-cols-5 text-[10px]">
        {navItems.slice(0, 5).map((item, i) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2.5 text-center border-r last:border-r-0 border-[#FFB000]/30 ${
                active ? 'bg-[#FFB000] text-[#0A0E0C] font-bold' : 'text-[#33FF66]'
              }`}
            >
              F{i + 1} {item.shortLabel}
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
