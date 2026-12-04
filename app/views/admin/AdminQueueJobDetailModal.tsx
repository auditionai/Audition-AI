import React, { useState } from 'react';
import type { AdminQueueJob, AdminQueueJobDetail } from '../../../types';
import { getUserFriendlyErrorInfo } from '../../../shared/queueErrorClassifier';
import { Preview10ModalPortal } from '../../components/Preview10ModalPortal';

interface AdminQueueJobDetailModalProps {
  detail: AdminQueueJobDetail;
  adminNoteDraft: string;
  onChangeAdminNote: (val: string) => void;
  onSaveAdminNote: (jobId: string, note: string) => Promise<void>;
  onRetryJob: (job: AdminQueueJob) => void;
  onStopJob: (jobId: string) => Promise<void>;
  onClose: () => void;
}

const ADMIN_NOTE_PRESETS = [
  {
    label: 'Ảnh mờ / che mặt',
    text: 'Ảnh mẫu khuôn mặt quá mờ hoặc bị che khuất. Vui lòng chọn ảnh chân dung rõ mặt, nhìn thẳng và đủ sáng.',
  },
  {
    label: 'Vi phạm từ khóa AI',
    text: 'Từ khóa trong mô tả hoặc hình ảnh bị bộ lọc an toàn của AI từ chối. Vui lòng đổi từ ngữ mô tả hoặc thay ảnh mẫu.',
  },
  {
    label: 'Server gián đoạn (502/Timeout)',
    text: 'Máy chủ AI quá tải hoặc ngắt kết nối gián đoạn. Vcoin đã hoàn, bạn vui lòng bấm thử lại.',
  },
  {
    label: 'Ảnh sai định dạng',
    text: 'Tệp ảnh đầu vào không tải được hoặc vượt dung lượng cho phép. Vui lòng dùng ảnh JPG/PNG dưới 10MB.',
  },
];

const formatStatusMeta = (status: string) => {
  switch (status) {
    case 'completed':
      return { label: 'HOÀN THÀNH', dot: 'bg-emerald-500', cls: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30' };
    case 'processing':
      return { label: 'ĐANG XỬ LÝ', dot: 'bg-sky-500', cls: 'bg-sky-500/12 text-sky-600 dark:text-sky-300 border border-sky-500/30' };
    case 'rescuing':
      return { label: 'ĐANG CỨU', dot: 'bg-amber-500', cls: 'bg-amber-500/12 text-amber-600 dark:text-amber-300 border border-amber-500/30' };
    case 'failed':
      return { label: 'THẤT BẠI', dot: 'bg-rose-500', cls: 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/30' };
    default:
      return { label: 'ĐANG CHỜ', dot: 'bg-slate-400', cls: 'bg-slate-500/12 text-slate-600 dark:text-slate-300 border border-slate-500/30' };
  }
};

const formatTimeAgo = (iso?: string | null) => {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s trước`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} phút trước`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} giờ trước`;
  return `${Math.floor(hr / 24)} ngày trước`;
};

const formatProviderLabel = (p?: string | null) => {
  const norm = String(p || '').trim().toLowerCase();
  if (norm === 'gpti2') return 'API 1 · GPTi2';
  if (norm === 'tst') return 'API 2 · TST';
  return norm ? norm.toUpperCase() : '—';
};

export const AdminQueueJobDetailModal: React.FC<AdminQueueJobDetailModalProps> = ({
  detail,
  adminNoteDraft,
  onChangeAdminNote,
  onSaveAdminNote,
  onRetryJob,
  onStopJob,
  onClose,
}) => {
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [specTab, setSpecTab] = useState<'summary' | 'runtime'>('summary');
  const [copiedId, setCopiedId] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [stopping, setStopping] = useState(false);

  const job = detail.job;
  const effectiveStatus = job.displayStatus || job.status;
  const statusMeta = formatStatusMeta(effectiveStatus);
  const fullPrompt = detail.prompt || job.prompt || '';
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(job.progress || (effectiveStatus === 'completed' ? 100 : 0)))
  );
  const errInfo = getUserFriendlyErrorInfo(job.errorRaw || job.error, job.adminNote);
  const isFailed = effectiveStatus === 'failed' || Boolean(job.error || job.errorRaw);
  const isActive = ['queued', 'processing', 'rescuing'].includes(effectiveStatus);

  const healthTone =
    job.health?.severity === 'critical'
      ? 'border-rose-500/30 bg-rose-500/8 text-rose-600 dark:text-rose-300'
      : job.health?.severity === 'warning'
        ? 'border-amber-500/30 bg-amber-500/8 text-amber-600 dark:text-amber-300'
        : 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300';

  const mediaSections = [...(detail.mediaSections || [])].sort((a, b) => {
    const aOut = a.key.includes('output') || a.key.includes('result') ? 0 : 1;
    const bOut = b.key.includes('output') || b.key.includes('result') ? 0 : 1;
    return aOut - bOut;
  });

  const summaryItems = [
    { label: 'Thiết bị', value: job.clientPlatform === 'mobile' ? 'Điện thoại' : job.clientPlatform || 'Desktop' },
    { label: 'Loại Asset', value: (job.assetType || 'image').toUpperCase() },
    { label: 'Queue Kind', value: job.queueKind || '—' },
    { label: 'Provider', value: formatProviderLabel(job.provider) },
    { label: 'Provider Job', value: job.jobId || '—' },
    { label: 'Error Type', value: job.errorCategory || 'Không có' },
    { label: 'Cập nhật', value: formatTimeAgo(job.updatedAt) },
    { label: 'Stage', value: job.queueStage || '—' },
  ];

  const runtimeItems = detail.runtimeConfig
    ? [
        { label: 'Chế độ tạo', value: detail.runtimeConfig.generationMode || '—' },
        { label: 'Model UI', value: detail.runtimeConfig.modelMode || '—' },
        { label: 'Model ID', value: detail.runtimeConfig.modelId || '—' },
        { label: 'Tốc độ', value: detail.runtimeConfig.speedMode || '—' },
        { label: 'Server', value: detail.runtimeConfig.serverId || '—' },
        { label: 'Độ phân giải', value: detail.runtimeConfig.resolution || '—' },
        { label: 'Tỷ lệ', value: detail.runtimeConfig.aspectRatio || '—' },
        {
          label: 'Số nhân vật',
          value: detail.runtimeConfig.characterCount != null ? String(detail.runtimeConfig.characterCount) : '—',
        },
        { label: 'Config Key', value: detail.runtimeConfig.configKey || '—' },
        { label: 'Speed Key', value: detail.runtimeConfig.speedKey || '—' },
      ]
    : [];

  return (
    <Preview10ModalPortal>
      <div
        className="fixed inset-0 z-[10000] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border)] shadow-[0_24px_64px_rgba(15,23,42,0.28)] overflow-hidden flex flex-col">
          {/* Sleek Header */}
          <div className="px-5 py-3.5 border-b border-[var(--pv-border)] bg-[var(--pv-panel)] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="pv-display text-base sm:text-lg font-extrabold text-[var(--pv-text)]">
                  Chi tiết Queue Job
                </h3>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${statusMeta.cls}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                  {statusMeta.label}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[var(--pv-muted)] pv-mono">
                  {progressPct}%
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--pv-muted)]">
                <span className="font-bold text-[var(--pv-text)]">{job.userName || 'Người dùng'}</span>
                <span>·</span>
                <span className="truncate max-w-[220px]">{job.userEmail || '—'}</span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(job.id);
                    setCopiedId(true);
                    window.setTimeout(() => setCopiedId(false), 1500);
                  }}
                  title="Sao chép Job ID"
                  className="pv-mono text-[10.5px] px-2 py-0.5 rounded bg-[var(--pv-surface)] border border-[var(--pv-border)] hover:border-[var(--pv-accent)] cursor-pointer"
                >
                  {copiedId ? '✓ Đã chép ID' : job.id}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {effectiveStatus === 'failed' && (
                <button
                  type="button"
                  onClick={() => onRetryJob(job)}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-600 dark:text-amber-300 text-xs font-extrabold cursor-pointer"
                >
                  Chạy lại
                </button>
              )}
              {isActive && (
                <button
                  type="button"
                  disabled={stopping}
                  onClick={async () => {
                    setStopping(true);
                    try {
                      await onStopJob(job.id);
                    } finally {
                      setStopping(false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-500 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {stopping ? 'Đang dừng...' : 'Dừng tiến trình'}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="w-8 h-8 rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] hover:border-[var(--pv-accent)] text-[var(--pv-text)] flex items-center justify-center text-base font-bold cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>

          {/* Progress Strip */}
          <div className="h-1 w-full bg-[var(--pv-panel)] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                effectiveStatus === 'failed'
                  ? 'bg-rose-500'
                  : effectiveStatus === 'completed'
                    ? 'bg-emerald-500'
                    : 'bg-[#22d3ee]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Balanced 2-Column Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-4 text-xs">
            {/* LEFT COLUMN: Media + Prompt + Logs */}
            <div className="space-y-4 min-w-0">
              {/* Media Gallery */}
              {mediaSections.length > 0 ? (
                <div className="space-y-3">
                  {mediaSections.map((section) => (
                    <div
                      key={section.key}
                      className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-[var(--pv-text)]">{section.label}</div>
                          {section.description && (
                            <div className="text-[10.5px] text-[var(--pv-muted)]">{section.description}</div>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[10px] font-bold text-[var(--pv-muted)]">
                          {section.items.length} mục
                        </span>
                      </div>

                      <div className={`grid gap-2.5 ${section.items.length > 1 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
                        {section.items.map((media, idx) => (
                          <div
                            key={`${section.key}-${media.role}-${idx}`}
                            className="rounded-xl overflow-hidden border border-[var(--pv-border)] bg-[var(--pv-surface)] flex flex-col"
                          >
                            <div className="px-2.5 py-1.5 border-b border-[var(--pv-border)] flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-[var(--pv-text)] truncate">{media.label}</span>
                              <span className="text-[9.5px] pv-mono uppercase text-[var(--pv-dim)] shrink-0">
                                {media.kind}
                              </span>
                            </div>
                            <div className="p-2 bg-[#0b1118] flex items-center justify-center min-h-[160px]">
                              {media.url ? (
                                media.kind === 'video' ? (
                                  <video src={media.url} controls className="w-full rounded-lg max-h-56 bg-black" />
                                ) : (
                                  <a href={media.url} target="_blank" rel="noreferrer" className="block w-full">
                                    <img
                                      src={media.url}
                                      alt={media.label}
                                      className="w-full max-h-56 object-contain rounded-lg mx-auto"
                                    />
                                  </a>
                                )
                              ) : (
                                <div className="text-[11px] text-amber-400 p-2 text-center">
                                  {media.note || 'Không thể hiển thị trực tiếp.'}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 text-xs font-semibold text-[var(--pv-muted)] text-center">
                  Không có media đầu vào hoặc kết quả cho job này.
                </div>
              )}

              {/* Prompt Card */}
              <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-[var(--pv-text)]">Prompt</span>
                    <span className="text-[10.5px] text-[var(--pv-dim)] pv-mono">
                      {fullPrompt.length.toLocaleString('vi-VN')} ký tự
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {fullPrompt && (
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard?.writeText(fullPrompt)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[10.5px] font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                      >
                        Sao chép
                      </button>
                    )}
                    {fullPrompt.length > 220 && (
                      <button
                        type="button"
                        onClick={() => setPromptExpanded((p) => !p)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10.5px] font-extrabold cursor-pointer"
                      >
                        {promptExpanded ? 'Thu gọn' : 'Xem toàn bộ'}
                      </button>
                    )}
                  </div>
                </div>
                <div
                  className={`text-xs text-[var(--pv-text)] whitespace-pre-wrap leading-relaxed bg-[var(--pv-surface)] border border-[var(--pv-border)] rounded-xl p-3 ${
                    promptExpanded ? '' : 'line-clamp-4'
                  }`}
                >
                  {fullPrompt || '—'}
                </div>
              </div>

              {/* Log tiến trình */}
              <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[var(--pv-text)]">Log tiến trình</span>
                  <span className="text-[10.5px] text-[var(--pv-dim)] pv-mono">
                    {(job.queueLogs || []).length} bước
                  </span>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {(job.queueLogs || []).length === 0 ? (
                    <div className="text-xs text-[var(--pv-muted)] py-2">Chưa có log cho job này.</div>
                  ) : (
                    (job.queueLogs || []).map((log: any, index: number) => (
                      <div
                        key={`${log.at}-${index}`}
                        className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-extrabold uppercase text-[#076f77] dark:text-[#22d3ee]">
                            {log.stage || 'LOG'}
                          </span>
                          <span className="text-[10px] pv-mono text-[var(--pv-dim)]">
                            {new Date(log.at).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[var(--pv-text)] mt-1 leading-relaxed">{log.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Health + Specs Tabs + Error + Admin Note + Payload */}
            <div className="space-y-4 min-w-0">
              {/* Queue Health */}
              {job.health && (
                <div className={`rounded-2xl border p-3.5 space-y-2 ${healthTone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black">{job.health.label}</div>
                    <span className="rounded-full border border-current/25 bg-[var(--pv-surface)] px-2 py-0.5 text-[9.5px] font-extrabold uppercase">
                      {job.health.code}
                    </span>
                  </div>
                  <div className="text-[11.5px] leading-relaxed opacity-90">{job.health.detail}</div>
                  <div className="text-[11px] font-bold">Hành động: {job.health.action}</div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] font-bold">
                    <span className="rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[var(--pv-text)] px-2 py-0.5">
                      lease: {job.health.leaseState || 'none'}
                    </span>
                    {typeof job.health.recoveries === 'number' && (
                      <span className="rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[var(--pv-text)] px-2 py-0.5">
                        recoveries: {job.health.recoveries}
                      </span>
                    )}
                    {typeof job.health.secondsSinceUpdated === 'number' && (
                      <span className="rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[var(--pv-text)] px-2 py-0.5">
                        updated: {job.health.secondsSinceUpdated}s
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Specs Tabbed Card: Tóm tắt nhanh | Cấu hình chạy */}
              <div className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5 space-y-3">
                <div className="inline-flex p-0.5 gap-0.5 rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)]">
                  <button
                    type="button"
                    onClick={() => setSpecTab('summary')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                      specTab === 'summary' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'
                    }`}
                  >
                    Tóm tắt nhanh
                  </button>
                  {runtimeItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSpecTab('runtime')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                        specTab === 'runtime' ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'
                      }`}
                    >
                      Cấu hình chạy
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {(specTab === 'runtime' && runtimeItems.length > 0 ? runtimeItems : summaryItems).map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] px-2.5 py-2"
                    >
                      <div className="text-[9.5px] uppercase tracking-wider text-[var(--pv-dim)] font-bold">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[11.5px] font-extrabold text-[var(--pv-text)] break-words">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Error Analysis */}
              {isFailed && (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-rose-500">{errInfo.title}</div>
                    {job.errorCategory && (
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-500 text-[9.5px] font-bold uppercase">
                        {job.errorCategory}
                      </span>
                    )}
                  </div>
                  <div className="rounded-xl bg-[var(--pv-surface)] border border-rose-500/20 p-2.5 space-y-1.5 text-[11.5px]">
                    <div>
                      <span className="font-bold text-rose-500">Nguyên nhân: </span>
                      <span className="text-[var(--pv-text)]">{errInfo.reason}</span>
                    </div>
                    <div>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">Hướng xử lý: </span>
                      <span className="text-[var(--pv-text)]">{errInfo.resolution}</span>
                    </div>
                  </div>
                  {job.errorRaw && (
                    <details className="text-[11px]">
                      <summary className="cursor-pointer font-bold uppercase text-[10px] text-[var(--pv-muted)]">
                        Mã lỗi kỹ thuật (Raw)
                      </summary>
                      <div className="mt-1.5 p-2 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] pv-mono text-[10px] text-rose-500 break-all">
                        {job.errorRaw}
                      </div>
                    </details>
                  )}
                </div>
              )}

              {/* Admin Note */}
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/5 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-amber-600 dark:text-amber-300">
                    Ghi chú cho User (Admin Note)
                  </span>
                  {job.adminNote && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-[9.5px] font-bold text-amber-600 dark:text-amber-300">
                      Đang áp dụng
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ADMIN_NOTE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChangeAdminNote(preset.text)}
                      className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-[var(--pv-surface)] hover:border-[var(--pv-accent)] border border-[var(--pv-border)] text-[var(--pv-text)] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  {adminNoteDraft && (
                    <button
                      type="button"
                      onClick={() => onChangeAdminNote('')}
                      className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-500 cursor-pointer"
                    >
                      Xóa trắng
                    </button>
                  )}
                </div>

                <textarea
                  value={adminNoteDraft}
                  onChange={(e) => onChangeAdminNote(e.target.value.slice(0, 1000))}
                  placeholder="Nhập lý do cụ thể và hướng dẫn xử lý gửi tới người dùng..."
                  rows={2}
                  className="w-full rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] focus:border-amber-500 p-2.5 text-xs text-[var(--pv-text)] outline-none resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] pv-mono text-[var(--pv-dim)]">{adminNoteDraft.length}/1000</span>
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={async () => {
                      setSavingNote(true);
                      try {
                        await onSaveAdminNote(job.id, adminNoteDraft);
                      } finally {
                        setSavingNote(false);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {savingNote ? 'Đang lưu...' : '✓ Lưu ghi chú'}
                  </button>
                </div>
              </div>

              {/* Payload Preview */}
              <details className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-2 text-xs font-extrabold text-[var(--pv-text)]">
                  <span>Payload Preview (JSON)</span>
                  <span className="text-[10.5px] text-[var(--pv-muted)] font-semibold">Mở khi debug</span>
                </summary>
                <pre className="mt-2.5 text-[10.5px] pv-mono text-[var(--pv-text)] bg-[var(--pv-surface)] border border-[var(--pv-border)] rounded-xl p-3 overflow-auto max-h-60 whitespace-pre-wrap break-all">
                  {JSON.stringify(detail.queuePayloadPreview || {}, null, 2)}
                </pre>
              </details>
            </div>
          </div>
        </div>
      </div>
    </Preview10ModalPortal>
  );
};
