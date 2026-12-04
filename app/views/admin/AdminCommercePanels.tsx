import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import { Preview10ModalPortal } from '../../components/Preview10ModalPortal';
import {
  DEFAULT_GENERATION_DISCOUNT_CONFIG,
  deleteGiftcode,
  deletePackage,
  deletePromotion,
  getAdminCommerceCatalog,
  getGenerationDiscountConfig,
  getGenerationProviderConfig,
  getGiftcodePromoConfig,
  getGiftcodeUsages,
  getModelPricing,
  getPackages,
  getTstServerAvailabilityConfig,
  saveGenerationDiscountConfig,
  saveGenerationProviderConfig,
  saveGiftcode,
  saveGiftcodePromoConfig,
  saveModelPricing,
  saveModelPricingBatch,
  savePackage,
  savePromotion,
  saveTstServerAvailabilityConfig,
  syncTSTPrices,
  updatePackageOrder,
  type GenerationProviderConfig,
  type ModelPricing,
} from '../../../services/economyService';
import {
  clearTstCatalogCache,
  getPricingRows,
  tstServerToUi,
  type TstPricingRow,
} from '../../../services/tstCatalog';
import {
  fetchProviderCatalog,
  GPTI2_SERVER_ID,
  GPTI2_SERVER_LABEL,
} from '../../../services/providerCatalog';
import {
  DEFAULT_PROVIDER_BY_FEATURE,
  GENERATION_PROVIDER_ROUTE_OPTIONS,
  type GenerationProviderRouteKey,
} from '../../../shared/providerRouting';
import type {
  CreditPackage,
  GenerationDiscountConfig,
  Giftcode,
  PromotionCampaign,
} from '../../../types';

/* -------------------------------------------------------------------------- */
/* 6. PACKAGES PANEL                                                          */
/* -------------------------------------------------------------------------- */
export const PackagesPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [editing, setEditing] = useState<CreditPackage | null>(null);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(async () => {
    const pkgs = await getPackages();
    setPackages(
      [...pkgs].sort(
        (a, b) => (a.displayOrder ?? a.vcoin ?? 0) - (b.displayOrder ?? b.vcoin ?? 0)
      )
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= packages.length || reordering) return;
    setReordering(true);
    const next = [...packages];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    const reindexed = next.map((p, i) => ({ ...p, displayOrder: i + 1 }));
    setPackages(reindexed);
    try {
      await updatePackageOrder(reindexed);
      notify('Đã cập nhật thứ tự hiển thị gói nạp.', 'success');
    } catch {
      notify('Không thể lưu thứ tự gói nạp.', 'error');
      void load();
    } finally {
      setReordering(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
            Quản lý Gói nạp Vcoin ({packages.length})
          </h3>
          <p className="text-xs text-[var(--pv-muted)]">
            Điều chỉnh giá, Vcoin, % thưởng, nội dung chuyển khoản và thứ tự hiển thị.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              id: '',
              name: '',
              vcoin: 100,
              price: 100000,
              bonusPercent: 0,
              bonusText: '',
              transferContent: 'NAP VCOIN',
              currency: 'VND',
              colorTheme: 'cyan',
              isPopular: false,
              isActive: true,
            })
          }
          className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
        >
          + Thêm gói mới
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {packages.map((p, idx) => (
          <div
            key={p.id}
            className={`tst-card rounded-2xl p-4 space-y-3 ${
              p.isActive === false ? 'opacity-65' : ''
            }`}
          >
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="font-bold text-sm text-[var(--pv-text)] truncate">{p.name}</div>
                  {p.isPopular && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[9.5px] font-extrabold">
                      HOT
                    </span>
                  )}
                  {p.isActive === false && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[9.5px] font-extrabold">
                      ẨN
                    </span>
                  )}
                </div>
                <div className="text-xs pv-mono font-bold text-[#076f77] mt-0.5">
                  {p.vcoin.toLocaleString('vi-VN')} VC
                  {p.bonusPercent ? ` (+${p.bonusPercent}%)` : ''} • {p.price.toLocaleString('vi-VN')}đ
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0 || reordering}
                  onClick={() => void handleMove(idx, -1)}
                  title="Đưa lên"
                  className="px-2 py-1 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[11px] font-bold disabled:opacity-35 cursor-pointer"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={idx === packages.length - 1 || reordering}
                  onClick={() => void handleMove(idx, 1)}
                  title="Đưa xuống"
                  className="px-2 py-1 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[11px] font-bold disabled:opacity-35 cursor-pointer"
                >
                  ↓
                </button>
              </div>
            </div>

            {(p.bonusText || p.transferContent) && (
              <div className="text-[11px] text-[var(--pv-muted)] space-y-0.5">
                {p.bonusText && <div>Tag: {p.bonusText}</div>}
                {p.transferContent && (
                  <div className="pv-mono">CK: {p.transferContent}</div>
                )}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(p)}
                className="flex-1 py-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)] cursor-pointer"
              >
                Chỉnh sửa
              </button>
              <button
                type="button"
                onClick={() =>
                  confirm({
                    title: 'Xóa gói nạp',
                    message: `Xóa gói ${p.name}?`,
                    isDanger: true,
                    onConfirm: async () => {
                      await deletePackage(p.id);
                      void load();
                    },
                  })
                }
                className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold cursor-pointer"
              >
                Xóa
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              {editing.id ? 'Chỉnh sửa gói nạp' : 'Tạo gói nạp mới'}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[var(--pv-muted)] block mb-1">Tên gói</label>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="VD: Gói Tiêu Chuẩn"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Số Vcoin</label>
                  <input
                    type="number"
                    value={editing.vcoin}
                    onChange={(e) => setEditing({ ...editing, vcoin: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    value={editing.price}
                    onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Thưởng (%)</label>
                  <input
                    type="number"
                    value={editing.bonusPercent || 0}
                    onChange={(e) => setEditing({ ...editing, bonusPercent: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Tag hiển thị</label>
                  <input
                    value={editing.bonusText || ''}
                    onChange={(e) => setEditing({ ...editing, bonusText: e.target.value })}
                    placeholder="VD: Phổ biến"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-[var(--pv-muted)] block mb-1">Nội dung chuyển khoản</label>
                <input
                  value={editing.transferContent || ''}
                  onChange={(e) => setEditing({ ...editing, transferContent: e.target.value })}
                  placeholder="NAP VCOIN"
                  className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                />
              </div>
              <div className="flex items-center gap-5 pt-1">
                <label className="flex items-center gap-2 font-bold text-[var(--pv-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.isPopular)}
                    onChange={(e) => setEditing({ ...editing, isPopular: e.target.checked })}
                  />
                  Nổi bật (HOT)
                </label>
                <label className="flex items-center gap-2 font-bold text-[var(--pv-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.isActive !== false}
                    onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  />
                  Đang mở bán
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await savePackage(editing);
                  setEditing(null);
                  notify('Đã lưu gói nạp!', 'success');
                  void load();
                }}
                className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. MARKETING & GIFTCODES PANEL                                             */
/* -------------------------------------------------------------------------- */
export const MarketingPanel: React.FC = () => {
  const { notify, confirm } = useNotification();
  const [discount, setDiscount] = useState<GenerationDiscountConfig>(
    DEFAULT_GENERATION_DISCOUNT_CONFIG
  );
  const [promotions, setPromotions] = useState<PromotionCampaign[]>([]);
  const [editingPromo, setEditingPromo] = useState<PromotionCampaign | null>(null);
  const [giftcodes, setGiftcodes] = useState<Giftcode[]>([]);
  const [editingCode, setEditingCode] = useState<Giftcode | null>(null);
  const [promoBanner, setPromoBanner] = useState({ text: '', isActive: false });
  const [usageModal, setUsageModal] = useState<{ code: string; rows: any[] } | null>(null);

  const load = useCallback(async () => {
    const [disc, catalog, bannerCfg] = await Promise.all([
      getGenerationDiscountConfig().catch(() => null),
      getAdminCommerceCatalog().catch(() => ({ promotions: [], giftcodes: [] })),
      getGiftcodePromoConfig().catch(() => ({ text: '', isActive: false })),
    ]);
    if (disc) setDiscount(disc);
    setPromotions(catalog.promotions || []);
    setGiftcodes(catalog.giftcodes || []);
    if (bannerCfg) setPromoBanner(bannerCfg);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      {/* 1. Generation Discount Event */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
              Sự kiện Giảm giá Tạo Ảnh & Video (Event)
            </h3>
            <p className="text-xs text-[var(--pv-muted)]">
              Tự động giảm % chi phí Vcoin khi người dùng render trong khung giờ cấu hình.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--pv-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={discount.isActive}
              onChange={(e) => setDiscount({ ...discount, isActive: e.target.checked })}
            />
            Kích hoạt Event
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="font-bold text-[var(--pv-muted)] block mb-1">Tên sự kiện</label>
            <input
              value={discount.title || ''}
              onChange={(e) => setDiscount({ ...discount, title: e.target.value })}
              placeholder="VD: Black Friday"
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
            />
          </div>
          <div>
            <label className="font-bold text-[var(--pv-muted)] block mb-1">Giảm (%)</label>
            <input
              type="number"
              min={1}
              max={90}
              value={discount.discountPercent}
              onChange={(e) => setDiscount({ ...discount, discountPercent: Number(e.target.value) })}
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
            />
          </div>
          <div>
            <label className="font-bold text-[var(--pv-muted)] block mb-1">Áp dụng cho</label>
            <select
              value={discount.appliesTo}
              onChange={(e) => setDiscount({ ...discount, appliesTo: e.target.value as any })}
              className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
            >
              <option value="all">Tất cả (Ảnh & Video)</option>
              <option value="image">Chỉ Tạo Ảnh</option>
              <option value="video">Chỉ Tạo Video</option>
            </select>
          </div>
          <div>
            <label className="font-bold text-[var(--pv-muted)] block mb-1">Bắt đầu</label>
            <input
              type="datetime-local"
              value={(discount.startTime || '').slice(0, 16)}
              onChange={(e) => setDiscount({ ...discount, startTime: e.target.value })}
              className="w-full h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
            />
          </div>
          <div>
            <label className="font-bold text-[var(--pv-muted)] block mb-1">Kết thúc</label>
            <input
              type="datetime-local"
              value={(discount.endTime || '').slice(0, 16)}
              onChange={(e) => setDiscount({ ...discount, endTime: e.target.value })}
              className="w-full h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={async () => {
              await saveGenerationDiscountConfig(discount);
              notify('Đã lưu cấu hình Event giảm giá!', 'success');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            Lưu Event Giảm giá
          </button>
        </div>
      </div>

      {/* 2. Top-up Promotion Campaigns */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
              Chiến dịch Khuyến mãi Nạp Vcoin ({promotions.length})
            </h3>
            <p className="text-xs text-[var(--pv-muted)]">
              Cộng thêm % Vcoin khi nạp tiền & hiển thị banner chạy chữ (Marquee).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditingPromo({
                id: '',
                name: '',
                marqueeText: '',
                bonusPercent: 10,
                startTime: new Date().toISOString().slice(0, 16),
                endTime: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
                isActive: true,
              })
            }
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            + Tạo chiến dịch
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {promotions.map((pr) => (
            <div
              key={pr.id}
              className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[var(--pv-text)]">{pr.name}</div>
                  <div className="text-[11px] text-[#076f77] font-bold pv-mono">+{pr.bonusPercent}% Vcoin</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    pr.isActive ? 'bg-emerald-500/15 text-emerald-500' : 'bg-[var(--pv-sunken)] text-[var(--pv-muted)]'
                  }`}
                >
                  {pr.isActive ? 'ĐANG CHẠY' : 'TẮT'}
                </span>
              </div>
              {pr.marqueeText && (
                <div className="text-[11px] text-[var(--pv-muted)] truncate">{pr.marqueeText}</div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingPromo(pr)}
                  className="px-3 py-1 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[11px] font-bold cursor-pointer"
                >
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirm({
                      title: 'Xóa chiến dịch',
                      message: `Xóa chiến dịch ${pr.name}?`,
                      isDanger: true,
                      onConfirm: async () => {
                        await deletePromotion(pr.id);
                        void load();
                      },
                    })
                  }
                  className="px-3 py-1 rounded-lg bg-rose-500/10 text-rose-500 text-[11px] font-bold cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Giftcode Promo Banner */}
      <div className="tst-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
            Banner Quảng bá Giftcode
          </h3>
          <label className="flex items-center gap-2 text-xs font-bold text-[var(--pv-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={promoBanner.isActive}
              onChange={(e) => setPromoBanner({ ...promoBanner, isActive: e.target.checked })}
            />
            Hiển thị
          </label>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={promoBanner.text}
            onChange={(e) => setPromoBanner({ ...promoBanner, text: e.target.value })}
            placeholder="VD: Nhập mã AUDITION2026 nhận ngay 20 Vcoin..."
            className="flex-1 h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)]"
          />
          <button
            type="button"
            onClick={async () => {
              await saveGiftcodePromoConfig(promoBanner.text, promoBanner.isActive);
              notify('Đã lưu banner Giftcode!', 'success');
            }}
            className="px-4 h-9 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer shrink-0"
          >
            Lưu Banner
          </button>
        </div>
      </div>

      {/* 4. Giftcodes Management */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
            Quản lý Giftcode ({giftcodes.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              setEditingCode({
                id: '',
                code: '',
                codeType: 'reward',
                reward: 10,
                discountPercent: 10,
                totalLimit: 100,
                usedCount: 0,
                maxPerUser: 1,
                audience: 'all',
                isActive: true,
              })
            }
            className="px-3.5 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
          >
            + Tạo Giftcode
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {giftcodes.map((g) => (
            <div
              key={g.id}
              className="p-3.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-2"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold text-xs pv-mono text-[var(--pv-text)]">{g.code}</div>
                  <div className="text-[11px] font-bold text-[#076f77]">
                    {g.codeType === 'topup_discount'
                      ? `Giảm nạp ${g.discountPercent || 0}%`
                      : `+${g.reward} VC`}
                  </div>
                </div>
                <span className="text-[10px] pv-mono text-[var(--pv-muted)]">
                  {g.usedCount || 0}/{g.totalLimit} lượt
                </span>
              </div>
              {g.campaignKey && (
                <div className="text-[10.5px] text-[var(--pv-muted)] pv-mono">Campaign: {g.campaignKey}</div>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    const rows = await getGiftcodeUsages(g.id).catch(() => []);
                    setUsageModal({ code: g.code, rows });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[11px] font-bold cursor-pointer"
                >
                  Lịch sử dùng
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCode(g)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--pv-surface)] border border-[var(--pv-border)] text-[11px] font-bold cursor-pointer"
                >
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={() =>
                    confirm({
                      title: 'Xóa Giftcode',
                      message: `Xóa mã ${g.code}?`,
                      isDanger: true,
                      onConfirm: async () => {
                        await deleteGiftcode(g.id);
                        void load();
                      },
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-500 text-[11px] font-bold cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Promotion Modal */}
      {editingPromo && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              {editingPromo.id ? 'Sửa chiến dịch nạp' : 'Tạo chiến dịch nạp'}
            </h3>
            <div className="space-y-3 text-xs">
              <input
                value={editingPromo.name}
                onChange={(e) => setEditingPromo({ ...editingPromo, name: e.target.value })}
                placeholder="Tên chiến dịch"
                className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
              />
              <input
                value={editingPromo.marqueeText || ''}
                onChange={(e) => setEditingPromo({ ...editingPromo, marqueeText: e.target.value })}
                placeholder="Nội dung chạy chữ Marquee"
                className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
              />
              <input
                type="number"
                value={editingPromo.bonusPercent}
                onChange={(e) => setEditingPromo({ ...editingPromo, bonusPercent: Number(e.target.value) })}
                placeholder="% Thưởng nạp"
                className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="datetime-local"
                  value={(editingPromo.startTime || '').slice(0, 16)}
                  onChange={(e) => setEditingPromo({ ...editingPromo, startTime: e.target.value })}
                  className="h-9 px-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                />
                <input
                  type="datetime-local"
                  value={(editingPromo.endTime || '').slice(0, 16)}
                  onChange={(e) => setEditingPromo({ ...editingPromo, endTime: e.target.value })}
                  className="h-9 px-2 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                />
              </div>
              <label className="flex items-center gap-2 font-bold text-[var(--pv-text)]">
                <input
                  type="checkbox"
                  checked={editingPromo.isActive}
                  onChange={(e) => setEditingPromo({ ...editingPromo, isActive: e.target.checked })}
                />
                Kích hoạt chiến dịch
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPromo(null)}
                className="px-4 py-2 rounded-xl bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await savePromotion(editingPromo);
                  setEditingPromo(null);
                  notify('Đã lưu chiến dịch!', 'success');
                  void load();
                }}
                className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      {/* Giftcode Modal */}
      {editingCode && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-md p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
              {editingCode.id ? 'Chỉnh sửa Giftcode' : 'Tạo Giftcode mới'}
            </h3>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Loại mã</label>
                  <select
                    value={editingCode.codeType || 'reward'}
                    onChange={(e) => setEditingCode({ ...editingCode, codeType: e.target.value as any })}
                    className="w-full h-9 px-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[var(--pv-text)]"
                  >
                    <option value="reward">Tặng Vcoin</option>
                    <option value="topup_discount">Giảm giá nạp (%)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Mã Code</label>
                  <input
                    value={editingCode.code}
                    onChange={(e) => setEditingCode({ ...editingCode, code: e.target.value.toUpperCase() })}
                    placeholder="AUDITION2026"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono uppercase text-[var(--pv-text)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">
                    {editingCode.codeType === 'topup_discount' ? 'Giảm (%)' : 'Thưởng Vcoin'}
                  </label>
                  <input
                    type="number"
                    value={editingCode.codeType === 'topup_discount' ? editingCode.discountPercent || 0 : editingCode.reward}
                    onChange={(e) =>
                      editingCode.codeType === 'topup_discount'
                        ? setEditingCode({ ...editingCode, discountPercent: Number(e.target.value) })
                        : setEditingCode({ ...editingCode, reward: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Campaign Key</label>
                  <input
                    value={editingCode.campaignKey || ''}
                    onChange={(e) => setEditingCode({ ...editingCode, campaignKey: e.target.value })}
                    placeholder="event-tet"
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Tổng lượt dùng</label>
                  <input
                    type="number"
                    value={editingCode.totalLimit}
                    onChange={(e) => setEditingCode({ ...editingCode, totalLimit: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--pv-muted)] block mb-1">Tối đa / User</label>
                  <input
                    type="number"
                    value={editingCode.maxPerUser}
                    onChange={(e) => setEditingCode({ ...editingCode, maxPerUser: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] pv-mono text-[var(--pv-text)]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-bold text-[var(--pv-text)]">
                <input
                  type="checkbox"
                  checked={editingCode.isActive}
                  onChange={(e) => setEditingCode({ ...editingCode, isActive: e.target.checked })}
                />
                Kích hoạt mã
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCode(null)}
                className="px-4 py-2 rounded-xl bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveGiftcode(editingCode);
                  setEditingCode(null);
                  notify('Đã lưu Giftcode!', 'success');
                  void load();
                }}
                className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#08121b] text-xs font-bold cursor-pointer"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}

      {/* Giftcode Usage Modal */}
      {usageModal && (
        <Preview10ModalPortal>
        <div className="fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="tst-card rounded-2xl w-full max-w-2xl p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center">
              <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
                Lịch sử sử dụng mã: <span className="pv-mono text-[#076f77]">{usageModal.code}</span>
              </h3>
              <button
                type="button"
                onClick={() => setUsageModal(null)}
                className="px-3 py-1 rounded-lg bg-[var(--pv-panel)] text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {usageModal.rows.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--pv-muted)]">Chưa có lượt sử dụng nào.</div>
              ) : (
                usageModal.rows.map((r, i) => (
                  <div
                    key={r.id || i}
                    className="p-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[var(--pv-text)]">{r.userEmail || r.userName || r.userId}</div>
                      <div className="text-[11px] pv-mono text-[var(--pv-muted)]">
                        IP: {r.ipAddress || '—'} • Risk: {r.riskScore ?? 0}
                      </div>
                    </div>
                    <span className="text-[11px] pv-mono font-bold text-[#076f77]">
                      +{r.reward || 0} VC
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        </Preview10ModalPortal>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 8. PRICING & PROVIDER ROUTING PANEL (FULL PRODUCTION PARITY)               */
/* -------------------------------------------------------------------------- */
export { PricingPanel } from './AdminPricingPanel';
