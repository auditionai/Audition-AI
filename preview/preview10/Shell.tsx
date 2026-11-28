import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview10Shell: React.FC<PreviewShellComponentProps> = ({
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

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'pearl-elastic'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="iridescent-torus-knot" intensity={0.9} />

      {/* Floating Top Pearl Island */}
      <header className="relative z-30 pt-4 px-4 md:px-8 flex justify-center">
        <div className="pv-surface rounded-full px-5 py-2.5 w-full max-w-6xl flex items-center justify-between gap-4">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#0EA5E9] text-white font-bold text-xs flex items-center justify-center">
              10
            </span>
            <span className="pv-display font-bold text-sm">Pearl Studio</span>
          </button>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.slice(0, 6).map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#EC4899'); onNavigate(item.id); }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white shadow-md'
                      : 'text-[#64748B] hover:text-[#0F172A] hover:bg-indigo-50'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('topup')}
                className="px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-[#6366F1] text-xs font-bold"
              >
                {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn pv-btn-primary px-4 py-1.5 rounded-full text-xs font-bold">
                Đăng nhập
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="px-3 py-1.5 rounded-full bg-white border border-indigo-200 text-xs font-bold"
              >
                P10/10 ▾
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
                      className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-semibold ${p.id === 'preview10' ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white' : 'hover:bg-indigo-50'}`}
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

      {/* Main Content + Detached Right-Side Mini-Island */}
      <div className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-6 pb-24 lg:pb-10 flex gap-6">
        <main ref={stageRef} className="flex-1 min-w-0">
          {children}
        </main>

        <aside className="hidden xl:flex w-60 shrink-0 flex-col gap-4">
          <div className="pv-surface p-4 space-y-3">
            <div className="text-xs font-bold text-[#6366F1]">PEARL TELEMETRY</div>
            <div className="text-xs text-[#64748B] space-y-1">
              <div className="flex justify-between"><span>Ảnh đang chạy</span><strong>{queueStats.myImageProcessing}</strong></div>
              <div className="flex justify-between"><span>Video đang chạy</span><strong>{queueStats.myVideoProcessing}</strong></div>
              <div className="flex justify-between"><span>Đang chờ</span><strong>{queueStats.myQueued}</strong></div>
            </div>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setShowCheckin(true)}
                className="w-full py-2 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white text-xs font-bold"
              >
                Điểm danh +5 VC
              </button>
            )}
          </div>

          <div className="pv-surface p-3 space-y-1">
            {[...navItems.slice(6), ...SECONDARY_NAV].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#0F172A] hover:bg-indigo-50 flex items-center gap-2"
              >
                <PvIcon name={item.icon} previewId="preview10" size={14} />
                <span>{item.label}</span>
              </button>
            ))}
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
              >
                <PvIcon name="logout" previewId="preview10" size={14} />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile Floating Pearl Dock */}
      <nav className="lg:hidden fixed bottom-3 left-3 right-3 z-30 pv-surface rounded-full px-2 py-1.5 grid grid-cols-5 gap-1">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2 rounded-full flex flex-col items-center gap-0.5 text-[10px] font-bold ${
                active ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white' : 'text-[#64748B]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview10" size={15} />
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
