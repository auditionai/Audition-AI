import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import type { SystemAnnouncementConfig } from '../../services/economyService';
import type { AppEventPopupData } from '../../components/AppNotificationPopups';
import { PvIcon } from '../../preview/shared/PreviewIcons';

const getCurrentPvMode = (): 'light' | 'dark' => {
  if (typeof document === 'undefined') return 'light';
  const el = document.querySelector('.pv-theme-10[data-pv-mode]');
  return el?.getAttribute('data-pv-mode') === 'dark' ? 'dark' : 'light';
};

interface Preview10AnnouncementModalProps {
  config: SystemAnnouncementConfig | null;
  onClose: () => void;
  onNavigateAction?: (target: string) => void;
}

export const Preview10AnnouncementModal: React.FC<Preview10AnnouncementModalProps> = ({
  config,
  onClose,
  onNavigateAction,
}) => {
  useModalViewportLock(Boolean(config));

  useEffect(() => {
    if (!config) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config, onClose]);

  if (!config) return null;

  const isLight = getCurrentPvMode() === 'light';
  const variantLabel =
    config.variant === 'promo'
      ? 'Ưu đãi mới'
      : config.variant === 'warning'
        ? 'Thông báo quan trọng'
        : 'Thông báo hệ thống';

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        data-pv-mode={isLight ? 'light' : 'dark'}
        className={`pv-root pv-theme-10 w-full max-w-[520px] rounded-2xl overflow-hidden transition-colors ${
          isLight
            ? 'bg-[#fcfdfe] border border-[#cfd9e2] text-[#0f172a] shadow-[0_24px_64px_rgba(15,23,42,0.18)]'
            : 'bg-[#131b29] border border-white/10 text-white shadow-[0_24px_64px_rgba(2,8,20,0.82)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-3 px-6 py-5 border-b ${
            isLight ? 'border-[#e2e8f0]' : 'border-white/10'
          }`}
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
                config.variant === 'warning'
                  ? isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-600'
                    : 'bg-amber-500/15 border-amber-400/30 text-amber-300'
                  : config.variant === 'promo'
                    ? isLight
                      ? 'bg-[#d6f0f3] border-[#076f77]/25 text-[#076f77]'
                      : 'bg-[#22d3ee]/15 border-[#22d3ee]/30 text-[#22d3ee]'
                    : isLight
                      ? 'bg-sky-50 border-sky-200 text-sky-600'
                      : 'bg-sky-500/15 border-sky-400/30 text-sky-300'
              }`}
            >
              <PvIcon
                name={config.variant === 'warning' ? 'activity' : config.variant === 'promo' ? 'gift' : 'about'}
                previewId="preview10"
                size={20}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider ${
                    isLight
                      ? 'bg-[#d6f0f3] text-[#076f77]'
                      : 'bg-[#22d3ee]/15 text-[#22d3ee]'
                  }`}
                >
                  {variantLabel}
                </span>
                <span className={`text-[11px] font-medium ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
                  Audition AI
                </span>
              </div>
              <h2 className="pv-display text-lg font-extrabold leading-snug mt-1.5 break-words">
                {config.title || 'Thông báo từ Audition AI'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition ${
              isLight
                ? 'text-[#475569] hover:text-[#0f172a] hover:bg-[#f1f5f9]'
                : 'text-[#94a3b8] hover:text-white hover:bg-white/10'
            }`}
            aria-label="Đóng thông báo"
          >
            <PvIcon name="close" previewId="preview10" size={16} />
          </button>
        </div>

        {/* Optional Banner Image */}
        {config.imageUrl && (
          <div className="relative w-full max-h-[260px] overflow-hidden border-b border-black/10 dark:border-white/10 bg-[#0b111c]">
            <img
              src={config.imageUrl}
              alt={config.title || 'Thông báo Audition AI'}
              className="w-full max-h-[260px] object-cover"
            />
          </div>
        )}

        {/* Body */}
        <div className="p-6 space-y-4">
          <div
            className={`rounded-2xl p-4 border text-sm leading-relaxed whitespace-pre-line ${
              isLight
                ? 'bg-[#f8fafc] border-[#e2e8f0] text-[#0f172a]'
                : 'bg-[#0f1623] border-white/10 text-[#e2e8f0]'
            }`}
          >
            {config.message}
          </div>

          {/* Meta Info */}
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
            <span className={isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}>
              Thông báo sẽ ẩn trong 12 giờ sau khi bạn xác nhận.
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                isLight
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
              }`}
            >
              Chính thức
            </span>
          </div>

          {/* Social Links */}
          <div
            className={`rounded-2xl p-3.5 border space-y-2.5 ${
              isLight ? 'bg-[#f8fafc] border-[#e2e8f0]' : 'bg-[#0f1623] border-white/10'
            }`}
          >
            <div className={`text-[11px] font-bold uppercase tracking-wider text-center ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
              Theo dõi Audition AI để cập nhật tin mới nhất
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href="https://www.facebook.com/profile.php?id=61573249500027"
                target="_blank"
                rel="noreferrer"
                className={`h-10 rounded-xl px-3 text-xs font-bold inline-flex items-center justify-center gap-2 border transition ${
                  isLight
                    ? 'bg-[#eff6ff] hover:bg-[#dbeafe] border-[#bfdbfe] text-[#1d4ed8]'
                    : 'bg-[#1d4ed8]/20 hover:bg-[#1d4ed8]/30 border-[#3b82f6]/35 text-[#93c5fd]'
                }`}
              >
                <span>Facebook Audition AI</span>
              </a>
              <a
                href="https://www.tiktok.com/@auditionai.io.vn"
                target="_blank"
                rel="noreferrer"
                className={`h-10 rounded-xl px-3 text-xs font-bold inline-flex items-center justify-center gap-2 border transition ${
                  isLight
                    ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cbd5e1] text-[#0f172a]'
                    : 'bg-white/8 hover:bg-white/14 border-white/15 text-white'
                }`}
              >
                <span>TikTok Audition AI</span>
              </a>
            </div>
          </div>

          {/* Primary Confirm / CTA Buttons */}
          {config.ctaTarget && onNavigateAction ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className={`h-11 rounded-xl text-sm font-bold inline-flex items-center justify-center border transition cursor-pointer ${
                  isLight
                    ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cbd5e1] text-[#334155]'
                    : 'bg-white/8 hover:bg-white/14 border-white/15 text-[#cbd5e1]'
                }`}
              >
                Để sau
              </button>
              <button
                type="button"
                onClick={() => onNavigateAction(config.ctaTarget!)}
                className="h-11 rounded-xl bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(14,165,173,0.5)] transition cursor-pointer"
              >
                <span>{config.ctaLabel || 'Trải nghiệm ngay!'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-xl bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(14,165,173,0.5)] transition cursor-pointer"
            >
              <PvIcon name="check" previewId="preview10" size={16} />
              <span>Tôi đã hiểu</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

interface Preview10EventPopupProps {
  data: AppEventPopupData | null;
  onClose: () => void;
  onAction?: () => void;
}

export const Preview10EventPopup: React.FC<Preview10EventPopupProps> = ({
  data,
  onClose,
  onAction,
}) => {
  useModalViewportLock(Boolean(data));

  if (!data) return null;

  const isLight = getCurrentPvMode() === 'light';
  const isError = data.type === 'generation_failed';

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        data-pv-mode={isLight ? 'light' : 'dark'}
        className={`pv-root pv-theme-10 w-full max-w-sm rounded-2xl p-6 space-y-4 ${
          isLight
            ? 'bg-[#fcfdfe] border border-[#cfd9e2] text-[#0f172a] shadow-[0_24px_64px_rgba(15,23,42,0.18)]'
            : 'bg-[#131b29] border border-white/10 text-white shadow-[0_24px_64px_rgba(2,8,20,0.82)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              isError
                ? isLight
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-rose-500/15 text-rose-300'
                : isLight
                  ? 'bg-[#d6f0f3] text-[#076f77]'
                  : 'bg-[#22d3ee]/15 text-[#22d3ee]'
            }`}
          >
            {data.type === 'payment_success'
              ? 'Nạp tiền thành công'
              : data.type === 'generation_success'
                ? 'Hoàn thành'
                : 'Thông báo xử lý'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg ${isLight ? 'text-[#475569] hover:bg-[#f1f5f9]' : 'text-[#94a3b8] hover:bg-white/10'}`}
          >
            <PvIcon name="close" previewId="preview10" size={14} />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-extrabold">{data.title}</h3>
          <p className={`text-sm leading-relaxed ${isLight ? 'text-[#475569]' : 'text-[#94a3b8]'}`}>
            {data.message}
          </p>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className={`flex-1 h-10 rounded-xl text-xs font-bold border ${
              isLight ? 'border-[#cfd9e2] text-[#0f172a] hover:bg-[#f1f5f9]' : 'border-white/10 text-white hover:bg-white/5'
            }`}
          >
            Đóng
          </button>
          {onAction && (
            <button
              type="button"
              onClick={onAction}
              className="flex-1 h-10 rounded-xl bg-[#0ea5ad] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold"
            >
              {data.actionLabel || 'Xem ngay'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
