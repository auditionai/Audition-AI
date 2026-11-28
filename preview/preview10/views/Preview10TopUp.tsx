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

export const Preview10TopUp: React.FC<Preview10TopUpProps> = ({ onNavigate }) => {
  const { notify } = useNotification();
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<PromotionCampaign | null>(null);
  const [topupGiftcodes, setTopupGiftcodes] = useState<TopupGiftcodeOffer[]>([]);
  const [selectedPackage, setSelectedPackage] = useState<CreditPackage | null>(null);
  const [giftcodeInput, setGiftcodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [pricingTab, setPricingTab] = useState<'credits' | 'giftcodes' | 'models'>('credits');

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

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Top Toolbar (matching tramsangtao.com/pricing) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
            {[
              { id: 'credits' as const, label: 'Trả theo Vcoin' },
              { id: 'giftcodes' as const, label: `Ưu đãi (${availableGiftcodes.length})` },
              { id: 'models' as const, label: 'Giá theo model' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPricingTab(t.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  pricingTab === t.id
                    ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                    : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--pv-muted)]">
            Mua Vcoin một lần, dùng cho mọi model Ảnh 3D, Video AI và Motion Control.
            {activeCampaign && (
              <strong className="text-[var(--pv-accent-deep)] ml-1.5">
                Đang tặng +{activeCampaign.bonusPercent}% Vcoin ({activeCampaign.name})!
              </strong>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('guide')}
            className="px-4 py-2 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)]"
          >
            Hướng dẫn nạp QR
          </button>
        </div>
      </div>

      {pricingTab === 'credits' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {packages.map((pkg, idx) => {
            const isPopular = Boolean(pkg.isPopular) || idx === 2;
            const bonusVcoin = activeCampaign ? Math.floor((pkg.vcoin * activeCampaign.bonusPercent) / 100) : 0;
            const totalVcoin = pkg.vcoin + bonusVcoin;
            return (
              <div
                key={pkg.id}
                className={`tst-card rounded-3xl p-6 flex flex-col justify-between gap-6 relative transition-transform hover:-translate-y-1 ${
                  isPopular ? 'border-2 border-[var(--pv-accent)]' : ''
                }`}
              >
                {isPopular && (
                  <span className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-[var(--pv-accent)] text-[#03151c] text-[10px] font-extrabold uppercase">
                    Được chọn nhiều nhất
                  </span>
                )}

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[var(--pv-text)]">{pkg.name}</span>
                    {bonusVcoin > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                        +{activeCampaign?.bonusPercent}%
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="pv-display text-3xl font-extrabold text-[var(--pv-text)]">
                      {Number(pkg.price).toLocaleString('vi-VN')}đ
                    </div>
                    <div className="text-xs font-bold text-[var(--pv-accent-deep)] mt-1">
                      Nhận {totalVcoin.toLocaleString('vi-VN')} Vcoin
                      {bonusVcoin > 0 && ` (gồm +${bonusVcoin} tặng)`}
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-[var(--pv-muted)] border-t border-[var(--pv-border)] pt-3">
                    <li>✓ ~{Math.floor(totalVcoin / 5).toLocaleString('vi-VN')} ảnh 3D chuẩn 4K</li>
                    <li>✓ ~{Math.floor(totalVcoin / 15).toLocaleString('vi-VN')} video AI điện ảnh</li>
                    <li>✓ Nạp tự động SePay QR 24/7</li>
                    <li>✓ Hoàn Vcoin nếu render lỗi</li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPackage(pkg);
                    setGiftcodeInput(availableGiftcodes[0]?.code || '');
                  }}
                  className={isPopular ? 'tst-btn-cyan w-full py-3 text-xs' : 'tst-btn-teal w-full py-3 text-xs'}
                >
                  Mua ngay →
                </button>
              </div>
            );
          })}
        </div>
      )}

      {pricingTab === 'giftcodes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {availableGiftcodes.length === 0 ? (
            <div className="col-span-full tst-card rounded-3xl p-8 text-center text-sm text-[var(--pv-muted)]">
              Hiện chưa có mã giảm giá khả dụng cho tài khoản của bạn.
            </div>
          ) : (
            availableGiftcodes.map((code) => (
              <div key={code.code} className="tst-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="pv-mono text-sm font-extrabold text-[var(--pv-accent-deep)]">{code.code}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                    -{code.discountPercent}%
                  </span>
                </div>
                <p className="text-xs text-[var(--pv-muted)]">
                  Giảm {code.discountPercent}% trực tiếp khi thanh toán gói Vcoin.
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {pricingTab === 'models' && (
        <div className="tst-card rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--pv-border)] font-extrabold text-sm text-[var(--pv-text)]">
            Bảng giá tham khảo theo từng Model AI
          </div>
          <div className="divide-y divide-[var(--pv-border)] text-xs">
            {[
              { name: 'Ảnh Đơn / Couple / Squad (GPT Image 2 / Flare)', spec: '1K / 2K / 4K', cost: 'Từ 5 Vcoin' },
              { name: 'Nano Banana 2 / Pro', spec: '1K / 2K / 4K', cost: 'Từ 4 Vcoin' },
              { name: 'Video AI (Grok / Seedance / Kling)', spec: '480P / 720P / 1080P · 5–10s', cost: 'Từ 15 Vcoin' },
              { name: 'Motion Control 2.6 / 3.0', spec: '720P / 1080P · Vũ đạo 3–30s', cost: 'Từ 20 Vcoin' },
            ].map((row) => (
              <div key={row.name} className="px-6 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-[var(--pv-text)]">{row.name}</div>
                  <div className="text-[11px] text-[var(--pv-muted)]">{row.spec}</div>
                </div>
                <span className="pv-mono font-extrabold text-[var(--pv-accent-deep)]">{row.cost}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {selectedPackage &&
        createPortal(
          <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSelectedPackage(null)}>
            <div className="pv-root pv-theme-10 tst-card rounded-3xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-[var(--pv-border)] pb-3">
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                  Xác nhận nạp {selectedPackage.name}
                </h3>
                <button type="button" onClick={() => setSelectedPackage(null)} className="text-[var(--pv-muted)]">
                  <PvIcon name="close" previewId="preview10" size={16} />
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--pv-panel)] border border-[var(--pv-border)] space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--pv-muted)]">Số Vcoin nhận:</span>
                  <strong className="text-[var(--pv-accent-deep)]">{selectedPackage.vcoin.toLocaleString('vi-VN')} VC</strong>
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
                    ).toLocaleString('vi-VN')}đ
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)] outline-none"
                />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleCheckout(selectedPackage, giftcodeInput.trim() || undefined)}
                className="tst-btn-cyan w-full py-3.5 text-xs disabled:opacity-60"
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
