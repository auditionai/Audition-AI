import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview1Shell: React.FC<PreviewShellComponentProps> = ({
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'brutalist-snap'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'brutalist-snap'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-1 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="wireframe-sculpture" intensity={0.7} />

      {/* Top Newspaper Masthead — NO left sidebar */}
      <header className="relative z-20 border-b-2 border-[#111111] bg-[#FFFDF8]">
        <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-3 flex items-center justify-between gap-4 border-b border-[#111111]/20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden pv-btn pv-btn-secondary p-2"
              aria-label="Mở mục lục"
            >
              <PvIcon name="menu" previewId="preview1" size={16} />
            </button>
            <button type="button" onClick={onBackToLanding} className="text-left">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] block text-[#E63946] font-bold">
                ISSUE NO. 42 · BROADSHEET EDITION
              </span>
              <span className="pv-display text-2xl md:text-3xl font-bold leading-none">
                The Audition Chronicle
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 md:gap-3">
            <div className="hidden md:flex items-center gap-2 font-mono text-[11px] border-2 border-[#111111] px-3 py-1 bg-[#EFECE3]">
              <span>IMG {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}</span>
              <span>·</span>
              <span>VID {queueStats.myVideoProcessing}/{Number.isFinite(limits.user.videoProcessing) ? limits.user.videoProcessing : '∞'}</span>
              <span>·</span>
              <span>Q {queueStats.myQueued}</span>
            </div>

            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#E63946'); onNavigate('topup'); }}
                  className="pv-btn pv-btn-secondary px-3 py-1.5 text-xs font-mono font-bold"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC +
                </button>
                <button
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#ffffff'); setShowCheckin(true); }}
                  className="hidden sm:inline-flex pv-btn pv-btn-primary px-3 py-1.5 text-xs font-bold"
                >
                  Điểm danh
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="hidden md:inline-flex pv-btn pv-btn-secondary px-3 py-1.5 text-xs font-bold"
                >
                  {profile?.username || 'Hồ sơ'}
                </button>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="hidden md:inline-flex pv-btn pv-btn-ghost px-2 py-1.5 text-xs"
                  title="Đăng xuất"
                >
                  <PvIcon name="logout" previewId="preview1" size={15} />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onLogin('login')}
                className="pv-btn pv-btn-primary px-4 py-1.5 text-xs font-bold"
              >
                Đăng nhập
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="pv-btn pv-btn-secondary px-2.5 py-1.5 text-xs font-mono font-bold"
              >
                P1/10 ▾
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
                      className={`w-full text-left px-2.5 py-1.5 text-xs font-mono ${p.id === 'preview1' ? 'bg-[#E63946] text-white font-bold' : 'hover:bg-[#EFECE3]'}`}
                    >
                      {p.number}. {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Horizontal Newspaper Section Strip */}
        <nav className="hidden lg:flex max-w-[1440px] mx-auto px-8 items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center">
            {navItems.map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#E63946'); onNavigate(item.id); }}
                  className={`px-4 py-2.5 text-xs font-mono uppercase tracking-wider border-r border-[#111111]/20 transition-colors ${
                    active ? 'bg-[#111111] text-[#FFFDF8] font-bold' : 'hover:bg-[#EFECE3]'
                  }`}
                >
                  {item.code}. {item.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1">
            {SECONDARY_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-2.5 py-1 text-[11px] font-mono ${currentView === item.id ? 'underline font-bold text-[#E63946]' : 'text-[#52504A]'}`}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main ref={stageRef} className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-8 py-6 pb-24 lg:pb-10">
        {children}
      </main>

      {/* Mobile Broadsheet Bottom Index */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDF8] border-t-2 border-[#111111] grid grid-cols-5">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2.5 px-1 flex flex-col items-center gap-0.5 text-[10px] font-mono border-r last:border-r-0 border-[#111111]/20 ${
                active ? 'bg-[#111111] text-[#FFFDF8] font-bold' : ''
              }`}
            >
              <PvIcon name={item.icon} previewId="preview1" size={15} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex">
          <div className="w-72 bg-[#FFFDF8] border-r-2 border-[#111111] p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b-2 border-[#111111] pb-3">
                <span className="pv-display text-xl font-bold">Mục Lục</span>
                <button type="button" onClick={() => setDrawerOpen(false)} className="pv-btn pv-btn-secondary p-1.5">
                  <PvIcon name="close" previewId="preview1" size={16} />
                </button>
              </div>
              <div className="space-y-1">
                {[...navItems, ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setDrawerOpen(false); onNavigate(item.id); }}
                    className={`w-full text-left px-3 py-2 text-xs font-mono border border-[#111111] ${
                      isPreviewNavActive(item.id, currentView, selectedFeature) ? 'bg-[#111111] text-white font-bold' : 'bg-[#EFECE3]'
                    }`}
                  >
                    {item.code}. {item.label}
                  </button>
                ))}
              </div>
            </div>
            {isAuthenticated && (
              <button type="button" onClick={() => void onLogout()} className="pv-btn pv-btn-primary py-2.5 text-xs font-bold">
                Đăng xuất
              </button>
            )}
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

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
