import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Feature, ViewId } from '../../../types';
import { PvIcon } from '../../shared/PreviewIcons';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getModelPricing,
  getTstServerAvailabilityConfig,
  getUserProfile,
  type ModelPricing,
} from '../../../services/economyService';
import {
  getProviderQueueStats,
  useActiveQueueProvider,
  useConcurrency,
} from '../../../services/concurrencyService';
import { uploadFileToR2 } from '../../../services/storageService';
import { enqueueServerJob } from '../../../services/serverQueueService';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getMotionCostBreakdown,
  sanitizePricingEntriesWithRuntimeModels,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import type { MotionGenerateRecipePayload } from '../../../shared/queueRecipes';

interface Preview10MotionStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

const MOTION_MODELS = [
  { id: 'kling-motion-control-2.6', name: 'Motion Control 2.6' },
  { id: 'kling-motion-control-3.0', name: 'Motion Control 3.0' },
];

export const Preview10MotionStudio: React.FC<Preview10MotionStudioProps> = ({
  feature,
  onNavigateView,
}) => {
  const { notify } = useNotification();
  const activeProvider = useActiveQueueProvider();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, activeProvider);

  const [keyframe, setKeyframe] = useState<string | null>(null);
  const [motionVideo, setMotionVideo] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [motionModel, setMotionModel] = useState(MOTION_MODELS[1].id);
  const [resolution, setResolution] = useState('1080P');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userBalance, setUserBalance] = useState(0);
  const [latestVideoUrl, setLatestVideoUrl] = useState<string | null>(null);
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [overrides, setOverrides] = useState<AuditionPricingOverride[]>([]);
  const keyframeInputRef = useRef<HTMLInputElement | null>(null);
  const motionVideoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadProfile = () => {
      void getUserProfile().then((p) => {
        if (mounted && p) setUserBalance(Number(p.vcoin_balance || 0));
      });
    };
    loadProfile();
    window.addEventListener('balance_updated', loadProfile);

    Promise.all([
      fetchTstModels(),
      fetchTstPricing(),
      getModelPricing(),
      getTstServerAvailabilityConfig(),
    ])
      .then(([models, pricing, modelPrices, availability]) => {
        if (!mounted) return;
        const filteredModels: TstRuntimeModel[] = applyServerAvailabilityToRuntimeModels(models || [], availability);
        setPricingEntries(sanitizePricingEntriesWithRuntimeModels(pricing || [], filteredModels));
        setOverrides(
          (modelPrices || []).map((mp: ModelPricing) => ({
            modelId: mp.model_id,
            optionId: mp.option_id,
            auditionPriceVcoin: Number((mp as any).audition_price_vcoin ?? (mp as any).price_vcoin ?? 0),
          }))
        );
      })
      .catch(() => {});

    const onTerminal = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.asset_type === 'video' && detail.status === 'completed' && detail.image_url) {
        setLatestVideoUrl(detail.image_url);
      }
    };
    window.addEventListener('audition:generation-terminal', onTerminal);
    return () => {
      mounted = false;
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, []);

  const costBreakdown = useMemo(
    () =>
      getMotionCostBreakdown({
        modelId: motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: 5,
        pricingEntries,
        pricingOverrides: overrides,
      }),
    [motionModel, overrides, pricingEntries, resolution, serverUi, speedUi]
  );

  const estimatedCost = costBreakdown.available ? costBreakdown.vcoin : 25;

  const handleRender = async () => {
    if (isSubmitting) return;
    if (!keyframe) {
      notify('Vui lòng tải lên Ảnh nhân vật trước khi tạo Motion Control.', 'warning');
      return;
    }
    if (!motionVideo) {
      notify('Vui lòng tải lên Video gốc (3–30 giây) cho Motion Control.', 'warning');
      return;
    }
    if (userBalance < estimatedCost) {
      notify(`Số dư (${userBalance} VC) chưa đủ ${estimatedCost} VC.`, 'warning');
      onNavigateView?.('topup');
      return;
    }

    setIsSubmitting(true);
    try {
      const stagedImg = await uploadFileToR2(keyframe, 'inputs/motion-control').catch(() => keyframe);
      const stagedVid = await uploadFileToR2(motionVideo, 'inputs/motion-control').catch(() => motionVideo);
      const queuePayload: MotionGenerateRecipePayload = {
        recipeType: 'motion_generate_recipe_v1',
        modelId: motionModel,
        prompt: prompt.trim() || 'Character performs the reference dance smoothly',
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi),
        serverId: uiServerToTst(serverUi),
        backgroundSource: 'input_image',
        characterImage: stagedImg,
        motionVideoDataUrl: stagedVid,
        motionVideoDurationSeconds: 5,
      };
      await enqueueServerJob({
        id: `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt: prompt.trim() || feature.name.vi,
        toolId: feature.id,
        toolName: feature.name.en,
        engine: motionModel,
        assetType: 'video',
        costVcoin: estimatedCost,
        queueKind: 'motion_generate',
        clientPlatform: 'desktop',
        queuePayload,
      });
      notify(`Đã gửi lệnh Motion Control (${estimatedCost} Vcoin).`, 'success');
      window.dispatchEvent(new Event('balance_updated'));
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh Motion Control.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col">
      <input
        ref={keyframeInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = () => setKeyframe(String(r.result || ''));
          r.readAsDataURL(f);
        }}
      />
      <input
        ref={motionVideoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = () => setMotionVideo(String(r.result || ''));
          r.readAsDataURL(f);
        }}
      />

      {/* Mobile Sub-tab Bar */}
      <div className="lg:hidden bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileSubTab('config')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'config' ? 'border-[#0ea5ad] text-[var(--pv-text)]' : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Cấu hình
          </button>
          <button
            type="button"
            onClick={() => setMobileSubTab('results')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'results' ? 'border-[#0ea5ad] text-[var(--pv-text)]' : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Kết quả
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigateView?.('guide')}
          className="px-3 py-1 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[11px] font-bold flex items-center gap-1"
        >
          <PvIcon name="play" previewId="preview10" size={11} />
          <span>Xem cách làm</span>
        </button>
      </div>

      <div className="w-full flex-1 flex flex-col lg:flex-row">
        {/* LEFT CONFIG PANEL */}
        <aside
          className={`${
            mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between relative bg-[var(--pv-panel)] border-r border-[var(--pv-border)] transition-all duration-200 ${
            panelCollapsed ? 'lg:w-0 lg:overflow-hidden lg:border-r-0' : 'w-full lg:w-[430px] xl:w-[460px] shrink-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setPanelCollapsed((p) => !p)}
            title="Thu gọn bảng cấu hình"
            className="hidden lg:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-10 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] shadow-md items-center justify-center text-xs font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)]"
          >
            «
          </button>

          <div className="p-4 sm:p-5 space-y-5 overflow-y-auto flex-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => onNavigateView?.('guide')}
                className="text-xs font-bold text-[var(--pv-accent-deep)] hover:underline"
              >
                Xem ví dụ và mẹo
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrompt('');
                  setKeyframe(null);
                  setMotionVideo(null);
                }}
                className="text-xs font-semibold text-[var(--pv-muted)] hover:text-[var(--pv-text)]"
              >
                Đặt lại
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => motionVideoInputRef.current?.click()}
                className="rounded-2xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] p-4 text-center space-y-2"
              >
                <div className="w-10 h-10 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center mx-auto">
                  <PvIcon name="video" previewId="preview10" size={18} />
                </div>
                <div className="text-xs font-extrabold text-[var(--pv-text)]">
                  {motionVideo ? '✓ Đã chọn Video' : '1. Video gốc'}
                </div>
                <div className="text-[11px] text-[var(--pv-muted)]">Dài 3–30 giây</div>
              </button>

              <button
                type="button"
                onClick={() => keyframeInputRef.current?.click()}
                className="rounded-2xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] p-4 text-center space-y-2"
              >
                {keyframe ? (
                  <img src={keyframe} alt="Nhân vật" className="w-14 h-14 rounded-xl object-cover mx-auto border border-[var(--pv-border)]" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center mx-auto">
                    <PvIcon name="image" previewId="preview10" size={18} />
                  </div>
                )}
                <div className="text-xs font-extrabold text-[var(--pv-text)]">
                  {keyframe ? '✓ Đã chọn Ảnh' : '2. Ảnh nhân vật'}
                </div>
                <div className="text-[11px] text-[var(--pv-muted)]">Rõ mặt và cơ thể</div>
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-extrabold text-[var(--pv-text)] block">3. Chất lượng</span>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                className="w-full rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] px-3.5 py-2.5 text-xs font-bold text-[var(--pv-text)] outline-none"
              >
                <option value="1080P">1080P (Nét nhất)</option>
                <option value="720P">720P (Tiêu chuẩn)</option>
                <option value="480P">480P (Tiết kiệm)</option>
              </select>
            </div>

            <div className="border-t border-[var(--pv-border)] pt-3 space-y-3">
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                className="w-full flex items-center justify-between text-xs font-bold text-[var(--pv-text)]"
              >
                <span>Tùy chỉnh thêm ({MOTION_MODELS.find((m) => m.id === motionModel)?.name})</span>
                <PvIcon name="chevronDown" previewId="preview10" size={14} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>

              {settingsOpen && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[var(--pv-muted)] uppercase">Model AI</span>
                    <select
                      value={motionModel}
                      onChange={(e) => setMotionModel(e.target.value)}
                      className="w-full rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] px-3.5 py-2.5 text-xs font-bold text-[var(--pv-text)] outline-none"
                    >
                      {MOTION_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={serverUi}
                      onChange={(e) => setServerUi(e.target.value)}
                      className="rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] px-2.5 py-2 text-xs font-semibold text-[var(--pv-text)]"
                    >
                      <option value="VIP 2">VIP 2</option>
                      <option value="VIP 1">VIP 1</option>
                    </select>
                    <select
                      value={speedUi}
                      onChange={(e) => setSpeedUi(e.target.value as any)}
                      className="rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] px-2.5 py-2 text-xs font-semibold text-[var(--pv-text)]"
                    >
                      <option value="Nhanh">Nhanh</option>
                      <option value="Tiết kiệm">Tiết kiệm</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[var(--pv-muted)] uppercase">Mô tả bổ sung (Prompt)</span>
                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      rows={3}
                      placeholder="Mô tả ánh sáng sân khấu, biểu cảm hoặc để trống..."
                      className="w-full rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] p-3 text-xs text-[var(--pv-text)] outline-none resize-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-[61px] lg:static z-20 p-4 border-t border-[var(--pv-border)] bg-[var(--pv-panel)] space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--pv-muted)] px-1">
              <span>Số dư: <strong className="text-[var(--pv-text)]">{userBalance.toLocaleString('vi-VN')} VC</strong></span>
              <span>Chi phí: <strong className="text-[var(--pv-accent-deep)]">{estimatedCost} Vcoin</strong></span>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleRender()}
              className="tst-btn-cyan w-full py-3.5 text-sm shadow-md disabled:opacity-60"
            >
              {isSubmitting ? 'Đang gửi lệnh Motion Control...' : `Tạo video · ${estimatedCost} Vcoin`}
            </button>
          </div>
        </aside>

        {/* RIGHT WORKSPACE AREA */}
        <section className={`${mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 flex-col p-4 sm:p-6 space-y-4`}>
          {panelCollapsed && (
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              className="hidden lg:inline-flex self-start px-3 py-1.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)]"
            >
              » Mở bảng cấu hình
            </button>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] gap-0.5">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]">
                Tất cả {latestVideoUrl ? 1 : 0}
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-semibold text-[var(--pv-muted)]">
                Hoàn thành {latestVideoUrl ? 1 : 0}
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-semibold text-[var(--pv-muted)]">
                Đang xử lý {queueStats.myVideoProcessing}
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-semibold text-[var(--pv-muted)]">
                Lỗi 0
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateView?.('gallery')}
                className="px-3 py-1.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)] hover:border-[var(--pv-accent)]"
              >
                ✦ Chọn / Lịch sử
              </button>
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
                <PvIcon name="grid" previewId="preview10" size={13} className="text-[var(--pv-muted)]" />
                <div className="w-16 h-1 rounded-full bg-[var(--pv-border-strong)] relative">
                  <span className="absolute left-1/2 -top-1 w-3 h-3 rounded-full bg-[var(--pv-accent)]" />
                </div>
              </div>
            </div>
          </div>

          {latestVideoUrl ? (
            <div className="tst-card rounded-3xl p-5 flex flex-col items-center gap-4">
              <video src={latestVideoUrl} controls className="max-h-[460px] rounded-2xl border border-[var(--pv-border)]" />
            </div>
          ) : (
            <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-16 h-16 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center">
                <PvIcon name="film" previewId="preview10" size={28} />
              </div>
              <div className="space-y-1">
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">Chưa có video nào</h3>
                <p className="text-xs text-[var(--pv-muted)]">
                  Tải lên 1 video chuyển động mẫu (3–30s) và 1 ảnh nhân vật ở bên trái rồi bấm Tạo video.
                </p>
              </div>
              <div className="tst-card rounded-2xl p-4 max-w-sm text-left space-y-2 bg-[var(--pv-accent-soft)]/35">
                <div className="text-xs font-extrabold text-[var(--pv-text)]">Mới dùng? Xem 1 phút</div>
                <p className="text-[11px] text-[var(--pv-muted)]">
                  Dán một video trend TikTok, thêm một ảnh nhân vật để AI chuyển vũ đạo khớp từng nhịp.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('guide')}
                  className="text-xs font-bold text-[var(--pv-accent-deep)] hover:underline"
                >
                  Xem video · 1:09 →
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
