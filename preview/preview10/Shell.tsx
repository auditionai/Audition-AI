import React, { useEffect, useRef, useState } from 'react';
import { DailyCheckin } from '../../components/DailyCheckin';
import { PreviewShellComponentProps } from '../shared/PreviewInstance';
import { PvIcon } from '../shared/PreviewIcons';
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
  onNavigateToFeature,
  onLogin,
  onLogout,
  onBackToLanding,
  children,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [railExpanded, setRailExpanded] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('pv10_theme_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const { profile, queueStats, limits } = useShellData(isAuthenticated);

  useEffect(() => animatePageEntrance(rootRef.current, 'monolith-precision'), []);
  useEffect(() => animateModuleSwitch(stageRef.current, 'monolith-precision'), [currentView, selectedFeature?.id]);

  const toggleThemeMode = (mode: 'light' | 'dark') => {
    setThemeMode(mode);
    try {
      localStorage.setItem('pv10_theme_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const navItems = PRIMARY_NAV.filter((i) => !i.adminOnly || userRole === 'admin');
  const activeNavTitle =
    selectedFeature && currentView === 'tool_workspace'
      ? selectedFeature.name.vi
      : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Trang Chủ';

  return (
    <div
      ref={rootRef}
      data-pv-mode={themeMode}
      className="pv-root pv-theme-10 min-h-screen w-full flex relative overflow-x-hidden"
    >
      {/* 1. Desktop Dark Left Navigation Rail (76px collapsed / 232px expanded — exact tramsangtao.com) */}
      <aside
        className={`hidden lg:flex flex-col justify-between shrink-0 bg-[#141925] border-r border-[#2e3646] text-[#b0b8c4] sticky top-0 h-screen z-40 transition-all duration-200 ${
          railExpanded ? 'w-[232px]' : 'w-[76px]'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={onBackToLanding}
            className={`h-[68px] flex items-center border-b border-[#2e3646] px-4 shrink-0 ${
              railExpanded ? 'gap-3 justify-start' : 'justify-center'
            }`}
          >
            <img src="https://tramsangtao.com/logo.png" alt="Logo" className="w-9 h-9 rounded-xl object-cover shrink-0" />
            {railExpanded && (
              <span className="pv-display font-extrabold text-sm text-white truncate">Trạm Sáng Tạo</span>
            )}
          </button>

          {/* Primary Nav */}
          <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3">
            {[
              [
                { key: 'tools', label: 'Tạo ảnh', shortLabel: 'Ảnh', icon: 'image' as const, active: currentView === 'tool_workspace' && selectedFeature?.toolType !== 'video', onClick: () => onNavigate('tools') },
                { key: 'video', label: 'Tạo video', shortLabel: 'Video', icon: 'video' as const, active: currentView === 'tool_workspace' && selectedFeature?.toolType === 'video' && selectedFeature?.id !== 'motion_control_gen', onClick: () => (onNavigateToFeature ? onNavigateToFeature('video_ai_gen') : onNavigate('video')) },
                { key: 'motion', label: 'Motion Control', shortLabel: 'Motion', icon: 'film' as const, active: currentView === 'tool_workspace' && selectedFeature?.id === 'motion_control_gen', onClick: () => (onNavigateToFeature ? onNavigateToFeature('motion_control_gen') : onNavigate('video')) },
              ],
              [
                { key: 'dance', label: 'Đặt làm Video', shortLabel: 'Đặt làm', icon: 'sparkles' as const, active: currentView === 'dance_video_orders', onClick: () => onNavigate('dance_video_orders') },
                { key: 'prompt', label: 'Thư viện Prompt', shortLabel: 'Prompt', icon: 'book' as const, active: currentView === 'prompt_library', onClick: () => onNavigate('prompt_library') },
                { key: 'gallery', label: 'Kho media', shortLabel: 'Thư viện', icon: 'layers' as const, active: currentView === 'gallery', onClick: () => onNavigate('gallery') },
              ],
              [
                { key: 'topup', label: 'Bảng giá & Nạp', shortLabel: 'Bảng giá', icon: 'coins' as const, active: currentView === 'topup', onClick: () => onNavigate('topup') },
                { key: 'home', label: 'Trang chủ', shortLabel: 'Trang chủ', icon: 'home' as const, active: currentView === 'home', onClick: () => onNavigate('home') },
                ...(userRole === 'admin'
                  ? [{ key: 'admin', label: 'Quản trị Admin', shortLabel: 'Admin', icon: 'shield' as const, active: currentView === 'admin', onClick: () => onNavigate('admin') }]
                  : []),
              ],
            ].map((group, gIdx) => (
              <div key={gIdx} className="space-y-0.5">
                {group.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    title={item.label}
                    className={`pv-nav-btn relative w-full rounded-xl transition-all flex ${
                      railExpanded
                        ? 'flex-row items-center gap-3 px-3 h-10 text-[13px]'
                        : 'flex-col items-center justify-center gap-1 h-[49px] px-0.5 py-[6px] text-[10.5px] leading-none'
                    } ${
                      item.active
                        ? 'tst-rail-active font-semibold'
                        : 'text-[#b0b8c4] font-medium border border-transparent hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    {item.active && !railExpanded && (
                      <>
                        <span className="absolute -left-2 top-1/2 -translate-y-1/2 h-0.5 w-[7px] bg-[#22d3ee]" />
                        <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#22d3ee] ring-2 ring-[#141925]" />
                      </>
                    )}
                    <PvIcon name={item.icon} previewId="preview10" size={20} className={item.active ? 'text-[#22d3ee]' : ''} />
                    <span className="truncate max-w-full">{railExpanded ? item.label : item.shortLabel}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </div>

        {/* Expand / Collapse Rail Toggle */}
        <div className="p-2">
          <button
            type="button"
            onClick={() => setRailExpanded((p) => !p)}
            className="w-full h-8 px-3 rounded-lg border border-white/10 text-[13px] font-semibold text-[#b0b8c4] hover:text-white hover:bg-white/[0.05] flex items-center justify-center gap-2"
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
              onClick={() => onNavigate('guide')}
              className="ml-3 h-7 px-2.5 rounded-full border border-[#076f77]/45 bg-transparent text-[#076f77] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#d6f0f3]/50 shrink-0"
            >
              <PvIcon name="play" previewId="preview10" size={12} />
              <span>Xem cách làm</span>
              <span className="font-normal opacity-80">· 1:30</span>
            </button>
          </div>

          <div className="flex items-center gap-3.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('topup')}
              className="px-[18px] py-2.5 rounded-[10px] bg-[#F5B833] hover:bg-[#e5a823] text-[#1A1206] text-[13.5px] leading-none font-bold"
            >
              Bảng giá
            </button>

            <button
              type="button"
              onClick={() => setShowCheckin(true)}
              title="Điểm danh nhận Vcoin miễn phí"
              className="w-[34px] h-[34px] rounded-full border border-[#E8B649] bg-[#FFF4DC] text-[#9A6400] flex items-center justify-center hover:brightness-95"
            >
              <PvIcon name="sparkles" previewId="preview10" size={17} />
            </button>

            <div className="h-[34px] pl-2.5 pr-3.5 rounded-full bg-[#22d3ee] text-[#04212a] text-[13px] font-extrabold shadow-[0_0_18px_-4px_rgba(34,211,238,0.85)] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#04212a]" />
              <span>Ảnh {queueStats.myImageProcessing}/{Number.isFinite(limits.user.imageProcessing) ? limits.user.imageProcessing : '∞'} · Vid {queueStats.myVideoProcessing}</span>
            </div>

            {/* Theme Mode Switcher (3-way container matching tramsangtao.com) */}
            <div className="h-[34px] p-0.5 rounded-full border border-[var(--pv-border)] bg-[#2630430a] flex items-center">
              <button
                type="button"
                onClick={() => toggleThemeMode('dark')}
                title="Giao diện Tối"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  themeMode === 'dark' ? 'bg-[#22d3ee]/20 text-[#22d3ee]' : 'text-[var(--pv-muted)]'
                }`}
              >
                <PvIcon name="moon" previewId="preview10" size={15} />
              </button>
              <button
                type="button"
                onClick={() => toggleThemeMode('light')}
                title="Giao diện Sáng"
                className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                  themeMode === 'light' ? 'tst-selected-soft text-[#076f77]' : 'text-[var(--pv-muted)]'
                }`}
              >
                <PvIcon name="sun" previewId="preview10" size={15} />
              </button>
            </div>

            {isAuthenticated ? (
              <div className="relative flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('topup')}
                  className="h-9 px-3.5 rounded-xl tst-selected-soft text-xs pv-mono font-bold flex items-center"
                >
                  {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                </button>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((p) => !p)}
                  className="h-9 px-4 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] text-sm font-bold text-[var(--pv-text)] flex items-center gap-1.5"
                >
                  <span className="max-w-[110px] truncate">{profile?.username || 'Tài khoản'}</span>
                  <PvIcon name="chevronDown" previewId="preview10" size={12} />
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
                    {SECONDARY_NAV.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => { setAccountMenuOpen(false); onNavigate(item.id); }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs text-[var(--pv-muted)] hover:text-[var(--pv-text)] hover:bg-[var(--pv-panel)] flex items-center gap-2"
                      >
                        <PvIcon name={item.icon} previewId="preview10" size={14} />
                        <span>{item.label}</span>
                      </button>
                    ))}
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
        <header className="lg:hidden sticky top-0 z-30 h-[53px] bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 flex items-center justify-between gap-2">
          <button type="button" onClick={onBackToLanding} className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[#0f1318] text-[#22d3ee] font-extrabold text-xs flex items-center justify-center shrink-0">
              A
            </span>
            <span className="pv-display text-sm font-extrabold text-[var(--pv-text)] truncate">{activeNavTitle}</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCheckin(true)}
              className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center"
              aria-label="Điểm danh"
            >
              <PvIcon name="sparkles" previewId="preview10" size={15} />
            </button>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('topup')}
                className="px-3 py-1 rounded-full bg-[#0ea5ad] text-white text-xs pv-mono font-bold"
              >
                {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} VC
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
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[61px] bg-[var(--pv-surface)] border-t border-[var(--pv-border)] px-2 grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            currentView === 'home' ? 'text-[var(--pv-accent-deep)] bg-[var(--pv-accent-soft)]' : 'text-[var(--pv-muted)]'
          }`}
        >
          <PvIcon name="home" previewId="preview10" size={18} />
          <span>Trang chủ</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tools')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            isPreviewNavActive('tools', currentView, selectedFeature)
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
            onClick={() => setQuickJumpOpen(true)}
            aria-label="Tạo nhanh"
            className="w-11 h-11 rounded-full bg-[var(--pv-accent-soft)] border border-[var(--pv-accent)]/45 text-[var(--pv-accent-deep)] flex items-center justify-center shadow-md -mt-2"
          >
            <PvIcon name="plus" previewId="preview10" size={22} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('video')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold ${
            isPreviewNavActive('video', currentView, selectedFeature)
              ? 'text-[var(--pv-accent-deep)] bg-[var(--pv-accent-soft)]'
              : 'text-[var(--pv-muted)]'
          }`}
        >
          <PvIcon name="video" previewId="preview10" size={18} />
          <span>Video</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[10px] font-semibold text-[var(--pv-muted)]"
        >
          <PvIcon name="menu" previewId="preview10" size={18} />
          <span>Menu</span>
        </button>
      </nav>

      {/* Quick Jump Modal */}
      {quickJumpOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start justify-center pt-20 p-4" onClick={() => setQuickJumpOpen(false)}>
          <div className="tst-card rounded-2xl w-full max-w-lg p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[var(--pv-border)] pb-2.5">
              <span className="pv-display text-sm font-extrabold text-[var(--pv-text)]">Chuyển nhanh công cụ</span>
              <button type="button" onClick={() => setQuickJumpOpen(false)} className="text-[var(--pv-muted)]">
                <PvIcon name="close" previewId="preview10" size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[...navItems, ...SECONDARY_NAV].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setQuickJumpOpen(false); onNavigate(item.id); }}
                  className="p-3 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[var(--pv-accent)] text-left flex items-center gap-2.5 text-xs font-semibold text-[var(--pv-text)]"
                >
                  <PvIcon name={item.icon} previewId="preview10" size={15} className="text-[var(--pv-accent-deep)]" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Mobile Menu Drawer (matching tramsangtao.com grouped mobile menu) */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-[var(--pv-surface)] flex flex-col justify-between overflow-y-auto p-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--pv-border)] pb-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-[#0f1318] text-[#22d3ee] font-extrabold text-sm flex items-center justify-center">A</span>
                <span className="pv-display font-extrabold text-base text-[var(--pv-text)]">Audition AI</span>
              </div>
              <button type="button" onClick={() => setMobileDrawerOpen(false)} className="p-2 text-[var(--pv-text)]">
                <PvIcon name="close" previewId="preview10" size={18} />
              </button>
            </div>

            {!isAuthenticated ? (
              <div className="p-4 rounded-2xl bg-[var(--pv-panel)] border border-[var(--pv-border)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--pv-muted)]">Chưa đăng nhập</span>
                <button type="button" onClick={() => { setMobileDrawerOpen(false); onLogin('login'); }} className="tst-btn-teal px-4 py-1.5 text-xs">
                  Đăng nhập
                </button>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[var(--pv-panel)] border border-[var(--pv-border)] flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-[var(--pv-text)]">{profile?.username}</div>
                  <div className="text-xs pv-mono text-[var(--pv-accent-deep)] font-bold">
                    {Number(profile?.vcoin_balance || 0).toLocaleString('vi-VN')} Vcoin
                  </div>
                </div>
                <button type="button" onClick={() => { setMobileDrawerOpen(false); void onLogout(); }} className="text-xs font-bold text-rose-500">
                  Đăng xuất
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-[var(--pv-dim)] px-1">Làm việc</div>
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); onNavigate(item.id); }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-3 ${
                    isPreviewNavActive(item.id, currentView, selectedFeature)
                      ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                      : 'text-[var(--pv-text)]'
                  }`}
                >
                  <PvIcon name={item.icon} previewId="preview10" size={17} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-[var(--pv-dim)] px-1">Thông tin &amp; Hỗ trợ</div>
              {SECONDARY_NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setMobileDrawerOpen(false); onNavigate(item.id); }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-[var(--pv-muted)] flex items-center gap-3"
                >
                  <PvIcon name={item.icon} previewId="preview10" size={17} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Theme Switcher */}
          <div className="pt-4 border-t border-[var(--pv-border)] flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--pv-muted)]">Giao diện</span>
            <div className="flex p-0.5 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)]">
              <button
                type="button"
                onClick={() => toggleThemeMode('light')}
                className={`px-3 py-1 rounded-full text-xs font-semibold ${themeMode === 'light' ? 'bg-white text-[#263043] shadow-sm' : 'text-[var(--pv-muted)]'}`}
              >
                Sáng
              </button>
              <button
                type="button"
                onClick={() => toggleThemeMode('dark')}
                className={`px-3 py-1 rounded-full text-xs font-semibold ${themeMode === 'dark' ? 'bg-[#0f1318] text-[#22d3ee]' : 'text-[var(--pv-muted)]'}`}
              >
                Tối
              </button>
            </div>
          </div>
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
