import React from 'react';
import { Icons } from '../../components/Icons';
import type { AppEventPopupData } from '../../components/AppNotificationPopups';
import type { CheckinStatusState, SystemAnnouncementConfig } from '../../services/economyService';
import type { PreviewConfirmState, PreviewPageKey, PreviewToastItem } from './types';

interface GlobalPopupsProps {
  toasts: PreviewToastItem[];
  onDismissToast: (id: string) => void;
  confirmState: PreviewConfirmState | null;
  onResolveConfirm: (ok: boolean) => void;
  showAnnouncement: boolean;
  announcement: SystemAnnouncementConfig | null;
  onDismissAnnouncement: () => void;
  eventPopup: AppEventPopupData | null;
  onCloseEventPopup: () => void;
  onNavigate: (page: PreviewPageKey) => void;
  showCheckin: boolean;
  onCloseCheckin: () => void;
  checkinStatus: CheckinStatusState;
  onPerformCheckin: () => Promise<any>;
}

export const GlobalPopups: React.FC<GlobalPopupsProps> = ({
  toasts,
  onDismissToast,
  confirmState,
  onResolveConfirm,
  showAnnouncement,
  announcement,
  onDismissAnnouncement,
  eventPopup,
  onCloseEventPopup,
  onNavigate,
  showCheckin,
  onCloseCheckin,
  checkinStatus,
  onPerformCheckin,
}) => {
  const [checkingIn, setCheckingIn] = React.useState(false);

  const handleCheckinClick = async () => {
    setCheckingIn(true);
    try {
      await onPerformCheckin();
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <>
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          style={{
            position: 'fixed',
            top: 16,
            right: 16,
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxWidth: 'min(360px, calc(100vw - 32px))',
          }}
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pv-surface pv-card"
              style={{
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 13,
                borderLeft: `3px solid ${
                  t.type === 'success'
                    ? '#10B981'
                    : t.type === 'error'
                      ? '#EF4444'
                      : t.type === 'warning'
                        ? '#F59E0B'
                        : 'var(--pv-accent)'
                }`,
              }}
            >
              <span style={{ flex: 1 }}>{t.message}</span>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => onDismissToast(t.id)}
                style={{ background: 'none', border: 'none', color: 'var(--pv-muted)', cursor: 'pointer', padding: 4 }}
              >
                <Icons.X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {confirmState && (
        <div role="dialog" aria-modal="true" aria-label={confirmState.title} className="pv-modal-backdrop">
          <div className="pv-modal-box">
            <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 600 }}>{confirmState.title}</h3>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--pv-muted)', lineHeight: 1.55 }}>
              {confirmState.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => onResolveConfirm(false)}>
                Hủy bỏ
              </button>
              <button type="button" className="pv-btn pv-btn-primary" onClick={() => onResolveConfirm(true)}>
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {showAnnouncement && announcement?.isActive && (
        <div role="dialog" aria-modal="true" aria-label={announcement.title || 'Thông báo hệ thống'} className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 500 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span className="pv-badge">Thông báo hệ thống</span>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={onDismissAnnouncement} aria-label="Đóng">
                <Icons.X size={16} />
              </button>
            </div>
            <h3 style={{ margin: '0 0 10px', fontSize: 20, fontWeight: 600 }}>{announcement.title}</h3>
            <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--pv-muted)', whiteSpace: 'pre-line', lineHeight: 1.6 }}>
              {announcement.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="pv-btn pv-btn-primary" onClick={onDismissAnnouncement}>
                Tôi đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {eventPopup && (
        <div role="dialog" aria-modal="true" aria-label={eventPopup.title} className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 440 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              {eventPopup.type === 'generation_failed' ? (
                <Icons.AlertTriangle size={22} color="#EF4444" />
              ) : (
                <Icons.Check size={22} color="#10B981" />
              )}
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{eventPopup.title}</h3>
            </div>
            <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--pv-muted)', lineHeight: 1.55 }}>
              {eventPopup.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={onCloseEventPopup}>
                Đóng
              </button>
              <button
                type="button"
                className="pv-btn pv-btn-primary"
                onClick={() => {
                  const target = eventPopup.type === 'payment_success' ? 'topup' : 'gallery';
                  onCloseEventPopup();
                  onNavigate(target);
                }}
              >
                {eventPopup.actionLabel || 'Xem ngay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCheckin && (
        <div role="dialog" aria-modal="true" aria-label="Điểm danh nhận Vcoin" className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>Điểm danh hàng ngày</h3>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--pv-muted)' }}>
                  Nhận +5 Vcoin miễn phí mỗi ngày • Đã điểm danh: <strong>{checkinStatus.history.length} ngày</strong>
                </p>
              </div>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={onCloseCheckin} aria-label="Đóng">
                <Icons.X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 18 }}>
              {Array.from({ length: 14 }).map((_, idx) => {
                const claimed = idx < Math.min(checkinStatus.history.length, 14);
                return (
                  <div
                    key={idx}
                    style={{
                      padding: '10px 4px',
                      textAlign: 'center',
                      borderRadius: 'var(--pv-radius-sm, 8px)',
                      border: '1px solid var(--pv-border)',
                      background: claimed ? 'var(--pv-accent)' : 'var(--pv-surface-2)',
                      color: claimed ? 'var(--pv-accent-fg)' : 'var(--pv-muted)',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    N{idx + 1}
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={onCloseCheckin}>
                Đóng
              </button>
              <button
                type="button"
                className="pv-btn pv-btn-primary"
                disabled={checkinStatus.isCheckedInToday || checkingIn}
                onClick={handleCheckinClick}
              >
                {checkinStatus.isCheckedInToday
                  ? 'Đã điểm danh hôm nay'
                  : checkingIn
                    ? 'Đang nhận thưởng...'
                    : 'Nhận +5 Vcoin ngay'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
