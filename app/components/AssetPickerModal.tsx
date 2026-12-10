import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getLocalUploadHistory,
  LOCAL_UPLOAD_HISTORY_EVENT,
  saveLocalUploadHistoryItems,
} from '../../services/localUploadHistoryService';
import { Preview10ModalPortal } from './ModalPortal';

export interface PickerAssetItem {
  id: string;
  url: string;
  label?: string;
}

interface Preview10AssetPickerModalProps {
  isOpen: boolean;
  title?: string;
  maxSelect?: number;
  outputItems: PickerAssetItem[];
  historyItems: PickerAssetItem[];
  initialSelected?: string[];
  onClose: () => void;
  onConfirm: (selectedUrls: string[], newlyUploaded: PickerAssetItem[]) => void;
}

export const Preview10AssetPickerModal: React.FC<Preview10AssetPickerModalProps> = ({
  isOpen,
  title = 'Chọn thành phần',
  maxSelect = 1,
  outputItems,
  historyItems,
  initialSelected = [],
  onClose,
  onConfirm,
}) => {
  const [activeTab, setActiveTab] = useState<'output' | 'history'>('output');
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [localUploads, setLocalUploads] = useState<PickerAssetItem[]>([]);
  const [persistedHistory, setPersistedHistory] = useState<PickerAssetItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const syncLocal = () => {
      void getLocalUploadHistory()
        .then((items) => {
          if (!active) return;
          setPersistedHistory(items.map((it) => ({ id: it.id, url: it.url, label: it.label })));
        })
        .catch(() => {});
    };
    syncLocal();
    window.addEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocal);
    return () => {
      active = false;
      window.removeEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocal);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedUrls(initialSelected.filter(Boolean).slice(0, maxSelect));
      setLocalUploads([]);
      setIsDragging(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialSelected, maxSelect]);

  const mergedHistory = useMemo(() => {
    const seen = new Set<string>();
    const out: PickerAssetItem[] = [];
    for (const item of [...localUploads, ...persistedHistory, ...historyItems]) {
      if (!item?.url || seen.has(item.url)) continue;
      seen.add(item.url);
      out.push(item);
    }
    return out;
  }, [localUploads, persistedHistory, historyItems]);

  if (!isOpen) return null;

  const visibleItems = activeTab === 'output' ? outputItems : mergedHistory;

  const toggleSelect = (url: string) => {
    setSelectedUrls((prev) => {
      if (prev.includes(url)) {
        return prev.filter((item) => item !== url);
      }
      if (maxSelect <= 1) {
        return [url];
      }
      if (prev.length >= maxSelect) {
        return [...prev.slice(1), url];
      }
      return [...prev, url];
    });
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const validFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name))
      .slice(0, maxSelect);
    if (validFiles.length === 0) return;

    validFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        if (!url) return;
        const newItem: PickerAssetItem = {
          id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url,
          label: file.name,
        };
        void saveLocalUploadHistoryItems([newItem]);
        setLocalUploads((prev) => [newItem, ...prev]);
        setActiveTab('history');
        setSelectedUrls((prev) => {
          if (maxSelect <= 1) return [url];
          if (prev.includes(url)) return prev;
          if (prev.length >= maxSelect) return [...prev.slice(1), url];
          return [...prev, url];
        });
      };
      reader.readAsDataURL(file);
    });
  };

  return (
    <Preview10ModalPortal>
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[880px] rounded-[24px] overflow-hidden flex flex-col max-h-[86vh] pv-surface"
        style={{
          background: 'var(--pv-surface, #ffffff)',
          color: 'var(--pv-text, #163244)',
          border: '1px solid var(--pv-border, #e2e8f0)',
          borderRadius: '24px',
          boxShadow: '0 24px 64px rgba(15, 23, 42, 0.24)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: '1px solid var(--pv-border, #e2e8f0)' }}
        >
          <h3 className="text-[15px] font-bold text-[var(--pv-text,#163244)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--pv-muted,#64748b)] hover:text-[var(--pv-text,#163244)] hover:bg-[var(--pv-panel,#f1f5f9)] transition"
            aria-label="Đóng"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Body 2 Columns */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[1fr_270px]">
          {/* Left: Output & Lịch sử */}
          <div
            className="flex flex-col min-h-[300px] max-h-[55vh] overflow-hidden"
            style={{ borderRight: '1px solid var(--pv-border, #e2e8f0)' }}
          >
            <div
              className="flex items-center justify-between px-5 py-2.5"
              style={{ borderBottom: '1px solid var(--pv-border, #e2e8f0)' }}
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('output')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                    activeTab === 'output'
                      ? 'bg-[var(--pv-panel,#f1f5f9)] text-[var(--pv-text,#163244)] shadow-sm'
                      : 'text-[var(--pv-muted,#64748b)] hover:text-[var(--pv-text,#163244)]'
                  }`}
                >
                  Output
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                    activeTab === 'history'
                      ? 'bg-[var(--pv-panel,#f1f5f9)] text-[var(--pv-text,#163244)] shadow-sm'
                      : 'text-[var(--pv-muted,#64748b)] hover:text-[var(--pv-text,#163244)]'
                  }`}
                >
                  Lịch sử
                </button>
              </div>
              <span className="text-[11px] font-medium text-[var(--pv-muted,#64748b)]">{visibleItems.length} items</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {visibleItems.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center text-[var(--pv-muted,#64748b)] gap-2">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="opacity-60">
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                  <p className="text-xs font-medium">Chưa có kết quả nào</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {visibleItems.map((item) => {
                    const selectedIdx = selectedUrls.indexOf(item.url);
                    const isSelected = selectedIdx !== -1;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleSelect(item.url)}
                        className={`relative aspect-square rounded-xl overflow-hidden border-2 transition group ${
                          isSelected
                            ? 'border-[#06b6d4] shadow-[0_0_0_2px_rgba(6,182,212,0.25)]'
                            : 'border-[var(--pv-border,#e2e8f0)] hover:border-[#06b6d4]/60'
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={item.label || 'Asset'}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {isSelected && (
                          <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[#06b6d4] text-white text-[11px] font-extrabold flex items-center justify-center shadow">
                            {selectedIdx + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Drag & Drop Upload Box */}
          <div className="p-4 flex items-center justify-center">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple={maxSelect > 1}
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`w-full h-full min-h-[220px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center p-5 gap-2.5 transition cursor-pointer ${
                isDragging
                  ? 'border-[#06b6d4] bg-[#06b6d4]/10'
                  : 'border-[var(--pv-border,#cbd5e1)] hover:border-[#06b6d4]/70 bg-[var(--pv-panel,#f8fafc)]'
              }`}
            >
              <span className="w-11 h-11 rounded-full bg-[var(--pv-surface,#ffffff)] border border-[var(--pv-border,#e2e8f0)] flex items-center justify-center text-[var(--pv-muted,#4e687b)] shadow-sm">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                  <path d="m14 19.5 3-3 3 3" />
                  <path d="M17 22v-5.5" />
                  <circle cx="9" cy="9" r="2" />
                </svg>
              </span>
              <div className="text-xs font-semibold text-[var(--pv-text,#163244)]">Kéo thả hoặc nhấn để tải ảnh lên</div>
              <div className="text-[11px] text-[var(--pv-muted,#64748b)]">PNG, JPG, WebP</div>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-5 py-3"
          style={{ borderTop: '1px solid var(--pv-border, #e2e8f0)' }}
        >
          <span className="text-xs font-medium text-[var(--pv-muted,#64748b)]">
            Chọn tối đa {maxSelect}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--pv-muted,#64748b)] hover:text-[var(--pv-text,#163244)] hover:bg-[var(--pv-panel,#f1f5f9)] transition"
            >
              Huỷ
            </button>
            <button
              type="button"
              disabled={selectedUrls.length === 0}
              onClick={() => onConfirm(selectedUrls, localUploads)}
              className={`px-5 py-2 rounded-full text-xs font-bold transition ${
                selectedUrls.length > 0
                  ? 'bg-[#06b6d4] hover:bg-[#0891b2] text-white cursor-pointer shadow-sm'
                  : 'bg-[var(--pv-panel,#e2e8f0)] text-[var(--pv-muted,#94a3b8)] cursor-not-allowed'
              }`}
            >
              Xác nhận
            </button>
          </div>
        </div>
      </div>
    </div>
    </Preview10ModalPortal>
  );
};
