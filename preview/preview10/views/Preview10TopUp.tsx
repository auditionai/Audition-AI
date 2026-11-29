import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CreditPackage, PromotionCampaign, ViewId } from '../../../types';
import {
  createPaymentLink,
  getActivePromotion,
  getPackages,
  getTopupGiftcodes,
  TopupGiftcodeOffer,
  updateLastActive,
} from '../../../services/economyService';
import { useNotification } from '../../../components/NotificationSystem';
import { PvIcon } from '../../shared/PreviewIcons';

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
    { name: 'Nano Banana 2.1 / Pro (4K Audition)', cost: 4, unit: 'Vcoin / ảnh' },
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
  const [loading, setLoading] = useState(false);

  const [pricingTab, setPricingTab] = useState<'credits' | 'giftcodes' | 'models'>('credits');
  const [tierSelection, setTierSelection] = useState<Record<TierKey, string>>({
    starter: '',
    pro: '',
    business: '',
    enterprise: '',
  });
  const [calcImages, setCalcImages] = useState<number>(0);
  const [calcVideos, setCalcVideos] = useState<number>(0);
  const [modelAccordionOpen, setModelAccordionOpen] = useState<boolean>(false);
  const [modelCategoryTab, setModelCategoryTab] = useState<'image' | 'video' | 'motion'>('image');

  useEffect(() => {
    void getPackages().then(setPackages);
    void getActivePromotion().then(setActiveCampaign);
    void getTopupGiftcodes().then(setTopupGiftcodes).catch(() => setTopupGiftcodes([]));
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

  const neededVcoin = calcImages * 5 + calcVideos * 15;
  const recommendedTier: TierKey | null = useMemo(() => {
    if (neededVcoin <= 0) return null;
    const keys: TierKey[] = ['starter', 'pro', 'business', 'enterprise'];
    for (const k of keys) {
      const list = tierGroups[k];
      if (list.some((p) => p.vcoin >= neededVcoin)) return k;
    }
    return 'enterprise';
  }, [neededVcoin, tierGroups]);

  const handleCheckout = async (pkg: CreditPackage, code?: string) => {
    setLoading(true);
    updateLastActive();
    try {
      const tx = await createPaymentLink(pkg.id, code);
      if (tx.checkoutUrl) {
        window.location.href = tx.checkoutUrl;
      } else {
        setSelectedPackage(null);
        onNavigate('payment_gateway', tx);
      }
    } catch (err: any) {
      notify(err?.message || 'Không thể khởi tạo thanh toán. Vui lòng thử lại.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const openBuyModal = (pkg: CreditPackage | null) => {
    if (!pkg) return;
    setSelectedPackage(pkg);
    setGiftcodeInput(availableGiftcodes[0]?.code || '');
  };

  const getBonusVcoin = (vcoin: number) =>
    activeCampaign ? Math.floor((vcoin * activeCampaign.bonusPercent) / 100) : 0;

  return (
    /* Outer px-4 sm:px-6 matches tramsangtao.com/pricing so inner max-w-[1368px] gives exact 330px cards at 1920x1080 */
    <div className="w-full px-4 sm:px-6 py-6">
      <div className="w-full max-w-[1368px] mx-auto space-y-6">
        {/* 1. Top Control Bar (46px pill group, 14px typography, single horizontal row) */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div
              role="group"
              className="inline-flex shrink-0 gap-1 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-1"
            >
              {[
                { id: 'credits' as const, label: 'Trả theo Vcoin' },
                { id: 'giftcodes' as const, label: `Mã giảm giá (${availableGiftcodes.length})` },
                { id: 'models' as const, label: 'Theo model' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPricingTab(t.id)}
                  className={`h-9 px-4 rounded-lg text-sm font-semibold transition-colors ${
                    pricingTab === t.id
                      ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/30'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <p className="text-sm text-[var(--pv-muted)]">
              Mua Vcoin một lần, dùng cho mọi model.
              {activeCampaign && (
                <strong className="text-[var(--pv-accent-deep)] ml-1.5">
                  Đang tặng +{activeCampaign.bonusPercent}% Vcoin ({activeCampaign.name})!
                </strong>
              )}
            </p>
          </div>

          <div className="flex items-center gap-5 text-sm font-semibold">
            <button
              type="button"
              onClick={() => onNavigate('guide')}
              className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 hover:underline"
            >
              <PvIcon name="gift" previewId="preview10" size={16} />
              <span>Nhận Vcoin miễn phí</span>
            </button>
            <button
              type="button"
              onClick={() => setPricingTab('giftcodes')}
              className="inline-flex items-center gap-1.5 text-[var(--pv-muted)] hover:text-[var(--pv-text)] font-medium"
            >
              <PvIcon name="coins" previewId="preview10" size={16} />
              <span>Có mã giảm giá?</span>
            </button>
          </div>
        </div>

        {/* TAB 1: TRẢ THEO VCOIN */}
        {pricingTab === 'credits' && (
          <div className="space-y-7">
            {/* 2. 4-Column Pricing Cards Grid (330px each at 1920x1080, 1:1 tramsangtao.com/pricing typography + hover/beam) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-3">
              {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((tierKey, tierIdx) => {
                const meta = TIER_META[tierKey];
                const list = tierGroups[tierKey];
                const pkg = activePkgByTier[tierKey];
                const baseVcoin = pkg?.vcoin ?? 0;
                const bonusVcoin = getBonusVcoin(baseVcoin);
                const totalVcoin = baseVcoin + bonusVcoin;
                const isPro = Boolean(meta.isPopular);
                const isRecommended = recommendedTier === tierKey;

                return (
                  <div
                    key={tierKey}
                    style={{ '--i': tierIdx } as React.CSSProperties}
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
                        e.currentTarget.style.setProperty('--ty', '-8px');
                        e.currentTarget.style.setProperty('--sc', '1.012');
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.setProperty('--rx', '0deg');
                        e.currentTarget.style.setProperty('--ry', '0deg');
                        e.currentTarget.style.setProperty('--ty', '0px');
                        e.currentTarget.style.setProperty('--sc', '1');
                      }}
                      className={`group/card relative isolate w-full tst-3d-tilt rounded-2xl p-5 flex flex-col ${
                        isPro
                          ? 'plan-beam border-2 border-[var(--pv-accent)]/75 bg-[var(--pv-surface)] bg-[linear-gradient(180deg,rgba(34,211,238,0.18)_0%,rgba(34,211,238,0.06)_38%,transparent_68%)] shadow-[0_0_0_4px_rgba(34,211,238,0.14),0_24px_56px_-16px_rgba(34,211,238,0.48),inset_0_1px_0_rgba(255,255,255,0.9)] hover:border-[var(--pv-accent)] hover:shadow-[0_0_0_5px_rgba(34,211,238,0.22),0_34px_76px_-18px_rgba(34,211,238,0.7)]'
                          : isRecommended
                          ? 'tst-3d-frame border-amber-400 bg-[var(--pv-surface)] shadow-[0_12px_32px_-8px_rgba(245,184,51,0.28)] hover:border-amber-400 hover:shadow-[0_28px_60px_-18px_rgba(245,184,51,0.55)]'
                          : 'tst-3d-frame bg-[var(--pv-surface)] hover:shadow-[0_30px_64px_-22px_rgba(34,211,238,0.58),0_12px_26px_-8px_rgba(15,23,42,0.16)]'
                      }`}
                    >
                    {/* Top-left badge ONLY on Pro (exact 12px font, leading-4, py-1 px-3) */}
                    {isPro && (
                      <span className="pv-badge-float absolute -top-3 left-5 rounded-full bg-[var(--pv-accent)] text-[#03151c] px-3 py-1 text-xs font-semibold leading-4 shadow-sm z-10">
                        Được chọn nhiều nhất
                      </span>
                    )}

                    {/* Top-right 62x62 circular Amber badge rotated 8deg */}
                    {(activeCampaign || tierKey !== 'starter') && (
                      <span className="absolute -top-4 right-4 w-[62px] h-[62px] rotate-[8deg] rounded-full bg-[#f5b833] text-[#2a1e00] flex flex-col items-center justify-center leading-tight shadow-md text-center select-none">
                        {activeCampaign ? (
                          <>
                            <span className="text-[15px] font-extrabold leading-none">
                              +{activeCampaign.bonusPercent}%
                            </span>
                            <span className="text-[9px] font-extrabold uppercase tracking-tight mt-0.5">TẶNG</span>
                          </>
                        ) : (
                          <>
                            <span className="text-[11px] font-extrabold uppercase leading-none">{meta.badgeTop}</span>
                            <span className="text-[8px] font-bold uppercase tracking-tight mt-0.5">
                              {meta.badgeBottom}
                            </span>
                          </>
                        )}
                      </span>
                    )}

                    {/* Tier Name */}
                    <div className="flex items-center gap-2 text-[17px] font-semibold leading-snug text-[var(--pv-text)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--pv-accent)]" />
                      <span>{meta.title}</span>
                    </div>

                    {/* Big Price (36px font-extrabold) */}
                    <div className="mt-2.5 pv-display text-[36px] font-extrabold tracking-[-0.025em] tabular-nums text-[var(--pv-text)] leading-[1.15]">
                      {pkg ? `${Number(pkg.price).toLocaleString('vi-VN')}đ` : 'Đang tải...'}
                    </div>

                    {/* Credit & Concurrency Inner Box */}
                    <div
                      className={`mt-4 rounded-xl border p-4 space-y-3 ${
                        isPro
                          ? 'border-[var(--pv-accent)]/40 bg-[var(--pv-accent)]/[0.09]'
                          : 'border-[var(--pv-border)] bg-[var(--pv-panel)]/75'
                      }`}
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="pv-display text-[28px] font-bold leading-none tabular-nums text-[var(--pv-text)]">
                          {totalVcoin.toLocaleString('vi-VN')}
                        </span>
                        <span className="text-sm font-medium text-[var(--pv-muted)]">
                          Vcoin {bonusVcoin > 0 ? `(+${bonusVcoin})` : ''}
                        </span>
                      </div>

                      {/* Sub-package selector pills if tier has >1 real package */}
                      {list.length > 1 && (
                        <div className="flex items-center gap-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)] p-1">
                          {list.map((subPkg) => {
                            const active = pkg?.id === subPkg.id;
                            return (
                              <button
                                key={subPkg.id}
                                type="button"
                                onClick={() => setTierSelection((prev) => ({ ...prev, [tierKey]: subPkg.id }))}
                                className={`flex-1 py-1 px-2 rounded-full text-xs font-bold tabular-nums transition-colors ${
                                  active
                                    ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/35'
                                    : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                                }`}
                              >
                                {subPkg.vcoin.toLocaleString('vi-VN')} VC
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Concurrency & Queue Meter (28px thread number + 8px bars + 14px label) */}
                      <div className="space-y-2 pt-0.5">
                        <div className="flex items-baseline gap-2">
                          <PvIcon name="zap" previewId="preview10" size={16} className="text-[var(--pv-accent-deep)] self-center" />
                          <strong className="pv-display text-[28px] font-bold leading-none tabular-nums text-[var(--pv-text)]">
                            {meta.threads}
                          </strong>
                          <span className="text-sm font-medium text-[var(--pv-muted)]">luồng cùng lúc</span>
                        </div>
                        <div className="grid grid-cols-10 gap-[3px] h-2">
                          {Array.from({ length: meta.maxThreads }).map((_, i) => (
                            <span
                              key={i}
                              style={{ '--i': tierIdx, '--s': i } as React.CSSProperties}
                              className={`h-2 rounded-full plan-seg ${
                                i < meta.threads ? 'bg-[var(--pv-accent)]' : 'bg-[var(--pv-border)]'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5 text-[13.5px] text-[var(--pv-muted)]">
                          <PvIcon name="clock" previewId="preview10" size={14} />
                          <strong className="text-[var(--pv-text)] font-bold">{meta.queue}</strong>
                          <span>lượt chờ tự động</span>
                        </div>
                      </div>
                    </div>

                    {/* Estimated Outputs (13.5px header, 15px list items) */}
                    <div className="mt-4 space-y-2">
                      <div className="text-[13.5px] font-medium text-[var(--pv-muted)]">Tạo được khoảng</div>
                      <ul className="space-y-1.5 text-[15px] leading-snug text-[var(--pv-text)] tabular-nums">
                        <li>
                          <strong className="font-bold">{Math.floor(totalVcoin / 5).toLocaleString('vi-VN')}</strong>{' '}
                          <span className="text-[var(--pv-muted)]">ảnh 3D chuẩn 4K</span>
                        </li>
                        <li>
                          <strong className="font-bold">{Math.floor(totalVcoin / 4).toLocaleString('vi-VN')}</strong>{' '}
                          <span className="text-[var(--pv-muted)]">ảnh Nano Banana 2.1</span>
                        </li>
                        <li>
                          <strong className="font-bold">{Math.floor(totalVcoin / 15).toLocaleString('vi-VN')}</strong>{' '}
                          <span className="text-[var(--pv-muted)]">video AI Grok / Seedance</span>
                        </li>
                        <li>
                          <strong className="font-bold">{Math.floor(totalVcoin / 20).toLocaleString('vi-VN')}</strong>{' '}
                          <span className="text-[var(--pv-muted)]">video Motion Control 5s</span>
                        </li>
                      </ul>
                    </div>

                    {/* Value / Upgrade Callout Box */}
                    <div className="mt-4 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-sunken)]/70 p-3.5 space-y-1">
                      {tierKey === 'starter' ? (
                        <p className="text-[14px] leading-snug text-[var(--pv-muted)]">
                          ↗ Gợi ý: Chọn gói <strong className="text-[var(--pv-text)]">Pro</strong> để có đủ Vcoin kết
                          hợp cả Ảnh 3D &amp; Video AI.
                        </p>
                      ) : (
                        <>
                          <div className="text-[13.5px] font-medium text-[var(--pv-muted)]">Nạp &amp; Quy đổi</div>
                          <div className="text-[20px] font-extrabold leading-tight text-amber-600 dark:text-amber-400">
                            SePay QR 24/7
                          </div>
                          <div className="text-[14px] text-[var(--pv-muted)]">
                            Nhận ngay <strong className="text-[var(--pv-text)]">{totalVcoin.toLocaleString('vi-VN')} VC</strong> vào ví
                          </div>
                        </>
                      )}
                    </div>

                    {/* Perks List (13.5px header, 15px list items) */}
                    <div className="mt-4 space-y-2 mb-5">
                      <div className="text-[13.5px] font-medium text-[var(--pv-muted)]">Quyền lợi</div>
                      <ul className="space-y-2 text-[15px] leading-snug">
                        {meta.perks.map((perk) => (
                          <li key={perk.label} className="flex items-center gap-2 text-[var(--pv-text)]">
                            <PvIcon
                              name="check"
                              previewId="preview10"
                              size={15}
                              className="text-[var(--pv-accent-deep)] shrink-0"
                            />
                            <span className={perk.highlight ? 'font-bold' : 'text-[var(--pv-muted)]'}>
                              {perk.label}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Outline Cyan CTA -> Amber on Card Hover + Shine on Pro (46px height, 15px bold) */}
                    <button
                      type="button"
                      disabled={!pkg}
                      onClick={() => openBuyModal(pkg)}
                      className={`mt-auto h-[46px] w-full rounded-xl border border-[var(--pv-accent)]/50 bg-transparent text-[var(--pv-accent-deep)] font-bold text-[15px] transition-[background-color,border-color,color,filter,transform,box-shadow] duration-200 enabled:hover:-translate-y-px enabled:hover:brightness-110 enabled:active:translate-y-0 enabled:active:scale-[0.98] enabled:group-hover/card:border-transparent enabled:group-hover/card:bg-[#F5B833] enabled:group-hover/card:text-[#2A1E00] enabled:group-hover/card:shadow-[0_10px_26px_-10px_rgba(245,184,51,0.75)] disabled:opacity-50 ${
                        isPro
                          ? 'plan-shine after:opacity-0 after:transition-opacity after:duration-200 enabled:group-hover/card:after:opacity-100 enabled:focus-visible:after:opacity-100'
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

            {/* 3. Interactive Package Calculator Bar */}
            <div className="tst-3d-frame rounded-2xl bg-[var(--pv-surface)] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="inline-flex items-center gap-2 font-semibold text-[var(--pv-text)]">
                  <PvIcon name="sparkles" previewId="preview10" size={16} className="text-[var(--pv-accent-deep)]" />
                  Chưa biết chọn gói nào?
                </span>
                <span className="text-[var(--pv-muted)]">Tôi định tạo khoảng</span>
                <input
                  type="number"
                  min={0}
                  value={calcImages}
                  onChange={(e) => setCalcImages(Math.max(0, Number(e.target.value) || 0))}
                  className="w-20 px-3 py-1.5 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] text-center text-sm font-bold text-[var(--pv-text)] tabular-nums outline-none focus:border-[var(--pv-accent)]"
                />
                <span className="text-[var(--pv-muted)]">ảnh và</span>
                <input
                  type="number"
                  min={0}
                  value={calcVideos}
                  onChange={(e) => setCalcVideos(Math.max(0, Number(e.target.value) || 0))}
                  className="w-20 px-3 py-1.5 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-panel)] text-center text-sm font-bold text-[var(--pv-text)] tabular-nums outline-none focus:border-[var(--pv-accent)]"
                />
                <span className="text-[var(--pv-muted)]">video 5 giây</span>
                {neededVcoin > 0 && recommendedTier && (
                  <span className="px-3 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-xs font-bold">
                    Cần ~{neededVcoin} VC → Gợi ý gói {TIER_META[recommendedTier].title}
                  </span>
                )}
              </div>
              <span className="text-xs text-[var(--pv-muted)]">
                Tính theo Ảnh 3D (5 Vcoin/ảnh) và Video AI (15 Vcoin/video).
              </span>
            </div>

            {/* 4. Quick Comparison Table ("So sánh nhanh", 18px title, 14px table body) */}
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
                        <div>Luồng cùng lúc</div>
                        <div className="text-xs opacity-75">Số lượt tạo chạy song song</div>
                      </td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => (
                        <td
                          key={k}
                          className={`px-3 py-3 font-bold text-[var(--pv-text)] ${
                            k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                          }`}
                        >
                          {TIER_META[k].threads}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="text-left px-5 py-3 text-[var(--pv-muted)]">
                        <div>Lượt chờ tự động</div>
                        <div className="text-xs opacity-75">Xếp hàng sẵn khi hết luồng</div>
                      </td>
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => (
                        <td
                          key={k}
                          className={`px-3 py-3 font-semibold text-[var(--pv-text)] ${
                            k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''
                          }`}
                        >
                          {TIER_META[k].queue}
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
                      { label: 'Ảnh Nano Banana 2.1 / Pro', cost: 4 },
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
                    <tr>
                      <td className="px-5 py-4" />
                      {(['starter', 'pro', 'business', 'enterprise'] as TierKey[]).map((k) => {
                        const pkg = activePkgByTier[k];
                        return (
                          <td
                            key={k}
                            className={`px-3 py-4 ${k === 'pro' ? 'bg-[var(--pv-accent)]/[0.06]' : ''}`}
                          >
                            <button
                              type="button"
                              disabled={!pkg}
                              onClick={() => openBuyModal(pkg)}
                              className="h-10 px-7 rounded-full border border-[var(--pv-accent)]/55 text-sm font-bold text-[var(--pv-text)] hover:bg-[#f5b833] hover:text-[#2a1e00] hover:border-[#f5b833] transition-colors"
                            >
                              Mua ngay
                            </button>
                          </td>
                        );
                      })}
                    </tr>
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
              availableGiftcodes.map((code) => (
                <div
                  key={code.code}
                  className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-5 space-y-2"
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
                </div>
              ))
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

      {/* Checkout Modal */}
      {selectedPackage &&
        createPortal(
          <div
            className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setSelectedPackage(null)}
          >
            <div
              className="pv-root pv-theme-10 pv-modal-pop rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-surface)] w-full max-w-md p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[var(--pv-border)] pb-3">
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                  Xác nhận nạp {selectedPackage.name}
                </h3>
                <button type="button" onClick={() => setSelectedPackage(null)} className="text-[var(--pv-muted)]">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>

              <div className="p-4 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--pv-muted)]">Số Vcoin nhận:</span>
                  <strong className="text-[var(--pv-accent-deep)]">
                    {(selectedPackage.vcoin + getBonusVcoin(selectedPackage.vcoin)).toLocaleString('vi-VN')} VC
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--pv-muted)]">Thanh toán:</span>
                  <strong className="text-[var(--pv-text)]">
                    {Math.max(
                      0,
                      selectedPackage.price -
                        (selectedOffer?.status === 'available'
                          ? Math.floor((selectedPackage.price * selectedOffer.discountPercent) / 100)
                          : 0)
                    ).toLocaleString('vi-VN')}
                    đ
                  </strong>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--pv-text)]">Mã giảm giá (tùy chọn)</label>
                <input
                  type="text"
                  value={giftcodeInput}
                  onChange={(e) => setGiftcodeInput(e.target.value)}
                  placeholder="Nhập mã giftcode..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-sm text-[var(--pv-text)] outline-none"
                />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleCheckout(selectedPackage, giftcodeInput.trim() || undefined)}
                className="tst-btn-cyan w-full py-3.5 text-sm disabled:opacity-60"
              >
                {loading ? 'Đang tạo mã QR SePay...' : 'Thanh toán QR SePay 24/7 →'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
