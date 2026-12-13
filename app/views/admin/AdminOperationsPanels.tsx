import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  adminApproveTransaction,
  adminBulkApproveTransactions,
  adminBulkRejectTransactions,
  adminGiftcodeAction,
  adminRejectTransaction,
  deleteTransaction,
  forceRescueFailedQueueJobs,
  getAdminAccountLockDetails,
  getAdminQueueHealthReport,
  getAdminQueueJobDetail,
  getAdminQueueJobs,
  getAdminTransactions,
  getAdminTransactionsSummary,
  getAdminUserHistory,
  type AdminTransactionsSummary,
  getAdminUsers,
  getGiftcodeAbuseCases,
  resetAdminUserPassword,
  retryAdminQueueJob,
  runAdminQueueReconcile,
  stopAdminQueueJob,
  unlockAdminAccount,
  updateAdminQueueJobNote,
  updateAdminUserProfile,
  type GiftcodeAbuseCase,
} from '../../../services/economyService';
import { adminDanceVideoAction, getAdminDanceVideoData } from '../../../services/danceVideoService';
import { getUserImagesFromStorage, uploadFileToR2 } from '../../../services/storageService';
import { useNotification } from '../../../components/NotificationSystem';
import { getUserFriendlyErrorInfo } from '../../../shared/queueErrorClassifier';
import { AdminQueueJobDetailModal } from './AdminQueueJobDetailModal';
import { Preview10ModalPortal } from '../../components/ModalPortal';
import { UserAvatar } from '../../components/UserAvatar';
import type {
  AdminQueueHealthReport,
  AdminQueueJob,
  AdminQueueJobDetail,
  AdminQueueSummary,
  GeneratedImage,
  HistoryItem,
  Transaction,
  UserProfile,
} from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';

const formatTimeAgo = (iso?: string) => {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return 'Vừa xong';
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'Vừa xong';
  if (min < 60) return `${min} phút trước`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} giờ trước`;
  return `${Math.floor(hrs / 24)} ngày trước`;
};

const isTxCompleted = (st?: string) =>
  ['paid', 'completed', 'success', 'approved'].includes((st || '').toLowerCase());
const isTxFailed = (st?: string) =>
  ['failed', 'rejected', 'cancelled'].includes((st || '').toLowerCase());

/* -------------------------------------------------------------------------- */
/* 1. TRANSACTIONS PANEL                                                      */
/* -------------------------------------------------------------------------- */
export const TransactionsPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [rows, setRows] = useState<Transaction[]>([]);
  const [dbSummary, setDbSummary] = useState<AdminTransactionsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'today' | 'pending' | 'completed' | 'failed'>('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [data, summary] = await Promise.all([
        getAdminTransactions({ limit: 200, days: 30 }),
        getAdminTransactionsSummary().catch(() => null),
      ]);
      setRows(data || []);
      if (summary) setDbSummary(summary);
    } catch {
      notify('Không thể tải danh sách giao dịch.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const todayStart = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, []);

  const kpis = useMemo(() => {
    const pending = dbSummary ? dbSummary.pendingOrders : rows.filter((r) => r.status === 'pending').length;
    const completed = dbSummary ? dbSummary.completedOrders : rows.filter((r) => isTxCompleted(r.status)).length;
    const todayPaid = dbSummary
      ? dbSummary.todayPaidOrders
      : rows.filter((r) => isTxCompleted(r.status) && new Date(r.createdAt || 0).getTime() >= todayStart).length;
    const totalVnd = dbSummary
      ? dbSummary.totalRevenueVnd
      : rows.filter((r) => isTxCompleted(r.status)).reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const total = dbSummary ? dbSummary.totalOrders : rows.length;
    const uniquePayingUsers = dbSummary
      ? dbSummary.uniquePayingUsers
      : new Set(rows.filter((r) => isTxCompleted(r.status)).map((r) => r.userId).filter(Boolean)).size;
    const todayVnd = dbSummary
      ? dbSummary.todayRevenueVnd
      : rows
          .filter((r) => isTxCompleted(r.status) && new Date(r.createdAt || 0).getTime() >= todayStart)
          .reduce((sum, r) => sum + Number(r.amount || 0), 0);
    return { total, todayPaid, pending, completed, totalVnd, uniquePayingUsers, todayVnd };
  }, [rows, todayStart, dbSummary]);

  const filtered = rows.filter((tx) => {
    if (filter === 'pending' && tx.status !== 'pending') return false;
    if (filter === 'completed' && !isTxCompleted(tx.status)) return false;
    if (filter === 'failed' && !isTxFailed(tx.status)) return false;
    if (filter === 'today' && new Date(tx.createdAt || 0).getTime() < todayStart) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        (tx.userEmail || '').toLowerCase().includes(q) ||
        (tx.userName || '').toLowerCase().includes(q) ||
        (tx.code || '').toLowerCase().includes(q) ||
        (tx.id || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingFilteredIds = filtered.filter((r) => r.status === 'pending').map((r) => r.id);

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleBulkApprove = () => {
    if (!selectedIds.length) return;
    confirm({
      title: 'Duyệt hàng loạt',
      message: `Xác nhận duyệt ${selectedIds.length} đơn đang chờ và cộng Vcoin cho người dùng?`,
      confirmText: 'Duyệt tất cả',
      onConfirm: async () => {
        const res = await adminBulkApproveTransactions(selectedIds);
        if (res.success) {
          notify(`Đã duyệt ${res.count ?? selectedIds.length} giao dịch.`, 'success');
          setSelectedIds([]);
          void load();
        } else {
          notify(res.error || 'Lỗi duyệt hàng loạt.', 'error');
        }
      },
    });
  };

  const handleBulkReject = () => {
    if (!selectedIds.length) return;
    confirm({
      title: 'Từ chối hàng loạt',
      message: `Từ chối ${selectedIds.length} đơn đang chọn?`,
      isDanger: true,
      onConfirm: async () => {
        const res = await adminBulkRejectTransactions(selectedIds);
        if (res.success) {
          notify(`Đã từ chối ${res.count ?? selectedIds.length} giao dịch.`, 'success');
          setSelectedIds([]);
          void load();
        } else {
          notify(res.error || 'Lỗi từ chối hàng loạt.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* 6 Database-Wide KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { key: 'all' as const, label: 'Tổng đơn nạp (DB)', sub: 'Tất cả người dùng', val: kpis.total.toLocaleString('vi-VN') },
          { key: 'completed' as const, label: 'Đơn hoàn thành (DB)', sub: 'Đã thanh toán', val: kpis.completed.toLocaleString('vi-VN') },
          { key: 'completed' as const, label: 'Doanh thu hoàn thành', sub: 'Toàn bộ DB', val: `${kpis.totalVnd.toLocaleString('vi-VN')}đ` },
          { key: 'completed' as const, label: 'Người đã nạp tiền', sub: 'Tài khoản duy nhất', val: kpis.uniquePayingUsers.toLocaleString('vi-VN') },
          { key: 'today' as const, label: 'Nạp hôm nay', sub: `${kpis.todayVnd.toLocaleString('vi-VN')}đ`, val: kpis.todayPaid.toLocaleString('vi-VN') },
          { key: 'pending' as const, label: 'Đang chờ duyệt', sub: 'Cần xử lý', val: kpis.pending.toLocaleString('vi-VN') },
        ].map((c, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setFilter(c.key)}
            className={`tst-card rounded-2xl p-3.5 text-left transition cursor-pointer ${
              filter === c.key && (idx === 0 || idx === 1 || idx === 4 || idx === 5) ? 'border-[#22d3ee]/60' : ''
            }`}
          >
            <div className="text-[11px] font-semibold text-[var(--pv-muted)]">{c.label}</div>
            <div className="pv-display text-xl font-extrabold text-[var(--pv-text)] pv-mono mt-1 truncate">{c.val}</div>
            <div className="text-[10px] text-[var(--pv-dim)] mt-0.5 truncate">{c.sub}</div>
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="tst-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Tất cả'],
              ['today', 'Hôm nay'],
              ['pending', 'Chờ duyệt'],
              ['completed', 'Hoàn thành'],
              ['failed', 'Từ chối / Hủy'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                filter === id
                  ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                  : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm email, tên, mã đơn..."
            className="px-3.5 py-2 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)] outline-none w-56"
          />
          {selectedIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleBulkApprove}
                className="px-3 py-2 rounded-full text-xs font-bold bg-emerald-500 text-white cursor-pointer"
              >
                Duyệt ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={handleBulkReject}
                className="px-3 py-2 rounded-full text-xs font-bold bg-rose-500 text-white cursor-pointer"
              >
                Từ chối ({selectedIds.length})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="p-2 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)] cursor-pointer"
            title="Làm mới"
          >
            <PvIcon previewId="preview10" name="refresh" size={14} />
          </button>
        </div>
      </div>

      {/* Mobile Card List (matching clean mobile transaction layout) */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
            Đang tải giao dịch...
          </div>
        ) : filtered.length === 0 ? (
          <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
            Không có giao dịch nào phù hợp.
          </div>
        ) : (
          filtered.map((tx) => {
            const completed = isTxCompleted(tx.status);
            const busy = processingId === tx.id;
            const statusText = completed ? 'PAID' : tx.status === 'pending' ? 'PENDING' : 'FAILED';
            return (
              <div
                key={tx.id}
                className="tst-card rounded-2xl p-4 space-y-2.5 border border-[var(--pv-border)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[var(--pv-text)] truncate">
                      {tx.userName || '—'}
                    </div>
                    <div className="text-xs text-[var(--pv-muted)] truncate">{tx.userEmail}</div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                      completed
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : tx.status === 'pending'
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-rose-500/15 text-rose-500'
                    }`}
                  >
                    {statusText}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="text-xl font-extrabold pv-mono text-[#be185d] dark:text-[#f472b6]">
                    {Number(tx.amount || 0).toLocaleString('vi-VN')}đ
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-500 pv-mono shrink-0">
                    <span>💎</span>
                    <span>{Number(tx.vcoin_received || 0).toLocaleString('vi-VN')} Vcoin</span>
                  </div>
                </div>

                <div className="text-[11px] pv-mono text-[var(--pv-dim)] truncate">
                  {tx.code || tx.id.slice(0, 8)} ·{' '}
                  {tx.createdAt ? new Date(tx.createdAt).toLocaleString('vi-VN') : '—'}
                </div>

                {tx.status === 'pending' && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setProcessingId(tx.id);
                        try {
                          await adminRejectTransaction(tx.id);
                          notify('Đã từ chối đơn!', 'info');
                          void load();
                        } finally {
                          setProcessingId(null);
                        }
                      }}
                      className="h-10 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-500 font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <span>✕</span>
                      <span>Từ chối</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setProcessingId(tx.id);
                        try {
                          await adminApproveTransaction(tx.id);
                          notify('Đã duyệt đơn!', 'success');
                          void load();
                        } finally {
                          setProcessingId(null);
                        }
                      }}
                      className="h-10 rounded-xl bg-gradient-to-r from-[#0ea5ad] to-[#0891b2] hover:opacity-95 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 transition-opacity cursor-pointer"
                    >
                      <span>✓</span>
                      <span>Duyệt</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block tst-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[820px]">
            <thead className="bg-[var(--pv-panel)] border-b border-[var(--pv-border)] text-[10.5px] uppercase text-[var(--pv-muted)]">
              <tr>
                <th className="p-3 w-8">
                  <input
                    type="checkbox"
                    checked={
                      pendingFilteredIds.length > 0 &&
                      pendingFilteredIds.every((id) => selectedIds.includes(id))
                    }
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? pendingFilteredIds : [])
                    }
                  />
                </th>
                <th className="p-3">Mã đơn / Thời gian</th>
                <th className="p-3">Khách hàng</th>
                <th className="p-3">Gói Vcoin</th>
                <th className="p-3">Thanh toán</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pv-border)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[var(--pv-muted)]">
                    Đang tải giao dịch...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[var(--pv-muted)]">
                    Không có giao dịch nào phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const completed = isTxCompleted(tx.status);
                  const failed = isTxFailed(tx.status);
                  const busy = processingId === tx.id;
                  return (
                    <tr key={tx.id} className="hover:bg-[var(--pv-panel)]/60">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          disabled={tx.status !== 'pending'}
                          checked={selectedIds.includes(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                        />
                      </td>
                      <td className="p-3">
                        <div className="pv-mono font-bold text-[var(--pv-text)]">
                          {tx.code || tx.id.slice(0, 8)}
                        </div>
                        <div className="text-[10.5px] text-[var(--pv-muted)]">
                          {tx.createdAt ? new Date(tx.createdAt).toLocaleString('vi-VN') : '—'}
                        </div>
                        {(tx as any).topupGiftcode && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9.5px] font-bold pv-mono">
                            Code: {(tx as any).topupGiftcode}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-[var(--pv-text)]">{tx.userName || '—'}</div>
                        <div className="text-[11px] text-[var(--pv-muted)]">{tx.userEmail}</div>
                      </td>
                      <td className="p-3">
                        <div className="pv-mono font-extrabold text-[#076f77]">
                          +{Number(tx.vcoin_received || 0).toLocaleString('vi-VN')} VC
                        </div>
                        <div className="text-[10.5px] text-[var(--pv-muted)]">
                          {(tx as any).packageName || 'Gói nạp trực tiếp'}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="pv-mono font-bold text-[var(--pv-text)]">
                          {Number(tx.amount || 0).toLocaleString('vi-VN')}đ
                        </div>
                        {Number((tx as any).discountAmount || 0) > 0 && (
                          <span className="text-[10px] text-emerald-500 font-bold">
                            Giảm {Number((tx as any).discountAmount).toLocaleString('vi-VN')}đ
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            completed
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : tx.status === 'pending'
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {completed ? 'Hoàn thành' : tx.status === 'pending' ? 'Chờ duyệt' : 'Từ chối'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {tx.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setProcessingId(tx.id);
                                  try {
                                    await adminApproveTransaction(tx.id);
                                    notify('Đã duyệt đơn!', 'success');
                                    void load();
                                  } finally {
                                    setProcessingId(null);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setProcessingId(tx.id);
                                  try {
                                    await adminRejectTransaction(tx.id);
                                    notify('Đã từ chối đơn!', 'info');
                                    void load();
                                  } finally {
                                    setProcessingId(null);
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500 font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              confirm({
                                title: 'Xóa giao dịch',
                                message: `Xóa giao dịch ${tx.code || tx.id}?`,
                                isDanger: true,
                                onConfirm: async () => {
                                  await deleteTransaction(tx.id);
                                  notify('Đã xóa giao dịch.', 'success');
                                  void load();
                                },
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-500 font-bold text-[11px] cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. USERS PANEL                                                             */
/* -------------------------------------------------------------------------- */
const LEDGER_GROUPS: Array<{ key: string; label: string }> = [
  { key: 'image', label: 'Tạo Ảnh AI' },
  { key: 'video', label: 'Tạo Video AI' },
  { key: 'topup', label: 'Nạp Vcoin' },
  { key: 'checkin', label: 'Điểm danh' },
  { key: 'giftcode', label: 'Giftcode' },
  { key: 'admin_transaction', label: 'Điều chỉnh Admin' },
  { key: 'other', label: 'Khác' },
];

export const UsersPanel: React.FC = () => {
  const { notify } = useNotification();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState<'all' | 'online' | 'locked' | 'warned' | 'inactive_60' | 'inactive_90'>('all');
  const [sortMode, setSortMode] = useState<'last_active_desc' | 'vcoin_desc' | 'usage_desc' | 'name_asc'>('last_active_desc');
  const [limit, setLimit] = useState(60);

  // Edit modal
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editBalance, setEditBalance] = useState(0);
  const [editReason, setEditReason] = useState('');
  const [editVip, setEditVip] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // History & Lock modal
  const [historyUser, setHistoryUser] = useState<UserProfile | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryItem[]>([]);
  const [userImages, setUserImages] = useState<GeneratedImage[]>([]);
  const [lockDetails, setLockDetails] = useState<any>(null);
  const [unlockReason, setUnlockReason] = useState('');
  const [ledgerScope, setLedgerScope] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAdminUsers({
        search: search.trim() || undefined,
        limit,
      });
      setUsers(data || []);
    } finally {
      setLoading(false);
    }
  }, [search, limit]);

  const visibleUsers = useMemo(() => {
    const now = Date.now();
    const list = users.filter((u) => {
      const locked = Boolean((u as any).isAccountLocked || (u as any).is_locked);
      const online = Boolean((u as any).isOnline);
      const warned = Boolean((u as any).accountWarning);
      const lastMs = (u as any).lastActive ? new Date((u as any).lastActive).getTime() : 0;
      if (activityFilter === 'online') return online;
      if (activityFilter === 'locked') return locked;
      if (activityFilter === 'warned') return warned;
      if (activityFilter === 'inactive_60') return !lastMs || now - lastMs > 60 * 86400000;
      if (activityFilter === 'inactive_90') return !lastMs || now - lastMs > 90 * 86400000;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortMode === 'vcoin_desc') return Number(b.vcoin_balance || 0) - Number(a.vcoin_balance || 0);
      if (sortMode === 'usage_desc') return Number((b as any).usageCount || 0) - Number((a as any).usageCount || 0);
      if (sortMode === 'name_asc') return (a.username || '').localeCompare(b.username || '');
      const ta = (a as any).lastActive ? new Date((a as any).lastActive).getTime() : 0;
      const tb = (b as any).lastActive ? new Date((b as any).lastActive).getTime() : 0;
      return tb - ta;
    });
  }, [users, activityFilter, sortMode]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 300);
    return () => clearTimeout(t);
  }, [load]);

  const kpis = useMemo(() => {
    const online = users.filter((u) => (u as any).isOnline).length;
    const locked = users.filter((u) => (u as any).isAccountLocked || (u as any).is_locked).length;
    const totalVc = users.reduce((sum, u) => sum + Number(u.vcoin_balance || 0), 0);
    return { total: users.length, online, locked, totalVc };
  }, [users]);

  const openEdit = (u: UserProfile) => {
    setEditing(u);
    setEditName(u.username || '');
    setEditAvatar(u.avatar || '');
    setEditBalance(Number(u.vcoin_balance || 0));
    setEditReason('');
    setEditVip(Boolean(u.isVip));
    setNewPassword('');
    setConfirmPassword('');
  };

  const openHistory = async (u: UserProfile) => {
    setHistoryUser(u);
    setHistoryLoading(true);
    setUnlockReason('');
    try {
      const [h, imgs, lock] = await Promise.all([
        getAdminUserHistory(u.id).catch(() => []),
        getUserImagesFromStorage(u.id).catch(() => []),
        getAdminAccountLockDetails(u.id).catch(() => null),
      ]);
      setHistoryRows(h || []);
      setUserImages(imgs || []);
      setLockDetails(lock);
    } finally {
      setHistoryLoading(false);
    }
  };

  const filteredHistory = useMemo(() => {
    if (ledgerScope === 'all') return historyRows;
    const now = Date.now();
    const cutoff =
      ledgerScope === 'today'
        ? new Date().setHours(0, 0, 0, 0)
        : ledgerScope === '7d'
          ? now - 7 * 86400000
          : now - 30 * 86400000;
    return historyRows.filter((r) => new Date(r.createdAt).getTime() >= cutoff);
  }, [historyRows, ledgerScope]);

  return (
    <div className="space-y-4">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Tài khoản hiển thị', val: kpis.total.toLocaleString('vi-VN') },
          { label: 'Đang Online', val: kpis.online.toLocaleString('vi-VN') },
          { label: 'Đã khóa', val: kpis.locked.toLocaleString('vi-VN') },
          { label: 'Tổng Vcoin hiển thị', val: `${kpis.totalVc.toLocaleString('vi-VN')} VC` },
        ].map((c) => (
          <div key={c.label} className="tst-card rounded-2xl p-3.5">
            <div className="text-[11px] font-semibold text-[var(--pv-muted)]">{c.label}</div>
            <div className="pv-display text-xl font-extrabold text-[var(--pv-text)] pv-mono mt-1">{c.val}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="tst-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo email hoặc tên..."
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)] outline-none w-56"
          />
          <select
            value={activityFilter}
            onChange={(e) => setActivityFilter(e.target.value as any)}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)]"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="online">Đang Online</option>
            <option value="locked">Đã khóa</option>
            <option value="warned">Có cảnh báo</option>
            <option value="inactive_60">Không hoạt động &gt; 60 ngày</option>
            <option value="inactive_90">Không hoạt động &gt; 90 ngày</option>
          </select>
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as any)}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)]"
          >
            <option value="last_active_desc">Hoạt động gần nhất</option>
            <option value="vcoin_desc">Vcoin cao nhất</option>
            <option value="usage_desc">Dùng nhiều nhất</option>
            <option value="name_asc">Tên A → Z</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3.5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
        >
          Làm mới
        </button>
      </div>

      {loading ? (
        <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
          Đang tải danh sách người dùng...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {visibleUsers.map((u) => {
              const isLocked = Boolean((u as any).isAccountLocked || (u as any).is_locked);
              const isOnline = Boolean((u as any).isOnline);
              return (
                <div key={u.id} className="tst-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <UserAvatar
                          src={u.avatar}
                          name={u.username}
                          email={u.email}
                          className="w-10 h-10 rounded-full object-cover border border-[var(--pv-border)]"
                          fallbackClassName="w-10 h-10 rounded-full tst-selected-soft flex items-center justify-center font-extrabold text-xs"
                        />
                        <span
                          className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--pv-surface)] ${
                            isLocked ? 'bg-rose-500' : isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-[var(--pv-text)] truncate">{u.username || 'User'}</span>
                          {u.isVip && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[9px] font-bold">
                              VIP
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--pv-muted)] truncate">{u.email}</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-muted)] shrink-0">
                      {isLocked ? 'Đã khóa' : isOnline ? 'Online' : formatTimeAgo((u as any).lastActive)}
                    </span>
                  </div>

                  {(u as any).accountWarning && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[10.5px] text-amber-500 font-semibold truncate">
                      ⚠ {(u as any).accountWarning}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-xl bg-[var(--pv-panel)]">
                      <div className="text-[10px] text-[var(--pv-muted)]">Số dư Vcoin</div>
                      <div className="pv-mono font-extrabold text-[#076f77]">
                        {Number(u.vcoin_balance || 0).toLocaleString('vi-VN')} VC
                      </div>
                    </div>
                    <div className="p-2 rounded-xl bg-[var(--pv-panel)]">
                      <div className="text-[10px] text-[var(--pv-muted)]">Lượt sử dụng</div>
                      <div className="pv-mono font-extrabold text-[var(--pv-text)]">
                        {Number((u as any).usageCount || 0).toLocaleString('vi-VN')}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="flex-1 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)] cursor-pointer"
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => void openHistory(u)}
                      className="flex-1 py-2 rounded-xl tst-selected-soft text-xs font-bold cursor-pointer"
                    >
                      Hồ sơ & Sổ Vcoin
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {users.length >= limit && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setLimit((l) => l + 30)}
                className="px-5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
              >
                Tải thêm 30 người dùng
              </button>
            </div>
          )}
        </>
      )}

      {/* Edit User Modal */}
      {editing && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              Chỉnh sửa: {editing.username}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[var(--pv-muted)] block mb-1">Tên hiển thị</label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                />
              </div>
              <div>
                <label className="font-bold text-[var(--pv-muted)] block mb-1">Avatar URL</label>
                <input
                  value={editAvatar}
                  onChange={(e) => setEditAvatar(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Số dư Vcoin</label>
                  <input
                    type="number"
                    value={editBalance}
                    onChange={(e) => setEditBalance(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono font-bold text-[var(--pv-text)]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Lý do chỉnh số dư</label>
                  <input
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="Bắt buộc nếu đổi VC"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-bold text-[var(--pv-text)] cursor-pointer">
                <input type="checkbox" checked={editVip} onChange={(e) => setEditVip(e.target.checked)} />
                Cấp quyền VIP
              </label>

              <div className="pt-2 border-t border-[var(--pv-border)] space-y-2">
                <div className="font-bold text-[var(--pv-muted)]">Đổi mật khẩu trực tiếp (Tùy chọn)</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mật khẩu mới"
                    className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                  />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Xác nhận MK"
                    className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={savingUser}
                onClick={async () => {
                  const balanceChanged = Number(editBalance) !== Number(editing.vcoin_balance || 0);
                  if (balanceChanged && !editReason.trim()) {
                    notify('Vui lòng nhập lý do khi thay đổi số dư Vcoin.', 'warning');
                    return;
                  }
                  if (newPassword && newPassword !== confirmPassword) {
                    notify('Xác nhận mật khẩu không khớp.', 'warning');
                    return;
                  }
                  setSavingUser(true);
                  try {
                    await updateAdminUserProfile(
                      {
                        ...editing,
                        username: editName,
                        avatar: editAvatar,
                        vcoin_balance: editBalance,
                        isVip: editVip,
                      },
                      balanceChanged ? { adjustmentReason: editReason.trim() } : undefined
                    );
                    if (newPassword.trim().length >= 6) {
                      await resetAdminUserPassword(editing.id, newPassword.trim());
                    }
                    notify('Đã cập nhật tài khoản!', 'success');
                    setEditing(null);
                    void load();
                  } catch (e: any) {
                    notify(e?.message || 'Lỗi cập nhật người dùng.', 'error');
                  } finally {
                    setSavingUser(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
              >
                {savingUser ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      {/* User History & Lock Details Modal */}
      {historyUser && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-4xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-[var(--pv-border)]">
              <div>
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                  Hồ sơ & Sổ cái Vcoin: {historyUser.username}
                </h3>
                <p className="text-xs text-[var(--pv-muted)]">
                  {historyUser.email} • Số dư: <strong className="pv-mono text-[#076f77]">{historyUser.vcoin_balance} VC</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={ledgerScope}
                  onChange={(e) => setLedgerScope(e.target.value as any)}
                  className="h-8 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
                >
                  <option value="all">Toàn thời gian</option>
                  <option value="today">Hôm nay</option>
                  <option value="7d">7 ngày qua</option>
                  <option value="30d">30 ngày qua</option>
                </select>
                <button
                  type="button"
                  onClick={() => setHistoryUser(null)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {historyLoading ? (
                <div className="py-10 text-center text-xs text-[var(--pv-muted)]">Đang tải hồ sơ chi tiết...</div>
              ) : (
                <>
                  {/* Lock & Device Cluster Details */}
                  {lockDetails && (lockDetails.isLocked || (lockDetails.relatedAccounts || []).length > 0) && (
                    <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-rose-500">
                          {lockDetails.isLocked
                            ? `Tài khoản đang bị khóa: ${lockDetails.lockReason || 'Vi phạm quy định'}`
                            : 'Tài khoản liên kết cùng thiết bị'}
                        </div>
                        {lockDetails.isLocked && (
                          <div className="flex items-center gap-2">
                            <input
                              value={unlockReason}
                              onChange={(e) => setUnlockReason(e.target.value)}
                              placeholder="Lý do mở khóa..."
                              className="h-8 px-2.5 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!unlockReason.trim()) {
                                  notify('Vui lòng nhập lý do mở khóa.', 'warning');
                                  return;
                                }
                                await unlockAdminAccount(historyUser.id, unlockReason.trim());
                                notify('Đã mở khóa tài khoản!', 'success');
                                void openHistory(historyUser);
                                void load();
                              }}
                              className="h-8 px-3 rounded-lg bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                            >
                              Mở khóa
                            </button>
                          </div>
                        )}
                      </div>
                      {(lockDetails.relatedAccounts || []).length > 0 && (
                        <div className="text-[11px] text-[var(--pv-muted)]">
                          Tài khoản cùng thiết bị: {(lockDetails.relatedAccounts || []).map((a: any) => a.email || a.userId).join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recent Generated Assets Preview */}
                  {userImages.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[var(--pv-text)]">
                        Ảnh / Video đã tạo gần đây ({userImages.length})
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {userImages.slice(0, 12).map((img) => (
                          <a
                            key={img.id}
                            href={img.url}
                            target="_blank"
                            rel="noreferrer"
                            className="w-16 h-16 rounded-xl overflow-hidden border border-[var(--pv-border)] shrink-0"
                          >
                            <img src={img.url} alt="" className="w-full h-full object-cover" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 7-Category Vcoin Ledger */}
                  <div className="space-y-3">
                    {LEDGER_GROUPS.map((grp) => {
                      const items = filteredHistory.filter((h) => (h.category || 'other') === grp.key);
                      if (items.length === 0) return null;
                      const sumVc = items.reduce((acc, i) => acc + Number(i.vcoinChange || 0), 0);
                      return (
                        <div key={grp.key} className="rounded-xl border border-[var(--pv-border)] overflow-hidden">
                          <div className="px-3.5 py-2 bg-[var(--pv-panel)] flex justify-between items-center text-xs font-bold">
                            <span>
                              {grp.label} ({items.length})
                            </span>
                            <span className={`pv-mono ${sumVc >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {sumVc >= 0 ? `+${sumVc}` : sumVc} VC
                            </span>
                          </div>
                          <div className="divide-y divide-[var(--pv-border)]">
                            {items.slice(0, 15).map((h) => (
                              <div key={h.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <div className="font-semibold text-[var(--pv-text)] truncate">{h.description}</div>
                                  <div className="text-[10.5px] text-[var(--pv-muted)] pv-mono">
                                    {new Date(h.createdAt).toLocaleString('vi-VN')}
                                    {h.balanceAfter !== undefined && h.balanceAfter !== null
                                      ? ` • Sau GD: ${h.balanceAfter} VC`
                                      : ''}
                                  </div>
                                </div>
                                <span
                                  className={`pv-mono font-bold shrink-0 ${
                                    h.vcoinChange >= 0 ? 'text-emerald-500' : 'text-rose-500'
                                  }`}
                                >
                                  {h.vcoinChange >= 0 ? `+${h.vcoinChange}` : h.vcoinChange} VC
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. GIFTCODE ABUSE PANEL                                                    */
/* -------------------------------------------------------------------------- */
export const AbusePanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [cases, setCases] = useState<GiftcodeAbuseCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'unhandled' | 'all' | 'high_risk' | 'locked'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getGiftcodeAbuseCases();
      setCases(data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = useMemo(() => {
    const unhandled = cases.filter((c) => c.abuseStatus !== 'revoked' && c.abuseStatus !== 'locked').length;
    const highRisk = cases.filter((c) => Number(c.riskScore || 0) >= 45 || Number(c.severity || 0) >= 90).length;
    const locked = cases.filter((c) => c.abuseStatus === 'locked').length;
    return { total: cases.length, unhandled, highRisk, locked };
  }, [cases]);

  const filtered = cases.filter((c) => {
    if (filter === 'unhandled' && (c.abuseStatus === 'revoked' || c.abuseStatus === 'locked')) return false;
    if (filter === 'high_risk' && Number(c.riskScore || 0) < 45 && Number(c.severity || 0) < 90) return false;
    if (filter === 'locked' && c.abuseStatus !== 'locked') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        (c.userEmail || '').toLowerCase().includes(q) ||
        (c.giftCode || '').toLowerCase().includes(q) ||
        (c.ipAddress || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleBulkAction = (action: 'revoke' | 'warn' | 'lock') => {
    if (selectedIds.length === 0) return;
    confirm({
      title: 'Xử lý hàng loạt',
      message: `Áp dụng thao tác cho ${selectedIds.length} trường hợp vi phạm đã chọn?`,
      isDanger: action === 'lock',
      onConfirm: async () => {
        await Promise.all(
          selectedIds.map((usageId) => {
            const target = cases.find((x) => x.usageId === usageId);
            return adminGiftcodeAction(action, { usageId, userId: target?.userId }).catch(() => {});
          })
        );
        setSelectedIds([]);
        notify('Đã xử lý hàng loạt.', 'success');
        void load();
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Tổng tín hiệu', val: kpis.total },
          { label: 'Chưa xử lý', val: kpis.unhandled },
          { label: 'Rủi ro cao', val: kpis.highRisk },
          { label: 'Đã khóa TK', val: kpis.locked },
        ].map((c) => (
          <div key={c.label} className="tst-card rounded-2xl p-3.5">
            <div className="text-[11px] font-semibold text-[var(--pv-muted)]">{c.label}</div>
            <div className="pv-display text-xl font-extrabold text-[var(--pv-text)] pv-mono mt-1">{c.val}</div>
          </div>
        ))}
      </div>

      <div className="tst-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm email, IP, mã code..."
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs w-56"
          />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as any)}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
          >
            <option value="all">Tất cả ({cases.length})</option>
            <option value="unhandled">Chưa xử lý</option>
            <option value="high_risk">Rủi ro cao</option>
            <option value="locked">Đã khóa</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleBulkAction('revoke')}
              className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 text-xs font-bold cursor-pointer"
            >
              Thu hồi ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('lock')}
              className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold cursor-pointer"
            >
              Khóa ({selectedIds.length})
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
          Đang kiểm tra log vi phạm...
        </div>
      ) : filtered.length === 0 ? (
        <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
          Không có tín hiệu gian lận nào.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((c) => (
            <div key={c.usageId} className="tst-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(c.usageId)}
                  onChange={() =>
                    setSelectedIds((p) =>
                      p.includes(c.usageId) ? p.filter((x) => x !== c.usageId) : [...p, c.usageId]
                    )
                  }
                  className="mt-1"
                />
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-[var(--pv-text)]">
                    {c.userEmail} • <span className="pv-mono text-[#076f77]">{c.giftCode}</span>
                    {c.campaignKey ? ` (${c.campaignKey})` : ''}
                  </div>
                  <div className="text-[11px] text-[var(--pv-muted)] pv-mono">
                    IP: {c.ipAddress || '—'} • Severity: {c.severity} • Risk: {c.riskScore ?? 0}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    confirm({
                      title: 'Thu hồi Vcoin',
                      message: `Thu hồi Vcoin từ ${c.userEmail}?`,
                      onConfirm: async () => {
                        await adminGiftcodeAction('revoke', { usageId: c.usageId, userId: c.userId });
                        notify('Đã thu hồi Vcoin.', 'success');
                        void load();
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 text-xs font-bold cursor-pointer"
                >
                  Thu hồi Vcoin
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await adminGiftcodeAction('warn', { usageId: c.usageId, userId: c.userId });
                    notify('Đã gửi cảnh báo.', 'info');
                    void load();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
                >
                  Cảnh báo
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirm({
                      title: 'Khóa tài khoản',
                      message: `Khóa vĩnh viễn ${c.userEmail}?`,
                      isDanger: true,
                      onConfirm: async () => {
                        await adminGiftcodeAction('lock', { usageId: c.usageId, userId: c.userId });
                        notify('Đã khóa tài khoản.', 'success');
                        void load();
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Khóa TK
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. QUEUE PANEL (FULL DATABASE SYNC & DIAGNOSTICS)                          */
/* -------------------------------------------------------------------------- */
type QueueSummaryKey =
  | 'all'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'overdue_polls'
  | 'untouched_queued'
  | 'stalled_pre_dispatch';

const EMPTY_SUMMARY: AdminQueueSummary = {
  total: 0,
  queued: 0,
  processing: 0,
  failed: 0,
  completed: 0,
  overduePolls: 0,
  untouchedQueued: 0,
  stalledPreDispatch: 0,
};

export const QueuePanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [jobs, setJobs] = useState<AdminQueueJob[]>([]);
  const [summary, setSummary] = useState<AdminQueueSummary>(EMPTY_SUMMARY);
  const [healthReport, setHealthReport] = useState<AdminQueueHealthReport | null>(null);
  const [status, setStatus] = useState<'all' | 'queued' | 'processing' | 'rescuing' | 'completed' | 'failed'>('all');
  const [assetType, setAssetType] = useState<'all' | 'image' | 'video'>('all');
  const [timeScope, setTimeScope] = useState<'today' | 'all'>('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [stuckOnly, setStuckOnly] = useState(false);
  const [summaryFilter, setSummaryFilter] = useState<QueueSummaryKey>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<AdminQueueJobDetail | null>(null);
  const [adminNoteDraft, setAdminNoteDraft] = useState('');
  const [retryModalJob, setRetryModalJob] = useState<AdminQueueJob | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, health] = await Promise.all([
        getAdminQueueJobs({
          status,
          assetType,
          timeScope,
          stage: stageFilter !== 'all' ? stageFilter : undefined,
          stuckOnly,
          search: search.trim() || undefined,
          limit: 120,
        }),
        getAdminQueueHealthReport().catch(() => null),
      ]);
      setJobs(res.jobs || []);
      setSummary(res.summary || EMPTY_SUMMARY);
      if (health) setHealthReport(health);
    } catch (err: any) {
      notify(err?.message || 'Lỗi tải danh sách Queue Jobs từ database.', 'error');
    } finally {
      setLoading(false);
    }
  }, [status, assetType, timeScope, stageFilter, stuckOnly, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const stageOptions = useMemo(
    () => Array.from(new Set(jobs.map((j) => j.queueStage).filter(Boolean) as string[])).sort(),
    [jobs]
  );

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const st = job.displayStatus || job.status;
      switch (summaryFilter) {
        case 'queued':
          return st === 'queued';
        case 'processing':
          return st === 'processing';
        case 'completed':
          return st === 'completed';
        case 'failed':
          return st === 'failed';
        case 'overdue_polls':
          return job.health?.code === 'poll_overdue';
        case 'untouched_queued':
          return job.health?.code === 'queued_stale';
        case 'stalled_pre_dispatch':
          return ['pre_dispatch_safe_requeue_due', 'pre_dispatch_provider_risk'].includes(
            job.health?.code || ''
          );
        default:
          return true;
      }
    });
  }, [jobs, summaryFilter]);

  const openDetail = async (id: string) => {
    try {
      const d = await getAdminQueueJobDetail(id);
      setDetail(d);
      setAdminNoteDraft(d.job.adminNote || '');
    } catch {
      notify('Không thể tải chi tiết job.', 'error');
    }
  };

  const liveReport: any = healthReport?.liveDbReport;
  const watchdogDue = liveReport && !liveReport.error ? Number(liveReport.watchdogDue || 0) : 0;

  return (
    <div className="space-y-4">
      {/* 8 Clickable Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {(
          [
            { key: 'all' as const, label: 'Tổng job', val: summary.total },
            { key: 'queued' as const, label: 'Đang chờ', val: summary.queued },
            { key: 'processing' as const, label: 'Đang xử lý', val: summary.processing },
            { key: 'completed' as const, label: 'Hoàn thành', val: summary.completed },
            { key: 'failed' as const, label: 'Thất bại', val: summary.failed },
            { key: 'overdue_polls' as const, label: 'Poll quá hạn', val: summary.overduePolls },
            { key: 'untouched_queued' as const, label: 'Queued stale', val: summary.untouchedQueued },
            { key: 'stalled_pre_dispatch' as const, label: 'Kẹt pre-send', val: summary.stalledPreDispatch },
          ] as const
        ).map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setSummaryFilter(c.key)}
            className={`tst-card rounded-xl p-3 text-left transition cursor-pointer ${
              summaryFilter === c.key ? 'border-[#22d3ee] bg-[var(--pv-accent-soft)]/30' : ''
            }`}
          >
            <div className="text-[10.5px] font-semibold text-[var(--pv-muted)] truncate">{c.label}</div>
            <div className="pv-display text-lg font-extrabold text-[var(--pv-text)] pv-mono mt-0.5">
              {Number(c.val || 0).toLocaleString('vi-VN')}
            </div>
          </button>
        ))}
      </div>

      {/* Live Queue Health Banner */}
      {healthReport && (
        <div className="tst-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-[var(--pv-text)]">Queue Health Live DB</span>
            <span className="text-[var(--pv-muted)]">
              • Watchdog due: <strong className="pv-mono text-[var(--pv-text)]">{watchdogDue}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs font-bold text-[#076f77] hover:underline cursor-pointer"
          >
            Cập nhật snapshot
          </button>
        </div>
      )}

      {/* Filter & Action Toolbar */}
      <div className="tst-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'queued', 'processing', 'rescuing', 'completed', 'failed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatus(st)}
                className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                  status === st
                    ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                    : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                }`}
              >
                {st === 'all' ? 'Tất cả' : st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                await runAdminQueueReconcile();
                notify('Đã đối soát Queue!', 'success');
                void load();
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/40 cursor-pointer"
            >
              Reconcile queue
            </button>
            <button
              type="button"
              onClick={() =>
                confirm({
                  title: 'Cứu job timeout',
                  message: 'Quét các job bị kẹt hoặc lỗi tạm thời để đẩy lại hàng đợi?',
                  onConfirm: async () => {
                    await forceRescueFailedQueueJobs();
                    notify('Đã chạy cứu hộ Queue!', 'success');
                    void load();
                  },
                })
              }
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/15 text-amber-500 cursor-pointer"
            >
              Cứu job timeout
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm email, job ID, prompt..."
            className="flex-1 min-w-[200px] h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)]"
          />
          <select
            value={assetType}
            onChange={(e) => setAssetType(e.target.value as any)}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
          >
            <option value="all">Ảnh & Video</option>
            <option value="image">Chỉ Ảnh</option>
            <option value="video">Chỉ Video</option>
          </select>
          <select
            value={timeScope}
            onChange={(e) => setTimeScope(e.target.value as any)}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
          >
            <option value="all">Toàn bộ lịch sử DB</option>
            <option value="today">Chỉ hôm nay</option>
          </select>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
          >
            <option value="all">Mọi Stage</option>
            {stageOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--pv-text)] cursor-pointer px-2">
            <input type="checkbox" checked={stuckOnly} onChange={(e) => setStuckOnly(e.target.checked)} />
            Chỉ job kẹt
          </label>
        </div>
      </div>

      {/* Jobs List */}
      <div className="space-y-2">
        {loading ? (
          <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
            Đang tải Queue Jobs từ database...
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="tst-card rounded-2xl p-8 text-center text-xs text-[var(--pv-muted)]">
            Không có Queue job nào khớp bộ lọc.
          </div>
        ) : (
          filteredJobs.map((job) => (
            <div
              key={job.id}
              className="tst-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="pv-mono text-xs font-bold text-[var(--pv-text)]">
                    #{job.id.slice(0, 8)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                      job.assetType === 'video'
                        ? 'bg-violet-500/15 text-violet-400'
                        : 'bg-sky-500/15 text-sky-400'
                    }`}
                  >
                    {job.assetType === 'video' ? 'Video' : 'Ảnh'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      job.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : job.status === 'failed'
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-cyan-500/15 text-[#076f77]'
                    }`}
                  >
                    {job.displayStatus || job.status}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--pv-text)]">{job.userEmail}</span>
                </div>
                <div className="text-xs text-[var(--pv-muted)] truncate max-w-2xl">
                  {job.prompt || 'Không có prompt'}
                </div>
                <div className="text-[10.5px] pv-mono text-[var(--pv-dim)]">
                  {job.toolName || job.queueKind || 'AI Job'} • {job.provider || '—'} • Stage: {job.queueStage || '—'} • {formatTimeAgo(job.updatedAt)}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void openDetail(job.id)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
                >
                  Chi tiết
                </button>
                <button
                  type="button"
                  onClick={() => setRetryModalJob(job)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold cursor-pointer"
                >
                  Chạy lại
                </button>
                {(job.status === 'queued' || job.status === 'processing') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await stopAdminQueueJob(job.id);
                      notify('Đã dừng job & hoàn Vcoin!', 'info');
                      void load();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 text-xs font-bold cursor-pointer"
                  >
                    Dừng
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Retry Provider Choice Modal */}
      {retryModalJob && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-sm p-6 space-y-4">
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              Chọn API để chạy lại #{retryModalJob.id.slice(0, 8)}
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  await retryAdminQueueJob(retryModalJob.id, 'gpti2');
                  notify('Đã gửi chạy lại qua API 1 · GPTi2!', 'success');
                  setRetryModalJob(null);
                  void load();
                }}
                className="py-3 rounded-xl tst-selected-soft text-xs font-extrabold cursor-pointer"
              >
                API 1 · GPTi2
              </button>
              <button
                type="button"
                onClick={async () => {
                  await retryAdminQueueJob(retryModalJob.id, 'tst');
                  notify('Đã gửi chạy lại qua API 2 · TST!', 'success');
                  setRetryModalJob(null);
                  void load();
                }}
                className="py-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-extrabold cursor-pointer"
              >
                API 2 · TST
              </button>
            </div>
            <button
              type="button"
              onClick={() => setRetryModalJob(null)}
              className="w-full py-2 rounded-xl bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      {/* Rich Queue Job Detail Modal (1:1 Production Parity) */}
      {detail && (
        <AdminQueueJobDetailModal
          detail={detail}
          adminNoteDraft={adminNoteDraft}
          onChangeAdminNote={setAdminNoteDraft}
          onSaveAdminNote={async (jobId, note) => {
            await updateAdminQueueJobNote(jobId, note);
            notify('Đã lưu ghi chú cho User!', 'success');
            void openDetail(jobId);
          }}
          onRetryJob={(j) => setRetryModalJob(j)}
          onStopJob={async (jobId) => {
            await stopAdminQueueJob(jobId);
            notify('Đã dừng tiến trình job.', 'success');
            void openDetail(jobId);
            void load();
          }}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. DANCE VIDEO PANEL                                                       */
/* -------------------------------------------------------------------------- */
export const DanceVideoPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [sub, setSub] = useState<'orders' | 'templates'>('orders');
  const [jobs, setJobs] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingTpl, setEditingTpl] = useState<any | null>(null);
  const [uploadingTplVideo, setUploadingTplVideo] = useState(false);
  const [uploadingTplPct, setUploadingTplPct] = useState<number>(0);
  const [uploadingJobId, setUploadingJobId] = useState<string | null>(null);
  const [uploadingJobPct, setUploadingJobPct] = useState<number>(0);
  const [savingTpl, setSavingTpl] = useState(false);
  const [resultDrafts, setResultDrafts] = useState<Record<string, string>>({});
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await getAdminDanceVideoData().catch(() => ({ jobs: [], templates: [] }));
    const nextJobs = res.jobs || [];
    setJobs(nextJobs);
    setTemplates(res.templates || []);
    setResultDrafts((prev) => {
      const next = { ...prev };
      for (const j of nextJobs) {
        if (next[j.id] === undefined) next[j.id] = j.result_video_url || '';
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredJobs = jobs.filter((j) => {
    if (statusFilter !== 'all' && j.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const tplTitle = j.dance_video_templates?.title || j.template_title || '';
      const custName = j.customer_name || j.users?.display_name || '';
      const email = j.users?.email || j.user_email || '';
      const zalo = j.contact_zalo || j.zalo_phone || '';
      return (
        custName.toLowerCase().includes(q) ||
        email.toLowerCase().includes(q) ||
        zalo.toLowerCase().includes(q) ||
        tplTitle.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingCount = jobs.filter((j) => j.status === 'pending').length;
  const activeCount = jobs.filter((j) => j.status === 'accepted' || j.status === 'processing').length;
  const completedCount = jobs.filter((j) => j.status === 'completed').length;
  const openTemplatesCount = templates.filter((t) => t.is_active !== false).length;

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'CHỜ TIẾP NHẬN', val: pendingCount, sub: 'Đơn mới chưa xử lý', dot: 'bg-amber-400', cls: 'text-amber-500' },
          { label: 'ĐANG XỬ LÝ', val: activeCount, sub: `${activeCount} đơn đang render`, dot: 'bg-cyan-400', cls: 'text-cyan-500' },
          { label: 'ĐÃ HOÀN THÀNH', val: completedCount, sub: 'Đã trả video kết quả', dot: 'bg-emerald-400', cls: 'text-emerald-500' },
          { label: 'MẪU ĐANG MỞ', val: `${openTemplatesCount} / ${templates.length}`, sub: 'Đang hiện trên app', dot: 'bg-purple-400', cls: 'text-purple-500' },
        ].map((c) => (
          <div key={c.label} className="tst-card rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">{c.label}</span>
              <span className={`w-2 h-2 rounded-full ${c.dot}`} />
            </div>
            <div className={`pv-display text-2xl font-extrabold pv-mono ${c.cls}`}>{c.val}</div>
            <div className="text-[11px] text-[var(--pv-muted)]">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSub('orders')}
            className={`px-4 py-2 rounded-full text-xs font-extrabold border cursor-pointer transition ${
              sub === 'orders'
                ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-muted)]'
            }`}
          >
            HÀNG ĐỢI ĐƠN HÀNG ({jobs.length})
          </button>
          <button
            type="button"
            onClick={() => setSub('templates')}
            className={`px-4 py-2 rounded-full text-xs font-extrabold border cursor-pointer transition ${
              sub === 'templates'
                ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-muted)]'
            }`}
          >
            THƯ VIỆN VIDEO MẪU ({templates.length})
          </button>
        </div>
      </div>

      {sub === 'orders' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên khách, email, Zalo, mẫu video..."
              className="flex-1 min-w-[220px] h-10 px-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs"
            />
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--pv-muted)]">Trạng thái:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
              >
                <option value="all">Tất cả ({jobs.length})</option>
                <option value="pending">Chờ tiếp nhận ({pendingCount})</option>
                <option value="accepted">Đã tiếp nhận</option>
                <option value="processing">Đang xử lý</option>
                <option value="completed">Đã hoàn thành ({completedCount})</option>
              </select>
            </div>
          </div>

          <div className="tst-card rounded-2xl overflow-hidden border border-[var(--pv-border)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)]/70 text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    <th className="py-3 px-4">Mẫu video vũ đạo (Template)</th>
                    <th className="py-3 px-3">Khách hàng &amp; Ghi chú</th>
                    <th className="py-3 px-3">Ảnh nhân vật game</th>
                    <th className="py-3 px-3">Video kết quả (Cloudflare R2)</th>
                    <th className="py-3 px-4 text-right">Trạng thái &amp; Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pv-border)] text-xs">
                  {filteredJobs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[var(--pv-muted)]">
                        Không có đơn đặt làm video nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredJobs.map((j) => {
                      const tpl = j.dance_video_templates || {};
                      const tplTitle = tpl.title || j.template_title || 'Đơn đặt làm Video';
                      const tplUrl = tpl.preview_video_url || '';
                      const tplCategory = tpl.category || 'Dance AI';
                      const tplPrice = tpl.price_vcoin ?? j.cost_vcoin ?? 0;
                      const reqImgs = tpl.required_image_count || (Array.isArray(j.character_image_urls) ? j.character_image_urls.length : 1);
                      const customerName = j.customer_name || j.users?.display_name || 'Khách hàng';
                      const customerEmail = j.users?.email || j.user_email || '';
                      const zalo = j.contact_zalo || j.zalo_phone || '';
                      const charUrls: string[] = Array.isArray(j.character_image_urls) ? j.character_image_urls : [];
                      const draftUrl = resultDrafts[j.id] ?? j.result_video_url ?? '';
                      const statusMeta =
                        j.status === 'completed'
                          ? { label: 'ĐÃ HOÀN THÀNH', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' }
                          : j.status === 'processing'
                            ? { label: 'ĐANG XỬ LÝ', cls: 'bg-cyan-500/15 text-cyan-500 border-cyan-500/30' }
                            : j.status === 'accepted'
                              ? { label: 'ĐÃ TIẾP NHẬN', cls: 'bg-sky-500/15 text-sky-500 border-sky-500/30' }
                              : { label: 'CHỜ TIẾP NHẬN', cls: 'bg-amber-500/15 text-amber-500 border-amber-500/30' };

                      return (
                        <tr key={j.id} className="align-top hover:bg-[var(--pv-panel)]/40 transition">
                          <td className="py-3.5 px-4">
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                disabled={!tplUrl}
                                onClick={() => tplUrl && setPreviewVideoUrl(tplUrl)}
                                className="w-16 h-16 rounded-xl bg-black/85 border border-[var(--pv-border)] flex flex-col items-center justify-center text-white shrink-0 cursor-pointer hover:border-[#22d3ee] disabled:opacity-50"
                              >
                                <span className="text-sm">▶</span>
                                <span className="text-[9px] font-extrabold uppercase mt-0.5">Xem mẫu</span>
                              </button>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold uppercase">
                                    {tplCategory}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-extrabold pv-mono">
                                    {tplPrice} VCoin
                                  </span>
                                </div>
                                <div className="font-bold text-sm text-[var(--pv-text)]">{tplTitle}</div>
                                <div className="text-[11px] text-[var(--pv-muted)]">Yêu cầu: {reqImgs} nhân vật</div>
                                {tplUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewVideoUrl(tplUrl)}
                                    className="text-[11px] font-bold text-[#0ea5ad] hover:underline cursor-pointer"
                                  >
                                    ▶ Phát video mẫu full
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 space-y-1">
                            <div className="font-bold text-[var(--pv-text)]">{customerName}</div>
                            {customerEmail && <div className="text-[11px] text-[var(--pv-muted)]">{customerEmail}</div>}
                            {zalo && (
                              <div className="text-[11px]">
                                Zalo:{' '}
                                <a
                                  href={`https://zalo.me/${String(zalo).replace(/\D/g, '')}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[#0ea5ad] font-bold hover:underline"
                                >
                                  {zalo}
                                </a>
                              </div>
                            )}
                            {j.created_at && (
                              <div className="text-[10.5px] pv-mono text-[var(--pv-muted)]">
                                {new Date(j.created_at).toLocaleString('vi-VN')}
                              </div>
                            )}
                            {j.note && (
                              <div className="text-[11px] text-[var(--pv-text)] bg-[var(--pv-panel)] rounded-lg px-2.5 py-1.5 border border-[var(--pv-border)] max-w-[220px]">
                                {j.note}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3">
                            {charUrls.length > 0 ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap gap-1.5">
                                  {charUrls.map((imgUrl, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setZoomImg(imgUrl)}
                                      className="relative w-12 h-12 rounded-xl overflow-hidden border border-[var(--pv-border)] hover:border-[#22d3ee] cursor-pointer"
                                    >
                                      <img src={imgUrl} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                                      <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] font-bold text-center">
                                        Ảnh {idx + 1}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                                <div className="text-[10.5px] text-[var(--pv-muted)]">{charUrls.length} ảnh nhân vật</div>
                              </div>
                            ) : (
                              <span className="text-[var(--pv-muted)]">Không có ảnh</span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 space-y-2 min-w-[240px]">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="url"
                                value={draftUrl}
                                onChange={(e) => setResultDrafts((prev) => ({ ...prev, [j.id]: e.target.value }))}
                                onBlur={async () => {
                                  const trimmed = draftUrl.trim();
                                  if (trimmed && trimmed !== (j.result_video_url || '')) {
                                    await adminDanceVideoAction({
                                      action: 'update-job',
                                      id: j.id,
                                      status: j.status === 'pending' ? 'completed' : j.status,
                                      resultVideoUrl: trimmed,
                                    });
                                    notify('Đã lưu URL video kết quả!', 'success');
                                    void load();
                                  }
                                }}
                                placeholder="https://... (URL video R2)"
                                className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[11px] pv-mono"
                              />
                              {draftUrl && (
                                <a
                                  href={draftUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="h-8 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] inline-flex items-center justify-center text-xs hover:border-[#22d3ee]"
                                  title="Mở video kết quả"
                                >
                                  ↗
                                </a>
                              )}
                            </div>
                            <label className="w-full h-8 px-3 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] hover:border-[#22d3ee] text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5">
                              <span>{uploadingJobId === j.id ? `Đang tải lên R2 (${uploadingJobPct}%)...` : '⬆ Tải Video Kết Quả Lên R2'}</span>
                              <input
                                type="file"
                                accept="video/*"
                                className="hidden"
                                disabled={uploadingJobId === j.id}
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!f) return;
                                  setUploadingJobId(j.id);
                                  setUploadingJobPct(5);
                                  try {
                                    const url = await uploadFileToR2(f, 'dance-results', (pct) =>
                                      setUploadingJobPct(Math.max(5, Math.min(100, Math.round(pct)))),
                                    );
                                    setResultDrafts((prev) => ({ ...prev, [j.id]: url }));
                                    await adminDanceVideoAction({
                                      action: 'update-job',
                                      id: j.id,
                                      status: 'completed',
                                      resultVideoUrl: url,
                                    });
                                    notify('Đã upload video kết quả lên R2!', 'success');
                                    void load();
                                  } catch (err: any) {
                                    notify(err?.message || 'Lỗi tải video lên R2.', 'error');
                                  } finally {
                                    setUploadingJobId(null);
                                    setUploadingJobPct(0);
                                  }
                                }}
                              />
                            </label>
                          </td>

                          <td className="py-3.5 px-4 text-right space-y-2">
                            <div>
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${statusMeta.cls}`}>
                                • {statusMeta.label}
                              </span>
                            </div>
                            <div className="flex flex-col items-end gap-1.5">
                              <select
                                value={j.status}
                                onChange={async (e) => {
                                  await adminDanceVideoAction({
                                    action: 'update-job',
                                    id: j.id,
                                    status: e.target.value,
                                    resultVideoUrl: draftUrl || j.result_video_url || '',
                                  });
                                  notify('Đã cập nhật trạng thái đơn!', 'success');
                                  void load();
                                }}
                                className="h-8 px-2.5 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold"
                              >
                                <option value="pending">Chờ tiếp nhận</option>
                                <option value="accepted">Đã tiếp nhận</option>
                                <option value="processing">Đang xử lý</option>
                                <option value="completed">Đã hoàn thành</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  confirm({
                                    title: 'Xóa đơn đặt làm',
                                    message: 'Xóa đơn này khỏi danh sách? (Chỉ xóa được khi đơn chưa tiếp nhận)',
                                    isDanger: true,
                                    onConfirm: async () => {
                                      try {
                                        await adminDanceVideoAction({ action: 'delete-job', id: j.id });
                                        notify('Đã xóa đơn!', 'success');
                                        void load();
                                      } catch (err: any) {
                                        notify(err?.message || 'Không thể xóa đơn.', 'error');
                                      }
                                    },
                                  })
                                }
                                className="h-8 px-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs font-bold cursor-pointer"
                              >
                                🗑 Xóa đơn
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="tst-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-[var(--pv-text)]">
                Danh sách video mẫu chuyển động
              </h3>
              <p className="text-xs text-[var(--pv-muted)] mt-0.5">
                Các mẫu đang bật trạng thái &quot;Đang mở&quot; sẽ được khách hàng nhìn thấy và đặt đơn.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingTpl({
                  title: '',
                  category: 'Dance Tiktok',
                  price_vcoin: 50,
                  required_image_count: 1,
                  display_order: templates.length + 1,
                  preview_video_url: '',
                  description: '',
                  is_active: true,
                })
              }
              className="px-4 py-2 rounded-xl tst-btn-cyan text-xs font-extrabold cursor-pointer"
            >
              + TẠO MẪU VIDEO MỚI
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {templates.map((t) => {
              const createdMs = t.created_at ? new Date(t.created_at).getTime() : 0;
              const isNew = Boolean(createdMs && Date.now() - createdMs <= 7 * 24 * 60 * 60 * 1000);
              return (
              <div key={t.id} className="tst-card rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold uppercase">
                        {t.category || 'Dance AI'}
                      </span>
                      {isNew ? (
                        <span
                          style={{ color: '#ffffff' }}
                          className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#10b981] to-[#06b6d4] text-[9.5px] font-extrabold tracking-wide shadow-sm"
                        >
                          ✨ NEW
                        </span>
                      ) : (
                        <span
                          style={{ color: '#ffffff' }}
                          className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#f97316] to-[#ef4444] text-[9.5px] font-extrabold tracking-wide shadow-sm"
                        >
                          🔥 HOT
                        </span>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        t.is_active !== false
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-slate-500/15 text-[var(--pv-muted)]'
                      }`}
                    >
                      {t.is_active !== false ? 'ĐANG MỞ' : 'ĐANG ẨN'}
                    </span>
                  </div>

                  <div className="aspect-video rounded-xl overflow-hidden bg-black border border-[var(--pv-border)]">
                    {t.preview_video_url ? (
                      <video
                        src={t.preview_video_url}
                        controls
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[var(--pv-muted)]">
                        Chưa có video
                      </div>
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-[var(--pv-text)] leading-snug">{t.title}</div>
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10.5px] font-extrabold pv-mono shrink-0">
                      {t.price_vcoin} VC
                    </span>
                  </div>

                  {t.description && (
                    <p className="text-[11.5px] text-[var(--pv-muted)] line-clamp-2">{t.description}</p>
                  )}

                  <div className="text-[11px] font-semibold text-pink-500">
                    👤 Cần {t.required_image_count} ảnh nhân vật Audition
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--pv-border)] flex items-center justify-between gap-2">
                  <span className="text-[11px] pv-mono text-[var(--pv-muted)]">
                    Thứ tự: {t.display_order ?? 0}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingTpl(t)}
                      title="Chỉnh sửa"
                      className="w-8 h-8 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] hover:border-[#22d3ee] text-xs font-bold cursor-pointer flex items-center justify-center"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirm({
                          title: 'Xóa Video mẫu',
                          message: `Xóa mẫu ${t.title}?`,
                          isDanger: true,
                          onConfirm: async () => {
                            await adminDanceVideoAction({ action: 'delete-template', id: t.id });
                            notify('Đã xóa Video mẫu!', 'success');
                            void load();
                          },
                        })
                      }
                      title="Xóa"
                      className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-bold cursor-pointer flex items-center justify-center"
                    >
                      🗑
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rich Create/Edit Template Modal matching AuditionAI */}
      {editingTpl && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="tst-card rounded-2xl w-full max-w-lg p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#0ea5ad]">
                  QUẢN TRỊ VIDEO CATALOG
                </div>
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)] uppercase mt-0.5">
                  {editingTpl.id ? 'CHỈNH SỬA VIDEO MẪU' : 'TẠO VIDEO MẪU MỚI'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="w-8 h-8 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mb-1">
                  TÊN VIDEO MẪU *
                </label>
                <input
                  value={editingTpl.title || ''}
                  onChange={(e) => setEditingTpl({ ...editingTpl, title: e.target.value })}
                  placeholder="Ví dụ: Trends Nhảy Tiktok 1"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mb-1">
                    DANH MỤC
                  </label>
                  <input
                    value={editingTpl.category || ''}
                    onChange={(e) => setEditingTpl({ ...editingTpl, category: e.target.value })}
                    placeholder="Dance Tiktok"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mb-1">
                    GIÁ VCOIN *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingTpl.price_vcoin ?? 50}
                    onChange={(e) => setEditingTpl({ ...editingTpl, price_vcoin: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mb-1">
                    SỐ ẢNH NHÂN VẬT YÊU CẦU (1-8)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={editingTpl.required_image_count ?? 1}
                    onChange={(e) => setEditingTpl({ ...editingTpl, required_image_count: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mb-1">
                    THỨ TỰ HIỂN THỊ
                  </label>
                  <input
                    type="number"
                    value={editingTpl.display_order ?? 1}
                    onChange={(e) => setEditingTpl({ ...editingTpl, display_order: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                  URL VIDEO PREVIEW (CLOUDFLARE R2) *
                </label>
                <input
                  value={editingTpl.preview_video_url || ''}
                  onChange={(e) => setEditingTpl({ ...editingTpl, preview_video_url: e.target.value })}
                  placeholder="https://media.auditionai.io.vn/..."
                  className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono"
                />
                <label className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] hover:border-[#22d3ee] font-bold cursor-pointer flex items-center justify-center gap-2">
                  <span>{uploadingTplVideo ? `Đang tải video lên R2 (${uploadingTplPct}%)...` : '⬇ Bấm vào đây để tải tệp video MP4/MOV lên Cloudflare R2'}</span>
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    disabled={uploadingTplVideo}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      setUploadingTplVideo(true);
                      setUploadingTplPct(5);
                      try {
                        const url = await uploadFileToR2(f, 'dance-templates', (pct) =>
                          setUploadingTplPct(Math.max(5, Math.min(100, Math.round(pct)))),
                        );
                        setEditingTpl((prev: any) => (prev ? { ...prev, preview_video_url: url } : prev));
                        notify('Đã tải video mẫu lên R2!', 'success');
                      } catch (err: any) {
                        notify(err?.message || 'Lỗi tải video lên R2.', 'error');
                      } finally {
                        setUploadingTplVideo(false);
                        setUploadingTplPct(0);
                      }
                    }}
                  />
                </label>
                {editingTpl.preview_video_url && (
                  <div className="space-y-1">
                    <span className="text-[11px] italic text-[var(--pv-muted)]">Xem trước video mẫu:</span>
                    <video
                      src={editingTpl.preview_video_url}
                      controls
                      preload="metadata"
                      className="w-full max-h-44 rounded-xl bg-black border border-[var(--pv-border)]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)] mb-1">
                  MÔ TẢ CHUYỂN ĐỘNG
                </label>
                <textarea
                  rows={3}
                  value={editingTpl.description || ''}
                  onChange={(e) => setEditingTpl({ ...editingTpl, description: e.target.value })}
                  placeholder="Trends nhảy Tiktok theo nhạc, nhận làm Clip nhảy theo yêu cầu..."
                  className="w-full p-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] resize-none"
                />
              </div>

              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingTpl.is_active !== false}
                  onChange={(e) => setEditingTpl({ ...editingTpl, is_active: e.target.checked })}
                />
                <span>Kích hoạt hiển thị video mẫu này cho khách hàng</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--pv-border)]">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="px-4 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold cursor-pointer"
              >
                HỦY BỎ
              </button>
              <button
                type="button"
                disabled={savingTpl}
                onClick={async () => {
                  setSavingTpl(true);
                  try {
                    await adminDanceVideoAction({ action: 'save-template', template: editingTpl });
                    setEditingTpl(null);
                    notify('Đã lưu Video mẫu!', 'success');
                    void load();
                  } catch (err: any) {
                    notify(err?.message || 'Không thể lưu Video mẫu.', 'error');
                  } finally {
                    setSavingTpl(false);
                  }
                }}
                className="px-5 py-2 rounded-xl tst-btn-cyan text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {savingTpl ? 'ĐANG LƯU...' : '✓ LƯU VIDEO MẪU'}
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      {previewVideoUrl && (
        <Preview10ModalPortal>
        <div
          className="fixed inset-0 z-[10000] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewVideoUrl(null)}
        >
          <div className="w-full max-w-2xl space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewVideoUrl(null)}
                className="px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs font-bold cursor-pointer"
              >
                ✕ Đóng
              </button>
            </div>
            <video src={previewVideoUrl} controls autoPlay className="w-full max-h-[80vh] rounded-2xl bg-black" />
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      {zoomImg && (
        <Preview10ModalPortal>
        <div
          className="fixed inset-0 z-[10000] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setZoomImg(null)}
        >
          <img src={zoomImg} alt="" className="max-w-full max-h-[85vh] rounded-2xl" />
        </div>
        </Preview10ModalPortal>
      )}
    </div>
  );
};
