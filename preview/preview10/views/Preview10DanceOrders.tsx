import React, { useEffect, useRef, useState } from 'react';
import { createDanceVideoOrder, getDanceVideoTemplates } from '../../../services/danceVideoService';
import { uploadFileToR2 } from '../../../services/storageService';
import { DanceVideoTemplate } from '../../../types';
import { useNotification } from '../../../components/NotificationSystem';
import { PvIcon } from '../../shared/PreviewIcons';

export const Preview10DanceOrders: React.FC = () => {
  const { notify } = useNotification();
  const [templates, setTemplates] = useState<DanceVideoTemplate[]>([]);
  const [selected, setSelected] = useState<DanceVideoTemplate | null>(null);
  const [charImage, setCharImage] = useState<string | null>(null);
  const [contactPhone, setContactPhone] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mobileTab, setMobileTab] = useState<'order' | 'templates'>('templates');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void getDanceVideoTemplates()
      .then((rows) => {
        setTemplates(rows);
        if (rows[0]) setSelected(rows[0]);
      })
      .catch(() => setTemplates([]));
  }, []);

  const handleSubmit = async () => {
    if (!selected) {
      notify('Vui lòng chọn 1 mẫu video vũ đạo.', 'warning');
      return;
    }
    if (!charImage) {
      notify('Vui lòng tải ảnh nhân vật Audition của bạn.', 'warning');
      return;
    }
    if (!contactPhone.trim()) {
      notify('Vui lòng nhập SĐT / Zalo để nhận video.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const uploaded = await uploadFileToR2(charImage, `pv10-dance-order-${Date.now()}.png`);
      await createDanceVideoOrder({
        templateId: selected.id,
        characterImageUrls: [uploaded],
        contactZalo: contactPhone.trim(),
        note: contactNote.trim(),
      });
      notify('Đã gửi đơn đặt làm video thành công!', 'success');
      setCharImage(null);
      setContactNote('');
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi đơn đặt làm video.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = () => setCharImage(String(r.result || ''));
          r.readAsDataURL(f);
        }}
      />

      {/* Mobile Sub-tabs */}
      <div className="lg:hidden bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 py-2 flex gap-4">
        <button
          type="button"
          onClick={() => setMobileTab('templates')}
          className={`pb-1.5 text-xs font-bold border-b-2 ${
            mobileTab === 'templates' ? 'border-[#0ea5ad] text-[var(--pv-text)]' : 'border-transparent text-[var(--pv-muted)]'
          }`}
        >
          Chọn mẫu video
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('order')}
          className={`pb-1.5 text-xs font-bold border-b-2 ${
            mobileTab === 'order' ? 'border-[#0ea5ad] text-[var(--pv-text)]' : 'border-transparent text-[var(--pv-muted)]'
          }`}
        >
          Đặt đơn ({selected ? '1' : '0'})
        </button>
      </div>

      <div className="w-full flex-1 flex flex-col lg:flex-row">
        {/* Left Order Configuration Panel (matching tramsangtao.com timeline steps) */}
        <aside className={`${mobileTab === 'order' ? 'flex' : 'hidden lg:flex'} w-full lg:w-[430px] shrink-0 flex-col justify-between bg-[var(--pv-panel)] border-r border-[var(--pv-border)]`}>
          <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1">
            <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-[1.5px] before:bg-[var(--pv-accent)]/45">
              {/* Step 1: Mẫu đã chọn */}
              <div className="relative space-y-2">
                <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                  1
                </span>
                <span className="text-xs font-extrabold text-[var(--pv-text)] block">Mẫu video đã chọn</span>
                <div className="p-3 rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs">
                  {selected ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--pv-text)] truncate">{selected.title}</span>
                      <span className="pv-mono font-extrabold text-[var(--pv-accent-deep)] shrink-0">
                        {Number((selected as any).price_vnd ?? (selected as any).price ?? (selected as any).vcoin_price ?? 0).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                  ) : (
                    <span className="text-[var(--pv-muted)]">Chọn 1 mẫu video ở danh sách bên phải</span>
                  )}
                </div>
              </div>

              {/* Step 2: Ảnh nhân vật */}
              <div className="relative space-y-2">
                <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                  2
                </span>
                <span className="text-xs font-extrabold text-[var(--pv-text)] block">Ảnh nhân vật Audition</span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full py-3 px-4 rounded-2xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] flex items-center justify-between text-xs font-semibold text-[var(--pv-muted)]"
                >
                  <span className="flex items-center gap-2">
                    <PvIcon name="image" previewId="preview10" size={16} className="text-[var(--pv-accent-deep)]" />
                    {charImage ? '✓ Đã tải ảnh nhân vật' : 'Tải ảnh nhân vật rõ nét'}
                  </span>
                  <span>+</span>
                </button>
                {charImage && <img src={charImage} alt="Nhân vật" className="w-full h-28 object-cover rounded-xl border border-[var(--pv-border)]" />}
              </div>

              {/* Step 3: Thông tin liên hệ */}
              <div className="relative space-y-2">
                <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                  3
                </span>
                <span className="text-xs font-extrabold text-[var(--pv-text)] block">Zalo / SĐT nhận video &amp; Ghi chú</span>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Số Zalo / Điện thoại..."
                  className="w-full rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] px-3.5 py-2.5 text-xs text-[var(--pv-text)] outline-none"
                />
                <textarea
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  rows={2}
                  placeholder="Yêu cầu thêm (nhạc nền, hiệu ứng...)..."
                  className="w-full rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] p-3 text-xs text-[var(--pv-text)] outline-none resize-none"
                />
              </div>
            </div>
          </div>

          <div className="sticky bottom-[61px] lg:static z-20 p-4 border-t border-[var(--pv-border)] bg-[var(--pv-panel)]">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="tst-btn-cyan w-full py-3.5 text-sm disabled:opacity-60"
            >
              {submitting ? 'Đang gửi đơn...' : 'Đặt Làm Video Ngay →'}
            </button>
          </div>
        </aside>

        {/* Right Video Templates Showcase Grid */}
        <section className={`${mobileTab === 'templates' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 flex-col p-4 sm:p-6 space-y-4`}>
          <div className="flex items-center justify-between">
            <h2 className="pv-display text-lg font-extrabold text-[var(--pv-text)]">
              Kho mẫu Video Dance AI ({templates.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {templates.map((tpl) => {
              const active = selected?.id === tpl.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => {
                    setSelected(tpl);
                    setMobileTab('order');
                  }}
                  className={`tst-card rounded-2xl overflow-hidden cursor-pointer transition-all ${
                    active ? 'border-2 border-[var(--pv-accent)]' : 'hover:border-[var(--pv-accent)]/60'
                  }`}
                >
                  <video
                    src={tpl.preview_video_url}
                    controls
                    muted
                    playsInline
                    className="w-full aspect-video object-cover bg-black"
                  />
                  <div className="p-4 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="pv-display text-sm font-extrabold text-[var(--pv-text)] truncate">{tpl.title}</div>
                      <div className="text-[11px] text-[var(--pv-muted)]">{tpl.category || 'Dance AI'}</div>
                    </div>
                    <span className="pv-mono text-xs font-extrabold text-[var(--pv-accent-deep)] shrink-0">
                      {Number((tpl as any).price_vnd ?? (tpl as any).price ?? (tpl as any).vcoin_price ?? 0).toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
