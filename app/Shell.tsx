import React, { useEffect, useRef, useState } from 'react';
import { PreviewShellComponentProps } from '../preview/shared/PreviewInstance';
import { DOWNLOAD_PROGRESS_EVENT, type DownloadProgressEventDetail } from '../services/downloadService';
import { UPLOAD_PROGRESS_EVENT, type UploadProgressEventDetail } from '../services/storageService';
import { getGenerationProviderConfig, getUserStreakStatus } from '../services/economyService';
import { getVisibleVideoInterfaces, type VideoInterfaceId } from '../shared/providerRouting';
import { animateModuleSwitch, animatePageEntrance } from '../preview/shared/motionEngine';
import { PRIMARY_NAV, SECONDARY_NAV } from '../preview/shared/navItems';
import { useShellData } from '../preview/shared/usePreviewData';
import { Preview10DailyCheckin } from './components/DailyCheckin';
import { DanceOrderCompletedNotifier } from './components/DanceOrderCompletedNotifier';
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
  const [activeTransfers, setActiveTransfers] = useState<
    Array<{ id: string; direction: 'upload' | 'download'; label: string; percent: number; status: 'active' | 'done' | 'error' }>
  >([]);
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
    const upsertTransfer = (entry: {
      id: string;
      direction: 'upload' | 'download';
      label: string;
      percent: number;
      status: 'active' | 'done' | 'error';
    }) => {
      setActiveTransfers((prev) => {
        const exists = prev.some((x) => x.id === entry.id);
        return exists ? prev.map((x) => (x.id === entry.id ? entry : x)) : [...prev, entry].slice(-4);
      });
      if (entry.status === 'done' || entry.status === 'error') {
        window.setTimeout(() => {
          setActiveTransfers((prev) => prev.filter((x) => x.id !== entry.id));
        }, entry.status === 'done' ? 1200 : 2200);
      }
    };

    const onDownloadProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<DownloadProgressEventDetail>).detail;
      if (!detail?.id) return;
      upsertTransfer({
        id: detail.id,
        direction: 'download',
        label: detail.filename,
        percent: detail.percent,
        status: detail.status === 'downloading' ? 'active' : detail.status,
      });
    };
    const onUploadProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<UploadProgressEventDetail>).detail;
      if (!detail?.id) return;
      upsertTransfer({
        id: detail.id,
        direction: 'upload',
        label: detail.label,
        percent: detail.percent,
        status: detail.status === 'uploading' ? 'active' : detail.status,
      });
    };
    window.addEventListener(DOWNLOAD_PROGRESS_EVENT, onDownloadProgress);
    window.addEventListener(UPLOAD_PROGRESS_EVENT, onUploadProgress);
    return () => {
      window.removeEventListener(DOWNLOAD_PROGRESS_EVENT, onDownloadProgress);
      window.removeEventListener(UPLOAD_PROGRESS_EVENT, onUploadProgress);
    };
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

      <Preview10GuideVideoModal
        isOpen={guideVideoOpen}
        onClose={() => setGuideVideoOpen(false)}
        currentView={currentView}
        selectedFeature={selectedFeature}
        isMobileViewport={isMobileViewport}
      />

      <DanceOrderCompletedNotifier
        isAuthenticated={isAuthenticated}
        resolvedThemeMode={resolvedThemeMode}
        onNavigate={props.onNavigate}
      />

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

      {activeTransfers.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-4 right-3 lg:right-4 z-[9998] flex flex-col gap-2 max-w-[300px] w-[calc(100vw-1.5rem)] pointer-events-none">
          {activeTransfers.map((tr) => {
            const isUpload = tr.direction === 'upload';
            const statusText =
              tr.status === 'done'
                ? isUpload
                  ? 'Tải lên hoàn tất'
                  : 'Tải xuống hoàn tất'
                : tr.status === 'error'
                  ? isUpload
                    ? 'Tải lên thất bại'
                    : 'Tải xuống thất bại'
                  : `${isUpload ? 'Đang tải lên' : 'Đang tải xuống'} ${tr.label}`;
            return (
              <div
                key={tr.id}
                className="pointer-events-auto rounded-2xl border border-[#0ea5ad]/40 bg-[var(--pv-surface,#ffffff)]/95 backdrop-blur-md shadow-[0_12px_32px_rgba(15,23,42,0.18)] px-3.5 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {tr.status === 'active' ? (
                      <span className="w-3.5 h-3.5 rounded-full border-2 border-[#0ea5ad] border-t-transparent animate-spin shrink-0" />
                    ) : tr.status === 'done' ? (
                      <span className="w-4 h-4 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">✓</span>
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0">!</span>
                    )}
                    <span className="font-semibold text-[var(--pv-text,#163244)] truncate">{statusText}</span>
                  </div>
                  <span className="font-bold text-[#076f77] tabular-nums shrink-0">{tr.percent}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#0ea5ad]/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      tr.status === 'error' ? 'bg-rose-500' : tr.status === 'done' ? 'bg-emerald-500' : 'bg-[#0ea5ad]'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, tr.percent))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
