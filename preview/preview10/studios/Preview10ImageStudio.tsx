import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationGuideImages,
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
import { downloadAssetToBrowser } from '../../../services/downloadService';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getCompatibleGenerationResolutions,
  getCompatibleGenerationServers,
  getCompatibleGenerationSpeeds,
  getGenerationAspectRatios,
  getGenerationCostBreakdown,
  getGenerationModelId,
  resolveGenerationSelection,
  sanitizePricingEntriesWithRuntimeModels,
  tstServerToUi,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstGenerationTier,
  type TstPricingEntry,
} from '../../../services/tstCatalog';
import {
  buildAuditionKoreaMmoStylePrompt,
  DEFAULT_IMAGE_NEGATIVE_PROMPT,
  GPT_IMAGE_25_REFERENCE_LOCK_PROMPT,
} from '../../../shared/imagePromptDefaults';
import { analyzeCharacterAppearanceProfile } from '../../../utils/imageProcessor';
import type { CharacterReferenceGroup, ImageGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Feature, ViewId } from '../../../types';
import { PvIcon } from '../../shared/PreviewIcons';

interface Preview10ImageStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

const MODE_LIST = [
  { id: 'single_photo_gen', label: 'Ảnh Đơn', count: 1 },
  { id: 'couple_photo_gen', label: 'Ảnh Đôi', count: 2 },
  { id: 'group_3_gen', label: 'Nhóm 3', count: 3 },
  { id: 'group_4_gen', label: 'Nhóm 4', count: 4 },
  { id: 'group_5_gen', label: 'Nhóm 5', count: 5 },
  { id: 'group_6_gen', label: 'Nhóm 6', count: 6 },
  { id: 'group_7_gen', label: 'Nhóm 7', count: 7 },
  { id: 'group_8_gen', label: 'Nhóm 8', count: 8 },
] as const;

const MODEL_CARDS: Array<{ tier: TstGenerationTier; name: string; tag: string }> = [
  { tier: 'gpt', name: 'GPT Image 2', tag: 'BEST' },
  { tier: 'gpt_26_flare', name: 'GPT 2.6 Flare', tag: 'MỚI' },
  { tier: 'gpt_26_sunburst', name: 'GPT 2.6 Sunburst', tag: 'PRO' },
  { tier: 'flash', name: 'Nano Banana 2', tag: 'RẺ' },
  { tier: 'pro', name: 'Nano Banana Pro', tag: 'HOT' },
];

export const Preview10ImageStudio: React.FC<Preview10ImageStudioProps> = ({
  feature,
  onNavigateToFeature,
  onNavigateView,
}) => {
  const { notify } = useNotification();
  const activeProvider = useActiveQueueProvider();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, activeProvider);
  const queueLimits = getProviderConcurrencyLimits(activeProvider);

  const activeModeMeta = MODE_LIST.find((m) => m.id === feature.id) || MODE_LIST[0];
  const charCount = activeModeMeta.count;

  const [characters, setCharacters] = useState<Array<{ gender: 'female' | 'male'; image: string | null }>>(() =>
    Array.from({ length: charCount }, () => ({ gender: 'female', image: null }))
  );
  const [poseImage, setPoseImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [aiModel, setAiModel] = useState<TstGenerationTier>('gpt_26_flare');
  const [resolution, setResolution] = useState('2K');
  const [aspectRatio, setAspectRatio] = useState('3:4');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState<string>('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [latestResultUrl, setLatestResultUrl] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState<number>(0);
  const [sampleAssets, setSampleAssets] = useState<{ characterUrl?: string; sampleUrl?: string }>({});

  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [overrides, setOverrides] = useState<AuditionPricingOverride[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<{ kind: 'char'; index: number } | { kind: 'pose' }>({ kind: 'char', index: 0 });

  useEffect(() => {
    setCharacters((prev) =>
      Array.from({ length: charCount }, (_, idx) => prev[idx] || { gender: 'female', image: null })
    );
  }, [charCount]);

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
      getGenerationGuideImages(),
    ])
      .then(([models, pricing, modelPrices, availability, guideImgs]) => {
        if (!mounted) return;
        const filteredModels = applyServerAvailabilityToRuntimeModels(models || [], availability);
        setPricingEntries(sanitizePricingEntriesWithRuntimeModels(pricing || [], filteredModels));
        setOverrides(
          (modelPrices || []).map((mp: ModelPricing) => ({
            modelId: mp.model_id,
            optionId: mp.option_id,
            auditionPriceVcoin: Number((mp as any).audition_price_vcoin ?? (mp as any).price_vcoin ?? 0),
          }))
        );
        if (guideImgs) setSampleAssets(guideImgs as any);
      })
      .catch(() => {});

    const onTerminal = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.asset_type === 'image' && detail.status === 'completed' && detail.image_url) {
        setLatestResultUrl(detail.image_url);
      }
    };
    window.addEventListener('audition:generation-terminal', onTerminal);
    return () => {
      mounted = false;
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, []);

  const modelId = getGenerationModelId(aiModel);
  const availableServers = useMemo(() => {
    const raw = getCompatibleGenerationServers({ tier: aiModel, pricingEntries, resolution: resolution.toLowerCase() });
    return raw.length > 0 ? raw.map((s) => tstServerToUi(s)) : ['VIP 2', 'VIP 1'];
  }, [aiModel, pricingEntries, resolution]);

  const availableResolutions = useMemo(() => {
    const res = getCompatibleGenerationResolutions({ tier: aiModel, pricingEntries, serverId: uiServerToTst(serverUi) });
    return res.length > 0 ? res.map((r) => r.toUpperCase()) : ['1K', '2K', '4K'];
  }, [aiModel, pricingEntries, serverUi]);

  const availableRatios = useMemo(() => {
    const ratios = getGenerationAspectRatios(aiModel);
    return ratios.length > 0 ? ratios : ['1:1', '3:4', '4:3', '9:16', '16:9'];
  }, [aiModel]);

  const costBreakdown = useMemo(() => {
    const speeds = getCompatibleGenerationSpeeds({
      tier: aiModel,
      pricingEntries,
      serverId: uiServerToTst(serverUi),
      resolution: resolution.toLowerCase(),
    });
    const resolved = resolveGenerationSelection({
      tier: aiModel,
      pricingEntries,
      serverId: uiServerToTst(serverUi) || 'vip2',
      resolution: resolution.toLowerCase(),
      speed: speeds.includes(uiSpeedToTst(speedUi) as any) ? (uiSpeedToTst(speedUi) || 'fast') : (speeds[0] || 'fast'),
    });
    return getGenerationCostBreakdown({
      tier: aiModel,
      resolution: (resolved.resolution || resolution.toLowerCase()) as any,
      speed: (resolved.speed || uiSpeedToTst(speedUi) || 'fast') as any,
      serverId: resolved.serverId || uiServerToTst(serverUi) || 'vip2',
      pricingEntries,
      pricingOverrides: overrides,
    });
  }, [aiModel, overrides, pricingEntries, resolution, serverUi, speedUi]);

  const estimatedCost = costBreakdown.available ? costBreakdown.vcoin : charCount * 5;

  const triggerFilePick = (target: { kind: 'char'; index: number } | { kind: 'pose' }) => {
    uploadTargetRef.current = target;
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (uploadTargetRef.current.kind === 'pose') {
        setPoseImage(dataUrl);
      } else {
        const idx = uploadTargetRef.current.index;
        setCharacters((prev) => prev.map((c, i) => (i === idx ? { ...c, image: dataUrl } : c)));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRender = async () => {
    if (isSubmitting) return;
    if (characters.some((c) => !c.image)) {
      notify(`Vui lòng tải đủ ảnh cho ${charCount} nhân vật trước khi Render.`, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const stagedGroups: CharacterReferenceGroup[] = await Promise.all(
        characters.map(async (c, idx) => {
          const uploaded = await uploadFileToR2(c.image!, `inputs/generation/${feature.id}/char-${idx + 1}`).catch(() => c.image!);
          const appearanceProfile = await analyzeCharacterAppearanceProfile(c.image!).catch(() => undefined);
          return {
            characterIndex: idx + 1,
            gender: c.gender,
            appearanceProfile,
            references: [{ source: uploaded, kind: 'face' }],
          };
        })
      );

      const stagedSample = poseImage
        ? await uploadFileToR2(poseImage, `inputs/generation/${feature.id}/sample`).catch(() => poseImage)
        : null;

      const styleDirective = buildAuditionKoreaMmoStylePrompt(prompt.trim() || feature.defaultPrompt || '');
      const fullPrompt = `${GPT_IMAGE_25_REFERENCE_LOCK_PROMPT} ${styleDirective}`.trim();

      const queuePayload: ImageGenerateRecipePayload = {
        recipeType: 'image_generate_recipe_v1',
        modelId,
        prompt: fullPrompt,
        userPromptInput: prompt.trim(),
        systemPromptPrefix: `${GPT_IMAGE_25_REFERENCE_LOCK_PROMPT} ${feature.defaultPrompt || ''}`.trim(),
        characterCount: characters.length,
        resolution: resolution.toLowerCase(),
        aspectRatio,
        speed: uiSpeedToTst(speedUi),
        serverId: uiServerToTst(serverUi),
        negativePrompt: DEFAULT_IMAGE_NEGATIVE_PROMPT,
        characterReferenceGroups: stagedGroups,
        characterImages: stagedGroups.flatMap((g) => g.references.map((r) => r.source)),
        sampleImage: stagedSample,
        sampleAnalysisImage: stagedSample,
        styleImage: null,
        styleAnalysisImage: null,
        stylePrompt: styleDirective,
      };

      await enqueueServerJob({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt: fullPrompt,
        toolId: feature.id,
        toolName: feature.name.en,
        engine: `${aiModel.toUpperCase()} ${resolution}`,
        assetType: 'image',
        costVcoin: estimatedCost,
        queueKind: 'image_generate',
        clientPlatform: 'desktop',
        queuePayload,
      });

      window.dispatchEvent(new Event('balance_updated'));
      notify('Đã gửi yêu cầu tạo ảnh 3D! Kết quả sẽ hiển thị trực tiếp trên sân khấu.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh tạo ảnh.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* 1. Compact Floating Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 border border-white/10 rounded-2xl p-2">
        <div className="flex flex-wrap gap-1">
          {MODE_LIST.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onNavigateToFeature?.(m.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                m.id === feature.id ? 'pv-btn-3d' : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen((p) => !p)}
            className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white"
          >
            ⚙ {MODEL_CARDS.find((m) => m.tier === aiModel)?.name} · {resolution} · {aspectRatio}
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('video_ai_gen')}
            className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/30 text-xs font-bold text-sky-300"
          >
            Video AI →
          </button>
        </div>
      </div>

      {/* Collapsible Engine Popover Bar */}
      {settingsOpen && (
        <div className="rounded-2xl bg-slate-950/90 border border-indigo-400/30 p-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Model AI</div>
            <div className="flex flex-wrap gap-1.5">
              {MODEL_CARDS.map((m) => (
                <button
                  key={m.tier}
                  type="button"
                  onClick={() => setAiModel(m.tier)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold ${
                    aiModel === m.tier ? 'pv-btn-3d' : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Độ phân giải</div>
            <div className="flex gap-1.5">
              {availableResolutions.map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setResolution(res)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-bold ${
                    resolution === res ? 'bg-indigo-500 text-white' : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono text-indigo-300 uppercase mb-2">Tỷ lệ khung hình</div>
            <div className="flex flex-wrap gap-1">
              {availableRatios.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAspectRatio(r)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold ${
                    aspectRatio === r ? 'bg-pink-500 text-white' : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-mono text-indigo-300 uppercase">Tốc độ &amp; Máy chủ</div>
            <div className="flex gap-2">
              <select
                value={serverUi}
                onChange={(e) => setServerUi(e.target.value)}
                className="flex-1 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white"
              >
                {availableServers.map((sv) => (
                  <option key={sv} value={sv} className="bg-slate-900">{sv}</option>
                ))}
              </select>
              <select
                value={speedUi}
                onChange={(e) => setSpeedUi(e.target.value as any)}
                className="flex-1 rounded-xl bg-white/5 border border-white/15 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="Nhanh" className="bg-slate-900">Nhanh</option>
                <option value="Tiết kiệm" className="bg-slate-900">Tiết kiệm</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* 2. Canvas-First Stage (Main Interactive Viewport) */}
      <div className="rounded-3xl bg-gradient-to-b from-slate-950/90 to-indigo-950/40 border border-white/10 p-4 sm:p-6 space-y-5">
        {/* Floating Cast & Pose Strip right on the Canvas */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {characters.map((char, idx) => (
              <div key={idx} className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl p-1.5 pr-2.5">
                {char.image ? (
                  <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0">
                    <img src={char.image} alt={`NV ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, image: null } : c)))}
                      className="absolute inset-0 bg-black/50 opacity-0 hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                    >
                      <PvIcon name="close" previewId="preview10" size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => triggerFilePick({ kind: 'char', index: idx })}
                    className="w-11 h-11 rounded-xl border border-dashed border-indigo-400/50 bg-indigo-500/10 flex items-center justify-center text-indigo-300 hover:bg-indigo-500/20"
                  >
                    <PvIcon name="plus" previewId="preview10" size={16} />
                  </button>
                )}
                <div className="text-left">
                  <div className="text-[11px] font-bold text-white">NV {idx + 1}</div>
                  <button
                    type="button"
                    onClick={() =>
                      setCharacters((p) =>
                        p.map((c, i) => (i === idx ? { ...c, gender: c.gender === 'female' ? 'male' : 'female' } : c))
                      )
                    }
                    className="text-[10px] font-mono text-pink-300 hover:underline"
                  >
                    {char.gender === 'female' ? 'Nữ ↻' : 'Nam ↻'}
                  </button>
                </div>
              </div>
            ))}

            {/* Pose Chip */}
            <button
              type="button"
              onClick={() => triggerFilePick({ kind: 'pose' })}
              className="flex items-center gap-2 bg-sky-500/10 border border-sky-400/30 rounded-2xl px-3 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/20"
            >
              <PvIcon name="image" previewId="preview10" size={15} />
              <span>{poseImage ? '✓ Đã chọn Pose' : '+ Pose Mẫu'}</span>
            </button>

            {sampleAssets.characterUrl && (
              <button
                type="button"
                onClick={() => setCharacters((p) => p.map((c, i) => (i === 0 ? { ...c, image: sampleAssets.characterUrl! } : c)))}
                className="text-xs font-bold text-indigo-300 hover:underline px-2"
              >
                + Ảnh mẫu
              </button>
            )}
          </div>

          <div className="text-[11px] font-mono text-slate-400">
            Luồng: {queueStats.myImageProcessing}/{Number.isFinite(queueLimits.user.imageProcessing) ? queueLimits.user.imageProcessing : '∞'} · Số dư: {userBalance.toLocaleString('vi-VN')} VC
          </div>
        </div>

        {/* Center Visual Stage */}
        <div className="min-h-[260px] sm:min-h-[320px] rounded-2xl bg-slate-950/60 border border-white/10 flex items-center justify-center p-4">
          {latestResultUrl ? (
            <div className="w-full space-y-3 text-center">
              <img src={latestResultUrl} alt="Kết quả AI" className="max-h-[360px] mx-auto rounded-xl object-contain" />
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void downloadAssetToBrowser(latestResultUrl, `audition-ai-${Date.now()}.png`)}
                  className="pv-btn-3d px-5 py-2 rounded-full text-xs font-bold"
                >
                  Tải ảnh 4K
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('gallery')}
                  className="px-4 py-2 rounded-full bg-white/10 text-xs font-bold text-white"
                >
                  Mở Lịch sử
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-2 max-w-md">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center mx-auto">
                <PvIcon name="sparkles" previewId="preview10" size={22} />
              </div>
              <div className="pv-display text-lg font-bold text-white">
                {activeModeMeta.label} · Khung {aspectRatio} · {resolution}
              </div>
              <p className="text-xs text-slate-400">
                Bấm dấu <strong className="text-indigo-300">+</strong> ở dải Nhân vật phía trên để tải ảnh, nhập kịch bản vào thanh lệnh bên dưới và nhấn Render.
              </p>
            </div>
          )}
        </div>

        {/* 3. Floating Raycast-style Command Composer Bar */}
        <div className="rounded-2xl bg-slate-950/90 border border-indigo-400/30 p-3 sm:p-4 space-y-3 shadow-2xl">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Nhập mô tả bối cảnh sân khấu Audition, ánh sáng, trang phục hoặc chọn Prompt Mẫu..."
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 outline-none resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateView?.('prompt_library')}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold text-indigo-300"
              >
                Prompt Mẫu ↗
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-slate-300"
              >
                {settingsOpen ? 'Ẩn cấu hình' : 'Tùy chỉnh Model & Tỷ lệ'}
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
                {isSubmitting ? 'Đang gửi...' : 'Render Ảnh 3D →'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
