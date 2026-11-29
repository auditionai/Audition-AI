import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getSupabaseSession,
  getSupabaseUser,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  supabase,
  clearSupabaseSessionCache,
} from '../../services/supabaseClient';
import {
  getActivePromotion,
  getCheckinStatus,
  getGenerationDiscountConfig,
  getGenerationGuideImages,
  getStartupSettings,
  getTutorialVideo,
  getUserProfile,
  isFeatureInMaintenance,
  logVisit,
  performCheckin,
  subscribeCheckinStatus,
  subscribeMaintenanceMode,
  updateLastActive,
  type CheckinStatusState,
  type FeatureMaintenanceConfig,
  type GenerationGuideImagesConfig,
  type SystemAnnouncementConfig,
} from '../../services/economyService';
import {
  formatConcurrencyLimit,
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  useActiveQueueProvider,
  useConcurrency,
} from '../../services/concurrencyService';
import { syncPaymentTransaction } from '../../services/serverQueueService';
import type { AppEventPopupData } from '../../components/AppNotificationPopups';
import type { CreditPackage, GenerationDiscountConfig, PromotionCampaign } from '../../types';
import type { PreviewConfirmState, PreviewToastItem, PreviewUser } from './types';

const ANNOUNCEMENT_KEY = 'auditionai:system-announcement-dismissed';
const ANNOUNCEMENT_TTL = 12 * 60 * 60 * 1000;

export function usePreviewApp() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<PreviewUser | null>(null);
  const [userRole, setUserRole] = useState<'user' | 'admin'>('user');
  const [maintenanceMode, setMaintenanceMode] = useState({ isActive: false, message: '' });
  const [featureMaintenance, setFeatureMaintenance] = useState<FeatureMaintenanceConfig>({ disabledFeatureIds: [] });
  const [systemAnnouncement, setSystemAnnouncement] = useState<SystemAnnouncementConfig | null>(null);
  const [showAnnouncement, setShowAnnouncement] = useState(false);
  const [eventPopup, setEventPopup] = useState<AppEventPopupData | null>(null);
  const [tutorialVideoUrl, setTutorialVideoUrl] = useState('');
  const [guideImages, setGuideImages] = useState<GenerationGuideImagesConfig>({
    characterUrl: '',
    sampleUrl: '',
  });
  const [activePromotion, setActivePromotion] = useState<PromotionCampaign | null>(null);
  const [generationDiscount, setGenerationDiscount] = useState<GenerationDiscountConfig | null>(null);
  const [checkinStatus, setCheckinStatus] = useState<CheckinStatusState>({
    isCheckedInToday: false,
    history: [],
  });
  const [showCheckin, setShowCheckin] = useState(false);
  const [toasts, setToasts] = useState<PreviewToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<PreviewConfirmState | null>(null);
  const notifiedJobsRef = useRef<Set<string>>(new Set());

  const activeProvider = useActiveQueueProvider();
  const { queueStats } = useConcurrency();
  const providerStats = getProviderQueueStats(queueStats, activeProvider);
  const providerLimits = getProviderConcurrencyLimits(activeProvider);

  const notify = useCallback((message: string, type: PreviewToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirm = useCallback((message: string, title = 'Xác nhận thao tác'): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ title, message, resolve });
    });
  }, []);

  const resolveConfirm = useCallback(
    (ok: boolean) => {
      if (confirmState) {
        confirmState.resolve(ok);
        setConfirmState(null);
      }
    },
    [confirmState],
  );

  const refreshProfile = useCallback(async () => {
    try {
      const profile = (await getUserProfile()) as PreviewUser | null;
      if (profile) {
        setUser(profile);
        setUserRole(profile.role === 'admin' ? 'admin' : 'user');
      }
    } catch {
      // ignore transient
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void logVisit();
    void updateLastActive();

    void getStartupSettings().then((s) => {
      if (!mounted) return;
      setMaintenanceMode(s.maintenanceMode);
      setFeatureMaintenance(s.featureMaintenance);
      setSystemAnnouncement(s.systemAnnouncement);
      if (s.systemAnnouncement?.isActive) {
        try {
          const raw = window.localStorage.getItem(ANNOUNCEMENT_KEY);
          if (!raw) {
            setShowAnnouncement(true);
          } else {
            const parsed = JSON.parse(raw) as { dismissedAt?: number; updatedAt?: string };
            const expired = !parsed.dismissedAt || Date.now() - parsed.dismissedAt >= ANNOUNCEMENT_TTL;
            if (expired || parsed.updatedAt !== (s.systemAnnouncement.updatedAt || '')) {
              setShowAnnouncement(true);
            }
          }
        } catch {
          setShowAnnouncement(true);
        }
      }
    });

    void getTutorialVideo().then((v) => mounted && setTutorialVideoUrl(v?.isActive ? v.url : ''));
    void getGenerationGuideImages().then((g) => mounted && setGuideImages(g));
    void getActivePromotion().then((p) => mounted && setActivePromotion(p));
    void getGenerationDiscountConfig().then((d) => mounted && setGenerationDiscount(d));

    const unsubMaint = subscribeMaintenanceMode(setMaintenanceMode, { fetchImmediately: false });
    const unsubCheckin = subscribeCheckinStatus((st) => mounted && setCheckinStatus(st));

    const initAuth = async () => {
      try {
        const session = await getSupabaseSession();
        if (!mounted) return;
        if (session) {
          setIsAuthenticated(true);
          await refreshProfile();
          void getCheckinStatus().then((st) => mounted && setCheckinStatus(st));
        } else {
          setIsAuthenticated(false);
          setUser(null);
          setUserRole('user');
        }
      } finally {
        if (mounted) setAuthLoading(false);
      }
    };
    void initAuth();

    const handleBalanceUpdate = () => void refreshProfile();
    window.addEventListener('balance_updated', handleBalanceUpdate);

    const params = new URLSearchParams(window.location.search);
    const statusParam = params.get('status');
    const orderCode = params.get('orderCode');
    const gateway = params.get('gateway');
    if (orderCode && statusParam === 'PAID') {
      void syncPaymentTransaction(orderCode, gateway || 'sepay').then((res) => {
        if (!mounted) return;
        if (res?.settled) {
          void refreshProfile();
          setEventPopup({
            type: 'payment_success',
            title: 'Nạp tiền thành công',
            message: 'Giao dịch đã được xác nhận và cộng Vcoin vào tài khoản.',
            actionLabel: 'Xem lịch sử',
          });
        }
      });
    }

    let authListener: { unsubscribe: () => void } | null = null;
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
        clearSupabaseSessionCache();
        if (!mounted) return;
        if (session) {
          setIsAuthenticated(true);
          void refreshProfile();
          void getCheckinStatus().then((st) => mounted && setCheckinStatus(st));
        } else {
          setIsAuthenticated(false);
          setUser(null);
          setUserRole('user');
        }
      });
      authListener = data.subscription;
    }

    return () => {
      mounted = false;
      unsubMaint();
      unsubCheckin();
      authListener?.unsubscribe();
      window.removeEventListener('balance_updated', handleBalanceUpdate);
    };
  }, [refreshProfile]);

  useEffect(() => {
    if (!supabase || !isAuthenticated || !user?.id) return;
    const channel = supabase
      .channel(`preview-terminal-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'generation_terminal_events',
          filter: `user_id=eq.${user.id}`,
        },
        (payload: any) => {
          const row = payload?.new;
          if (!row?.generation_id || notifiedJobsRef.current.has(row.generation_id)) return;
          notifiedJobsRef.current.add(row.generation_id);
          window.dispatchEvent(new CustomEvent('audition:generation-update', { detail: row }));
          window.dispatchEvent(new CustomEvent('audition:generation-terminal', { detail: row }));
          void refreshProfile();
          if (row.status === 'completed') {
            setEventPopup({
              type: 'generation_success',
              title: row.asset_type === 'video' ? 'Video AI đã hoàn tất' : 'Ảnh AI đã hoàn tất',
              message: 'Tác phẩm mới của bạn đã sẵn sàng trong Lịch sử tạo.',
              actionLabel: 'Mở Lịch sử tạo',
            });
          } else if (row.status === 'failed') {
            setEventPopup({
              type: 'generation_failed',
              title: 'Tác vụ chưa thành công',
              message: row.error_message || 'Hệ thống đã tự động hoàn Vcoin cho tác vụ này.',
              actionLabel: 'Xem chi tiết',
            });
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, user?.id, refreshProfile]);

  const dismissAnnouncement = useCallback(() => {
    setShowAnnouncement(false);
    try {
      window.localStorage.setItem(
        ANNOUNCEMENT_KEY,
        JSON.stringify({ dismissedAt: Date.now(), updatedAt: systemAnnouncement?.updatedAt || '' }),
      );
    } catch {
      // ignore
    }
  }, [systemAnnouncement?.updatedAt]);

  const handleCheckin = useCallback(async () => {
    const res = await performCheckin();
    if (res.success) {
      notify(res.message || 'Điểm danh thành công! +5 Vcoin', 'success');
      await refreshProfile();
    } else {
      notify(res.message || 'Không thể điểm danh lúc này.', 'warning');
    }
    return res;
  }, [notify, refreshProfile]);

  const logout = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    clearSupabaseSessionCache();
    setIsAuthenticated(false);
    setUser(null);
    setUserRole('user');
    notify('Đã đăng xuất tài khoản.', 'info');
  }, [notify]);

  const loginEmail = useCallback(async (email: string, password: string) => {
    const res = await signInWithEmail(email, password);
    clearSupabaseSessionCache();
    const u = await getSupabaseUser();
    if (u) {
      setIsAuthenticated(true);
      await refreshProfile();
    }
    return res;
  }, [refreshProfile]);

  const registerEmail = useCallback(async (email: string, password: string, displayName?: string) => {
    const res = await signUpWithEmail(email, password, displayName || email.split('@')[0]);
    clearSupabaseSessionCache();
    return res;
  }, []);

  const loginGoogle = useCallback(async () => {
    return signInWithGoogle();
  }, []);

  const checkFeatureDisabled = useCallback(
    (featureId: string) => userRole !== 'admin' && isFeatureInMaintenance(featureMaintenance, featureId),
    [userRole, featureMaintenance],
  );

  return {
    isAuthenticated,
    authLoading,
    user,
    userRole,
    maintenanceMode,
    featureMaintenance,
    checkFeatureDisabled,
    systemAnnouncement,
    showAnnouncement,
    dismissAnnouncement,
    eventPopup,
    setEventPopup,
    tutorialVideoUrl,
    guideImages,
    activePromotion,
    generationDiscount,
    checkinStatus,
    showCheckin,
    setShowCheckin,
    handleCheckin,
    activeProvider,
    queueStats: {
      activeImages: providerStats.myImageProcessing,
      activeVideos: providerStats.myVideoProcessing,
      queued: providerStats.myQueued,
      limits: {
        userImages: providerLimits.user.imageProcessing,
        userVideos: providerLimits.user.videoProcessing,
      },
    },
    formatConcurrencyLimit,
    toasts,
    notify,
    dismissToast,
    confirm,
    confirmState,
    resolveConfirm,
    refreshProfile,
    loginEmail,
    registerEmail,
    loginGoogle,
    logout,
  };
}

export type PreviewAppContextValue = ReturnType<typeof usePreviewApp>;
export type { CreditPackage };
