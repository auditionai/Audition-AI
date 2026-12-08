import React, { useEffect, useRef, useState } from 'react';
import { PreviewShellComponentProps } from '../preview/shared/PreviewInstance';
import { getProviderConcurrencyLimits } from '../services/concurrencyService';
import { getGenerationProviderConfig } from '../services/economyService';
import { getVisibleVideoInterfaces, type VideoInterfaceId } from '../shared/providerRouting';
import { PvIcon } from '../preview/shared/PreviewIcons';
import { animateModuleSwitch, animatePageEntrance } from '../preview/shared/motionEngine';
import { isPreviewNavActive, PRIMARY_NAV, SECONDARY_NAV } from '../preview/shared/navItems';
import { useShellData } from '../preview/shared/usePreviewData';
import { Preview10DailyCheckin } from './components/DailyCheckin';
import { Preview10GuideVideoModal } from './components/GuideVideoModal';
import { Preview10Logo } from './components/Logo';
import { Preview10StudioQueueBar } from './components/StudioWidgets';
import { UserAvatar } from './components/UserAvatar';

const isVietnamNightTime = (): boolean => {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: 'numeric',
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr) % 24;
    return hour >= 18 || hour < 6;
  } catch {
    const h = new Date().getHours();
    return h >= 18 || h < 6;
  }
};

export const Preview10Shell: React.FC<PreviewShellComponentProps> = ({
  currentView,
  selectedFeature,
  isAuthenticated,
  userRole,
  showCheckin,
  setShowCheckin,
  onNavigate,
  onNavigateToFeature,
  onLogin,
  onLogout,
  onBackToLanding,
  children,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [railExpanded, setRailExpanded] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      const saved = localStorage.getItem('pv10_theme_mode');
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
      return 'light';
    } catch {
      return 'light';
    }
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => isVietnamNightTime());
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );

  useEffect(() => {
    const syncViewport = () => setIsMobileViewport(window.innerWidth < 1024);
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [guideVideoOpen, setGuideVideoOpen] = useState(false);
  const [visibleVideoInterfaces, setVisibleVideoInterfaces] = useState<VideoInterfaceId[]>(['tst', 'maxh3']);
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => {
    const syncVideoInterfaces = () => {
      void getGenerationProviderConfig()
        .then((cfg) => setVisibleVideoInterfaces(getVisibleVideoInterfaces(cfg)))
        .catch(() => {});
    };
    syncVideoInterfaces();
    window.addEventListener('pv10:provider-config-updated', syncVideoInterfaces);
    return () => window.removeEventListener('pv10:provider-config-updated', syncVideoInterfaces);
  }, []);

  useEffect(() => {
    const onOpenGuide = () => setGuideVideoOpen(true);
    window.addEventListener('pv10:open-guide-video', onOpenGuide);
    return () => window.removeEventListener('pv10:open-guide-video', onOpenGuide);
  }, []);

  useEffect(() => {
    if (themeMode !== 'system') return;
    const syncVnTime = () => setSystemPrefersDark(isVietnamNightTime());
    syncVnTime();
    const timer = window.setInterval(syncVnTime, 60_000);
    return () => window.clearInterval(timer);
  }, [themeMode]);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'monolith-precision'), [currentView, selectedFeature?.id]);

  const toggleThemeMode = (mode: 'light' | 'dark' | 'system') => {
    setThemeMode(mode);
    try {
      localStorage.setItem('pv10_theme_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const resolvedThemeMode: 'light' | 'dark' =
    themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeMode;

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');
  const activeNavTitle =
    selectedFeature && currentView === 'tool_workspace'
      ? selectedFeature.name.vi
      : currentView === 'free_vcoin'
        ? 'Nhận Vcoin Miễn Phí'
        : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Trang Chủ';

  return (
    <div
      ref={rootRef}
      data-pv-mode={resolvedThemeMode}
      className="pv-root pv-theme-10 min-h-screen w-full flex relative overflow-x-clip"
    >
      {/* 1. Desktop Left Navigation Rail (76px collapsed / 232px expanded — syncs with Light/Dark mode) */}
      <aside
        data-tour-id="desktop.layout.sidebar"
        className={`hidden lg:flex flex-col justify-between shrink-0 sticky top-0 h-screen z-40 transition-all duration-200 border-r ${
          resolvedThemeMode === 'light'
            ? 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b]'
            : 'bg-[#141925] border-[#2e3646] text-[#b0b8c4]'
        } ${railExpanded ? 'w-[232px]' : 'w-[76px]'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Logo */}
          <button
            type="button"
            data-tour-id="desktop.layout.logo"
            onClick={onBackToLanding}
            className={`h-[68px] flex items-center border-b px-4 shrink-0 ${
              resolvedThemeMode === 'light' ? 'border-[#cfd9e2]' : 'border-[#2e3646]'
            } ${railExpanded ? 'gap-3 justify-start' : 'justify-center'}`}
          >
            <Preview10Logo className="w-9 h-9 rounded-xl" />
            {railExpanded && (
              <span
                className={`pv-display font-extrabold text-sm truncate ${
                  resolvedThemeMode === 'light' ? 'text-[#263043]' : 'text-white'
                }`}
              >
                Audition AI
              </span>
            )}
          </button>

          {/* Primary Nav */}
          <nav className="relative flex-1 overflow-y-auto py-3 px-2 space-y-2.5">
            {!railExpanded && (
              <span
                className={`pointer-events-none absolute left-[2px] top-4 bottom-4 w-px ${
                  resolvedThemeMode === 'light' ? 'bg-[#b8c6d2]' : 'bg-[#2e3646]'
                }`}
              />
            )}
            {[
              [
                { key: 'home', label: 'Trang chủ', shortLabel: 'Trang chủ', icon: 'home' as const, active: currentView === 'home', onClick: () => onNavigate('home') },
                { key: 'tools', label: 'Tạo ảnh', shortLabel: 'Ảnh', icon: 'image' as const, active: currentView === 'tool_workspace' && selectedFeature?.toolType !== 'video' && selectedFeature?.toolType !== 'editing', onClick: () => onNavigate('tools') },
                ...(visibleVideoInterfaces.includes('tst')
                  ? [{ key: 'video-tst', label: visibleVideoInterfaces.length > 1 ? 'Video TST' : 'Tạo video', shortLabel: visibleVideoInterfaces.length > 1 ? 'Video TST' : 'Video', icon: 'video' as const, active: currentView === 'tool_workspace' && selectedFeature?.id === 'video_ai_gen', onClick: () => (onNavigateToFeature ? onNavigateToFeature('video_ai_gen') : onNavigate('video')) }]
                  : []),
                ...(visibleVideoInterfaces.includes('maxh3')
                  ? [{ key: 'video-maxh3', label: visibleVideoInterfaces.length > 1 ? 'Video MaxH3' : 'Tạo video', shortLabel: visibleVideoInterfaces.length > 1 ? 'MaxH3' : 'Video', icon: 'video' as const, active: currentView === 'tool_workspace' && selectedFeature?.id === 'video_maxh3_gen', onClick: () => (onNavigateToFeature ? onNavigateToFeature('video_maxh3_gen') : onNavigate('video')) }]
                  : []),
                { key: 'motion', label: 'Motion Control', shortLabel: 'Motion', icon: 'film' as const, active: currentView === 'tool_workspace' && selectedFeature?.id === 'motion_control_gen', onClick: () => (onNavigateToFeature ? onNavigateToFeature('motion_control_gen') : onNavigate('video')) },
                { key: 'dance', label: 'Đặt làm video AI', shortLabel: 'Đặt Video', icon: 'wand' as const, active: currentView === 'dance_video_orders', onClick: () => onNavigate('dance_video_orders') },
                { key: 'edit', label: 'Chỉnh sửa ảnh', shortLabel: 'Edit Ảnh', icon: 'sparkles' as const, active: currentView === 'tool_workspace' && selectedFeature?.toolType === 'editing', onClick: () => (onNavigateToFeature ? onNavigateToFeature('magic_editor_pro') : onNavigate('tools')) },
              ],
              [
                { key: 'prompt', label: 'Thư viện Prompt', shortLabel: 'Prompt', icon: 'book' as const, active: currentView === 'prompt_library', onClick: () => onNavigate('prompt_library') },
              ],
              [
                { key: 'free_vcoin', label: 'Nhận Vcoin Free', shortLabel: 'Free VC', icon: 'gift' as const, active: currentView === 'free_vcoin', onClick: () => onNavigate('free_vcoin') },
                { key: 'topup', label: 'Bảng giá & Nạp', shortLabel: 'Bảng giá', icon: 'coins' as const, active: currentView === 'topup', onClick: () => onNavigate('topup') },
                { key: 'settings', label: 'Hồ sơ & Cài đặt', shortLabel: 'Hồ sơ', icon: 'user' as const, active: currentView === 'settings', onClick: () => onNavigate('settings') },
                { key: 'guide', label: 'Hướng dẫn', shortLabel: 'Hướng dẫn', icon: 'guide' as const, active: currentView === 'guide', onClick: () => onNavigate('guide') },
                { key: 'support', label: 'Hỗ trợ', shortLabel: 'Hỗ trợ', icon: 'support' as const, active: currentView === 'support', onClick: () => onNavigate('support') },
                { key: 'about', label: 'Giới thiệu', shortLabel: 'Giới thiệu', icon: 'about' as const, active: currentView === 'about', onClick: () => onNavigate('about') },
                ...(userRole === 'admin'
                  ? [{ key: 'admin', label: 'Quản trị Admin', shortLabel: 'Admin', icon: 'shield' as const, active: currentView === 'admin', onClick: () => onNavigate('admin') }]
                  : []),
              ],
            ].map((group, gIdx) => (
              <div key={gIdx} className="space-y-0.5">
                {group.map((item) => {
                  const isLight = resolvedThemeMode === 'light';
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onClick}
                      title={item.label}
                      className={`pv-nav-btn relative w-full rounded-2xl transition-all flex ${
                        railExpanded
                          ? 'flex-row items-center gap-3 px-3 h-10 text-[13px]'
                          : 'flex-col items-center justify-center gap-1 h-[52px] px-0.5 py-1 text-[10.5px] leading-tight'
                      } ${
                        item.active
                          ? isLight
                            ? 'tst-selected-soft text-[#076f77] font-semibold'
                            : 'tst-rail-active font-semibold'
                          : isLight
                            ? 'bg-transparent text-[#4e687b] font-medium border border-transparent hover:text-[#263043] hover:bg-[#f3f6f9]'
                            : 'bg-transparent text-[#b0b8c4] font-medium border border-transparent hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {!railExpanded && (
                        <>
                          <span
                            className={`pointer-events-none absolute -left-[6px] top-1/2 -translate-y-1/2 ${
                              item.active
                                ? isLight
                                  ? 'h-0.5 w-[7px] bg-[#076f77]'
                                  : 'h-0.5 w-[7px] bg-[#22d3ee]'
                                : isLight
                                  ? 'h-px w-[6px] bg-[#b8c6d2]'
                                  : 'h-px w-[6px] bg-[#364154]'
                            }`}
                          />
                          <span
                            className={`pointer-events-none absolute -left-[1px] top-1/2 -translate-y-1/2 rounded-full ring-2 ${
                              isLight ? 'ring-[#fcfdfe]' : 'ring-[#141925]'
                            } ${
                              item.active
                                ? isLight
                                  ? 'w-1.5 h-1.5 bg-[#076f77]'
                                  : 'w-1.5 h-1.5 bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]'
                                : isLight
                                  ? 'w-[5px] h-[5px] bg-[#8a98a9]'
                                  : 'w-[5px] h-[5px] bg-[#5a6982]'
                            }`}
                          />
                        </>
                      )}
                      <PvIcon
                        name={item.icon}
                        previewId="preview10"
                        size={20}
                        className={item.active ? (isLight ? 'text-[#076f77]' : 'text-[#22d3ee]') : ''}
                      />
                      <span className="truncate max-w-full">{railExpanded ? item.label : item.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        {/* Expand / Collapse Rail Toggle */}
        <div className="p-2">
          <button
            type="button"
            onClick={() => setRailExpanded((p) => !p)}
            className={`w-full h-8 px-3 rounded-lg border text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors ${
              resolvedThemeMode === 'light'
                ? 'border-[#cfd9e2] text-[#4e687b] hover:text-[#263043] hover:bg-[#f3f6f9]'
                : 'border-white/10 text-[#b0b8c4] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <span className="pv-mono">{railExpanded ? '«' : '»'}</span>
            {railExpanded && <span>Thu gọn menu</span>}
          </button>
        </div>
      </aside>

      {/* 2. Right Main Shell (Top Header + Workspace) */}
      <div className="flex-1 min-w-0 flex flex-col bg-[var(--pv-canvas)]">
        {/* Desktop Top Header (69px — exact tramsangtao.com) */}
        <header className="hidden lg:flex sticky top-0 z-30 h-[69px] bg-[var(--pv-canvas)] border-b border-[var(--pv-border)] px-6 items-center justify-between gap-4">
          <div className="flex items-center min-w-0">
            <h1 className="pv-display text-lg font-bold tracking-[-0.01em] text-[var(--pv-text)] truncate">
              {activeNavTitle}
            </h1>
            <button
              type="button"
              onClick={() => setGuideVideoOpen(true)}
              className="ml-3 h-7 px-2.5 rounded-full border border-[#076f77]/45 bg-transparent text-[#076f77] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#d6f0f3]/50 shrink-0"
            >
              <PvIcon name="play" previewId="preview10" size={12} />
              <span>Xem cách làm</span>
              <span className="font-normal opacity-80">· 1:30</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Nhận Vcoin Miễn Phí */}
            <button
              type="button"
              onClick={() => onNavigate('free_vcoin')}
              title="Khám phá 4 cách nhận Vcoin miễn phí"
              className={`h-[36px] px-3 rounded-xl text-[12.5px] font-extrabold inline-flex items-center gap-1.5 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
                currentView === 'free_vcoin'
                  ? 'tst-btn-teal'
                  : resolvedThemeMode === 'light'
                    ? 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-500/35 text-emerald-700 shadow-sm'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300'
              }`}
            >
              <PvIcon name="gift" previewId="preview10" size={14} />
              <span>Free Vcoin</span>
            </button>

            {/* Nạp Vcoin */}
            <button
              type="button"
              data-tour-id="desktop.layout.topup"
              onClick={() => onNavigate('topup')}
              className={`h-[36px] px-3.5 rounded-xl text-[13px] font-bold inline-flex items-center gap-1.5 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
                resolvedThemeMode === 'light'
                  ? 'bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] text-[#1a1206] border border-[#d97706]/30 shadow-[0_6px_16px_-6px_rgba(245,158,11,0.65)] hover:shadow-[0_8px_20px_-6px_rgba(245,158,11,0.75)]'
                  : 'bg-[#fbbf24]/15 hover:bg-[#fbbf24]/25 text-[#fcd34d] border border-[#fbbf24]/35 shadow-[0_0_18px_-6px_rgba(251,191,36,0.45)]'
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 3h12l4 6-10 13L2 9z" />
                <path d="M11 3 8 9l4 13 4-13-3-6" />
                <path d="M2 9h20" />
              </svg>
              <span>Nạp Vcoin</span>
            </button>

            {/* Điểm danh */}
            <button
              type="button"
              data-tour-id="desktop.layout.checkin"
              onClick={() => setShowCheckin(true)}
              title="Điểm danh nhận Vcoin miễn phí"
              className={`relative h-[36px] px-3 rounded-xl text-[12.5px] font-bold inline-flex items-center gap-1.5 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
                resolvedThemeMode === 'light'
                  ? 'bg-[#fffbeb] hover:bg-[#fef3c7] border border-[#f59e0b]/40 text-[#92400e] shadow-sm'
                  : 'bg-[#1a2234] hover:bg-[#232d45] border border-[#fbbf24]/30 text-[#fde68a]'
              }`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="8" width="18" height="4" rx="1" />
                <path d="M12 8v13" />
                <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
                <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
              </svg>
              <span>Điểm danh</span>
              <span className="w-2 h-2 rounded-full bg-[#f59e0b] animate-pulse" />
            </button>

            {/* Queue Status Pill with Expandable Processing Stream */}
            <Preview10StudioQueueBar
              myImageProcessing={queueStats.myImageProcessing}
              myVideoProcessing={queueStats.myVideoProcessing}
              myQueued={queueStats.myQueued}
              maxImage={limits.user.imageProcessing}
              maxVideo={limits.user.videoProcessing}
              maxQueued={limits.user.queued}
              resolvedThemeMode={resolvedThemeMode}
            />

            {/* Theme Mode Switcher (3-way container matching tramsangtao.com) */}
            <div className="h-[34px] p-0.5 rounded-full border border-[var(--pv-border)] bg-[#2630430a] flex items-center">
              <button
                type="button"
                onClick={() => toggleThemeMode('dark')}
                title="Giao diện Tối"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  themeMode === 'dark' ? 'bg-[#22d3ee]/20 text-[#22d3ee] border border-[#22d3ee]/50' : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)] border border-transparent'
                }`}
              >
                <PvIcon name="moon" previewId="preview10" size={14} />
              </button>
              <button
                type="button"
                onClick={() => toggleThemeMode('light')}
                title="Giao diện Sáng"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  themeMode === 'light' ? 'tst-selected-soft text-[#076f77]' : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)] border border-transparent'
                }`}
              >
                <PvIcon name="sun" previewId="preview10" size={14} />
              </button>
              <button
                type="button"
                onClick={() => toggleThemeMode('system')}
                title="Theo hệ thống"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  themeMode === 'system'
                    ? resolvedThemeMode === 'dark'
                      ? 'bg-[#22d3ee]/20 text-[#22d3ee] border border-[#22d3ee]/50'
                      : 'tst-selected-soft text-[#076f77]'
                    : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)] border border-transparent'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              </button>
            </div>

            {isAuthenticated ? (
              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  data-tour-id="desktop.layout.vcoin"
                  onClick={() => onNavigate('topup')}
                  title="Số dư Vcoin • Nhấn để nạp thêm"
                  className={`h-[36px] pl-2 pr-2 rounded-xl text-[12.5px] font-bold inline-flex items-center gap-2 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
                    resolvedThemeMode === 'light'
                      ? 'bg-[#fcfdfe] border border-[#cfd9e2] hover:border-[#0891b2]/50 text-[#0f172a] shadow-sm'
                      : 'bg-[#131c2e] border border-[#22d3ee]/30 hover:border-[#22d3ee]/60 text-white shadow-[0_0_16px_-8px_rgba(34,211,238,0.45)]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
                      resolvedThemeMode === 'light'
                        ? 'bg-amber-100 text-amber-600'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    <PvIcon name="coins" previewId="preview10" size={12} />
                  </span>
                  <span className="pv-mono tracking-tight">
                    {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')}
                    <span className={`ml-1 text-[10.5px] font-extrabold ${resolvedThemeMode === 'light' ? 'text-[#0891b2]' : 'text-[#22d3ee]'}`}>
                      VC
                    </span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-lg flex items-center justify-center text-xs font-extrabold leading-none shrink-0 ${
                      resolvedThemeMode === 'light'
                        ? 'bg-[#d6f0f3] text-[#076f77]'
                        : 'bg-[#22d3ee]/15 text-[#22d3ee]'
                    }`}
                  >
                    +
                  </span>
                </button>
                <button
                  type="button"
                  data-tour-id="desktop.layout.profile"
                  onClick={() => setAccountMenuOpen((p) => !p)}
                  title={profile?.username || 'Tài khoản'}
                  className="w-9 h-9 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#22d3ee]/60 overflow-hidden flex items-center justify-center transition cursor-pointer shrink-0"
                  aria-label="Mở menu tài khoản"
                >
                  <UserAvatar
                    src={profile?.avatar}
                    name={profile?.username}
                    email={profile?.email}
                    className="w-full h-full object-cover"
                    fallbackClassName="w-full h-full bg-gradient-to-br from-[#2dd4bf] to-[#22d3ee] text-[#04212a] text-xs font-extrabold flex items-center justify-center"
                  />
                </button>

                {accountMenuOpen && (
                  <div className="tst-card rounded-2xl absolute right-0 top-12 w-60 p-2 z-50 space-y-1">
                    <div className="px-3 py-2 border-b border-[var(--pv-border)]">
                      <div className="text-xs font-bold text-[var(--pv-text)] truncate">{profile?.username || 'Member'}</div>
                      <div className="text-[11px] text-[var(--pv-muted)] truncate">{profile?.email}</div>
                      <div className="pv-mono text-[10px] text-[var(--pv-accent-deep)] font-bold mt-0.5 uppercase">
                        {userRole === 'admin' ? 'Quản Trị Viên' : 'Thành Viên'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setAccountMenuOpen(false); onNavigate('settings'); }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[var(--pv-muted)] hover:text-[var(--pv-text)] hover:bg-[var(--pv-panel)] flex items-center gap-2"
                    >
                      <PvIcon name="user" previewId="preview10" size={14} />
                      <span>Tài khoản của tôi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setAccountMenuOpen(false); void onLogout(); }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 flex items-center gap-2"
                    >
                      <PvIcon name="logout" previewId="preview10" size={14} />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onLogin('login')}
                className="h-9 px-5 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[var(--pv-accent)] text-sm font-bold text-[var(--pv-text)]"
              >
                Đăng nhập
              </button>
            )}
          </div>
        </header>

        {/* Mobile Top Sticky Header (53px — matching tramsangtao.com mobile) */}
        <header data-tour-id="mobile.layout.topbar" className="lg:hidden sticky top-0 z-30 h-[53px] bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 flex items-center justify-between gap-2">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[#0f1318] text-[#22d3ee] font-extrabold text-xs flex items-center justify-center shrink-0">
              A
            </span>
            <span className="pv-display text-sm font-extrabold text-[var(--pv-text)] truncate">{activeNavTitle}</span>
          </button>

          <div data-tour-id="mobile.layout.vcoin" className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowCheckin(true)}
              className={`relative h-8 px-2.5 rounded-full border inline-flex items-center gap-1.5 text-[11.5px] font-bold transition-colors ${
                resolvedThemeMode === 'light'
                  ? 'bg-[#fffbeb] border-[#fcd34d] text-[#b45309] shadow-sm'
                  : 'bg-[#1a2234] border-[#fbbf24]/35 text-[#fde68a]'
              }`}
              aria-label="Điểm danh"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                <rect x="3" y="8" width="18" height="4" rx="1" />
                <path d="M12 8v13" />
                <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
                <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
              </svg>
              <span>Điểm danh</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b] animate-pulse shrink-0" />
            </button>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('topup')}
                className={`h-8 pl-2 pr-1.5 rounded-full border inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
                  resolvedThemeMode === 'light'
                    ? 'bg-[#fcfdfe] border-[#cfd9e2] text-[#0f172a] shadow-sm'
                    : 'bg-[#131c2e] border-[#22d3ee]/35 text-white shadow-[0_0_16px_-6px_rgba(34,211,238,0.45)]'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#fbbf24] to-[#f59e0b] text-[#451a03] text-[9px] font-black flex items-center justify-center shrink-0 shadow-inner">
                  V
                </span>
                <span className="pv-mono font-extrabold tracking-tight">
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')}
                  <span className={`ml-0.5 text-[10px] font-bold ${resolvedThemeMode === 'light' ? 'text-[#0891b2]' : 'text-[#22d3ee]'}`}>
                    VC
                  </span>
                </span>
                <span className="w-5 h-5 rounded-full bg-[#0ea5ad] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  +
                </span>
              </button>
            ) : (
              <button type="button" onClick={() => onLogin('login')} className="tst-btn-teal px-3.5 py-1.5 text-xs">
                Đăng nhập
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Stage */}
        <main ref={stageRef} className="flex-1 min-w-0 pb-20 lg:pb-0">
          {children}
        </main>
      </div>

      {/* 3. Mobile Fixed Bottom Tab Bar (5 tabs with center + FAB — matching tramsangtao.com) */}
      <nav data-tour-id="mobile.layout.bottomnav" className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[61px] bg-[var(--pv-surface)] border-t border-[var(--pv-border)] px-2 grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => { setMobileDrawerOpen(false); onNavigate('home'); }}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            !mobileDrawerOpen && currentView === 'home' ? 'text-[var(--pv-accent-deep)] bg-[var(--pv-accent-soft)]' : 'text-[var(--pv-muted)]'
          }`}
        >
          <PvIcon name="home" previewId="preview10" size={18} />
          <span>Trang chủ</span>
        </button>

        <button
          type="button"
          onClick={() => { setMobileDrawerOpen(false); onNavigate('tools'); }}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            !mobileDrawerOpen && isPreviewNavActive('tools', currentView, selectedFeature)
              ? 'text-[var(--pv-accent-deep)] bg-[var(--pv-accent-soft)]'
              : 'text-[var(--pv-muted)]'
          }`}
        >
          <PvIcon name="image" previewId="preview10" size={18} />
          <span>Ảnh</span>
        </button>

        {/* Center + FAB */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => { setMobileDrawerOpen(false); setQuickJumpOpen(true); }}
            aria-label="Tạo nhanh"
            className="w-11 h-11 rounded-full bg-[var(--pv-accent-soft)] border border-[var(--pv-accent)]/45 text-[var(--pv-accent-deep)] flex items-center justify-center shadow-md -mt-2"
          >
            <PvIcon name="plus" previewId="preview10" size={22} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            const firstFeatureId = visibleVideoInterfaces.includes('tst') ? 'video_ai_gen' : 'video_maxh3_gen';
            if (onNavigateToFeature) onNavigateToFeature(firstFeatureId);
            else onNavigate('video');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            !mobileDrawerOpen && isPreviewNavActive('video', currentView, selectedFeature)
              ? 'text-[var(--pv-accent-deep)] bg-[var(--pv-accent-soft)]'
              : 'text-[var(--pv-muted)]'
          }`}
        >
          <PvIcon name="video" previewId="preview10" size={18} />
          <span>Video</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            mobileDrawerOpen ? 'text-[var(--pv-accent-deep)] bg-[var(--pv-accent-soft)]' : 'text-[var(--pv-muted)]'
          }`}
        >
          <PvIcon name="menu" previewId="preview10" size={18} />
          <span>Menu</span>
        </button>
      </nav>

      {/* Quick Jump Modal */}
      {quickJumpOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end justify-center pb-[78px] px-3 pt-4 lg:items-start lg:pt-20 lg:p-4"
          onClick={() => setQuickJumpOpen(false)}
        >
          <div
            className="tst-card relative rounded-2xl w-full max-w-lg p-4 sm:p-5 space-y-3 shadow-2xl max-h-[calc(100vh-110px)] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--pv-border)] pb-2.5">
              <span className="pv-display text-sm font-extrabold text-[var(--pv-text)]">Chuyển nhanh công cụ</span>
              <button type="button" onClick={() => setQuickJumpOpen(false)} className="text-[var(--pv-muted)] cursor-pointer">
                <PvIcon name="close" previewId="preview10" size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  id: 'image',
                  label: 'Tạo Ảnh AI',
                  icon: 'image' as const,
                  action: () => onNavigate('tools'),
                },
                ...(visibleVideoInterfaces.includes('tst')
                  ? [{
                      id: 'video-tst',
                      label: visibleVideoInterfaces.length > 1 ? 'Tạo Video AI (TST)' : 'Tạo Video AI',
                      icon: 'video' as const,
                      action: () => (onNavigateToFeature ? onNavigateToFeature('video_ai_gen') : onNavigate('video')),
                    }]
                  : []),
                ...(visibleVideoInterfaces.includes('maxh3')
                  ? [{
                      id: 'video-maxh3',
                      label: visibleVideoInterfaces.length > 1 ? 'Tạo Video AI (Pro)' : 'Tạo Video AI',
                      icon: 'video' as const,
                      action: () => (onNavigateToFeature ? onNavigateToFeature('video_maxh3_gen') : onNavigate('video')),
                    }]
                  : []),
                {
                  id: 'motion',
                  label: 'Tạo Motion Control',
                  icon: 'film' as const,
                  action: () => onNavigateToFeature?.('motion_control_gen'),
                },
                {
                  id: 'dance_video_orders',
                  label: 'Đặt làm video AI',
                  icon: 'wand' as const,
                  action: () => onNavigate('dance_video_orders'),
                },
                {
                  id: 'edit',
                  label: 'Chỉnh sửa ảnh',
                  icon: 'sparkles' as const,
                  action: () => onNavigateToFeature?.('magic_editor_pro'),
                },
                {
                  id: 'prompt',
                  label: 'Thư viện Prompt',
                  icon: 'book' as const,
                  action: () => onNavigate('prompt_library'),
                },
                {
                  id: 'topup',
                  label: 'Nạp Vcoin',
                  icon: 'coins' as const,
                  action: () => onNavigate('topup'),
                },
                {
                  id: 'settings',
                  label: 'Hồ sơ người dùng',
                  icon: 'user' as const,
                  action: () => onNavigate('settings'),
                },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setQuickJumpOpen(false);
                    item.action();
                  }}
                  className="p-3 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[var(--pv-accent)] text-left flex items-center gap-2.5 text-xs font-semibold text-[var(--pv-text)] cursor-pointer"
                >
                  <PvIcon name={item.icon} previewId="preview10" size={15} className="text-[var(--pv-accent-deep)] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Mobile Menu Drawer (matching tramsangtao.com grouped mobile menu) */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-x-0 top-0 bottom-[61px] z-[35] bg-[var(--pv-surface)] flex flex-col overflow-y-auto">
          {/* Top User Profile Header */}
          <div className="bg-gradient-to-b from-[#0ea5ad]/12 to-transparent px-4 pt-5 pb-4 border-b border-[var(--pv-border)]">
            {!isAuthenticated ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#0f1318] text-[#22d3ee] font-extrabold text-base flex items-center justify-center shrink-0">
                    A
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-[var(--pv-text)]">Khách trải nghiệm</div>
                    <div className="text-xs text-[var(--pv-muted)]">Đăng nhập để tạo ảnh &amp; video</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); onLogin('login'); }}
                  className="tst-btn-teal px-4 py-2 text-xs shrink-0"
                >
                  Đăng nhập
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#8b6b5d] text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-sm">
                    {(profile?.username || 'A').charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-[var(--pv-text)] truncate">
                      {profile?.username || 'Thành viên'}
                    </div>
                    <div className="text-xs text-[var(--pv-muted)] truncate">
                      {(profile as any)?.email || 'Tài khoản Audition AI'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); onNavigate('topup'); }}
                  className="px-3 py-1.5 rounded-full border border-[#0ea5ad]/35 bg-[var(--pv-surface)] text-[var(--pv-accent-deep)] text-xs font-bold pv-mono inline-flex items-center gap-1.5 shrink-0 shadow-sm"
                >
                  <span className="w-2 h-2 rounded-full bg-[#0ea5ad]" />
                  <span>{Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 divide-y divide-[var(--pv-border)]">
            {/* Group 1: Làm việc */}
            <div className="px-4 py-3">
              <div className="text-xs font-bold text-[var(--pv-accent-deep)] pb-1">Làm việc</div>
              <div className="divide-y divide-[var(--pv-border)]/70">
                {[
                  {
                    key: 'tools',
                    label: 'Tạo Ảnh AI',
                    icon: 'image' as const,
                    active: currentView === 'tool_workspace' && selectedFeature?.toolType !== 'video' && selectedFeature?.toolType !== 'editing',
                    onClick: () => onNavigate('tools'),
                  },
                  {
                    key: 'video',
                    label: 'Tạo Video AI',
                    icon: 'video' as const,
                    active: currentView === 'tool_workspace' && selectedFeature?.toolType === 'video' && selectedFeature?.id !== 'motion_control_gen',
                    onClick: () => onNavigate('video'),
                  },
                  {
                    key: 'motion',
                    label: 'Motion Control',
                    icon: 'film' as const,
                    active: currentView === 'tool_workspace' && selectedFeature?.id === 'motion_control_gen',
                    onClick: () => (onNavigateToFeature ? onNavigateToFeature('motion_control_gen') : onNavigate('video')),
                  },
                  {
                    key: 'edit',
                    label: 'Chỉnh sửa ảnh',
                    icon: 'sparkles' as const,
                    active: currentView === 'tool_workspace' && selectedFeature?.toolType === 'editing',
                    onClick: () => (onNavigateToFeature ? onNavigateToFeature('magic_editor_pro') : onNavigate('tools')),
                  },
                  {
                    key: 'dance_video_orders',
                    label: 'Đặt Làm Video',
                    icon: 'wand' as const,
                    active: currentView === 'dance_video_orders',
                    onClick: () => onNavigate('dance_video_orders'),
                  },
                  {
                    key: 'prompt_library',
                    label: 'Thư Viện Prompt',
                    icon: 'book' as const,
                    active: currentView === 'prompt_library',
                    onClick: () => onNavigate('prompt_library'),
                  },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); item.onClick(); }}
                    className={`w-full py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                      item.active ? 'text-[var(--pv-accent-deep)] font-bold' : 'text-[var(--pv-text)] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-3 text-[14px]">
                      <PvIcon name={item.icon} previewId="preview10" size={18} className={item.active ? 'text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'} />
                      <span>{item.label}</span>
                    </span>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)] shrink-0">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>

            {/* Group 2: Thông tin & hỗ trợ */}
            <div className="px-4 py-3">
              <div className="text-xs font-bold text-[var(--pv-accent-deep)] pb-1">Thông tin &amp; hỗ trợ</div>
              <div className="divide-y divide-[var(--pv-border)]/70">
                <button
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); onNavigate('topup'); }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left text-[14px] font-medium text-[var(--pv-text)]"
                >
                  <span className="flex items-center gap-3">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)]">
                      <rect x="2" y="5" width="20" height="14" rx="2" />
                      <line x1="2" x2="22" y1="10" y2="10" />
                    </svg>
                    <span>Bảng giá &amp; Nạp Vcoin</span>
                  </span>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)] shrink-0">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
                {SECONDARY_NAV.filter((item) => item.id !== 'settings').map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); onNavigate(item.id); }}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left text-[14px] font-medium text-[var(--pv-text)]"
                  >
                    <span className="flex items-center gap-3">
                      <PvIcon name={item.icon} previewId="preview10" size={18} className="text-[var(--pv-muted)]" />
                      <span>{item.label}</span>
                    </span>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)] shrink-0">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>

            {/* Group 3: Cá nhân */}
            <div className="px-4 py-3 space-y-2">
              <div className="text-xs font-bold text-[var(--pv-accent-deep)]">Cá nhân</div>
              <div className="divide-y divide-[var(--pv-border)]/70">
                <button
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); onNavigate('settings'); }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left text-[14px] font-medium text-[var(--pv-text)]"
                >
                  <span className="flex items-center gap-3">
                    <PvIcon name="user" previewId="preview10" size={18} className="text-[var(--pv-muted)]" />
                    <span>Tài khoản</span>
                  </span>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)] shrink-0">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
                {userRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => { setMobileDrawerOpen(false); onNavigate('admin'); }}
                    className={`w-full py-3 flex items-center justify-between gap-3 text-left text-[14px] ${
                      currentView === 'admin' ? 'text-[var(--pv-accent-deep)] font-bold' : 'text-[var(--pv-text)] font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <PvIcon name="shield" previewId="preview10" size={18} className={currentView === 'admin' ? 'text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'} />
                      <span>Quản trị Admin</span>
                    </span>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)] shrink-0">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                )}
              </div>

              {/* Giao diện Label + Full-Width 3-way Segment Switcher */}
              <div className="pt-1 space-y-2.5">
                <div className="flex items-center gap-3 text-[14px] font-medium text-[var(--pv-text)]">
                  <PvIcon name="sun" previewId="preview10" size={18} className="text-[var(--pv-muted)]" />
                  <span>Giao diện</span>
                </div>
                <div className="grid grid-cols-3 p-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)]">
                  <button
                    type="button"
                    onClick={() => toggleThemeMode('light')}
                    className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      themeMode === 'light'
                        ? 'bg-[var(--pv-surface)] text-[var(--pv-accent-deep)] shadow-sm font-bold'
                        : 'text-[var(--pv-muted)]'
                    }`}
                  >
                    <PvIcon name="sun" previewId="preview10" size={14} />
                    <span>Sáng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleThemeMode('dark')}
                    className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      themeMode === 'dark'
                        ? 'bg-[var(--pv-surface)] text-[var(--pv-accent-deep)] shadow-sm font-bold'
                        : 'text-[var(--pv-muted)]'
                    }`}
                  >
                    <PvIcon name="moon" previewId="preview10" size={14} />
                    <span>Tối</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleThemeMode('system')}
                    className={`py-2 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      themeMode === 'system'
                        ? 'bg-[var(--pv-surface)] text-[var(--pv-accent-deep)] shadow-sm font-bold'
                        : 'text-[var(--pv-muted)]'
                    }`}
                  >
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="3" width="20" height="14" rx="2" />
                      <line x1="8" x2="16" y1="21" y2="21" />
                      <line x1="12" x2="12" y1="17" y2="21" />
                    </svg>
                    <span>Mặc định</span>
                  </button>
                </div>
              </div>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); void onLogout(); }}
                  className="w-full pt-3 pb-1 text-left text-xs font-bold text-rose-500 flex items-center gap-2"
                >
                  <PvIcon name="logout" previewId="preview10" size={15} />
                  <span>Đăng xuất</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <Preview10GuideVideoModal isOpen={guideVideoOpen} onClose={() => setGuideVideoOpen(false)} />

      {showCheckin && (
        <Preview10DailyCheckin
          themeMode={resolvedThemeMode}
          onSuccess={() => { window.dispatchEvent(new Event('balance_updated')); setShowCheckin(false); }}
          onClose={() => setShowCheckin(false)}
        />
      )}
    </div>
  );
};
