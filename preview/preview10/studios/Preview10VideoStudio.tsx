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
    <div className="w-full space-y-4">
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

      <div className="w-full min-h-[calc(100vh-68px)] flex flex-col lg:flex-row">
        {/* ==================== LEFT CONFIGURATION PANEL ==================== */}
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
            {/* Mode Switcher + Reset */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
                <span className="px-3.5 py-1 rounded-full text-xs font-bold bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]">
                  Một cảnh
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('dance_video_orders')}
                  className="px-3.5 py-1 rounded-full text-xs font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)]"
                >
                  Đặt làm Video ↗
                </button>
              </div>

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

            {isMotion ? (
              /* MOTION CONTROL LAYOUT (matching tramsangtao.com/motion-control) */
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => motionVideoInputRef.current?.click()}
                    className="rounded-2xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] p-4 text-center space-y-1.5"
                  >
                    <div className="w-9 h-9 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center mx-auto">
                      <PvIcon name="video" previewId="preview10" size={16} />
                    </div>
                    <div className="text-xs font-bold text-[var(--pv-text)]">
                      {motionVideo ? '✓ Đã chọn Video' : '1. Video gốc'}
                    </div>
                    <div className="text-[10px] text-[var(--pv-muted)]">Dài 3–30 giây</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => keyframeInputRef.current?.click()}
                    className="rounded-2xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] p-4 text-center space-y-1.5"
                  >
                    {keyframe ? (
                      <img src={keyframe} alt="Nhân vật" className="w-12 h-12 rounded-xl object-cover mx-auto border border-[var(--pv-border)]" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center mx-auto">
                        <PvIcon name="image" previewId="preview10" size={16} />
                      </div>
                    )}
                    <div className="text-xs font-bold text-[var(--pv-text)]">
                      {keyframe ? '✓ Đã chọn Ảnh' : '2. Ảnh nhân vật'}
                    </div>
                    <div className="text-[10px] text-[var(--pv-muted)]">Rõ mặt &amp; cơ thể</div>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold text-[var(--pv-text)] block">3. Chất lượng</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['480P', '720P', '1080P'].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setResolution(r)}
                        className={`py-2 rounded-xl border text-xs font-bold ${
                          resolution === r
                            ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                            : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold text-[var(--pv-text)] block">Model AI</span>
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

                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold text-[var(--pv-text)] block">Mô tả bổ sung (Prompt)</span>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={3}
                    placeholder="Mô tả ánh sáng sân khấu, biểu cảm khuôn mặt hoặc để trống..."
                    className="w-full rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] focus:border-[var(--pv-accent)] p-3 text-xs text-[var(--pv-text)] outline-none resize-none"
                  />
                </div>
              </div>
            ) : (
              /* VIDEO AI LAYOUT (matching tramsangtao.com/video) */
              <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-[1.5px] before:bg-[var(--pv-accent)]/45">
                {/* Step 1: Mô tả video */}
                <div className="relative space-y-2">
                  <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                    1
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--pv-text)]">Mô tả video</span>
                    <button
                      type="button"
                      disabled={isDirecting || !keyframe}
                      onClick={() => void handleAiDirector()}
                      className="text-[11px] font-bold text-[var(--pv-accent-deep)] hover:underline disabled:opacity-45"
                    >
                      {isDirecting ? 'Claude đang viết...' : '✨ Đạo diễn Claude AI'}
                    </button>
                  </div>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={3}
                    placeholder="Mô tả chuyển động nhân vật, góc máy, hiệu ứng sân khấu..."
                    className="w-full rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] focus:border-[var(--pv-accent)] p-3 text-xs sm:text-sm text-[var(--pv-text)] placeholder:text-[var(--pv-dim)] outline-none resize-none"
                  />
                </div>

                {/* Step 2: Khung hình bắt đầu */}
                <div className="relative space-y-2">
                  <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                    2
                  </span>
                  <span className="text-xs font-extrabold text-[var(--pv-text)] block">Khung hình bắt đầu</span>
                  <button
                    type="button"
                    onClick={() => keyframeInputRef.current?.click()}
                    className="w-full py-3 px-4 rounded-2xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] flex items-center justify-between text-xs font-semibold text-[var(--pv-muted)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <PvIcon name="image" previewId="preview10" size={16} className="text-[var(--pv-accent-deep)]" />
                      {keyframe ? '✓ Đã chọn Ảnh Keyframe' : 'Tải ảnh đầu của video'}
                    </span>
                    <span>+</span>
                  </button>
                  {keyframe && (
                    <img src={keyframe} alt="Keyframe" className="w-full h-28 object-cover rounded-xl border border-[var(--pv-border)]" />
                  )}
                </div>

                {/* Step 3: Model AI */}
                <div className="relative space-y-2">
                  <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                    3
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--pv-text)]">Model AI</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Có Audio
                    </span>
                  </div>
                  <select
                    value={videoModel}
                    onChange={(e) => setVideoModel(e.target.value)}
                    className="w-full rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] px-3.5 py-2.5 text-xs font-bold text-[var(--pv-text)] outline-none"
                  >
                    {VIDEO_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['480P', '720P', '1080P'].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setResolution(r)}
                        className={`py-1.5 rounded-xl border text-xs font-bold ${
                          resolution === r
                            ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                            : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Step 4: Tỷ lệ & Thời lượng */}
                <div className="relative space-y-2">
                  <span className="absolute -left-6 top-0.5 w-5 h-5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-accent)] text-[var(--pv-accent-deep)] text-[10px] font-extrabold flex items-center justify-center">
                    4
                  </span>
                  <span className="text-xs font-extrabold text-[var(--pv-text)] block">Tỷ lệ &amp; Thời lượng</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['9:16', '16:9', '1:1'].map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setAspectRatio(ar)}
                        className={`py-1.5 rounded-xl border text-xs font-bold ${
                          aspectRatio === ar
                            ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                            : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {['5S', '8S', '10S'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDuration(d)}
                        className={`py-1.5 rounded-xl border text-xs font-bold ${
                          duration === d
                            ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                            : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Collapsible Tùy chỉnh thêm */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                className="w-full flex items-center justify-between py-2 text-xs font-bold text-[var(--pv-text)]"
              >
                <span>Tùy chỉnh thêm ({serverUi} · {speedUi})</span>
                <PvIcon name="chevronDown" previewId="preview10" size={14} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
              {settingsOpen && (
                <div className="grid grid-cols-2 gap-2 pt-1">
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
              )}
            </div>
          </div>

          {/* Sticky Bottom CTA */}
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
              {isSubmitting ? 'Đang gửi lệnh tạo video...' : `Tạo video · ${estimatedCost} Vcoin`}
            </button>
          </div>
        </aside>

        {/* ==================== RIGHT WORKSPACE AREA ==================== */}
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

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
                {[
                  { id: 'templates' as const, label: 'Mẫu' },
                  { id: 'results' as const, label: 'Kết quả' },
                  { id: 'uploads' as const, label: 'Tải lên' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWorkspaceTab(tab.id)}
                    className={`px-3.5 py-1 rounded-full text-xs font-bold transition-colors ${
                      workspaceTab === tab.id
                        ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                        : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="hidden sm:flex items-center p-1 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] gap-0.5">
                {[
                  { label: 'Tất cả', count: latestVideoUrl ? 1 : 0, active: true },
                  { label: 'Hoàn thành', count: latestVideoUrl ? 1 : 0, active: false },
                  { label: 'Đang xử lý', count: queueStats.myVideoProcessing, active: false },
                  { label: 'Lỗi', count: 0, active: false },
                ].map((st) => (
                  <span
                    key={st.label}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      st.active ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]' : 'text-[var(--pv-muted)]'
                    }`}
                  >
                    {st.label} {st.count}
                  </span>
                ))}
              </div>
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
              <button
                type="button"
                onClick={() => onNavigateView?.('gallery')}
                className="px-5 py-2.5 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold text-[var(--pv-text)]"
              >
                Mở Lịch sử Video
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-16 h-16 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center">
                <PvIcon name="video" previewId="preview10" size={28} />
              </div>
              <div className="space-y-1">
                <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">Chưa có video nào</h3>
                <p className="text-xs text-[var(--pv-muted)]">
                  {isMotion
                    ? 'Tải lên video vũ đạo mẫu (3–30s) và ảnh nhân vật ở bên trái rồi bấm Tạo video.'
                    : 'Tải ảnh Keyframe và mô tả chuyển động ở bên trái rồi bấm Tạo video.'}
                </p>
              </div>
              <div className="tst-card rounded-2xl p-4 max-w-sm text-left space-y-2 bg-[var(--pv-accent-soft)]/35">
                <div className="text-xs font-extrabold text-[var(--pv-text)]">Mới dùng? Xem 1 phút</div>
                <p className="text-[11px] text-[var(--pv-muted)]">
                  {isMotion
                    ? 'Dán một video trend TikTok, thêm một ảnh nhân vật Audition để tạo video nhảy khớp từng nhịp.'
                    : 'Dùng Đạo diễn Claude AI để tự động viết kịch bản quay phim chuyên nghiệp.'}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('guide')}
                  className="text-xs font-bold text-[var(--pv-accent-deep)] hover:underline"
                >
                  Xem hướng dẫn →
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
