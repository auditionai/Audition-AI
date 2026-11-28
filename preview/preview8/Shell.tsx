import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview8Shell: React.FC<PreviewShellComponentProps> = ({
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
  const [menuOpen, setMenuOpen] = useState(false);
  const { profile, queueStats } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'nordic-spring'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'nordic-spring'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-8 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="nordic-clay-spheres" intensity={0.75} />

      {/* Centered Airy Horizontal Topbar (No Sidebar) */}
      <header className="relative z-30 max-w-6xl w-full mx-auto px-4 md:px-6 pt-5">
        <div className="pv-surface px-5 py-3 flex items-center justify-between gap-4">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#C86D51] text-white font-bold text-xs flex items-center justify-center">
              N8
            </span>
            <span className="pv-display text-xl text-[#23201C]">Nordic Studio</span>
          </button>

          <nav className="hidden lg:flex items-center gap-1 bg-[#EFECE4] p-1 rounded-full">
            {navItems.slice(0, 6).map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#C86D51'); onNavigate(item.id); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    active ? 'bg-[#C86D51] text-white shadow-sm' : 'text-[#6F6A61] hover:text-[#23201C]'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMenuOpen((p) => !p)}
              className="px-3 py-1.5 rounded-full text-xs text-[#6F6A61] hover:text-[#23201C]"
            >
              Thêm ▾
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden xl:inline text-[11px] text-[#5F7A61] font-semibold">
              {queueStats.myImageProcessing + queueStats.myVideoProcessing} đang chạy
            </span>
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('topup')}
                  className="px-3 py-1.5 rounded-full bg-[#EFECE4] text-xs font-bold text-[#23201C]"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-[#5F7A61] text-white text-xs font-semibold"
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
                className="px-3 py-1.5 rounded-full border border-[#E2DDD2] text-xs font-semibold"
              >
                P8/10 ▾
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
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-xs ${p.id === 'preview8' ? 'bg-[#C86D51] text-white font-bold' : 'hover:bg-[#EFECE4]'}`}
                    >
                      {p.number}. {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {menuOpen && (
          <div className="pv-surface mt-2 p-3 flex flex-wrap gap-2 justify-center">
            {[...navItems.slice(6), ...SECONDARY_NAV].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { setMenuOpen(false); onNavigate(item.id); }}
                className="px-3 py-1.5 rounded-full bg-[#EFECE4] text-xs font-semibold hover:bg-[#C86D51] hover:text-white transition-colors"
              >
                {item.label}
              </button>
            ))}
            {isAuthenticated && (
              <button type="button" onClick={() => void onLogout()} className="px-3 py-1.5 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">
                Đăng xuất
              </button>
            )}
          </div>
        )}
      </header>

      <main ref={stageRef} className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 py-8 pb-24 lg:pb-12">
        {children}
      </main>

      {/* Mobile Warm Pill Bottom Bar */}
      <nav className="lg:hidden fixed bottom-3 left-4 right-4 z-30 pv-surface rounded-full px-2 py-1.5 grid grid-cols-5 gap-1">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2 rounded-full flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
                active ? 'bg-[#C86D51] text-white' : 'text-[#6F6A61]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview8" size={15} />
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
