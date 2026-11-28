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

      {/* Compact Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 border border-white/10 rounded-2xl p-2">
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('video_ai_gen')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${!isMotion ? 'pv-btn-3d' : 'text-slate-300 hover:bg-white/10'}`}
          >
            Tạo Video AI
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('motion_control_gen')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${isMotion ? 'pv-btn-3d' : 'text-slate-300 hover:bg-white/10'}`}
          >
            Motion Control
          </button>
          <button
            type="button"
            onClick={() => onNavigateView?.('dance_video_orders')}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-pink-300 bg-pink-500/10 border border-pink-400/25"
          >
            Đặt Làm Video ↗
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen((p) => !p)}
            className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white"
          >
            ⚙ {(isMotion ? MOTION_MODELS : VIDEO_MODELS).find((m) => m.id === (isMotion ? motionModel : videoModel))?.name} · {resolution} · {duration}
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('single_photo_gen')}
            className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-xs font-bold text-indigo-300"
          >
            ← Tạo Ảnh 3D
          </button>
        </div>
      </div>

      {settingsOpen && (
        <div className="rounded-2xl bg-slate-950/90 border border-indigo-400/30 p-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Model Video</div>
            <div className="flex flex-wrap gap-1.5">
              {(isMotion ? MOTION_MODELS : VIDEO_MODELS).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => (isMotion ? setMotionModel(m.id) : setVideoModel(m.id))}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${
                    (isMotion ? motionModel : videoModel) === m.id ? 'pv-btn-3d' : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Chất lượng &amp; Thời lượng</div>
            <div className="flex gap-2">
              <select value={resolution} onChange={(e) => setResolution(e.target.value)} className="flex-1 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white">
                {['480P', '720P', '1080P'].map((r) => <option key={r} value={r} className="bg-slate-900">{r}</option>)}
              </select>
              {!isMotion && (
                <select value={duration} onChange={(e) => setDuration(e.target.value)} className="flex-1 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white">
                  {['5S', '8S', '10S'].map((d) => <option key={d} value={d} className="bg-slate-900">{d}</option>)}
                </select>
              )}
            </div>
          </div>

          {!isMotion && (
            <div>
              <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Tỷ lệ khung hình</div>
              <div className="flex gap-1.5">
                {['9:16', '16:9', '1:1'].map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-mono font-bold ${
                      aspectRatio === ar ? 'bg-pink-500 text-white' : 'bg-white/5 text-slate-300 border border-white/10'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Tốc độ &amp; Máy chủ</div>
            <div className="flex gap-2">
              <select value={serverUi} onChange={(e) => setServerUi(e.target.value)} className="flex-1 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white">
                <option value="VIP 2" className="bg-slate-900">VIP 2</option>
                <option value="VIP 1" className="bg-slate-900">VIP 1</option>
              </select>
              <select value={speedUi} onChange={(e) => setSpeedUi(e.target.value as any)} className="flex-1 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white">
                <option value="Nhanh" className="bg-slate-900">Nhanh</option>
                <option value="Tiết kiệm" className="bg-slate-900">Tiết kiệm</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Canvas-First Video Stage */}
      <div className="rounded-3xl bg-gradient-to-b from-slate-950/90 to-fuchsia-950/30 border border-white/10 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => keyframeInputRef.current?.click()}
              className="flex items-center gap-2 bg-indigo-500/15 border border-indigo-400/35 rounded-2xl px-3.5 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25"
            >
              <PvIcon name="image" previewId="preview10" size={16} />
              <span>{keyframe ? '✓ Đã chọn Ảnh Keyframe' : '+ Tải Ảnh Keyframe'}</span>
            </button>

            {isMotion && (
              <button
                type="button"
                onClick={() => motionVideoInputRef.current?.click()}
                className="flex items-center gap-2 bg-pink-500/15 border border-pink-400/35 rounded-2xl px-3.5 py-2 text-xs font-bold text-pink-200 hover:bg-pink-500/25"
              >
                <PvIcon name="video" previewId="preview10" size={16} />
                <span>{motionVideo ? '✓ Đã chọn Video Mẫu' : '+ Tải Video Dance (<30s)'}</span>
              </button>
            )}
          </div>

          <div className="text-[11px] font-mono text-slate-400">
            Luồng video: {queueStats.myVideoProcessing}/{Number.isFinite(queueLimits.user.videoProcessing) ? queueLimits.user.videoProcessing : '∞'} · Số dư: {userBalance.toLocaleString('vi-VN')} VC
          </div>
        </div>

        <div className="min-h-[260px] sm:min-h-[320px] rounded-2xl bg-slate-950/60 border border-white/10 flex items-center justify-center p-4">
          {latestVideoUrl ? (
            <video src={latestVideoUrl} controls className="max-h-[360px] rounded-xl" />
          ) : (
            <div className="text-center space-y-2 max-w-md">
              <div className="w-12 h-12 rounded-2xl bg-pink-500/20 border border-pink-400/30 text-pink-300 flex items-center justify-center mx-auto">
                <PvIcon name="video" previewId="preview10" size={22} />
              </div>
              <div className="pv-display text-lg font-bold text-white">
                {isMotion ? 'Motion Control Dance Stage' : `Video AI Stage · ${aspectRatio} · ${resolution}`}
              </div>
              <p className="text-xs text-slate-400">
                Tải ảnh Keyframe phía trên, dùng Đạo diễn Claude AI hoặc nhập kịch bản bên dưới rồi nhấn Render Video.
              </p>
            </div>
          )}
        </div>

        {/* Floating Command Composer */}
        <div className="rounded-2xl bg-slate-950/90 border border-indigo-400/30 p-3 sm:p-4 space-y-3 shadow-2xl">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Mô tả chuyển động nhân vật, góc máy, ánh sáng sân khấu..."
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 outline-none resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              {!isMotion && (
                <button
                  type="button"
                  disabled={isDirecting || !keyframe}
                  onClick={() => void handleAiDirector()}
                  className="px-3.5 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-xs font-bold text-indigo-300 disabled:opacity-45"
                >
                  {isDirecting ? 'Claude đang viết...' : '✨ Đạo diễn Claude AI'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-slate-300"
              >
                {settingsOpen ? 'Ẩn cấu hình' : 'Tùy chỉnh Model & Thời lượng'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xs font-extrabold text-pink-400">{estimatedCost} Vcoin</span>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleRender()}
                className="pv-btn-3d px-6 py-2.5 rounded-full text-xs font-extrabold uppercase tracking-wider disabled:opacity-60"
              >
                {isSubmitting ? 'Đang gửi...' : 'Render Video AI →'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
