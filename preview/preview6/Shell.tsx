import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview6Shell: React.FC<PreviewShellComponentProps> = ({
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

  useEffect(() => animatePageEntrance(rootRef.current, 'ocean-sine'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'ocean-sine'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-6 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="bioluminescent-caustics" intensity={0.9} />

      {/* Curved Organic Top Header */}
      <header className="relative z-30 px-4 md:px-8 pt-4">
        <div className="pv-surface rounded-[28px] px-5 py-3 flex items-center justify-between gap-4">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-[14px] bg-gradient-to-br from-[#2DD4BF] to-[#FB7185] text-[#03221F] font-extrabold text-xs flex items-center justify-center">
              06
            </span>
            <div className="text-left">
              <div className="pv-display font-bold text-base leading-none">ABYSSAL STUDIO</div>
              <div className="text-[10px] text-[#7AB8B4]">Bioluminescent Flow</div>
            </div>
          </button>

          <div className="hidden md:flex items-center gap-2 text-xs text-[#7AB8B4]">
            <span className="px-3 py-1 rounded-full bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 text-[#2DD4BF]">
              ● {queueStats.myImageProcessing + queueStats.myVideoProcessing} Active · {queueStats.myQueued} Queue
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('topup')}
                  className="px-3.5 py-1.5 rounded-full bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="hidden sm:inline-flex px-3.5 py-1.5 rounded-full bg-[#FB7185]/20 border border-[#FB7185]/40 text-[#FB7185] text-xs font-bold"
                >
                  Điểm danh
                </button>
              </>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn pv-btn-primary px-4 py-1.5 rounded-full text-xs font-bold">
                Đăng nhập
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="px-3 py-1.5 rounded-full bg-white/5 border border-[#2DD4BF]/25 text-xs"
              >
                P6/10 ▾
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
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-xs ${p.id === 'preview6' ? 'bg-[#2DD4BF] text-[#03221F] font-bold' : 'hover:bg-white/5'}`}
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

      {/* Detached Floating Squircle Pill Cluster (Left) + Content */}
      <div className="relative z-10 flex-1 flex gap-6 px-4 md:px-8 py-6 pb-28 lg:pb-10">
        <aside className="hidden lg:flex flex-col gap-2 w-56 shrink-0">
          <div className="pv-surface p-3 space-y-1.5">
            {navItems.map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#2DD4BF'); onNavigate(item.id); }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-[18px] text-xs font-semibold flex items-center gap-2.5 transition-all ${
                    active ? 'bg-gradient-to-r from-[#2DD4BF] to-[#14B8A6] text-[#03221F] font-bold' : 'text-[#7AB8B4] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <PvIcon name={item.icon} previewId="preview6" size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pv-surface p-3 space-y-1">
            {SECONDARY_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="w-full text-left px-3 py-2 rounded-[14px] text-xs text-[#7AB8B4] hover:text-white flex items-center gap-2"
              >
                <PvIcon name={item.icon} previewId="preview6" size={14} />
                <span>{item.label}</span>
              </button>
            ))}
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="w-full text-left px-3 py-2 rounded-[14px] text-xs text-[#FB7185] hover:bg-[#FB7185]/10 flex items-center gap-2"
              >
                <PvIcon name="logout" previewId="preview6" size={14} />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        </aside>

        <main ref={stageRef} className="flex-1 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Curved Wave Dock */}
      <nav className="lg:hidden fixed bottom-3 left-3 right-3 z-30 pv-surface rounded-full px-2 py-1.5 grid grid-cols-5 gap-1">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2 rounded-full flex flex-col items-center gap-0.5 text-[10px] ${
                active ? 'bg-[#2DD4BF] text-[#03221F] font-bold' : 'text-[#7AB8B4]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview6" size={15} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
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
