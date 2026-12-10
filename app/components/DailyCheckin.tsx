import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import {
  DEFAULT_CHECKIN_STREAK_CONFIG,
  getCachedUserStreakStatus,
  getLocalTodayStr,
  getUserStreakStatus,
  performCheckin,
  performStreakCheckin,
  subscribeCheckinStatus,
  type UserStreakStatus,
} from '../../services/economyService';

interface Preview10DailyCheckinProps {
  onClose: () => void;
  onSuccess: () => void;
  themeMode: 'light' | 'dark';
}

const MONTH_NAMES = [
  'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
  'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12',
];
const WEEK_DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export const Preview10DailyCheckin: React.FC<Preview10DailyCheckinProps> = ({
  onClose,
  onSuccess,
  themeMode,
}) => {
  const cachedInitialStreak = getCachedUserStreakStatus();
  const [checkedIn, setCheckedIn] = useState<boolean>(() => Boolean(cachedInitialStreak?.checkedDailyToday));
  const [loading, setLoading] = useState(false);
  const [claimingStreak, setClaimingStreak] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [streakStatus, setStreakStatus] = useState<UserStreakStatus>(
    () =>
      cachedInitialStreak || {
        config: DEFAULT_CHECKIN_STREAK_CONFIG,
        checkedDailyToday: false,
        todayImages: 0,
        todayVideos: 0,
        todaySpentVcoin: 0,
        streakDays: 0,
        checkedStreakToday: false,
        claimedMilestones: [],
      }
  );
  const [streakSyncing, setStreakSyncing] = useState<boolean>(() => !cachedInitialStreak);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  useModalViewportLock(true);

  const todayStr = getLocalTodayStr();
  const today = new Date(`${todayStr}T00:00:00`);
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());

  const loadStreak = useCallback(async () => {
    const st = await getUserStreakStatus().catch(() => null);
    if (st) setStreakStatus(st);
    setStreakSyncing(false);
  }, []);

  useEffect(() => {
    void loadStreak();
    return subscribeCheckinStatus(
      (status) => {
        setCheckedIn(status.isCheckedInToday);
        setHistory(status.history);
      },
      { force: true }
    );
  }, [loadStreak]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleClaimDaily = async () => {
    if (checkedIn || loading) return;
    setLoading(true);
    setMessage(null);
    // Optimistic UI feedback so button responds immediately
    setCheckedIn(true);
    setHistory((prev) => (prev.includes(todayStr) ? prev : [...prev, todayStr]));
    setStreakStatus((prev) => ({ ...prev, checkedDailyToday: true }));
    try {
      const res = await performCheckin();
      if (res.success) {
        setMessage({ text: `Điểm danh hằng ngày thành công! +${res.reward} Vcoin`, ok: true });
        window.dispatchEvent(new Event('balance_updated'));
        onSuccess();
      } else {
        setCheckedIn(false);
        setHistory((prev) => prev.filter((d) => d !== todayStr));
        setStreakStatus((prev) => ({ ...prev, checkedDailyToday: false }));
        setMessage({ text: res.message || 'Không thể điểm danh lúc này.', ok: false });
      }
    } catch {
      setCheckedIn(false);
      setHistory((prev) => prev.filter((d) => d !== todayStr));
      setStreakStatus((prev) => ({ ...prev, checkedDailyToday: false }));
      setMessage({ text: 'Lỗi hệ thống, vui lòng thử lại.', ok: false });
    } finally {
      setLoading(false);
    }
  };

  const handleClaimStreak = async () => {
    if (claimingStreak || streakStatus.checkedStreakToday) return;
    setClaimingStreak(true);
    setMessage(null);
    try {
      const res = await performStreakCheckin();
      if (res.success) {
        setStreakStatus((prev) => ({
          ...prev,
          checkedStreakToday: true,
          streakDays: res.streakDays || prev.streakDays + 1,
        }));
        setMessage({
          text:
            res.milestoneReward > 0
              ? `Đạt mốc ${res.streakDays} ngày liên tiếp! +${res.milestoneReward} Vcoin`
              : `Điểm danh tích lũy ngày ${res.streakDays} thành công!`,
          ok: true,
        });
        window.dispatchEvent(new Event('balance_updated'));
        void loadStreak();
        onSuccess();
      } else {
        setMessage({ text: res.message || 'Chưa đủ điều kiện nhiệm vụ hôm nay.', ok: false });
      }
    } catch {
      setMessage({ text: 'Lỗi kết nối máy chủ.', ok: false });
    } finally {
      setClaimingStreak(false);
    }
  };

  const isLight = themeMode === 'light';
  const daysCount = new Date(currentYear, currentMonth + 1, 0).getDate();
  const startDay = new Date(currentYear, currentMonth, 1).getDay();
  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-`;
  const monthCheckedCount = history.filter((d) => d.startsWith(monthPrefix)).length;

  const dailyReward = streakStatus.config.dailyCheckinVcoin;
  const reqImages = streakStatus.config.requiredImagesPerDay;
  const reqVideos = streakStatus.config.requiredVideosPerDay;
  const reqSpend = streakStatus.config.requiredVcoinSpentPerDay;
  const dailyDone = streakStatus.checkedDailyToday || checkedIn;
  const imgDone = streakStatus.todayImages >= reqImages;
  const vidDone = streakStatus.todayVideos >= reqVideos;
  const spendDone = streakStatus.todaySpentVcoin >= reqSpend;
  const completedMissionsCount = (dailyDone ? 1 : 0) + (imgDone ? 1 : 0) + (vidDone ? 1 : 0) + (spendDone ? 1 : 0);
  const missionReady = completedMissionsCount >= 3 && !streakStatus.checkedStreakToday;
  const pctImg = reqImages > 0 ? Math.min(100, Math.round((streakStatus.todayImages / reqImages) * 100)) : 100;
  const pctVid = reqVideos > 0 ? Math.min(100, Math.round((streakStatus.todayVideos / reqVideos) * 100)) : 100;
  const pctSpend = reqSpend > 0 ? Math.min(100, Math.round((streakStatus.todaySpentVcoin / reqSpend) * 100)) : 100;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[820px] max-h-[90vh] rounded-2xl overflow-hidden flex flex-col transition-colors ${
          isLight
            ? 'bg-[#fcfdfe] border border-[#cfd9e2] text-[#0f172a] shadow-[0_24px_64px_rgba(15,23,42,0.18)]'
            : 'bg-[#131b29] border border-white/10 text-white shadow-[0_24px_64px_rgba(2,8,20,0.82)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-4 border-b shrink-0 ${
            isLight ? 'border-[#e2e8f0] bg-[#f8fafc]' : 'border-white/10 bg-[#0f1623]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isLight
                  ? 'bg-[#d6f0f3] text-[#076f77] border border-[#076f77]/25'
                  : 'bg-[#0e2a38] text-[#22d3ee] border border-[#22d3ee]/30'
              }`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="3" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div>
              <h2 className="text-[15px] font-extrabold leading-tight">
                Điểm danh hằng ngày &amp; Nhiệm vụ tích lũy
              </h2>
              <p className={`text-[11px] font-medium mt-0.5 ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                Tháng {currentMonth + 1}: {monthCheckedCount} ngày · Chuỗi tích lũy: {streakStatus.streakDays} ngày liên tiếp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition cursor-pointer ${
              isLight
                ? 'text-[#475569] hover:text-[#0f172a] hover:bg-[#e2e8f0]'
                : 'text-[#94a3b8] hover:text-white hover:bg-white/10'
            }`}
            aria-label="Đóng"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Scrollable 2-Column Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {message && (
            <div
              className={`px-4 py-2.5 rounded-xl text-center text-xs font-bold border ${
                message.ok
                  ? isLight
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                  : isLight
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-rose-500/15 text-rose-300 border-rose-400/30'
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* LEFT COLUMN: Daily Calendar Check-in */}
            <div
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 ${
                isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-[#0f1623] border-white/10'
              }`}
            >
              <div className="space-y-3.5">
                {/* Today Reward Summary */}
                <div
                  className={`rounded-xl p-3 flex items-center justify-between gap-3 border ${
                    isLight ? 'bg-white border-[#e2e8f0]' : 'bg-[#161f30] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isLight
                          ? 'bg-amber-100 text-amber-600 border border-amber-300/60'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                      }`}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="8" width="18" height="4" rx="1" />
                        <path d="M12 8v13" />
                        <path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
                        <path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5" />
                      </svg>
                    </div>
                    <div>
                      <div className={`text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                        Quà hằng ngày
                      </div>
                      <div className={`text-base font-black pv-mono ${isLight ? 'text-amber-600' : 'text-amber-400'}`}>
                        +{dailyReward} VCOIN
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${
                      checkedIn
                        ? isLight
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                        : isLight
                          ? 'bg-[#d6f0f3] text-[#076f77] border-[#076f77]/30'
                          : 'bg-[#22d3ee]/15 text-[#22d3ee] border-[#22d3ee]/30'
                    }`}
                  >
                    {checkedIn ? 'Đã nhận ✓' : 'Sẵn sàng'}
                  </span>
                </div>

                {/* Month Switcher */}
                <div
                  className={`flex items-center justify-between px-2 py-1 rounded-xl border ${
                    isLight ? 'bg-white border-[#e2e8f0]' : 'bg-[#161f30] border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const prev = new Date(currentYear, currentMonth - 1);
                      setCurrentMonth(prev.getMonth());
                      setCurrentYear(prev.getFullYear());
                    }}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                      isLight ? 'hover:bg-[#f1f5f9] text-[#0f172a]' : 'hover:bg-white/10 text-white'
                    }`}
                    aria-label="Tháng trước"
                  >
                    ‹
                  </button>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider">
                    {MONTH_NAMES[currentMonth]}, {currentYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = new Date(currentYear, currentMonth + 1);
                      setCurrentMonth(next.getMonth());
                      setCurrentYear(next.getFullYear());
                    }}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition cursor-pointer ${
                      isLight ? 'hover:bg-[#f1f5f9] text-[#0f172a]' : 'hover:bg-white/10 text-white'
                    }`}
                    aria-label="Tháng sau"
                  >
                    ›
                  </button>
                </div>

                {/* Calendar Grid */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEK_DAYS.map((d) => (
                    <div key={d} className={`text-[10px] font-bold uppercase pb-1 ${isLight ? 'text-[#64748b]' : 'text-[#64748b]'}`}>
                      {d}
                    </div>
                  ))}
                  {Array.from({ length: startDay }).map((_, i) => (
                    <div key={`empty-${i}`} className="aspect-square" />
                  ))}
                  {Array.from({ length: daysCount }, (_, i) => i + 1).map((d) => {
                    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                    const isToday =
                      d === today.getDate() && currentMonth === today.getMonth() && currentYear === today.getFullYear();
                    const isChecked = history.includes(dateStr);
                    const isPast =
                      new Date(currentYear, currentMonth, d) <
                      new Date(today.getFullYear(), today.getMonth(), today.getDate());
                    const isMissed = isPast && !isChecked;

                    return (
                      <div key={d} className="aspect-square flex items-center justify-center">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold transition-all ${
                            isChecked
                              ? isLight
                                ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : isToday
                                ? 'bg-[#22d3ee] text-[#04212a] font-extrabold shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                                : isMissed
                                  ? 'text-[#64748b]/60'
                                  : isLight
                                    ? 'text-[#0f172a] hover:bg-[#e2e8f0]/60'
                                    : 'text-[#e2e8f0] hover:bg-white/5'
                          }`}
                        >
                          {isChecked ? '✓' : d}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleClaimDaily()}
                disabled={checkedIn || loading}
                className={`w-full h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
                  checkedIn
                    ? isLight
                      ? 'bg-[#e2e8f0]/70 text-[#64748b] cursor-not-allowed'
                      : 'bg-white/5 text-[#64748b] border border-white/10 cursor-not-allowed'
                    : 'bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] shadow-[0_8px_20px_-6px_rgba(14,165,173,0.55)] cursor-pointer'
                }`}
              >
                {loading ? 'Đang nhận...' : checkedIn ? 'Đã điểm danh hôm nay' : `Điểm danh ngay (+${dailyReward} Vcoin)`}
              </button>
            </div>

            {/* RIGHT COLUMN: Cumulative Streak Mission & Milestones */}
            <div
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 ${
                isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-[#0f1623] border-white/10'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold">Nhiệm vụ tích lũy</div>
                    <div className={`text-[11px] mt-0.5 ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                      Hoàn thành tối thiểu <strong>3/4</strong> nhiệm vụ mỗi ngày để giữ chuỗi (
                      {streakSyncing ? 'đang đồng bộ...' : `${completedMissionsCount}/4`})
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0 ${
                      isLight
                        ? 'bg-amber-50 text-amber-700 border-amber-300'
                        : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                    }`}
                  >
                    🔥 {streakStatus.streakDays} ngày
                  </span>
                </div>

                {/* Daily Mission Progress Cards */}
                {streakStatus.config.streakEnabled ? (
                  <div className="space-y-2">
                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isLight ? 'bg-white border-[#e2e8f0]' : 'bg-[#161f30] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">1. Điểm danh hàng ngày</span>
                        <span
                          className={`pv-mono font-extrabold ${
                            dailyDone ? 'text-emerald-500' : isLight ? 'text-[#076f77]' : 'text-[#22d3ee]'
                          }`}
                        >
                          {dailyDone ? '1/1 ✓' : '0/1'}
                        </span>
                      </div>
                      <div className={`h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#e2e8f0]' : 'bg-white/10'}`}>
                        <div
                          className={`h-full rounded-full transition-all ${dailyDone ? 'bg-emerald-500' : 'bg-[#22d3ee]'}`}
                          style={{ width: dailyDone ? '100%' : '0%' }}
                        />
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isLight ? 'bg-white border-[#e2e8f0]' : 'bg-[#161f30] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">2. Tạo ảnh AI hôm nay</span>
                        <span
                          className={`pv-mono font-extrabold ${
                            imgDone ? 'text-emerald-500' : isLight ? 'text-[#076f77]' : 'text-[#22d3ee]'
                          }`}
                        >
                          {streakStatus.todayImages}/{reqImages} {imgDone ? '✓' : ''}
                        </span>
                      </div>
                      <div className={`h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#e2e8f0]' : 'bg-white/10'}`}>
                        <div
                          className={`h-full rounded-full transition-all ${imgDone ? 'bg-emerald-500' : 'bg-[#22d3ee]'}`}
                          style={{ width: `${pctImg}%` }}
                        />
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isLight ? 'bg-white border-[#e2e8f0]' : 'bg-[#161f30] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">3. Tạo video AI hôm nay</span>
                        <span
                          className={`pv-mono font-extrabold ${
                            vidDone ? 'text-emerald-500' : isLight ? 'text-[#076f77]' : 'text-[#22d3ee]'
                          }`}
                        >
                          {streakStatus.todayVideos}/{reqVideos} {vidDone ? '✓' : ''}
                        </span>
                      </div>
                      <div className={`h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#e2e8f0]' : 'bg-white/10'}`}>
                        <div
                          className={`h-full rounded-full transition-all ${vidDone ? 'bg-emerald-500' : 'bg-[#22d3ee]'}`}
                          style={{ width: `${pctVid}%` }}
                        />
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isLight ? 'bg-white border-[#e2e8f0]' : 'bg-[#161f30] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">4. Tiêu phí Vcoin hôm nay</span>
                        <span
                          className={`pv-mono font-extrabold ${
                            spendDone ? 'text-emerald-500' : isLight ? 'text-[#076f77]' : 'text-[#22d3ee]'
                          }`}
                        >
                          {streakStatus.todaySpentVcoin.toLocaleString('vi-VN')}/{reqSpend.toLocaleString('vi-VN')} VC {spendDone ? '✓' : ''}
                        </span>
                      </div>
                      <div className={`h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-[#e2e8f0]' : 'bg-white/10'}`}>
                        <div
                          className={`h-full rounded-full transition-all ${spendDone ? 'bg-emerald-500' : 'bg-[#22d3ee]'}`}
                          style={{ width: `${pctSpend}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`rounded-xl border p-3 text-xs ${isLight ? 'bg-white border-[#e2e8f0] text-[#475569]' : 'bg-[#161f30] border-white/10 text-[#94a3b8]'}`}>
                    Nhiệm vụ tích lũy hiện đang tạm tắt bởi Admin.
                  </div>
                )}

                {/* Milestones List */}
                <div className="space-y-1.5">
                  <div className={`text-[10.5px] font-extrabold uppercase tracking-wider ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                    Mốc thưởng tích lũy
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {streakStatus.config.milestones.map((m) => {
                      const unlocked =
                        streakStatus.streakDays >= m.days || streakStatus.claimedMilestones.includes(m.days);
                      return (
                        <div
                          key={m.days}
                          className={`rounded-xl border p-2 text-center flex flex-col items-center gap-1 ${
                            unlocked
                              ? isLight
                                ? 'bg-[#d6f0f3] border-[#076f77]/40 text-[#076f77]'
                                : 'bg-[#0e2a38] border-[#22d3ee]/45 text-[#22d3ee]'
                              : isLight
                                ? 'bg-white border-[#e2e8f0] text-[#475569]'
                                : 'bg-[#161f30] border-white/10 text-[#94a3b8]'
                          }`}
                        >
                          <span className="text-[10px] font-bold">{unlocked ? '✓' : '🔒'}</span>
                          <span className="text-[10.5px] font-extrabold">{m.days} ngày</span>
                          <span className="text-[10px] font-black pv-mono">+{m.rewardVcoin} VC</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {streakStatus.config.streakEnabled && (
                <button
                  type="button"
                  onClick={() => void handleClaimStreak()}
                  disabled={!missionReady || claimingStreak}
                  className={`w-full h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all ${
                    streakStatus.checkedStreakToday
                      ? isLight
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 cursor-default'
                      : missionReady
                        ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-lg cursor-pointer'
                        : isLight
                          ? 'bg-[#e2e8f0]/70 text-[#64748b] cursor-not-allowed'
                          : 'bg-white/5 text-[#64748b] border border-white/10 cursor-not-allowed'
                  }`}
                >
                  {claimingStreak
                    ? 'Đang xác nhận...'
                    : streakStatus.checkedStreakToday
                      ? '✓ Đã điểm danh tích lũy hôm nay'
                      : missionReady
                        ? 'Điểm danh tích lũy ngay'
                        : `Hoàn thành 3/4 nhiệm vụ để điểm danh (${completedMissionsCount}/4)`}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
