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

      <div className="tst-studio-layout">
        {/* Left Order Configuration Panel (exact ImageStudio 1:1) */}
        <aside className={`tst-config-aside ${mobileTab === 'order' ? 'flex' : 'hidden lg:flex'} flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2]`}>
          <div className="p-4 lg:p-6 flex flex-col gap-4 overflow-y-auto flex-1 relative">
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[38px] bottom-0 w-px bg-[#b8c6d2]" />

            <div className="flex-1 flex flex-col justify-between gap-4 min-h-0">
              {/* Step 1: Mẫu đã chọn */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    1
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Mẫu video đã chọn</span>
                </div>
                <div className="p-3 rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] text-xs">
                  {selected ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#263043] truncate">{selected.title}</span>
                      <span className="pv-mono font-bold text-[#076f77] shrink-0">
                        {Number((selected as any).price_vnd ?? (selected as any).price ?? (selected as any).vcoin_price ?? 0).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                  ) : (
                    <span className="text-[#8a98a9]">Chọn 1 mẫu video ở danh sách bên phải</span>
                  )}
                </div>
              </div>

              {/* Step 2: Ảnh nhân vật */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    2
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Ảnh nhân vật Audition</span>
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full min-h-[80px] py-3 px-4 rounded-lg bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between text-xs font-medium text-[#4e687b]"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#dce4ec] flex items-center justify-center text-[#4e687b]">
                      <PvIcon name="image" previewId="preview10" size={18} />
                    </span>
                    <span className="text-[13px] text-[#263043]">
                      {charImage ? '✓ Đã tải ảnh nhân vật' : 'Tải ảnh nhân vật rõ nét'}
                    </span>
                  </span>
                  <span className="text-xl font-light">+</span>
                </button>
                {charImage && <img src={charImage} alt="Nhân vật" className="w-full h-28 object-cover rounded-lg border border-[#cfd9e2]" />}
              </div>

              {/* Step 3: Thông tin liên hệ */}
              <div className="relative flex-1 flex flex-col gap-2 min-h-[140px]">
                <div className="flex items-center shrink-0">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Zalo / SĐT nhận video &amp; Ghi chú</span>
                </div>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Số Zalo / Điện thoại..."
                  className="w-full h-[40px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-3.5 text-sm text-[#263043] outline-none shrink-0"
                />
                <textarea
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  rows={3}
                  placeholder="Yêu cầu thêm (nhạc nền, hiệu ứng...)..."
                  className="w-full flex-1 min-h-[96px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] p-3 text-sm text-[#263043] outline-none resize-none"
                />
              </div>
            </div>
          </div>

          <div className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9]">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <PvIcon name="film" previewId="preview10" size={18} />
              <span>{submitting ? 'Đang gửi đơn...' : 'Đặt Làm Video Ngay →'}</span>
            </button>
          </div>
        </aside>

        {/* Right Video Templates Showcase Grid */}
        <section className={`${mobileTab === 'templates' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 flex-col p-4 lg:p-6 gap-4 bg-[#e5ebf1] overflow-y-auto`}>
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
