import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Icons } from '../../components/Icons';
import { APP_CONFIG } from '../../constants';
import type { CreditPackage, DanceVideoTemplate, GeneratedImage } from '../../types';
import type { PreviewAppContextValue } from './usePreviewApp';
import type { PreviewPageKey } from './types';
import {
  useDanceOrdersData,
  useGalleryData,
  usePromptLibraryData,
  useSortedPackages,
} from './useStudioData';
import { updateMyProfile, redeemGiftcode } from '../../services/economyService';
import { updatePasswordWithVerification } from '../../services/supabaseClient';

const DesktopAdmin = lazy(() => import('../../views/Admin').then((m) => ({ default: m.Admin })));
const MobileAdminV2 = lazy(() => import('../../mobile-app/src/v2/views/AdminV2').then((m) => ({ default: m.AdminV2 })));

/* -------------------------------------------------------------------------- */
/* 1. GALLERY & VCOIN LEDGER                                                  */
/* -------------------------------------------------------------------------- */
export const PreviewGalleryView: React.FC<{ app: PreviewAppContextValue; onNavigate: (p: PreviewPageKey) => void }> = ({
  app,
  onNavigate,
}) => {
  const gal = useGalleryData(app.isAuthenticated, app.user?.id);
  const [tab, setTab] = useState<'works' | 'ledger'>('works');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [selectedItem, setSelectedItem] = useState<GeneratedImage | null>(null);

  const filtered = gal.images.filter((img) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'processing') return img.status === 'queued' || img.status === 'processing';
    return img.status === statusFilter;
  });

  if (!app.isAuthenticated) {
    return (
      <div className="pv-surface pv-empty-state">
        <h3>Đăng nhập để xem Lịch sử tạo</h3>
        <p>Tác phẩm ảnh, video AI và lịch sử giao dịch Vcoin của bạn được đồng bộ tại đây.</p>
        <button type="button" className="pv-btn pv-btn-primary" onClick={() => onNavigate('login')}>
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  return (
    <div className="pv-section" data-pv-anim="stagger">
      <div className="pv-section-head">
        <div>
          <h2 className="pv-page-title">Lịch sử tạo & Biến động Vcoin</h2>
          <p className="pv-page-sub">
            Lưu giữ tối đa {gal.retentionDays} ngày đối với ảnh/video chưa publish. Lịch sử giao dịch Vcoin được lưu vĩnh viễn.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="pv-btn pv-btn-ghost" onClick={() => void gal.reload()}>
            <Icons.RefreshCw size={15} /> Làm mới
          </button>
        </div>
      </div>

      <div className="pv-toolbar">
        <div className="pv-segmented">
          <button type="button" className={tab === 'works' ? 'is-active' : ''} onClick={() => setTab('works')}>
            Tác phẩm ({gal.images.length})
          </button>
          <button type="button" className={tab === 'ledger' ? 'is-active' : ''} onClick={() => setTab('ledger')}>
            Chi tiêu Vcoin ({gal.transactions.length})
          </button>
        </div>

        {tab === 'works' && (
          <div className="pv-pill-row">
            {(['all', 'completed', 'processing', 'failed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`pv-pill ${statusFilter === st ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all' ? 'Tất cả' : st === 'completed' ? 'Hoàn tất' : st === 'processing' ? 'Đang chạy' : 'Lỗi'}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'works' ? (
        gal.loading ? (
          <div className="pv-surface pv-empty-state">Đang tải tác phẩm...</div>
        ) : filtered.length === 0 ? (
          <div className="pv-surface pv-empty-state">
            <h4>Chưa có tác phẩm nào</h4>
            <p>Hãy bắt đầu tạo ảnh hoặc video AI đầu tiên của bạn.</p>
            <button type="button" className="pv-btn pv-btn-primary" onClick={() => onNavigate('image')}>
              Tạo ảnh ngay
            </button>
          </div>
        ) : (
          <div className="pv-media-grid">
            {filtered.map((item) => (
              <article key={item.id} className="pv-surface pv-media-card">
                <div className="pv-media-thumb" onClick={() => setSelectedItem(item)}>
                  {item.url ? (
                    item.assetType === 'video' ? (
                      <video src={item.url} muted playsInline />
                    ) : (
                      <img src={item.url} alt={item.toolName} loading="lazy" />
                    )
                  ) : (
                    <div className="pv-media-placeholder">
                      <span>{item.status === 'failed' ? 'Lỗi xử lý' : `${item.progress ?? 0}%`}</span>
                    </div>
                  )}
                  <span className="pv-badge pv-media-status">{item.status || 'completed'}</span>
                </div>
                <div className="pv-media-body">
                  <strong>{item.toolName}</strong>
                  <small>{new Date(item.timestamp).toLocaleString('vi-VN')}</small>
                  <div className="pv-media-actions">
                    {item.url && (
                      <button
                        type="button"
                        className="pv-btn pv-btn-ghost pv-btn-xs"
                        onClick={() => void gal.downloadItem(item.url, `audition-${item.id}`)}
                      >
                        Tải về
                      </button>
                    )}
                    {item.url && !item.isShared && (
                      <button
                        type="button"
                        className="pv-btn pv-btn-ghost pv-btn-xs"
                        onClick={async () => {
                          await gal.publishItem(item);
                          app.notify('Đã chia sẻ lên AI Showcase!', 'success');
                          void gal.reload();
                        }}
                      >
                        Publish
                      </button>
                    )}
                    {(item.status === 'queued' || item.status === 'processing') && (
                      <button
                        type="button"
                        className="pv-btn pv-btn-ghost pv-btn-xs"
                        onClick={async () => {
                          const prev = await gal.previewCancel(item.id).catch(() => null);
                          const ok = await app.confirm(
                            prev?.amount
                              ? `Hủy tác vụ và hoàn lại ${prev.amount} Vcoin?`
                              : 'Xác nhận hủy tác vụ đang chạy?',
                          );
                          if (ok) {
                            await gal.cancelJob(item.id);
                            void gal.reload();
                            void app.refreshProfile();
                          }
                        }}
                      >
                        Hủy
                      </button>
                    )}
                    <button
                      type="button"
                      className="pv-btn pv-btn-ghost pv-btn-xs"
                      onClick={async () => {
                        const ok = await app.confirm('Xóa tác phẩm này khỏi lịch sử?');
                        if (ok) {
                          await gal.deleteItem(item.id);
                          void gal.reload();
                        }
                      }}
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="pv-surface pv-table-wrap">
          <table className="pv-table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Mô tả</th>
                <th>Loại</th>
                <th>Biến động</th>
              </tr>
            </thead>
            <tbody>
              {gal.transactions.map((tx: any) => (
                <tr key={tx.id}>
                  <td>{new Date(tx.created_at).toLocaleString('vi-VN')}</td>
                  <td>{tx.description || tx.type}</td>
                  <td>
                    <span className="pv-badge">{tx.type}</span>
                  </td>
                  <td style={{ fontWeight: 600, color: tx.amount >= 0 ? '#10B981' : '#EF4444' }}>
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} VC
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedItem && (
        <div role="dialog" aria-modal="true" aria-label="Chi tiết tác phẩm" className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{selectedItem.toolName}</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setSelectedItem(null)}>
                <Icons.X size={16} />
              </button>
            </div>
            {selectedItem.url && (
              selectedItem.assetType === 'video' ? (
                <video src={selectedItem.url} controls style={{ width: '100%', maxHeight: 380, borderRadius: 'var(--pv-radius)' }} />
              ) : (
                <img src={selectedItem.url} alt={selectedItem.toolName} style={{ width: '100%', maxHeight: 380, objectFit: 'contain' }} />
              )
            )}
            <p style={{ fontSize: 13, color: 'var(--pv-muted)', marginTop: 12, lineHeight: 1.5 }}>{selectedItem.prompt}</p>
            {selectedItem.error && (
              <p style={{ fontSize: 13, color: '#EF4444', marginTop: 6 }}>Lỗi: {selectedItem.error}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. PROMPT LIBRARY                                                          */
/* -------------------------------------------------------------------------- */
export const PreviewPromptLibraryView: React.FC<{
  app: PreviewAppContextValue;
  onNavigate: (p: PreviewPageKey, opts?: { toolId?: string | null }) => void;
}> = ({ app, onNavigate }) => {
  const lib = usePromptLibraryData();
  const [activeSample, setActiveSample] = useState<any | null>(null);

  return (
    <div className="pv-section" data-pv-anim="stagger">
      <div className="pv-section-head">
        <div>
          <h2 className="pv-page-title">Thư viện Câu Lệnh (Prompt Hub)</h2>
          <p className="pv-page-sub">Chọn mẫu prompt Audition 3D chuẩn sẵn và áp dụng trực tiếp vào Studio.</p>
        </div>
        <button type="button" className="pv-btn pv-btn-ghost" onClick={() => void lib.reload()}>
          <Icons.RefreshCw size={15} /> Làm mới
        </button>
      </div>

      <div className="pv-toolbar">
        <input
          type="search"
          className="pv-input"
          style={{ maxWidth: 320 }}
          placeholder="Tìm kiếm câu lệnh, phong cách..."
          value={lib.search}
          onChange={(e) => lib.setSearch(e.target.value)}
        />
        <div className="pv-segmented">
          <button type="button" className={lib.sortBy === 'popular' ? 'is-active' : ''} onClick={() => lib.setSortBy('popular')}>
            Dùng nhiều
          </button>
          <button type="button" className={lib.sortBy === 'newest' ? 'is-active' : ''} onClick={() => lib.setSortBy('newest')}>
            Mới nhất
          </button>
        </div>
      </div>

      <div className="pv-pill-row" style={{ marginBottom: 18 }}>
        <button
          type="button"
          className={`pv-pill ${lib.categoryId === 'all' ? 'is-active' : ''}`}
          onClick={() => lib.setCategoryId('all')}
        >
          Tất cả mẫu
        </button>
        {lib.categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`pv-pill ${lib.categoryId === c.id ? 'is-active' : ''}`}
            onClick={() => lib.setCategoryId(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {lib.loading ? (
        <div className="pv-surface pv-empty-state">Đang tải thư viện câu lệnh...</div>
      ) : (
        <div className="pv-media-grid">
          {lib.samples.map((s) => (
            <article key={s.id} className="pv-surface pv-media-card">
              <div className="pv-media-thumb" onClick={() => setActiveSample(s)}>
                {s.image_url ? <img src={s.image_url} alt={s.category} loading="lazy" /> : <div className="pv-media-placeholder">Prompt</div>}
              </div>
              <div className="pv-media-body">
                <strong>{s.category || 'Audition 3D'}</strong>
                <small>{s.total_use_count ?? 0} lượt dùng</small>
                <div className="pv-media-actions">
                  <button
                    type="button"
                    className="pv-btn pv-btn-ghost pv-btn-xs"
                    onClick={() => {
                      void navigator.clipboard.writeText(s.prompt);
                      app.notify('Đã sao chép câu lệnh!', 'success');
                    }}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="pv-btn pv-btn-primary pv-btn-xs"
                    onClick={() => {
                      void lib.trackUse(s);
                      lib.stashForGenerator(s);
                      onNavigate('image', { toolId: 'single_photo_gen' });
                    }}
                  >
                    Sử dụng
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {activeSample && (
        <div role="dialog" aria-modal="true" aria-label={activeSample.category || 'Mẫu Prompt'} className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 560 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{activeSample.category || 'Mẫu Prompt'}</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setActiveSample(null)}>
                <Icons.X size={16} />
              </button>
            </div>
            {activeSample.image_url && (
              <img src={activeSample.image_url} alt={activeSample.category} style={{ width: '100%', maxHeight: 280, objectFit: 'contain' }} />
            )}
            <p style={{ fontSize: 13, color: 'var(--pv-muted)', marginTop: 12, lineHeight: 1.55 }}>{activeSample.prompt}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button
                type="button"
                className="pv-btn pv-btn-ghost"
                onClick={() => {
                  void navigator.clipboard.writeText(activeSample.prompt);
                  app.notify('Đã sao chép!', 'success');
                }}
              >
                Sao chép Prompt
              </button>
              <button
                type="button"
                className="pv-btn pv-btn-primary"
                onClick={() => {
                  void lib.trackUse(activeSample);
                  lib.stashForGenerator(activeSample);
                  setActiveSample(null);
                  onNavigate('image', { toolId: 'single_photo_gen' });
                }}
              >
                Dùng trong Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. DANCE VIDEO ORDERS                                                      */
/* -------------------------------------------------------------------------- */
export const PreviewDanceOrdersView: React.FC<{ app: PreviewAppContextValue; onNavigate: (p: PreviewPageKey) => void }> = ({
  app,
  onNavigate,
}) => {
  const dance = useDanceOrdersData(app.isAuthenticated);
  const [search, setSearch] = useState('');
  const [selectedTpl, setSelectedTpl] = useState<DanceVideoTemplate | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [charUrls, setCharUrls] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [zalo, setZalo] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [brokenVideos, setBrokenVideos] = useState<Record<string, boolean>>({});

  const visibleTemplates = dance.templates.filter(
    (t) => t.is_active && (!search.trim() || t.title.toLowerCase().includes(search.toLowerCase())),
  );

  const handleSubmitOrder = async () => {
    if (!selectedTpl) return;
    if (!app.isAuthenticated) {
      onNavigate('login');
      return;
    }
    if (charUrls.filter(Boolean).length < selectedTpl.required_image_count) {
      app.notify(`Vui lòng tải đủ ${selectedTpl.required_image_count} ảnh nhân vật.`, 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await dance.createOrder({
        templateId: selectedTpl.id,
        characterImageUrls: charUrls,
        customerName: customerName || app.user?.username || '',
        contactZalo: zalo,
        note,
      });
      app.notify('Đặt đơn làm Video AI thành công!', 'success');
      setSelectedTpl(null);
      void dance.reload();
      void app.refreshProfile();
    } catch (err: any) {
      app.notify(err?.message || 'Không thể tạo đơn lúc này.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pv-section" data-pv-anim="stagger">
      <div className="pv-section-head">
        <div>
          <h2 className="pv-page-title">Đặt Làm Video AI (Dance Copy)</h2>
          <p className="pv-page-sub">Chọn mẫu trend TikTok • Xử lý 15–30 phút (tối đa 24h) • Hoàn 100% nếu không đạt.</p>
        </div>
        <input
          type="search"
          className="pv-input"
          style={{ maxWidth: 260 }}
          placeholder="Tìm mẫu nhảy..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="pv-media-grid">
        {visibleTemplates.map((tpl) => (
          <article key={tpl.id} className="pv-surface pv-media-card">
            <div className="pv-media-thumb">
              {tpl.preview_video_url && !brokenVideos[tpl.id] ? (
                <video
                  src={tpl.preview_video_url}
                  muted
                  loop
                  playsInline
                  autoPlay
                  onError={() => setBrokenVideos((p) => ({ ...p, [tpl.id]: true }))}
                />
              ) : (
                <div className="pv-media-placeholder">
                  <Icons.Video size={24} />
                  <span>{tpl.title}</span>
                </div>
              )}
              <span className="pv-badge pv-media-status">{tpl.price_vcoin} VC</span>
            </div>
            <div className="pv-media-body">
              <strong>{tpl.title}</strong>
              <small>Yêu cầu {tpl.required_image_count} ảnh nhân vật</small>
              <button
                type="button"
                className="pv-btn pv-btn-primary pv-btn-sm"
                onClick={() => {
                  setSelectedTpl(tpl);
                  setStep(1);
                  setCharUrls([]);
                }}
              >
                Chọn mẫu này
              </button>
            </div>
          </article>
        ))}
      </div>

      {dance.orders.length > 0 && (
        <div className="pv-surface pv-panel" style={{ marginTop: 24 }}>
          <h3 className="pv-panel-title" style={{ marginBottom: 12 }}>Đơn đặt làm của bạn</h3>
          <div className="pv-table-wrap">
            <table className="pv-table">
              <thead>
                <tr>
                  <th>Mẫu</th>
                  <th>Trạng thái</th>
                  <th>Ngày đặt</th>
                  <th>Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {dance.orders.map((o: any) => (
                  <tr key={o.id}>
                    <td>{o.template?.title || o.template_id}</td>
                    <td><span className="pv-badge">{o.status}</span></td>
                    <td>{new Date(o.created_at).toLocaleString('vi-VN')}</td>
                    <td>
                      {o.result_video_url ? (
                        <a href={o.result_video_url} target="_blank" rel="noreferrer" className="pv-btn pv-btn-primary pv-btn-xs">
                          Xem / Tải
                        </a>
                      ) : (
                        'Đang xử lý'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedTpl && (
        <div role="dialog" aria-modal="true" aria-label={`Đặt mẫu ${selectedTpl.title}`} className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 520 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{selectedTpl.title} • Bước {step}/3</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setSelectedTpl(null)}>
                <Icons.X size={16} />
              </button>
            </div>

            {step === 1 && (
              <div>
                <p style={{ color: 'var(--pv-muted)', fontSize: 14 }}>
                  Chi phí: <strong>{selectedTpl.price_vcoin} Vcoin</strong> • Yêu cầu <strong>{selectedTpl.required_image_count} ảnh nhân vật</strong> rõ mặt.
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                  <button type="button" className="pv-btn pv-btn-primary" onClick={() => setStep(2)}>
                    Tiếp tục tải ảnh
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="pv-char-grid">
                  {Array.from({ length: selectedTpl.required_image_count }).map((_, i) => (
                    <label key={i} className="pv-upload-zone pv-upload-zone-sm">
                      {charUrls[i] ? (
                        <img src={charUrls[i]} alt={`NV ${i + 1}`} className="pv-upload-preview" />
                      ) : (
                        <div className="pv-upload-empty">
                          <Icons.Upload size={18} />
                          <span>Ảnh nhân vật {i + 1}</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const url = await dance.uploadFileToR2(f, 'inputs');
                          setCharUrls((prev) => {
                            const next = [...prev];
                            next[i] = url;
                            return next;
                          });
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
                  <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setStep(1)}>Quay lại</button>
                  <button type="button" className="pv-btn pv-btn-primary" onClick={() => setStep(3)}>Tiếp tục đặt đơn</button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <input className="pv-input" placeholder="Tên liên hệ" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <input className="pv-input" placeholder="Số Zalo nhận thông báo" value={zalo} onChange={(e) => setZalo(e.target.value)} />
                <textarea className="pv-textarea" rows={3} placeholder="Ghi chú thêm cho kỹ thuật viên" value={note} onChange={(e) => setNote(e.target.value)} />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                  <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setStep(2)}>Quay lại</button>
                  <button type="button" className="pv-btn pv-btn-primary" disabled={submitting} onClick={() => void handleSubmitOrder()}>
                    {submitting ? 'Đang gửi...' : `Xác nhận đặt (${selectedTpl.price_vcoin} VC)`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. TOPUP & PAYMENT GATEWAY                                                 */
/* -------------------------------------------------------------------------- */
export const PreviewTopUpView: React.FC<{
  app: PreviewAppContextValue;
  onNavigate: (p: PreviewPageKey) => void;
}> = ({ app, onNavigate }) => {
  const { packages, promotion, giftcodes, loading, createPaymentLink } = useSortedPackages();
  const [selectedPkg, setSelectedPkg] = useState<CreditPackage | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>('');
  const [paying, setPaying] = useState(false);

  const handleCheckout = async () => {
    if (!selectedPkg) return;
    if (!app.isAuthenticated) {
      onNavigate('login');
      return;
    }
    setPaying(true);
    try {
      const res = await createPaymentLink(selectedPkg.id, selectedCode || undefined);
      if (res?.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      } else {
        app.notify('Đã tạo yêu cầu nạp Vcoin.', 'success');
        setSelectedPkg(null);
      }
    } catch (err: any) {
      app.notify(err?.message || 'Không thể khởi tạo thanh toán SePay.', 'error');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="pv-section" data-pv-anim="stagger">
      <div className="pv-section-head">
        <div>
          <h2 className="pv-page-title">Nạp Vcoin (SePay QR 24/7)</h2>
          <p className="pv-page-sub">
            {promotion?.isActive
              ? `Đang diễn ra: ${promotion.name} (+${promotion.bonusPercent}% Vcoin thưởng)`
              : 'Cộng Vcoin tự động trong vài giây qua chuyển khoản VietQR.'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="pv-surface pv-empty-state">Đang tải gói nạp Vcoin...</div>
      ) : (
        <div className="pv-pkg-grid">
          {packages.map((pkg) => (
            <div key={pkg.id} className="pv-surface pv-pkg-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="pv-badge">{pkg.isPopular ? 'HOT SALE' : 'Gói nạp'}</span>
                {pkg.bonusPercent ? <span className="pv-badge">+{pkg.bonusPercent}%</span> : null}
              </div>
              <h3 style={{ margin: '12px 0 4px', fontSize: 26 }}>{pkg.vcoin.toLocaleString('vi-VN')} Vcoin</h3>
              <p style={{ margin: '0 0 16px', color: 'var(--pv-muted)', fontSize: 15 }}>
                {pkg.price.toLocaleString('vi-VN')} ₫
              </p>
              <button
                type="button"
                className="pv-btn pv-btn-primary"
                style={{ width: '100%' }}
                onClick={() => {
                  setSelectedPkg(pkg);
                  setSelectedCode('');
                }}
              >
                Nạp ngay (QR SePay)
              </button>
            </div>
          ))}
        </div>
      )}

      {selectedPkg && (
        <div role="dialog" aria-modal="true" aria-label="Xác nhận nạp Vcoin" className="pv-modal-backdrop">
          <div className="pv-modal-box" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Thanh toán gói {selectedPkg.vcoin} Vcoin</h3>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setSelectedPkg(null)}>
                <Icons.X size={16} />
              </button>
            </div>
            <p style={{ color: 'var(--pv-muted)', fontSize: 14 }}>
              Giá gốc: <strong>{selectedPkg.price.toLocaleString('vi-VN')} ₫</strong>
            </p>
            {giftcodes.length > 0 && (
              <div style={{ margin: '12px 0' }}>
                <div className="pv-subblock-label">Áp dụng Giftcode giảm giá</div>
                <select className="pv-input" value={selectedCode} onChange={(e) => setSelectedCode(e.target.value)}>
                  <option value="">Không dùng mã giảm giá</option>
                  {giftcodes.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.code} (-{g.discountPercent || 0}%)
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pv-btn pv-btn-ghost" onClick={() => setSelectedPkg(null)}>Hủy</button>
              <button type="button" className="pv-btn pv-btn-primary" disabled={paying} onClick={() => void handleCheckout()}>
                {paying ? 'Đang chuyển cổng SePay...' : 'Thanh toán SePay'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. PROFILE & SETTINGS                                                      */
/* -------------------------------------------------------------------------- */
export const PreviewProfileView: React.FC<{
  app: PreviewAppContextValue;
  onNavigate: (p: PreviewPageKey) => void;
}> = ({ app, onNavigate }) => {
  const [tab, setTab] = useState<'profile' | 'security' | 'giftcode'>('profile');
  const [displayName, setDisplayName] = useState(app.user?.username || '');
  const [avatarUrl, setAvatarUrl] = useState(app.user?.avatar || '');
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [code, setCode] = useState('');

  useEffect(() => {
    setDisplayName(app.user?.username || '');
    setAvatarUrl(app.user?.avatar || '');
  }, [app.user]);

  if (!app.isAuthenticated) {
    return (
      <div className="pv-surface pv-empty-state">
        <h3>Bạn chưa đăng nhập</h3>
        <button type="button" className="pv-btn pv-btn-primary" onClick={() => onNavigate('login')}>Đăng nhập</button>
      </div>
    );
  }

  return (
    <div className="pv-section" data-pv-anim="stagger">
      <div className="pv-surface pv-panel" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0 }}>{app.user?.username || app.user?.email}</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--pv-muted)', fontSize: 13 }}>
              {app.user?.email} • Số dư: <strong>{(app.user?.vcoin_balance ?? 0).toLocaleString('vi-VN')} Vcoin</strong>
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {app.userRole === 'admin' && (
              <button type="button" className="pv-btn pv-btn-primary" onClick={() => onNavigate('admin')}>
                Trung tâm Quản trị Admin
              </button>
            )}
            <button type="button" className="pv-btn pv-btn-ghost" onClick={() => void app.logout()}>
              Đăng xuất
            </button>
          </div>
        </div>
      </div>

      <div className="pv-segmented" style={{ marginBottom: 16 }}>
        <button type="button" className={tab === 'profile' ? 'is-active' : ''} onClick={() => setTab('profile')}>Hồ sơ</button>
        <button type="button" className={tab === 'security' ? 'is-active' : ''} onClick={() => setTab('security')}>Bảo mật</button>
        <button type="button" className={tab === 'giftcode' ? 'is-active' : ''} onClick={() => setTab('giftcode')}>Giftcode</button>
      </div>

      <div className="pv-surface pv-panel" style={{ maxWidth: 560 }}>
        {tab === 'profile' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="pv-subblock-label">Tên hiển thị</label>
            <input className="pv-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <label className="pv-subblock-label">Avatar URL</label>
            <input className="pv-input" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} />
            <button
              type="button"
              className="pv-btn pv-btn-primary"
              onClick={async () => {
                if (!app.user) return;
                await updateMyProfile({ ...app.user, username: displayName, avatar: avatarUrl });
                await app.refreshProfile();
                app.notify('Đã cập nhật hồ sơ!', 'success');
              }}
            >
              Lưu thay đổi
            </button>
          </div>
        )}

        {tab === 'security' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="password" className="pv-input" placeholder="Mật khẩu hiện tại" value={oldPass} onChange={(e) => setOldPass(e.target.value)} />
            <input type="password" className="pv-input" placeholder="Mật khẩu mới" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
            <button
              type="button"
              className="pv-btn pv-btn-primary"
              onClick={async () => {
                await updatePasswordWithVerification(app.user?.email || '', oldPass, newPass);
                setOldPass('');
                setNewPass('');
                app.notify('Đã đổi mật khẩu thành công!', 'success');
              }}
            >
              Cập nhật mật khẩu
            </button>
          </div>
        )}

        {tab === 'giftcode' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input className="pv-input" placeholder="Nhập mã Giftcode..." value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button
              type="button"
              className="pv-btn pv-btn-primary"
              onClick={async () => {
                const res = await redeemGiftcode(code.trim());
                if (res.success) {
                  app.notify(res.message || 'Đổi Giftcode thành công!', 'success');
                  setCode('');
                  void app.refreshProfile();
                } else {
                  app.notify(res.message || 'Mã không hợp lệ.', 'error');
                }
              }}
            >
              Nhận thưởng Giftcode
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
        <button type="button" className="pv-btn pv-btn-ghost" onClick={() => onNavigate('guide')}>Hướng dẫn sử dụng</button>
        <button type="button" className="pv-btn pv-btn-ghost" onClick={() => onNavigate('support')}>Hỗ trợ khách hàng</button>
        <button type="button" className="pv-btn pv-btn-ghost" onClick={() => onNavigate('about')}>Về Audition AI</button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. INFO PAGES (GUIDE / ABOUT / SUPPORT / PAYMENT GATEWAY)                  */
/* -------------------------------------------------------------------------- */
export const PreviewInfoView: React.FC<{ page: PreviewPageKey; onNavigate: (p: PreviewPageKey) => void }> = ({
  page,
  onNavigate,
}) => {
  if (page === 'payment_gateway') {
    return (
      <div className="pv-surface pv-panel">
        <h2 className="pv-page-title">Cổng Thanh Toán SePay</h2>
        <p className="pv-page-sub">Vui lòng chọn gói nạp Vcoin để hệ thống tạo mã QR chuyển khoản tự động.</p>
        <button type="button" className="pv-btn pv-btn-primary" onClick={() => onNavigate('topup')}>
          Quay lại trang Nạp Vcoin
        </button>
      </div>
    );
  }

  return (
    <div className="pv-surface pv-panel" data-pv-anim="stagger">
      <h2 className="pv-page-title">
        {page === 'guide' ? 'Hướng dẫn sử dụng Audition AI' : page === 'support' ? 'Trung tâm Hỗ trợ' : `Giới thiệu ${APP_CONFIG.app.name}`}
      </h2>
      <p className="pv-page-sub" style={{ lineHeight: 1.7 }}>
        {page === 'guide'
          ? 'Bước 1: Chọn công cụ Tạo Ảnh Đơn, Nhóm (2–8 nhân vật) hoặc Tạo Video AI. Bước 2: Tải ảnh nhân vật rõ nét (hỗ trợ Tách nền & Làm nét trực tiếp). Bước 3: Chọn câu lệnh mẫu hoặc nhập Prompt tùy chỉnh và bấm Render.'
          : page === 'support'
            ? 'Email hỗ trợ: support@auditionai.io.vn • Hotline / Zalo kỹ thuật: 0824.280.497 (Phản hồi 24/7).'
            : `${APP_CONFIG.app.name} là nền tảng sáng tạo Ảnh 3D, Video AI và Motion Control chuyên biệt cho cộng đồng Thành Phố Vũ Hội.`}
      </p>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. ADMIN CONTROL CENTER (FULL 13-TAB DESKTOP + MOBILE V2)                  */
/* -------------------------------------------------------------------------- */
export const PreviewAdminView: React.FC<{ app: PreviewAppContextValue; onNavigate: (p: PreviewPageKey) => void }> = ({
  app,
  onNavigate,
}) => {
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 767 : false));

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 767);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (app.userRole !== 'admin') {
    return (
      <div className="pv-surface pv-empty-state">
        <h3>Truy cập bị từ chối</h3>
        <p>Khu vực này chỉ dành cho Quản trị viên hệ thống.</p>
        <button type="button" className="pv-btn pv-btn-primary" onClick={() => onNavigate('home')}>Quay lại Trang chủ</button>
      </div>
    );
  }

  return (
    <div className="pv-admin-host">
      <Suspense fallback={<div className="pv-surface pv-empty-state">Đang tải Trung tâm Quản trị...</div>}>
        {isMobile ? <MobileAdminV2 /> : <DesktopAdmin isAdmin lang="vi" />}
      </Suspense>
    </div>
  );
};
