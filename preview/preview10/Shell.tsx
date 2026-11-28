import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance } from '../shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../shared/navItems';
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
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [osClock, setOsClock] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  );
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'monolith-precision'), [currentView, selectedFeature?.id]);
  useEffect(() => {
    const id = window.setInterval(
      () => setOsClock(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })),
      30000
    );
    return () => window.clearInterval(id);
  }, []);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');
  const activeNavTitle =
    selectedFeature && currentView === 'tool_workspace'
      ? selectedFeature.name.vi
      : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Trang Chủ';

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full flex flex-col relative overflow-x-hidden">
      <ThreeStage sceneKind="topographic-horizon" intensity={0.85} />

      {/* 1. Desktop OS Menu Bar (macOS / Spatial OS style) */}
      <header className="hidden lg:flex sticky top-0 z-40 w-full h-10 bg-[#0A0B0E]/82 backdrop-blur-xl border-b border-white/10 px-4 items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onBackToLanding}
            className="flex items-center gap-2 shrink-0 hover:opacity-85 transition-opacity"
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-[#FF5C00]" />
            <span className="pv-display font-extrabold text-xs tracking-wide text-white">AUDITION OS</span>
          </button>
          <span className="text-white/15">|</span>
          <span className="text-xs font-semibold text-white truncate">{activeNavTitle}</span>
          <div className="hidden xl:flex items-center gap-3 text-[11px] text-[#9CA3AF]">
            <button type="button" onClick={() => onNavigate('home')} className="hover:text-white">Desktop</button>
            <button type="button" onClick={() => onNavigate('tools')} className="hover:text-white">Tạo Ảnh</button>
            <button type="button" onClick={() => onNavigate('video')} className="hover:text-white">Video AI</button>
            <button type="button" onClick={() => onNavigate('prompt_library')} className="hover:text-white">Prompt</button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setQuickJumpOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] pv-mono text-[#D1D5DB]"
          >
            ⌘ Quick Jump
          </button>

          <div className="px-2.5 py-1 rounded-lg border border-white/10 bg-[#12141A]/90 text-[11px] pv-mono text-[#9CA3AF] flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>IMG {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}</span>
            <span>·</span>
            <span>VID {queueStats.myVideoProcessing}</span>
            <span>·</span>
            <span>Q {queueStats.myQueued}</span>
          </div>

          {isAuthenticated ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('topup')}
                className="px-2.5 py-1 rounded-lg border border-[#FF5C00]/45 bg-[#FF5C00]/12 text-[#FF5C00] text-[11px] pv-mono font-bold hover:bg-[#FF5C00]/20"
              >
                {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC +
              </button>
              <button
                type="button"
                onClick={() => setShowCheckin(true)}
                className="px-2.5 py-1 rounded-lg bg-[#F4F4F6] text-[#0A0B0E] text-[11px] font-bold hover:bg-white"
              >
                Điểm danh
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((p) => !p)}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-[11px] font-semibold text-white flex items-center gap-1.5"
                >
                  <span className="max-w-[100px] truncate">{profile?.username || 'Tài khoản'}</span>
                  <PvIcon name="chevronDown" previewId="preview10" size={12} />
                </button>

                {accountMenuOpen && (
                  <div className="pv-panel rounded-xl absolute right-0 mt-2 w-60 p-2 z-50 space-y-1 shadow-2xl">
                    <div className="px-3 py-2 border-b border-white/10">
                      <div className="text-xs font-bold text-white truncate">{profile?.username || 'Member'}</div>
                      <div className="text-[11px] text-[#9CA3AF] truncate">{profile?.email}</div>
                      <div className="pv-mono text-[10px] text-[#FF5C00] mt-0.5 uppercase">
                        {userRole === 'admin' ? 'Quản Trị Viên' : 'Thành Viên'}
                      </div>
                    </div>
                    {SECONDARY_NAV.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { setAccountMenuOpen(false); onNavigate(item.id); }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs text-[#9CA3AF] hover:text-white hover:bg-white/5 flex items-center gap-2"
                      >
                        <PvIcon name={item.icon} previewId="preview10" size={14} />
                        <span>{item.label}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => { setAccountMenuOpen(false); void onLogout(); }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
                    >
                      <PvIcon name="logout" previewId="preview10" size={14} />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <button type="button" onClick={() => onLogin('login')} className="pv-btn-primary px-3.5 py-1 rounded-lg text-[11px]">
              Đăng nhập
            </button>
          )}

          <span className="pv-mono text-[11px] text-[#9CA3AF] pl-1">{osClock}</span>
        </div>
      </header>

      {/* Mobile OS Status Bar */}
      <header className="lg:hidden sticky top-0 z-40 w-full h-12 bg-[#0A0B0E]/90 backdrop-blur-xl border-b border-white/10 px-3 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMobileDrawerOpen(true)} className="p-1.5 rounded-lg bg-white/[0.05] text-white" aria-label="Mở menu">
          <PvIcon name="menu" previewId="preview10" size={18} />
        </button>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-sm bg-[#FF5C00] shrink-0" />
          <span className="pv-display text-xs font-bold text-white truncate">{activeNavTitle}</span>
        </div>
        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => onNavigate('topup')}
            className="px-2.5 py-1 rounded-lg border border-[#FF5C00]/50 bg-[#FF5C00]/10 text-[#FF5C00] text-[11px] pv-mono font-bold shrink-0"
          >
            {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
          </button>
        ) : (
          <button type="button" onClick={() => onLogin('login')} className="pv-btn-primary px-3 py-1 rounded-lg text-[11px]">
            Login
          </button>
        )}
      </header>

      {/* 2. Spatial OS Desktop Canvas + Active Floating Window */}
      <main className="relative z-10 flex-1 w-full p-2.5 sm:p-4 lg:px-6 lg:pt-4 pb-24 lg:pb-24">
        <div className="w-full rounded-2xl border border-white/12 bg-[#0D0F14]/88 backdrop-blur-xl shadow-[0_28px_80px_rgba(0,0,0,0.65)] overflow-hidden">
          {/* OS Window Title Bar with Traffic Lights */}
          <div className="h-10 px-4 bg-[#12141A]/95 border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <span className="w-3 h-3 rounded-full bg-[#FF5F56]" />
              <span className="w-3 h-3 rounded-full bg-[#FFBD2E]" />
              <span className="w-3 h-3 rounded-full bg-[#27C93F]" />
              <span className="hidden sm:inline-block ml-2 pv-mono text-[11px] text-[#9CA3AF]">
                {activeNavTitle} — Studio.app
              </span>
            </div>

            <div className="flex items-center gap-2">
              {currentView !== 'home' && (
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] font-semibold text-white"
                >
                  ← Trang chủ OS
                </button>
              )}
              <button
                type="button"
                onClick={onBackToLanding}
                className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] pv-mono text-[#9CA3AF]"
              >
                Landing ↗
              </button>
            </div>
          </div>

          {/* Window Body */}
          <div ref={stageRef} className="p-3 sm:p-5 lg:p-6">
            {children}
          </div>
        </div>
      </main>

      {/* 3. Desktop Floating OS Dock (Bottom Center) */}
      <nav
        aria-label="OS App Dock"
        className="hidden lg:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-40 items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#12141A]/88 backdrop-blur-2xl border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
      >
        {navItems.map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              title={item.label}
              className={`group relative px-3 py-2 rounded-xl flex items-center gap-2 transition-all duration-200 ${
                active
                  ? 'bg-[#F4F4F6] text-[#0A0B0E] -translate-y-0.5 shadow-lg'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.07] hover:-translate-y-0.5'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview10" size={16} className={active ? 'text-[#FF5C00]' : ''} />
              <span className="text-[11px] font-semibold whitespace-nowrap">{item.shortLabel}</span>
              {active && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#FF5C00]" />
              )}
            </button>
          );
        })}

        <div className="w-px h-6 bg-white/12 mx-1" />

        {SECONDARY_NAV.slice(0, 2).map((item) => {
          const active = currentView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              title={item.label}
              className={`p-2 rounded-xl transition-all ${
                active ? 'bg-[#FF5C00] text-[#0A0B0E]' : 'text-[#9CA3AF] hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview10" size={16} />
            </button>
          );
        })}
      </nav>

      {/* Mobile Floating Bottom Dock */}
      <nav className="lg:hidden fixed bottom-2 left-2 right-2 z-30 rounded-2xl bg-[#12141A]/95 backdrop-blur-xl border border-white/15 grid grid-cols-5 shadow-2xl">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2.5 flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
                active ? 'text-[#FF5C00]' : 'text-[#9CA3AF]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview10" size={16} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Jump Spotlight Modal */}
      {quickJumpOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 p-4" onClick={() => setQuickJumpOpen(false)}>
          <div className="pv-panel rounded-2xl w-full max-w-lg p-5 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="pv-mono text-xs font-bold text-white">SPOTLIGHT // AUDITION OS</span>
              <button type="button" onClick={() => setQuickJumpOpen(false)} className="text-[#9CA3AF] hover:text-white">
                <PvIcon name="close" previewId="preview10" size={15} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[...navItems, ...SECONDARY_NAV].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setQuickJumpOpen(false); onNavigate(item.id); }}
                  className="p-3 rounded-xl border border-white/10 bg-[#0A0B0E] hover:border-[#FF5C00] text-left flex items-center gap-2.5 text-xs font-semibold text-white"
                >
                  <PvIcon name={item.icon} previewId="preview10" size={15} className="text-[#FF5C00]" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile App Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70 flex">
          <div className="w-72 bg-[#0A0B0E] border-r border-white/10 p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="pv-display font-extrabold text-sm text-white">AUDITION OS</span>
                <button type="button" onClick={() => setMobileDrawerOpen(false)} className="text-white">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="space-y-1">
                {[...navItems, ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); onNavigate(item.id); }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 ${
                      isPreviewNavActive(item.id, currentView, selectedFeature) ? 'text-[#FF5C00] bg-white/5' : 'text-[#9CA3AF]'
                    }`}
                  >
                    <PvIcon name={item.icon} previewId="preview10" size={15} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {isAuthenticated ? (
              <button type="button" onClick={() => void onLogout()} className="pv-btn-ghost py-2.5 rounded-xl text-xs text-rose-400">
                Đăng xuất
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-primary py-2.5 rounded-xl text-xs">
                Đăng nhập
              </button>
            )}
          </div>
          <div className="flex-1" onClick={() => setMobileDrawerOpen(false)} />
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
