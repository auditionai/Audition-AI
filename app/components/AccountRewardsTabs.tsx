import React, { useMemo, useState } from 'react';
import type { ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { Preview10ModalPortal } from './ModalPortal';
import {
  claimReferralMilestoneReward,
  claimTopupMilestoneReward,
  type RewardsSummaryResponse,
} from '../../services/rewardsService';

const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mo}/${yyyy}`;
};

const fmtTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const fmtDateTime = (iso?: string | null) => {
  if (!iso) return '—';
  return `${fmtTime(iso)} ${fmtDate(iso)}`;
};

interface TopupTabProps {
  summary: RewardsSummaryResponse | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (view: ViewId) => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const AccountTopupTab: React.FC<TopupTabProps> = ({
  summary,
  loading,
  onRefresh,
  onNavigate,
  notify,
}) => {
  const milestones = summary?.topupConfig.milestones || [];
  const totalPaidVnd = summary?.topupStats.totalPaidVnd ?? 0;
  const totalSavedVnd = summary?.topupStats.totalSavedVnd ?? 0;
  const paidCount = summary?.topupStats.paidCount ?? 0;
  const claims = summary?.topupClaims || [];
  const payments = summary?.paymentHistory || [];

  const [selectedKey, setSelectedKey] = useState<string>('');
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  const claimedSet = useMemo(() => new Set(claims.map((c) => c.milestone_key)), [claims]);

  const highestMilestone = milestones.length > 0 ? milestones[milestones.length - 1] : null;
  const highestPct = highestMilestone
    ? Math.min(100, Math.round((totalPaidVnd / highestMilestone.thresholdVnd) * 100))
    : 0;
  const highestRemain = highestMilestone
    ? Math.max(0, highestMilestone.thresholdVnd - totalPaidVnd)
    : 0;

  const activeMilestone = useMemo(() => {
    if (selectedKey) {
      const found = milestones.find((m) => m.key === selectedKey);
      if (found) return found;
    }
    const nextUnclaimed = milestones.find((m) => totalPaidVnd < m.thresholdVnd || !claimedSet.has(m.key));
    return nextUnclaimed || milestones[0] || null;
  }, [milestones, selectedKey, totalPaidVnd, claimedSet]);

  const activePct = activeMilestone
    ? Math.min(100, Math.round((totalPaidVnd / activeMilestone.thresholdVnd) * 100))
    : 0;
  const activeRemain = activeMilestone
    ? Math.max(0, activeMilestone.thresholdVnd - totalPaidVnd)
    : 0;
  const activeUnlocked = activeMilestone ? totalPaidVnd >= activeMilestone.thresholdVnd : false;
  const activeClaimed = activeMilestone ? claimedSet.has(activeMilestone.key) : false;

  const totalPages = Math.max(1, Math.ceil(payments.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedPayments = payments.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleClaimMilestone = async (milestoneKey: string) => {
    if (claimingKey) return;
    setClaimingKey(milestoneKey);
    try {
      const res = await claimTopupMilestoneReward(milestoneKey);
      notify(`Đã nhận +${res.rewardVcoin.toLocaleString('vi-VN')} Vcoin thưởng mốc nạp!`, 'success');
      await onRefresh();
    } catch (err: any) {
      notify(err?.message || 'Không thể nhận thưởng mốc nạp.', 'error');
    } finally {
      setClaimingKey(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
        Đang tải thống kê nạp tiền &amp; mốc thưởng...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Row 1: 4 Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="tst-card rounded-2xl p-4 sm:p-5 space-y-1">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
            Tổng đã nạp
          </div>
          <div className="text-xl sm:text-2xl font-extrabold pv-mono text-[var(--pv-text)]">
            {totalPaidVnd.toLocaleString('vi-VN')}đ
          </div>
          <div className="text-[11px] text-[var(--pv-muted)]">
            {summary?.topupStats.firstPaidAt ? `Từ ${fmtDateTime(summary.topupStats.firstPaidAt)}` : 'Chưa có đơn thành công'}
          </div>
        </div>

        <div className="tst-card rounded-2xl p-4 sm:p-5 space-y-1">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
            Số đơn thành công
          </div>
          <div className="text-xl sm:text-2xl font-extrabold pv-mono text-[var(--pv-text)]">
            {paidCount}
          </div>
          <div className="text-[11px] text-[var(--pv-muted)]">Chỉ tính đơn đã thanh toán</div>
        </div>

        <div className="tst-card rounded-2xl p-4 sm:p-5 space-y-1">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
            Lần nạp gần nhất
          </div>
          <div className="text-xl sm:text-2xl font-extrabold pv-mono text-[var(--pv-text)]">
            {fmtDate(summary?.topupStats.lastPaidAt)}
          </div>
          <div className="text-[11px] text-[var(--pv-muted)]">
            {summary?.topupStats.lastPaidAt ? `lúc ${fmtTime(summary.topupStats.lastPaidAt)}` : '—'}
          </div>
        </div>

        <div className="tst-card rounded-2xl p-4 sm:p-5 space-y-1 border-emerald-500/35">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Số tiền tiết kiệm
          </div>
          <div className="text-xl sm:text-2xl font-extrabold pv-mono text-emerald-600 dark:text-emerald-400">
            {totalSavedVnd.toLocaleString('vi-VN')}đ
          </div>
          <div className="text-[11px] text-[var(--pv-muted)]">Giảm qua mã giảm giá khi nạp</div>
        </div>
      </div>

      {/* Row 2: Top-up Milestones */}
      {summary?.topupConfig.enabled !== false && milestones.length > 0 && (
        <section className="tst-card rounded-2xl p-4 sm:p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <PvIcon name="award" previewId="preview10" size={16} className="text-[#0891b2]" />
              <h2 className="text-sm font-extrabold text-[var(--pv-text)]">Thưởng mốc nạp</h2>
            </div>
            <p className="text-xs text-[var(--pv-muted)] mt-0.5">
              Đơn đã thanh toán được cộng dồn tự động. Khi chạm mốc, bấm Nhận thưởng để cộng Vcoin vào ví.
            </p>
          </div>

          {highestMilestone && (
            <div className="relative overflow-hidden rounded-2xl border border-[#0ea5ad]/35 bg-gradient-to-br from-[#0ea5ad]/14 via-[var(--pv-panel)] to-transparent p-4 sm:p-5 space-y-3">
              <div className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-cyan-400/15 blur-2xl" />
              <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#0891b2]">
                <PvIcon name="award" previewId="preview10" size={13} />
                <span>Mốc thưởng cao nhất</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-extrabold pv-mono text-[var(--pv-text)]">
                  +{highestMilestone.rewardVcoin.toLocaleString('vi-VN')}
                </span>
                <span className="text-sm font-bold text-[#0891b2]">Vcoin</span>
              </div>
              <div className="text-xs text-[var(--pv-muted)]">
                Nạp {highestMilestone.thresholdVnd.toLocaleString('vi-VN')}đ
              </div>
              <div className="space-y-1.5">
                <div className="relative h-2 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#0891b2] transition-all"
                    style={{ width: `${Math.max(2, highestPct)}%` }}
                  />
                </div>
                <div className="text-[11px] text-[var(--pv-muted)] pv-mono">
                  Đã đạt {highestPct}% · còn {highestRemain.toLocaleString('vi-VN')}đ nữa
                </div>
              </div>
            </div>
          )}

          {/* Milestones Horizontal Connected Timeline (tramsangtao style) */}
          <div className="overflow-x-auto pb-2">
            <div className="flex items-start min-w-[720px] pt-2 pb-1 px-2">
              {milestones.map((m, idx) => {
                const mPct = Math.min(100, Math.round((totalPaidVnd / m.thresholdVnd) * 100));
                const isClaimed = claimedSet.has(m.key);
                const isUnlocked = totalPaidVnd >= m.thresholdVnd;
                const isSelected = activeMilestone?.key === m.key;
                const prevUnlocked = idx > 0 ? totalPaidVnd >= milestones[idx - 1].thresholdVnd : false;
                const radius = 21;
                const circumference = 2 * Math.PI * radius;
                const strokeDashoffset = circumference - (mPct / 100) * circumference;

                return (
                  <div key={m.key} className="flex-1 min-w-[130px] relative flex flex-col items-center">
                    {/* Left connector line */}
                    {idx > 0 && (
                      <div
                        className={`absolute top-[26px] right-1/2 left-0 h-[2px] -translate-y-1/2 ${
                          prevUnlocked || isUnlocked || isClaimed
                            ? 'bg-gradient-to-r from-emerald-400 to-cyan-500'
                            : 'bg-[var(--pv-border)]'
                        }`}
                      />
                    )}
                    {/* Right connector line */}
                    {idx < milestones.length - 1 && (
                      <div
                        className={`absolute top-[26px] left-1/2 right-0 h-[2px] -translate-y-1/2 ${
                          isUnlocked || isClaimed
                            ? 'bg-gradient-to-r from-emerald-400 to-cyan-500'
                            : 'bg-[var(--pv-border)]'
                        }`}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedKey(m.key)}
                      className="relative z-10 flex flex-col items-center gap-2 text-center group cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`relative w-[52px] h-[52px] rounded-full flex items-center justify-center transition-all ${
                          isSelected ? 'ring-4 ring-cyan-500/20 scale-105' : 'group-hover:scale-105'
                        }`}
                      >
                        {isClaimed || isUnlocked ? (
                          <div
                            className={`w-11 h-11 rounded-full flex items-center justify-center shadow-md ${
                              isClaimed
                                ? 'bg-emerald-500 text-white'
                                : 'bg-cyan-600 text-white'
                            }`}
                          >
                            <PvIcon name="check" previewId="preview10" size={18} />
                          </div>
                        ) : (
                          <div className="relative w-12 h-12 rounded-full bg-[var(--pv-surface)] flex items-center justify-center">
                            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                              <circle
                                cx="24"
                                cy="24"
                                r={radius}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                className="text-[var(--pv-border)]"
                              />
                              <circle
                                cx="24"
                                cy="24"
                                r={radius}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                className={isSelected ? 'text-cyan-500' : 'text-cyan-600/80'}
                              />
                            </svg>
                            <span className="absolute inset-0 flex items-center justify-center text-[10.5px] font-extrabold pv-mono text-[var(--pv-text)]">
                              {mPct}%
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-0.5 px-1">
                        <div
                          className={`text-xs font-extrabold line-clamp-1 ${
                            isSelected ? 'text-[#0891b2]' : 'text-[var(--pv-text)]'
                          }`}
                        >
                          {m.label}
                        </div>
                        <div className="text-[11px] text-[var(--pv-muted)] pv-mono">
                          {m.thresholdVnd.toLocaleString('vi-VN')}đ
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold pv-mono border ${
                          isClaimed
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                            : isSelected
                              ? 'tst-selected-soft'
                              : 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-text)]'
                        }`}
                      >
                        <PvIcon name="gift" previewId="preview10" size={11} />
                        <span>+{m.rewardVcoin.toLocaleString('vi-VN')} VC</span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Milestone Detail Card */}
          {activeMilestone && (
            <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#0891b2]">
                    ↑ Mốc được chọn ở trên
                  </div>
                  <div className="text-sm font-extrabold text-[var(--pv-text)] mt-0.5">
                    {activeMilestone.label} · Nạp {activeMilestone.thresholdVnd.toLocaleString('vi-VN')}đ
                    {activeMilestone.periodDays > 0 ? ` trong ${activeMilestone.periodDays} ngày` : ''}
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 self-start sm:self-auto ${
                    activeClaimed
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                      : activeUnlocked
                        ? 'tst-selected-soft'
                        : 'border-[var(--pv-border)] bg-[var(--pv-surface)] text-[var(--pv-muted)]'
                  }`}
                >
                  <PvIcon name={activeClaimed ? 'check' : 'clock'} previewId="preview10" size={12} />
                  <span>{activeClaimed ? 'Đã nhận thưởng' : activeUnlocked ? 'Đủ điều kiện nhận' : 'Đang tích lũy'}</span>
                </span>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-[#0ea5ad]/30 bg-gradient-to-r from-[#0ea5ad]/12 via-[var(--pv-surface)] to-transparent p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#0891b2]">
                    <PvIcon name="gift" previewId="preview10" size={12} />
                    <span>Thưởng khi chạm mốc</span>
                  </div>
                  <div className="text-2xl sm:text-3xl font-extrabold pv-mono text-[var(--pv-text)] mt-0.5">
                    +{activeMilestone.rewardVcoin.toLocaleString('vi-VN')}{' '}
                    <span className="text-sm font-bold text-[#0891b2]">Vcoin</span>
                  </div>
                </div>
                {activeUnlocked && !activeClaimed ? (
                  <button
                    type="button"
                    disabled={claimingKey === activeMilestone.key}
                    onClick={() => void handleClaimMilestone(activeMilestone.key)}
                    className="tst-btn-teal h-10 px-5 text-xs font-extrabold cursor-pointer disabled:opacity-60 relative z-10"
                  >
                    {claimingKey === activeMilestone.key
                      ? 'Đang nhận...'
                      : `Nhận +${activeMilestone.rewardVcoin.toLocaleString('vi-VN')} Vcoin`}
                  </button>
                ) : (
                  <div className="hidden sm:flex items-center justify-center opacity-15 pointer-events-none">
                    <PvIcon name="gift" previewId="preview10" size={44} />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold pv-mono">
                  <span className="text-[var(--pv-text)] text-sm font-extrabold">
                    {totalPaidVnd.toLocaleString('vi-VN')}đ
                  </span>
                  <span className="text-[#0891b2]">{activePct}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2dd4bf] to-[#0891b2] transition-all"
                    style={{ width: `${activePct}%` }}
                  />
                </div>
                <div className="text-[11px] text-[var(--pv-muted)]">
                  {activeUnlocked
                    ? 'Đã đạt mốc tích lũy này.'
                    : `Còn ${activeRemain.toLocaleString('vi-VN')}đ để chạm mốc.`}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Row 3: Top-up History */}
      <section className="tst-card rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--pv-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <PvIcon name="card" previewId="preview10" size={16} className="text-[#0891b2]" />
            <h2 className="text-sm font-extrabold text-[var(--pv-text)]">Lịch sử nạp</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('topup')}
            className="tst-btn-cyan h-9 px-3.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>+ Nạp thêm</span>
          </button>
        </div>

        {pagedPayments.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--pv-muted)]">
            Bạn chưa có giao dịch nạp tiền nào.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5 p-3">
              {pagedPayments.map((p) => {
                const isPaid = p.status === 'paid';
                const isCancelled = p.status === 'cancelled' || p.status === 'failed';
                const saved = Number(p.discount_amount_vnd || 0);
                return (
                  <div
                    key={`m-pay-${p.id}`}
                    className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="pv-mono text-xs font-bold text-[var(--pv-text)] truncate">
                        #{p.order_code || p.id.slice(0, 10)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                          isPaid
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                            : isCancelled
                              ? 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]'
                              : 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        {isPaid ? '✓ Thành công' : isCancelled ? 'Đã hủy' : 'Đang chờ'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0891b2] pv-mono">
                        +{Number(p.vcoin_received || 0).toLocaleString('vi-VN')} Vcoin
                      </span>
                      <span className="pv-mono font-extrabold text-[var(--pv-text)]">
                        {Number(p.amount_vnd || 0).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--pv-muted)] pt-1 border-t border-[var(--pv-border)]/60">
                      <span className="pv-mono">{fmtDateTime(p.paid_at || p.created_at)}</span>
                      {saved > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold pv-mono">
                          Tiết kiệm {saved.toLocaleString('vi-VN')}đ
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                    <th className="py-3 px-4">Mã đơn</th>
                    <th className="py-3 px-3">Vcoin nhận</th>
                    <th className="py-3 px-3">Thời gian</th>
                    <th className="py-3 px-3">Trạng thái</th>
                    <th className="py-3 px-3 text-right">Giảm giá</th>
                    <th className="py-3 px-4 text-right">Số tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pv-border)] text-xs">
                  {pagedPayments.map((p) => {
                    const isPaid = p.status === 'paid';
                    const isCancelled = p.status === 'cancelled' || p.status === 'failed';
                    const saved = Number(p.discount_amount_vnd || 0);
                    return (
                      <tr key={p.id} className="hover:bg-[var(--pv-panel)]/50 transition">
                        <td className="py-3 px-4 pv-mono text-[11.5px] text-[var(--pv-muted)]">
                          {p.order_code || p.id.slice(0, 12)}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#0891b2] pv-mono">
                          +{Number(p.vcoin_received || 0).toLocaleString('vi-VN')} VC
                        </td>
                        <td className="py-3 px-3 pv-mono text-[11px] text-[var(--pv-muted)]">
                          {fmtDateTime(p.paid_at || p.created_at)}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              isPaid
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                                : isCancelled
                                  ? 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]'
                                  : 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-300'
                            }`}
                          >
                            {isPaid ? '✓ Thành công' : isCancelled ? 'Đã hủy' : 'Đang chờ'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right pv-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          {saved > 0 ? `-${saved.toLocaleString('vi-VN')}đ` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right pv-mono font-extrabold text-[var(--pv-text)]">
                          {Number(p.amount_vnd || 0).toLocaleString('vi-VN')}đ
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[var(--pv-border)] flex items-center justify-between text-xs text-[var(--pv-muted)]">
                <span>
                  Trang <strong className="text-[var(--pv-text)]">{safePage}</strong> / {totalPages} · {payments.length} đơn
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((x) => Math.max(1, x - 1))}
                    className="px-3 py-1 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] disabled:opacity-40 cursor-pointer"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((x) => Math.min(totalPages, x + 1))}
                    className="px-3 py-1 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] disabled:opacity-40 cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

interface ReferralTabProps {
  summary: RewardsSummaryResponse | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const AccountReferralTab: React.FC<ReferralTabProps> = ({
  summary,
  loading,
  onRefresh,
  notify,
}) => {
  const [policyOpen, setPolicyOpen] = useState(false);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);

  const cfg = summary?.referralConfig;
  const stats = summary?.referralStats;
  const rewards = summary?.referralRewards || [];

  const referralUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://auditionai.io.vn';
    const code = summary?.referralCode || '';
    return code ? `${origin}/?ref=${code}` : origin;
  }, [summary?.referralCode]);

  const claimedSources = useMemo(() => new Set(rewards.map((r) => `${r.reward_type}:${r.source_key}`)), [rewards]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      notify('Đã sao chép link giới thiệu!', 'success');
    } catch {
      notify('Không thể sao chép tự động, vui lòng copy thủ công.', 'warning');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Audition AI — Tạo ảnh & Video AI 3D',
          text: 'Tham gia Audition AI qua link của mình để nhận ưu đãi sáng tạo ngay!',
          url: referralUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy();
  };

  const handleClaimReferralReward = async (milestoneKey: string) => {
    if (claimingKey) return;
    setClaimingKey(milestoneKey);
    try {
      const res = await claimReferralMilestoneReward(milestoneKey);
      notify(`Đã nhận +${res.rewardVcoin.toLocaleString('vi-VN')} Vcoin thưởng giới thiệu!`, 'success');
      await onRefresh();
    } catch (err: any) {
      notify(err?.message || 'Không thể nhận thưởng giới thiệu.', 'error');
    } finally {
      setClaimingKey(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
        Đang tải thông tin giới thiệu &amp; hoa hồng...
      </div>
    );
  }

  const commissionPercent = cfg?.commissionPercent ?? 10;
  const monthlyTarget = cfg?.monthlyTargetCount ?? 10;
  const monthlyBonus = cfg?.monthlyBonusVcoin ?? 100;
  const thisMonthInvites = stats?.thisMonthReferredCount ?? 0;
  const canClaimMonthly =
    thisMonthInvites >= monthlyTarget && monthlyBonus > 0 && !stats?.monthlyBonusClaimed;

  return (
    <div className="space-y-5">
      {/* Hero Referral Card */}
      <section className="tst-card rounded-2xl p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center gap-4">
            <div className="shrink-0">
              <div className="text-4xl sm:text-5xl font-extrabold pv-display text-[#0891b2]">
                {commissionPercent}%
              </div>
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)] mt-1">
                Hoa hồng trọn đời
              </div>
            </div>
            <div className="space-y-2.5">
              <p className="text-xs sm:text-[13px] text-[var(--pv-muted)] leading-relaxed">
                Mời bạn bè dùng Audition AI. Mỗi lần họ thanh toán gói nạp, bạn nhận{' '}
                <strong className="text-[#0891b2]">{commissionPercent}% giá trị bằng Vcoin</strong> — tự động cộng vào số dư, không giới hạn số lần.
              </p>
              <button
                type="button"
                onClick={() => setPolicyOpen(true)}
                className="px-3 py-1.5 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#0891b2] text-xs font-bold text-[var(--pv-text)] inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <PvIcon name="shield" previewId="preview10" size={13} className="text-[#0891b2]" />
                <span>Chính sách nhận thưởng</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
              Link giới thiệu của bạn
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] p-1.5 pl-3">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--pv-muted)] shrink-0">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span className="flex-1 min-w-0 text-xs pv-mono text-[var(--pv-text)] truncate">
                {referralUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                title="Sao chép link giới thiệu"
                aria-label="Sao chép link giới thiệu"
                className="tst-btn-cyan h-9 px-3 sm:px-4 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                </svg>
                <span className="hidden sm:inline">Copy</span>
              </button>
            </div>
            <p className="text-[11px] text-[var(--pv-muted)]">
              Chia sẻ link — hoa hồng cộng <strong className="text-[var(--pv-text)]">tự động</strong> mỗi khi bạn bè thanh toán.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="text-[11px] text-[var(--pv-muted)]">Chia sẻ ngay:</span>
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="tst-btn-cyan px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
                  <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
                </svg>
                <span>Chia sẻ</span>
              </button>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralUrl)}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#0891b2] text-xs font-bold text-[var(--pv-text)] inline-flex items-center gap-1.5 transition"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
                </svg>
                <span>Facebook</span>
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(referralUrl)}&text=${encodeURIComponent('Tham gia Audition AI tạo ảnh & video AI 3D!')}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#0891b2] text-xs font-bold text-[var(--pv-text)] inline-flex items-center gap-1.5 transition"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m22 2-7 20-4-9-9-4Z" />
                  <path d="M22 2 11 13" />
                </svg>
                <span>Telegram</span>
              </a>
              <a
                href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(referralUrl)}&text=${encodeURIComponent('Tham gia Audition AI tạo ảnh & video AI 3D!')}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[#0891b2] text-xs font-bold text-[var(--pv-text)] inline-flex items-center gap-1.5 transition"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span>X</span>
              </a>
            </div>
          </div>
        </div>

        {/* 3 Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-1">
            <div className="text-xs font-semibold text-[var(--pv-muted)]">Bạn bè đã mời</div>
            <div className="text-2xl font-extrabold pv-mono text-[var(--pv-text)]">
              {stats?.totalReferredCount ?? 0}
            </div>
            <div className="text-[11px] text-[var(--pv-muted)]">
              đăng ký qua link ({stats?.paidReferredCount ?? 0} đã nạp)
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 space-y-1">
            <div className="text-xs font-semibold text-[var(--pv-muted)]">Vcoin đã nhận</div>
            <div className="text-2xl font-extrabold pv-mono text-[var(--pv-text)]">
              {(stats?.totalReferralVcoin ?? 0).toLocaleString('vi-VN')}
            </div>
            <div className="text-[11px] text-[var(--pv-muted)]">đã cộng vào số dư</div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[#0ea5ad]/40 bg-[var(--pv-accent-soft)]/40 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0891b2]">Thưởng tháng này</span>
              <span className="text-[10.5px] font-bold pv-mono text-[var(--pv-muted)]">
                {thisMonthInvites}/{monthlyTarget} bạn
              </span>
            </div>
            <div className="text-2xl font-extrabold pv-mono text-[#0891b2]">
              {(stats?.thisMonthReferralVcoin ?? 0).toLocaleString('vi-VN')} VC
            </div>
            {canClaimMonthly ? (
              <button
                type="button"
                disabled={claimingKey === 'monthly_bonus'}
                onClick={() => void handleClaimReferralReward('monthly_bonus')}
                className="tst-btn-teal w-full h-8 text-[11px] font-extrabold cursor-pointer"
              >
                {claimingKey === 'monthly_bonus' ? 'Đang nhận...' : `Nhận thưởng tháng (+${monthlyBonus} VC)`}
              </button>
            ) : (
              <div className="text-[11px] text-[var(--pv-muted)]">
                {stats?.monthlyBonusClaimed
                  ? `✓ Đã nhận thưởng tháng (+${monthlyBonus} VC)`
                  : `Mời đủ ${monthlyTarget} bạn trong tháng nhận +${monthlyBonus} VC`}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Referral Milestones */}
      {cfg && cfg.milestones.length > 0 && (
        <section className="tst-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-[var(--pv-text)]">Mốc thưởng giới thiệu</h2>
            <p className="text-xs text-[var(--pv-muted)] mt-0.5">
              Đạt đủ cả số bạn đã mời và số bạn đã nạp gói để nhận thêm Vcoin thưởng.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {cfg.milestones.map((m) => {
              const totalInv = stats?.totalReferredCount ?? 0;
              const paidInv = stats?.paidReferredCount ?? 0;
              const claimed = claimedSources.has(`milestone:${m.key}`);
              const eligible = totalInv >= m.requiredInvites && paidInv >= m.requiredPaidInvites;
              return (
                <div
                  key={m.key}
                  className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[var(--pv-text)]">{m.label}</span>
                      <span className="px-2.5 py-0.5 rounded-full tst-selected-soft text-[11px] font-extrabold pv-mono">
                        +{m.rewardVcoin} VC
                      </span>
                    </div>
                    <div className="text-[11.5px] text-[var(--pv-muted)]">
                      Cần {m.requiredInvites} bạn đăng ký ({totalInv}/{m.requiredInvites}) ·{' '}
                      {m.requiredPaidInvites} bạn nạp gói ({paidInv}/{m.requiredPaidInvites})
                    </div>
                  </div>
                  {claimed ? (
                    <div className="h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold flex items-center justify-center">
                      ✓ Đã nhận thưởng
                    </div>
                  ) : eligible ? (
                    <button
                      type="button"
                      disabled={claimingKey === m.key}
                      onClick={() => void handleClaimReferralReward(m.key)}
                      className="tst-btn-teal h-9 text-xs font-extrabold cursor-pointer"
                    >
                      {claimingKey === m.key ? 'Đang nhận...' : `Nhận +${m.rewardVcoin} VC`}
                    </button>
                  ) : (
                    <div className="h-9 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] text-[var(--pv-muted)] text-xs font-bold flex items-center justify-center">
                      Đang tích lũy
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Referral Rewards History */}
      <section className="tst-card rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--pv-border)] flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[var(--pv-text)]">Lịch sử hoa hồng &amp; thưởng</h2>
          <span className="text-xs text-[var(--pv-muted)] pv-mono">{rewards.length} lượt</span>
        </div>

        {rewards.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--pv-muted)]">
            Chưa có hoa hồng hoặc thưởng giới thiệu nào. Hãy chia sẻ link ngay!
          </div>
        ) : (
          <>
            <div className="md:hidden space-y-2.5 p-3">
              {rewards.map((r) => (
                <div
                  key={`m-ref-${r.id}`}
                  className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--pv-text)]">
                      {r.reward_type === 'commission'
                        ? 'Hoa hồng nạp'
                        : r.reward_type === 'monthly_bonus'
                          ? 'Thưởng tháng'
                          : 'Mốc giới thiệu'}
                    </span>
                    <span className="pv-mono text-sm font-extrabold text-emerald-500">
                      +{Number(r.reward_vcoin || 0).toLocaleString('vi-VN')} VC
                    </span>
                  </div>
                  {r.note && <p className="text-[11.5px] text-[var(--pv-muted)]">{r.note}</p>}
                  <div className="flex items-center justify-between text-[11px] text-[var(--pv-muted)] pt-1 border-t border-[var(--pv-border)]/60">
                    <span className="pv-mono">{fmtDateTime(r.created_at)}</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {r.status === 'credited' ? '✓ Đã cộng' : r.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                    <th className="py-3 px-4">Loại thưởng</th>
                    <th className="py-3 px-3">Chi tiết</th>
                    <th className="py-3 px-3">Thời gian</th>
                    <th className="py-3 px-3">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Vcoin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pv-border)] text-xs">
                  {rewards.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-bold text-[var(--pv-text)]">
                        {r.reward_type === 'commission'
                          ? 'Hoa hồng nạp'
                          : r.reward_type === 'monthly_bonus'
                            ? 'Thưởng tháng'
                            : 'Mốc giới thiệu'}
                      </td>
                      <td className="py-3 px-3 text-[var(--pv-muted)]">{r.note || '—'}</td>
                      <td className="py-3 px-3 pv-mono text-[11px] text-[var(--pv-muted)]">
                        {fmtDateTime(r.created_at)}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[11px] font-bold">
                          {r.status === 'credited' ? 'Đã cộng' : r.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right pv-mono font-extrabold text-emerald-500">
                        +{Number(r.reward_vcoin || 0).toLocaleString('vi-VN')} VC
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Policy Modal */}
      {policyOpen && (
        <Preview10ModalPortal>
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPolicyOpen(false)}
          >
            <div
              className="tst-card rounded-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--pv-border)] pb-3">
                <div>
                  <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                    Chính sách nhận thưởng giới thiệu
                  </h3>
                  <p className="text-xs text-[var(--pv-muted)] mt-0.5">
                    Điều kiện ghi nhận, cách tính hoa hồng và cách nhận thưởng mốc.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPolicyOpen(false)}
                  className="text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                >
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>

              <div className="space-y-3 text-xs text-[var(--pv-muted)] leading-relaxed">
                <div className="rounded-xl border border-[#0ea5ad]/35 bg-[var(--pv-panel)] p-3.5 space-y-1.5">
                  <div className="font-extrabold text-[#0891b2]">Hoa hồng {commissionPercent}% trọn đời</div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Bạn bè bấm link của bạn rồi đăng ký tài khoản mới sẽ được gắn vĩnh viễn là người bạn mời.</li>
                    <li>Mỗi lần người đó thanh toán gói nạp, bạn nhận {commissionPercent}% số Vcoin của gói đó, cộng thẳng vào số dư.</li>
                    <li>Không giới hạn số người mời, cũng không giới hạn số lần họ nạp gói.</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-500/35 bg-[var(--pv-panel)] p-3.5 space-y-1.5">
                  <div className="font-extrabold text-amber-600 dark:text-amber-300">Những trường hợp không được ghi nhận</div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Người đó đã có tài khoản từ trước — link chỉ gắn tại thời điểm đăng ký mới.</li>
                    <li>Tự mở link giới thiệu của chính mình.</li>
                    <li>Mã giới thiệu trong link sai hoặc không còn tồn tại.</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-emerald-500/35 bg-[var(--pv-panel)] p-3.5 space-y-1.5">
                  <div className="font-extrabold text-emerald-600 dark:text-emerald-300">Mốc thưởng &amp; Thưởng tháng</div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Mời đủ {monthlyTarget} bạn trong tháng để nhận thưởng tháng +{monthlyBonus} Vcoin.</li>
                    <li>Các mốc thưởng giới thiệu yêu cầu đạt đủ cả số người đăng ký và số người đã nạp gói.</li>
                    <li>Mỗi mốc chỉ nhận thưởng một lần.</li>
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--pv-border)]">
                <span className="text-[11px] text-[var(--pv-muted)]">Còn thắc mắc? Liên hệ hỗ trợ Audition AI.</span>
                <button
                  type="button"
                  onClick={() => setPolicyOpen(false)}
                  className="tst-btn-cyan h-9 px-4 text-xs font-extrabold cursor-pointer"
                >
                  Đã hiểu
                </button>
              </div>
            </div>
          </div>
        </Preview10ModalPortal>
      )}
    </div>
  );
};
