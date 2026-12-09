import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { useNotification } from '../../components/NotificationSystem';
import { supabase } from '../../services/supabaseClient';
import { getUserStreakStatus, type UserStreakStatus, DEFAULT_CHECKIN_STREAK_CONFIG } from '../../services/economyService';
import {
  claimBookmarkReward,
  fetchRewardsSummary,
  setAccountTabIntent,
  type RewardsSummaryResponse,
} from '../../services/rewardsService';

interface Preview10FreeVcoinProps {
  onNavigate: (view: ViewId) => void;
  onOpenCheckin: () => void;
}

export const Preview10FreeVcoin: React.FC<Preview10FreeVcoinProps> = ({
  onNavigate,
  onOpenCheckin,
}) => {
  const { notify } = useNotification();
  const [summary, setSummary] = useState<RewardsSummaryResponse | null>(null);
  const [streakStatus, setStreakStatus] = useState<UserStreakStatus>({
    config: DEFAULT_CHECKIN_STREAK_CONFIG,
    checkedDailyToday: false,
    todayImages: 0,
    todayVideos: 0,
    todaySpentVcoin: 0,
    checkedStreakToday: false,
    streakDays: 0,
    claimedMilestones: [],
  });
  const [loading, setLoading] = useState(true);
  const [claimingBookmark, setClaimingBookmark] = useState(false);
  const [bookmarkStepDone, setBookmarkStepDone] = useState(false);

  const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent || '');
  const isTouchDevice = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const homeUrl = typeof window !== 'undefined' ? `${window.location.origin}/` : 'https://audition-ai.netlify.app/';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, streakRes] = await Promise.all([
        fetchRewardsSummary().catch(() => null),
        getUserStreakStatus().catch(() => null),
      ]);
      if (sumRes) setSummary(sumRes);
      if (streakRes) setStreakStatus(streakRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onBalance = () => void loadData();
    window.addEventListener('balance_updated', onBalance);

    // Re-fetch once Supabase auth session hydrates after a hard F5 reload
    const authSub = supabase?.auth.onAuthStateChange((event: string, session: any) => {
      if (session?.access_token && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) {
        void loadData();
      }
    });

    return () => {
      window.removeEventListener('balance_updated', onBalance);
      authSub?.data?.subscription?.unsubscribe();
    };
  }, [loadData]);

  // Listen for Ctrl+D / Cmd+D: temporarily swap URL to Home ("/") so browser saves the Home URL, and unlock claim button
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        const prevPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        const prevTitle = document.title;
        if (prevPath !== '/') {
          try {
            window.history.replaceState(null, '', '/');
            document.title = 'Audition AI';
            window.setTimeout(() => {
              try {
                window.history.replaceState(null, '', prevPath);
                document.title = prevTitle;
              } catch {
                // ignore history restore error
              }
            }, 1500);
          } catch {
            // ignore history replace error
          }
        }
        setBookmarkStepDone(true);
        notify('Đã phát hiện thao tác lưu dấu trang Trang chủ! Hãy bấm Xác nhận nhận thưởng.', 'info');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notify]);

  const bookmarkReward = summary?.referralConfig.bookmarkRewardVcoin ?? 10;
  const bookmarkClaimed = Boolean(summary?.bookmarkClaimedAt);

  const streakPotentialVcoin = useMemo(() => {
    const milestoneSum = (streakStatus.config.milestones || []).reduce((acc, m) => acc + m.rewardVcoin, 0);
    return milestoneSum + streakStatus.config.dailyCheckinVcoin * 180;
  }, [streakStatus.config]);

  const referralPotentialVcoin = useMemo(() => {
    const cfg = summary?.referralConfig;
    if (!cfg) return 570;
    const msSum = (cfg.milestones || []).reduce((acc, m) => acc + m.rewardVcoin, 0);
    return msSum + cfg.monthlyBonusVcoin;
  }, [summary?.referralConfig]);

  const topupMilestonePotentialVcoin = useMemo(() => {
    const ms = summary?.topupConfig.milestones || [];
    return ms.reduce((acc, m) => acc + m.rewardVcoin, 0);
  }, [summary?.topupConfig.milestones]);

  const totalPotentialVcoin =
    bookmarkReward + streakPotentialVcoin + referralPotentialVcoin + topupMilestonePotentialVcoin;

  const handleClaimBookmark = async () => {
    if (claimingBookmark || bookmarkClaimed) return;
    setClaimingBookmark(true);
    try {
      const res = await claimBookmarkReward();
      setSummary((prev) =>
        prev ? { ...prev, bookmarkClaimedAt: res.bookmarkClaimedAt } : prev,
      );
      notify(`Đã nhận +${res.rewardVcoin} Vcoin thưởng Lưu Bookmark!`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Không thể nhận thưởng Bookmark.', 'error');
      void loadData();
    } finally {
      setClaimingBookmark(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6 space-y-6 pb-24">
      {/* Hero Banner */}
      <section className="tst-card rounded-3xl p-5 sm:p-8 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full tst-selected-soft text-[11px] font-extrabold uppercase tracking-wider">
              <PvIcon name="gift" previewId="preview10" size={13} />
              <span>Trung tâm phần thưởng · Rewards</span>
            </div>

            <div className="space-y-1.5">
              <h1 className="pv-display text-2xl sm:text-4xl font-extrabold text-[var(--pv-text)] leading-tight">
                Nhận tới{' '}
                <span className="text-[#0891b2] pv-mono">
                  {totalPotentialVcoin.toLocaleString('vi-VN')} Vcoin
                </span>{' '}
                để sáng tạo ngay
              </h1>
              <p className="text-xs sm:text-sm text-[var(--pv-muted)] max-w-xl leading-relaxed">
                Hoàn thành 4 nhiệm vụ đơn giản bên dưới để tích lũy Vcoin miễn phí mỗi ngày, mời bạn bè nhận hoa hồng trọn đời và mở khóa mốc thưởng nạp lớn.
              </p>
            </div>

            {/* 3-Step Flow Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]">
                <span className="w-5 h-5 rounded-full bg-cyan-600 text-white text-[11px] flex items-center justify-center">1</span>
                <span>Chọn cách nhận</span>
              </span>
              <span className="text-[var(--pv-muted)]">›</span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]">
                <span className="w-5 h-5 rounded-full bg-cyan-600 text-white text-[11px] flex items-center justify-center">2</span>
                <span>Làm nhiệm vụ</span>
              </span>
              <span className="text-[var(--pv-muted)]">›</span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]">
                <span className="w-5 h-5 rounded-full bg-cyan-600 text-white text-[11px] flex items-center justify-center">3</span>
                <span>Bấm Nhận, Vcoin vào ví</span>
              </span>
            </div>
          </div>

          {/* Visual Highlight Box */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                    Tổng thưởng khả dụng
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold text-[#0891b2] pv-mono mt-0.5">
                    +{totalPotentialVcoin.toLocaleString('vi-VN')} VC
                  </div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
                  <PvIcon name="coins" previewId="preview10" size={24} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2.5">
                  <div className="text-[10.5px] font-semibold text-[var(--pv-muted)]">Chuỗi ngày</div>
                  <div className="text-sm font-extrabold text-[var(--pv-text)] pv-mono mt-0.5">
                    {streakStatus.streakDays} ngày
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2.5">
                  <div className="text-[10.5px] font-semibold text-[var(--pv-muted)]">Đã mời</div>
                  <div className="text-sm font-extrabold text-[var(--pv-text)] pv-mono mt-0.5">
                    {summary?.referralStats.totalReferredCount ?? 0} bạn
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2.5">
                  <div className="text-[10.5px] font-semibold text-[var(--pv-muted)]">Bookmark</div>
                  <div className={`text-sm font-extrabold pv-mono mt-0.5 ${bookmarkClaimed ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {bookmarkClaimed ? 'Đã nhận' : `+${bookmarkReward} VC`}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Ways to Earn Vcoin */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="pv-display text-lg sm:text-xl font-extrabold text-[var(--pv-text)]">
            4 cách nhận Vcoin miễn phí
          </h2>
          {loading && <span className="text-xs text-[var(--pv-muted)]">Đang đồng bộ...</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* 1. Lưu Bookmark */}
          <div className="tst-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-[var(--pv-accent-soft)] border border-[#0ea5ad]/30 text-[#0891b2] flex items-center justify-center">
                  <PvIcon name="gift" previewId="preview10" size={18} />
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[10.5px] font-extrabold uppercase">
                  Dễ nhất
                </span>
              </div>

              <div>
                <h3 className="text-base font-extrabold text-[var(--pv-text)]">
                  Lưu Bookmark nhận Vcoin
                </h3>
                <div className="text-sm font-extrabold text-[#0891b2] pv-mono mt-0.5">
                  Nhận ngay +{bookmarkReward} Vcoin
                </div>
              </div>

              <p className="text-xs text-[var(--pv-muted)] leading-relaxed">
                {isTouchDevice ? (
                  <>
                    Lưu trang chủ <strong className="text-[var(--pv-text)]">Audition AI</strong> vào dấu trang / màn hình chính điện thoại rồi bấm nhận thưởng. Mỗi tài khoản nhận <strong className="text-[var(--pv-text)]">1 lần duy nhất</strong>.
                  </>
                ) : (
                  <>
                    Nhấn <strong className="text-[var(--pv-text)]">{isMac ? '⌘ + D' : 'Ctrl + D'}</strong> (tự động lưu link Trang chủ) hoặc kéo nút dưới lên thanh dấu trang để mở khóa nhận thưởng. Mỗi tài khoản chỉ nhận <strong className="text-[var(--pv-text)]">1 lần duy nhất</strong>.
                  </>
                )}
              </p>

              {!bookmarkClaimed && !isTouchDevice && (
                <a
                  href={homeUrl}
                  title="Audition AI"
                  draggable
                  onClick={(e) => {
                    e.preventDefault();
                    notify(`Hãy kéo nút này thả lên thanh dấu trang, hoặc nhấn ${isMac ? '⌘ + D' : 'Ctrl + D'} để lưu Trang chủ Audition AI!`, 'info');
                  }}
                  onDragEnd={() => {
                    setBookmarkStepDone(true);
                    notify('Đã ghi nhận thao tác kéo lưu Bookmark Trang chủ! Bạn có thể bấm nhận thưởng ngay.', 'success');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[#0ea5ad]/60 bg-[var(--pv-accent-soft)] text-[#076f77] dark:text-[#67e8f9] text-[11.5px] font-extrabold cursor-grab active:cursor-grabbing select-none"
                >
                  <span>⭐ Kéo thả &ldquo;Audition AI&rdquo; lên thanh dấu trang</span>
                </a>
              )}
            </div>

            {loading && !summary ? (
              <div className="h-10 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] text-xs font-bold flex items-center justify-center">
                Đang kiểm tra trạng thái...
              </div>
            ) : bookmarkClaimed ? (
              <div className="h-10 rounded-xl border border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-1.5">
                <PvIcon name="check" previewId="preview10" size={14} />
                <span>Đã nhận +{bookmarkReward} Vcoin</span>
              </div>
            ) : !bookmarkStepDone && isTouchDevice ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (navigator.share) {
                      await navigator.share({ title: 'Audition AI', url: homeUrl });
                    } else if (navigator.clipboard) {
                      await navigator.clipboard.writeText(homeUrl);
                    }
                  } catch {
                    // user dismissed share sheet
                  }
                  setBookmarkStepDone(true);
                  notify('Đã sao chép link Trang chủ! Hãy thêm vào dấu trang rồi bấm Xác nhận nhận thưởng.', 'info');
                }}
                className="h-10 px-4 rounded-xl border border-[#0ea5ad]/50 bg-[var(--pv-accent-soft)] text-[#076f77] dark:text-[#67e8f9] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>⭐ Bước 1: Lưu trang chủ Audition AI</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={claimingBookmark || !bookmarkStepDone}
                onClick={() => void handleClaimBookmark()}
                className="tst-btn-teal h-10 px-4 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
              >
                <span>
                  {claimingBookmark
                    ? 'Đang xác nhận...'
                    : !bookmarkStepDone
                      ? `Nhấn ${isMac ? '⌘ + D' : 'Ctrl + D'} hoặc kéo thả ở trên`
                      : `Xác nhận & Nhận +${bookmarkReward} VC`}
                </span>
              </button>
            )}
          </div>

          {/* 2. Điểm danh mỗi ngày */}
          <div className="tst-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                  <PvIcon name="calendar" previewId="preview10" size={18} />
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-[10.5px] font-extrabold uppercase">
                  Mỗi ngày
                </span>
              </div>

              <div>
                <h3 className="text-base font-extrabold text-[var(--pv-text)]">
                  Điểm danh mỗi ngày
                </h3>
                <div className="text-sm font-extrabold text-[#0891b2] pv-mono mt-0.5">
                  Nhận tới {streakPotentialVcoin.toLocaleString('vi-VN')} Vcoin
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-[var(--pv-muted)]">
                <p>
                  Điểm danh nhận +{streakStatus.config.dailyCheckinVcoin} VC mỗi ngày và tích lũy chuỗi tới mốc 180 ngày.
                </p>
                <div className="px-2.5 py-1.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[11px] font-semibold text-[var(--pv-text)]">
                  Hôm nay: {streakStatus.todayImages}/{streakStatus.config.requiredImagesPerDay} ảnh · {streakStatus.todayVideos}/{streakStatus.config.requiredVideosPerDay} video
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenCheckin}
              className="h-10 px-4 rounded-xl border border-[#0ea5ad]/40 bg-[var(--pv-accent-soft)] text-[#076f77] dark:text-[#67e8f9] hover:opacity-90 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <span>{streakStatus.checkedDailyToday ? 'Xem nhiệm vụ tích lũy →' : 'Điểm danh hôm nay →'}</span>
            </button>
          </div>

          {/* 3. Mời bạn dùng thử */}
          <div className="tst-card rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                  <PvIcon name="register" previewId="preview10" size={18} />
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-600 dark:text-violet-300 text-[10.5px] font-extrabold uppercase">
                  Hoa hồng {summary?.referralConfig.commissionPercent ?? 10}%
                </span>
              </div>

              <div>
                <h3 className="text-base font-extrabold text-[var(--pv-text)]">
                  Mời bạn dùng thử
                </h3>
                <div className="text-sm font-extrabold text-[#0891b2] pv-mono mt-0.5">
                  Nhận tới {referralPotentialVcoin.toLocaleString('vi-VN')}+ Vcoin
                </div>
              </div>

              <p className="text-xs text-[var(--pv-muted)] leading-relaxed">
                Gửi link giới thiệu cho bạn bè: nhận ngay <strong className="text-[var(--pv-text)]">{summary?.referralConfig.commissionPercent ?? 10}% hoa hồng trọn đời</strong> mỗi khi bạn bè nạp gói + thưởng tháng khi mời đủ {summary?.referralConfig.monthlyTargetCount ?? 10} bạn.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAccountTabIntent('referral');
                onNavigate('settings');
              }}
              className="h-10 px-4 rounded-xl border border-[#0ea5ad]/40 bg-[var(--pv-accent-soft)] text-[#076f77] dark:text-[#67e8f9] hover:opacity-90 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <span>Lấy link giới thiệu →</span>
            </button>
          </div>

          {/* 4. Mốc phần thưởng nạp */}
          <div className="tst-card rounded-2xl p-5 flex flex-col justify-between gap-4 border-[#0ea5ad]/45">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-[#0891b2] flex items-center justify-center">
                  <PvIcon name="award" previewId="preview10" size={18} />
                </div>
                <span className="px-2.5 py-0.5 rounded-full tst-selected-soft text-[10.5px] font-extrabold uppercase">
                  Thưởng lớn nhất
                </span>
              </div>

              <div>
                <h3 className="text-base font-extrabold text-[var(--pv-text)]">
                  Mốc phần thưởng nạp
                </h3>
                <div className="text-sm font-extrabold text-[#0891b2] pv-mono mt-0.5">
                  Nhận tới {topupMilestonePotentialVcoin.toLocaleString('vi-VN')} Vcoin
                </div>
              </div>

              <p className="text-xs text-[var(--pv-muted)] leading-relaxed">
                Tích lũy tổng tiền nạp qua các đơn thanh toán thành công để mở khóa từng mốc thưởng Vcoin lớn trong Hồ sơ → Nạp tiền.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setAccountTabIntent('topup_history');
                onNavigate('settings');
              }}
              className="tst-btn-cyan h-10 px-4 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Xem mốc thưởng →</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
