import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotification } from '../../components/NotificationSystem';
import { UserAvatar } from '../components/UserAvatar';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  useActiveQueueProvider,
  useConcurrency,
} from '../../services/concurrencyService';
import { downloadAssetToBrowser } from '../../services/downloadService';
import {
  DEFAULT_CHECKIN_STREAK_CONFIG,
  getGiftcodePromoConfig,
  getLocalTodayStr,
  getUnifiedHistory,
  getUserProfile,
  getUserStreakStatus,
  getUserTotalPaidTopupVnd,
  performCheckin,
  performStreakCheckin,
  redeemGiftcode,
  subscribeCheckinStatus,
  updateMyProfile,
  type UserStreakStatus,
} from '../../services/economyService';
import {
  deleteImageFromStorage,
  getAllImagesFromStorage,
} from '../../services/storageService';
import {
  getCurrentAuthPasswordStatus,
  setInitialPassword,
  updatePasswordWithVerification,
} from '../../services/supabaseClient';
import { GeneratedImage, HistoryItem, UserProfile, ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { Preview10Select } from '../components/Select';
import { formatFriendlyModelName, Preview10ResultDetailModal } from '../components/ResultDetailModal';
import { Preview10ResilientMedia } from '../components/StudioWidgets';
import { AccountReferralTab, AccountTopupTab } from '../components/AccountRewardsTabs';
import {
  consumeAccountTabIntent,
  fetchRewardsSummary,
  type RewardsSummaryResponse,
} from '../../services/rewardsService';

interface Preview10AccountProps {
  onLogout: () => void;
  onNavigate: (view: ViewId) => void;
  isAdmin?: boolean;
}

const CHECKIN_MILESTONES = [
  { days: 7, label: '7 ngày', reward: '+35 Vcoin' },
  { days: 14, label: '14 ngày', reward: '+70 Vcoin' },
  { days: 30, label: '30 ngày', reward: '+150 Vcoin' },
  { days: 60, label: '60 ngày', reward: '+300 Vcoin' },
  { days: 90, label: '90 ngày', reward: '+450 Vcoin' },
  { days: 180, label: '180 ngày', reward: '+900 Vcoin' },
];

const PAGE_SIZE = 8;

const formatShortDateTime = (ts?: number | string | null) => {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
};

const formatFriendlyTxTitle = (text: string) => {
  const lower = text.trim().toLowerCase();
  if (lower.includes('single 3d')) return 'Tạo ảnh đơn (1 nhân vật)';
  if (lower.includes('couple')) return 'Tạo ảnh đôi (2 nhân vật)';
  const groupMatch = lower.match(/group\s*(\d+)/);
  if (groupMatch) return `Tạo ảnh nhóm (${groupMatch[1]} nhân vật)`;
  if (lower.includes('remove_bg') || lower.includes('remove bg')) return 'Tách nền AI';
  if (lower.includes('sharpen') || lower.includes('upscale')) return 'Làm nét & nâng cấp ảnh';
  if (lower.includes('motion')) return 'Tạo video Motion Control';
  if (lower.includes('video')) return 'Tạo Video AI';
  if (lower.includes('edit')) return 'Chỉnh sửa ảnh AI';
  if (lower.startsWith('refund:')) {
    return `Hoàn Vcoin · ${text.slice(7).trim()}`;
  }
  return text;
};

const getTxBadgeMeta = (tx: { vcoinChange: number; type?: string }) => {
  if (tx.vcoinChange < 0) {
    return {
      label: 'Trừ Vcoin',
      arrow: '↗',
      cls: 'bg-rose-500/15 text-rose-500 border border-rose-500/25',
    };
  }
  if (tx.type === 'refund') {
    return {
      label: 'Hoàn Vcoin',
      arrow: '↙',
      cls: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/25',
    };
  }
  if (tx.type === 'topup') {
    return {
      label: 'Nạp Vcoin',
      arrow: '↙',
      cls: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/25',
    };
  }
  return {
    label: 'Cộng Vcoin',
    arrow: '↙',
    cls: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/25',
  };
};

export const Preview10Account: React.FC<Preview10AccountProps> = ({
  onLogout,
  onNavigate,
  isAdmin,
}) => {
  const { notify, confirm } = useNotification();
  const [activeTab, setActiveTab] = useState<'overview' | 'topup_history' | 'referral' | 'settings'>(() =>
    consumeAccountTabIntent() || 'overview'
  );
  const [rewardsSummary, setRewardsSummary] = useState<RewardsSummaryResponse | null>(null);
  const [rewardsLoading, setRewardsLoading] = useState(false);

  const loadRewardsSummary = useCallback(async () => {
    setRewardsLoading(true);
    try {
      const data = await fetchRewardsSummary();
      setRewardsSummary(data);
    } catch {
      // ignore transient rewards fetch error
    } finally {
      setRewardsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRewardsSummary();
    const onBalance = () => {
      void loadRewardsSummary();
      void getUserProfile({ force: true })
        .then((p) => {
          if (p) setUserProfile(p);
        })
        .catch(() => {});
    };
    window.addEventListener('balance_updated', onBalance);
    return () => window.removeEventListener('balance_updated', onBalance);
  }, [loadRewardsSummary]);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Checkin state
  const [checkedInToday, setCheckedInToday] = useState(false);
  const [checkinHistory, setCheckinHistory] = useState<string[]>([]);
  const [claimingCheckin, setClaimingCheckin] = useState(false);
  const [streakStatus, setStreakStatus] = useState<UserStreakStatus>({
    config: DEFAULT_CHECKIN_STREAK_CONFIG,
    checkedDailyToday: false,
    todayImages: 0,
    todayVideos: 0,
    todaySpentVcoin: 0,
    streakDays: 0,
    checkedStreakToday: false,
    claimedMilestones: [],
  });
  const [claimingStreak, setClaimingStreak] = useState(false);

  // Concurrency / Queue stats
  const activeProvider = useActiveQueueProvider();
  const { queueStats: rawQueueStats } = useConcurrency();
  const limits = getProviderConcurrencyLimits(activeProvider);
  const queueStats = getProviderQueueStats(rawQueueStats, activeProvider);

  // History & Transactions
  const [generatedItems, setGeneratedItems] = useState<GeneratedImage[]>([]);
  const [txItems, setTxItems] = useState<HistoryItem[]>([]);
  const [totalPaidTopupVnd, setTotalPaidTopupVnd] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Table Filters
  const [tableTab, setTableTab] = useState<'creations' | 'transactions'>('creations');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'failed' | 'processing'>('all');
  const [txDirectionFilter, setTxDirectionFilter] = useState<'all' | 'debit' | 'credit'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [costFilter, setCostFilter] = useState<'all' | 'free' | 'low' | 'medium' | 'high'>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [selectedCreationIds, setSelectedCreationIds] = useState<string[]>([]);
  const [detailCreation, setDetailCreation] = useState<GeneratedImage | null>(null);

  // Settings / Profile edit state
  const [formName, setFormName] = useState('');
  const [formAvatar, setFormAvatar] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Giftcode state
  const [giftcode, setGiftcode] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [promoConfig, setPromoConfig] = useState({ text: '', isActive: false });

  // Password state
  const [hasPassword, setHasPassword] = useState(true);
  const [isGoogleUser, setIsGoogleUser] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const loadHistoryData = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const [imgs, unified, paidVnd] = await Promise.all([
        getAllImagesFromStorage().catch(() => [] as GeneratedImage[]),
        getUnifiedHistory().catch(() => [] as HistoryItem[]),
        getUserTotalPaidTopupVnd().catch(() => 0),
      ]);
      setGeneratedItems(Array.isArray(imgs) ? imgs : []);
      setTxItems(Array.isArray(unified) ? unified : []);
      setTotalPaidTopupVnd(Number(paidVnd || 0));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadUser = async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        const profile = await getUserProfile({ force: true });
        if (!mounted) return;
        if (!profile) {
          setLoadError('Không tìm thấy hồ sơ tài khoản.');
          return;
        }
        setUserProfile(profile);
        setFormName(profile.username || '');
        setFormAvatar(profile.avatar || '');

        const [promo, authPasswordStatus] = await Promise.all([
          getGiftcodePromoConfig().catch(() => null),
          getCurrentAuthPasswordStatus().catch(() => ({ hasPassword: true, isGoogleUser: false })),
        ]);
        if (mounted && promo) setPromoConfig(promo);
        if (mounted) {
          setHasPassword(authPasswordStatus.hasPassword);
          setIsGoogleUser(authPasswordStatus.isGoogleUser);
        }
      } catch (error: any) {
        if (!mounted) return;
        setLoadError(error?.message || 'Không thể tải hồ sơ tài khoản.');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    void loadUser();
    void loadHistoryData();
    void getUserStreakStatus().then((st) => {
      if (mounted) setStreakStatus(st);
    });

    const unsubCheckin = subscribeCheckinStatus(
      (status) => {
        if (!mounted) return;
        setCheckedInToday(status.isCheckedInToday);
        setCheckinHistory(status.history || []);
      },
      { force: true }
    );

    window.addEventListener('audition:generation-terminal', loadHistoryData);

    return () => {
      mounted = false;
      unsubCheckin();
      window.removeEventListener('audition:generation-terminal', loadHistoryData);
    };
  }, [loadHistoryData]);

  // 7-Day Usage Chart Data
  const last7DaysChart = useMemo(() => {
    const days: Array<{ label: string; key: string; spent: number }> = [];
    const weekdayMap = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({ label: weekdayMap[d.getDay()], key, spent: 0 });
    }

    for (const item of generatedItems) {
      const d = new Date(item.timestamp);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const slot = days.find((x) => x.key === key);
      if (slot && item.status !== 'failed') {
        slot.spent += Number(item.cost || 0);
      }
    }

    const totalSpent = days.reduce((acc, d) => acc + d.spent, 0);
    const maxSpent = Math.max(1, ...days.map((d) => d.spent));
    const points = days.map((d, idx) => {
      const x = (idx / 6) * 280;
      const y = 36 - (d.spent / maxSpent) * 28;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const linePath = `M ${points.join(' L ')}`;
    const areaPath = `M 0,38 L ${points.join(' L ')} L 280,38 Z`;

    return { days, totalSpent, linePath, areaPath };
  }, [generatedItems]);

  const totalTopupVnd = totalPaidTopupVnd;

  const uniqueModels = useMemo(() => {
    const set = new Set<string>();
    for (const item of generatedItems) {
      if (item.engine) set.add(item.engine);
    }
    return Array.from(set);
  }, [generatedItems]);

  const creationById = useMemo(() => {
    const map = new Map<string, GeneratedImage>();
    for (const item of generatedItems) {
      map.set(item.id, item);
    }
    return map;
  }, [generatedItems]);

  const filteredCreations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = generatedItems.filter((item) => {
      if (statusFilter === 'completed' && item.status !== 'completed') return false;
      if (statusFilter === 'failed' && item.status !== 'failed') return false;
      if (statusFilter === 'processing' && item.status !== 'processing' && item.status !== 'queued') return false;
      if (typeFilter !== 'all') {
        const isVideo = item.assetType === 'video';
        if (typeFilter === 'video' && !isVideo) return false;
        if (typeFilter === 'image' && isVideo) return false;
      }
      if (modelFilter !== 'all' && item.engine !== modelFilter) return false;
      if (costFilter !== 'all') {
        const c = Number(item.cost || 0);
        if (costFilter === 'free' && c !== 0) return false;
        if (costFilter === 'low' && (c < 1 || c > 10)) return false;
        if (costFilter === 'medium' && (c < 11 || c > 30)) return false;
        if (costFilter === 'high' && c <= 30) return false;
      }
      if (q) {
        const matchPrompt = (item.prompt || '').toLowerCase().includes(q);
        const matchId = (item.id || '').toLowerCase().includes(q);
        if (!matchPrompt && !matchId) return false;
      }
      return true;
    });

    list.sort((a, b) =>
      sortOrder === 'newest' ? (b.timestamp || 0) - (a.timestamp || 0) : (a.timestamp || 0) - (b.timestamp || 0)
    );
    return list;
  }, [generatedItems, statusFilter, typeFilter, modelFilter, costFilter, searchQuery, sortOrder]);

  const transactionsWithBalance = useMemo(() => {
    const validTxs = txItems
      .filter((tx) => tx.type !== 'pending_topup' && tx.status === 'success' && Number(tx.vcoinChange || 0) !== 0)
      .slice()
      .sort((a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0));

    let running = Number(userProfile?.vcoin_balance ?? 0);
    return validTxs.map((tx) => {
      const balanceAfter = typeof tx.balanceAfter === 'number' ? tx.balanceAfter : running;
      running -= Number(tx.vcoinChange || 0);
      return { ...tx, computedBalanceAfter: balanceAfter };
    });
  }, [txItems, userProfile?.vcoin_balance]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = transactionsWithBalance.filter((tx) => {
      if (txDirectionFilter === 'debit' && tx.vcoinChange >= 0) return false;
      if (txDirectionFilter === 'credit' && tx.vcoinChange <= 0) return false;
      if (q) {
        const matchDesc = (tx.description || '').toLowerCase().includes(q);
        const matchId = (tx.id || '').toLowerCase().includes(q);
        const matchRef = (tx.referenceId || '').toLowerCase().includes(q);
        if (!matchDesc && !matchId && !matchRef) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
    return list;
  }, [transactionsWithBalance, txDirectionFilter, searchQuery, sortOrder]);

  const totalItems = tableTab === 'creations' ? filteredCreations.length : filteredTransactions.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCreations = filteredCreations.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pagedTransactions = filteredTransactions.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
    setSelectedCreationIds([]);
  }, [tableTab, statusFilter, txDirectionFilter, typeFilter, modelFilter, costFilter, searchQuery, sortOrder]);

  useEffect(() => {
    setSelectedCreationIds([]);
  }, [safePage]);

  const handleDeleteCreation = (item: GeneratedImage) => {
    confirm({
      title: 'Xóa lịch sử tạo',
      message: 'Bạn có chắc muốn xóa mục này khỏi lịch sử tạo không?',
      confirmText: 'Xóa ngay',
      isDanger: true,
      onConfirm: async () => {
        try {
          await deleteImageFromStorage(item.id);
          setGeneratedItems((prev) => prev.filter((x) => x.id !== item.id));
          setSelectedCreationIds((prev) => prev.filter((id) => id !== item.id));
          notify('Đã xóa mục khỏi lịch sử tạo.', 'success');
        } catch {
          notify('Không thể xóa mục này lúc này.', 'error');
        }
      },
    });
  };

  const handleBulkDeletePage = () => {
    if (tableTab !== 'creations') return;
    const targets =
      selectedCreationIds.length > 0
        ? pagedCreations.filter((i) => selectedCreationIds.includes(i.id))
        : pagedCreations;
    if (targets.length === 0) return;
    confirm({
      title: selectedCreationIds.length > 0 ? 'Xóa mục đã chọn' : 'Xóa trang hiện tại',
      message:
        selectedCreationIds.length > 0
          ? `Bạn muốn xóa ${targets.length} mục đã chọn?`
          : `Bạn muốn xóa ${targets.length} mục đang hiển thị ở trang ${safePage}?`,
      confirmText: 'Xóa tất cả',
      isDanger: true,
      onConfirm: async () => {
        try {
          await Promise.all(targets.map((item) => deleteImageFromStorage(item.id).catch(() => {})));
          const deletedIds = new Set(targets.map((i) => i.id));
          setGeneratedItems((prev) => prev.filter((x) => !deletedIds.has(x.id)));
          setSelectedCreationIds([]);
          notify(`Đã xóa ${targets.length} mục.`, 'success');
        } catch {
          notify('Có lỗi xảy ra khi xóa hàng loạt.', 'error');
        }
      },
    });
  };

  const handleQuickCheckin = async () => {
    if (checkedInToday || claimingCheckin) return;
    setClaimingCheckin(true);
    try {
      const res = await performCheckin();
      if (res.success) {
        const todayStr = getLocalTodayStr();
        setCheckedInToday(true);
        setCheckinHistory((prev) => (prev.includes(todayStr) ? prev : [...prev, todayStr]));
        const updated = await getUserProfile({ force: true });
        if (updated) setUserProfile(updated);
        window.dispatchEvent(new Event('balance_updated'));
        notify(`Điểm danh thành công! +${res.reward} Vcoin`, 'success');
      } else {
        notify(res.message || 'Không thể điểm danh lúc này.', 'error');
      }
    } catch {
      notify('Lỗi hệ thống khi điểm danh.', 'error');
    } finally {
      setClaimingCheckin(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!userProfile || isSavingProfile) return;
    setIsSavingProfile(true);
    const updatedProfile = {
      ...userProfile,
      username: formName.trim() || userProfile.username,
      avatar: formAvatar.trim(),
    };
    try {
      await updateMyProfile(updatedProfile);
      setUserProfile(updatedProfile);
      window.dispatchEvent(new Event('balance_updated'));
      notify('Đã cập nhật thông tin tài khoản!', 'success');
    } catch {
      notify('Không thể cập nhật thông tin lúc này.', 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (hasPassword && !currentPassword) {
      notify('Vui lòng nhập mật khẩu hiện tại.', 'warning');
      return;
    }
    if (!newPassword || !confirmNewPassword) {
      notify('Vui lòng nhập đầy đủ mật khẩu mới và xác nhận mật khẩu.', 'warning');
      return;
    }
    if (newPassword.length < 6) {
      notify('Mật khẩu mới phải có ít nhất 6 ký tự.', 'warning');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      notify('Xác nhận mật khẩu mới không khớp.', 'warning');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const { error } = hasPassword
        ? await updatePasswordWithVerification(userProfile?.email || '', currentPassword, newPassword)
        : await setInitialPassword(newPassword);
      if (error) throw error;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      if (!hasPassword) {
        setHasPassword(true);
        notify('Đã thiết lập mật khẩu thành công! Từ giờ bạn có thể dùng mật khẩu này để đăng nhập hoặc đổi mật khẩu.', 'success');
      } else {
        notify('Đã cập nhật mật khẩu thành công!', 'success');
      }
    } catch (error: any) {
      notify(error?.message || 'Không thể cập nhật mật khẩu.', 'error');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleRedeemCode = async () => {
    const trimmed = giftcode.trim();
    if (!trimmed || isRedeeming) return;
    setIsRedeeming(true);
    try {
      const result = await redeemGiftcode(trimmed);
      if (result.success) {
        notify(`Thành công! Bạn nhận được +${result.reward} Vcoin.`, 'success');
        setGiftcode('');
        const updated = await getUserProfile({ force: true });
        if (updated) setUserProfile(updated);
        window.dispatchEvent(new Event('balance_updated'));
      } else {
        notify(result.message || 'Mã Giftcode không hợp lệ hoặc đã hết lượt.', 'error');
      }
    } catch {
      notify('Không thể kiểm tra Giftcode lúc này.', 'error');
    } finally {
      setIsRedeeming(false);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto p-6 flex items-center justify-center min-h-[360px]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#0ea5ad]/25 border-t-[#0ea5ad]" />
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="w-full max-w-xl mx-auto p-6 mt-8 tst-card rounded-3xl text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center mx-auto">
          <PvIcon name="lock" previewId="preview10" size={22} />
        </div>
        <div>
          <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
            Không thể tải thông tin tài khoản
          </h2>
          <p className="text-xs text-[var(--pv-muted)] mt-1">
            {loadError || 'Vui lòng đăng xuất rồi đăng nhập lại.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
        >
          Đăng xuất
        </button>
      </div>
    );
  }

  const displayName = userProfile.username || 'Thành viên';
  const initialLetter = displayName.slice(0, 1).toUpperCase();
  const totalCheckinDays = checkinHistory.length;
  const imgLimit = limits.user.imageProcessing;
  const vidLimit = limits.user.videoProcessing;
  const imgLimitLabel = Number.isFinite(imgLimit) ? String(imgLimit) : '∞';
  const vidLimitLabel = Number.isFinite(vidLimit) ? String(vidLimit) : '∞';
  const totalRunningJobs = queueStats.myImageProcessing + queueStats.myVideoProcessing;

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* 1. Greeting Header & Underline Tabs (matching tramsangtao.com/account) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="pv-display text-2xl sm:text-[28px] font-extrabold text-[var(--pv-text)] tracking-tight">
            Xin chào, {displayName}
          </h1>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="h-9 px-3.5 rounded-xl tst-selected-soft text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PvIcon name="shield" previewId="preview10" size={14} />
                <span>Admin Panel</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="h-9 px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <PvIcon name="logout" previewId="preview10" size={14} />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-6 border-b border-[var(--pv-border)] overflow-x-auto">
          {[
            { id: 'overview' as const, label: 'Tổng quan' },
            { id: 'topup_history' as const, label: 'Nạp tiền' },
            { id: 'referral' as const, label: 'Giới thiệu' },
            { id: 'settings' as const, label: 'Cài đặt' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-sm font-bold whitespace-nowrap border-b-2 transition cursor-pointer ${
                  active
                    ? 'border-[#22d3ee] text-[var(--pv-text)]'
                    : 'border-transparent text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Tab: Tổng quan */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Row 1: 2-Column Account & Vcoin Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left Card: User Identity */}
            <section className="tst-card rounded-2xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <UserAvatar
                  src={formAvatar || userProfile.avatar}
                  name={displayName}
                  email={userProfile.email}
                  className="w-14 h-14 rounded-2xl object-cover border border-[var(--pv-border)] shrink-0"
                  fallbackClassName="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2dd4bf] to-[#22d3ee] text-[#04212a] flex items-center justify-center text-xl font-extrabold pv-display shrink-0 shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]"
                />

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-extrabold text-[var(--pv-text)] truncate">
                      {displayName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border ${
                        isAdmin
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-500'
                          : 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]'
                      }`}
                    >
                      {isAdmin ? 'ADMIN' : 'MEMBER'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--pv-muted)] truncate">
                    {userProfile.email || 'Chưa cập nhật email'}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--pv-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--pv-text)]">
                    <PvIcon name="gift" previewId="preview10" size={14} className="text-[#0ea5ad]" />
                    <span>Đổi mã Giftcode nhận Vcoin</span>
                  </div>
                </div>

                {promoConfig.isActive && promoConfig.text && (
                  <div className="rounded-xl px-3 py-2 tst-selected-soft text-[11.5px] font-bold flex items-center gap-2">
                    <PvIcon name="gift" previewId="preview10" size={14} />
                    <span>{promoConfig.text}</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={giftcode}
                    onChange={(e) => setGiftcode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && giftcode.trim() && !isRedeeming) {
                        void handleRedeemCode();
                      }
                    }}
                    placeholder="Nhập mã Giftcode..."
                    className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-xs sm:text-[13px] font-bold pv-mono uppercase text-[var(--pv-text)] placeholder:normal-case placeholder:font-medium placeholder:text-[var(--pv-dim)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRedeemCode()}
                    disabled={isRedeeming || !giftcode.trim()}
                    className="tst-btn-teal h-11 px-4 rounded-xl text-xs font-extrabold transition cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                  >
                    {isRedeeming ? 'Đang kiểm tra...' : 'Nhận Vcoin'}
                  </button>
                </div>
              </div>
            </section>

            {/* Right Card: Vcoin Khả Dụng + 7-Day Sparkline */}
            <section className="tst-card rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                    VCOIN KHẢ DỤNG
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-extrabold pv-mono text-[var(--pv-text)]">
                      {Number(userProfile.vcoin_balance || 0).toLocaleString('vi-VN')}
                    </span>
                    <span className="text-xs font-semibold text-[var(--pv-muted)]">Vcoin</span>
                  </div>
                  <div className="text-[11px] text-[var(--pv-muted)]">
                    Tổng đã nạp:{' '}
                    <strong className="pv-mono text-[var(--pv-text)]">
                      {totalTopupVnd.toLocaleString('vi-VN')}đ
                    </strong>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('topup')}
                    className="tst-btn-cyan h-9 px-4 text-xs font-extrabold inline-flex items-center gap-1 shadow-sm cursor-pointer"
                  >
                    <span>+ Nạp Vcoin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTableTab('transactions');
                      document.getElementById('pv10-account-history')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="text-[11px] font-semibold text-[var(--pv-muted)] hover:text-[#22d3ee] cursor-pointer"
                  >
                    Lịch sử giao dịch
                  </button>
                </div>
              </div>

              {/* 7-day usage area sparkline */}
              <div className="space-y-1.5 pt-2 border-t border-[var(--pv-border)]">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--pv-muted)]">
                  <span>Sử dụng 7 ngày qua</span>
                  <span className="pv-mono text-rose-400">-{last7DaysChart.totalSpent.toLocaleString('vi-VN')} Vcoin</span>
                </div>
                <svg viewBox="0 0 280 40" className="w-full h-9 overflow-visible" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="pv10-acc-spark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={last7DaysChart.areaPath} fill="url(#pv10-acc-spark)" />
                  <path d={last7DaysChart.linePath} fill="none" stroke="#22d3ee" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--pv-muted)]">
                  {last7DaysChart.days.map((d) => (
                    <span key={d.key}>{d.label}</span>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Row 2: Điểm danh hằng ngày + Nhiệm vụ tích lũy (kết hợp Audition AI & Tramsangtao) */}
          <section className="tst-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <PvIcon name="gift" previewId="preview10" size={16} className="text-[#076f77]" />
                  <h2 className="text-sm font-extrabold text-[var(--pv-text)]">Điểm danh hằng ngày &amp; Tích lũy</h2>
                </div>
                <p className="text-xs text-[var(--pv-muted)]">
                  Điểm danh hằng ngày nhận ngay <strong>+{streakStatus.config.dailyCheckinVcoin} Vcoin</strong>. Hoàn thành nhiệm vụ mỗi ngày để tích lũy chuỗi ngày liên tiếp nhận thưởng mốc lớn!
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="px-3 py-1.5 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[11px] font-bold text-[var(--pv-muted)]">
                  {streakStatus.streakDays} ngày liên tiếp
                </span>
                <button
                  type="button"
                  onClick={() => void handleQuickCheckin()}
                  disabled={checkedInToday || claimingCheckin}
                  className={`h-9 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
                    checkedInToday
                      ? 'border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] cursor-not-allowed'
                      : 'tst-btn-teal shadow-sm cursor-pointer'
                  }`}
                >
                  <PvIcon name={checkedInToday ? 'check' : 'gift'} previewId="preview10" size={14} />
                  <span>
                    {claimingCheckin
                      ? 'Đang nhận...'
                      : checkedInToday
                        ? 'Đã điểm danh ngày'
                        : `Điểm danh (+${streakStatus.config.dailyCheckinVcoin} VC)`}
                  </span>
                </button>
              </div>
            </div>

            {streakStatus.config.streakEnabled && (() => {
              const dailyDone = streakStatus.checkedDailyToday || checkedInToday;
              const imgDone = streakStatus.todayImages >= streakStatus.config.requiredImagesPerDay;
              const vidDone = streakStatus.todayVideos >= streakStatus.config.requiredVideosPerDay;
              const spendDone = streakStatus.todaySpentVcoin >= streakStatus.config.requiredVcoinSpentPerDay;
              const completedMissions = (dailyDone ? 1 : 0) + (imgDone ? 1 : 0) + (vidDone ? 1 : 0) + (spendDone ? 1 : 0);
              const canClaimStreak = completedMissions >= 3 && !streakStatus.checkedStreakToday;
              return (
              <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[var(--pv-text)]">
                    Nhiệm vụ tích lũy hôm nay: Hoàn thành tối thiểu 3/4 nhiệm vụ ({completedMissions}/4 — bỏ lỡ 1 ngày chuỗi quay lại từ đầu)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border ${
                        dailyDone
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                      }`}
                    >
                      <PvIcon name="gift" previewId="preview10" size={12} />
                      <span>
                        {dailyDone ? '1/1' : '0/1'} điểm danh
                      </span>
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border ${
                        imgDone
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                      }`}
                    >
                      <PvIcon name="image" previewId="preview10" size={12} />
                      <span>
                        {streakStatus.todayImages}/{streakStatus.config.requiredImagesPerDay} ảnh
                      </span>
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border ${
                        vidDone
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                      }`}
                    >
                      <PvIcon name="video" previewId="preview10" size={12} />
                      <span>
                        {streakStatus.todayVideos}/{streakStatus.config.requiredVideosPerDay} video
                      </span>
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border ${
                        spendDone
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                      }`}
                    >
                      <PvIcon name="award" previewId="preview10" size={12} />
                      <span>
                        {streakStatus.todaySpentVcoin.toLocaleString('vi-VN')}/{streakStatus.config.requiredVcoinSpentPerDay.toLocaleString('vi-VN')} Vcoin
                      </span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={claimingStreak || !canClaimStreak}
                  onClick={async () => {
                    setClaimingStreak(true);
                    try {
                      const res = await performStreakCheckin();
                      if (res.success) {
                        notify(res.message || 'Điểm danh tích lũy thành công!', 'success');
                        const next = await getUserStreakStatus();
                        setStreakStatus(next);
                      } else {
                        notify(res.message || 'Chưa đủ điều kiện nhiệm vụ hôm nay.', 'warning');
                      }
                    } finally {
                      setClaimingStreak(false);
                    }
                  }}
                  className={`h-9 px-4 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 transition w-full sm:w-auto ${
                    streakStatus.checkedStreakToday
                      ? 'rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 cursor-default'
                      : canClaimStreak
                        ? 'tst-btn-teal shadow-sm cursor-pointer'
                        : 'rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-muted)] opacity-75 cursor-not-allowed'
                  }`}
                >
                  <PvIcon name={streakStatus.checkedStreakToday ? 'check' : 'award'} previewId="preview10" size={14} />
                  <span>
                    {claimingStreak
                      ? 'Đang xử lý...'
                      : streakStatus.checkedStreakToday
                        ? 'Đã tích lũy hôm nay'
                        : 'Điểm danh tích lũy'}
                  </span>
                </button>
              </div>
              );
            })()}

            <div className="relative pt-2">
              <div className="hidden sm:block absolute left-10 right-10 top-[26px] h-px bg-[var(--pv-border)]" />
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3 relative">
                {streakStatus.config.milestones.map((m) => {
                  const unlocked = streakStatus.streakDays >= m.days || streakStatus.claimedMilestones.includes(m.days);
                  return (
                    <div key={m.days} className="flex flex-col items-center gap-1.5 text-center rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/50 p-2 sm:bg-transparent sm:border-0 sm:p-0">
                      <div
                        className={`w-10 h-10 rounded-full border flex items-center justify-center transition ${
                          unlocked
                            ? 'bg-[#22d3ee] border-[#22d3ee] text-[#04212a]'
                            : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                        }`}
                      >
                        <PvIcon name={unlocked ? 'check' : 'lock'} previewId="preview10" size={14} />
                      </div>
                      <span className="text-[11px] font-semibold text-[var(--pv-muted)]">{m.days} ngày</span>
                      <span className="px-2.5 py-0.5 rounded-full tst-selected-soft text-[11px] font-extrabold pv-mono">
                        +{m.rewardVcoin} Vcoin
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Row 3: Quản lý luồng (matching tramsangtao.com/account) */}
          <section className="tst-card rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--pv-text)]">Quản lý luồng</h2>
                <p className="text-xs text-[var(--pv-muted)] mt-0.5">
                  Số tác vụ được chạy song song trên hệ thống Audition AI
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#0ea5ad]/30 bg-[#0ea5ad]/10 text-[11px] font-bold text-[#22d3ee]">
                  <span className={`w-1.5 h-1.5 rounded-full ${totalRunningJobs > 0 ? 'bg-[#22d3ee] animate-ping' : 'bg-[#22d3ee]'}`} />
                  <span>{totalRunningJobs > 0 ? `Đang chạy ${totalRunningJobs} luồng` : 'Không có luồng nào đang chạy'}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  title: 'Tạo ảnh',
                  icon: 'image' as const,
                  active: queueStats.myImageProcessing,
                  limitNum: Number.isFinite(imgLimit) ? imgLimit : 4,
                  limitLabel: imgLimitLabel,
                },
                {
                  title: 'Tạo video',
                  icon: 'video' as const,
                  active: queueStats.myVideoProcessing,
                  limitNum: Number.isFinite(vidLimit) ? vidLimit : 4,
                  limitLabel: vidLimitLabel,
                },
              ].map((slot) => (
                <div
                  key={slot.title}
                  className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg tst-selected-soft flex items-center justify-center">
                        <PvIcon name={slot.icon} previewId="preview10" size={14} />
                      </span>
                      <span className="text-xs font-bold text-[var(--pv-text)]">{slot.title}</span>
                    </div>
                    <span className="text-xs font-extrabold pv-mono text-[var(--pv-text)]">
                      {slot.active}/{slot.limitLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 rounded-full ${
                          i < slot.active ? 'bg-[#22d3ee]' : 'bg-[var(--pv-border)]'
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-[11px] text-[var(--pv-muted)]">
                    {slot.active > 0
                      ? `Đang xử lý ${slot.active} tác vụ, còn ${Math.max(0, slot.limitNum - slot.active)} luồng rảnh.`
                      : `Tất cả luồng đang rảnh, sẵn sàng nhận ${slot.limitLabel} tác vụ.`}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Row 4: Lịch sử tạo & Giao dịch Vcoin Table (matching tramsangtao.com/account) */}
          <section id="pv10-account-history" data-tour-id="desktop.settings.history" className="tst-card rounded-2xl p-5 sm:p-6 space-y-4">
            {/* Top Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] w-fit">
                <button
                  type="button"
                  onClick={() => setTableTab('creations')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    tableTab === 'creations'
                      ? 'bg-[var(--pv-surface)] text-[var(--pv-text)] shadow-sm'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  Lịch sử tạo
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('transactions')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    tableTab === 'transactions'
                      ? 'bg-[var(--pv-surface)] text-[var(--pv-text)] shadow-sm'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  Giao dịch Vcoin
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mr-1">
                  LỌC THEO:
                </span>

                {tableTab === 'creations' ? (
                  <>
                    {[
                      { id: 'all' as const, label: 'Tất cả' },
                      { id: 'completed' as const, label: 'Hoàn thành' },
                      { id: 'failed' as const, label: 'Thất bại' },
                      { id: 'processing' as const, label: 'Đang chạy' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          statusFilter === f.id
                            ? 'tst-selected-soft text-[#076f77]'
                            : 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}

                    {pagedCreations.length > 0 && (
                      <>
                        <span className="h-4 w-px bg-[var(--pv-border)] mx-0.5 hidden sm:inline-block" />
                        <button
                          type="button"
                          onClick={handleBulkDeletePage}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                          <span>
                            {selectedCreationIds.length > 0
                              ? `Xóa đã chọn (${selectedCreationIds.length})`
                              : 'Xóa trang này'}
                          </span>
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  [
                    { id: 'all' as const, label: 'Tất cả', prefix: '' },
                    { id: 'debit' as const, label: 'Vcoin trừ', prefix: '↗' },
                    { id: 'credit' as const, label: 'Vcoin cộng', prefix: '↙' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTxDirectionFilter(f.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition inline-flex items-center gap-1.5 cursor-pointer ${
                        txDirectionFilter === f.id
                          ? 'tst-selected-soft text-[#076f77]'
                          : 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                      }`}
                    >
                      {f.prefix && (
                        <span className={f.id === 'debit' ? 'text-rose-500' : 'text-emerald-500'}>{f.prefix}</span>
                      )}
                      <span>{f.label}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Search & Dropdown Filters */}
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative w-full md:flex-1 md:min-w-[200px]">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--pv-muted)] pointer-events-none"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tableTab === 'creations' ? 'Tìm mã job hoặc prompt' : 'Tìm mã job hoặc mô tả...'}
                  className="w-full h-9 pl-9 pr-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-xs text-[var(--pv-text)] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                {tableTab === 'creations' && (
                  <>
                    <Preview10Select
                      value={typeFilter}
                      onChange={(val) => setTypeFilter(val as any)}
                      className="w-full sm:w-auto sm:min-w-[115px]"
                      options={[
                        { value: 'all', label: 'Mọi loại' },
                        { value: 'image', label: 'Ảnh' },
                        { value: 'video', label: 'Video' },
                      ]}
                    />

                    <Preview10Select
                      value={modelFilter}
                      onChange={setModelFilter}
                      className="w-full sm:w-auto sm:min-w-[140px]"
                      options={[
                        { value: 'all', label: 'Mọi model' },
                        ...uniqueModels.map((m) => ({ value: m, label: formatFriendlyModelName(m) })),
                      ]}
                    />

                    <Preview10Select
                      value={costFilter}
                      onChange={(val) => setCostFilter(val as any)}
                      className="w-full sm:w-auto sm:min-w-[125px]"
                      options={[
                        { value: 'all', label: 'Mọi chi phí' },
                        { value: 'free', label: '0 Vcoin' },
                        { value: 'low', label: '1 - 10 Vcoin' },
                        { value: 'medium', label: '11 - 30 Vcoin' },
                        { value: 'high', label: '> 30 Vcoin' },
                      ]}
                    />
                  </>
                )}

                <Preview10Select
                  value={sortOrder}
                  onChange={(val) => setSortOrder(val as any)}
                  className="w-full sm:w-auto sm:min-w-[115px]"
                  options={[
                    { value: 'newest', label: 'Mới nhất' },
                    { value: 'oldest', label: 'Cũ nhất' },
                  ]}
                />
              </div>
            </div>

            {/* Table (Desktop) & Card List (Mobile) */}
            <div className="rounded-xl border border-[var(--pv-border)] overflow-hidden">
              {historyLoading ? (
                <div className="py-12 flex items-center justify-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#0ea5ad]/25 border-t-[#0ea5ad]" />
                </div>
              ) : tableTab === 'creations' ? (
                pagedCreations.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--pv-muted)]">
                    Chưa có lịch sử tạo nào phù hợp với bộ lọc.
                  </div>
                ) : (
                  <>
                  <div className="md:hidden divide-y divide-[var(--pv-border)]">
                    {pagedCreations.map((item) => {
                      const isVideo = item.assetType === 'video';
                      const isSelected = selectedCreationIds.includes(item.id);
                      return (
                        <div key={item.id} className="p-3 space-y-2.5 bg-[var(--pv-surface)]">
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              aria-label="Chọn mục"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedCreationIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
                                } else {
                                  setSelectedCreationIds((prev) => prev.filter((id) => id !== item.id));
                                }
                              }}
                              className="w-4 h-4 mt-1 rounded accent-[#0ea5ad] cursor-pointer shrink-0"
                            />
                            <div
                              className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer"
                              onClick={() => setDetailCreation(item)}
                            >
                              {item.url ? (
                                <Preview10ResilientMedia
                                  url={item.url}
                                  isVideo={isVideo}
                                  timestamp={item.timestamp}
                                  alt="Asset"
                                  muted
                                  className="w-12 h-12 rounded-xl object-cover border border-[var(--pv-border)] shrink-0 bg-black"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] flex items-center justify-center shrink-0 text-[var(--pv-muted)]">
                                  <PvIcon name={isVideo ? 'video' : 'image'} previewId="preview10" size={16} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-xs font-bold text-[var(--pv-text)] line-clamp-1">
                                  {item.prompt || item.toolName || 'Tác vụ AI'}
                                </div>
                                <div className="text-[11px] text-[var(--pv-muted)] pv-mono truncate">
                                  {formatFriendlyModelName(item.engine)} · #{item.id.slice(0, 8)}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                                  <span
                                    className={`px-2 py-0.5 rounded-full font-bold border ${
                                      item.status === 'completed'
                                        ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/25'
                                        : item.status === 'failed'
                                          ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                                          : 'bg-amber-500/15 text-amber-600 border-amber-500/25'
                                    }`}
                                  >
                                    {item.status === 'completed' ? 'Hoàn thành' : item.status === 'failed' ? 'Thất bại' : 'Đang chạy'}
                                  </span>
                                  <span className="pv-mono font-bold text-[var(--pv-text)]">-{Number(item.cost || 0)} VC</span>
                                  <span className="pv-mono text-[var(--pv-muted)]">{formatShortDateTime(item.timestamp)}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2 pl-6">
                            <button
                              type="button"
                              onClick={() => setDetailCreation(item)}
                              className="px-2.5 py-1 rounded-lg bg-[#e6f7f8] border border-[#0ea5ad]/35 text-[#076f77] text-[11px] font-bold cursor-pointer"
                            >
                              Xem chi tiết
                            </button>
                            {item.url && (
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadAssetToBrowser(
                                    item.url,
                                    `audition-${item.id.slice(0, 6)}.${isVideo ? 'mp4' : 'png'}`
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)] text-[11px] font-bold cursor-pointer"
                              >
                                Tải xuống
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteCreation(item)}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-500 text-[11px] font-bold cursor-pointer"
                            >
                              Xóa
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead>
                      <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                        <th className="py-3 pl-4 pr-2 w-9">
                          <input
                            type="checkbox"
                            aria-label="Chọn tất cả trang này"
                            checked={
                              pagedCreations.length > 0 &&
                              pagedCreations.every((i) => selectedCreationIds.includes(i.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedCreationIds(pagedCreations.map((i) => i.id));
                              } else {
                                setSelectedCreationIds([]);
                              }
                            }}
                            className="w-4 h-4 rounded accent-[#0ea5ad] cursor-pointer align-middle"
                          />
                        </th>
                        <th className="py-3 px-3">Asset Preview</th>
                        <th className="py-3 px-3">Loại</th>
                        <th className="py-3 px-3">Thời gian</th>
                        <th className="py-3 px-3">Chi phí</th>
                        <th className="py-3 px-3">Trạng thái</th>
                        <th className="py-3 px-4 text-right">Hành động</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--pv-border)] text-xs">
                      {pagedCreations.map((item) => {
                        const isVideo = item.assetType === 'video';
                        const isSelected = selectedCreationIds.includes(item.id);
                        return (
                          <tr key={item.id} className="hover:bg-[var(--pv-panel)]/60 transition">
                            <td className="py-3 pl-4 pr-2">
                              <input
                                type="checkbox"
                                aria-label="Chọn mục"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedCreationIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
                                  } else {
                                    setSelectedCreationIds((prev) => prev.filter((id) => id !== item.id));
                                  }
                                }}
                                className="w-4 h-4 rounded accent-[#0ea5ad] cursor-pointer align-middle"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <div
                                className="flex items-center gap-3 max-w-[300px] cursor-pointer"
                                onClick={() => setDetailCreation(item)}
                              >
                                {item.url ? (
                                  <Preview10ResilientMedia
                                    url={item.url}
                                    isVideo={isVideo}
                                    timestamp={item.timestamp}
                                    alt="Asset"
                                    muted
                                    className="w-11 h-11 rounded-lg object-cover border border-[var(--pv-border)] shrink-0 bg-black"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] flex items-center justify-center shrink-0 text-[var(--pv-muted)]">
                                    <PvIcon name={isVideo ? 'video' : 'image'} previewId="preview10" size={16} />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-[var(--pv-text)] truncate hover:text-[#0ea5ad] transition">
                                    {item.prompt || item.toolName || 'Tác vụ AI'}
                                  </div>
                                  <div className="text-[11px] text-[var(--pv-muted)] truncate pv-mono">
                                    {formatFriendlyModelName(item.engine)} · #{item.id.slice(0, 8)}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 ${
                                  isVideo
                                    ? 'bg-violet-500/15 text-violet-400 border border-violet-400/25'
                                    : 'bg-sky-500/15 text-sky-400 border border-sky-400/25'
                                }`}
                              >
                                <PvIcon name={isVideo ? 'video' : 'image'} previewId="preview10" size={12} />
                                {isVideo ? 'Video' : 'Ảnh'}
                              </span>
                            </td>
                            <td className="py-3 px-3 pv-mono text-[11px] text-[var(--pv-muted)] whitespace-nowrap">
                              {formatShortDateTime(item.timestamp)}
                            </td>
                            <td className="py-3 px-3 pv-mono font-bold text-[var(--pv-text)] whitespace-nowrap">
                              -{Number(item.cost || 0)} Vcoin
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                  item.status === 'completed'
                                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                                    : item.status === 'failed'
                                      ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                                      : 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                                }`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                                {item.status === 'completed'
                                  ? 'Hoàn thành'
                                  : item.status === 'failed'
                                    ? 'Thất bại'
                                    : 'Đang chạy'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {item.url && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void downloadAssetToBrowser(
                                        item.url,
                                        `audition-${item.id.slice(0, 6)}.${isVideo ? 'mp4' : 'png'}`
                                      )
                                    }
                                    title="Tải xuống"
                                    className="p-1.5 rounded-lg border border-transparent hover:border-[var(--pv-border)] hover:bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer transition"
                                  >
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                      <polyline points="7 10 12 15 17 10" />
                                      <line x1="12" y1="15" x2="12" y2="3" />
                                    </svg>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCreation(item)}
                                  title="Xóa"
                                  className="p-1.5 rounded-lg border border-transparent hover:border-rose-500/35 hover:bg-rose-500/10 text-[var(--pv-muted)] hover:text-rose-500 cursor-pointer transition"
                                >
                                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                    <path d="M10 11v6" />
                                    <path d="M14 11v6" />
                                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                  </>
                )
              ) : pagedTransactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--pv-muted)]">
                  Chưa có giao dịch Vcoin nào.
                </div>
              ) : (
                <>
                  {/* Mobile Transaction Cards */}
                  <div className="md:hidden space-y-3 p-3">
                    {pagedTransactions.map((tx) => {
                      const isPositive = tx.vcoinChange > 0;
                      const linkedJob = tx.referenceId ? creationById.get(tx.referenceId) : undefined;
                      const badge = getTxBadgeMeta(tx);
                      const rawDesc = (tx.description || 'Giao dịch Vcoin')
                        .replace(/Náº¡p Vcoin/g, 'Nạp Vcoin')
                        .replace(/Giao dá»‹ch há»‡ thá»‘ng/g, 'Giao dịch hệ thống');
                      const friendlyTitle = formatFriendlyTxTitle(
                        linkedJob?.toolName ? String(linkedJob.toolName) : rawDesc,
                      );
                      const jobPromptPreview = String(linkedJob?.userPrompt || linkedJob?.prompt || '').trim();
                      const hasThumb = Boolean(linkedJob?.url && linkedJob?.assetType !== 'video');
                      const refCode = (linkedJob?.id || tx.referenceId || tx.id).slice(0, 8);

                      return (
                        <div
                          key={`m-tx-${tx.id}`}
                          className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-3.5 space-y-2.5 shadow-sm"
                        >
                          {/* Header row: badge + status vs Vcoin delta */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}`}
                              >
                                <span>{badge.arrow}</span>
                                <span>{badge.label}</span>
                              </span>
                              {linkedJob && (
                                <span
                                  className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                                    linkedJob.status === 'failed'
                                      ? 'bg-rose-500/10 border-rose-500/25 text-rose-500'
                                      : linkedJob.status === 'completed'
                                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600'
                                        : 'bg-amber-500/10 border-amber-500/25 text-amber-600'
                                  }`}
                                >
                                  {linkedJob.status === 'failed'
                                    ? '✕ Thất bại'
                                    : linkedJob.status === 'completed'
                                      ? '✓ Hoàn thành'
                                      : '• Đang xử lý'}
                                </span>
                              )}
                            </div>
                            <span
                              className={`pv-mono text-sm font-extrabold shrink-0 ${
                                isPositive ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {isPositive ? `+${Math.abs(tx.vcoinChange)}` : `-${Math.abs(tx.vcoinChange)}`} VC
                            </span>
                          </div>

                          {/* Body row: optional thumb + title + prompt + tags */}
                          <div className="flex items-start gap-3">
                            {hasThumb && (
                              <button
                                type="button"
                                onClick={() => linkedJob && setDetailCreation(linkedJob)}
                                className="w-12 h-12 rounded-xl overflow-hidden border border-[var(--pv-border)] bg-[var(--pv-panel)] shrink-0 cursor-pointer hover:border-[#0ea5ad] transition"
                                title="Xem ảnh kết quả"
                              >
                                <img
                                  src={linkedJob!.url}
                                  alt={friendlyTitle}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            )}
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="font-bold text-[13px] text-[var(--pv-text)] leading-snug break-words">
                                {friendlyTitle}
                              </div>
                              {jobPromptPreview && (
                                <p className="text-[11.5px] text-[var(--pv-muted)] line-clamp-2 break-words">
                                  “{jobPromptPreview}”
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px]">
                                {linkedJob?.engine && (
                                  <span className="px-2 py-0.5 rounded-md bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)] font-semibold">
                                    {formatFriendlyModelName(linkedJob.engine)}
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-md bg-[var(--pv-panel)]/70 border border-[var(--pv-border)]/70 pv-mono text-[var(--pv-muted)]">
                                  #{refCode}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Footer row: timestamp + balance after + detail button */}
                          <div className="pt-2 border-t border-[var(--pv-border)]/70 flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[var(--pv-muted)]">
                              <span className="pv-mono">{formatShortDateTime(tx.createdAt)}</span>
                              <span className="text-[var(--pv-border)]">•</span>
                              <span>
                                Số dư:{' '}
                                <strong className="pv-mono text-[var(--pv-text)]">
                                  {Number(tx.computedBalanceAfter ?? 0).toLocaleString('vi-VN')} VC
                                </strong>
                              </span>
                            </div>
                            {linkedJob && (
                              <button
                                type="button"
                                onClick={() => setDetailCreation(linkedJob)}
                                className="px-2.5 py-1 rounded-lg bg-[#0ea5ad]/12 border border-[#0ea5ad]/30 text-[#076f77] hover:bg-[#0ea5ad]/20 inline-flex items-center gap-1 font-bold shrink-0 cursor-pointer transition"
                              >
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                                <span>Chi tiết</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Transaction Table */}
                  <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                        <th className="py-3 px-4">Loại giao dịch</th>
                        <th className="py-3 px-3">Mô tả</th>
                        <th className="py-3 px-3">Thời gian</th>
                        <th className="py-3 px-3 text-right">Số lượng</th>
                        <th className="py-3 px-4 text-right">Số dư</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--pv-border)] text-xs">
                      {pagedTransactions.map((tx) => {
                        const isPositive = tx.vcoinChange > 0;
                        const linkedJob = tx.referenceId ? creationById.get(tx.referenceId) : undefined;
                        const badge = getTxBadgeMeta(tx);

                        const rawDesc = (tx.description || 'Giao dịch Vcoin')
                          .replace(/Náº¡p Vcoin/g, 'Nạp Vcoin')
                          .replace(/Giao dá»‹ch há»‡ thá»‘ng/g, 'Giao dịch hệ thống');

                        const friendlyTitle = formatFriendlyTxTitle(
                          linkedJob?.toolName ? String(linkedJob.toolName) : rawDesc,
                        );
                        const jobPromptPreview = String(linkedJob?.userPrompt || linkedJob?.prompt || '').trim();
                        const hasThumb = Boolean(linkedJob?.url && linkedJob?.assetType !== 'video');

                        return (
                          <tr key={tx.id} className="hover:bg-[var(--pv-panel)]/60 transition">
                            <td className="py-3.5 px-4 whitespace-nowrap align-top">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.cls}`}
                              >
                                <span>{badge.arrow}</span>
                                <span>{badge.label}</span>
                              </span>
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="flex items-start gap-3">
                                {hasThumb && (
                                  <button
                                    type="button"
                                    onClick={() => linkedJob && setDetailCreation(linkedJob)}
                                    className="w-11 h-11 rounded-xl overflow-hidden border border-[var(--pv-border)] bg-[var(--pv-panel)] shrink-0 cursor-pointer hover:border-[#0ea5ad] transition"
                                    title="Xem ảnh kết quả"
                                  >
                                    <img
                                      src={linkedJob!.url}
                                      alt={friendlyTitle}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                )}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="font-bold text-[13px] text-[var(--pv-text)] leading-snug">
                                    {friendlyTitle}
                                  </div>
                                  {jobPromptPreview && (
                                    <p className="text-[11.5px] text-[var(--pv-muted)] truncate max-w-[380px]">
                                      “{jobPromptPreview}”
                                    </p>
                                  )}
                                  {(linkedJob || tx.referenceId) && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                                      {linkedJob?.engine && (
                                        <span className="px-2 py-0.5 rounded-md bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)] font-semibold">
                                          {formatFriendlyModelName(linkedJob.engine)}
                                        </span>
                                      )}
                                      <span className="px-2 py-0.5 rounded-md bg-[var(--pv-panel)]/60 border border-[var(--pv-border)]/70 pv-mono text-[10.5px] text-[var(--pv-muted)]">
                                        #{(linkedJob?.id || tx.referenceId || tx.id).slice(0, 8)}
                                      </span>
                                      {linkedJob && (
                                        <span
                                          className={`px-2 py-0.5 rounded-md border font-semibold ${
                                            linkedJob.status === 'failed'
                                              ? 'bg-rose-500/10 border-rose-500/25 text-rose-500'
                                              : linkedJob.status === 'completed'
                                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600'
                                                : 'bg-amber-500/10 border-amber-500/25 text-amber-600'
                                          }`}
                                        >
                                          {linkedJob.status === 'failed'
                                            ? '✕ Thất bại'
                                            : linkedJob.status === 'completed'
                                              ? '✓ Hoàn thành'
                                              : '• Đang xử lý'}
                                        </span>
                                      )}
                                      {linkedJob && (
                                        <button
                                          type="button"
                                          onClick={() => setDetailCreation(linkedJob)}
                                          className="px-2 py-0.5 rounded-md bg-[#0ea5ad]/10 border border-[#0ea5ad]/30 text-[#076f77] hover:bg-[#0ea5ad]/20 inline-flex items-center gap-1 font-semibold cursor-pointer transition"
                                        >
                                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                            <circle cx="12" cy="12" r="3" />
                                          </svg>
                                          <span>Xem chi tiết</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 pv-mono text-[11px] text-[var(--pv-muted)] whitespace-nowrap">
                              {formatShortDateTime(tx.createdAt)}
                            </td>
                            <td
                              className={`py-3.5 px-3 pv-mono font-extrabold text-right whitespace-nowrap ${
                                isPositive ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {isPositive ? `+${Math.abs(tx.vcoinChange)}` : `-${Math.abs(tx.vcoinChange)}`}
                            </td>
                            <td className="py-3.5 px-4 pv-mono font-bold text-right text-[var(--pv-text)] whitespace-nowrap">
                              {Number(tx.computedBalanceAfter ?? 0).toLocaleString('vi-VN')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </>
              )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-[var(--pv-muted)] pt-1">
                <span>
                  Trang {safePage} / {totalPages} · Tổng {totalItems} mục
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </section>

          <Preview10ResultDetailModal
            job={detailCreation}
            onClose={() => setDetailCreation(null)}
            onDelete={(job) => {
              setDetailCreation(null);
              handleDeleteCreation(job);
            }}
          />
        </div>
      )}

      {/* 2b. Tab: Nạp tiền */}
      {activeTab === 'topup_history' && (
        <AccountTopupTab
          summary={rewardsSummary}
          loading={rewardsLoading}
          onRefresh={loadRewardsSummary}
          onNavigate={onNavigate}
          notify={notify}
        />
      )}

      {/* 2c. Tab: Giới thiệu */}
      {activeTab === 'referral' && (
        <AccountReferralTab
          summary={rewardsSummary}
          loading={rewardsLoading}
          onRefresh={loadRewardsSummary}
          notify={notify}
        />
      )}

      {/* 3. Tab: Cài đặt & Bảo mật */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="tst-card rounded-2xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              <div>
                <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                  Cài đặt hồ sơ cá nhân
                </h2>
                <p className="text-xs text-[var(--pv-muted)] mt-0.5">
                  Cập nhật tên hiển thị và ảnh đại diện của bạn trên Audition AI.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--pv-text)]">Tên hiển thị</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Nhập tên hiển thị..."
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-sm text-[var(--pv-text)] outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--pv-text)]">Link ảnh đại diện (URL)</label>
                  <input
                    type="url"
                    value={formAvatar}
                    onChange={(e) => setFormAvatar(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-sm text-[var(--pv-text)] outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--pv-text)]">Email đăng nhập</label>
                  <input
                    type="email"
                    value={userProfile.email || ''}
                    disabled
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--pv-sunken)] border border-[var(--pv-border)] text-sm text-[var(--pv-muted)] opacity-80 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveProfile()}
                disabled={isSavingProfile}
                className="tst-btn-teal h-10 px-6 text-xs font-extrabold transition cursor-pointer disabled:opacity-60"
              >
                {isSavingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </section>

          <section className="tst-card rounded-2xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                    {hasPassword ? 'Đổi mật khẩu tài khoản' : 'Thiết lập mật khẩu tài khoản'}
                  </h2>
                  {!hasPassword && isGoogleUser && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#d6f0f3] text-[#076f77] border border-[#0ea5ad]/30">
                      Tài khoản Google · Chưa có mật khẩu
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--pv-muted)] mt-0.5">
                  {hasPassword
                    ? 'Xác minh mật khẩu hiện tại trước khi đặt mật khẩu mới (tối thiểu 6 ký tự).'
                    : 'Tài khoản của bạn đăng nhập bằng Google nên chưa có mật khẩu. Hãy thiết lập mật khẩu (tối thiểu 6 ký tự) trước khi sử dụng tính năng đổi mật khẩu.'}
                </p>
              </div>

              <div className="space-y-4">
                {hasPassword && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[var(--pv-text)]">Mật khẩu hiện tại</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-sm text-[var(--pv-text)] outline-none"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--pv-text)]">
                    {hasPassword ? 'Mật khẩu mới' : 'Tạo mật khẩu mới'}
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Ít nhất 6 ký tự"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-sm text-[var(--pv-text)] outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--pv-text)]">
                    {hasPassword ? 'Xác nhận mật khẩu mới' : 'Nhập lại mật khẩu'}
                  </label>
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full h-11 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] focus:border-[#0ea5ad] text-sm text-[var(--pv-text)] outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => void handleUpdatePassword()}
                disabled={isUpdatingPassword}
                className="tst-btn-teal h-10 px-6 text-xs font-extrabold transition cursor-pointer disabled:opacity-60"
              >
                {isUpdatingPassword
                  ? 'Đang xử lý...'
                  : hasPassword
                    ? 'Cập nhật mật khẩu'
                    : 'Thiết lập mật khẩu'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
