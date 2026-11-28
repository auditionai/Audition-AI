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
  { id: 'grok-imagine-video', name: 'Grok Imagine Video', tag: 'GIÁ RẺ', desc: 'Tạo video nhanh, chi phí thấp' },
  { id: 'seedance-1.0-pro', name: 'Seedance Pro', tag: 'HOT', desc: 'Chuyển động mượt, hỗ trợ 1080P' },
  { id: 'kling-v2-master', name: 'Kling AI v2 Master', tag: 'CINEMA', desc: 'Chất lượng điện ảnh cao cấp' },
];

const MOTION_MODELS = [
  { id: 'kling-motion-control-2.6', name: 'Motion Control 2.6', tag: 'NHANH', desc: 'Copy dance mẫu ổn định' },
  { id: 'kling-motion-control-3.0', name: 'Motion Control 3.0', tag: 'MỚI', desc: 'Khớp chuyển động chi tiết hơn' },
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
  const [mobileTab, setMobileTab] = useState<'media' | 'script' | 'config'>('media');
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
    Promise.all([
      getUserProfile(),
      fetchTstModels(),
      fetchTstPricing(),
      getModelPricing(),
      getTstServerAvailabilityConfig(),
    ])
      .then(([profile, models, pricing, modelPrices, availability]) => {
        if (!mounted) return;
        if (profile) setUserBalance(Number(profile.vcoin_balance || 0));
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
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, []);

  const costBreakdown = useMemo(() => {
    if (isMotion) {
      return getMotionCostBreakdown({
        modelId: motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi),
        serverId: uiServerToTst(serverUi),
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
        scriptOptions: {
          style: 'Cinematic điện ảnh',
          targetModel: videoModel,
        },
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
    <div className="w-full space-y-5 pb-20 lg:pb-0">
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

      {/* Top Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/5 border border-white/10 rounded-2xl p-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('video_ai_gen')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold ${!isMotion ? 'pv-btn-3d' : 'text-slate-300 hover:bg-white/10'}`}
          >
            Tạo Video AI
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('motion_control_gen')}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold ${isMotion ? 'pv-btn-3d' : 'text-slate-300 hover:bg-white/10'}`}
          >
            Motion Control (Copy Dance)
          </button>
          <button
            type="button"
            onClick={() => onNavigateView?.('dance_video_orders')}
            className="px-4 py-1.5 rounded-xl text-xs font-bold text-pink-300 bg-pink-500/10 border border-pink-400/25"
          >
            Đặt Làm Video Theo Mẫu ↗
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigateToFeature?.('single_photo_gen')}
          className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-indigo-300"
        >
          ← Chuyển sang Tạo Ảnh 3D
        </button>
      </div>

      {/* Mobile Tabs */}
      <div className="lg:hidden grid grid-cols-3 gap-1.5 bg-white/5 p-1 rounded-2xl border border-white/10">
        {(
          [
            { id: 'media', label: '1. Media đầu vào' },
            { id: 'script', label: '2. Kịch bản AI' },
            { id: 'config', label: '3. Render Video' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileTab(t.id)}
            className={`py-2 rounded-xl text-xs font-bold ${mobileTab === t.id ? 'pv-btn-3d' : 'text-slate-400'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3-Column Pro Video Timeline Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Keyframe & Motion Video */}
        <div className={`lg:col-span-3 space-y-4 ${mobileTab === 'media' ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
            <div className="text-xs font-mono font-bold text-indigo-300 uppercase">Ảnh Keyframe Nhân Vật</div>
            {keyframe ? (
              <div className="relative rounded-xl overflow-hidden aspect-[3/4] bg-slate-900">
                <img src={keyframe} alt="Keyframe" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setKeyframe(null)}
                  className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white"
                >
                  <PvIcon name="close" previewId="preview10" size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => keyframeInputRef.current?.click()}
                className="w-full aspect-[4/3] rounded-xl border border-dashed border-indigo-400/40 bg-indigo-500/5 hover:bg-indigo-500/10 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-300"
              >
                <PvIcon name="image" previewId="preview10" size={20} className="text-indigo-400" />
                <span className="font-bold">Tải Ảnh Keyframe</span>
              </button>
            )}
          </div>

          {isMotion && (
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
              <div className="text-xs font-mono font-bold text-pink-300 uppercase">Video Motion Mẫu (&lt;30s)</div>
              {motionVideo ? (
                <div className="space-y-2">
                  <video src={motionVideo} controls className="w-full rounded-xl aspect-video bg-black" />
                  <button type="button" onClick={() => setMotionVideo(null)} className="text-xs text-rose-400 font-bold">
                    Xóa video mẫu
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => motionVideoInputRef.current?.click()}
                  className="w-full py-6 rounded-xl border border-dashed border-pink-400/40 bg-pink-500/5 hover:bg-pink-500/10 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-300"
                >
                  <PvIcon name="video" previewId="preview10" size={20} className="text-pink-400" />
                  <span className="font-bold">Tải Video Nhảy Mẫu (9:16)</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* CENTER: AI Director & Video Stage */}
        <div className={`lg:col-span-5 space-y-4 ${mobileTab === 'script' ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-5 space-y-4">
            <div className="min-h-[240px] rounded-2xl bg-gradient-to-br from-slate-900 to-fuchsia-950/40 border border-white/10 flex items-center justify-center p-4">
              {latestVideoUrl ? (
                <video src={latestVideoUrl} controls className="w-full max-h-[320px] rounded-xl" />
              ) : (
                <div className="text-center space-y-2 max-w-xs">
                  <div className="w-12 h-12 rounded-2xl bg-pink-500/20 border border-pink-400/30 text-pink-300 flex items-center justify-center mx-auto">
                    <PvIcon name="video" previewId="preview10" size={22} />
                  </div>
                  <div className="text-sm font-bold text-white">
                    {isMotion ? 'Sân khấu Motion Control 3D' : 'Sân khấu Video AI Điện Ảnh'}
                  </div>
                  <p className="text-xs text-slate-400">
                    Sử dụng Đạo diễn Claude AI để tạo kịch bản chuyển động mượt mà trước khi Render.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-mono font-bold text-pink-300 uppercase">Kịch bản chuyển động</label>
                {!isMotion && (
                  <button
                    type="button"
                    disabled={isDirecting || !keyframe}
                    onClick={() => void handleAiDirector()}
                    className="px-3 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-[11px] font-bold text-indigo-300 disabled:opacity-45"
                  >
                    {isDirecting ? 'Claude đang viết...' : '✨ Đạo diễn Claude AI'}
                  </button>
                )}
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                placeholder="Mô tả góc máy, bước nhảy, ánh sáng sân khấu và chuyển động nhân vật..."
                className="w-full rounded-xl bg-white/5 border border-white/15 p-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-pink-400"
              />
            </div>
          </div>
        </div>

        {/* RIGHT: Engine Inspector & Render */}
        <div className={`lg:col-span-4 space-y-4 ${mobileTab === 'config' ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-4">
            <div className="text-xs font-mono font-bold text-indigo-300 uppercase">Chọn Model Video</div>
            <div className="space-y-2">
              {(isMotion ? MOTION_MODELS : VIDEO_MODELS).map((m) => {
                const active = (isMotion ? motionModel : videoModel) === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => (isMotion ? setMotionModel(m.id) : setVideoModel(m.id))}
                    className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                      active ? 'pv-btn-3d border-transparent' : 'bg-slate-950/60 border-white/10 hover:border-indigo-400/50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{m.name}</div>
                      <div className={`text-[11px] ${active ? 'text-white/80' : 'text-slate-400'}`}>{m.desc}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-black/30 text-[10px] font-mono font-bold">{m.tag}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-mono text-slate-400 mb-1">Chất lượng</div>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="w-full rounded-lg bg-slate-950/80 border border-white/15 px-2.5 py-2 text-xs text-white outline-none"
                >
                  {['480P', '720P', '1080P'].map((r) => (
                    <option key={r} value={r} className="bg-slate-900">
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400 mb-1">{isMotion ? 'Máy chủ' : 'Thời lượng'}</div>
                {isMotion ? (
                  <select
                    value={serverUi}
                    onChange={(e) => setServerUi(e.target.value)}
                    className="w-full rounded-lg bg-slate-950/80 border border-white/15 px-2.5 py-2 text-xs text-white outline-none"
                  >
                    {['VIP 2', 'VIP 1'].map((s) => (
                      <option key={s} value={s} className="bg-slate-900">
                        {s}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full rounded-lg bg-slate-950/80 border border-white/15 px-2.5 py-2 text-xs text-white outline-none"
                  >
                    {['5S', '8S', '10S'].map((d) => (
                      <option key={d} value={d} className="bg-slate-900">
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {!isMotion && (
              <div className="grid grid-cols-3 gap-1.5">
                {['9:16', '16:9', '1:1'].map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`py-1.5 rounded-lg text-xs font-mono font-bold ${
                      aspectRatio === ar ? 'bg-pink-500 text-white' : 'bg-slate-950/60 text-slate-300 border border-white/10'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
              <span className="text-slate-400">Tốc độ xử lý</span>
              <div className="flex gap-1 bg-slate-950/60 p-0.5 rounded-lg">
                {(['Nhanh', 'Tiết kiệm'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeedUi(sp)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${speedUi === sp ? 'bg-indigo-500 text-white' : 'text-slate-400'}`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-indigo-400/25 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Chi phí dự kiến</span>
                <span className="font-mono text-base font-extrabold text-pink-400">{estimatedCost} Vcoin</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                <span>Số dư: {userBalance.toLocaleString('vi-VN')} VC</span>
                <span>Luồng video: {queueStats.myVideoProcessing}/{Number.isFinite(queueLimits.user.videoProcessing) ? queueLimits.user.videoProcessing : '∞'}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleRender()}
              className="pv-btn-3d w-full py-3.5 rounded-2xl text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
            >
              {isSubmitting ? 'Đang gửi lệnh Render...' : 'Render Video AI Ngay →'}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Fixed Bottom Render Bar */}
      <div className="lg:hidden fixed bottom-[84px] left-3 right-3 z-20 bg-slate-950/95 backdrop-blur-xl border border-indigo-400/35 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xl">
        <div>
          <div className="text-[10px] text-slate-400 font-mono">CHI PHÍ VIDEO</div>
          <div className="text-sm font-mono font-extrabold text-pink-400">{estimatedCost} Vcoin</div>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleRender()}
          className="pv-btn-3d px-5 py-2.5 rounded-xl text-xs font-extrabold"
        >
          {isSubmitting ? 'Đang gửi...' : 'Render Video →'}
        </button>
      </div>
    </div>
  );
};
