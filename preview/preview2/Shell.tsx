import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview2Shell: React.FC<PreviewShellComponentProps> = ({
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
  const [moreOpen, setMoreOpen] = useState(false);
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'spatial-parallax'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'spatial-parallax'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-2 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="spatial-particles" intensity={0.95} />

      {/* Top Floating Spatial Status Capsule — NO sidebar */}
      <header className="relative z-30 pt-4 px-4 md:px-8 flex justify-center">
        <div className="pv-surface px-4 py-2 rounded-full flex items-center justify-between gap-4 w-full max-w-5xl">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#38BDF8] to-[#A78BFA] text-[#04121E] font-bold text-xs flex items-center justify-center">
              S2
            </span>
            <span className="font-bold text-sm tracking-tight hidden sm:inline">Spatial Studio</span>
          </button>

          <div className="hidden md:flex items-center gap-3 text-[11px] font-mono text-[#94A3B8]">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
              IMG {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
              VID {queueStats.myVideoProcessing}/{Number.isFinite(limits.user.videoProcessing) ? limits.user.videoProcessing : '∞'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
              WAIT {queueStats.myQueued}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#38BDF8'); onNavigate('topup'); }}
                  className="px-3 py-1.5 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[#7DD3FC] text-xs font-mono font-bold"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold"
                >
                  Điểm danh
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onLogin('login')}
                className="pv-btn pv-btn-primary px-4 py-1.5 rounded-full text-xs font-bold"
              >
                Đăng nhập
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="px-3 py-1.5 rounded-full bg-white/5 border border-white/15 text-xs font-mono"
              >
                P2/10 ▾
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
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-xs ${p.id === 'preview2' ? 'bg-[#38BDF8] text-[#04121E] font-bold' : 'hover:bg-white/10'}`}
                    >
                      {p.number}. {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main ref={stageRef} className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-6 pb-28">
        {children}
      </main>

      {/* Bottom Floating Spatial Glass Dock (Desktop + Mobile) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[95vw]">
        <div className="pv-surface px-2.5 py-2 rounded-full flex items-center gap-1 md:gap-1.5 shadow-2xl">
          {navItems.slice(0, 6).map((item) => {
            const active = isPreviewNavActive(item.id, currentView, selectedFeature);
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => { triggerClickRipple(e, '#38BDF8'); onNavigate(item.id); }}
                title={item.label}
                className={`group relative px-3 py-2 rounded-full flex items-center gap-2 text-xs font-semibold transition-all duration-300 hover:-translate-y-1.5 hover:scale-105 ${
                  active ? 'bg-[#38BDF8] text-[#04121E] shadow-[0_0_20px_rgba(56,189,248,0.5)]' : 'text-[#94A3B8] hover:text-white hover:bg-white/10'
                }`}
              >
                <PvIcon name={item.icon} previewId="preview2" size={17} />
                <span className="hidden md:inline">{item.shortLabel}</span>
              </button>
            );
          })}

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((p) => !p)}
              className="px-3 py-2 rounded-full text-[#94A3B8] hover:text-white hover:bg-white/10 transition-all"
              title="Thêm"
            >
              <PvIcon name="grid" previewId="preview2" size={17} />
            </button>
            {moreOpen && (
              <div className="pv-surface absolute bottom-14 right-0 w-56 p-2 space-y-1 z-50">
                {[...navItems.slice(6), ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setMoreOpen(false); onNavigate(item.id); }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs hover:bg-white/10 flex items-center gap-2"
                  >
                    <PvIcon name={item.icon} previewId="preview2" size={14} />
                    <span>{item.label}</span>
                  </button>
                ))}
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => void onLogout()}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
                  >
                    <PvIcon name="logout" previewId="preview2" size={14} />
                    <span>Đăng xuất</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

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
