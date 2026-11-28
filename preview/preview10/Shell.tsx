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
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'monolith-precision'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');
  const activeNavTitle =
    selectedFeature && currentView === 'tool_workspace'
      ? selectedFeature.name.vi
      : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Trang Chủ';

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full flex flex-col relative">
      <ThreeStage sceneKind="topographic-horizon" intensity={0.75} />

      {/* Desktop Top Hairline Bar */}
      <header className="hidden lg:flex sticky top-0 z-40 w-full h-12 bg-[#0A0B0E]/92 backdrop-blur-md border-b border-white/10 px-5 items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-2 shrink-0">
            <span className="w-2.5 h-2.5 bg-[#FF5C00]" />
            <span className="pv-display font-extrabold text-sm text-white">AUDITION // 42</span>
          </button>
          <span className="text-white/20">/</span>
          <span className="pv-mono text-xs text-[#9CA3AF] truncate">{activeNavTitle}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setQuickJumpOpen(true)}
            className="pv-btn-ghost px-3 py-1 text-[11px] pv-mono"
          >
            ⌘ Quick Jump
          </button>

          <div className="px-3 py-1 border border-white/10 bg-[#12141A] text-[11px] pv-mono text-[#9CA3AF] flex items-center gap-2">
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
                className="px-3 py-1 border border-[#FF5C00]/40 bg-[#FF5C00]/10 text-[#FF5C00] text-xs pv-mono font-bold"
              >
                {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC +
              </button>
              <button
                type="button"
                onClick={() => setShowCheckin(true)}
                className="pv-btn-primary px-3 py-1 text-xs"
              >
                Điểm danh
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((p) => !p)}
                  className="pv-btn-ghost px-3 py-1 text-xs font-semibold text-white flex items-center gap-2"
                >
                  <span className="max-w-[110px] truncate">{profile?.username || 'Tài khoản'}</span>
                  <PvIcon name="chevronDown" previewId="preview10" size={12} />
                </button>

                {accountMenuOpen && (
                  <div className="pv-panel absolute right-0 mt-2 w-60 p-2 z-50 space-y-1 shadow-2xl">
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
                        className="w-full text-left px-3 py-2 text-xs text-[#9CA3AF] hover:text-white hover:bg-white/5 flex items-center gap-2"
                      >
                        <PvIcon name={item.icon} previewId="preview10" size={14} />
                        <span>{item.label}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => { setAccountMenuOpen(false); void onLogout(); }}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
                    >
                      <PvIcon name="logout" previewId="preview10" size={14} />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <button type="button" onClick={() => onLogin('login')} className="pv-btn-primary px-4 py-1 text-xs">
              Đăng nhập
            </button>
          )}
        </div>
      </header>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-40 w-full h-12 bg-[#0A0B0E]/95 backdrop-blur-md border-b border-white/10 px-3 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMobileDrawerOpen(true)} className="p-1.5 text-white" aria-label="Mở menu">
          <PvIcon name="menu" previewId="preview10" size={18} />
        </button>
        <span className="pv-display text-xs font-bold text-white truncate">{activeNavTitle}</span>
        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => onNavigate('topup')}
            className="px-2.5 py-1 border border-[#FF5C00]/50 text-[#FF5C00] text-[11px] pv-mono font-bold shrink-0"
          >
            {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
          </button>
        ) : (
          <button type="button" onClick={() => onLogin('login')} className="pv-btn-primary px-3 py-1 text-[11px]">
            Login
          </button>
        )}
      </header>

      {/* Quiet Slim Left Rail + Full-Width Content */}
      <div className="relative z-10 flex-1 w-full flex">
        <aside className="hidden lg:flex flex-col justify-between w-56 shrink-0 border-r border-white/10 bg-[#0A0B0E]/85 p-3">
          <nav className="space-y-1 sticky top-16">
            {navItems.map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full px-3 py-2 flex items-center gap-2.5 text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#181B23] border-[#FF5C00]/60 text-white'
                      : 'border-transparent text-[#9CA3AF] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <PvIcon name={item.icon} previewId="preview10" size={15} className={active ? 'text-[#FF5C00]' : ''} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            <div className="h-px bg-white/10 my-3" />

            {SECONDARY_NAV.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full px-3 py-2 flex items-center gap-2.5 text-xs ${
                  currentView === item.id ? 'text-white font-semibold' : 'text-[#6B7280] hover:text-white'
                }`}
              >
                <PvIcon name={item.icon} previewId="preview10" size={14} />
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <main ref={stageRef} className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0A0B0E]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5">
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

      {/* Quick Jump Modal */}
      {quickJumpOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-24 p-4" onClick={() => setQuickJumpOpen(false)}>
          <div className="pv-panel w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="pv-mono text-xs font-bold text-white">QUICK JUMP // AUDITION OS</span>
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
                  className="p-3 border border-white/10 bg-[#0A0B0E] hover:border-[#FF5C00] text-left flex items-center gap-2.5 text-xs font-semibold text-white"
                >
                  <PvIcon name={item.icon} previewId="preview10" size={15} className="text-[#FF5C00]" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70 flex">
          <div className="w-72 bg-[#0A0B0E] border-r border-white/10 p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="pv-display font-extrabold text-sm text-white">AUDITION // 42</span>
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
                    className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center gap-2.5 ${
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
              <button type="button" onClick={() => void onLogout()} className="pv-btn-ghost py-2.5 text-xs text-rose-400">
                Đăng xuất
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-primary py-2.5 text-xs">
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
