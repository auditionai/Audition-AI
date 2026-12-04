import React, { useEffect } from 'react';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { useHomeData } from '../../preview/shared/usePreviewData';
import { Preview10ModalPortal } from './Preview10ModalPortal';

interface Preview10GuideVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const Preview10GuideVideoModal: React.FC<Preview10GuideVideoModalProps> = ({ isOpen, onClose }) => {
  const { youtubeId } = useHomeData();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <Preview10ModalPortal>
    <div
      className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="tst-card rounded-3xl w-full max-w-5xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
            Video Hướng Dẫn Audition AI
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full border border-[var(--pv-border)] text-[var(--pv-text)] hover:bg-black/5 transition-colors"
            aria-label="Đóng video hướng dẫn"
          >
            <PvIcon name="close" previewId="preview10" size={16} />
          </button>
        </div>
        <div className="aspect-video rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&rel=0`}
            title="Video Hướng Dẫn Audition AI"
            className="w-full h-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      </div>
    </div>
    </Preview10ModalPortal>
  );
};
