import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createDanceVideoOrder, getDanceVideoTemplates } from '../../services/danceVideoService';
import { uploadFileToR2 } from '../../services/storageService';
import { supabase } from '../../services/supabaseClient';
import { DanceVideoJob, DanceVideoTemplate } from '../../types';
import { useNotification } from '../../components/NotificationSystem';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import {
  handleVideoThumbnailLoaded,
  withVideoThumbnailFragment,
} from '../components/StudioWidgets';
import {
  DANCE_ORDERS_OPEN_RESULTS_EVENT,
  DANCE_ORDERS_OPEN_RESULTS_KEY,
} from '../components/DanceOrderCompletedNotifier';

const QUICK_NOTE_TAGS = [
  'Giữ nhạc gốc của mẫu',
  'Thêm hiệu ứng ánh sáng sân khấu',
  'Khung dọc 9:16 đăng TikTok',
  'Giữ nguyên trang phục & phụ kiện',
];

const getTemplatePriceVcoin = (tpl: DanceVideoTemplate | null | undefined): number => {
  if (!tpl) return 0;
  return Number(
    tpl.price_vcoin ??
      (tpl as any).vcoin_price ??
      (tpl as any).price ??
      (tpl as any).price_vnd ??
      0
  );
};

const ORDER_STEPS: Array<{ key: string; label: string }> = [
  { key: 'pending', label: 'Chờ duyệt' },
  { key: 'accepted', label: 'Đã nhận' },
  { key: 'processing', label: 'Đang dựng' },
  { key: 'completed', label: 'Hoàn thành' },
];

export const Preview10DanceOrders: React.FC = () => {
  const { notify } = useNotification();
  const [templates, setTemplates] = useState<DanceVideoTemplate[]>([]);
  const [myOrders, setMyOrders] = useState<DanceVideoJob[]>([]);
  const [selected, setSelected] = useState<DanceVideoTemplate | null>(null);
  const [charImages, setCharImages] = useState<string[]>([]);
  const [contactPhone, setContactPhone] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [mobileTab, setMobileTab] = useState<'order' | 'templates' | 'orders'>('templates');
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'orders'>('templates');
  const myOrdersRef = useRef<HTMLDivElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const activeSlotRef = useRef<number | null>(null);

  const requiredImageCount = Math.max(1, Number(selected?.required_image_count || 1));

  const loadMyOrders = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData?.session?.user?.id;
      if (!uid) return;
      const { data } = await supabase
        .from('dance_video_jobs')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(50);
      if (data) setMyOrders(data as DanceVideoJob[]);
    } catch {
      // ignore order fetch failure
    }
  }, []);

  useEffect(() => {
    setLoadingTemplates(true);
    void getDanceVideoTemplates()
      .then((rows) => {
        setTemplates(rows);
        if (rows[0]) setSelected(rows[0]);
      })
      .catch(() => setTemplates([]))
      .finally(() => setLoadingTemplates(false));
    void loadMyOrders();
  }, [loadMyOrders]);

  // Auto-open "Đơn của tôi" results tab when user clicks the persistent completed-order notification
  useEffect(() => {
    const openOrdersTabIfFlagged = () => {
      try {
        if (window.sessionStorage.getItem(DANCE_ORDERS_OPEN_RESULTS_KEY) !== '1') return;
        window.sessionStorage.removeItem(DANCE_ORDERS_OPEN_RESULTS_KEY);
      } catch {
        return;
      }
      setWorkspaceTab('orders');
      setMobileTab('orders');
      void loadMyOrders();
      window.setTimeout(() => {
        myOrdersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    };

    openOrdersTabIfFlagged();
    window.addEventListener(DANCE_ORDERS_OPEN_RESULTS_EVENT, openOrdersTabIfFlagged);
    return () => window.removeEventListener(DANCE_ORDERS_OPEN_RESULTS_EVENT, openOrdersTabIfFlagged);
  }, [loadMyOrders]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    templates.forEach((t) => {
      if (t.category?.trim()) set.add(t.category.trim());
    });
    return ['all', ...Array.from(set)];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (categoryFilter !== 'all' && (tpl.category || '').trim() !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (tpl.title || '').toLowerCase().includes(q) ||
        (tpl.description || '').toLowerCase().includes(q) ||
        (tpl.category || '').toLowerCase().includes(q)
      );
    });
  }, [templates, categoryFilter, searchQuery]);

  useEffect(() => {
    setCharImages((prev) => (prev.length > requiredImageCount ? prev.slice(0, requiredImageCount) : prev));
  }, [requiredImageCount]);

  const handleSelectFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const targetSlot = activeSlotRef.current;
    activeSlotRef.current = null;

    if (targetSlot !== null && files.length === 1) {
      const file = files[0];
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        if (!result) return;
        setCharImages((prev) => {
          const next = [...prev];
          while (next.length <= targetSlot) next.push('');
          next[targetSlot] = result;
          return next.slice(0, requiredImageCount);
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    const chosen = Array.from(files).slice(0, requiredImageCount);
    chosen.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        if (!result) return;
        setCharImages((prev) => {
          const emptyIdx = prev.findIndex((item) => !item);
          if (emptyIdx >= 0) {
            const next = [...prev];
            next[emptyIdx] = result;
            return next;
          }
          if (prev.length >= requiredImageCount) {
            return [...prev.slice(0, requiredImageCount - 1), result];
          }
          return [...prev, result];
        });
      };
      reader.readAsDataURL(file);
    });
  };

  const appendQuickTag = (tag: string) => {
    setContactNote((prev) => {
      const trimmed = prev.trim();
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      return trimmed ? `${trimmed}, ${tag}` : tag;
    });
  };

  const handleSubmit = async () => {
    if (!selected) {
      notify('Vui lòng chọn 1 mẫu video vũ đạo.', 'warning');
      return;
    }
    const filledImages = charImages.filter(Boolean);
    if (filledImages.length < requiredImageCount) {
      notify(
        requiredImageCount > 1
          ? `Mẫu này cần đủ ${requiredImageCount} ảnh nhân vật Audition.`
          : 'Vui lòng tải ảnh nhân vật Audition của bạn.',
        'warning'
      );
      return;
    }
    if (!contactPhone.trim()) {
      notify('Vui lòng nhập SĐT / Zalo để nhận video.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedUrls: string[] = [];
      for (const img of filledImages.slice(0, requiredImageCount)) {
        const uploaded = await uploadFileToR2(img, 'dance-orders');
        if (!uploaded || uploaded.startsWith('data:')) {
          throw new Error('Không thể tải ảnh nhân vật lên Cloudflare R2. Vui lòng thử lại.');
        }
        uploadedUrls.push(uploaded);
      }

      await createDanceVideoOrder({
        templateId: selected.id,
        characterImageUrls: uploadedUrls,
        contactZalo: contactPhone.trim(),
        note: contactNote.trim(),
      });
      notify('Đã gửi đơn đặt làm video thành công!', 'success');
      setCharImages([]);
      setContactNote('');
      await loadMyOrders();
      setWorkspaceTab('orders');
      setMobileTab('orders');
      window.setTimeout(() => myOrdersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi đơn đặt làm video.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPrice = getTemplatePriceVcoin(selected);

  return (
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple={requiredImageCount > 1}
        className="hidden"
        onChange={(e) => {
          handleSelectFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Mobile Sub-tabs */}
      <div className="lg:hidden bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 py-2 flex items-center justify-between gap-4">
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => setMobileTab('templates')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileTab === 'templates'
                ? 'border-[#0ea5ad] text-[var(--pv-text)]'
                : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Kho mẫu ({templates.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('order')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileTab === 'order'
                ? 'border-[#0ea5ad] text-[var(--pv-text)]'
                : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Cấu hình đơn ({selected ? '1' : '0'})
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setMobileTab('orders');
            void loadMyOrders();
          }}
          className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition-colors ${
            mobileTab === 'orders'
              ? 'tst-btn-teal shadow-sm'
              : 'text-[#0891b2] bg-[var(--pv-accent-soft)]'
          }`}
        >
          Đơn của tôi ({myOrders.length})
        </button>
      </div>

      <div className="tst-studio-layout">
        {/* Left Order Configuration Panel */}
        <aside
          className={`tst-config-aside ${
            mobileTab === 'order' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2]`}
        >
          <div className="p-4 lg:p-5 flex flex-col gap-4 overflow-y-auto flex-1 relative">
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[38px] bottom-0 w-px bg-[#b8c6d2]" />

            {/* Step 1: Mẫu video đã chọn */}
            <div className="relative space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    1
                  </span>
                  <span className="text-sm font-semibold text-[#4e687b]">Mẫu video đã chọn</span>
                </div>
                {selected && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[#076f77] text-[10.5px] font-bold">
                    {selected.category || 'Dance AI'}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-[#fcfdfe] border border-[#b8c6d2] space-y-2.5">
                {selected ? (
                  <>
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-1">
                        <div className="text-[13.5px] font-extrabold text-[#263043] leading-snug">
                          {selected.title}
                        </div>
                        {selected.description && (
                          <p className="text-[11.5px] text-[#4e687b] line-clamp-2 leading-relaxed">
                            {selected.description}
                          </p>
                        )}
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#0ea5ad]/15 border border-[#0ea5ad]/35 pv-mono text-xs font-extrabold text-[#076f77] shrink-0">
                        {selectedPrice > 0 ? `${selectedPrice.toLocaleString('vi-VN')} VC` : 'Miễn phí'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#e2e8f0] text-[11px] text-[#4e687b]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--pv-panel,#f1f5f9)] font-semibold">
                        <PvIcon name="user" previewId="preview10" size={11} />
                        <span>Cần {requiredImageCount} ảnh nhân vật</span>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--pv-panel,#f1f5f9)] font-semibold">
                        <PvIcon name="clock" previewId="preview10" size={11} />
                        <span>Xử lý 15–30 phút</span>
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="py-3 text-center text-xs text-[#8a98a9]">
                    Chọn 1 mẫu video ở danh sách bên phải để xem chi tiết &amp; đặt đơn
                  </div>
                )}
              </div>
            </div>

            {/* Step 2: Ảnh nhân vật Audition */}
            <div className="relative space-y-2 shrink-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    2
                  </span>
                  <span className="text-sm font-semibold text-[#4e687b]">Ảnh nhân vật Audition</span>
                </div>
                <span className="text-[11px] font-bold pv-mono text-[#076f77]">
                  {charImages.filter(Boolean).length}/{requiredImageCount} ảnh
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-start gap-2.5">
                  {Array.from({ length: requiredImageCount }).map((_, idx) => {
                    const img = charImages[idx];
                    return (
                      <div key={idx} className="flex flex-col items-center gap-1 w-[84px]">
                        <div
                          className={`relative w-[84px] h-[84px] rounded-2xl overflow-hidden transition flex items-center justify-center ${
                            img
                              ? 'border border-[#0ea5ad] bg-[#fcfdfe]'
                              : 'border border-dashed border-[#b8c6d2] hover:border-[#076f77] bg-[#fcfdfe]'
                          }`}
                        >
                          {img ? (
                            <>
                              <img src={img} alt={`Nhân vật ${idx + 1}`} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => {
                                  activeSlotRef.current = idx;
                                  fileRef.current?.click();
                                }}
                                className="absolute inset-0 bg-black/0 hover:bg-black/25 transition-colors cursor-pointer"
                                title={`Đổi ảnh nhân vật ${idx + 1}`}
                              />
                              <span
                                style={{ color: '#ffffff' }}
                                className="pointer-events-none absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9.5px] font-bold"
                              >
                                NV {idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setCharImages((prev) => {
                                    const next = [...prev];
                                    next[idx] = '';
                                    return next.some(Boolean) ? next : [];
                                  })
                                }
                                style={{ color: '#ffffff' }}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 flex items-center justify-center opacity-90 hover:opacity-100 cursor-pointer"
                                aria-label={`Xóa ảnh ${idx + 1}`}
                              >
                                <PvIcon name="close" previewId="preview10" size={10} />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                activeSlotRef.current = idx;
                                fileRef.current?.click();
                              }}
                              className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#4e687b] cursor-pointer"
                            >
                              <span className="w-8 h-8 rounded-full bg-[#f1f5f9] flex items-center justify-center text-[#4e687b]">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                                  <path d="m14 19.5 3-3 3 3" />
                                  <path d="M17 22v-5.5" />
                                  <circle cx="9" cy="9" r="2" />
                                </svg>
                              </span>
                            </button>
                          )}
                        </div>
                        <span className="text-[10.5px] font-semibold text-[#64748b]">NV {idx + 1}</span>
                      </div>
                    );
                  })}
                </div>
                {requiredImageCount > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      activeSlotRef.current = null;
                      fileRef.current?.click();
                    }}
                    className="w-full h-8 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2] hover:border-[#0891b2] text-[11px] font-bold text-[#076f77] cursor-pointer"
                  >
                    + Chọn nhanh cùng lúc tối đa {requiredImageCount} ảnh
                  </button>
                )}
                <p className="text-[11px] text-[#8a98a9]">
                  Ảnh rõ mặt, đủ sáng, thấy rõ trang phục Audition.
                </p>
              </div>
            </div>

            {/* Step 3: Zalo / SĐT nhận video & Ghi chú */}
            <div className="relative flex-1 flex flex-col gap-2 min-h-[160px]">
              <div className="flex items-center justify-between shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-semibold text-[#4e687b]">Zalo / SĐT &amp; Yêu cầu thêm</span>
                </div>
                <span className="text-[11px] text-[#8a98a9]">Bắt buộc SĐT</span>
              </div>

              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Nhập số Zalo / Điện thoại để nhận video..."
                className="w-full h-[40px] rounded-xl bg-[#fcfdfe] border border-[#b8c6d2] focus:border-[#0891b2] px-3.5 text-sm text-[#263043] placeholder:text-[#8a98a9] outline-none shrink-0"
              />

              <div className="flex flex-wrap gap-1.5 shrink-0">
                {QUICK_NOTE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => appendQuickTag(tag)}
                    className="px-2 py-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] hover:border-[#0891b2] text-[10.5px] font-medium text-[#4e687b] transition-colors cursor-pointer"
                  >
                    + {tag}
                  </button>
                ))}
              </div>

              <textarea
                value={contactNote}
                onChange={(e) => setContactNote(e.target.value)}
                rows={3}
                placeholder="Ghi chú thêm cho kỹ thuật viên (nhạc nền, hiệu ứng, khung hình, màu sắc...)..."
                className="w-full flex-1 min-h-[88px] rounded-2xl bg-[#fcfdfe] border border-[#b8c6d2] focus:border-[#0891b2] p-3 text-sm text-[#263043] placeholder:text-[#8a98a9] outline-none resize-none"
              />
            </div>
          </div>

          <div className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9] space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#4e687b] px-1">
              <span>Thời gian bàn giao: <strong className="text-[#263043]">15–30 phút</strong> (tối đa 24h)</span>
              <span className="font-bold text-[#076f77] pv-mono">
                {selectedPrice > 0 ? `${selectedPrice.toLocaleString('vi-VN')} Vcoin` : 'Miễn phí'}
              </span>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              <PvIcon name="film" previewId="preview10" size={18} />
              <span>{submitting ? 'Đang gửi đơn...' : 'Đặt Làm Video Ngay'}</span>
              {!submitting && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                  {selectedPrice > 0 ? `${selectedPrice.toLocaleString('vi-VN')} Vcoin` : 'Miễn phí'}
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* Right Video Templates Showcase Grid & My Orders */}
        <section
          className={`${
            mobileTab === 'templates' || mobileTab === 'orders' ? 'flex' : 'hidden lg:flex'
          } flex-1 min-w-0 flex-col p-4 lg:p-6 gap-4 bg-[#e5ebf1] overflow-y-auto`}
        >
          {/* Desktop Workspace Tab Switcher (Kho mẫu video | Đơn của tôi) */}
          <div className="hidden lg:flex items-center justify-between gap-3">
            <div className="inline-flex p-0.5 gap-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setWorkspaceTab('templates');
                  setMobileTab('templates');
                }}
                className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'templates'
                    ? 'tst-selected-soft'
                    : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                }`}
              >
                {workspaceTab === 'templates' && <span className="tst-active-dot" />}
                <span>Kho mẫu video ({templates.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceTab('orders');
                  setMobileTab('orders');
                }}
                className={`px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  workspaceTab === 'orders'
                    ? 'tst-selected-soft'
                    : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                }`}
              >
                {workspaceTab === 'orders' && <span className="tst-active-dot" />}
                <span>Đơn của tôi</span>
                <span className="px-1.5 py-0.5 rounded-full bg-[#0ea5ad]/15 text-[#076f77] text-[11px] font-extrabold pv-mono leading-none">
                  {myOrders.length}
                </span>
              </button>
            </div>
          </div>

          <div className={`${mobileTab === 'templates' ? 'flex' : 'hidden'} ${workspaceTab === 'templates' ? 'lg:flex' : 'lg:hidden'} flex-col gap-4`}>
          {/* Compact Process & Guarantee Overview Banner */}
          <div className="rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[#076f77] text-[10.5px] font-extrabold uppercase tracking-wider">
                <PvIcon name="sparkles" previewId="preview10" size={11} />
                <span>Dịch vụ dựng Video Dance Audition chuyên nghiệp</span>
              </div>
              <h2 className="pv-display text-base sm:text-lg font-extrabold text-[#263043]">
                Chọn mẫu vũ đạo chuẩn Trend — Giữ đúng tạo hình nhân vật của bạn
              </h2>
              <p className="text-xs text-[#4e687b]">
                Kỹ thuật viên xử lý chuyển động mượt mà, đồng bộ nhạc và gửi file chất lượng cao qua Zalo &amp; mục Đơn của tôi.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 shrink-0">
              <div className="px-3 py-2 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2] text-center">
                <div className="text-xs font-extrabold text-[#076f77] pv-mono">15–30p</div>
                <div className="text-[10.5px] text-[#4e687b] font-medium">Xử lý nhanh</div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2] text-center">
                <div className="text-xs font-extrabold text-[#076f77] pv-mono">1080p+</div>
                <div className="text-[10.5px] text-[#4e687b] font-medium">Full HD nét căng</div>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2] text-center">
                <div className="text-xs font-extrabold text-[#076f77] pv-mono">24/7</div>
                <div className="text-[10.5px] text-[#4e687b] font-medium">Hỗ trợ Zalo</div>
              </div>
            </div>
          </div>

          {/* Toolbar: Category Filters + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {categories.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                        categoryFilter === cat
                          ? 'tst-btn-teal border-transparent'
                          : 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b] hover:border-[#0891b2]'
                      }`}
                    >
                      {cat === 'all' ? 'Tất cả' : cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative w-full sm:w-56">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm mẫu vũ đạo..."
                  className="w-full h-9 pl-8 pr-3 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] focus:border-[#0891b2] text-xs text-[#263043] placeholder:text-[#8a98a9] outline-none"
                />
                <svg
                  viewBox="0 0 24 24"
                  width="13"
                  height="13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8a98a9]"
                >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </div>
          </div>

          {loadingTemplates ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="tst-card rounded-2xl overflow-hidden animate-pulse">
                    <div className="h-36 sm:h-40 bg-[var(--pv-sunken)]" />
                    <div className="p-3 space-y-2">
                      <div className="h-4 w-2/3 rounded bg-[var(--pv-sunken)]" />
                      <div className="h-3 w-1/2 rounded bg-[var(--pv-sunken)]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2] p-10 text-center space-y-2">
                <div className="text-sm font-bold text-[#263043]">Không tìm thấy mẫu video phù hợp</div>
                <p className="text-xs text-[#4e687b]">Thử xóa bộ lọc hoặc từ khóa tìm kiếm để xem toàn bộ kho mẫu.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
                {filteredTemplates.map((tpl) => {
                  const active = selected?.id === tpl.id;
                  const price = getTemplatePriceVcoin(tpl);
                  const reqCount = Math.max(1, Number(tpl.required_image_count || 1));
                  const createdMs = tpl.created_at ? new Date(tpl.created_at).getTime() : 0;
                  const isNew = Boolean(createdMs && Date.now() - createdMs <= 7 * 24 * 60 * 60 * 1000);
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => {
                        setSelected(tpl);
                        setMobileTab('order');
                      }}
                      className={`tst-card rounded-2xl overflow-hidden cursor-pointer transition-all flex flex-col justify-between ${
                        active
                          ? 'ring-2 ring-[#0ea5ad] border-[#0ea5ad] shadow-[0_12px_30px_-10px_rgba(14,165,173,0.35)]'
                          : 'hover:border-[#0891b2]/70 hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="px-3 pt-2.5 pb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1] text-[10px] font-extrabold shadow-xs">
                            {tpl.category || 'Dance AI'}
                          </span>
                          {isNew ? (
                            <span
                              style={{ color: '#ffffff' }}
                              className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#10b981] to-[#06b6d4] text-[10px] font-extrabold tracking-wide shadow-xs"
                            >
                              ✨ NEW
                            </span>
                          ) : (
                            <span
                              style={{ color: '#ffffff' }}
                              className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#f97316] to-[#ef4444] text-[10px] font-extrabold tracking-wide shadow-xs"
                            >
                              🔥 HOT
                            </span>
                          )}
                        </div>
                        {active && (
                          <span className="tst-btn-cyan px-2.5 py-0.5 text-[10px] font-extrabold shadow-xs shrink-0">
                            ✓ Đang chọn
                          </span>
                        )}
                      </div>

                      <div className="px-2.5 sm:px-3">
                        <div className="rounded-xl overflow-hidden bg-black border border-[var(--pv-border)]">
                          <video
                            src={withVideoThumbnailFragment(tpl.preview_video_url)}
                            controls
                            muted
                            playsInline
                            preload="metadata"
                            onLoadedMetadata={handleVideoThumbnailLoaded}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full aspect-video sm:aspect-auto sm:h-40 object-contain sm:object-cover bg-black"
                          />
                        </div>
                      </div>

                      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="pv-display text-[13px] sm:text-[13.5px] font-extrabold text-[var(--pv-text)] leading-snug truncate">
                              {tpl.title}
                            </h3>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="px-2 py-0.5 rounded-full bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-muted)] text-[10px] font-bold">
                                {reqCount} ảnh NV
                              </span>
                              <span className="pv-mono px-2 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10.5px] font-extrabold">
                                {price > 0 ? `${price.toLocaleString('vi-VN')} VC` : 'Miễn phí'}
                              </span>
                            </div>
                          </div>
                          <p className="hidden sm:line-clamp-2 text-[11px] text-[var(--pv-muted)] leading-relaxed">
                            {tpl.description || 'Mẫu nhảy Audition AI giữ nguyên trang phục, khuôn mặt và đồng bộ nhịp nhạc.'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelected(tpl);
                            setMobileTab('order');
                          }}
                          className={`w-full h-8 text-xs font-extrabold transition-colors cursor-pointer ${
                            active
                              ? 'tst-btn-teal shadow-sm'
                              : 'rounded-full bg-[#e6f7f8] border border-[#0ea5ad]/45 text-[#076f77] hover:bg-[#d6f0f3]'
                          }`}
                        >
                          {active ? '✓ Đã chọn mẫu này' : 'Chọn mẫu này →'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div ref={myOrdersRef} className={`${mobileTab === 'orders' ? 'block' : 'hidden'} ${workspaceTab === 'orders' ? 'lg:block' : 'lg:hidden'} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="pv-display text-sm font-extrabold text-[#263043]">
                Đơn của tôi ({myOrders.length})
              </h3>
              <button
                type="button"
                onClick={() => setMobileTab('templates')}
                className="lg:hidden text-[11px] font-bold text-[#0891b2] hover:underline"
              >
                ← Kho mẫu
              </button>
            </div>
            {myOrders.length === 0 ? (
            <div className="rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2] p-10 text-center space-y-2">
              <div className="text-sm font-bold text-[#263043]">Bạn chưa có đơn đặt làm video nào</div>
              <p className="text-xs text-[#4e687b]">Chọn một mẫu vũ đạo trong Kho mẫu và gửi ảnh nhân vật để đặt đơn.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {myOrders.map((order) => {
                const matchedTpl = templates.find((t) => t.id === order.template_id);
                const tplTitle = matchedTpl?.title || 'Đơn Dance Video';
                const tplCategory = matchedTpl?.category || '';
                const tplPrice = matchedTpl ? getTemplatePriceVcoin(matchedTpl) : Number((order as any).cost_vcoin || 0);
                const statusMap: Record<string, { label: string; cls: string; stepIdx: number }> = {
                  completed: { label: '✓ Hoàn thành', cls: 'bg-[#d1fae5] border border-[#6ee7b7] text-[#047857]', stepIdx: 3 },
                  processing: { label: '• Đang dựng', cls: 'bg-[#d6f0f3] border border-[#67e8f9] text-[#076f77]', stepIdx: 2 },
                  accepted: { label: '• Đã nhận', cls: 'bg-[#dbeafe] border border-[#93c5fd] text-[#1d4ed8]', stepIdx: 1 },
                  failed: { label: '✕ Từ chối / Lỗi', cls: 'bg-[#fee2e2] border border-[#fca5a5] text-[#dc2626]', stepIdx: -1 },
                  pending: { label: '• Chờ duyệt', cls: 'bg-[#fef3c7] border border-[#fcd34d] text-[#b45309]', stepIdx: 0 },
                };
                const badge = statusMap[order.status] || statusMap.pending;
                const outputUrl = order.result_video_url || (order as any).output_video_url;
                const charUrls = Array.isArray(order.character_image_urls) ? order.character_image_urls : [];
                const adminNote = (order as any).admin_note;

                return (
                  <div key={order.id} className="tst-card rounded-2xl p-4 space-y-3.5 flex flex-col justify-between">
                    <div className="space-y-3">
                      {/* Header: Title, Meta, Status */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#f1f5f9] border border-[#cbd5e1] text-[#475569] text-[10px] font-bold pv-mono">
                              #{String(order.id).slice(0, 8)}
                            </span>
                            {tplCategory && (
                              <span className="px-2 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1] text-[10px] font-extrabold">
                                {tplCategory}
                              </span>
                            )}
                            {tplPrice > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-[10px] font-extrabold pv-mono">
                                {tplPrice.toLocaleString('vi-VN')} VC
                              </span>
                            )}
                          </div>
                          <h3 className="pv-display text-[15px] font-extrabold text-[var(--pv-text)] truncate">
                            {tplTitle}
                          </h3>
                          <div className="text-[11px] text-[var(--pv-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>🕒 {new Date(order.created_at).toLocaleString('vi-VN')}</span>
                            <span>·</span>
                            <span>Zalo: <strong className="text-[var(--pv-text)]">{order.contact_zalo || 'Chưa cập nhật'}</strong></span>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>

                      {/* Visual Progress Timeline */}
                      {badge.stepIdx >= 0 && (
                        <div className="rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] p-2.5">
                          <div className="grid grid-cols-4 gap-2">
                            {ORDER_STEPS.map((st, idx) => {
                              const done = idx <= badge.stepIdx;
                              const isCurrent = idx === badge.stepIdx;
                              return (
                                <div key={st.key} className="space-y-1.5">
                                  <div
                                    className="h-1.5 rounded-full transition-colors"
                                    style={{
                                      backgroundColor: done ? '#0ea5ad' : '#cbd5e1',
                                    }}
                                  />
                                  <div
                                    className={`text-[10.5px] text-center leading-tight ${
                                      isCurrent
                                        ? 'font-extrabold text-[#076f77]'
                                        : done
                                          ? 'font-bold text-[#0ea5ad]'
                                          : 'font-medium text-[#8a98a9]'
                                    }`}
                                  >
                                    {done ? `✓ ${st.label}` : st.label}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Character thumbnails + Notes */}
                      {(charUrls.length > 0 || order.note || adminNote) && (
                        <div className="rounded-xl bg-[var(--pv-panel)]/70 border border-[var(--pv-border)] p-3 space-y-2.5">
                          {charUrls.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              {charUrls.map((url, idx) => (
                                <div
                                  key={idx}
                                  className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#cfd9e2] bg-[#fcfdfe] flex items-center justify-center shrink-0"
                                >
                                  <img
                                    src={url}
                                    alt={`NV ${idx + 1}`}
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                      const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                                      if (fallback) fallback.style.display = 'flex';
                                    }}
                                    className="w-full h-full object-cover"
                                  />
                                  <span
                                    style={{ display: 'none' }}
                                    className="w-full h-full items-center justify-center text-[10px] font-extrabold text-[#64748b] bg-[#f1f5f9]"
                                  >
                                    NV {idx + 1}
                                  </span>
                                </div>
                              ))}
                              <div className="text-[11.5px] font-semibold text-[#4e687b]">
                                Đã gửi <strong className="text-[#263043]">{charUrls.length} ảnh nhân vật</strong>
                              </div>
                            </div>
                          )}

                          {order.note && (
                            <div className="text-[11.5px] text-[#4e687b] bg-[#fcfdfe] rounded-lg px-2.5 py-2 border border-[#e2e8f0]">
                              <strong className="text-[#263043]">Ghi chú của bạn:</strong> {order.note}
                            </div>
                          )}

                          {adminNote && (
                            <div className="text-[11.5px] text-[#076f77] bg-[#e6f7f8] rounded-lg px-2.5 py-2 border border-[#0ea5ad]/30">
                              <strong>Phản hồi Admin:</strong> {adminNote}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {outputUrl && (
                      <div className="space-y-2.5 pt-2 border-t border-[var(--pv-border)]">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#076f77]">
                            ✦ Video kết quả hoàn thiện
                          </span>
                          <a
                            href={outputUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-bold text-[#0ea5ad] hover:underline"
                          >
                            Mở tab mới ↗
                          </a>
                        </div>
                        <div className="rounded-xl overflow-hidden bg-black border border-[#cfd9e2]">
                          <video
                            src={withVideoThumbnailFragment(outputUrl)}
                            controls
                            playsInline
                            preload="metadata"
                            onLoadedMetadata={handleVideoThumbnailLoaded}
                            className="w-full aspect-video max-h-[220px] object-contain bg-black"
                          />
                        </div>
                        <a
                          href={outputUrl}
                          download={`dance-order-${order.id}.mp4`}
                          target="_blank"
                          rel="noreferrer"
                          className="tst-btn-teal w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-extrabold shadow-sm"
                        >
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" x2="12" y1="15" y2="3" />
                          </svg>
                          <span>Tải video hoàn thiện</span>
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </section>
      </div>
    </div>
  );
};
