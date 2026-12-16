import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../services/supabaseClient';
import type { ViewId } from '../../types';

export const DANCE_ORDERS_OPEN_RESULTS_KEY = 'auditionai:dance-orders-open-results';
export const DANCE_ORDERS_OPEN_RESULTS_EVENT = 'auditionai:dance-orders-open-results';
const SEEN_STORAGE_PREFIX = 'auditionai:dance-completed-seen:v1:';
const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

interface CompletedDanceOrderSummary {
  id: string;
  created_at: string;
  result_video_url?: string | null;
}

const loadSeenIds = (userId: string): Set<string> => {
  if (typeof window === 'undefined' || !userId) return new Set();
  try {
    const raw = window.localStorage.getItem(`${SEEN_STORAGE_PREFIX}${userId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map((x) => String(x))) : new Set();
  } catch {
    return new Set();
  }
};

export const markCompletedDanceOrdersSeen = (userId: string, orderIds: string[]) => {
  if (typeof window === 'undefined' || !userId || orderIds.length === 0) return;
  try {
    const existing = loadSeenIds(userId);
    orderIds.forEach((id) => existing.add(String(id)));
    const trimmed = Array.from(existing).slice(-100);
    window.localStorage.setItem(`${SEEN_STORAGE_PREFIX}${userId}`, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
};

interface DanceOrderCompletedNotifierProps {
  isAuthenticated: boolean;
  resolvedThemeMode: 'light' | 'dark';
  onNavigate: (view: ViewId) => void;
}

export const DanceOrderCompletedNotifier: React.FC<DanceOrderCompletedNotifierProps> = ({
  isAuthenticated,
  resolvedThemeMode,
  onNavigate,
}) => {
  const [userId, setUserId] = useState<string | null>(null);
  const [unseenOrders, setUnseenOrders] = useState<CompletedDanceOrderSummary[]>([]);
  const [showTextPing, setShowTextPing] = useState(true);
  const [pingTick, setPingTick] = useState(0);

  // Periodically pop out the live text reminder ("Đơn Video AI của bạn đã hoàn thành") until clicked
  useEffect(() => {
    if (unseenOrders.length === 0) return;
    setShowTextPing(true);
    let hideTimer: number | null = null;

    const triggerPing = () => {
      setShowTextPing(true);
      setPingTick((t) => t + 1);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        setShowTextPing(false);
      }, 5500);
    };

    // Initial show for 5.5s, then re-pop every 12s
    hideTimer = window.setTimeout(() => setShowTextPing(false), 5500);
    const interval = window.setInterval(triggerPing, 12_000);

    return () => {
      window.clearInterval(interval);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [unseenOrders.length]);

  const checkCompletedOrders = useCallback(async (explicitUid?: string | null) => {
    if (!supabase || !isAuthenticated) {
      setUnseenOrders([]);
      return;
    }
    try {
      let uid = explicitUid || userId;
      if (!uid) {
        const { data: sessionData } = await supabase.auth.getSession();
        uid = sessionData?.session?.user?.id || null;
        if (uid) setUserId(uid);
      }
      if (!uid) return;

      const cutoffIso = new Date(Date.now() - RECENT_WINDOW_MS).toISOString();
      const { data, error } = await supabase
        .from('dance_video_jobs')
        .select('id, created_at, result_video_url, status')
        .eq('user_id', uid)
        .eq('status', 'completed')
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error || !Array.isArray(data)) return;

      const seen = loadSeenIds(uid);
      const unseen = data
        .filter((row: any) => row?.id && !seen.has(String(row.id)))
        .map((row: any) => ({
          id: String(row.id),
          created_at: String(row.created_at || ''),
          result_video_url: row.result_video_url || null,
        }));

      setUnseenOrders(unseen);
    } catch {
      // ignore transient network errors
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (!isAuthenticated || !supabase) {
      setUserId(null);
      setUnseenOrders([]);
      return;
    }

    let cancelled = false;
    let channel: any = null;

    const init = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData?.session?.user?.id || null;
      if (cancelled || !uid) return;
      setUserId(uid);
      await checkCompletedOrders(uid);

      // Realtime subscription so notification pops up the instant Admin completes the order
      channel = supabase
        .channel(`dance-order-completed-${uid}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'dance_video_jobs',
            filter: `user_id=eq.${uid}`,
          },
          (payload: any) => {
            if (payload?.new?.status === 'completed') {
              void checkCompletedOrders(uid);
            }
          },
        )
        .subscribe();
    };

    void init();

    const onVisibility = () => {
      if (!document.hidden) void checkCompletedOrders();
    };
    const pollTimer = window.setInterval(() => {
      if (!document.hidden) void checkCompletedOrders();
    }, 45_000);

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [checkCompletedOrders, isAuthenticated]);

  const handleOpenCompletedResults = () => {
    if (userId && unseenOrders.length > 0) {
      markCompletedDanceOrdersSeen(
        userId,
        unseenOrders.map((o) => o.id),
      );
    }
    setUnseenOrders([]);
    try {
      window.sessionStorage.setItem(DANCE_ORDERS_OPEN_RESULTS_KEY, '1');
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(DANCE_ORDERS_OPEN_RESULTS_EVENT));
    onNavigate('dance_video_orders');
  };

  if (!isAuthenticated || unseenOrders.length === 0) return null;

  const isLight = resolvedThemeMode === 'light';
  const count = unseenOrders.length;
  const latestOrderCode = `#${unseenOrders[0].id.slice(0, 8)}`;
  const pingMessage =
    pingTick % 2 === 0
      ? count === 1
        ? 'Đơn Video AI của bạn đã hoàn thành!'
        : `${count} đơn Video AI của bạn đã hoàn thành!`
      : `Đơn ${latestOrderCode} đã xong — Bấm để xem & tải video ngay!`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[64px] inset-x-3 lg:top-[72px] lg:left-auto lg:right-4 lg:w-[378px] z-[9997] flex flex-col items-end gap-2 animate-fade-in"
    >
      {/* Periodic attention text banner that pops out every 12s until clicked */}
      {showTextPing && (
        <button
          type="button"
          onClick={handleOpenCompletedResults}
          className={`w-full lg:w-auto max-w-full px-3.5 py-2 rounded-full border text-[11.5px] font-extrabold inline-flex items-center justify-center lg:justify-start gap-2 shadow-[0_10px_28px_-6px_rgba(16,185,129,0.55)] transition-all cursor-pointer animate-fade-in ${
            isLight
              ? 'bg-gradient-to-r from-emerald-500 via-[#0ea5ad] to-[#06b6d4] border-white/50 text-white'
              : 'bg-gradient-to-r from-emerald-500 via-[#0ea5ad] to-[#06b6d4] border-emerald-300/40 text-white'
          }`}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
          </span>
          <span className="truncate">{pingMessage}</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleOpenCompletedResults}
        className={`group relative w-full text-left overflow-hidden rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer ${
          isLight
            ? 'bg-white/96 border-emerald-400/70 text-[#0f172a] shadow-[0_16px_42px_-10px_rgba(16,185,129,0.38)]'
            : 'bg-[#0e1a28]/95 border-emerald-400/60 text-white shadow-[0_18px_46px_-10px_rgba(16,185,129,0.45)]'
        } backdrop-blur-xl`}
      >
        {/* Top glowing accent line */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-400 via-[#22d3ee] to-emerald-400"
        />

        <div className="flex items-center gap-3">
          {/* Animated video-done icon badge */}
          <div className="relative w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-400 via-[#0ea5ad] to-[#22d3ee] text-[#04212a] flex items-center justify-center shrink-0 shadow-[0_8px_20px_-6px_rgba(16,185,129,0.75)]">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="23 7 16 12 23 17 23 7" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-85" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-white" />
            </span>
          </div>

          {/* Copy */}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-emerald-500/18 border border-emerald-400/40 text-emerald-500 dark:text-emerald-300 text-[9.5px] font-extrabold uppercase tracking-wider">
                Hoàn thành
              </span>
              <span className={`text-[10.5px] pv-mono font-bold ${isLight ? 'text-[#64748b]' : 'text-slate-400'}`}>
                {count === 1 ? latestOrderCode : `${count} đơn mới`}
              </span>
            </div>
            <div className="pv-display text-[13px] sm:text-[13.5px] font-extrabold leading-snug">
              Video đặt làm AI đã xong!
            </div>
            <p className={`text-[11px] leading-snug ${isLight ? 'text-[#475569]' : 'text-slate-300'}`}>
              {count === 1
                ? 'Bấm vào thông báo này để xem và tải video hoàn thiện.'
                : `Bạn có ${count} đơn video AI đã hoàn thành. Bấm để xem kết quả.`}
            </p>
          </div>

          {/* Action pill */}
          <span
            style={{ color: '#04212a' }}
            className="shrink-0 h-8 px-3 rounded-full bg-gradient-to-r from-emerald-400 to-[#22d3ee] text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm group-hover:brightness-105 transition"
          >
            <span>Xem</span>
            <span className="transition-transform group-hover:translate-x-0.5">→</span>
          </span>
        </div>
      </button>
    </div>
  );
};
