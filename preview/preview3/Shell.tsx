import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
import { PREVIEW_LIST } from '../shared/themes';
import { useShellData } from '../shared/usePreviewData';

export const Preview3Shell: React.FC<PreviewShellComponentProps> = ({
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

  useEffect(() => animatePageEntrance(rootRef.current, 'arcade-beat'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'arcade-beat'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-3 min-h-screen flex flex-col relative">
      <ThreeStage sceneKind="holo-prism" intensity={0.85} />

      {/* Top Arcade Command Deck */}
      <header className="relative z-30 bg-[#0F172A] text-white border-b-4 border-[#84CC16] px-4 md:px-6 py-2.5">
        <div className="max-w-[1520px] mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToLanding}
              className="bg-[#84CC16] text-[#0F172A] px-3 py-1 font-mono font-extrabold text-xs tracking-wider"
            >
              ARCADE.03
            </button>
            <div className="hidden xl:flex items-center gap-1">
              {navItems.map((item) => {
                const active = isPreviewNavActive(item.id, currentView, selectedFeature);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => { triggerClickRipple(e, '#84CC16'); onNavigate(item.id); }}
                    className={`px-3 py-1.5 text-xs font-mono font-bold transition-all ${
                      active ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:text-[#84CC16]'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('topup')}
                className="bg-[#2563EB] px-3 py-1 text-xs font-mono font-bold text-white"
              >
                {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="bg-[#84CC16] text-[#0F172A] px-3 py-1 text-xs font-mono font-bold">
                INSERT COIN / LOGIN
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((p) => !p)}
                className="border border-white/25 px-2.5 py-1 text-xs font-mono"
              >
                P3/10 ▾
              </button>
              {switcherOpen && (
                <div className="bg-[#0F172A] border-2 border-[#84CC16] absolute right-0 mt-2 w-64 p-2 z-50 space-y-1 max-h-80 overflow-y-auto">
                  {PREVIEW_LIST.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const sub = window.location.pathname.replace(/^\/preview(10|[1-9])/, '') || '/home';
                        window.location.href = `/${p.id}${sub}${window.location.search}`;
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-xs font-mono ${p.id === 'preview3' ? 'bg-[#84CC16] text-[#0F172A] font-bold' : 'text-white hover:bg-white/10'}`}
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

      {/* Main Content + RIGHT-SIDE Telemetry Rail */}
      <div className="relative z-10 flex-1 max-w-[1520px] w-full mx-auto flex flex-col lg:flex-row gap-5 p-4 md:p-6 pb-24 lg:pb-8">
        <main ref={stageRef} className="flex-1 min-w-0">
          {children}
        </main>

        {/* Right Telemetry & Secondary Nav Rail */}
        <aside className="hidden lg:flex w-72 shrink-0 flex-col gap-4">
          <div className="pv-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-[#2563EB]">LIVE TELEMETRY</span>
              <span className="pv-badge px-2 py-0.5 text-[10px]">128 BPM</span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-center text-xs">
              <div className="bg-[#EEF2F6] p-2">
                <div className="text-[10px] text-slate-500">IMG</div>
                <div className="font-bold">{queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}</div>
              </div>
              <div className="bg-[#EEF2F6] p-2">
                <div className="text-[10px] text-slate-500">VID</div>
                <div className="font-bold">{queueStats.myVideoProcessing}/{Number.isFinite(limits.user.videoProcessing) ? limits.user.videoProcessing : '∞'}</div>
              </div>
              <div className="bg-[#EEF2F6] p-2">
                <div className="text-[10px] text-slate-500">QUEUE</div>
                <div className="font-bold">{queueStats.myQueued}</div>
              </div>
            </div>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setShowCheckin(true)}
                className="pv-btn pv-btn-primary w-full py-2 text-xs font-mono font-bold"
              >
                + ĐIỂM DANH NHẬN VCOIN
              </button>
            )}
          </div>

          <div className="pv-surface p-4 space-y-1.5">
            <div className="font-mono text-[11px] font-bold text-slate-500 mb-2">MENU NHANH</div>
            {[...navItems, ...SECONDARY_NAV].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center gap-2 transition-colors ${
                  isPreviewNavActive(item.id, currentView, selectedFeature)
                    ? 'bg-[#2563EB] text-white'
                    : 'hover:bg-[#EEF2F6]'
                }`}
              >
                <PvIcon name={item.icon} previewId="preview3" size={15} />
                <span>{item.label}</span>
              </button>
            ))}
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
              >
                <PvIcon name="logout" previewId="preview3" size={15} />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile Arcade D-Pad Bottom Bar */}
      <nav className="lg:hidden fixed bottom-2 left-2 right-2 z-30 bg-[#0F172A] text-white border-2 border-[#84CC16] grid grid-cols-5 p-1">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2 flex flex-col items-center gap-0.5 text-[10px] font-mono ${
                active ? 'bg-[#84CC16] text-[#0F172A] font-bold' : 'text-slate-300'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview3" size={15} />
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
