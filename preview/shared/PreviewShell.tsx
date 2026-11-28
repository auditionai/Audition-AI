import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import {
  getUserProfile,
} from '../../services/economyService';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  useActiveQueueProvider,
  useConcurrency,
} from '../../services/concurrencyService';
import { Feature, UserProfile, ViewId } from '../../types';
import { animateModuleSwitch, animatePageEntrance, triggerClickRipple } from './motionEngine';
import { PvIcon, PvIconName } from './PreviewIcons';
import { PREVIEW_LIST, PREVIEW_THEMES, PreviewId } from './themes';
import { ThreeStage } from './ThreeStage';

interface PreviewShellProps {
  previewId: PreviewId;
  currentView: ViewId;
  selectedFeature: Feature | null;
  isAuthenticated: boolean;
  userRole: 'user' | 'admin';
  showCheckin: boolean;
  setShowCheckin: (v: boolean) => void;
  onNavigate: (view: ViewId) => void;
  onLogin: (mode?: 'login' | 'register') => void;
  onLogout: () => void | Promise<void>;
  onBackToLanding: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: ViewId;
  label: string;
  icon: PvIconName;
  badge?: string;
  adminOnly?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'home', label: 'Trang Chủ', icon: 'home' },
  { id: 'tools', label: 'Tạo Ảnh AI', icon: 'image', badge: 'HOT' },
  { id: 'video', label: 'Tạo Video AI', icon: 'video' },
  { id: 'dance_video_orders', label: 'Đặt Video AI', icon: 'film' },
  { id: 'prompt_library', label: 'Prompt Mẫu', icon: 'book' },
  { id: 'topup', label: 'Nạp Vcoin', icon: 'coins' },
  { id: 'gallery', label: 'Lịch Sử', icon: 'layers' },
  { id: 'admin', label: 'Quản Trị', icon: 'shield', adminOnly: true },
];

const SECONDARY_NAV: NavItem[] = [
  { id: 'settings', label: 'Hồ sơ & Cài đặt', icon: 'settings' },
  { id: 'guide', label: 'Hướng dẫn', icon: 'guide' },
  { id: 'support', label: 'Hỗ trợ', icon: 'support' },
  { id: 'about', label: 'Giới thiệu', icon: 'about' },
];

export const PreviewShell: React.FC<PreviewShellProps> = ({
  previewId,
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
  const theme = PREVIEW_THEMES[previewId];
  const shellRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sidebarCompact, setSidebarCompact] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewSwitcherOpen, setPreviewSwitcherOpen] = useState(false);

  const activeProvider = useActiveQueueProvider();
  const { queueStats: rawQueueStats } = useConcurrency();
  const limits = getProviderConcurrencyLimits(activeProvider);
  const queueStats = getProviderQueueStats(rawQueueStats, activeProvider);

  useEffect(() => {
    return animatePageEntrance(shellRef.current, theme.motionPreset);
  }, [theme.motionPreset]);

  useEffect(() => {
    animateModuleSwitch(contentRef.current, theme.motionPreset);
  }, [currentView, selectedFeature?.id, theme.motionPreset]);

  useEffect(() => {
    if (!isAuthenticated) {
      setProfile(null);
      return;
    }
    const loadProfile = () => {
      void getUserProfile().then((p) => {
        if (p) setProfile(p);
      });
    };
    loadProfile();
    window.addEventListener('balance_updated', loadProfile);
    return () => window.removeEventListener('balance_updated', loadProfile);
  }, [isAuthenticated]);

  const isNavActive = (item: NavItem) => {
    if (item.id === 'tools') {
      return (
        currentView === 'tool_workspace' &&
        selectedFeature?.toolType !== 'video'
      );
    }
    if (item.id === 'video') {
      return (
        currentView === 'tool_workspace' &&
        selectedFeature?.toolType === 'video'
      );
    }
    return currentView === item.id;
  };

  const visibleNav = PRIMARY_NAV.filter((item) => !item.adminOnly || userRole === 'admin');
  const mobileQuickNav = visibleNav.slice(0, 5);

  const handleNavClick = (view: ViewId, e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerClickRipple(e, theme.accent);
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  const switchPreview = (targetId: PreviewId) => {
    const sub = window.location.pathname.replace(/^\/preview(10|[1-9])/, '') || '/home';
    window.location.href = `/${targetId}${sub}${window.location.search}`;
  };

  const isTopFirstLayout =
    theme.layoutKind === 'arcade-deck' ||
    theme.layoutKind === 'pearl-island' ||
    theme.layoutKind === 'terminal-hud';

  return (
    <div
      ref={shellRef}
      className={`pv-root pv-theme-${theme.number} pv-shell min-h-screen relative flex flex-col lg:flex-row`}
      data-preview-layout={theme.layoutKind}
    >
      <ThreeStage sceneKind={theme.threeScene} intensity={0.75} />

      {/* Desktop Sidebar / Rail / Dock */}
      <aside
        className={`hidden lg:flex flex-col justify-between shrink-0 relative z-20 transition-all duration-300 ${
          sidebarCompact ? 'w-[84px]' : 'w-[272px]'
        } p-3 md:p-4`}
      >
        <div className="pv-surface pv-sidebar-panel h-full flex flex-col justify-between p-3.5 gap-4">
          {/* Brand */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, theme.accent);
                  onBackToLanding();
                }}
                className="flex items-center gap-2.5 text-left min-w-0"
              >
                <div className="pv-brand-mark w-9 h-9 shrink-0 flex items-center justify-center text-xs font-bold">
                  A{theme.number}
                </div>
                {!sidebarCompact && (
                  <div className="min-w-0">
                    <div className="pv-display text-sm font-bold truncate">AUDITION AI</div>
                    <div className="pv-muted text-[10px] font-mono truncate">{theme.name}</div>
                  </div>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSidebarCompact((p) => !p)}
                className="pv-btn pv-btn-ghost p-1.5"
                title={sidebarCompact ? 'Mở rộng menu' : 'Thu gọn menu'}
              >
                <PvIcon name="menu" previewId={previewId} size={15} />
              </button>
            </div>

            {/* Primary Nav */}
            <nav className="space-y-1">
              {visibleNav.map((item) => {
                const active = isNavActive(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => handleNavClick(item.id, e)}
                    className={`pv-nav-item w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold transition-all ${
                      active ? 'is-active' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <PvIcon name={item.icon} previewId={previewId} size={16} className="shrink-0" />
                      {!sidebarCompact && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCompact && item.badge && (
                      <span className="pv-badge px-1.5 py-0.5 text-[9px] font-mono">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom Queue HUD + Balance + Account */}
          <div className="space-y-3">
            {!sidebarCompact && (
              <div className="pv-subcard p-3 space-y-2 text-[11px] font-mono">
                <div className="flex items-center justify-between">
                  <span className="pv-muted">Luồng xử lý</span>
                  <span className="pv-accent-text font-bold">LIVE</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="pv-pill py-1 px-1">
                    <div>Ảnh</div>
                    <div className="font-bold">
                      {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'}
                    </div>
                  </div>
                  <div className="pv-pill py-1 px-1">
                    <div>Video</div>
                    <div className="font-bold">
                      {queueStats.myVideoProcessing}/{Number.isFinite(limits.user.videoProcessing) ? limits.user.videoProcessing : '∞'}
                    </div>
                  </div>
                  <div className="pv-pill py-1 px-1">
                    <div>Chờ</div>
                    <div className="font-bold">
                      {queueStats.myQueued}/{Number.isFinite(limits.user.queued) ? limits.user.queued : '∞'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {isAuthenticated ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={(e) => handleNavClick('topup', e)}
                  className="pv-subcard w-full px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-bold"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <PvIcon name="coins" previewId={previewId} size={16} className="pv-accent-text shrink-0" />
                    {!sidebarCompact && (
                      <span className="truncate font-mono">
                        {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                      </span>
                    )}
                  </span>
                  {!sidebarCompact && <PvIcon name="plus" previewId={previewId} size={14} />}
                </button>

                <div className="pv-subcard p-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => handleNavClick('settings', e)}
                    className="flex items-center gap-2 min-w-0 text-left"
                  >
                    <div className="pv-brand-mark w-8 h-8 shrink-0 flex items-center justify-center text-xs font-bold">
                      {(profile?.username || 'A').slice(0, 1).toUpperCase()}
                    </div>
                    {!sidebarCompact && (
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {profile?.username || 'Thành viên'}
                        </div>
                        <div className="pv-muted text-[10px] truncate">
                          {userRole === 'admin' ? 'Quản trị viên' : 'Studio Member'}
                        </div>
                      </div>
                    )}
                  </button>
                  {!sidebarCompact && (
                    <button
                      type="button"
                      onClick={() => void onLogout()}
                      className="pv-btn pv-btn-ghost p-1.5"
                      title="Đăng xuất"
                    >
                      <PvIcon name="logout" previewId={previewId} size={15} />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  triggerClickRipple(e, '#ffffff');
                  onLogin('login');
                }}
                className="pv-btn pv-btn-primary w-full py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-2"
              >
                <PvIcon name="login" previewId={previewId} size={15} />
                {!sidebarCompact && <span>Đăng nhập</span>}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Header Bar */}
        <header className="px-4 md:px-6 pt-3 md:pt-4">
          <div className="pv-surface px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden pv-btn pv-btn-secondary p-2"
                aria-label="Mở menu"
              >
                <PvIcon name="menu" previewId={previewId} size={17} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="pv-badge px-2 py-0.5 text-[10px]">P{theme.number}</span>
                  <span className="truncate font-semibold">
                    {isTopFirstLayout ? `${theme.name} · ` : ''}
                    {selectedFeature && currentView === 'tool_workspace'
                      ? selectedFeature.name.vi
                      : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Studio'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Secondary quick links on desktop */}
              <div className="hidden xl:flex items-center gap-1">
                {SECONDARY_NAV.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => handleNavClick(item.id, e)}
                    className={`pv-btn pv-btn-ghost px-2.5 py-1.5 text-xs font-medium ${
                      currentView === item.id ? 'pv-accent-text font-bold' : ''
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Preview 1..10 Quick Switcher */}
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    triggerClickRipple(e, theme.accent);
                    setPreviewSwitcherOpen((p) => !p);
                  }}
                  className="pv-btn pv-btn-secondary px-3 py-1.5 text-xs font-mono font-bold inline-flex items-center gap-1.5"
                >
                  <PvIcon name="palette" previewId={previewId} size={14} />
                  <span>Preview {theme.number}/10</span>
                  <PvIcon name="chevronDown" previewId={previewId} size={13} />
                </button>

                {previewSwitcherOpen && (
                  <div className="pv-surface absolute right-0 mt-2 w-72 p-2 z-50 space-y-1 shadow-2xl max-h-96 overflow-y-auto">
                    {PREVIEW_LIST.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => switchPreview(p.id)}
                        className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 rounded-[var(--pv-radius-sm)] transition-colors ${
                          p.id === previewId ? 'pv-accent-bg text-white font-bold' : 'hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className="truncate">
                          {p.number}. {p.name}
                        </span>
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/40"
                          style={{ background: p.accent }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={(e) => {
                    triggerClickRipple(e, theme.accent);
                    setShowCheckin(true);
                  }}
                  className="hidden sm:inline-flex pv-btn pv-btn-primary px-3 py-1.5 text-xs font-bold items-center gap-1.5"
                >
                  <PvIcon name="gift" previewId={previewId} size={14} />
                  <span>Điểm danh</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Active View Content */}
        <main ref={contentRef} className="flex-1 p-4 md:p-6 pb-24 lg:pb-8 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-3 left-3 right-3 z-30 pv-surface px-2 py-1.5 flex items-center justify-around gap-1 shadow-2xl">
        {mobileQuickNav.map((item) => {
          const active = isNavActive(item);
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => handleNavClick(item.id, e)}
              className={`pv-nav-item flex-1 py-2 px-1 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold ${
                active ? 'is-active' : ''
              }`}
            >
              <PvIcon name={item.icon} previewId={previewId} size={17} />
              <span className="truncate max-w-[60px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex">
          <div className="pv-surface w-72 h-full p-4 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="pv-display font-bold text-base">AUDITION AI · P{theme.number}</div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="pv-btn pv-btn-ghost p-1.5"
                >
                  <PvIcon name="close" previewId={previewId} size={18} />
                </button>
              </div>
              <div className="space-y-1">
                {[...visibleNav, ...SECONDARY_NAV].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) => handleNavClick(item.id, e)}
                    className={`pv-nav-item w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold ${
                      isNavActive(item) ? 'is-active' : ''
                    }`}
                  >
                    <PvIcon name={item.icon} previewId={previewId} size={16} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => void onLogout()}
                className="pv-btn pv-btn-secondary w-full py-2.5 text-xs font-bold flex items-center justify-center gap-2"
              >
                <PvIcon name="logout" previewId={previewId} size={15} />
                <span>Đăng xuất</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onLogin('login')}
                className="pv-btn pv-btn-primary w-full py-2.5 text-xs font-bold"
              >
                Đăng nhập
              </button>
            )}
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {showCheckin && (
        <DailyCheckin
          lang="vi"
          onSuccess={() => {
            window.dispatchEvent(new Event('balance_updated'));
            setShowCheckin(false);
          }}
          onClose={() => setShowCheckin(false)}
        />
      )}
    </div>
  );
};
