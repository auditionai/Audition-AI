import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_CONFIG } from '../../../constants';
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
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import { buildAuditionKoreaMmoStylePrompt, DEFAULT_IMAGE_NEGATIVE_PROMPT, GPT_IMAGE_25_REFERENCE_LOCK_PROMPT } from '../../../shared/imagePromptDefaults';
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

const MODEL_CARDS: Array<{ tier: TstGenerationTier; name: string; tag: string; desc: string }> = [
  { tier: 'gpt', name: 'GPT Image 2', tag: 'BEST', desc: 'Ổn định nhất cho nhân vật 3D' },
  { tier: 'gpt_26_flare', name: 'GPT 2.6 Flare', tag: 'MỚI', desc: 'Nhanh, bám prompt chuẩn xác' },
  { tier: 'gpt_26_sunburst', name: 'GPT 2.6 Sunburst', tag: 'PRO', desc: 'Ánh sáng & chi tiết điện ảnh' },
  { tier: 'flash', name: 'Nano Banana 2', tag: 'TIẾT KIỆM', desc: 'Nhanh, chi phí thấp' },
  { tier: 'pro', name: 'Nano Banana Pro', tag: 'HOT', desc: 'Cân bằng tốc độ & độ nét 4K' },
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

  const [mobileTab, setMobileTab] = useState<'cast' | 'prompt' | 'config'>('cast');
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [latestResultUrl, setLatestResultUrl] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState<number>(0);
  const [sampleAssets, setSampleAssets] = useState<{ characterUrl?: string; sampleUrl?: string }>({});

  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [runtimeModels, setRuntimeModels] = useState<TstRuntimeModel[]>([]);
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
    Promise.all([
      getUserProfile(),
      fetchTstModels(),
      fetchTstPricing(),
      getModelPricing(),
      getTstServerAvailabilityConfig(),
      getGenerationGuideImages(),
    ])
      .then(([profile, models, pricing, modelPrices, availability, guideImgs]) => {
        if (!mounted) return;
        if (profile) setUserBalance(Number(profile.vcoin_balance || 0));
        const filteredModels = applyServerAvailabilityToRuntimeModels(models || [], availability);
        setRuntimeModels(filteredModels);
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
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, []);

  const modelId = getGenerationModelId(aiModel);
  const availableServers = useMemo(() => {
    const raw = getCompatibleGenerationServers({
      tier: aiModel,
      pricingEntries,
      resolution: resolution.toLowerCase(),
    });
    return raw.length > 0 ? raw.map((s) => tstServerToUi(s)) : ['VIP 2', 'VIP 1'];
  }, [aiModel, pricingEntries, resolution]);

  const availableResolutions = useMemo(() => {
    const res = getCompatibleGenerationResolutions({
      tier: aiModel,
      pricingEntries,
      serverId: uiServerToTst(serverUi),
    });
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
  }, [aiModel, modelId, overrides, pricingEntries, resolution, serverUi, speedUi]);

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
      const jobId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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
        id: jobId,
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
      notify('Đã gửi yêu cầu tạo ảnh 3D! Kết quả sẽ hiển thị ngay tại khung xem trước hoặc Lịch sử.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh tạo ảnh.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-5 pb-20 lg:pb-0">
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* 1. Clean Top Studio Mode Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white/5 border border-white/10 rounded-2xl p-2.5">
        <div className="flex flex-wrap gap-1.5">
          {MODE_LIST.map((m) => {
            const active = m.id === feature.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onNavigateToFeature?.(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  active ? 'pv-btn-3d' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('video_ai_gen')}
            className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-sky-300 hover:bg-white/10"
          >
            Chuyển sang Video AI →
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('magic_editor_pro')}
            className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-pink-300 hover:bg-white/10"
          >
            Chỉnh sửa ảnh
          </button>
        </div>
      </div>

      {/* Mobile 3-Tab Switcher */}
      <div className="lg:hidden grid grid-cols-3 gap-1.5 bg-white/5 p-1 rounded-2xl border border-white/10">
        {(
          [
            { id: 'cast', label: '1. Nhân vật' },
            { id: 'prompt', label: '2. Prompt & Khung' },
            { id: 'config', label: '3. Render 4K' },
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

      {/* 2. Brand-New 3-Column Pro Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT RAIL: Cast & Pose Uploaders */}
        <div className={`lg:col-span-3 space-y-4 ${mobileTab === 'cast' ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-indigo-300 uppercase">Nhân vật ({charCount})</span>
              {sampleAssets.characterUrl && (
                <button
                  type="button"
                  onClick={() => setCharacters((prev) => prev.map((c, i) => (i === 0 ? { ...c, image: sampleAssets.characterUrl! } : c)))}
                  className="text-[11px] font-bold text-pink-400 hover:underline"
                >
                  Dùng ảnh mẫu
                </button>
              )}
            </div>

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {characters.map((char, idx) => (
                <div key={idx} className="rounded-xl bg-slate-950/60 border border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Nhân vật {idx + 1}</span>
                    <div className="flex bg-white/5 rounded-lg p-0.5 text-[10px] font-bold">
                      {(['female', 'male'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, gender: g } : c)))}
                          className={`px-2 py-0.5 rounded-md ${char.gender === g ? 'bg-pink-500 text-white' : 'text-slate-400'}`}
                        >
                          {g === 'female' ? 'Nữ' : 'Nam'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {char.image ? (
                    <div className="relative rounded-xl overflow-hidden aspect-[4/3] bg-slate-900">
                      <img src={char.image} alt={`NV ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, image: null } : c)))}
                        className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white"
                      >
                        <PvIcon name="close" previewId="preview10" size={13} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => triggerFilePick({ kind: 'char', index: idx })}
                      className="w-full aspect-[4/3] rounded-xl border border-dashed border-indigo-400/40 bg-indigo-500/5 hover:bg-indigo-500/10 flex flex-col items-center justify-center gap-1.5 text-xs text-slate-300 transition-colors"
                    >
                      <PvIcon name="plus" previewId="preview10" size={20} className="text-indigo-400" />
                      <span className="font-bold">Tải ảnh nhân vật {idx + 1}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-sky-300 uppercase">Ảnh mẫu bố cục (Pose)</span>
              {sampleAssets.sampleUrl && (
                <button
                  type="button"
                  onClick={() => setPoseImage(sampleAssets.sampleUrl!)}
                  className="text-[11px] font-bold text-sky-400 hover:underline"
                >
                  Dùng mẫu
                </button>
              )}
            </div>
            {poseImage ? (
              <div className="relative rounded-xl overflow-hidden aspect-video bg-slate-900">
                <img src={poseImage} alt="Pose" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPoseImage(null)}
                  className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white"
                >
                  <PvIcon name="close" previewId="preview10" size={13} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => triggerFilePick({ kind: 'pose' })}
                className="w-full py-6 rounded-xl border border-dashed border-sky-400/35 bg-sky-500/5 hover:bg-sky-500/10 flex flex-col items-center justify-center gap-1 text-xs text-slate-300"
              >
                <PvIcon name="image" previewId="preview10" size={18} className="text-sky-400" />
                <span className="font-bold">Tải ảnh Pose mẫu (Tùy chọn)</span>
              </button>
            )}
          </div>
        </div>

        {/* CENTER STAGE: Live Aspect Canvas & Prompt Composer */}
        <div className={`lg:col-span-5 space-y-4 ${mobileTab === 'prompt' ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-white uppercase">Khung xem trước &amp; Tỷ lệ ({aspectRatio})</span>
              <span className="text-[11px] font-mono text-emerald-400">{resolution} UHD</span>
            </div>

            <div className="min-h-[260px] rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950/60 border border-white/10 flex items-center justify-center p-4 relative overflow-hidden">
              {latestResultUrl ? (
                <div className="w-full space-y-3">
                  <img src={latestResultUrl} alt="Kết quả AI" className="w-full max-h-[340px] object-contain rounded-xl mx-auto" />
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void downloadAssetToBrowser(latestResultUrl, `audition-ai-${Date.now()}.png`)}
                      className="pv-btn-3d px-4 py-2 rounded-full text-xs font-bold"
                    >
                      Tải ảnh 4K về máy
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
                <div className="text-center space-y-2 max-w-xs">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center mx-auto">
                    <PvIcon name="sparkles" previewId="preview10" size={22} />
                  </div>
                  <div className="text-sm font-bold text-white">Sân khấu Render 3D ({aspectRatio})</div>
                  <p className="text-xs text-slate-400">
                    Tải ảnh nhân vật ở cột trái, mô tả bối cảnh bên dưới và nhấn Render để AI tạo tác phẩm 4K.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono font-bold text-pink-300 uppercase">Kịch bản Prompt</label>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('prompt_library')}
                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-bold text-indigo-300"
                >
                  Chọn Prompt Mẫu ↗
                </button>
              </div>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                placeholder="Mô tả chi tiết bối cảnh sân khấu Audition, ánh sáng neon, trang phục, hiệu ứng..."
                className="w-full rounded-xl bg-white/5 border border-white/15 p-3.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-400"
              />
            </div>
          </div>
        </div>

        {/* RIGHT INSPECTOR: AI Engine & Render Dock */}
        <div className={`lg:col-span-4 space-y-4 ${mobileTab === 'config' ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-4">
            <div className="text-xs font-mono font-bold text-indigo-300 uppercase">1. Chọn Model AI</div>
            <div className="space-y-2">
              {MODEL_CARDS.map((m) => {
                const active = aiModel === m.tier;
                return (
                  <button
                    key={m.tier}
                    type="button"
                    onClick={() => setAiModel(m.tier)}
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
                <div className="text-[11px] font-mono text-slate-400 mb-1.5">Độ phân giải</div>
                <div className="flex gap-1">
                  {availableResolutions.map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setResolution(res)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                        resolution === res ? 'bg-indigo-500 text-white' : 'bg-slate-950/60 text-slate-300 border border-white/10'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono text-slate-400 mb-1.5">Tốc độ &amp; Server</div>
                <select
                  value={serverUi}
                  onChange={(e) => setServerUi(e.target.value)}
                  className="w-full rounded-lg bg-slate-950/80 border border-white/15 px-2.5 py-1.5 text-xs text-white outline-none"
                >
                  {availableServers.map((sv) => (
                    <option key={sv} value={sv} className="bg-slate-900">
                      {sv}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono text-slate-400 mb-1.5">Tỷ lệ khung hình</div>
              <div className="grid grid-cols-4 gap-1.5">
                {availableRatios.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-bold ${
                      aspectRatio === r ? 'bg-pink-500 text-white' : 'bg-slate-950/60 text-slate-300 border border-white/10'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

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

            <div className="rounded-xl bg-slate-950/80 border border-indigo-400/25 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Chi phí dự kiến</span>
                <span className="font-mono text-base font-extrabold text-pink-400">{estimatedCost} Vcoin</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                <span>Số dư: {userBalance.toLocaleString('vi-VN')} VC</span>
                <span>Luồng: {queueStats.myImageProcessing}/{Number.isFinite(queueLimits.user.imageProcessing) ? queueLimits.user.imageProcessing : '∞'}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleRender()}
              className="pv-btn-3d w-full py-3.5 rounded-2xl text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
            >
              {isSubmitting ? 'Đang gửi lệnh Render...' : 'Render Ảnh AI 3D Ngay →'}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Fixed Bottom Render Bar */}
      <div className="lg:hidden fixed bottom-[84px] left-3 right-3 z-20 bg-slate-950/95 backdrop-blur-xl border border-indigo-400/35 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xl">
        <div>
          <div className="text-[10px] text-slate-400 font-mono">CHI PHÍ</div>
          <div className="text-sm font-mono font-extrabold text-pink-400">{estimatedCost} Vcoin</div>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleRender()}
          className="pv-btn-3d px-5 py-2.5 rounded-xl text-xs font-extrabold"
        >
          {isSubmitting ? 'Đang gửi...' : 'Render Ngay →'}
        </button>
      </div>
    </div>
  );
};
