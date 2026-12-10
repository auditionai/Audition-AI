import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CreditPackage, PromotionCampaign, ViewId } from '../../types';
import {
  createPaymentLink,
  getActivePromotion,
  getPackages,
  getTopupGiftcodes,
  submitSePayCheckoutDirect,
  TopupGiftcodeOffer,
  updateLastActive,
} from '../../services/economyService';
import { useNotification } from '../../components/NotificationSystem';
import { PvIcon } from '../../preview/shared/PreviewIcons';

interface Preview10TopUpProps {
  onNavigate: (view: ViewId, data?: any) => void;
}

type TierKey = 'starter' | 'pro' | 'business' | 'enterprise';

interface TierConfig {
  key: TierKey;
  title: string;
  threads: number;
  maxThreads: number;
  queue: number;
  isPopular?: boolean;
  badgeTop?: string;
  badgeBottom?: string;
  perks: { label: string; highlight?: boolean }[];
}

const TIER_META: Record<TierKey, TierConfig> = {
  starter: {
    key: 'starter',
    title: 'Starter',
    threads: 2,
    maxThreads: 10,
    queue: 5,
    perks: [
      { label: 'Tất cả models Ảnh 3D & Video' },
      { label: 'Không watermark' },
      { label: 'Download chuẩn HD / 2K' },
      { label: 'Hoàn Vcoin nếu render lỗi' },
    ],
  },
  pro: {
    key: 'pro',
    title: 'Pro',
    threads: 4,
    maxThreads: 10,
    queue: 10,
    isPopular: true,
    badgeTop: 'PHỔ BIẾN',
    badgeBottom: 'NHẤT',
    perks: [
      { label: 'Tất cả models Ảnh 3D & Video' },
      { label: 'Không watermark' },
      { label: 'Download chuẩn HD / 2K' },
      { label: 'Hoàn Vcoin nếu render lỗi' },
      { label: 'Hàng đợi ưu tiên nhanh', highlight: true },
    ],
  },
  business: {
    key: 'business',
    title: 'Business',
    threads: 6,
    maxThreads: 10,
    queue: 20,
    badgeTop: 'TỐI ƯU',
    badgeBottom: 'CHI PHÍ',
    perks: [
      { label: 'Tất cả models + Priority queue', highlight: true },
      { label: 'Không watermark' },
      { label: 'Download chuẩn 4K Audition', highlight: true },
      { label: 'Hoàn Vcoin nếu render lỗi' },
      { label: 'Hỗ trợ ưu tiên 24/7', highlight: true },
    ],
  },
  enterprise: {
    key: 'enterprise',
    title: 'Enterprise',
    threads: 10,
    maxThreads: 10,
    queue: 40,
    badgeTop: 'GIÁ TRỊ',
    badgeBottom: 'CAO NHẤT',
    perks: [
      { label: 'Tất cả models + Priority queue', highlight: true },
      { label: 'Không watermark' },
      { label: 'Download chuẩn 4K Audition', highlight: true },
      { label: 'Hoàn Vcoin nếu render lỗi' },
      { label: 'Hỗ trợ ưu tiên 24/7', highlight: true },
    ],
  },
};

const MODEL_PRICING_ROWS = {
  image: [
    { name: 'GPT Image 2.6 Flare (Ảnh Đơn / Couple / Squad)', cost: 5, unit: 'Vcoin / ảnh', badge: 'Phổ biến' },
    { name: 'Nano Banana 3 / Pro (4K Audition)', cost: 4, unit: 'Vcoin / ảnh' },
    { name: 'Flux Kontext / Pose Reference', cost: 5, unit: 'Vcoin / ảnh' },
    { name: 'Upscale & Làm nét 4K', cost: 2, unit: 'Vcoin / ảnh' },
  ],
  video: [
    { name: 'Grok Imagine Video 5s', cost: 15, unit: 'Vcoin / video', badge: 'Nhanh' },
    { name: 'Seedance 2.0 / 2.5 (5s · 720P/1080P)', cost: 20, unit: 'Vcoin / video' },
    { name: 'Kling 2.6 / 4.0 Cinematic (5s)', cost: 25, unit: 'Vcoin / video' },
    { name: 'MiniMax H3 / Wan 3.0 (5s)', cost: 18, unit: 'Vcoin / video' },
  ],
  motion: [
    { name: 'Motion Control 2.6 (Vũ đạo 5s · 720P)', cost: 20, unit: 'Vcoin / video', badge: 'Chuẩn nhảy' },
    { name: 'Motion Control 3.0 (Vũ đạo 10s · 1080P)', cost: 35, unit: 'Vcoin / video' },
    { name: 'Chuyển động nhân vật Audition 3D (15s)', cost: 45, unit: 'Vcoin / video' },
  ],
};

export const Preview10TopUp: React.FC<Preview10TopUpProps> = ({ onNavigate }) => {
  const { notify } = useNotification();
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<PromotionCampaign | null>(null);
  const [topupGiftcodes, setTopupGiftcodes] = useState<TopupGiftcodeOffer[]>([]);
  const [selectedPackage, setSelectedPackage] = useState<CreditPackage | null>(null);
  const [giftcodeInput, setGiftcodeInput] = useState('');
  const [appliedGiftcode, setAppliedGiftcode] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const [pricingTab, setPricingTab] = useState<'credits' | 'giftcodes' | 'models'>('credits');
  const [tierSelection, setTierSelection] = useState<Record<TierKey, string>>({
    starter: '',
    pro: '',
    business: '',
    enterprise: '',
  });
  const [modelAccordionOpen, setModelAccordionOpen] = useState<boolean>(true);
  const [modelCategoryTab, setModelCategoryTab] = useState<'image' | 'video' | 'motion'>('image');

  useEffect(() => {
    void getPackages().then(setPackages);
    void getActivePromotion().then(setActiveCampaign);
    void getTopupGiftcodes().then(setTopupGiftcodes).catch(() => setTopupGiftcodes([]));
  }, []);

  useEffect(() => {
    const resetLoading = () => setLoading(false);
    window.addEventListener('pageshow', resetLoading);
    return () => window.removeEventListener('pageshow', resetLoading);
  }, []);

  const availableGiftcodes = useMemo(
    () =>
      topupGiftcodes.filter((c) => {
        const rem = Number(c.remainingPerUser ?? c.maxPerUser ?? 1);
        return c.status === 'available' && rem > 0;
      }),
    [topupGiftcodes]
  );

  const selectedOffer = useMemo(() => {
    const clean = giftcodeInput.trim().toUpperCase();
    return clean ? topupGiftcodes.find((c) => c.code.toUpperCase() === clean) || null : null;
  }, [giftcodeInput, topupGiftcodes]);

  const activeAppliedOffer = useMemo(() => {
    const clean = appliedGiftcode.trim().toUpperCase();
    return clean ? availableGiftcodes.find((c) => c.code.toUpperCase() === clean) || null : null;
  }, [appliedGiftcode, availableGiftcodes]);

  const tierGroups = useMemo(() => {
    const sorted = [...packages].sort((a, b) => Number(a.price) - Number(b.price));
    if (sorted.length === 0) {
      return {
        starter: [] as CreditPackage[],
        pro: [] as CreditPackage[],
        business: [] as CreditPackage[],
        enterprise: [] as CreditPackage[],
      };
    }
    if (sorted.length >= 6) {
      return {
        starter: sorted.slice(0, sorted.length - 5),
        pro: [sorted[sorted.length - 5]],
        business: sorted.slice(sorted.length - 4, sorted.length - 2),
        enterprise: sorted.slice(sorted.length - 2),
      };
    }
    if (sorted.length === 4) {
      return {
        starter: [sorted[0]],
        pro: [sorted[1]],
        business: [sorted[2]],
        enterprise: [sorted[3]],
      };
    }
    return {
      starter: sorted.slice(0, 1),
      pro: sorted.slice(1, 2),
      business: sorted.slice(2, 3),
      enterprise: sorted.slice(3),
    };
  }, [packages]);

  const sortedPackages = useMemo(() => {
    return [...packages].sort((a, b) => a.vcoin - b.vcoin);
  }, [packages]);

  const activePkgByTier = useMemo(() => {
    const resolvePkg = (key: TierKey): CreditPackage | null => {
      const list = tierGroups[key];
      if (!list || list.length === 0) return null;
      const pickedId = tierSelection[key];
      return list.find((p) => p.id === pickedId) || list[0];
    };
    return {
      starter: resolvePkg('starter'),
      pro: resolvePkg('pro'),
      business: resolvePkg('business'),
      enterprise: resolvePkg('enterprise'),
    };
  }, [tierGroups, tierSelection]);

  const handleCheckout = async (pkg: CreditPackage, code?: string) => {
    setLoading(true);
    updateLastActive();
    let redirecting = false;
    try {
      const tx = await createPaymentLink(pkg.id, code);
      if (submitSePayCheckoutDirect(tx)) {
        redirecting = true;
      } else if (tx.checkoutUrl) {
        redirecting = true;
        window.location.href = tx.checkoutUrl;
      } else {
        setSelectedPackage(null);
        onNavigate('payment_gateway', { transaction: tx });
      }
    } catch (err: any) {
      notify(err?.message || 'Không thể khởi tạo thanh toán. Vui lòng thử lại.', 'error');
    } finally {
      if (!redirecting) {
        setLoading(false);
      }
    }
  };

  const openBuyModal = (pkg: CreditPackage | null) => {
    if (!pkg || loading) return;
    if (activeAppliedOffer) {
      void handleCheckout(pkg, activeAppliedOffer.code);
      return;
    }
    if (availableGiftcodes.length > 0) {
      setSelectedPackage(pkg);
      setGiftcodeInput('');
      return;
    }
    void handleCheckout(pkg);
  };

  const getBonusVcoin = (vcoin: number) =>
    activeCampaign ? Math.floor((vcoin * activeCampaign.bonusPercent) / 100) : 0;

  return (
    /* Outer px-4 sm:px-6 matches tramsangtao.com/pricing so inner max-w-[1368px] gives exact 330px cards at 1920x1080 */
    <div className="w-full px-4 sm:px-6 py-6">
      <div className="w-full max-w-[1368px] mx-auto space-y-6">
        {/* TAB 1: TRẢ THEO VCOIN */}
        {pricingTab === 'credits' && (
          <div className="space-y-6">
            {/* Free Vcoin Rewards Banner */}
            <button
              type="button"
              onClick={() => onNavigate('free_vcoin')}
              className="w-full text-left tst-card rounded-2xl p-3.5 sm:p-4 border border-emerald-500/35 bg-gradient-to-r from-emerald-500/10 via-[var(--pv-surface)] to-[#0ea5ad]/10 hover:border-emerald-500/60 transition-all flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 flex items-center justify-center shrink-0">
                  <PvIcon name="gift" previewId="preview10" size={17} />
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-[var(--pv-text)] truncate">
                    Nhận Vcoin Miễn Phí — Bookmark, Điểm danh, Mời bạn &amp; Mốc nạp
                  </div>
                  <div className="text-[11px] sm:text-xs text-[var(--pv-muted)] truncate">
                    Hoàn thành nhiệm vụ hoặc tích lũy mốc nạp để nhận thêm hàng nghìn Vcoin thưởng.
                  </div>
                </div>
              </div>
              <span className="tst-btn-teal px-3 py-1.5 text-[11px] sm:text-xs font-extrabold shrink-0 whitespace-nowrap">
                Khám phá →
              </span>
            </button>

            {/* 0. Prominent Giftcodes Bar Above Packages */}
            {availableGiftcodes.length > 0 && (
              <div className="tst-3d-frame rounded-2xl bg-gradient-to-r from-[#0ea5ad]/10 via-[var(--pv-surface)] to-amber-500/10 border border-[#22d3ee]/30 p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0">
                      <PvIcon name="gift" previewId="preview10" size={16} />
                    </span>
                    <div>
                      <div className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
                        Mã giảm giá đang khả dụng ({availableGiftcodes.length})
                      </div>
                      <div className="text-xs text-[var(--pv-muted)]">
                        Nhấn <strong>Áp dụng</strong> để xem giá đã giảm trực tiếp trên từng gói bên dưới.
                      </div>
                    </div>
                  </div>

                  {activeAppliedOffer && (
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold pv-mono">
                        ✓ Đang áp dụng {activeAppliedOffer.code} (-{activeAppliedOffer.discountPercent}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => setAppliedGiftcode('')}
                        className="px-2.5 py-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)] text-[11px] font-bold text-[var(--pv-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {availableGiftcodes.map((offer) => {
                    const isApplied = activeAppliedOffer?.code === offer.code;
                    const remUser = Number(offer.remainingPerUser ?? offer.maxPerUser ?? 1);
                    const maxUser = Number(offer.maxPerUser ?? 1);
                    const remGlobal = Number(offer.remainingCount ?? 0);
                    const totalGlobal = Number(offer.totalLimit ?? 0);

                    return (
                      <div
                        key={offer.id || offer.code}
                        className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-all ${
                          isApplied
                            ? 'border-emerald-500/60 bg-emerald-500/10 shadow-sm'
                            : 'border-[var(--pv-border)] bg-[var(--pv-surface)] hover:border-[#22d3ee]/60'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="pv-mono text-sm font-extrabold text-[var(--pv-text)] tracking-wide">
                              {offer.code}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/35 text-amber-600 dark:text-amber-300 text-[11px] font-extrabold">
                              -{offer.discountPercent}%
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[var(--pv-text)]">
                            Giảm trực tiếp {offer.discountPercent}% vào gói nạp
                          </div>
                          <div className="text-[11px] font-medium text-[#0ea5ad]">
                            {isApplied ? 'Đang áp dụng cho các gói nạp bên dưới' : 'Ấn Áp dụng để sử dụng mã giảm giá'}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--pv-muted)]">
                            <span>
                              Còn <strong className="text-[var(--pv-text)]">{remUser}/{maxUser}</strong> lượt của bạn
                            </span>
                            {totalGlobal > 0 && (
                              <span>
                                · Hệ thống còn <strong className="text-[var(--pv-text)]">{remGlobal}/{totalGlobal}</strong>
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (isApplied) {
                              setAppliedGiftcode('');
                            } else {
                              setAppliedGiftcode(offer.code);
                              notify(`Đã áp dụng mã ${offer.code} (-${offer.discountPercent}%) lên các gói!`, 'success');
                            }
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition cursor-pointer ${
                            isApplied
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : 'tst-btn-cyan'
                          }`}
                        >
                          {isApplied ? 'Đang dùng ✓' : 'Áp dụng'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 1. 8-Package Grid (10, 20, 30, 50, 100, 200, 500, 1000 Vcoin) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              {sortedPackages.map((pkg, pkgIdx) => {
                const baseVcoin = pkg.vcoin ?? 0;
                const bonusVcoin = getBonusVcoin(baseVcoin);
                const totalVcoin = baseVcoin + bonusVcoin;
                const isPopular = [10, 30, 50, 100].includes(baseVcoin);
                const badgeText =
                  baseVcoin >= 1000
                    ? { top: 'TỐI ĐA', bottom: 'CHUYÊN SÂU' }
                    : baseVcoin >= 500
                      ? { top: 'GIÁ TỐT', bottom: 'STUDIO' }
                      : baseVcoin >= 200
                        ? { top: 'TIẾT KIỆM', bottom: 'NHIỀU HƠN' }
                        : baseVcoin >= 100
                          ? { top: 'PHỔ BIẾN', bottom: 'SÁNG TẠO' }
                          : baseVcoin >= 50
                            ? { top: 'ĐỀ XUẤT', bottom: 'CÂN BẰNG' }
                            : baseVcoin >= 30
                              ? { top: 'ƯA CHUỘNG', bottom: 'NHANH GỌN' }
                              : baseVcoin >= 20
                                ? { top: 'TIỆN LỢI', bottom: 'LINH HOẠT' }
                                : { top: 'KHỞI ĐẦU', bottom: 'DÙNG THỬ' };

                return (
                  <div
                    key={pkg.id}
                    style={{ '--i': pkgIdx } as React.CSSProperties}
                    className="plan-rise flex"
                  >
                    <div
                      onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = (e.clientX - rect.left) / rect.width;
                        const y = (e.clientY - rect.top) / rect.height;
                        e.currentTarget.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
                        e.currentTarget.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
                        e.currentTarget.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
                        e.currentTarget.style.setProperty('--ry', `${((x - 0.5) * 7).toFixed(2)}deg`);
                        e.currentTarget.style.setProperty('--ty', '-6px');
                        e.currentTarget.style.setProperty('--sc', '1.01');
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.setProperty('--rx', '0deg');
                        e.currentTarget.style.setProperty('--ry', '0deg');
                        e.currentTarget.style.setProperty('--ty', '0px');
                        e.currentTarget.style.setProperty('--sc', '1');
                      }}
                      className={`group/card relative isolate w-full tst-3d-tilt rounded-2xl p-5 flex flex-col ${
                        isPopular
                          ? 'plan-beam border-2 border-[var(--pv-accent)]/75 bg-[var(--pv-surface)] bg-[linear-gradient(180deg,rgba(34,211,238,0.16)_0%,rgba(34,211,238,0.05)_38%,transparent_68%)] shadow-[0_0_0_4px_rgba(34,211,238,0.12),0_20px_48px_-16px_rgba(34,211,238,0.42)] hover:border-[var(--pv-accent)]'
                          : 'tst-3d-frame bg-[var(--pv-surface)] hover:shadow-[0_26px_54px_-22px_rgba(34,211,238,0.45),0_10px_24px_-8px_rgba(15,23,42,0.14)]'
                      }`}
                    >
                      {isPopular && (
                        <span className="pv-badge-float absolute -top-3 left-5 rounded-full bg-[var(--pv-accent)] text-[#03151c] px-3 py-1 text-xs font-semibold leading-4 shadow-sm z-10">
                          Được chọn nhiều nhất
                        </span>
                      )}

                      {(activeCampaign || badgeText) && (
                        <span className="absolute -top-3.5 right-4 w-[56px] h-[56px] rotate-[8deg] rounded-full bg-[#f5b833] text-[#2a1e00] flex flex-col items-center justify-center leading-tight shadow-md text-center select-none">
                          {activeCampaign ? (
                            <>
                              <span className="text-[14px] font-extrabold leading-none">
                                +{activeCampaign.bonusPercent}%
                              </span>
                              <span className="text-[8.5px] font-extrabold uppercase tracking-tight mt-0.5">TẶNG</span>
                            </>
                          ) : (
                            <>
                              <span className="text-[10px] font-extrabold uppercase leading-none">{badgeText?.top}</span>
                              <span className="text-[7.5px] font-bold uppercase tracking-tight mt-0.5">
                                {badgeText?.bottom}
                              </span>
                            </>
                          )}
                        </span>
                      )}

                      {/* Package Name */}
                      <div className="flex items-center gap-2 text-[15px] font-bold text-[var(--pv-text)]">
                        <span className="w-2 h-2 rounded-full bg-[var(--pv-accent)]" />
                        <span>Gói {baseVcoin.toLocaleString('vi-VN')} Vcoin</span>
                      </div>

                      {/* Price */}
                      {(() => {
                        const originalPrice = Number(pkg.price || 0);
                        const discountPct = activeAppliedOffer?.discountPercent || 0;
                        const discountVnd = Math.round((originalPrice * discountPct) / 100);
                        const finalPrice = Math.max(0, originalPrice - discountVnd);
                        return (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-baseline gap-2 flex-wrap">
                              <span className="pv-display text-[30px] font-extrabold tracking-[-0.02em] tabular-nums text-[var(--pv-text)] leading-[1.15]">
                                {finalPrice.toLocaleString('vi-VN')}đ
                              </span>
                              {discountVnd > 0 && (
                                <span className="text-sm font-semibold line-through text-[var(--pv-muted)] tabular-nums">
                                  {originalPrice.toLocaleString('vi-VN')}đ
                                </span>
                              )}
                            </div>
                            {discountVnd > 0 && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[11px] font-extrabold tabular-nums">
                                Giảm -{discountVnd.toLocaleString('vi-VN')}đ ({activeAppliedOffer?.code})
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      {/* Vcoin Box */}
                      <div
                        className={`mt-3.5 rounded-xl border p-3.5 flex items-baseline justify-between gap-2 ${
                          isPopular
                            ? 'border-[var(--pv-accent)]/40 bg-[var(--pv-accent)]/[0.09]'
                            : 'border-[var(--pv-border)] bg-[var(--pv-panel)]/75'
                        }`}
                      >
                        <div className="flex items-baseline gap-1.5">
                          <span className="pv-display text-[24px] font-bold leading-none tabular-nums text-[var(--pv-text)]">
                            {totalVcoin.toLocaleString('vi-VN')}
                          </span>
                          <span className="text-xs font-semibold text-[var(--pv-muted)]">Vcoin</span>
                        </div>
                        {bonusVcoin > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-extrabold">
                            +{bonusVcoin} tặng
                          </span>
                        )}
                      </div>

                      {/* Estimated Outputs */}
                      <div className="mt-3.5 mb-4 space-y-1.5 text-xs text-[var(--pv-muted)] tabular-nums">
                        <div className="font-semibold text-[var(--pv-dim)] uppercase text-[10.5px] tracking-wider">
                          Tạo được khoảng
                        </div>
                        <div className="flex items-center justify-between text-[var(--pv-text)]">
                          <span>Ảnh 3D chuẩn 4K</span>
                          <strong className="font-bold">~{Math.floor(totalVcoin / 5).toLocaleString('vi-VN')} ảnh</strong>
                        </div>
                        <div className="flex items-center justify-between text-[var(--pv-text)]">
                          <span>Video AI Grok / Seedance</span>
                          <strong className="font-bold">~{Math.floor(totalVcoin / 15).toLocaleString('vi-VN')} video</strong>
                        </div>
                        <div className="flex items-center justify-between text-[var(--pv-text)]">
                          <span>Motion Control 5s</span>
                          <strong className="font-bold">~{Math.floor(totalVcoin / 20).toLocaleString('vi-VN')} video</strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openBuyModal(pkg)}
                        className={`mt-auto h-[42px] w-full rounded-full border border-[var(--pv-accent)]/50 bg-transparent text-[var(--pv-accent-deep)] font-bold text-sm transition-all duration-200 hover:-translate-y-px group-hover/card:border-transparent group-hover/card:bg-[#F5B833] group-hover/card:text-[#2A1E00] group-hover/card:shadow-[0_10px_26px_-10px_rgba(245,184,51,0.75)] cursor-pointer ${
                          isPopular
                            ? 'plan-shine after:opacity-0 after:transition-opacity after:duration-200 group-hover/card:after:opacity-100'
                            : ''
                        }`}
                      >
                        Mua ngay
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. Separated Concurrency & Queue Strip (applies to all packages) */}
            <div className="tst-3d-frame rounded-2xl bg-[var(--pv-surface)] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--pv-accent-deep)]">
                  Thông số luồng xử lý chung cho tất cả gói
                </div>
                <span className="text-xs text-[var(--pv-muted)]">
                  Áp dụng tự động ngay khi sở hữu Vcoin
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/75 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-sky-500/12 border border-sky-500/25 text-sky-500 flex items-center justify-center shrink-0">
                      <PvIcon name="image" previewId="preview10" size={16} />
                    </span>
                    <div>
                      <div className="text-xs text-[var(--pv-muted)] font-medium">Luồng tạo ảnh</div>
                      <div className="text-sm font-extrabold text-[var(--pv-text)]">Không giới hạn</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                    ∞ Song song
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/75 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-violet-500/12 border border-violet-500/25 text-violet-500 flex items-center justify-center shrink-0">
                      <PvIcon name="video" previewId="preview10" size={16} />
                    </span>
                    <div>
                      <div className="text-xs text-[var(--pv-muted)] font-medium">Luồng tạo video</div>
                      <div className="text-sm font-extrabold text-[var(--pv-text)]">4 luồng</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-500 text-[10px] font-bold">
                    Tốc độ cao
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/75 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-cyan-500/12 border border-cyan-500/25 text-[var(--pv-accent-deep)] flex items-center justify-center shrink-0">
                      <PvIcon name="clock" previewId="preview10" size={16} />
                    </span>
                    <div>
                      <div className="text-xs text-[var(--pv-muted)] font-medium">Hàng chờ tự động</div>
                      <div className="text-sm font-extrabold text-[var(--pv-text)]">Không giới hạn</div>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[10px] font-bold">
                    ∞ Hàng đợi
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Quick Comparison Table ("So sánh nhanh", 18px title, 14px table body) */}
            <div className="space-y-3">
              <h2 className="pv-display text-lg font-semibold text-[var(--pv-text)]">So sánh nhanh</h2>
              <div className="tst-3d-frame rounded-2xl bg-[var(--pv-surface)] overflow-x-auto">
                <table className="w-full min-w-[780px] text-sm text-center border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--pv-border)]">
                      <th className="text-left px-5 py-4 text-xs font-medium text-[var(--pv-muted)] w-[22%]">
                        Tiêu chí
                      </th>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => {
                        const pkg = activePkgByTier[k];
                        const isPro = k === 'pro';
                        return (
                          <th
                            key={k}
                            className={`px-3 pb-3.5 pt-4 font-semibold ${
                              isPro
                                ? 'border-t-2 border-t-[var(--pv-accent)] bg-[var(--pv-accent)]/[0.06]'
                                : ''
                            }`}
                          >
                            <div className="text-[15px] font-semibold text-[var(--pv-text)]">{TIER_META[k].title}</div>
                            <div className="pv-display text-xl font-extrabold text-[var(--pv-text)] mt-0.5 tabular-nums">
                              {pkg ? `${Number(pkg.price).toLocaleString('vi-VN')}đ` : '—'}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--pv-border)]">
                    <tr>
                      <td className="text-left px-5 py-3 text-[var(--pv-muted)]">Vcoin nhận</td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => {
                        const pkg = activePkgByTier[k];
                        const total = pkg ? pkg.vcoin + getBonusVcoin(pkg.vcoin) : 0;
                        return (
                          <td
                            key={k}
                            className={`px-3 py-3 font-extrabold text-[var(--pv-accent-deep)] tabular-nums ${
                              k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                            }`}
                          >
                            {total ? `${total.toLocaleString('vi-VN')} VC` : '—'}
                          </td>
                        );
                      })}
                    </tr>
                    <tr>
                      <td className="text-left px-5 py-3 text-[var(--pv-muted)]">
                        <div>Luồng tạo ảnh</div>
                        <div className="text-xs opacity-75">Số lượt tạo ảnh chạy song song</div>
                      </td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => (
                        <td
                          key={k}
                          className={`px-3 py-3 font-bold text-[var(--pv-text)] ${
                            k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                          }`}
                        >
                          Không giới hạn
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="text-left px-5 py-3 text-[var(--pv-muted)]">
                        <div>Luồng tạo video</div>
                        <div className="text-xs opacity-75">Số lượt tạo video chạy song song</div>
                      </td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => (
                        <td
                          key={k}
                          className={`px-3 py-3 font-bold text-[var(--pv-text)] ${
                            k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                          }`}
                        >
                          4 luồng
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="text-left px-5 py-3 text-[var(--pv-muted)]">
                        <div>Hàng chờ</div>
                        <div className="text-xs opacity-75">Xếp hàng sẵn khi hết luồng</div>
                      </td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => (
                        <td
                          key={k}
                          className={`px-3 py-3 font-semibold text-[var(--pv-text)] ${
                            k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                          }`}
                        >
                          Không giới hạn
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="text-left px-5 py-3 text-[var(--pv-muted)]">Hiệu lực Vcoin</td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => (
                        <td
                          key={k}
                          className={`px-3 py-3 font-semibold text-[var(--pv-text)] ${
                            k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                          }`}
                        >
                          Không giới hạn
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-[var(--pv-panel)]/60">
                      <td colSpan={5} className="text-left px-5 py-2.5 text-xs font-bold text-[var(--pv-muted)]">
                        Tạo được khoảng
                      </td>
                    </tr>
                    {[
                      { label: 'Ảnh 3D 4K (GPT Image 2.6)', cost: 5 },
                      { label: 'Ảnh Nano Banana 3 / Pro', cost: 4 },
                      { label: 'Video AI (Grok / Seedance 5s)', cost: 15 },
                      { label: 'Video Motion Control 2.6', cost: 20 },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="text-left px-5 py-3 text-[var(--pv-muted)]">{row.label}</td>
                        {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => {
                          const pkg = activePkgByTier[k];
                          const total = pkg ? pkg.vcoin + getBonusVcoin(pkg.vcoin) : 0;
                          return (
                            <td
                              key={k}
                              className={`px-3 py-3 tabular-nums text-[var(--pv-text)] ${
                                k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                              }`}
                            >
                              {total ? Math.floor(total / row.cost).toLocaleString('vi-VN') : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 5. Collapsible Model Pricing Accordion */}
            <div className="tst-3d-frame rounded-2xl bg-[var(--pv-surface)] overflow-hidden">
              <button
                type="button"
                onClick={() => setModelAccordionOpen((p) => !p)}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--pv-panel)]/50 transition-colors"
              >
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="pv-display text-base font-bold text-[var(--pv-text)]">
                    Giá theo từng model
                  </span>
                  <span className="text-sm text-[var(--pv-muted)]">
                    Mỗi lượt tạo trừ bao nhiêu Vcoin, mỗi gói tạo được bao nhiêu
                  </span>
                </div>
                <PvIcon
                  name="chevronDown"
                  previewId="preview10"
                  size={18}
                  className={`text-[var(--pv-muted)] transition-transform ${modelAccordionOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {modelAccordionOpen && (
                <div className="pv-slide-down border-t border-[var(--pv-border)] p-5 space-y-4">
                  <div className="inline-flex gap-1 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-1">
                    {[
                      { id: 'image' as const, label: 'Ảnh 3D' },
                      { id: 'video' as const, label: 'Video AI' },
                      { id: 'motion' as const, label: 'Motion Control' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setModelCategoryTab(cat.id)}
                        className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                          modelCategoryTab === cat.id
                            ? 'bg-[var(--pv-surface)] text-[var(--pv-accent-deep)] shadow-sm'
                            : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="divide-y divide-[var(--pv-border)] text-sm border border-[var(--pv-border)] rounded-xl overflow-hidden">
                    {MODEL_PRICING_ROWS[modelCategoryTab].map((m) => (
                      <div key={m.name} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="font-bold text-[var(--pv-text)]">{m.name}</span>
                          {m.badge && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                              {m.badge}
                            </span>
                          )}
                        </div>
                        <span className="pv-mono font-extrabold text-[var(--pv-accent-deep)]">
                          {m.cost} {m.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 6. Competitor Comparison Table ("So với các nền tảng khác", 18px title, 14px table body) */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <h2 className="pv-display text-lg font-semibold text-[var(--pv-text)]">
                  So với các nền tảng khác
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                  Số liệu tham khảo
                </span>
              </div>

              <div className="tst-3d-frame rounded-2xl bg-[var(--pv-surface)] overflow-x-auto">
                <table className="w-full min-w-[780px] text-sm text-center border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--pv-border)]">
                      <th className="text-left px-5 py-3.5 text-xs font-medium text-[var(--pv-muted)]">Tiêu chí</th>
                      <th className="px-3 py-3.5 text-[15px] font-extrabold text-[var(--pv-accent-deep)] border-t-2 border-t-[var(--pv-accent)] bg-[var(--pv-accent)]/[0.08]">
                        Audition AI
                      </th>
                      <th className="px-3 py-3.5 text-[15px] font-semibold text-[var(--pv-text)]">Higgsfield</th>
                      <th className="px-3 py-3.5 text-[15px] font-semibold text-[var(--pv-text)]">Magnific</th>
                      <th className="px-3 py-3.5 text-[15px] font-semibold text-[var(--pv-text)]">Runway</th>
                      <th className="px-3 py-3.5 text-[15px] font-semibold text-[var(--pv-text)]">Kling</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--pv-border)]">
                    {[
                      ['Gói khởi điểm', 'Từ 10.000đ', '$9 / tháng', '$39 / tháng', '$15 / tháng', '$10 / tháng'],
                      ['Tối ưu nhân vật Audition 3D', 'Chuyên biệt', '—', '—', '—', '—'],
                      ['Chạy cùng lúc tối đa', '10 luồng', '2–8', '—', '1–3', '1–4'],
                      ['Thanh toán VND, QR SePay 24/7', '✓', '—', '—', '—', '—'],
                      ['Giao diện & hỗ trợ tiếng Việt', '✓', '—', '—', '—', '—'],
                      ['Hoàn tiền tự động khi lỗi', '✓', '—', '—', '—', '—'],
                    ].map(([criteria, ...cols]) => (
                      <tr key={criteria}>
                        <td className="text-left px-5 py-3 text-[var(--pv-muted)]">{criteria}</td>
                        {cols.map((val, idx) => (
                          <td
                            key={idx}
                            className={`px-3 py-3 ${
                              idx === 0
                                ? 'bg-[var(--pv-accent)]/[0.08] font-bold text-[var(--pv-text)]'
                                : 'text-[var(--pv-muted)]'
                            }`}
                          >
                            {val === '✓' ? (
                              <span
                                className={`inline-flex w-5 h-5 rounded-full items-center justify-center text-xs ${
                                  idx === 0
                                    ? 'bg-[var(--pv-accent)] text-[#03151c]'
                                    : 'bg-[var(--pv-border)] text-[var(--pv-text)]'
                                }`}
                              >
                                ✓
                              </span>
                            ) : (
                              val
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-[var(--pv-muted)]">
                Giá đối thủ quy đổi tham khảo ~26.000đ mỗi USD, tổng hợp từ bảng giá công khai của từng nền tảng.
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: MÃ GIẢM GIÁ */}
        {pricingTab === 'giftcodes' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableGiftcodes.length === 0 ? (
              <div className="col-span-full rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-8 text-center text-sm text-[var(--pv-muted)]">
                Hiện chưa có mã giảm giá khả dụng cho tài khoản của bạn.
              </div>
            ) : (
              availableGiftcodes.map((code) => {
                const remUser = Number(code.remainingPerUser ?? code.maxPerUser ?? 1);
                const maxUser = Number(code.maxPerUser ?? 1);
                const remGlobal = Number(code.remainingCount ?? 0);
                const totalGlobal = Number(code.totalLimit ?? 0);
                const isApplied = activeAppliedOffer?.code === code.code;
                return (
                  <div
                    key={code.id || code.code}
                    className={`rounded-xl border p-5 space-y-3 ${
                      isApplied
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-[var(--pv-border)] bg-[var(--pv-surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="pv-mono text-base font-extrabold text-[var(--pv-accent-deep)]">{code.code}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                        -{code.discountPercent}%
                      </span>
                    </div>
                    <p className="text-sm text-[var(--pv-muted)]">
                      Giảm {code.discountPercent}% trực tiếp khi thanh toán gói Vcoin.
                    </p>
                    <div className="text-xs text-[var(--pv-muted)] space-y-0.5">
                      <div>
                        Lượt còn lại của bạn: <strong className="text-[var(--pv-text)]">{remUser}/{maxUser}</strong>
                      </div>
                      {totalGlobal > 0 && (
                        <div>
                          Tổng lượt hệ thống còn: <strong className="text-[var(--pv-text)]">{remGlobal}/{totalGlobal}</strong>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedGiftcode(code.code);
                        setPricingTab('credits');
                        notify(`Đã áp dụng mã ${code.code} (-${code.discountPercent}%)!`, 'success');
                      }}
                      className="w-full h-9 rounded-xl tst-btn-cyan text-xs font-extrabold cursor-pointer"
                    >
                      {isApplied ? 'Đang áp dụng ✓' : 'Áp dụng ngay'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: THEO MODEL */}
        {pricingTab === 'models' && (
          <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--pv-border)] font-bold text-base text-[var(--pv-text)]">
              Bảng giá tham khảo theo từng Model AI
            </div>
            <div className="divide-y divide-[var(--pv-border)] text-sm">
              {[
                ...MODEL_PRICING_ROWS.image,
                ...MODEL_PRICING_ROWS.video,
                ...MODEL_PRICING_ROWS.motion,
              ].map((row) => (
                <div key={row.name} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div className="font-semibold text-[var(--pv-text)]">{row.name}</div>
                  <span className="pv-mono font-extrabold text-[var(--pv-accent-deep)]">
                    {row.cost} {row.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unapplied Giftcode Warning Modal */}
      {selectedPackage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pv-root pv-theme-10 fixed inset-0 z-[150] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
            data-pv-mode={document.querySelector('.pv-theme-10')?.getAttribute('data-pv-mode') || 'light'}
            onClick={() => !loading && setSelectedPackage(null)}
          >
            <div
              className="pv-modal-pop rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] w-full max-w-lg p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--pv-border)] pb-3">
                <div className="flex items-start gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center justify-center shrink-0 mt-0.5">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="w-5 h-5">
                      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </span>
                  <div>
                    <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                      Bạn chưa áp dụng mã giảm giá!
                    </h3>
                    <p className="text-xs text-[var(--pv-muted)] mt-0.5">
                      Đang có <strong>{availableGiftcodes.length}</strong> mã giảm giá khả dụng cho gói{' '}
                      <strong className="text-[var(--pv-text)]">{selectedPackage.name}</strong> (
                      {selectedPackage.price.toLocaleString('vi-VN')}đ).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setSelectedPackage(null)}
                  className="text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer p-1"
                >
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>

              <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {availableGiftcodes.map((offer) => {
                  const discountedPrice = Math.max(
                    0,
                    selectedPackage.price - Math.floor((selectedPackage.price * offer.discountPercent) / 100)
                  );
                  return (
                    <div
                      key={offer.id || offer.code}
                      className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="pv-mono text-xs font-extrabold text-[var(--pv-text)]">
                            {offer.code}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/35 text-amber-500 text-[10.5px] font-extrabold">
                            -{offer.discountPercent}%
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[var(--pv-text)]">
                          Giảm trực tiếp {offer.discountPercent}% vào gói nạp
                        </div>
                        <div className="text-[11px] text-[var(--pv-muted)]">
                          Chỉ còn{' '}
                          <strong className="text-[#0ea5ad] pv-mono">
                            {discountedPrice.toLocaleString('vi-VN')}đ
                          </strong>{' '}
                          <span className="line-through opacity-75">
                            {selectedPackage.price.toLocaleString('vi-VN')}đ
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          setAppliedGiftcode(offer.code);
                          void handleCheckout(selectedPackage, offer.code);
                        }}
                        className="tst-btn-cyan shrink-0 px-3.5 py-2 text-xs font-extrabold disabled:opacity-60 cursor-pointer"
                      >
                        {loading ? 'Đang mở...' : 'Áp dụng & Nạp'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--pv-border)] flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setSelectedPackage(null)}
                  className="px-4 py-2 rounded-xl border border-[var(--pv-border)] text-xs font-semibold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCheckout(selectedPackage)}
                  className="px-4 py-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold text-[var(--pv-text)] hover:border-[#0ea5ad] disabled:opacity-60 cursor-pointer"
                >
                  {loading ? 'Đang chuyển SePay...' : 'Nạp không dùng mã →'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
