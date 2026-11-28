import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
import { ThreeStage } from '../shared/ThreeStage';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from '../shared/motionEngine';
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
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'pearl-elastic'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'pearl-elastic'), [currentView, selectedFeature?.id]);

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');

  return (
    <div ref={rootRef} className="pv-root pv-theme-10 min-h-screen w-full flex flex-col relative">
      <ThreeStage sceneKind="iridescent-pearl-cosmos" intensity={0.85} />

      {/* Full-Width Top Pearl Island Header */}
      <header className="sticky top-0 z-30 w-full px-3 sm:px-6 lg:px-8 pt-3">
        <div className="pv-surface pv-prism-ring w-full rounded-full px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-full bg-indigo-50 text-[#6366F1]"
              aria-label="Mở menu"
            >
              <PvIcon name="menu" previewId="preview10" size={17} />
            </button>

            <button type="button" onClick={onBackToLanding} className="flex items-center gap-2.5 shrink-0">
              <span className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#6366F1] via-[#EC4899] to-[#0EA5E9] text-white font-extrabold text-xs flex items-center justify-center shadow">
                AU
              </span>
              <div className="hidden sm:block text-left">
                <div className="pv-display font-extrabold text-sm leading-none">AUDITION PEARL</div>
                <div className="text-[10px] font-mono text-[#64748B]">3D Studio v42.0</div>
              </div>
            </button>
          </div>

          {/* Full Horizontal Nav on Desktop */}
          <nav className="hidden lg:flex items-center gap-1 flex-wrap justify-center">
            {navItems.map((item) => {
              const active = isPreviewNavActive(item.id, currentView, selectedFeature);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'pv-btn-3d'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-indigo-50'
                  }`}
                >
                  <PvIcon name={item.icon} previewId="preview10" size={13} />
                  <span>{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Status + Vcoin + Account */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden 2xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50/80 border border-indigo-100 text-[11px] font-mono text-[#475569]">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Ảnh {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}</span>
              <span>·</span>
              <span>Video {queueStats.myVideoProcessing}</span>
              <span>·</span>
              <span>Chờ {queueStats.myQueued}</span>
            </div>

            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={(e) => { triggerClickRipple(e, '#6366F1'); onNavigate('topup'); }}
                  className="px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-[#6366F1] text-xs font-mono font-extrabold hover:border-[#6366F1]"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC +
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheckin(true)}
                  className="hidden sm:inline-flex pv-btn-3d px-3.5 py-1.5 rounded-full text-xs font-bold"
                >
                  Điểm danh
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((p) => !p)}
                    className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white border border-indigo-200 text-xs font-bold"
                  >
                    <span className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#6366F1] to-[#EC4899] text-white flex items-center justify-center text-[11px]">
                      {(profile?.username || 'A').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden md:inline max-w-[100px] truncate">{profile?.username || 'Tài khoản'}</span>
                    <PvIcon name="chevronDown" previewId="preview10" size={13} />
                  </button>

                  {accountMenuOpen && (
                    <div className="pv-surface absolute right-0 mt-2 w-60 p-2 z-50 space-y-1 shadow-2xl">
                      <div className="px-3 py-2 border-b border-indigo-100">
                        <div className="text-xs font-extrabold truncate">{profile?.username || 'Studio Member'}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{profile?.email}</div>
                        <div className="text-[10px] font-mono text-[#6366F1] mt-0.5 uppercase">
                          {userRole === 'admin' ? 'Quản Trị Viên' : 'Thành Viên'}
                        </div>
                      </div>
                      {SECONDARY_NAV.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => { setAccountMenuOpen(false); onNavigate(item.id); }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#334155] hover:bg-indigo-50 flex items-center gap-2"
                        >
                          <PvIcon name={item.icon} previewId="preview10" size={14} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => { setAccountMenuOpen(false); void onLogout(); }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                      >
                        <PvIcon name="logout" previewId="preview10" size={14} />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onLogin('login')}
                className="pv-btn-3d px-4 py-1.5 rounded-full text-xs font-bold"
              >
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Full-Width Edge-to-Edge Main Workspace */}
      <main ref={stageRef} className="relative z-10 flex-1 w-full px-3 sm:px-6 lg:px-8 xl:px-10 py-6 pb-24 lg:pb-10">
        {children}
      </main>

      {/* Mobile Floating Pearl Bottom Dock */}
      <nav className="lg:hidden fixed bottom-3 left-3 right-3 z-30 pv-surface rounded-full px-2 py-1.5 grid grid-cols-5 gap-1 shadow-2xl">
        {navItems.slice(0, 5).map((item) => {
          const active = isPreviewNavActive(item.id, currentView, selectedFeature);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-2 rounded-full flex flex-col items-center gap-0.5 text-[10px] font-bold ${
                active ? 'pv-btn-3d' : 'text-[#64748B]'
              }`}
            >
              <PvIcon name={item.icon} previewId="preview10" size={15} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex">
          <div className="pv-surface w-72 h-full rounded-none p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-indigo-100 pb-3">
                <span className="pv-display font-extrabold text-base">AUDITION PEARL</span>
                <button type="button" onClick={() => setMobileDrawerOpen(false)} className="p-1.5 rounded-full bg-indigo-50">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>
              <div className="space-y-1">
                {[...navItems, ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); onNavigate(item.id); }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 ${
                      isPreviewNavActive(item.id, currentView, selectedFeature) ? 'pv-btn-3d' : 'text-[#334155] hover:bg-indigo-50'
                    }`}
                  >
                    <PvIcon name={item.icon} previewId="preview10" size={15} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {isAuthenticated ? (
              <button type="button" onClick={() => void onLogout()} className="w-full py-2.5 rounded-full bg-rose-50 text-rose-600 text-xs font-bold">
                Đăng xuất
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="pv-btn-3d w-full py-2.5 rounded-full text-xs font-bold">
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
