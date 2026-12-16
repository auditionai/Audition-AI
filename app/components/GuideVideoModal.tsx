import React, { useEffect, useMemo, useState } from 'react';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import {
  getTutorialVideo,
  type TutorialVideoConfig,
  type TutorialVideoFeatureKey,
} from '../../services/economyService';
import type { Feature, ViewId } from '../../types';
import { Preview10ModalPortal } from './ModalPortal';

interface Preview10GuideVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentView?: ViewId;
  selectedFeature?: Feature | null;
  isMobileViewport?: boolean;
}

const FEATURE_META: Record<TutorialVideoFeatureKey, { label: string }> = {
  image: { label: 'Tạo Ảnh AI' },
  video: { label: 'Tạo Video AI' },
  motion: { label: 'Motion Control' },
  edit: { label: 'Chỉnh Sửa Ảnh AI' },
};

const resolveGuideFeatureKey = (
  currentView?: ViewId,
  selectedFeature?: Feature | null,
): TutorialVideoFeatureKey => {
  const fid = selectedFeature?.id || '';
  if (fid === 'motion_control_gen') return 'motion';
  if (
    currentView === 'video' ||
    selectedFeature?.toolType === 'video' ||
    fid === 'video_ai_gen' ||
    fid === 'video_maxh3_gen'
  ) {
    return 'video';
  }
  if (
    selectedFeature?.toolType === 'editing' ||
    fid === 'magic_editor_pro' ||
    fid === 'remove_bg_pro' ||
    fid === 'upscale_4k'
  ) {
    return 'edit';
  }
  return 'image';
};

const extractYouTubeId = (rawUrl?: string | null): string | null => {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
};

const detectMobileBrowser = (isMobileViewport?: boolean): boolean => {
  if (typeof isMobileViewport === 'boolean') return isMobileViewport;
  if (typeof window === 'undefined') return false;
  const narrow = window.innerWidth < 1024;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  return narrow || uaMobile;
};

export const Preview10GuideVideoModal: React.FC<Preview10GuideVideoModalProps> = ({
  isOpen,
  onClose,
  currentView,
  selectedFeature,
  isMobileViewport,
}) => {
  const [config, setConfig] = useState<TutorialVideoConfig | null>(null);
  const [loading, setLoading] = useState(false);

  const autoIsMobile = detectMobileBrowser(isMobileViewport);
  const [deviceVariant, setDeviceVariant] = useState<'desktop' | 'mobile'>(autoIsMobile ? 'mobile' : 'desktop');

  const featureKey = useMemo(
    () => resolveGuideFeatureKey(currentView, selectedFeature),
    [currentView, selectedFeature],
  );

  // Sync device variant automatically whenever modal opens or viewport changes
  useEffect(() => {
    if (isOpen) {
      setDeviceVariant(autoIsMobile ? 'mobile' : 'desktop');
    }
  }, [autoIsMobile, isOpen]);

  // Fetch fresh config when modal opens or Admin updates tutorial config
  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true);
      void getTutorialVideo()
        .then((cfg) => {
          if (active) setConfig(cfg);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    if (isOpen) load();
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<TutorialVideoConfig>).detail;
      if (detail) setConfig(detail);
      else load();
    };
    window.addEventListener('auditionai:tutorial-video-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('auditionai:tutorial-video-updated', onUpdated);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const slot = config?.byFeature?.[featureKey];
  const desktopUrl = slot?.desktopUrl?.trim() || '';
  const mobileUrl = slot?.mobileUrl?.trim() || '';
  const fallbackUrl = config?.url?.trim() || '';

  const hasBothVariants = Boolean(desktopUrl && mobileUrl);

  // Pick the exact video matching user's device, with graceful fallback if not yet uploaded
  let activeUrl = '';
  let resolvedAspect: '16:9' | '9:16' = deviceVariant === 'mobile' ? '9:16' : '16:9';

  if (deviceVariant === 'mobile') {
    if (mobileUrl) {
      activeUrl = mobileUrl;
      resolvedAspect = '9:16';
    } else if (desktopUrl) {
      activeUrl = desktopUrl;
      resolvedAspect = '16:9';
    } else {
      activeUrl = fallbackUrl;
      resolvedAspect = '16:9';
    }
  } else {
    if (desktopUrl) {
      activeUrl = desktopUrl;
      resolvedAspect = '16:9';
    } else if (mobileUrl) {
      activeUrl = mobileUrl;
      resolvedAspect = '9:16';
    } else {
      activeUrl = fallbackUrl;
      resolvedAspect = '16:9';
    }
  }

  const ytId = extractYouTubeId(activeUrl);
  const isPortrait = resolvedAspect === '9:16';

  return (
    <Preview10ModalPortal>
      <div
        className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
        onClick={onClose}
      >
        <div
          className={`tst-card rounded-3xl w-full p-4 sm:p-5 space-y-3.5 max-h-[94dvh] flex flex-col ${
            isPortrait ? 'max-w-[400px]' : 'max-w-4xl'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="pv-display text-sm sm:text-base font-extrabold text-[var(--pv-text)] truncate">
                  Hướng dẫn {FEATURE_META[featureKey].label}
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-[var(--pv-accent-soft)] border border-[#0ea5ad]/35 text-[#0ea5ad] text-[10px] font-extrabold pv-mono shrink-0">
                  {isPortrait ? 'Điện thoại · 9:16' : 'Máy tính · 16:9'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasBothVariants && (
                <div className="hidden sm:inline-flex p-0.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)]">
                  <button
                    type="button"
                    onClick={() => setDeviceVariant('desktop')}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                      deviceVariant === 'desktop'
                        ? 'bg-[#0ea5ad] text-white'
                        : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                    }`}
                  >
                    Máy tính 16:9
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeviceVariant('mobile')}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                      deviceVariant === 'mobile'
                        ? 'bg-[#0ea5ad] text-white'
                        : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                    }`}
                  >
                    Điện thoại 9:16
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full border border-[var(--pv-border)] text-[var(--pv-text)] hover:bg-black/5 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Đóng video hướng dẫn"
              >
                <PvIcon name="close" previewId="preview10" size={15} />
              </button>
            </div>
          </div>

          <div
            className={`relative rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-black mx-auto w-full flex items-center justify-center ${
              isPortrait ? 'aspect-[9/16] max-h-[76dvh]' : 'aspect-video max-h-[76dvh]'
            }`}
          >
            {loading && !activeUrl ? (
              <div className="text-xs text-slate-300 font-semibold">Đang tải video hướng dẫn...</div>
            ) : !activeUrl ? (
              <div className="p-6 text-center text-xs text-slate-300">
                Chưa có video hướng dẫn cho mục này.
              </div>
            ) : ytId ? (
              <iframe
                key={ytId}
                src={`https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`}
                title={`Hướng dẫn ${FEATURE_META[featureKey].label}`}
                className="w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <video
                key={activeUrl}
                src={activeUrl}
                controls
                autoPlay
                playsInline
                preload="auto"
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>
        </div>
      </div>
    </Preview10ModalPortal>
  );
};
