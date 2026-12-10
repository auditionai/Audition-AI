import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import { Feature, Language, ViewId } from '../../types';
import {
  getStartupSettings,
  getUserProfile,
  isFeatureInMaintenance,
  logVisit,
  subscribeMaintenanceMode,
  updateLastActive,
  type FeatureMaintenanceConfig,
  type SystemAnnouncementConfig,
} from '../../services/economyService';
import { getSupabaseSession, getSupabaseUser, supabase } from '../../services/supabaseClient';
import { syncPaymentTransaction } from '../../services/serverQueueService';
import { setAnalyticsUser, trackEvent, trackPageView } from '../../services/analyticsService';
import { scheduleDeferredBrowserTask } from '../../utils/browserTasks';
import { type AppEventPopupData } from '../../components/AppNotificationPopups';
import { useNotification } from '../../components/NotificationSystem';
import { attachPendingReferralIfAny, captureReferralCodeFromUrl } from '../../services/rewardsService';
import { PreviewId } from './themes';

const DEFAULT_IMAGE_FEATURE =
  APP_CONFIG.main_features.find((feature) => feature.toolType === 'generation') ||
  APP_CONFIG.main_features[0] ||
  null;
const DEFAULT_VIDEO_FEATURE =
  APP_CONFIG.main_features.find((feature) => feature.id === 'video_ai_gen' || feature.toolType === 'video') ||
  DEFAULT_IMAGE_FEATURE;
const DEFAULT_EDIT_FEATURE =
  APP_CONFIG.main_features.find((feature) => feature.toolType === 'editing') || DEFAULT_IMAGE_FEATURE;

const SYSTEM_ANNOUNCEMENT_DISMISS_STORAGE_KEY = 'auditionai:system-announcement-dismissed';
const SYSTEM_ANNOUNCEMENT_DISMISS_MS = 12 * 60 * 60 * 1000;

const shouldShowSystemAnnouncement = (config: SystemAnnouncementConfig | null) => {
  if (!config?.isActive) return false;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SYSTEM_ANNOUNCEMENT_DISMISS_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { dismissedAt?: number; updatedAt?: string };
    if (parsed.updatedAt !== (config.updatedAt || '')) return true;
    if (!parsed.dismissedAt) return true;
    return Date.now() - parsed.dismissedAt >= SYSTEM_ANNOUNCEMENT_DISMISS_MS;
  } catch {
    return true;
  }
};

export const dismissSystemAnnouncement = (config: SystemAnnouncementConfig | null) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      SYSTEM_ANNOUNCEMENT_DISMISS_STORAGE_KEY,
      JSON.stringify({ dismissedAt: Date.now(), updatedAt: config?.updatedAt || '' })
    );
  } catch {
    // Ignore storage errors.
  }
};

const findFeatureById = (featureId?: string | null) => {
  if (!featureId) return null;
  return APP_CONFIG.main_features.find((feature) => feature.id === featureId) || null;
};

export function stripPreviewPrefix(pathname: string, previewId: PreviewId) {
  const prefix = `/${previewId}`;
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === prefix) return '/';
  if (clean.startsWith(`${prefix}/`)) {
    return clean.slice(prefix.length) || '/';
  }
  return clean;
}

export function buildPreviewPath(_previewId: PreviewId, view: ViewId, selectedFeature: Feature | null) {
  const base = '';
  if (view === 'tool_workspace') {
    const feature = selectedFeature || DEFAULT_IMAGE_FEATURE;
    if (!feature) return `${base}/home`;
    if (feature.toolType === 'video') {
      return feature.id === DEFAULT_VIDEO_FEATURE?.id
        ? `${base}/generate/video`
        : `${base}/generate/video?tool=${encodeURIComponent(feature.id)}`;
    }
    if (feature.toolType === 'editing') {
      return `${base}/tools/${encodeURIComponent(feature.id)}`;
    }
    return feature.id === DEFAULT_IMAGE_FEATURE?.id
      ? `${base}/generate/image`
      : `${base}/generate/image?tool=${encodeURIComponent(feature.id)}`;
  }

  switch (view) {
    case 'admin':
      return `${base}/admin`;
    case 'settings':
      return `${base}/profile`;
    case 'guide':
      return `${base}/guide`;
    case 'about':
      return `${base}/about`;
    case 'support':
      return `${base}/support`;
    case 'gallery':
      return `${base}/gallery`;
    case 'prompt_library':
      return `${base}/prompt-library`;
    case 'dance_video_orders':
      return `${base}/dat-lam-video-ai`;
    case 'topup':
      return `${base}/topup`;
    case 'free_vcoin':
      return `${base}/nhan-vcoin-mien-phi`;
    case 'payment_gateway':
      return `${base}/payment-gateway`;
    case 'home':
    default:
      return `${base}/home`;
  }
}

function resolveSubRoute(subPath: string, search: string) {
  const params = new URLSearchParams(search);
  if (subPath === '/app' || subPath === '/home') return { view: 'home' as ViewId, feature: null };
  if (subPath === '/admin') return { view: 'admin' as ViewId, feature: null };
  if (subPath === '/profile') return { view: 'settings' as ViewId, feature: null };
  if (subPath === '/guide') return { view: 'guide' as ViewId, feature: null };
  if (subPath === '/about') return { view: 'about' as ViewId, feature: null };
  if (subPath === '/support') return { view: 'support' as ViewId, feature: null };
  if (subPath === '/gallery') return { view: 'gallery' as ViewId, feature: null };
  if (subPath === '/prompt-library') return { view: 'prompt_library' as ViewId, feature: null };
  if (subPath === '/dat-lam-video-ai') return { view: 'dance_video_orders' as ViewId, feature: null };
  if (subPath === '/topup') return { view: 'topup' as ViewId, feature: null };
  if (subPath === '/nhan-vcoin-mien-phi') return { view: 'free_vcoin' as ViewId, feature: null };
  if (subPath === '/payment-gateway') return { view: 'payment_gateway' as ViewId, feature: null };
  if (subPath === '/generate/image' || subPath === '/image') {
    return { view: 'tool_workspace' as ViewId, feature: findFeatureById(params.get('tool')) || DEFAULT_IMAGE_FEATURE };
  }
  if (subPath === '/generate/video' || subPath === '/video') {
    return { view: 'tool_workspace' as ViewId, feature: findFeatureById(params.get('tool')) || DEFAULT_VIDEO_FEATURE };
  }
  if (subPath === '/motion') {
    return { view: 'tool_workspace' as ViewId, feature: findFeatureById('motion_control_gen') || DEFAULT_VIDEO_FEATURE };
  }
  if (subPath === '/tools') {
    return { view: 'tool_workspace' as ViewId, feature: DEFAULT_EDIT_FEATURE };
  }
  const toolMatch = subPath.match(/^\/tools\/([^/]+)$/);
  if (toolMatch) {
    return {
      view: 'tool_workspace' as ViewId,
      feature: findFeatureById(decodeURIComponent(toolMatch[1])) || DEFAULT_EDIT_FEATURE,
    };
  }
  return { view: 'home' as ViewId, feature: null };
}

export function usePreviewApp(previewId: PreviewId) {
  const historyModeRef = useRef<'replace' | 'push'>('replace');
  const notifiedTerminalJobsRef = useRef<Set<string>>(new Set());

  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    captureReferralCodeFromUrl();
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void attachPendingReferralIfAny();
    }
  }, [isAuthenticated]);
  const [userRole, setUserRole] = useState<'user' | 'admin'>('user');
  const [currentView, setCurrentView] = useState<ViewId>(() => {
    if (typeof window === 'undefined') return 'home';
    const sub = stripPreviewPrefix(window.location.pathname, previewId);
    return resolveSubRoute(sub, window.location.search).view;
  });
  const [selectedFeature, setSelectedFeature] = useState<Feature | null>(() => {
    if (typeof window === 'undefined') return null;
    const sub = stripPreviewPrefix(window.location.pathname, previewId);
    return resolveSubRoute(sub, window.location.search).feature;
  });
  const [routePathname, setRoutePathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [pendingTransaction, setPendingTransaction] = useState<any>(null);
  const [showCheckin, setShowCheckin] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState({ isActive: false, message: '' });
  const [featureMaintenance, setFeatureMaintenance] = useState<FeatureMaintenanceConfig>({ disabledFeatureIds: [] });
  const [systemAnnouncement, setSystemAnnouncement] = useState<SystemAnnouncementConfig | null>(null);
  const [showSystemAnnouncement, setShowSystemAnnouncement] = useState(false);
  const [eventPopup, setEventPopup] = useState<AppEventPopupData | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 767 : false
  );

  const lang = APP_CONFIG.ui.default_language as Language;
  const { notify } = useNotification();

  const subPath = stripPreviewPrefix(routePathname, previewId);
  const isAuthRoute = subPath === '/login' || subPath === '/register';
  const isLandingRoute = subPath === '/';

  const applyRouteFromLocation = useCallback(() => {
    const pathname = window.location.pathname;
    setRoutePathname(pathname);
    const sub = stripPreviewPrefix(pathname, previewId);
    const resolved = resolveSubRoute(sub, window.location.search);
    setCurrentView(resolved.view);
    if (resolved.feature) {
      setSelectedFeature(resolved.feature);
    }
  }, [previewId]);

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth <= 767);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const checkAdminRole = useCallback(async (userId: string) => {
    if (!supabase) return;
    try {
      const profile = await getUserProfile();
      setUserRole(profile?.id === userId && profile?.role === 'admin' ? 'admin' : 'user');
    } catch {
      setUserRole('user');
    }
  }, []);

  useEffect(() => {
    const cancelDeferred = scheduleDeferredBrowserTask(() => {
      void logVisit();
      void updateLastActive();
    });

    void getStartupSettings().then((settings) => {
      setMaintenanceMode(settings.maintenanceMode);
      setFeatureMaintenance(settings.featureMaintenance);
      setSystemAnnouncement(settings.systemAnnouncement);
      setShowSystemAnnouncement(shouldShowSystemAnnouncement(settings.systemAnnouncement));
    });

    let unsubscribeMaintenance: (() => void) | undefined;
    if (supabase) {
      unsubscribeMaintenance = subscribeMaintenanceMode(setMaintenanceMode, { fetchImmediately: false });
      const maybeTriggerWelcomeEmail = (session: any) => {
        const user = session?.user;
        const accessToken = session?.access_token;
        if (!user?.id || !accessToken) return;
        if (user.user_metadata?.welcome_email_sent_at) return;
        const createdAtMs = user.created_at ? new Date(user.created_at).getTime() : 0;
        if (createdAtMs > 0 && Date.now() - createdAtMs > 24 * 60 * 60 * 1000) return;
        const storageKey = `auditionai:welcome-email-triggered:${user.id}`;
        try {
          if (window.sessionStorage.getItem(storageKey)) return;
          window.sessionStorage.setItem(storageKey, '1');
        } catch {
          // ignore storage errors
        }
        void fetch('/api/send-welcome-email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({}),
        }).catch(() => {});
      };

      getSupabaseSession().then((session) => {
        if (session?.user) {
          setIsAuthenticated(true);
          setAnalyticsUser(session.user.id);
          void checkAdminRole(session.user.id);
          maybeTriggerWelcomeEmail(session);
        }
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event: string, session: any) => {
        if (event === 'PASSWORD_RECOVERY') {
          historyModeRef.current = 'replace';
          window.history.replaceState({}, '', '/login?mode=reset');
          setRoutePathname('/login');
        }
        if (session?.user) {
          setIsAuthenticated(true);
          setAnalyticsUser(session.user.id);
          void checkAdminRole(session.user.id);
          if (event === 'SIGNED_IN') {
            maybeTriggerWelcomeEmail(session);
          }
        } else {
          setIsAuthenticated(false);
          setAnalyticsUser(null);
          setUserRole('user');
        }
      });

      return () => {
        cancelDeferred();
        unsubscribeMaintenance?.();
        subscription.unsubscribe();
      };
    }

    return () => {
      cancelDeferred();
      unsubscribeMaintenance?.();
    };
  }, [checkAdminRole]);

  // SePay return reconciliation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('status');
    const orderCode = params.get('orderCode');
    const gateway = params.get('gateway');
    if (!status) return;

    window.history.replaceState({}, '', window.location.pathname);
    if (status === 'PAID') {
      if (orderCode) {
        void syncPaymentTransaction(orderCode, gateway).then((result) => {
          if (result?.settled === false) {
            notify('Thanh toán đã ghi nhận. Hệ thống đang đối soát ngân hàng.', 'info');
          } else {
            window.dispatchEvent(new Event('balance_updated'));
            notify('Thanh toán thành công! Vcoin đã được cộng tự động vào tài khoản.', 'success');
          }
        });
      }
      setCurrentView('topup');
    } else if (status === 'CANCELLED') {
      notify('SePay đã đóng phiên thanh toán. Hệ thống sẽ tiếp tục đối soát nếu bạn đã chuyển khoản.', 'info');
      setCurrentView('topup');
    }
  }, [notify]);

  // Realtime terminal job updates
  useEffect(() => {
    if (!isAuthenticated || !supabase) return;
    let disposed = false;
    let channel: any = null;

    getSupabaseUser().then((authUser: any) => {
      if (disposed || !authUser?.id) return;
      channel = supabase
        .channel(`preview-terminal-events:${previewId}:${authUser.id}:${Date.now()}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'generation_terminal_events',
            filter: `user_id=eq.${authUser.id}`,
          },
          (payload: any) => {
            const event = payload?.new || {};
            const row = { ...event, id: event.generation_id };
            window.dispatchEvent(new CustomEvent('audition:generation-update', { detail: row }));
            if (row.status !== 'completed' && row.status !== 'failed') return;
            window.dispatchEvent(new CustomEvent('audition:generation-terminal', { detail: row }));
            const key = `${row.id || row.job_id || payload.commit_timestamp}:${row.status}`;
            if (notifiedTerminalJobsRef.current.has(key)) return;
            notifiedTerminalJobsRef.current.add(key);

            const label = row.asset_type === 'video' ? 'Video' : 'Ảnh';
            if (row.status === 'completed') {
              notify(`${label} của bạn đã tạo thành công bởi AUDITION AI!`, 'success');
            } else {
              notify(
                row.error_message || `${label} tạo thất bại. Vui lòng kiểm tra lịch sử.`,
                'error',
              );
            }
          }
        )
        .subscribe();
    });

    return () => {
      disposed = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, previewId]);

  useEffect(() => {
    applyRouteFromLocation();
    const onPopState = () => {
      historyModeRef.current = 'replace';
      applyRouteFromLocation();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyRouteFromLocation]);

  useEffect(() => {
    if (isAuthRoute || isLandingRoute) return;
    const targetPath = buildPreviewPath(previewId, currentView, selectedFeature);
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull === targetPath) return;

    if (historyModeRef.current === 'push') {
      window.history.pushState({}, '', targetPath);
    } else {
      window.history.replaceState({}, '', targetPath);
    }
    historyModeRef.current = 'replace';
    trackPageView(targetPath);
  }, [currentView, isAuthRoute, isLandingRoute, previewId, selectedFeature]);

  const handleNavigate = useCallback((view: ViewId, data?: any) => {
    historyModeRef.current = 'push';
    if (view === 'tools') {
      setSelectedFeature(DEFAULT_IMAGE_FEATURE);
      setCurrentView('tool_workspace');
      return;
    }
    if (view === 'video') {
      setSelectedFeature(DEFAULT_VIDEO_FEATURE);
      setCurrentView('tool_workspace');
      return;
    }
    setCurrentView(view);
    if (view === 'payment_gateway' && data?.transaction) {
      setPendingTransaction(data.transaction);
    }
  }, []);

  const handleSelectFeature = useCallback(
    (feature: Feature) => {
      if (maintenanceMode.isActive && userRole !== 'admin') {
        notify(maintenanceMode.message || 'Hệ thống đang bảo trì.', 'warning');
        return;
      }
      if (userRole !== 'admin' && isFeatureInMaintenance(featureMaintenance, feature.id)) {
        notify(featureMaintenance.message || 'Tính năng đang bảo trì.', 'warning');
        return;
      }
      historyModeRef.current = 'push';
      setSelectedFeature(feature);
      setCurrentView('tool_workspace');
    },
    [featureMaintenance, maintenanceMode.isActive, maintenanceMode.message, notify, userRole]
  );

  const handleNavigateToFeature = useCallback(
    (featureId: string) => {
      const feature = APP_CONFIG.main_features.find((f) => f.id === featureId);
      if (feature) handleSelectFeature(feature);
    },
    [handleSelectFeature]
  );

  const navigateToLanding = useCallback(() => {
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);

  const navigateToStudioHome = useCallback(() => {
    window.history.pushState({}, '', '/home');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);

  const navigateToLogin = useCallback(
    (mode: 'login' | 'register' = 'login') => {
      const currentFull = `${window.location.pathname}${window.location.search}`;
      const next = isLandingRoute ? '/home' : currentFull;
      window.history.pushState({}, '', `/${mode}?next=${encodeURIComponent(next)}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    },
    [isLandingRoute]
  );

  const completeAuthentication = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    const next = params.get('next');
    const destination = next && next.startsWith('/') ? next : '/home';
    historyModeRef.current = 'replace';
    setIsAuthenticated(true);
    window.history.replaceState({}, '', destination);
    applyRouteFromLocation();
  }, [applyRouteFromLocation]);

  const handleLogout = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setAnalyticsUser(null);
    historyModeRef.current = 'replace';
    setIsAuthenticated(false);
    setUserRole('user');
    setCurrentView('home');
    window.history.replaceState({}, '', '/home');
    setRoutePathname('/home');
  }, []);

  return {
    lang,
    isAuthenticated,
    userRole,
    currentView,
    selectedFeature,
    subPath,
    isAuthRoute,
    isLandingRoute,
    isMobileViewport,
    pendingTransaction,
    showCheckin,
    setShowCheckin,
    maintenanceMode,
    featureMaintenance,
    systemAnnouncement,
    showSystemAnnouncement,
    setShowSystemAnnouncement,
    eventPopup,
    setEventPopup,
    handleNavigate,
    handleSelectFeature,
    handleNavigateToFeature,
    navigateToLanding,
    navigateToStudioHome,
    navigateToLogin,
    completeAuthentication,
    handleLogout,
    trackEvent,
  };
}
