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

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'pearl-elastic'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');
  const activeNavTitle =
    selectedFeature && currentView === 'tool_workspace'
      ? selectedFeature.name.vi
      : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Trang Chủ';

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full flex flex-col relative">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={0.85} />

      {/* Desktop Full-Width Obsidian OS Menu Bar */}
      <header className="hidden lg:block sticky top-0 z-40 w-full px-6 pt-3">
        <div className="pv-os-window pv-prism-ring w-full rounded-full px-5 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={onBackToLanding} className="flex items-center gap-2.5 shrink-0">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#38BDF8] text-white font-extrabold text-xs flex items-center justify-center shadow">
                AU
              </span>
              <span className="pv-display font-extrabold text-sm text-white">AUDITION OS</span>
            </button>
            <span className="text-slate-600">/</span>
            <span className="text-xs font-bold text-indigo-300 truncate">{activeNavTitle}</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setQuickJumpOpen(true)}
              className="px-3 py-1.5 rounded-full bg-white/5 border border-white/15 text-[11px] font-mono font-semibold text-slate-300 hover:border-indigo-400 hover:text-white"
            >
              ⌘ Quick Jump
            </button>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Ảnh {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}</span>
              <span>·</span>
              <span>Vid {queueStats.myVideoProcessing}</span>
              <span>·</span>
              <span>Chờ {queueStats.myQueued}</span>
            </div>

            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('topup')}
                  className="px-3.5 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-xs font-mono font-extrabold hover:border-indigo-300"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC +
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="pv-btn-3d px-3.5 py-1.5 rounded-full text-xs font-bold"
                >
                  Điểm danh
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((p) => !p)}
                    className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-white"
                  >
                    <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#6366F1] to-[#EC4899] text-white flex items-center justify-center text-[10px]">
                      {(profile?.username || 'A').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="max-w-[110px] truncate">{profile?.username || 'Tài khoản'}</span>
                    <PvIcon name="chevronDown" previewId="preview10" size={12} />
                  </button>

                  {accountMenuOpen && (
                    <div className="pv-os-window absolute right-0 mt-2 w-60 p-2 z-50 space-y-1 shadow-2xl">
                      <div className="px-3 py-2 border-b border-white/10">
                        <div className="text-xs font-extrabold text-white truncate">{profile?.username || 'Studio Member'}</div>
                        <div className="text-[11px] text-slate-400 truncate">{profile?.email}</div>
                        <div className="text-[10px] font-mono text-indigo-400 mt-0.5 uppercase">
                          {userRole === 'admin' ? 'Quản Trị Viên' : 'Thành Viên'}
                        </div>
                      </div>
                      {SECONDARY_NAV.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => { setAccountMenuOpen(false); onNavigate(item.id); }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10 flex items-center gap-2"
                        >
                          <PvIcon name={item.icon} previewId="preview10" size={14} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => { setAccountMenuOpen(false); void onLogout(); }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-400 hover:bg-rose-500/15 flex items-center gap-2"
                      >
                        <PvIcon name="logout" previewId="preview10" size={14} />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-3d px-4 py-1.5 rounded-full text-xs font-bold">
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Dynamic Island Top Bar */}
      <header className="lg:hidden sticky top-0 z-40 w-full px-3 pt-2.5 flex justify-center">
        <div className="w-full rounded-full bg-[#0B1120]/92 backdrop-blur-xl border border-indigo-400/25 text-white px-3.5 py-2 flex items-center justify-between gap-2 shadow-xl">
          <button type="button" onClick={() => setMobileDrawerOpen(true)} className="p-1.5 rounded-full bg-white/10" aria-label="Mở menu">
            <PvIcon name="menu" previewId="preview10" size={16} />
          </button>

          <button type="button" onClick={() => onNavigate('home')} className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="pv-display text-xs font-bold truncate">{activeNavTitle}</span>
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => onNavigate('topup')}
              className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-[11px] font-mono font-bold shrink-0"
            >
              {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
            </button>
          ) : (
            <button type="button" onClick={() => onLogin('login')} className="px-3 py-1 rounded-full bg-indigo-500 text-[11px] font-bold">
              Login
            </button>
          )}
        </div>
      </header>

      {/* Desktop Left Floating Spatial OS Dock + Full-Width Stage */}
      <div className="relative z-10 flex-1 w-full flex gap-4 px-3 sm:px-6 py-4 pb-24 lg:pb-8">
        <aside className="hidden lg:flex flex-col justify-between w-[80px] xl:w-[216px] shrink-0">
          <div className="pv-os-window pv-prism-ring sticky top-20 p-2.5 space-y-1.5">
            {navItems.map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  title={item.label}
                  className={`pv-dock-item w-full px-3 py-2.5 rounded-2xl flex items-center gap-2.5 text-xs font-bold transition-all ${
                    active ? 'pv-btn-3d' : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <PvIcon name={item.icon} previewId="preview10" size={17} className="shrink-0" />
                  <span className="hidden xl:inline truncate">{item.label}</span>
                </button>
              );
            })}

            <div className="h-px bg-white/10 my-2" />

            {SECONDARY_NAV.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`w-full px-3 py-2 rounded-2xl flex items-center gap-2.5 text-xs font-semibold ${
                  currentView === item.id ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <PvIcon name={item.icon} previewId="preview10" size={16} className="shrink-0" />
                <span className="hidden xl:inline truncate">{item.label}</span>
              </button>
            ))}
          </div>
        </aside>

        <main ref={stageRef} className="flex-1 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Floating Spatial Glass Bottom Dock */}
      <nav className="lg:hidden fixed bottom-3 left-3 right-3 z-30 bg-[#0B1120]/92 backdrop-blur-xl border border-indigo-400/25 text-white rounded-full px-2 py-1.5 grid grid-cols-5 gap-1 shadow-2xl">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2 rounded-full flex flex-col items-center gap-0.5 text-[10px] font-bold ${
                active ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white' : 'text-slate-300'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview10" size={16} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Jump App Launcher Modal */}
      {quickJumpOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-24 p-4" onClick={() => setQuickJumpOpen(false)}>
          <div className="pv-os-window pv-prism-ring w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="pv-display text-sm font-extrabold text-white">Audition OS — Chuyển nhanh ứng dụng</span>
              <button type="button" onClick={() => setQuickJumpOpen(false)} className="p-1 rounded-full bg-white/10 text-white">
                <PvIcon name="close" previewId="preview10" size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[...navItems, ...SECONDARY_NAV].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setQuickJumpOpen(false); onNavigate(item.id); }}
                  className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:border-indigo-400 text-left flex items-center gap-2.5 text-xs font-bold text-white"
                >
                  <PvIcon name={item.icon} previewId="preview10" size={16} className="text-indigo-400" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Full OS Control Center Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex">
          <div className="w-80 max-w-[85vw] bg-[#0B1120] text-white h-full p-5 flex flex-col justify-between overflow-y-auto border-r border-indigo-400/20">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="pv-display font-extrabold text-base">AUDITION OS</span>
                <button type="button" onClick={() => setMobileDrawerOpen(false)} className="p-1.5 rounded-full bg-white/10">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="space-y-1">
                {[...navItems, ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); onNavigate(item.id); }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2.5 ${
                      isPreviewNavActive(item.id, currentView, selectedFeature)
                        ? 'bg-gradient-to-r from-[#6366F1] to-[#EC4899] text-white'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <PvIcon name={item.icon} previewId="preview10" size={16} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {isAuthenticated ? (
              <button type="button" onClick={() => void onLogout()} className="w-full py-3 rounded-full bg-rose-500/20 text-rose-300 text-xs font-bold">
                Đăng xuất
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-3d w-full py-3 rounded-full text-xs font-bold">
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
