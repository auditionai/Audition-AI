import React, { useEffect, useState } from 'react';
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
  const [bannerShape, setBannerShape] = useState<'landscape' | 'square' | 'portrait'>('landscape');

  useEffect(() => {
    setBannerShape('landscape');
  }, [config?.imageUrl]);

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
  const hasBanner = Boolean(config.imageUrl);
  const isPortraitBanner = hasBanner && bannerShape === 'portrait';
  const variantLabel =
    config.variant === 'promo'
      ? 'Ưu đãi mới'
      : config.variant === 'warning'
        ? 'Thông báo quan trọng'
        : 'Thông báo hệ thống';

  const modalMaxWidthClass = isPortraitBanner
    ? 'max-w-[440px] md:max-w-[680px]'
    : bannerShape === 'square'
      ? 'max-w-[460px]'
      : 'max-w-[540px]';

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        data-pv-mode={isLight ? 'light' : 'dark'}
        className={`pv-root pv-theme-10 relative w-full ${modalMaxWidthClass} max-h-[92vh] overflow-y-auto rounded-[24px] transition-all ${
          isLight
            ? 'bg-[#fcfdfe] border border-[#cfd9e2] text-[#0f172a] shadow-[0_28px_72px_rgba(15,23,42,0.22)]'
            : 'bg-[#101827] border border-white/12 text-white shadow-[0_28px_80px_rgba(2,8,20,0.88)]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Floating Close Button */}
        <button
          type="button"
          onClick={onClose}
          className={`absolute top-3 right-3 z-20 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer backdrop-blur-md ${
            hasBanner
              ? 'bg-black/55 hover:bg-black/75 text-white border border-white/15'
              : isLight
                ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569]'
                : 'bg-white/10 hover:bg-white/20 text-white/80'
          }`}
          aria-label="Đóng thông báo"
        >
          <PvIcon name="close" previewId="preview10" size={15} />
        </button>

        <div className={isPortraitBanner ? 'grid grid-cols-1 md:grid-cols-[270px_minmax(0,1fr)]' : 'flex flex-col'}>
          {/* Adaptive Full-Bleed Banner Image (never crops!) */}
          {hasBanner && (
            <div
              className={`relative w-full overflow-hidden flex items-center justify-center ${
                isLight ? 'bg-[#0b111c]' : 'bg-[#080d16]'
              } ${isPortraitBanner ? 'md:h-full' : ''}`}
            >
              <img
                src={config.imageUrl}
                alt={config.title || 'Thông báo Audition AI'}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (!img.naturalWidth || !img.naturalHeight) return;
                  const ratio = img.naturalWidth / img.naturalHeight;
                  if (ratio < 0.85) setBannerShape('portrait');
                  else if (ratio <= 1.2) setBannerShape('square');
                  else setBannerShape('landscape');
                }}
                className={`w-full h-auto object-contain block ${
                  isPortraitBanner ? 'max-h-[46vh] md:max-h-[540px]' : 'max-h-[52vh]'
                }`}
              />
              {/* Subtle top-left badge */}
              <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[10.5px] font-bold uppercase tracking-wider text-[#67e8f9]">
                <PvIcon
                  name={config.variant === 'warning' ? 'activity' : config.variant === 'promo' ? 'gift' : 'about'}
                  previewId="preview10"
                  size={12}
                />
                <span>{variantLabel}</span>
              </div>
            </div>
          )}

          {/* Content Body */}
          <div className="p-4 sm:p-5 flex flex-col justify-between gap-3.5">
            <div className="space-y-2.5">
              {/* Header badge row when no banner */}
              {!hasBanner && (
                <div className="flex items-center gap-2 pr-8">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wider ${
                      config.variant === 'warning'
                        ? isLight
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-amber-500/20 text-amber-300'
                        : isLight
                          ? 'bg-[#d6f0f3] text-[#076f77]'
                          : 'bg-[#22d3ee]/15 text-[#22d3ee]'
                    }`}
                  >
                    <PvIcon
                      name={config.variant === 'warning' ? 'activity' : config.variant === 'promo' ? 'gift' : 'about'}
                      previewId="preview10"
                      size={12}
                    />
                    <span>{variantLabel}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isLight
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25'
                    }`}
                  >
                    Chính thức
                  </span>
                </div>
              )}

              {/* Title + Official pill */}
              <div className="flex items-start justify-between gap-2">
                <h2 className="pv-display text-[17px] sm:text-[19px] font-extrabold leading-snug tracking-tight break-words">
                  {config.title || 'Thông báo từ Audition AI'}
                </h2>
                {hasBanner && (
                  <span
                    className={`shrink-0 mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      isLight
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25'
                    }`}
                  >
                    Chính thức
                  </span>
                )}
              </div>

              {/* Message */}
              {config.message && (
                <p
                  className={`text-[13px] sm:text-[13.5px] leading-relaxed whitespace-pre-line ${
                    isLight ? 'text-[#334155]' : 'text-[#cbd5e1]'
                  }`}
                >
                  {config.message}
                </p>
              )}
            </div>

            <div className="space-y-3 pt-1">
              {/* Compact Social Links */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t ${
                  isLight ? 'border-[#e2e8f0]' : 'border-white/10'
                }`}
              >
                <span className={`text-[11px] font-semibold ${isLight ? 'text-[#64748b]' : 'text-[#94a3b8]'}`}>
                  Theo dõi Audition AI:
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href="https://www.facebook.com/profile.php?id=61573249500027"
                    target="_blank"
                    rel="noreferrer"
                    className={`h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border transition ${
                      isLight
                        ? 'bg-[#eff6ff] hover:bg-[#dbeafe] border-[#bfdbfe] text-[#1d4ed8]'
                        : 'bg-[#1d4ed8]/20 hover:bg-[#1d4ed8]/30 border-[#3b82f6]/35 text-[#93c5fd]'
                    }`}
                  >
                    <span>Facebook</span>
                  </a>
                  <a
                    href="https://www.tiktok.com/@auditionai.io.vn"
                    target="_blank"
                    rel="noreferrer"
                    className={`h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border transition ${
                      isLight
                        ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cbd5e1] text-[#0f172a]'
                        : 'bg-white/8 hover:bg-white/15 border-white/15 text-white'
                    }`}
                  >
                    <span>TikTok</span>
                  </a>
                </div>
              </div>

              {/* Primary CTA Bar */}
              {config.ctaTarget && onNavigateAction ? (
                <div className="grid grid-cols-[1fr_1.5fr] gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className={`h-10 sm:h-11 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center justify-center border transition cursor-pointer ${
                      isLight
                        ? 'bg-[#f1f5f9] hover:bg-[#e2e8f0] border-[#cbd5e1] text-[#334155]'
                        : 'bg-white/6 hover:bg-white/12 border-white/12 text-[#cbd5e1]'
                    }`}
                  >
                    Để sau
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAction(config.ctaTarget!)}
                    className="h-10 sm:h-11 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_10px_24px_-8px_rgba(34,211,238,0.6)] transition cursor-pointer"
                  >
                    <span>{config.ctaLabel || 'Trải nghiệm ngay!'}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full h-10 sm:h-11 rounded-full bg-gradient-to-r from-[#0ea5ad] to-[#22d3ee] hover:brightness-105 text-[#04212a] text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_10px_24px_-8px_rgba(34,211,238,0.6)] transition cursor-pointer"
                >
                  <PvIcon name="check" previewId="preview10" size={15} />
                  <span>Tôi đã hiểu</span>
                </button>
              )}

              <div className={`text-center text-[10.5px] ${isLight ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                Thông báo sẽ tự ẩn trong 12 giờ sau khi đóng
              </div>
            </div>
          </div>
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
