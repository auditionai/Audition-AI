import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNotification } from '../../components/NotificationSystem';
import { downloadAssetToBrowser } from '../../services/downloadService';
import { GeneratedImage } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import { useIsMobileViewport } from '../hooks/useViewport';
import { getExpiredMediaPlaceholder, isMediaExpiredByAge } from './StudioWidgets';

interface Preview10ResultDetailModalProps {
  job: GeneratedImage | null;
  onClose: () => void;
  onRegenerate?: (job: GeneratedImage) => void;
  onCreateVideo?: (job: GeneratedImage) => void;
  onDelete?: (job: GeneratedImage) => void;
}

export const formatFriendlyModelName = (raw?: string): string => {
  const val = String(raw || '').trim();
  if (!val) return 'Audition AI';
  const lower = val.toLowerCase();
  if (lower.includes('gpt_26_flare') || lower.includes('gpt-image-2.6-flare') || lower.includes('gpt 2.6 flare')) {
    return 'GPT Image 2.6 Flare';
  }
  if (lower.includes('gpt_26_sunburst') || lower.includes('gpt-image-2.6-sunburst') || lower.includes('gpt 2.6 sunburst')) {
    return 'GPT Image 2.6 Sunburst';
  }
  if (lower.includes('gpt_26') || lower.includes('gpt-image-2.6') || lower.includes('gpt image 2')) {
    return 'GPT Image 2.6';
  }
  if (lower.includes('minimax-h3-motion') || lower.includes('minimax h3 motion')) {
    return 'MiniMax H3 Motion Control';
  }
  if (lower.includes('nano-banana-3') || lower.includes('nano_3') || lower.includes('nano banana 3')) {
    return 'Nano Banana 3';
  }
  if (lower.includes('nano-banana-pro') || lower === 'pro' || lower.startsWith('pro ')) {
    return 'Nano Banana Pro';
  }
  if (lower.includes('nano-banana-2') || lower.includes('flash')) {
    return 'Nano Banana 2.1';
  }
  if (lower.includes('grok')) {
    return 'Grok Imagine';
  }
  if (lower.includes('seedance')) {
    return 'Seedance 2.0';
  }
  if (lower.includes('kling-3.0-omni') || lower.includes('kling 3.0')) {
    return 'Kling 3.0 Omni';
  }
  if (lower.includes('kling')) {
    return 'Kling 2.6';
  }
  if (lower.includes('motion')) {
    return 'Motion Control';
  }
  return val;
};

const formatDetailTime = (ts?: number) => {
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

export const Preview10ResultDetailModal: React.FC<Preview10ResultDetailModalProps> = ({
  job,
  onClose,
  onRegenerate,
  onCreateVideo,
  onDelete,
}) => {
  const { notify } = useNotification();
  const isMobile = useIsMobileViewport(1024);
  const [promptOpen, setPromptOpen] = useState<boolean>(() => !isMobile);
  const [detailsOpen, setDetailsOpen] = useState<boolean>(() => !isMobile);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [isLight, setIsLight] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.querySelector('.pv-theme-10')?.getAttribute('data-pv-mode') === 'light';
  });

  useEffect(() => {
    setMediaError(false);
    setPromptExpanded(false);
    setDownloadProgress(null);
    setPromptOpen(!isMobile);
    setDetailsOpen(!isMobile);
  }, [job?.id, job?.url, isMobile]);

  useModalViewportLock(Boolean(job));

  useEffect(() => {
    const el = document.querySelector('.pv-theme-10');
    if (!el) return;
    const sync = () => setIsLight(el.getAttribute('data-pv-mode') === 'light');
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(el, { attributes: true, attributeFilter: ['data-pv-mode'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!job) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [job, onClose]);

  if (!job) return null;

  const isVideo = job.assetType === 'video';
  const isFailed = job.status === 'failed';
  const isProcessing = job.status === 'processing' || job.status === 'queued';
  const shortId = (job.jobId || job.id || '').slice(0, 8);
  const promptText = job.userPrompt || job.prompt || 'Không có prompt';
  const refImages: string[] = Array.isArray((job as any).referenceImages)
    ? (job as any).referenceImages
    : Array.isArray((job as any).characterImages)
      ? (job as any).characterImages
      : [];

  const copyText = (text: string, msg: string) => {
    void navigator.clipboard?.writeText(text);
    notify(msg, 'success');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[920px] max-h-[90vh] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-2xl border ${
          isLight
            ? 'bg-[#fcfdfe] border-[#cfd9e2] text-[#0f172a]'
            : 'bg-[#131b29] border-white/10 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Media Preview on clean dark backdrop (no blurred halo behind isolated/black-bg subjects) */}
        <div className="lg:col-span-7 relative min-h-[260px] sm:min-h-[420px] max-h-[45vh] lg:max-h-[88vh] bg-[#05070c] flex items-center justify-center overflow-hidden">

          {mediaError || (!job.url && !isFailed && isMediaExpiredByAge(job.timestamp)) ? (
            <img
              src={getExpiredMediaPlaceholder(isVideo)}
              alt={isVideo ? 'Video đã bị xóa bởi hệ thống' : 'Ảnh đã bị xóa bởi hệ thống'}
              className="relative z-10 w-full h-full max-h-[45vh] lg:max-h-[86vh] object-contain bg-black"
            />
          ) : job.url && !isFailed ? (
            isVideo ? (
              <video
                src={job.url}
                controls
                autoPlay
                playsInline
                onError={() => setMediaError(true)}
                className="relative z-10 w-full h-full max-h-[45vh] lg:max-h-[86vh] object-contain"
              />
            ) : (
              <img
                src={job.url}
                alt={job.toolName || 'Kết quả AI'}
                onError={() => setMediaError(true)}
                className="relative z-10 w-full h-full max-h-[45vh] lg:max-h-[86vh] object-contain"
              />
            )
          ) : (
            <div className="relative z-10 p-6 text-center space-y-2">
              <span className="text-sm font-bold text-rose-400 block">
                {isFailed ? 'Render thất bại' : 'Chưa có dữ liệu media'}
              </span>
              {job.error && <p className="text-xs text-slate-300 max-w-sm">{job.error}</p>}
            </div>
          )}

          {/* Top-left Model Badge */}
          <div className="absolute top-3.5 left-3.5 z-20 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#22d3ee] text-[#04212a] text-xs font-extrabold shadow-lg">
              <PvIcon name={isVideo ? 'video' : 'image'} previewId="preview10" size={13} />
              <span>{formatFriendlyModelName(job.engine || job.toolName)}</span>
            </span>
          </div>
        </div>

        {/* Right: Detail Sidebar */}
        <div
          className={`lg:col-span-5 flex flex-col justify-between p-4 sm:p-5 overflow-y-auto max-h-[45vh] lg:max-h-[88vh] border-t lg:border-t-0 lg:border-l ${
            isLight ? 'border-[#e2e8f0] bg-[#fcfdfe]' : 'border-white/10 bg-[#131b29]'
          }`}
        >
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase text-[#0ea5ad]">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
                <span>CHI TIẾT</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className={`p-1.5 rounded-lg border transition cursor-pointer ${
                  isLight
                    ? 'border-[#e2e8f0] text-[#475569] hover:bg-[#f1f5f9]'
                    : 'border-white/10 text-[#94a3b8] hover:bg-white/10 hover:text-white'
                }`}
              >
                <PvIcon name="close" previewId="preview10" size={14} />
              </button>
            </div>

            {/* Status & ID */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border ${
                  isFailed
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-500'
                    : isProcessing
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                }`}
              >
                <span>{isFailed ? '✕ THẤT BẠI' : isProcessing ? '• ĐANG XỬ LÝ' : '✓ HOÀN THÀNH'}</span>
              </span>

              <button
                type="button"
                onClick={() => copyText(job.jobId || job.id, 'Đã sao chép mã job!')}
                title="Sao chép mã job"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold pv-mono border cursor-pointer transition ${
                  isLight
                    ? 'bg-[#f1f5f9] border-[#e2e8f0] text-[#475569] hover:border-[#0ea5ad]'
                    : 'bg-white/5 border-white/10 text-[#94a3b8] hover:border-[#22d3ee]/50'
                }`}
              >
                <span>#{shortId}</span>
              </button>
            </div>

            {/* Collapsible Prompt Box (hidden by default on mobile) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => setPromptOpen((p) => !p)}
                  className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider cursor-pointer ${
                    isLight ? 'text-[#64748b] hover:text-[#0f172a]' : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <span>PROMPT{refImages.length > 0 ? ` · ${refImages.length} THAM CHIẾU` : ''}</span>
                  <span>{promptOpen ? '⌃' : '⌄'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(promptText, 'Đã sao chép prompt!')}
                  className="inline-flex items-center gap-1 font-bold text-[#0ea5ad] hover:underline cursor-pointer"
                >
                  <span>Sao chép</span>
                </button>
              </div>
              {promptOpen && (
                <div
                  className={`rounded-xl border p-3 text-xs leading-relaxed space-y-2 ${
                    isLight
                      ? 'bg-[#f8fafc] border-[#e2e8f0] text-[#0f172a]'
                      : 'bg-white/[0.04] border-white/10 text-slate-200'
                  }`}
                >
                  {refImages.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {refImages.slice(0, 4).map((src, idx) => (
                        <div key={idx} className="relative w-12 h-12 rounded-lg overflow-hidden border border-white/15">
                          <img src={src} alt={`Ảnh ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/70 text-[8px] font-bold text-white">
                            ẢNH {idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className={`${promptExpanded ? 'max-h-44 overflow-y-auto' : 'line-clamp-4'} break-words`}>
                    {promptText}
                  </div>
                  {promptText.length > 140 && (
                    <button
                      type="button"
                      onClick={() => setPromptExpanded((p) => !p)}
                      className="text-[11px] font-bold text-[#0ea5ad] hover:underline cursor-pointer"
                    >
                      {promptExpanded ? 'Thu gọn ^' : 'Xem tất cả ⌄'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Collapsible Metadata Table */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setDetailsOpen((p) => !p)}
                className={`w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                  isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'
                }`}
              >
                <span>CHI TIẾT</span>
                <span>{detailsOpen ? '⌃' : '⌄'}</span>
              </button>

              {detailsOpen && (
                <div
                  className={`rounded-xl border divide-y text-xs ${
                    isLight
                      ? 'bg-[#f8fafc] border-[#e2e8f0] divide-[#e2e8f0]'
                      : 'bg-white/[0.03] border-white/10 divide-white/10'
                  }`}
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className={isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}>Model</span>
                    <span className="font-bold text-[#0ea5ad]">{formatFriendlyModelName(job.engine)}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className={isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}>Ngày tạo</span>
                    <span className="font-semibold pv-mono">{formatDetailTime(job.timestamp)}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className={isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}>Công cụ</span>
                    <span className="font-semibold truncate max-w-[180px]">{job.toolName || (isVideo ? 'Video AI' : 'Ảnh AI 3D')}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className={isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}>Loại</span>
                    <span className="font-semibold">{isVideo ? 'Video' : 'Ảnh'}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className={isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}>Chi phí</span>
                    <span className="font-bold pv-mono">{Number(job.cost || 0)} Vcoin</span>
                  </div>
                </div>
              )}
            </div>

            {job.url && !isFailed && (
              <div
                className={`rounded-xl border px-3 py-2 flex items-start gap-2 text-[11px] leading-snug ${
                  isLight
                    ? 'bg-amber-50 border-amber-300/80 text-amber-900'
                    : 'bg-amber-500/12 border-amber-400/30 text-amber-200'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`}
                >
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span>
                  <strong className="font-bold">Lưu trữ 7 ngày:</strong> {isVideo ? 'Video' : 'Ảnh'} sẽ tự động bị xóa sau 7 ngày kể từ khi tạo. Vui lòng{' '}
                  <strong className="font-bold">tải về thiết bị</strong> để lưu giữ lâu dài.
                </span>
              </div>
            )}
          </div>

          {/* Bottom Actions */}
          <div className="pt-4 mt-3 space-y-2.5 border-t border-[var(--pv-border)]">
            {(onRegenerate || (onCreateVideo && !isVideo)) && (() => {
              const showRegen = Boolean(onRegenerate);
              const showCreateVideo = Boolean(onCreateVideo && !isVideo);
              const hasTwoPrimary = showRegen && showCreateVideo;
              return (
                <div className={`grid gap-2.5 ${hasTwoPrimary ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {showRegen && onRegenerate && (
                    <button
                      type="button"
                      onClick={() => {
                        onRegenerate(job);
                        onClose();
                      }}
                      className="w-full h-10 rounded-full bg-[#22d3ee] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_8px_22px_-8px_rgba(34,211,238,0.65)] hover:-translate-y-px transition-all cursor-pointer"
                    >
                      <span>↻</span>
                      <span>Tạo lại</span>
                    </button>
                  )}

                  {showCreateVideo && onCreateVideo && (
                    <button
                      type="button"
                      onClick={() => {
                        onCreateVideo(job);
                        onClose();
                      }}
                      className="w-full h-10 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-indigo-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_8px_22px_-6px_rgba(139,92,246,0.65)] hover:-translate-y-px transition-all cursor-pointer"
                    >
                      <PvIcon name="video" previewId="preview10" size={14} />
                      <span>Tạo video</span>
                    </button>
                  )}
                </div>
              );
            })()}

            <div className="flex items-center gap-2">
              {job.url && !isFailed && (
                <>
                  <button
                    type="button"
                    disabled={downloadProgress !== null}
                    onClick={async () => {
                      if (downloadProgress !== null) return;
                      setDownloadProgress(2);
                      try {
                        await downloadAssetToBrowser(
                          job.url,
                          `audition-${shortId || 'result'}.${isVideo ? 'mp4' : 'png'}`,
                          (pct) => setDownloadProgress(pct),
                        );
                        setDownloadProgress(100);
                        window.setTimeout(() => setDownloadProgress(null), 650);
                      } catch (err: any) {
                        setDownloadProgress(null);
                        notify(`Lỗi tải xuống: ${err?.message || 'Không thể tải tệp.'}`, 'error');
                      }
                    }}
                    className={`relative overflow-hidden flex-1 h-10 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                      downloadProgress !== null ? 'cursor-wait' : 'cursor-pointer'
                    } ${
                      isLight
                        ? 'border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#f1f5f9] text-[#0f172a]'
                        : 'border-white/15 bg-white/5 hover:bg-white/10 text-white'
                    }`}
                  >
                    {downloadProgress !== null && (
                      <span
                        className="absolute inset-y-0 left-0 bg-[#0ea5ad]/25 transition-all duration-150 pointer-events-none"
                        style={{ width: `${Math.max(4, Math.min(100, downloadProgress))}%` }}
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {downloadProgress !== null ? (
                        <>
                          <span className="w-3.5 h-3.5 rounded-full border-2 border-[#0ea5ad] border-t-transparent animate-spin" />
                          <span className="tabular-nums">Đang tải {downloadProgress}%</span>
                        </>
                      ) : (
                        <>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          <span>Tải xuống</span>
                        </>
                      )}
                    </span>
                  </button>

                  <a
                    href={job.url}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex-1 h-10 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      isLight
                        ? 'border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#f1f5f9] text-[#0f172a]'
                        : 'border-white/15 bg-white/5 hover:bg-white/10 text-white'
                    }`}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                    <span>Xem bản gốc</span>
                  </a>
                </>
              )}

              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(job);
                    onClose();
                  }}
                  title="Xóa tác vụ"
                  className={`w-10 h-10 shrink-0 rounded-full border flex items-center justify-center transition cursor-pointer ${
                    isLight
                      ? 'border-[#cbd5e1] bg-white text-rose-500 hover:bg-rose-50'
                      : 'border-white/15 bg-white/5 text-rose-400 hover:bg-rose-500/15'
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6" />
                    <path d="M14 11v6" />
                  </svg>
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
