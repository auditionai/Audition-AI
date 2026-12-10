import React, { useEffect, useRef, useState } from 'react';
import { PreviewShellComponentProps } from '../preview/shared/PreviewInstance';
import { getGenerationProviderConfig, getUserStreakStatus } from '../services/economyService';
import { getVisibleVideoInterfaces, type VideoInterfaceId } from '../shared/providerRouting';
import { animateModuleSwitch, animatePageEntrance } from '../preview/shared/motionEngine';
import { PRIMARY_NAV, SECONDARY_NAV } from '../preview/shared/navItems';
import { useShellData } from '../preview/shared/usePreviewData';
import { Preview10DailyCheckin } from './components/DailyCheckin';
import { Preview10GuideVideoModal } from './components/GuideVideoModal';
import { useIsMobileViewport } from './hooks/useViewport';
import { ShellDesktop } from './shell/Shell.desktop';
import { ShellMobile } from './shell/Shell.mobile';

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

export const Preview10Shell: React.FC<PreviewShellComponentProps> = (props) => {
  const {
    currentView,
    selectedFeature,
    isAuthenticated,
    showCheckin,
    setShowCheckin,
  } = props;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const isMobileViewport = useIsMobileViewport(1024);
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

  // Background prefetch of daily check-in & mission streak progress so opening Check-in modal is instant (0ms)
  useEffect(() => {
    if (!isAuthenticated) return;
    const prefetch = () => {
      void getUserStreakStatus().catch(() => {});
    };
    prefetch();
    window.addEventListener('audition:generation-terminal', prefetch);
    window.addEventListener('balance_updated', prefetch);
    return () => {
      window.removeEventListener('audition:generation-terminal', prefetch);
      window.removeEventListener('balance_updated', prefetch);
    };
  }, [isAuthenticated]);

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

  const activeNavTitle =
    selectedFeature && currentView === 'tool_workspace'
      ? selectedFeature.name.vi
      : currentView === 'free_vcoin'
        ? 'Nhận Vcoin Miễn Phí'
        : [...PRIMARY_NAV, ...SECONDARY_NAV].find((n) => n.id === currentView)?.label || 'Trang Chủ';

  const sharedProps = {
    ...props,
    stageRef,
    themeMode,
    resolvedThemeMode,
    toggleThemeMode,
    activeNavTitle,
    visibleVideoInterfaces,
    profile,
    queueStats,
    limits,
    setGuideVideoOpen,
  };

  return (
    <div
      ref={rootRef}
      data-pv-mode={resolvedThemeMode}
      className="pv-root pv-theme-10 min-h-screen w-full flex relative overflow-x-clip"
    >
      {isMobileViewport ? <ShellMobile {...sharedProps} /> : <ShellDesktop {...sharedProps} />}

      <Preview10GuideVideoModal isOpen={guideVideoOpen} onClose={() => setGuideVideoOpen(false)} />

      {showCheckin && (
        <Preview10DailyCheckin
          themeMode={resolvedThemeMode}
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
