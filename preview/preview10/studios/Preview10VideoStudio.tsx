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

      {/* 1. Studio Mode & Telemetry Bar */}
      <div className="pv-panel rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('video_ai_gen')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              !isMotion ? 'bg-[#F4F4F6] text-[#0A0B0E]' : 'text-[#8E93A4] hover:text-[#F4F4F6] hover:bg-white/[0.04]'
            }`}
          >
            Tạo Video AI
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('motion_control_gen')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              isMotion ? 'bg-[#F4F4F6] text-[#0A0B0E]' : 'text-[#8E93A4] hover:text-[#F4F4F6] hover:bg-white/[0.04]'
            }`}
          >
            Motion Control
          </button>
          <button
            type="button"
            onClick={() => onNavigateView?.('dance_video_orders')}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#FF5C00] bg-[#FF5C00]/10 border border-[#FF5C00]/30 hover:bg-[#FF5C00]/15"
          >
            Đặt Làm Video ↗
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0A0B0E] border border-white/10 font-mono text-[11px] text-[#8E93A4]">
            <span>Luồng video: <strong className="text-[#F4F4F6]">{queueStats.myVideoProcessing}/{Number.isFinite(queueLimits.user.videoProcessing) ? queueLimits.user.videoProcessing : '∞'}</strong></span>
            <span className="text-white/20">|</span>
            <span>Số dư: <strong className="text-[#FF5C00]">{userBalance.toLocaleString('vi-VN')} VC</strong></span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen((p) => !p)}
            className="lg:hidden pv-btn-ghost px-3 py-1.5 rounded-xl text-xs font-semibold"
          >
            ⚙ {(isMotion ? MOTION_MODELS : VIDEO_MODELS).find((m) => m.id === (isMotion ? motionModel : videoModel))?.name} · {resolution}
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('single_photo_gen')}
            className="pv-btn-ghost px-3 py-1.5 rounded-xl text-xs font-semibold text-[#F4F4F6]"
          >
            ← Tạo Ảnh 3D
          </button>
        </div>
      </div>

      {/* 2. Pro Darkroom 3-Pane Video Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* LEFT PANE: Keyframe & Motion Input (3 cols) */}
        <div className="lg:col-span-3 pv-panel rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E93A4]">Nguồn đầu vào</span>
            <span className="font-mono text-[10px] text-[#FF5C00]">{isMotion ? '2 INPUT' : '1 INPUT'}</span>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => keyframeInputRef.current?.click()}
              className={`w-full rounded-xl border p-3 text-left transition-colors ${
                keyframe
                  ? 'bg-[#FF5C00]/10 border-[#FF5C00]/50 text-[#F4F4F6]'
                  : 'bg-[#0A0B0E] border-white/10 text-[#8E93A4] hover:text-[#F4F4F6] hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-2">
                  <PvIcon name="image" previewId="preview10" size={15} />
                  {keyframe ? 'Đã chọn Keyframe' : 'Tải Ảnh Keyframe'}
                </span>
                <span className="font-mono text-[10px]">{keyframe ? 'OK' : '+'}</span>
              </div>
              {keyframe && (
                <img src={keyframe} alt="Keyframe" className="mt-2.5 w-full h-28 object-cover rounded-lg border border-white/10" />
              )}
            </button>

            {isMotion && (
              <button
                type="button"
                onClick={() => motionVideoInputRef.current?.click()}
                className={`w-full rounded-xl border p-3 text-left transition-colors ${
                  motionVideo
                    ? 'bg-[#FF5C00]/10 border-[#FF5C00]/50 text-[#F4F4F6]'
                    : 'bg-[#0A0B0E] border-white/10 text-[#8E93A4] hover:text-[#F4F4F6] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-2">
                    <PvIcon name="video" previewId="preview10" size={15} />
                    {motionVideo ? 'Đã chọn Video Dance' : 'Video Dance (<30s)'}
                  </span>
                  <span className="font-mono text-[10px]">{motionVideo ? 'OK' : '+'}</span>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* CENTER PANE: Video Darkroom Viewport & Composer (6 cols) */}
        <div className="lg:col-span-6 space-y-3">
          <div className="pv-panel pv-drafting-grid rounded-2xl min-h-[300px] sm:min-h-[380px] flex items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0A0B0E]/90 border border-white/10 font-mono text-[10px] text-[#8E93A4]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5C00]" />
              <span>{isMotion ? 'MOTION STAGE' : `VIDEO STAGE · ${aspectRatio}`} · {resolution} · {duration}</span>
            </div>

            {latestVideoUrl ? (
              <video src={latestVideoUrl} controls className="max-h-[360px] rounded-xl border border-white/10 mt-6" />
            ) : (
              <div className="text-center space-y-2.5 max-w-sm">
                <div className="w-11 h-11 rounded-xl bg-[#181B23] border border-white/15 text-[#FF5C00] flex items-center justify-center mx-auto">
                  <PvIcon name="video" previewId="preview10" size={20} />
                </div>
                <div className="pv-display text-lg font-bold text-[#F4F4F6]">
                  {isMotion ? 'Motion Control Dance Stage' : `Video AI Stage · ${aspectRatio} · ${resolution}`}
                </div>
                <p className="text-xs text-[#8E93A4] leading-relaxed">
                  Tải ảnh Keyframe ở cột trái, dùng Đạo diễn Claude AI hoặc nhập kịch bản bên dưới rồi nhấn Render Video.
                </p>
              </div>
            )}
          </div>

          <div className="pv-panel rounded-2xl p-3.5 space-y-3">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Mô tả chuyển động nhân vật, góc máy, ánh sáng sân khấu..."
              className="w-full bg-[#0A0B0E] border border-white/10 focus:border-[#FF5C00] rounded-xl p-3 text-sm text-[#F4F4F6] placeholder:text-[#5C6170] outline-none resize-none transition-colors"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {!isMotion && (
                  <button
                    type="button"
                    disabled={isDirecting || !keyframe}
                    onClick={() => void handleAiDirector()}
                    className="pv-btn-ghost px-3.5 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-45"
                  >
                    {isDirecting ? 'Claude đang viết...' : '✦ Đạo diễn Claude AI'}
                  </button>
                )}
                <span className="sm:hidden font-mono text-[11px] text-[#8E93A4]">
                  {userBalance.toLocaleString('vi-VN')} VC
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold text-[#FF5C00]">{estimatedCost} Vcoin</span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleRender()}
                  className="pv-btn-accent px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang gửi...' : 'Render Video AI →'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Video Engine Inspector (3 cols) */}
        <div className={`lg:col-span-3 pv-panel rounded-2xl p-3.5 space-y-4 ${settingsOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E93A4]">Cấu hình Video</span>
            <span className="font-mono text-[10px] text-[#F4F4F6]">{resolution}</span>
          </div>

          <div>
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase mb-1.5">Model Video</div>
            <div className="grid grid-cols-1 gap-1.5">
              {(isMotion ? MOTION_MODELS : VIDEO_MODELS).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => (isMotion ? setMotionModel(m.id) : setVideoModel(m.id))}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold text-left border transition-colors ${
                    (isMotion ? motionModel : videoModel) === m.id
                      ? 'bg-[#F4F4F6] text-[#0A0B0E] border-[#F4F4F6]'
                      : 'bg-[#0A0B0E] text-[#8E93A4] border-white/10 hover:text-[#F4F4F6]'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase mb-1.5">Chất lượng &amp; Thời lượng</div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                className="rounded-xl bg-[#0A0B0E] border border-white/10 px-2.5 py-2 text-xs text-[#F4F4F6] outline-none"
              >
                {['480P', '720P', '1080P'].map((r) => <option key={r} value={r} className="bg-[#12141A]">{r}</option>)}
              </select>
              {!isMotion && (
                <select
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="rounded-xl bg-[#0A0B0E] border border-white/10 px-2.5 py-2 text-xs text-[#F4F4F6] outline-none"
                >
                  {['5S', '8S', '10S'].map((d) => <option key={d} value={d} className="bg-[#12141A]">{d}</option>)}
                </select>
              )}
            </div>
          </div>

          {!isMotion && (
            <div>
              <div className="font-mono text-[10px] text-[#8E93A4] uppercase mb-1.5">Tỷ lệ khung hình</div>
              <div className="flex gap-1.5">
                {['9:16', '16:9', '1:1'].map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-mono font-bold border transition-colors ${
                      aspectRatio === ar
                        ? 'bg-[#FF5C00] text-[#0A0B0E] border-[#FF5C00]'
                        : 'bg-[#0A0B0E] text-[#8E93A4] border-white/10 hover:text-[#F4F4F6]'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase">Máy chủ &amp; Tốc độ</div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={serverUi}
                onChange={(e) => setServerUi(e.target.value)}
                className="rounded-xl bg-[#0A0B0E] border border-white/10 px-2.5 py-2 text-xs text-[#F4F4F6] outline-none"
              >
                <option value="VIP 2" className="bg-[#12141A]">VIP 2</option>
                <option value="VIP 1" className="bg-[#12141A]">VIP 1</option>
              </select>
              <select
                value={speedUi}
                onChange={(e) => setSpeedUi(e.target.value as any)}
                className="rounded-xl bg-[#0A0B0E] border border-white/10 px-2.5 py-2 text-xs text-[#F4F4F6] outline-none"
              >
                <option value="Nhanh" className="bg-[#12141A]">Nhanh</option>
                <option value="Tiết kiệm" className="bg-[#12141A]">Tiết kiệm</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
