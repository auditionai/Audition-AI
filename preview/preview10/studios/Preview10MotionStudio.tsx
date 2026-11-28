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

      <div className="tst-studio-layout">
        {/* LEFT CONFIG PANEL (exact ImageStudio 1:1) */}
        <aside
          className={`tst-config-aside ${
            mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2] transition-all duration-200 ${
            panelCollapsed ? 'is-collapsed' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setPanelCollapsed((p) => !p)}
            title="Thu gọn bảng cấu hình"
            className="hidden lg:flex absolute -right-[11px] top-1/2 -translate-y-1/2 z-20 w-5 h-14 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] items-center justify-center text-xs font-bold text-[#4e687b] hover:text-[#263043]"
          >
            «
          </button>

          <div className="p-4 lg:p-6 flex flex-col gap-4 overflow-y-auto flex-1 relative">
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[66px] bottom-0 w-px bg-[#b8c6d2]" />

            <div className="flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => onNavigateView?.('guide')}
                className="text-xs font-semibold text-[#076f77] hover:underline"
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
                className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1"
              >
                <span>↺</span>
                <span>Đặt lại</span>
              </button>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-4 min-h-0">
              {/* Step 1 & 2: Video gốc + Ảnh nhân vật */}
              <div className="grid grid-cols-2 gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => motionVideoInputRef.current?.click()}
                  className="min-h-[120px] rounded-lg bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] p-4 text-center space-y-2 transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-[#dce4ec] text-[#4e687b] flex items-center justify-center mx-auto">
                    <PvIcon name="video" previewId="preview10" size={18} />
                  </div>
                  <div className="text-[13px] font-semibold text-[#263043]">
                    {motionVideo ? '✓ Đã chọn Video' : '1. Video gốc'}
                  </div>
                  <div className="text-[11px] text-[#8a98a9]">Dài 3–30 giây</div>
                </button>

                <button
                  type="button"
                  onClick={() => keyframeInputRef.current?.click()}
                  className="min-h-[120px] rounded-lg bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] p-4 text-center space-y-2 transition-colors"
                >
                  {keyframe ? (
                    <img src={keyframe} alt="Nhân vật" className="w-14 h-14 rounded-lg object-cover mx-auto border border-[#cfd9e2]" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#dce4ec] text-[#4e687b] flex items-center justify-center mx-auto">
                      <PvIcon name="image" previewId="preview10" size={18} />
                    </div>
                  )}
                  <div className="text-[13px] font-semibold text-[#263043]">
                    {keyframe ? '✓ Đã chọn Ảnh' : '2. Ảnh nhân vật'}
                  </div>
                  <div className="text-[11px] text-[#8a98a9]">Rõ mặt và cơ thể</div>
                </button>
              </div>

              {/* Step 3: Chất lượng */}
              <div className="space-y-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Chất lượng</span>
                </div>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="w-full h-[40px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-3 text-sm font-semibold text-[#263043] outline-none"
                >
                  <option value="1080P">1080P (Nét nhất)</option>
                  <option value="720P">720P (Tiêu chuẩn)</option>
                  <option value="480P">480P (Tiết kiệm)</option>
                </select>
              </div>

              {/* Step 4: Mô tả bổ sung (expands cleanly on 1920x1080) */}
              <div className="flex-1 flex flex-col gap-2 min-h-[120px]">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    4
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Mô tả bổ sung (Tùy chọn)</span>
                </div>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={4}
                  placeholder="Mô tả ánh sáng sân khấu, biểu cảm hoặc để trống..."
                  className="w-full flex-1 min-h-[96px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] focus:border-[#22d3ee] p-3 text-sm text-[#263043] placeholder:text-[#8a98a9] outline-none resize-none"
                />
              </div>

              {/* Tùy chỉnh thêm */}
              <div className="border-t border-[#cfd9e2] pt-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((p) => !p)}
                  className="w-full flex items-center justify-between text-[13px] font-medium text-[#263043]"
                >
                  <span className="flex items-center gap-2">
                    <PvIcon name="settings" previewId="preview10" size={15} className="text-[#4e687b]" />
                    <span>Tùy chỉnh thêm</span>
                  </span>
                  <PvIcon name="chevronDown" previewId="preview10" size={15} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
                </button>
                {settingsOpen && (
                  <div className="space-y-2 pt-2">
                    <select
                      value={motionModel}
                      onChange={(e) => setMotionModel(e.target.value)}
                      className="w-full rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-3 py-2 text-xs font-semibold text-[#263043]"
                    >
                      {MOTION_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={serverUi}
                        onChange={(e) => setServerUi(e.target.value)}
                        className="rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-2.5 py-1.5 text-xs font-semibold text-[#263043]"
                      >
                        <option value="VIP 2">VIP 2</option>
                        <option value="VIP 1">VIP 1</option>
                      </select>
                      <select
                        value={speedUi}
                        onChange={(e) => setSpeedUi(e.target.value as any)}
                        className="rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-2.5 py-1.5 text-xs font-semibold text-[#263043]"
                      >
                        <option value="Nhanh">Nhanh</option>
                        <option value="Tiết kiệm">Tiết kiệm</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleRender()}
              className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <PvIcon name="film" previewId="preview10" size={18} />
              <span>{isSubmitting ? 'Đang gửi lệnh Motion Control...' : `Tạo video · ${estimatedCost} Vcoin`}</span>
            </button>
          </div>
        </aside>

        {/* RIGHT WORKSPACE AREA (exact ImageStudio 1:1) */}
        <section className={`${mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 flex-col p-4 lg:p-6 gap-4 bg-[#e5ebf1]`}>
          {panelCollapsed && (
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              className="hidden lg:inline-flex self-start px-3 py-1.5 rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] text-xs font-semibold text-[#263043]"
            >
              » Mở bảng cấu hình
            </button>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center p-1 gap-1 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2]">
              <span className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 bg-[#d6f0f3] text-[#076f77]">
                <span>Tất cả</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{latestVideoUrl ? 1 : 0}</span>
              </span>
              <span className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 text-[#4e687b]">
                <span>Hoàn thành</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{latestVideoUrl ? 1 : 0}</span>
              </span>
              <span className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 text-[#4e687b]">
                <span>Đang xử lý</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{queueStats.myVideoProcessing}</span>
              </span>
              <span className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 text-[#4e687b]">
                <span>Lỗi</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">0</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateView?.('gallery')}
                className="h-[34px] px-3 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2] text-xs font-medium text-[#4e687b] hover:text-[#263043] inline-flex items-center gap-1.5"
              >
                <PvIcon name="sparkles" previewId="preview10" size={14} />
                <span>Chọn</span>
              </button>
              <div className="hidden md:flex items-center gap-2.5 h-[34px] px-3 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2]">
                <PvIcon name="grid" previewId="preview10" size={14} className="text-[#4e687b]" />
                <input
                  type="range"
                  min={2}
                  max={6}
                  defaultValue={4}
                  aria-label="Kích thước lưới"
                  className="w-24 h-1 accent-[#22D3EE] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {latestVideoUrl ? (
            <div className="rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2] p-5 flex flex-col items-center gap-4">
              <video src={latestVideoUrl} controls className="max-h-[460px] rounded-xl border border-[#cfd9e2]" />
            </div>
          ) : (
            <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6">
              <div className="w-20 h-20 rounded-full bg-[#d6f0f3] border border-[#076f77]/30 text-[#076f77] flex items-center justify-center mb-5">
                <PvIcon name="film" previewId="preview10" size={36} />
              </div>
              <h3 className="pv-display text-base font-semibold text-[#263043] mb-2">Chưa có video nào</h3>
              <p className="text-sm text-[#4e687b]">
                Tải lên 1 video chuyển động mẫu (3–30s) và 1 ảnh nhân vật ở bên trái rồi bấm Tạo video.
              </p>
              <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
                <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                <p className="text-[12.5px] leading-5 text-[#4e687b]">
                  Dán một video trend TikTok, thêm một ảnh nhân vật để AI chuyển vũ đạo khớp từng nhịp.
                </p>
                <div className="flex items-center gap-4 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateView?.('guide')}
                    className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                  >
                    <PvIcon name="play" previewId="preview10" size={12} />
                    <span>Xem video · 1:09</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
