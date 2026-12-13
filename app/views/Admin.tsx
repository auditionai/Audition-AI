import React, { useCallback, useEffect, useState } from 'react';
import {
  getAdminOverviewStats,
  getAdminQueueHealthReport,
  getAdminQueueJobs,
  getAdminStats,
} from '../../services/economyService';
import { checkConnection } from '../../services/geminiService';
import { checkSupabaseConnection } from '../../services/supabaseClient';
import { checkR2Connection } from '../../services/storageService';
import { PvIcon, type PvIconName } from '../../preview/shared/PreviewIcons';
import { Preview10ModalPortal } from '../components/ModalPortal';
import {
  AbusePanel,
  DanceVideoPanel,
  QueuePanel,
  TransactionsPanel,
  UsersPanel,
} from './admin/AdminOperationsPanels';
import { MarketingPanel, PackagesPanel, PricingPanel } from './admin/AdminCommercePanels';
import { ShowcasePanel, SystemPanel, ToursPanel } from './admin/AdminExperiencePanels';
import { LandingMediaPanel } from './admin/AdminLandingMediaPanel';
import { AdminSeasonalThemePanel } from './admin/AdminSeasonalThemePanel';

type AdminTabId =
  | 'overview'
  | 'transactions'
  | 'users'
  | 'giftcode_abuse'
  | 'queue'
  | 'dance_video'
  | 'packages'
  | 'marketing'
  | 'pricing'
  | 'showcase'
  | 'tours'
  | 'landing_media'
  | 'seasonal_theme'
  | 'system';

interface AdminTabDef {
  id: AdminTabId;
  label: string;
  desc: string;
  group: 'operations' | 'commerce' | 'experience';
  icon: PvIconName;
}

const ADMIN_TABS: AdminTabDef[] = [
  { id: 'overview', label: 'Tổng quan', desc: 'KPI hệ thống & hiệu suất 14 công cụ AI', group: 'operations', icon: 'grid' },
  { id: 'transactions', label: 'Giao dịch', desc: 'Duyệt, từ chối và đối soát đơn SePay', group: 'operations', icon: 'coins' },
  { id: 'users', label: 'Người dùng', desc: 'Quản lý tài khoản, số dư Vcoin & phân quyền', group: 'operations', icon: 'user' },
  { id: 'giftcode_abuse', label: 'Vi phạm code', desc: 'Phát hiện và xử lý gian lận Giftcode', group: 'operations', icon: 'shield' },
  { id: 'queue', label: 'Queue Jobs', desc: 'Giám sát luồng render, cứu timeout & retry', group: 'operations', icon: 'activity' },
  { id: 'dance_video', label: 'Đặt làm video AI', desc: 'Quản lý đơn Copy Dance & video mẫu', group: 'operations', icon: 'video' },
  { id: 'packages', label: 'Gói nạp', desc: 'Cấu hình gói nạp Vcoin & khuyến mãi', group: 'commerce', icon: 'gift' },
  { id: 'marketing', label: 'Sự kiện & Code', desc: 'Sự kiện giảm giá & phát hành Giftcode', group: 'commerce', icon: 'sparkles' },
  { id: 'pricing', label: 'Bảng giá', desc: 'Điều chỉnh giá Vcoin & Provider mặc định', group: 'commerce', icon: 'coins' },
  { id: 'showcase', label: 'Ảnh publish', desc: 'Kiểm duyệt thư viện Showcase cộng đồng', group: 'experience', icon: 'image' },
  { id: 'tours', label: 'Hướng dẫn', desc: 'Cấu hình App Tour Desktop & Mobile', group: 'experience', icon: 'guide' },
  { id: 'landing_media', label: 'Ảnh & Video Landing', desc: 'Tải lên & thay đổi toàn bộ ảnh, video trang chủ', group: 'experience', icon: 'image' },
  { id: 'seasonal_theme', label: 'Chủ đề & Lễ hội', desc: 'Tuyết rơi Noel, Tết, Mùa Xuân/Hè/Thu, Valentine & nhạc nền', group: 'experience', icon: 'sparkles' },
  { id: 'system', label: 'Hệ thống', desc: 'Bảo trì, thông báo, media & API Keys', group: 'experience', icon: 'settings' },
];

const GROUP_LABELS: Record<AdminTabDef['group'], string> = {
  operations: 'Vận hành',
  commerce: 'Kinh doanh',
  experience: 'Trải nghiệm',
};

export const Preview10Admin: React.FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [health, setHealth] = useState({
    claude: 'checking' as 'online' | 'offline' | 'checking',
    supabase: 'checking' as 'online' | 'offline' | 'checking',
    r2: 'checking' as 'online' | 'offline' | 'checking',
  });
  const [overview, setOverview] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [queueSummary, setQueueSummary] = useState<any>(null);
  const [queueWatchdogDue, setQueueWatchdogDue] = useState<number>(0);

  const loadData = useCallback(async () => {
    setSyncing(true);
    try {
      const [ov, st, qRes, qHealth, claudeOk, sbOk, r2Ok] = await Promise.all([
        getAdminOverviewStats().catch(() => null),
        getAdminStats().catch(() => null),
        getAdminQueueJobs({ limit: 40 }).catch(() => null),
        getAdminQueueHealthReport().catch(() => null),
        checkConnection().then((r: any) => Boolean(r?.ok ?? r)).catch(() => false),
        checkSupabaseConnection().then((r: any) => Boolean(r?.ok ?? r)).catch(() => false),
        checkR2Connection().then((r: any) => Boolean(r?.ok ?? r)).catch(() => false),
      ]);
      if (ov) setOverview(ov);
      if (st) setStats(st);
      if (qRes?.summary) setQueueSummary(qRes.summary);
      const liveRep: any = qHealth?.liveDbReport;
      setQueueWatchdogDue(liveRep && !liveRep.error ? Number(liveRep.watchdogDue || 0) : 0);
      setHealth({
        claude: claudeOk ? 'online' : 'offline',
        supabase: sbOk ? 'online' : 'offline',
        r2: r2Ok ? 'online' : 'offline',
      });
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadData();
    }
  }, [isAdmin, loadData]);

  if (!isAdmin) {
    return (
      <div className="w-full p-6 lg:p-10">
        <div className="tst-card rounded-3xl p-10 text-center space-y-3 max-w-lg mx-auto">
          <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">Truy cập bị giới hạn</h2>
          <p className="text-xs text-[var(--pv-muted)]">Khu vực quản trị chỉ dành cho tài khoản Quản trị viên.</p>
        </div>
      </div>
    );
  }

  const currentMeta = ADMIN_TABS.find((t) => t.id === activeTab) || ADMIN_TABS[0];
  const dash = stats?.dashboard || overview || {};
  const featureRows: any[] = dash?.aiUsage || stats?.featureUsage || overview?.featureUsage || [];
  const totalFeatureUses = featureRows.reduce((acc, r) => acc + Number(r.count ?? r.uses ?? 0), 0);
  const totalVcoinSpent = featureRows.reduce((acc, r) => acc + Number(r.vcoins ?? r.vcoin ?? r.totalVcoin ?? 0), 0);
  const totalRevenueVnd = featureRows.reduce(
    (acc, r) => acc + Number(r.revenue ?? Number(r.vcoins ?? r.vcoin ?? r.totalVcoin ?? 0) * 1000),
    0
  );
  const avgVcoinPerUse = totalFeatureUses > 0 ? (totalVcoinSpent / totalFeatureUses).toFixed(1) : '0';
  const topFeature = featureRows[0];
  const maxUses = Math.max(1, ...featureRows.map((r) => Number(r.count ?? r.uses ?? 0)));
  const pendingTxCount = Array.isArray(stats?.transactions)
    ? stats.transactions.filter((tx: any) => tx?.status === 'pending').length
    : 0;
  const failedQueueCount = Number(queueSummary?.failed || 0);

  return (
    <div className="w-full p-3 sm:p-6 lg:p-7">
      <div className="flex flex-col lg:flex-row gap-4 lg:gap-5 items-start">
        {/* Left Sub-Navigation Rail (Desktop Only) */}
        <aside className="hidden lg:block w-60 shrink-0 tst-card rounded-2xl p-3 sticky top-16 space-y-3">
          {(['operations', 'commerce', 'experience'] as const).map((group) => (
            <div key={group} className="space-y-1">
              <div className="px-2.5 text-[10px] pv-mono font-bold uppercase tracking-wider text-[var(--pv-dim)]">
                {GROUP_LABELS[group]}
              </div>
              <div className="flex flex-col gap-1">
                {ADMIN_TABS.filter((t) => t.group === group).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left ${
                        active
                          ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/50'
                          : 'text-[var(--pv-muted)] hover:bg-[var(--pv-panel)] hover:text-[var(--pv-text)] border border-transparent'
                      }`}
                    >
                      <PvIcon previewId="preview10" name={tab.icon} size={14} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Dedicated Mobile Admin Header + Quick Strip */}
        <div className="lg:hidden w-full tst-card rounded-2xl p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--pv-accent-soft)] border border-[var(--pv-accent)]/35 text-[var(--pv-accent-deep)] flex items-center justify-center shrink-0 mt-0.5">
                <PvIcon previewId="preview10" name={currentMeta.icon} size={16} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] pv-mono font-bold uppercase tracking-wider text-[var(--pv-accent-deep)]">
                    {GROUP_LABELS[currentMeta.group]}
                  </span>
                </div>
                <h1 className="pv-display text-base font-extrabold text-[var(--pv-text)] truncate">
                  {currentMeta.label}
                </h1>
                <p className="text-[11px] text-[var(--pv-muted)] line-clamp-1">{currentMeta.desc}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={syncing}
                onClick={() => void loadData()}
                title="Đồng bộ dữ liệu"
                className="w-8 h-8 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)] flex items-center justify-center cursor-pointer"
              >
                <PvIcon
                  previewId="preview10"
                  name="refresh"
                  size={13}
                  className={syncing ? 'animate-spin text-[var(--pv-accent-deep)]' : ''}
                />
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="h-8 px-3 rounded-full bg-[var(--pv-accent)] text-[#08121b] text-[11.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-sm"
              >
                <span>Danh mục</span>
                <span className="text-[10px]">▾</span>
              </button>
            </div>
          </div>

          {/* System Health Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['Claude', health.claude],
                ['Supabase', health.supabase],
                ['R2', health.r2],
              ] as const
            ).map(([label, state]) => (
              <span
                key={label}
                className="px-2 py-0.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[10.5px] font-semibold text-[var(--pv-muted)] inline-flex items-center gap-1.5"
              >
                <i
                  className={`w-1.5 h-1.5 rounded-full ${
                    state === 'online' ? 'bg-emerald-500' : state === 'offline' ? 'bg-rose-500' : 'bg-amber-400'
                  }`}
                />
                {label}
              </span>
            ))}
          </div>

          {/* Single-row horizontal quick-tab strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {ADMIN_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/45'
                      : 'bg-[var(--pv-panel)] text-[var(--pv-muted)] border border-[var(--pv-border)]'
                  }`}
                >
                  <PvIcon previewId="preview10" name={tab.icon} size={12} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Admin Module Picker Modal */}
        {mobileMenuOpen && (
          <Preview10ModalPortal>
            <div
              className="lg:hidden fixed inset-0 z-[10000] bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 pb-[74px]"
              onClick={() => setMobileMenuOpen(false)}
            >
              <div
                className="tst-card rounded-2xl w-full max-w-lg max-h-[80vh] overflow-y-auto p-4 space-y-4 shadow-2xl pv-modal-pop"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-[var(--pv-border)] pb-2.5">
                  <div>
                    <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
                      Khu vực Quản trị ({ADMIN_TABS.length})
                    </div>
                    <div className="text-[11px] text-[var(--pv-muted)]">Chọn nhanh chức năng quản lý</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-full bg-[var(--pv-panel)] text-[var(--pv-muted)]"
                  >
                    <PvIcon previewId="preview10" name="close" size={15} />
                  </button>
                </div>

                {(['operations', 'commerce', 'experience'] as const).map((group) => (
                  <div key={group} className="space-y-2">
                    <div className="text-[10.5px] pv-mono font-bold uppercase tracking-wider text-[var(--pv-accent-deep)]">
                      {GROUP_LABELS[group]}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {ADMIN_TABS.filter((t) => t.group === group).map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setActiveTab(tab.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`p-2.5 rounded-xl border text-left space-y-1 transition-all ${
                              active
                                ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)]/60 text-[var(--pv-accent-deep)]'
                                : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-text)]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <PvIcon previewId="preview10" name={tab.icon} size={13} />
                              <span className="truncate">{tab.label}</span>
                            </div>
                            <div className="text-[10px] text-[var(--pv-muted)] line-clamp-1">{tab.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Preview10ModalPortal>
        )}

        {/* Right Main Content Area */}
        <div className="flex-1 min-w-0 w-full space-y-4 lg:space-y-5">
          {/* Compact Workspace Header (Desktop Only) */}
          <div className="hidden lg:flex tst-card rounded-2xl px-5 py-4 flex-row items-center justify-between gap-3">
            <div>
              <h1 className="pv-display text-lg sm:text-xl font-extrabold text-[var(--pv-text)]">{currentMeta.label}</h1>
              <p className="text-xs text-[var(--pv-muted)]">{currentMeta.desc}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['Claude', health.claude],
                  ['Supabase', health.supabase],
                  ['R2', health.r2],
                ] as const
              ).map(([label, state]) => (
                <span
                  key={label}
                  className="px-2.5 py-1 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[11px] font-semibold text-[var(--pv-text)] flex items-center gap-1.5"
                >
                  <i
                    className={`w-1.5 h-1.5 rounded-full ${
                      state === 'online' ? 'bg-emerald-500' : state === 'offline' ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                  />
                  {label}
                </span>
              ))}
              <button
                type="button"
                disabled={syncing}
                onClick={() => void loadData()}
                className="px-3.5 py-1.5 rounded-full bg-[var(--pv-accent)] hover:bg-[var(--pv-accent-hover)] text-[#08121b] text-xs font-bold flex items-center gap-1.5"
              >
                <PvIcon previewId="preview10" name="refresh" size={13} />
                {syncing ? 'Đang tải...' : 'Đồng bộ'}
              </button>
            </div>
          </div>

          {/* Active Module Body */}
          {activeTab === 'overview' && (
            <div className="space-y-4 sm:space-y-5">
              {/* Cần xử lý (Actionable Alerts Card) */}
              <div className="tst-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </span>
                  <div>
                    <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">Cần xử lý</div>
                    <div className="text-[11px] text-[var(--pv-muted)]">
                      Những điểm cần quản trị viên chú ý ngay.
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('transactions')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 hover:border-amber-500/45 flex items-center justify-between text-xs font-semibold text-[var(--pv-text)] transition cursor-pointer"
                  >
                    <span>
                      <strong className="pv-mono text-amber-500">{pendingTxCount}</strong> giao dịch nạp đang chờ
                    </span>
                    <span className="text-[var(--pv-muted)]">›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('queue')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 hover:border-rose-500/45 flex items-center justify-between text-xs font-semibold text-[var(--pv-text)] transition cursor-pointer"
                  >
                    <span>
                      <strong className="pv-mono text-rose-500">{failedQueueCount}</strong> job lỗi ·{' '}
                      <strong className="pv-mono text-amber-500">{queueWatchdogDue}</strong> poll quá hạn
                    </span>
                    <span className="text-[var(--pv-muted)]">›</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {[
                  { label: 'Truy cập hôm nay', val: dash.visitsToday ?? 0, tag: 'LIVE' },
                  { label: 'Truy cập 30 ngày', val: (dash.visitsTotal ?? 0).toLocaleString('vi-VN'), tag: '30D' },
                  { label: 'User mới hôm nay', val: dash.newUsersToday ?? 0, tag: 'TODAY' },
                  { label: 'Tổng User', val: (dash.usersTotal ?? 0).toLocaleString('vi-VN'), tag: 'TOTAL' },
                  { label: 'Ảnh hôm nay', val: dash.imagesToday ?? 0, tag: 'RENDER' },
                  { label: 'Ảnh 30 ngày', val: (dash.imagesTotal ?? 0).toLocaleString('vi-VN'), tag: '30D' },
                ].map((kpi) => (
                  <div key={kpi.label} className="tst-card rounded-2xl p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--pv-muted)]">{kpi.label}</span>
                      <span className="text-[9px] pv-mono font-bold px-1.5 py-0.5 rounded bg-[var(--pv-panel)] text-[var(--pv-dim)]">
                        {kpi.tag}
                      </span>
                    </div>
                    <div className="pv-display text-2xl font-extrabold text-[var(--pv-text)] tabular-nums">{kpi.val}</div>
                  </div>
                ))}
              </div>

              <div className="tst-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                      Phân tích Hiệu suất & Doanh thu Công cụ AI
                    </h2>
                    <p className="text-xs text-[var(--pv-muted)]">
                      Thống kê lượt sử dụng, Vcoin tiêu thụ và doanh thu ước tính (1 VC = 1.000đ) theo từng công cụ
                    </p>
                  </div>
                </div>

                {/* 4 Analytics Summary Cards (matching AIUsageAnalyticsV2) */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--pv-muted)]">Tổng lượt sử dụng</div>
                    <div className="pv-display text-xl font-extrabold text-[var(--pv-text)] pv-mono">
                      {totalFeatureUses.toLocaleString('vi-VN')}
                    </div>
                    <div className="text-[10.5px] text-[var(--pv-dim)]">{featureRows.length} công cụ có dữ liệu</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--pv-muted)]">Vcoin tiêu thụ</div>
                    <div className="pv-display text-xl font-extrabold text-[#076f77] pv-mono">
                      {totalVcoinSpent.toLocaleString('vi-VN')} VC
                    </div>
                    <div className="text-[10.5px] text-[var(--pv-dim)]">TB {avgVcoinPerUse} VC / lượt</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--pv-muted)]">Doanh thu ước tính</div>
                    <div className="pv-display text-xl font-extrabold text-emerald-500 pv-mono">
                      {totalRevenueVnd.toLocaleString('vi-VN')}đ
                    </div>
                    <div className="text-[10.5px] text-[var(--pv-dim)]">Quy đổi theo giá trị Vcoin</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--pv-muted)]">Tính năng dẫn đầu</div>
                    <div className="text-sm font-extrabold text-[var(--pv-text)] truncate pt-1">
                      {topFeature ? topFeature.feature || topFeature.toolName || topFeature.name || topFeature.tool || topFeature.toolId : '—'}
                    </div>
                    <div className="text-[10.5px] text-[var(--pv-dim)] pv-mono">
                      {topFeature ? `${Number(topFeature.count ?? topFeature.uses ?? 0).toLocaleString('vi-VN')} lượt` : 'Chưa có dữ liệu'}
                    </div>
                  </div>
                </div>

                {featureRows.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--pv-muted)]">Đang tải bảng xếp hạng công cụ...</div>
                ) : (
                  <>
                    {/* Mobile Card List */}
                    <div className="md:hidden space-y-2.5">
                      {featureRows.map((row, idx) => {
                        const uses = Number(row.count ?? row.uses ?? 0);
                        const vcoin = Number(row.vcoins ?? row.vcoin ?? row.totalVcoin ?? 0);
                        const revenue = Number(row.revenue ?? vcoin * 1000);
                        const pctBar = Math.round((uses / maxUses) * 100);
                        const sharePct = totalFeatureUses > 0 ? ((uses / totalFeatureUses) * 100).toFixed(1) : '0.0';
                        return (
                          <div
                            key={row.toolId || row.tool || row.name || idx}
                            className="p-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`inline-flex w-6 h-6 rounded-lg text-[11px] font-extrabold pv-mono items-center justify-center shrink-0 ${
                                    idx === 0
                                      ? 'bg-amber-500/20 text-amber-500'
                                      : idx === 1
                                        ? 'bg-slate-400/20 text-slate-400'
                                        : idx === 2
                                          ? 'bg-orange-500/20 text-orange-400'
                                          : 'bg-[var(--pv-surface)] text-[var(--pv-dim)]'
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                                <span className="text-xs font-bold text-[var(--pv-text)] truncate">
                                  {row.feature || row.toolName || row.name || row.tool || row.toolId}
                                </span>
                              </div>
                              <span className="text-[11px] pv-mono font-bold text-[var(--pv-muted)] shrink-0">
                                {sharePct}%
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[var(--pv-sunken)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] to-[#0ea5b7]"
                                style={{ width: `${pctBar}%` }}
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px]">
                              <div>
                                <div className="text-[var(--pv-dim)]">Lượt dùng</div>
                                <div className="font-bold pv-mono text-[var(--pv-text)]">{uses.toLocaleString('vi-VN')}</div>
                              </div>
                              <div>
                                <div className="text-[var(--pv-dim)]">Vcoin</div>
                                <div className="font-bold pv-mono text-[#076f77]">{vcoin.toLocaleString('vi-VN')} VC</div>
                              </div>
                              <div className="text-right">
                                <div className="text-[var(--pv-dim)]">Doanh thu</div>
                                <div className="font-bold pv-mono text-emerald-500">{revenue.toLocaleString('vi-VN')}đ</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-[var(--pv-border)]">
                      <table className="w-full text-left border-collapse min-w-[660px]">
                      <thead>
                        <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                          <th className="py-2.5 px-3 w-12">Top</th>
                          <th className="py-2.5 px-3">Công cụ AI</th>
                          <th className="py-2.5 px-3">Tỷ trọng</th>
                          <th className="py-2.5 px-3 text-right">Lượt dùng</th>
                          <th className="py-2.5 px-3 text-right">Vcoin</th>
                          <th className="py-2.5 px-3 text-right">Doanh thu ước tính</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--pv-border)] text-xs">
                        {featureRows.map((row, idx) => {
                          const uses = Number(row.count ?? row.uses ?? 0);
                          const vcoin = Number(row.vcoins ?? row.vcoin ?? row.totalVcoin ?? 0);
                          const revenue = Number(row.revenue ?? vcoin * 1000);
                          const pctBar = Math.round((uses / maxUses) * 100);
                          const sharePct = totalFeatureUses > 0 ? ((uses / totalFeatureUses) * 100).toFixed(1) : '0.0';
                          return (
                            <tr key={row.toolId || row.tool || row.name || idx} className="hover:bg-[var(--pv-panel)]/60">
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex w-6 h-6 rounded-lg text-[11px] font-extrabold pv-mono items-center justify-center ${
                                    idx === 0
                                      ? 'bg-amber-500/20 text-amber-500'
                                      : idx === 1
                                        ? 'bg-slate-400/20 text-slate-400'
                                        : idx === 2
                                          ? 'bg-orange-500/20 text-orange-400'
                                          : 'text-[var(--pv-dim)]'
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-bold text-[var(--pv-text)]">
                                {row.feature || row.toolName || row.name || row.tool || row.toolId}
                              </td>
                              <td className="py-2.5 px-3 min-w-[160px]">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-2 rounded-full bg-[var(--pv-sunken)] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] to-[#0ea5b7]"
                                      style={{ width: `${pctBar}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] pv-mono text-[var(--pv-muted)] w-11 text-right">
                                    {sharePct}%
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right pv-mono font-bold text-[var(--pv-text)]">
                                {uses.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right pv-mono font-bold text-[#076f77]">
                                {vcoin.toLocaleString('vi-VN')} VC
                              </td>
                              <td className="py-2.5 px-3 text-right pv-mono font-bold text-emerald-500">
                                {revenue.toLocaleString('vi-VN')}đ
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
            </div>
          )}

          {activeTab === 'transactions' && <TransactionsPanel />}
          {activeTab === 'users' && <UsersPanel />}
          {activeTab === 'giftcode_abuse' && <AbusePanel />}
          {activeTab === 'queue' && <QueuePanel />}
          {activeTab === 'dance_video' && <DanceVideoPanel />}
          {activeTab === 'packages' && <PackagesPanel />}
          {activeTab === 'marketing' && <MarketingPanel />}
          {activeTab === 'pricing' && <PricingPanel />}
          {activeTab === 'showcase' && <ShowcasePanel />}
          {activeTab === 'tours' && <ToursPanel />}
          {activeTab === 'landing_media' && <LandingMediaPanel />}
          {activeTab === 'seasonal_theme' && <AdminSeasonalThemePanel />}
          {activeTab === 'system' && <SystemPanel />}
        </div>
      </div>
    </div>
  );
};
