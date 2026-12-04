import React, { ReactNode, useCallback, useRef, useState } from 'react';
import { NotificationContext } from '../../components/NotificationSystem';
import { useModalViewportLock } from '../../components/useModalViewportLock';
import { sanitizeProviderDisplayText } from '../../shared/providerDisplay';
import { Preview10ModalPortal } from './Preview10ModalPortal';

type NotificationType = 'success' | 'error' | 'info' | 'warning';

interface Toast {
  id: number;
  message: string;
  type: NotificationType;
}

interface ConfirmOptions {
  title?: string;
  message: string;
  onConfirm: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
}

const TOAST_THEME: Record<
  NotificationType,
  {
    ring: string;
    iconBg: string;
    iconColor: string;
    glow: string;
  }
> = {
  success: {
    ring: 'rgba(34, 211, 238, 0.28)',
    iconBg: 'rgba(16, 185, 129, 0.16)',
    iconColor: '#34d399',
    glow: '0 0 18px rgba(16, 185, 129, 0.28)',
  },
  error: {
    ring: 'rgba(244, 63, 94, 0.34)',
    iconBg: 'rgba(244, 63, 94, 0.16)',
    iconColor: '#fb7185',
    glow: '0 0 18px rgba(244, 63, 94, 0.28)',
  },
  warning: {
    ring: 'rgba(245, 158, 11, 0.34)',
    iconBg: 'rgba(245, 158, 11, 0.16)',
    iconColor: '#fbbf24',
    glow: '0 0 18px rgba(245, 158, 11, 0.25)',
  },
  info: {
    ring: 'rgba(34, 211, 238, 0.3)',
    iconBg: 'rgba(34, 211, 238, 0.16)',
    iconColor: '#22d3ee',
    glow: '0 0 18px rgba(34, 211, 238, 0.28)',
  },
};

const ToastIcon: React.FC<{ type: NotificationType }> = ({ type }) => {
  if (type === 'success') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  if (type === 'error') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    );
  }
  if (type === 'warning') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
};

export const Preview10NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmModal, setConfirmModal] = useState<(ConfirmOptions & { isOpen: boolean }) | null>(null);
  const seqRef = useRef(0);

  useModalViewportLock(Boolean(confirmModal?.isOpen));

  const notify = useCallback((message: string, type: NotificationType = 'info') => {
    seqRef.current += 1;
    const id = Date.now() * 1000 + (seqRef.current % 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message: sanitizeProviderDisplayText(message), type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    setConfirmModal({
      ...options,
      title: sanitizeProviderDisplayText(options.title),
      message: sanitizeProviderDisplayText(options.message),
      isOpen: true,
    });
  }, []);

  const closeConfirm = () => setConfirmModal(null);

  const handleConfirm = () => {
    if (confirmModal?.onConfirm) confirmModal.onConfirm();
    closeConfirm();
  };

  const handleCancel = () => {
    if (confirmModal?.onCancel) confirmModal.onCancel();
    closeConfirm();
  };

  return (
    <NotificationContext.Provider value={{ notify, confirm }}>
      {children}

      {/* Top-Center Floating Dynamic Capsule Toasts */}
      {toasts.length > 0 && (
        <Preview10ModalPortal>
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[10001] flex flex-col items-center gap-2 pointer-events-none w-full max-w-[92vw] sm:max-w-[480px]">
            {toasts.map((t) => {
              const theme = TOAST_THEME[t.type] || TOAST_THEME.info;
              return (
                <div
                  key={t.id}
                  className="pointer-events-auto flex items-center gap-2.5 pl-2 pr-3 py-2 rounded-full backdrop-blur-2xl max-w-full"
                  style={{
                    background: 'var(--pv-surface, #ffffff)',
                    color: 'var(--pv-text, #163244)',
                    border: `1px solid ${theme.ring}`,
                    boxShadow: '0 14px 36px rgba(15, 23, 42, 0.18)',
                    animation: 'pv10-pill-in 0.24s cubic-bezier(0.16, 1, 0.3, 1) forwards',
                  }}
                >
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: theme.iconBg,
                      color: theme.iconColor,
                      boxShadow: theme.glow,
                    }}
                  >
                    <ToastIcon type={t.type} />
                  </div>

                  <span className="text-[13px] font-medium text-[var(--pv-text,#163244)] leading-snug truncate max-w-[70vw] sm:max-w-[360px]">
                    {t.message}
                  </span>

                  <button
                    type="button"
                    onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--pv-muted,#64748b)] hover:text-[var(--pv-text,#163244)] hover:bg-[var(--pv-panel,#f1f5f9)] transition shrink-0"
                    aria-label="Đóng thông báo"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        </Preview10ModalPortal>
      )}

      {/* TapNow Confirm Modal */}
      {confirmModal && confirmModal.isOpen && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-md animate-fade-in">
          <div
            className="w-full max-w-sm rounded-2xl p-6"
            style={{
              background: 'var(--pv-surface, #ffffff)',
              color: 'var(--pv-text, #163244)',
              border: '1px solid var(--pv-border, #e2e8f0)',
              boxShadow: '0 24px 64px rgba(15, 23, 42, 0.22)',
            }}
          >
            <div
              className={`w-11 h-11 mx-auto rounded-2xl flex items-center justify-center mb-4 ${
                confirmModal.isDanger
                  ? 'bg-rose-500/15 text-rose-500'
                  : 'bg-[#06b6d4]/15 text-[#0891b2]'
              }`}
              style={{
                border: confirmModal.isDanger
                  ? '1px solid rgba(244, 63, 94, 0.25)'
                  : '1px solid rgba(6, 182, 212, 0.25)',
              }}
            >
              {confirmModal.isDanger ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              )}
            </div>

            <h3 className="text-base font-bold text-[var(--pv-text,#163244)] text-center mb-1.5">
              {confirmModal.title || 'Xác nhận thao tác'}
            </h3>

            <p className="text-[var(--pv-muted,#64748b)] text-center text-sm mb-6 leading-relaxed">
              {confirmModal.message}
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleCancel}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[var(--pv-panel,#f1f5f9)] hover:opacity-90 text-[var(--pv-text,#163244)] text-sm font-semibold transition cursor-pointer"
                style={{ border: '1px solid var(--pv-border, #e2e8f0)' }}
              >
                {confirmModal.cancelText || 'Hủy bỏ'}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold transition cursor-pointer ${
                  confirmModal.isDanger
                    ? 'bg-rose-500 hover:bg-rose-600 text-white'
                    : 'bg-[#06b6d4] hover:bg-[#0891b2] text-white'
                }`}
              >
                {confirmModal.confirmText || 'Đồng ý'}
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      <style>{`
        @keyframes pv10-pill-in {
          from {
            opacity: 0;
            transform: translateY(-10px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </NotificationContext.Provider>
  );
};
