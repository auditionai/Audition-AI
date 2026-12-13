import React, { useEffect, useRef, useState } from 'react';
import type { GeneratedImage } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';

const DAY_NAMES_VI = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY'];

export function formatDateGroupHeading(ts: number): string {
  const d = new Date(ts || Date.now());
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);
  if (diffDays === 0) return 'HÔM NAY';
  if (diffDays === 1) return 'HÔM QUA';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${DAY_NAMES_VI[d.getDay()]}, ${dd}/${mm}`;
}

export function groupItemsByDate<T extends { timestamp?: number }>(items: T[]): Array<{ label: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const label = formatDateGroupHeading(item.timestamp || Date.now());
    const list = groups.get(label);
    if (list) list.push(item);
    else groups.set(label, [item]);
  }
  return Array.from(groups.entries()).map(([label, list]) => ({ label, items: list }));
}

export const parseJobProgressPct = (job: GeneratedImage): number => {
  if (typeof job.progress === 'number' && Number.isFinite(job.progress)) {
    return Math.max(0, Math.min(99, Math.round(job.progress)));
  }
  const raw = String(job.progress || '');
  const match = raw.match(/(\d{1,3})\s*%?/);
  if (match) return Math.max(0, Math.min(99, Number(match[1])));
  if (job.status === 'processing') return 35;
  return 0;
};

/* -------------------------------------------------------------------------- */
/* 1. PROCESSING JOB CARD (Image 5)                                           */
/* -------------------------------------------------------------------------- */
interface ProcessingCardProps {
  job: GeneratedImage;
  aspectClass?: string;
  onCancel: (id: string) => void;
}

export const Preview10ProcessingJobCard: React.FC<ProcessingCardProps> = ({
  job,
  aspectClass = 'aspect-[3/4]',
  onCancel,
}) => {
  const [elapsedSec, setElapsedSec] = useState<number>(() =>
    Math.max(0, Math.floor((Date.now() - (job.timestamp || Date.now())) / 1000))
  );

  useEffect(() => {
    const startTs = job.timestamp || Date.now();
    const sync = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startTs) / 1000)));
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, [job.timestamp]);

  const rawPct = parseJobProgressPct(job);
  const isVideo = job.assetType === 'video';
  // Smooth visual progress floor so the card feels alive even before the server emits granular %
  const estimatedDurationSec = isVideo ? 90 : 35;
  const smoothAutoPct =
    job.status === 'queued'
      ? Math.min(18, 4 + Math.floor(elapsedSec * 0.8))
      : Math.min(92, Math.max(12, Math.round((1 - Math.exp(-elapsedSec / (estimatedDurationSec * 0.55))) * 94)));
  const pct = Math.max(rawPct, smoothAutoPct);

  const rawProgressValue: unknown = job.progress;
  const serverProgressText =
    typeof rawProgressValue === 'string' && rawProgressValue.trim() && !/^\d+%?$/.test(rawProgressValue.trim())
      ? rawProgressValue.trim()
      : '';

  const stageLabel =
    serverProgressText ||
    (job.status === 'queued'
      ? 'Đang hàng đợi...'
      : pct < 35
        ? 'Đang khởi tạo AI...'
        : pct < 70
          ? isVideo
            ? 'Đang dựng chuyển động...'
            : 'Đang vẽ chi tiết 3D...'
          : 'Đang hoàn thiện...');

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(4, pct) / 100);
  const gradId = `pv-proc-grad-${job.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div
      className={`group rounded-2xl bg-[var(--pv-panel,#0f172a)] border border-[#0ea5ad]/35 ${aspectClass} relative flex flex-col items-center justify-between p-2.5 sm:p-3 text-center overflow-hidden shadow-[0_12px_32px_-16px_rgba(34,211,238,0.45)]`}
    >
      {/* Ambient radial glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-85"
        style={{
          background:
            'radial-gradient(65% 55% at 50% 42%, rgba(34,211,238,0.18) 0%, rgba(14,165,173,0.06) 48%, transparent 78%)',
        }}
      />
      {/* Subtle top glowing accent line */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#22d3ee] to-transparent opacity-80" />
      {/* Scanning light sweep */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30 animate-pulse"
        style={{
          background:
            'linear-gradient(125deg, transparent 25%, rgba(34,211,238,0.16) 50%, transparent 75%)',
        }}
      />

      {/* Top Bar: Type Badge + Live Elapsed Timer */}
      <div className="relative z-10 w-full flex items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#0ea5ad]/15 border border-[#0ea5ad]/30 text-[9px] font-extrabold uppercase tracking-wider text-[#0891b2] dark:text-[#67e8f9] truncate">
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22d3ee] opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#06b6d4]" />
          </span>
          <span className="truncate">{isVideo ? 'Video AI' : 'Ảnh AI'}</span>
        </span>
        <span className="px-1.5 py-0.5 rounded-full bg-[var(--pv-surface,#ffffff)]/80 border border-[var(--pv-border,#e2e8f0)] text-[9.5px] font-bold pv-mono text-[var(--pv-muted,#64748b)] tabular-nums shrink-0">
          {mins}:{secs}
        </span>
      </div>

      {/* Center: Radial Progress Ring + Spinning Orbit + Percentage */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto py-1">
        <div className="relative w-[78px] h-[78px] flex items-center justify-center">
          {/* Outer slow-spinning dashed orbit */}
          <svg
            viewBox="0 0 84 84"
            className="absolute inset-0 w-full h-full animate-spin"
            style={{ animationDuration: '9s' }}
            aria-hidden="true"
          >
            <circle
              cx="42"
              cy="42"
              r="39"
              fill="none"
              stroke="#22d3ee"
              strokeOpacity="0.28"
              strokeWidth="1.25"
              strokeDasharray="6 6"
            />
          </svg>

          {/* Main SVG Radial Progress */}
          <svg viewBox="0 0 80 80" className="w-[72px] h-[72px] -rotate-90 drop-shadow-[0_0_10px_rgba(34,211,238,0.35)]">
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22d3ee" />
                <stop offset="55%" stopColor="#06b6d4" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <circle
              cx="40"
              cy="40"
              r={ringRadius}
              fill="none"
              stroke="currentColor"
              className="text-[var(--pv-border,#cbd5e1)] opacity-45"
              strokeWidth="5"
            />
            <circle
              cx="40"
              cy="40"
              r={ringRadius}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </svg>

          {/* Center Numeric % */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-[20px] font-black text-[var(--pv-text,#163244)] tabular-nums tracking-tight leading-none">
              {pct}
              <span className="text-[10px] font-bold text-[#0ea5ad] ml-0.5">%</span>
            </div>
          </div>
        </div>

        {/* Status label */}
        <div className="mt-1.5 max-w-full px-2 py-0.5 rounded-full bg-[var(--pv-surface,#ffffff)]/90 border border-[var(--pv-border,#e2e8f0)] text-[10px] font-semibold text-[var(--pv-text,#163244)] inline-flex items-center gap-1 truncate shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee] animate-pulse shrink-0" />
          <span className="truncate">{stageLabel}</span>
        </div>
      </div>

      {/* Bottom: Shimmer Bar + Cancel Action */}
      <div className="relative z-10 w-full space-y-1.5">
        <div className="w-full h-1 rounded-full bg-[var(--pv-border,#e2e8f0)]/70 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#06b6d4] via-[#22d3ee] to-[#38bdf8] shadow-[0_0_8px_rgba(34,211,238,0.65)] transition-all duration-500"
            style={{ width: `${Math.max(6, pct)}%` }}
          />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCancel(job.id);
          }}
          className="w-full py-1 rounded-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-[10.5px] font-bold text-rose-500 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <span>Hủy tác vụ</span>
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. DISCOUNT SUMMARY CARD ABOVE CTA (Image 7)                               */
/* -------------------------------------------------------------------------- */
interface DiscountCardProps {
  label: string;
  title?: string;
  discountPercent: number;
  originalCost: number;
  finalCost: number;
  endTime?: string;
  nowMs?: number;
}

export function formatFeatureDiscountTitle(featureNameVi?: string): string {
  const clean = (featureNameVi || '').replace(/\s*\([^)]*\)/g, '').trim();
  if (!clean) return 'Ưu đãi tạo AI';
  const lower = clean.toLowerCase();
  if (/^(tạo|chỉnh|xóa|xoá|tách|nâng|ghép|làm|biến|phục|vẽ|đổi)\b/i.test(lower)) {
    return `Ưu đãi khi ${lower}`;
  }
  return `Ưu đãi khi dùng ${clean}`;
}

function formatDiscountCountdown(remainingMs: number): { days: number; hours: string; minutes: string; seconds: string } {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = String(Math.floor((totalSec % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSec % 60).padStart(2, '0');
  return { days, hours, minutes, seconds };
}

export const Preview10DiscountSummaryCard: React.FC<DiscountCardProps> = ({
  label,
  title,
  discountPercent,
  originalCost,
  finalCost,
  endTime,
  nowMs,
}) => {
  const [fallbackNow, setFallbackNow] = useState(() => Date.now());
  const parsedEndMs = endTime ? Date.parse(endTime) : NaN;
  const hasValidEnd = Number.isFinite(parsedEndMs);

  useEffect(() => {
    if (!hasValidEnd || typeof nowMs === 'number') return;
    const id = window.setInterval(() => setFallbackNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasValidEnd, nowMs]);

  const currentMs = typeof nowMs === 'number' ? nowMs : fallbackNow;
  const remainingMs = hasValidEnd ? Math.max(0, parsedEndMs - currentMs) : 0;
  const savedAmount = Math.max(0, originalCost - finalCost);
  const countdown = hasValidEnd && remainingMs > 0 ? formatDiscountCountdown(remainingMs) : null;
  const campaignTitle = title?.trim() || 'Ưu đãi giảm giá';

  return (
    <div className="pv-discount-card relative overflow-hidden rounded-xl px-3 py-2 space-y-1.5">
      <div className="pv-discount-accent pointer-events-none absolute inset-x-0 top-0 h-[2px]" />

      {/* Row 1: Title + Live Countdown + Discount Badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-1.5">
          <svg viewBox="0 0 16 16" fill="currentColor" className="pv-discount-subtitle w-3.5 h-3.5 shrink-0">
            <path d="M8.5 1.5a.5.5 0 0 0-.9-.3L3.2 7.4a.5.5 0 0 0 .4.8h3.3l-.9 6.3a.5.5 0 0 0 .9.3l4.4-6.2a.5.5 0 0 0-.4-.8H7.6l.9-6.3Z" />
          </svg>
          <span className="pv-discount-title truncate text-[11.5px] font-extrabold tracking-tight">
            {campaignTitle}
          </span>
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          {countdown && (
            <span className="pv-discount-timer inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-bold pv-mono">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" className="w-3 h-3 shrink-0 opacity-85">
                <circle cx="8" cy="8" r="6" />
                <path d="M8 4.8V8l2 1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>
                {countdown.days > 0 ? `${countdown.days}d ` : ''}
                {countdown.hours}:{countdown.minutes}:{countdown.seconds}
              </span>
            </span>
          )}
          <span className="inline-flex items-center rounded-md bg-gradient-to-r from-amber-400 to-orange-500 px-1.5 py-0.5 text-[10.5px] font-black text-slate-950 shadow-sm pv-mono">
            -{discountPercent}%
          </span>
        </div>
      </div>

      {/* Row 2: Compact Pricing Breakdown */}
      <div className="pv-discount-pricing flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[10.5px] font-medium text-[var(--pv-muted)] truncate">{label}:</span>
          <span className="text-[11.5px] font-bold line-through text-[var(--pv-muted)] pv-mono">{originalCost} VC</span>
          <span className="pv-discount-save rounded px-1.5 py-0.5 text-[10px] font-extrabold pv-mono">
            -{savedAmount} VC
          </span>
        </div>

        <div className="shrink-0 flex items-baseline gap-1">
          <span className="pv-discount-subtitle text-[10px] font-semibold">Còn</span>
          <span className="pv-discount-final text-[15px] font-black pv-mono leading-none">
            {finalCost} VC
          </span>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. TOPBAR QUEUE STATUS PILL WITH EXPANDABLE PROCESSING STREAM              */
/* -------------------------------------------------------------------------- */
interface StudioQueueBarProps {
  myImageProcessing: number;
  myVideoProcessing: number;
  myQueued: number;
  maxImage: number;
  maxVideo: number;
  maxQueued: number;
  planLabel?: string;
  resolvedThemeMode?: 'light' | 'dark';
}

export const Preview10StudioQueueBar: React.FC<StudioQueueBarProps> = ({
  myImageProcessing,
  myVideoProcessing,
  myQueued,
  maxImage,
  maxVideo,
  maxQueued,
  planLabel = 'STANDARD',
  resolvedThemeMode = 'light',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const totalBusy = myImageProcessing + myVideoProcessing + myQueued;

  const fmtLimit = (n: number) => (Number.isFinite(n) ? String(n) : '∞');
  const pct = (val: number, max: number) => {
    if (!Number.isFinite(max)) return val > 0 ? Math.min(100, val * 18) : 0;
    return max > 0 ? Math.min(100, Math.round((val / max) * 100)) : 0;
  };

  return (
    <div ref={wrapRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        title="Luồng xử lý & Trạng thái hàng đợi AI"
        className={`h-[36px] px-3 rounded-full text-[12.5px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
          resolvedThemeMode === 'light'
            ? 'bg-[#fcfdfe] border border-[#cfd9e2] hover:border-[#0891b2] text-[#0f172a] shadow-sm'
            : 'bg-[#131c2e] border border-[#22d3ee]/30 hover:border-[#22d3ee]/60 text-[#e2e8f0] shadow-[0_0_18px_-8px_rgba(34,211,238,0.45)]'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            totalBusy > 0
              ? 'bg-[#22d3ee] animate-ping'
              : 'bg-emerald-500'
          }`}
        />
        <span className="inline-flex items-center gap-1 pv-mono">
          <PvIcon
            name="image"
            previewId="preview10"
            size={13}
            className={resolvedThemeMode === 'light' ? 'text-[#0891b2]' : 'text-[#22d3ee]'}
          />
          <span>
            {myImageProcessing}/{fmtLimit(maxImage)}
          </span>
        </span>
        <span
          className={`h-3.5 w-px ${
            resolvedThemeMode === 'light' ? 'bg-[#cbd5e1]' : 'bg-white/15'
          }`}
        />
        <span className="inline-flex items-center gap-1 pv-mono">
          <PvIcon
            name="video"
            previewId="preview10"
            size={13}
            className={resolvedThemeMode === 'light' ? 'text-[#0891b2]' : 'text-[#22d3ee]'}
          />
          <span>{myVideoProcessing}</span>
        </span>
        <span className="text-[9.5px] text-[var(--pv-muted)] ml-0.5">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-2 w-72 sm:w-80 z-50 rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border)] p-4 shadow-[0_18px_48px_rgba(15,23,42,0.22)] text-[var(--pv-text)] space-y-3 pv-modal-pop">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--pv-border)]">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
              Luồng xử lý · Gói hiện tại
            </span>
            <span className="px-2.5 py-0.5 rounded-md bg-violet-500/15 border border-violet-500/35 text-[10px] font-extrabold text-violet-700 dark:text-violet-300 uppercase">
              {planLabel}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--pv-text)]">Tạo Ảnh</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] border border-[#076f77]/30 text-[11px] font-extrabold text-[var(--pv-accent-deep)] pv-mono">
                  {myImageProcessing} / {fmtLimit(maxImage)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--pv-sunken)] border border-[var(--pv-border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0ea5ad] transition-all"
                  style={{ width: `${pct(myImageProcessing, maxImage)}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--pv-text)]">Tạo Video</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] border border-[#076f77]/30 text-[11px] font-extrabold text-[var(--pv-accent-deep)] pv-mono">
                  {myVideoProcessing} / {fmtLimit(maxVideo)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--pv-sunken)] border border-[var(--pv-border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0ea5ad] transition-all"
                  style={{ width: `${pct(myVideoProcessing, maxVideo)}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--pv-text)]">Hàng đợi</span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-[11px] font-extrabold text-amber-700 dark:text-amber-300 pv-mono">
                  {myQueued} / {fmtLimit(maxQueued)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--pv-sunken)] border border-[var(--pv-border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all"
                  style={{ width: `${pct(myQueued, maxQueued)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. UPLOADED ASSETS REUSE GRID (Image 6)                                    */
/* -------------------------------------------------------------------------- */
export interface UploadedAssetEntry {
  id: string;
  url: string;
  label?: string;
  kind?: 'image' | 'video';
  timestamp: number;
}

interface UploadedAssetsGridProps {
  items: UploadedAssetEntry[];
  gridCols: number;
  onUse: (item: UploadedAssetEntry) => void;
  onUploadClick?: () => void;
  emptyText?: string;
}

export const Preview10UploadedAssetsGrid: React.FC<UploadedAssetsGridProps> = ({
  items,
  gridCols,
  onUse,
  onUploadClick,
  emptyText = 'Chưa có tệp tải lên nào.',
}) => {
  if (items.length === 0) {
    return (
      <div className="flex-1 min-h-[300px] flex flex-col items-center justify-center text-center p-6 gap-3">
        <p className="text-sm font-medium text-[var(--pv-muted)]">{emptyText}</p>
        {onUploadClick && (
          <button
            type="button"
            onClick={onUploadClick}
            className="px-4 py-2 rounded-xl bg-[#d6f0f3] text-[#076f77] text-xs font-bold cursor-pointer"
          >
            + Tải ảnh / video lên
          </button>
        )}
      </div>
    );
  }

  const groups = groupItemsByDate(items);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5">
      {groups.map((grp) => (
        <div key={grp.label} className="space-y-2.5">
          <div className="flex items-center gap-2.5 text-[11px] font-bold tracking-wider text-[var(--pv-muted)] uppercase">
            <span>{grp.label}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
              ({grp.items.length})
            </span>
            <div className="flex-1 h-px bg-[var(--pv-border)]" />
          </div>

          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: `repeat(${Math.max(2, Math.min(6, gridCols))}, minmax(0, 1fr))` }}
          >
            {grp.items.map((item) => (
              <div
                key={item.id}
                className="group relative rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-[#0f172a] aspect-square"
              >
                {item.kind === 'video' ? (
                  <video
                    src={withVideoThumbnailFragment(item.url)}
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={handleVideoThumbnailLoaded}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img src={item.url} alt={item.label || 'Uploaded'} className="w-full h-full object-cover" />
                )}
                <div className="absolute inset-x-3 bottom-3 flex justify-center opacity-95 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => onUse(item)}
                    className="w-full py-2 rounded-full bg-[#22d3ee] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold shadow-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>✓</span>
                    <span>Sử dụng</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. EXPIRED / DELETED R2 MEDIA FALLBACK                                     */
/* -------------------------------------------------------------------------- */
export const DELETED_IMAGE_PLACEHOLDER = '/placeholders/deleted-image.svg';
export const DELETED_VIDEO_PLACEHOLDER = '/placeholders/deleted-video.svg';
const R2_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export const getExpiredMediaPlaceholder = (isVideo?: boolean): string =>
  isVideo ? DELETED_VIDEO_PLACEHOLDER : DELETED_IMAGE_PLACEHOLDER;

export const isMediaExpiredByAge = (timestamp?: number): boolean =>
  Boolean(timestamp && Date.now() - timestamp > R2_RETENTION_MS);

/**
 * Appends `#t=0.1` to video URLs so iOS Safari / mobile WebKit decodes and
 * paints the first keyframe as a thumbnail instead of a black box when no
 * explicit `poster` image exists.
 */
export const withVideoThumbnailFragment = (url?: string | null): string => {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.includes('#')) return raw;
  return `${raw}#t=0.1`;
};

export const handleVideoThumbnailLoaded = (e: React.SyntheticEvent<HTMLVideoElement>) => {
  const video = e.currentTarget;
  if (video.paused && video.currentTime === 0 && Number.isFinite(video.duration) && video.duration > 0.1) {
    try {
      video.currentTime = Math.min(0.1, video.duration / 2);
    } catch {
      // Ignore seek errors on unready streams
    }
  }
};

interface ResilientMediaProps {
  url?: string | null;
  isVideo?: boolean;
  timestamp?: number;
  alt?: string;
  className?: string;
  controls?: boolean;
  muted?: boolean;
  autoPlay?: boolean;
  playsInline?: boolean;
  loading?: 'lazy' | 'eager';
}

export const Preview10ResilientMedia: React.FC<ResilientMediaProps> = ({
  url,
  isVideo,
  timestamp,
  alt = 'Kết quả AI',
  className = 'w-full h-full object-cover',
  controls,
  muted,
  autoPlay,
  playsInline,
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const showPlaceholder = failed || !url;
  if (showPlaceholder) {
    return (
      <img
        src={getExpiredMediaPlaceholder(isVideo)}
        alt={isVideo ? 'Video đã bị xóa bởi hệ thống' : 'Ảnh đã bị xóa bởi hệ thống'}
        loading={loading}
        className={className}
      />
    );
  }

  if (isVideo) {
    return (
      <video
        src={autoPlay ? url : withVideoThumbnailFragment(url)}
        controls={controls}
        muted={muted ?? true}
        autoPlay={autoPlay}
        playsInline={playsInline ?? true}
        preload="metadata"
        className={className}
        onLoadedMetadata={!autoPlay ? handleVideoThumbnailLoaded : undefined}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      loading={loading}
      className={className}
      onError={() => {
        if (!failed || isMediaExpiredByAge(timestamp)) {
          setFailed(true);
        }
      }}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* INSUFFICIENT BALANCE FORECAST BANNER (Tramsangtao-style above CTA)         */
/* -------------------------------------------------------------------------- */
export interface Preview10InsufficientBalanceBannerProps {
  balance: number | null | undefined;
  requiredCost: number;
  onTopup?: () => void;
}

export const Preview10InsufficientBalanceBanner: React.FC<Preview10InsufficientBalanceBannerProps> = ({
  balance,
  requiredCost,
  onTopup,
}) => {
  if (balance === null || balance === undefined || !Number.isFinite(balance)) return null;
  if (!Number.isFinite(requiredCost) || requiredCost <= 0) return null;
  if (balance >= requiredCost) return null;

  return (
    <div className="w-full rounded-2xl border border-amber-400/35 bg-amber-500/12 px-3.5 py-2.5 text-center space-y-0.5">
      <div className="text-[12.5px] font-bold text-amber-500 dark:text-amber-400">
        Không đủ Vcoin (Cần {requiredCost.toLocaleString('vi-VN')} · Hiện có {balance.toLocaleString('vi-VN')})
      </div>
      {onTopup && (
        <button
          type="button"
          onClick={onTopup}
          className="inline-flex items-center justify-center gap-1 text-[12.5px] font-bold text-[#0891b2] hover:text-[#06b6d4] transition cursor-pointer"
        >
          <span>Mua thêm Vcoin</span>
          <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  );
};
