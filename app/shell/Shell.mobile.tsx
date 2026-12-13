import React, { useState } from 'react';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { isPreviewNavActive, SECONDARY_NAV } from '../../preview/shared/navItems';
import { Preview10Logo } from '../components/Logo';
import { UserAvatar } from '../components/UserAvatar';
import { SeasonalSettingsInline } from '../../components/SeasonalThemeOverlay';
import type { ShellViewProps } from './shellShared';

export const ShellMobile: React.FC<ShellViewProps> = ({
  currentView,
  selectedFeature,
  isAuthenticated,
  userRole,
  setShowCheckin,
  onNavigate,
  onNavigateToFeature,
  onLogin,
  onLogout,
  onBackToLanding,
  children,
  stageRef,
  themeMode,
  resolvedThemeMode,
  toggleThemeMode,
  activeNavTitle,
  visibleVideoInterfaces,
  profile,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);

  return (
    <>
      <div className="flex-1 min-w-0 flex flex-col bg-[var(--pv-canvas)]">
        {/* Mobile Top Sticky Header (53px — matching tramsangtao.com mobile) */}
        <header data-tour-id="mobile.layout.topbar" className="sticky top-0 z-30 h-[53px] bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 flex items-center justify-between gap-2">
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
        <main ref={stageRef} className="flex-1 min-w-0 pb-20">
          {children}
        </main>
      </div>

      {/* 3. Mobile Fixed Bottom Tab Bar (5 tabs with center + FAB — matching tramsangtao.com) */}
      <nav data-tour-id="mobile.layout.bottomnav" className="pv-seasonal-bar fixed bottom-0 left-0 right-0 z-40 h-[61px] bg-[var(--pv-surface)] border-t border-[var(--pv-border)] px-2 grid grid-cols-5 items-center">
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
                <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3">
                  <SeasonalSettingsInline compact />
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

    </>
  );
};
