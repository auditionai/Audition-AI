import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNotification } from '../../components/NotificationSystem';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import { downloadAssetToBrowser } from '../../services/downloadService';
import { PvIcon } from '../../preview/shared/PreviewIcons';

export interface VideoTemplateItem {
  id: number;
  title?: string;
  description?: string;
  prompt_text?: string;
  model?: string;
  model_label?: string;
  output_url: string;
  ratio?: string | null;
  quality?: string | null;
  speed?: string | null;
  likes_count?: number;
  views_count?: number;
  created_at?: string;
  user?: {
    id?: string;
    name?: string;
    avatar?: string | null;
  };
}

interface Preview10VideoTemplateModalProps {
  template: VideoTemplateItem | null;
  onClose: () => void;
  onUseTemplate: (detail: VideoTemplateItem) => void;
}

const formatDateOnly = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

export const Preview10VideoTemplateModal: React.FC<Preview10VideoTemplateModalProps> = ({
  template,
  onClose,
  onUseTemplate,
}) => {
  const { notify } = useNotification();
  const [detail, setDetail] = useState<VideoTemplateItem | null>(template);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [isLight, setIsLight] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.querySelector('.pv-theme-10')?.getAttribute('data-pv-mode') === 'light';
  });

  useModalViewportLock(Boolean(template));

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
    setDetail(template);
    if (!template) return;
    let active = true;
    setLoadingDetail(true);
    void fetch(`/api/video-templates?id=${encodeURIComponent(String(template.id))}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setDetail((prev) => ({ ...(prev || template), ...data }));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [template]);

  useEffect(() => {
    if (!template) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [template, onClose]);

  if (!template) return null;

  const activeData = detail || template;
  const promptContent =
    activeData.prompt_text ||
    activeData.description ||
    activeData.title ||
    'Đang tải nội dung prompt...';

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[1020px] max-h-[92vh] rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_28px_80px_rgba(0,0,0,0.45)] border ${
          isLight
            ? 'bg-[#fcfdfe] border-[#cfd9e2] text-[#0f172a]'
            : 'bg-[#111825] border-white/10 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Cinema Video Stage */}
        <div className="lg:col-span-7 relative min-h-[300px] sm:min-h-[500px] max-h-[52vh] lg:max-h-[92vh] bg-[#070b14] flex items-center justify-center overflow-hidden p-3 sm:p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(34,211,238,0.12),transparent_65%)]"
          />

          <video
            key={activeData.output_url}
            src={activeData.output_url}
            controls
            autoPlay
            loop
            playsInline
            className="relative z-10 w-full h-full max-h-[48vh] lg:max-h-[84vh] object-contain rounded-2xl shadow-2xl"
          />

          <span className="absolute top-4 left-4 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#22d3ee] text-[#04212a] text-xs font-extrabold shadow-lg">
            <PvIcon name="sparkles" previewId="preview10" size={13} />
            <span>{activeData.model_label || activeData.model || 'Video AI'}</span>
          </span>
        </div>

        {/* Right: Clean Detail & Prompt Panel */}
        <div
          className={`lg:col-span-5 flex flex-col justify-between p-5 sm:p-6 overflow-y-auto max-h-[40vh] lg:max-h-[92vh] border-t lg:border-t-0 lg:border-l ${
            isLight ? 'border-[#e2e8f0] bg-[#fcfdfe]' : 'border-white/10 bg-[#131b29]'
          }`}
        >
          <div className="space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-[#d6f0f3] border-[#076f77]/25 text-[#076f77]'
                      : 'bg-[#0e2a38] border-[#22d3ee]/30 text-[#22d3ee]'
                  }`}
                >
                  <PvIcon name="video" previewId="preview10" size={16} />
                </span>
                <div className="min-w-0">
                  <div className="pv-display text-sm font-extrabold truncate">
                    {activeData.title || 'Chi tiết mẫu video'}
                  </div>
                  <div className={`text-[11px] font-medium ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Kịch bản &amp; thông số chuẩn Studio
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition cursor-pointer ${
                  isLight
                    ? 'border-[#e2e8f0] text-[#475569] hover:bg-[#f1f5f9]'
                    : 'border-white/10 text-[#94a3b8] hover:bg-white/10 hover:text-white'
                }`}
              >
                <PvIcon name="close" previewId="preview10" size={14} />
              </button>
            </div>

            {/* Prompt Box */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className={`font-extrabold uppercase tracking-wider ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                  Kịch bản / Prompt
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(promptContent);
                    notify('Đã sao chép prompt!', 'success');
                  }}
                  className="px-2.5 py-0.5 rounded-full bg-[#0ea5ad]/12 text-[#0ea5ad] hover:bg-[#0ea5ad]/20 font-bold transition cursor-pointer"
                >
                  Sao chép
                </button>
              </div>
              <div
                className={`rounded-2xl border p-4 text-[12.5px] leading-relaxed max-h-56 overflow-y-auto break-words ${
                  isLight
                    ? 'bg-[#f4f8fb] border-[#dbe5ee] text-[#0f172a]'
                    : 'bg-white/[0.04] border-white/10 text-slate-200'
                }`}
              >
                {loadingDetail && !activeData.prompt_text ? (
                  <span className="text-[var(--pv-muted)]">Đang tải prompt chi tiết...</span>
                ) : (
                  promptContent
                )}
              </div>
            </div>

            {/* Technical Specs Grid */}
            <div className="space-y-2">
              <div className={`text-[11px] font-extrabold uppercase tracking-wider ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                Thông số mẫu
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Model
                  </div>
                  <div className="font-extrabold text-[#0ea5ad] mt-0.5 truncate">
                    {activeData.model_label || activeData.model || '—'}
                  </div>
                </div>
                <div
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Tỷ lệ khung hình
                  </div>
                  <div className="font-extrabold pv-mono mt-0.5">{activeData.ratio || '16:9'}</div>
                </div>
                <div
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Chất lượng
                  </div>
                  <div className="font-bold mt-0.5">{activeData.quality || '720p'}</div>
                </div>
                <div
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-white/[0.03] border-white/10'
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                    Ngày tạo
                  </div>
                  <div className="font-bold pv-mono mt-0.5">{formatDateOnly(activeData.created_at)}</div>
                </div>
                {activeData.speed && (
                  <div
                    className={`col-span-2 rounded-xl border px-3.5 py-2.5 flex items-center justify-between ${
                      isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-white/[0.03] border-white/10'
                    }`}
                  >
                    <span className={`text-[10px] font-bold uppercase ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                      Tốc độ render
                    </span>
                    <span className="font-bold">{activeData.speed}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className={`pt-4 mt-5 space-y-2.5 border-t ${isLight ? 'border-[#e2e8f0]' : 'border-white/10'}`}>
            <button
              type="button"
              onClick={() => {
                onUseTemplate(activeData);
                onClose();
              }}
              className="w-full h-11 rounded-full bg-[#22d3ee] hover:bg-[#06b6d4] text-[#04212a] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_-8px_rgba(34,211,238,0.65)] transition cursor-pointer"
            >
              <span>✓</span>
              <span>Sử dụng mẫu này</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  void downloadAssetToBrowser(activeData.output_url, `template-${activeData.id}.mp4`)
                }
                className={`h-10 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                  isLight
                    ? 'border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#f1f5f9] text-[#0f172a]'
                    : 'border-white/15 bg-white/5 hover:bg-white/10 text-white'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Tải video</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(activeData.output_url);
                  notify('Đã sao chép link video!', 'success');
                }}
                className={`h-10 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                  isLight
                    ? 'border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#f1f5f9] text-[#0f172a]'
                    : 'border-white/15 bg-white/5 hover:bg-white/10 text-white'
                }`}
              >
                <span>Sao chép link</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
