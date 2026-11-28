import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getModelPricing,
  getTstServerAvailabilityConfig,
  getUserProfile,
  type ModelPricing,
} from '../../../services/economyService';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  useActiveQueueProvider,
  useConcurrency,
} from '../../../services/concurrencyService';
import { enqueueServerJob } from '../../../services/serverQueueService';
import { uploadFileToR2 } from '../../../services/storageService';
import { compressDataImageForDirector, generateVideoScriptWithClaude } from '../../../services/videoScriptDirectorService';
import { compileVideoScriptForDuration } from '../../../shared/videoScriptCompiler';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getMotionCostBreakdown,
  getVideoCostBreakdown,
  sanitizePricingEntriesWithRuntimeModels,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import type { MotionGenerateRecipePayload, VideoGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Feature, ViewId } from '../../../types';
import { PvIcon } from '../../shared/PreviewIcons';

interface Preview10VideoStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

const VIDEO_MODELS = [
  { id: 'grok-imagine-video', name: 'Grok Imagine' },
  { id: 'seedance-1.0-pro', name: 'Seedance Pro' },
  { id: 'kling-v2-master', name: 'Kling v2 Master' },
];

const MOTION_MODELS = [
  { id: 'kling-motion-control-2.6', name: 'Motion 2.6' },
  { id: 'kling-motion-control-3.0', name: 'Motion 3.0' },
];

export const Preview10VideoStudio: React.FC<Preview10VideoStudioProps> = ({
  feature,
  onNavigateToFeature,
  onNavigateView,
}) => {
  const { notify } = useNotification();
  const activeProvider = useActiveQueueProvider();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, activeProvider);
  const queueLimits = getProviderConcurrencyLimits(activeProvider);

  const isMotion = feature.id === 'motion_control_gen';
  const [keyframe, setKeyframe] = useState<string | null>(null);
  const [motionVideo, setMotionVideo] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [videoModel, setVideoModel] = useState(VIDEO_MODELS[0].id);
  const [motionModel, setMotionModel] = useState(MOTION_MODELS[0].id);
  const [resolution, setResolution] = useState('720P');
  const [duration, setDuration] = useState('5S');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [isDirecting, setIsDirecting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userBalance, setUserBalance] = useState(0);
  const [latestVideoUrl, setLatestVideoUrl] = useState<string | null>(null);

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

  const costBreakdown = useMemo(() => {
    if (isMotion) {
      return getMotionCostBreakdown({
        modelId: motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: 5,
        pricingEntries,
        pricingOverrides: overrides,
      });
    }
    return getVideoCostBreakdown({
      modelId: videoModel,
      resolution: resolution.toLowerCase(),
      duration: duration.toLowerCase(),
      speed: uiSpeedToTst(speedUi) || 'fast',
      serverId: uiServerToTst(serverUi) || 'vip2',
      pricingEntries,
      pricingOverrides: overrides,
    });
  }, [duration, isMotion, motionModel, overrides, pricingEntries, resolution, serverUi, speedUi, videoModel]);

  const estimatedCost = costBreakdown.available ? costBreakdown.vcoin : isMotion ? 25 : 15;

  const handleAiDirector = async () => {
    if (!keyframe) {
      notify('Vui lòng tải ảnh Keyframe trước khi nhờ Đạo diễn AI viết kịch bản.', 'warning');
      return;
    }
    setIsDirecting(true);
    try {
      const compressed = await compressDataImageForDirector(keyframe);
      const imageUrl = await uploadFileToR2(compressed, 'inputs/video-script-reference').catch(() => compressed);
      const script = await generateVideoScriptWithClaude({
        imageSource: imageUrl,
        durationSeconds: parseInt(duration, 10) || 5,
        userPrompt: prompt,
        scriptOptions: { style: 'Cinematic điện ảnh', targetModel: videoModel },
      });
      if (script) {
        setPrompt(script);
        notify('Đạo diễn Claude AI đã viết xong kịch bản chuyển động!', 'success');
      }
    } catch (err: any) {
      notify(err?.message || 'Không thể tạo kịch bản AI.', 'error');
    } finally {
      setIsDirecting(false);
    }
  };

  const handleRender = async () => {
    if (isSubmitting) return;
    if (!keyframe) {
      notify('Vui lòng tải ảnh Keyframe nhân vật trước.', 'warning');
      return;
    }
    if (isMotion && !motionVideo) {
      notify('Vui lòng tải video chuyển động mẫu (<30s) cho Motion Control.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const stagedImg = await uploadFileToR2(keyframe, isMotion ? 'inputs/motion-control' : 'inputs/video-generate/keyframe').catch(() => keyframe);
      const stagedVid = isMotion && motionVideo
        ? await uploadFileToR2(motionVideo, 'inputs/motion-control').catch(() => motionVideo)
        : null;

      const compiledPrompt = !isMotion ? compileVideoScriptForDuration(prompt, duration) : prompt;
      const queuePayload: VideoGenerateRecipePayload | MotionGenerateRecipePayload = isMotion
        ? {
            recipeType: 'motion_generate_recipe_v1',
            modelId: motionModel,
            prompt: compiledPrompt || 'Character performs the reference dance smoothly',
            resolution: resolution.toLowerCase(),
            speed: uiSpeedToTst(speedUi),
            serverId: uiServerToTst(serverUi),
            backgroundSource: 'input_image',
            characterImage: stagedImg,
            motionVideoDataUrl: stagedVid!,
            motionVideoDurationSeconds: 5,
          }
        : {
            recipeType: 'video_generate_recipe_v1',
            modelId: videoModel,
            prompt: compiledPrompt || 'Cinematic 3D character performance on stage',
            duration: duration.toLowerCase(),
            resolution: resolution.toLowerCase(),
            aspectRatio,
            speed: uiSpeedToTst(speedUi),
            serverId: uiServerToTst(serverUi),
            keyframeImage: stagedImg,
          };

      await enqueueServerJob({
        id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt: compiledPrompt || 'AI Video Generation',
        toolId: feature.id,
        toolName: feature.name.en,
        engine: isMotion ? motionModel : videoModel,
        assetType: 'video',
        costVcoin: estimatedCost,
        queueKind: isMotion ? 'motion_generate' : 'video_generate',
        clientPlatform: 'desktop',
        queuePayload,
      });

      window.dispatchEvent(new Event('balance_updated'));
      notify('Đã gửi job render Video AI! Theo dõi tiến trình tại Lịch sử tạo.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi job tạo video.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full">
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

      {/* ==================== MOBILE SUB-TAB BAR ==================== */}
      <div className="lg:hidden bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileSubTab('config')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'config'
                ? 'border-[#0ea5ad] text-[var(--pv-text)]'
                : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Cấu hình
          </button>
          <button
            type="button"
            onClick={() => setMobileSubTab('results')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'results'
                ? 'border-[#0ea5ad] text-[var(--pv-text)]'
                : 'border-transparent text-[var(--pv-muted)]'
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
        {/* ==================== LEFT CONFIGURATION PANEL (exact ImageStudio 1:1) ==================== */}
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
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[74px] bottom-0 w-px bg-[#b8c6d2]" />

            {/* Mode Switcher + Reset */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex-1 grid grid-cols-2 p-0.5 gap-1 rounded-lg bg-[#dce4ec]">
                <span className="py-[3px] rounded-md text-[13px] font-semibold text-center tst-selected-soft">
                  • Một cảnh
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('dance_video_orders')}
                  className="py-[3px] rounded-md text-[13px] font-semibold text-[#4e687b] hover:text-[#263043]"
                >
                  ⚡ Đặt làm Video
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPrompt('');
                  setKeyframe(null);
                  setMotionVideo(null);
                }}
                className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0"
              >
                <span>↺</span>
                <span>Đặt lại</span>
              </button>
            </div>

            {/* Numbered Timeline Steps */}
            <div className="flex-1 flex flex-col justify-between gap-3.5 min-h-0">
              {/* Step 1: Mô tả video */}
              <div className="relative flex-1 flex flex-col gap-2 min-h-[150px]">
                <div className="flex items-center justify-between shrink-0">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      1
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Mô tả video</span>
                  </div>
                  <button
                    type="button"
                    disabled={isDirecting || !keyframe}
                    onClick={() => void handleAiDirector()}
                    className="text-xs font-semibold text-[#076f77] hover:underline disabled:opacity-45"
                  >
                    {isDirecting ? 'Claude đang viết...' : '✨ Đạo diễn Claude AI'}
                  </button>
                </div>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={4}
                  placeholder="Mô tả chuyển động nhân vật, góc máy, hiệu ứng sân khấu..."
                  className="w-full flex-1 min-h-[112px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] focus:border-[#22d3ee] p-3 text-sm text-[#263043] placeholder:text-[#8a98a9] outline-none resize-none"
                />
              </div>

              {/* Step 2: Khung hình bắt đầu */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      2
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Khung hình bắt đầu</span>
                  </div>
                  <span className="text-xs text-[#8a98a9]">Bắt buộc</span>
                </div>
                <button
                  type="button"
                  onClick={() => keyframeInputRef.current?.click()}
                  className="w-full min-h-[72px] px-4 py-2.5 rounded-lg bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {keyframe ? (
                      <img src={keyframe} alt="Keyframe" className="w-10 h-10 rounded-lg object-cover border border-[#cfd9e2]" />
                    ) : (
                      <span className="w-9 h-9 rounded-full bg-[#dce4ec] flex items-center justify-center text-[#4e687b]">
                        <PvIcon name="image" previewId="preview10" size={18} />
                      </span>
                    )}
                    <div className="text-left">
                      <div className="text-[13px] font-medium text-[#263043]">
                        {keyframe ? '✓ Đã chọn Ảnh Keyframe' : 'Tải ảnh đầu của video'}
                      </div>
                      <div className="text-[11px] text-[#8a98a9]">AI sẽ tạo chuyển động từ ảnh này</div>
                    </div>
                  </div>
                  <span className="text-xl font-light text-[#4e687b]">+</span>
                </button>
              </div>

              {/* Step 3: Model AI */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Model AI</span>
                  <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#a54b08] text-[11px] font-bold inline-flex items-center">
                    Có Audio
                  </span>
                </div>
                <select
                  value={videoModel}
                  onChange={(e) => setVideoModel(e.target.value)}
                  className="w-full h-[40px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-3 text-sm font-semibold text-[#263043] outline-none"
                >
                  {VIDEO_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-3 p-1 gap-1 rounded-lg bg-[#dce4ec]">
                  {['480P', '720P', '1080P'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setResolution(r)}
                      className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        resolution === r ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b] hover:text-[#263043]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 4: Tỷ lệ & Thời lượng */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    4
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Tỷ lệ &amp; Thời lượng</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="grid grid-cols-3 p-1 gap-1 rounded-lg bg-[#dce4ec]">
                    {['9:16', '16:9', '1:1'].map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setAspectRatio(ar)}
                        className={`py-1.5 rounded-md text-xs font-semibold ${
                          aspectRatio === ar ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b]'
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 p-1 gap-1 rounded-lg bg-[#dce4ec]">
                    {['5S', '8S', '10S'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDuration(d)}
                        className={`py-1.5 rounded-md text-xs font-semibold ${
                          duration === d ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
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
                  <div className="grid grid-cols-2 gap-2 pt-2">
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
              <PvIcon name="video" previewId="preview10" size={18} />
              <span>{isSubmitting ? 'Đang gửi lệnh tạo video...' : `Tạo video · ${estimatedCost} Vcoin`}</span>
            </button>
          </div>
        </aside>

        {/* ==================== RIGHT WORKSPACE AREA (exact ImageStudio 1:1) ==================== */}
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

          {/* Row 1: Segmented Tabs */}
          <div>
            <div className="inline-flex p-1 gap-1 rounded-xl bg-[#fcfdfe] border border-[#cfd9e2]">
              {[
                { id: 'templates' as const, label: 'Mẫu' },
                { id: 'results' as const, label: 'Kết quả' },
                { id: 'uploads' as const, label: 'Tải lên' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={`px-[15px] py-[5px] rounded-lg text-sm font-semibold transition-colors ${
                    workspaceTab === tab.id
                      ? 'tst-selected-soft'
                      : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Status Filter Bar + Chọn & Grid Slider */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center p-1 gap-1 rounded-xl bg-[#f3f6f9] border border-[#cfd9e2]">
              {[
                { label: 'Tất cả', count: latestVideoUrl ? 1 : 0, active: true },
                { label: 'Hoàn thành', count: latestVideoUrl ? 1 : 0, active: false },
                { label: 'Đang xử lý', count: queueStats.myVideoProcessing, active: false },
                { label: 'Lỗi', count: 0, active: false },
              ].map((st) => (
                <span
                  key={st.label}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                    st.active ? 'bg-[#d6f0f3] text-[#076f77]' : 'text-[#4e687b]'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{st.count}</span>
                </span>
              ))}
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
              <button
                type="button"
                onClick={() => onNavigateView?.('gallery')}
                className="px-5 py-2.5 rounded-xl border border-[#cfd9e2] bg-[#f3f6f9] text-xs font-bold text-[#263043]"
              >
                Mở Lịch sử Video
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6">
              <div className="w-20 h-20 rounded-full bg-[#d6f0f3] border border-[#076f77]/30 text-[#076f77] flex items-center justify-center mb-5">
                <PvIcon name="video" previewId="preview10" size={36} />
              </div>
              <h3 className="pv-display text-base font-semibold text-[#263043] mb-2">Chưa có video nào</h3>
              <p className="text-sm text-[#4e687b]">
                Tải ảnh Keyframe và mô tả chuyển động ở bên trái rồi bấm Tạo video.
              </p>
              <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
                <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                <p className="text-[12.5px] leading-5 text-[#4e687b]">
                  Dùng Đạo diễn Claude AI để tự động viết kịch bản quay phim chuyên nghiệp.
                </p>
                <div className="flex items-center gap-4 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateView?.('guide')}
                    className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                  >
                    <PvIcon name="play" previewId="preview10" size={12} />
                    <span>Xem video · 1:11</span>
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
