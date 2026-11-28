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
    <div className="w-full space-y-3">
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* 1. Studio Mode & Telemetry Bar */}
      <div className="pv-panel rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {MODE_LIST.map((m) => {
            const active = m.id === feature.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onNavigateToFeature?.(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#F4F4F6] text-[#0A0B0E]'
                    : 'text-[#8E93A4] hover:text-[#F4F4F6] hover:bg-white/[0.04]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0A0B0E] border border-white/10 font-mono text-[11px] text-[#8E93A4]">
            <span>Luồng: <strong className="text-[#F4F4F6]">{queueStats.myImageProcessing}/{Number.isFinite(queueLimits.user.imageProcessing) ? queueLimits.user.imageProcessing : '∞'}</strong></span>
            <span className="text-white/20">|</span>
            <span>Số dư: <strong className="text-[#FF5C00]">{userBalance.toLocaleString('vi-VN')} VC</strong></span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen((p) => !p)}
            className="lg:hidden pv-btn-ghost px-3 py-1.5 rounded-xl text-xs font-semibold"
          >
            ⚙ {MODEL_CARDS.find((m) => m.tier === aiModel)?.name} · {resolution}
          </button>
          <button
            type="button"
            onClick={() => onNavigateToFeature?.('video_ai_gen')}
            className="pv-btn-ghost px-3 py-1.5 rounded-xl text-xs font-semibold text-[#F4F4F6]"
          >
            Video AI →
          </button>
        </div>
      </div>

      {/* 2. Pro Darkroom 3-Pane Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* LEFT PANE: Cast & Reference Strip (3 cols) */}
        <div className="lg:col-span-3 pv-panel rounded-2xl p-3.5 space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E93A4]">Nhân vật &amp; Pose</span>
            <span className="font-mono text-[10px] text-[#FF5C00]">{characters.length} SLOT</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            {characters.map((char, idx) => (
              <div key={idx} className="flex items-center gap-2.5 bg-[#0A0B0E] border border-white/10 rounded-xl p-2">
                {char.image ? (
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">
                    <img src={char.image} alt={`NV ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, image: null } : c)))}
                      className="absolute inset-0 bg-black/65 opacity-0 hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                    >
                      <PvIcon name="close" previewId="preview10" size={14} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => triggerFilePick({ kind: 'char', index: idx })}
                    className="w-12 h-12 rounded-lg border border-dashed border-white/25 bg-white/[0.03] flex items-center justify-center text-[#8E93A4] hover:text-[#F4F4F6] hover:border-[#FF5C00]/60 transition-colors shrink-0"
                  >
                    <PvIcon name="plus" previewId="preview10" size={16} />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#F4F4F6]">Nhân vật {idx + 1}</div>
                  <button
                    type="button"
                    onClick={() =>
                      setCharacters((p) =>
                        p.map((c, i) => (i === idx ? { ...c, gender: c.gender === 'female' ? 'male' : 'female' } : c))
                      )
                    }
                    className="font-mono text-[11px] text-[#FF5C00] hover:underline"
                  >
                    {char.gender === 'female' ? 'Nữ ↻' : 'Nam ↻'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Pose Reference & Sample Asset */}
          <div className="pt-1 space-y-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => triggerFilePick({ kind: 'pose' })}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                poseImage
                  ? 'bg-[#FF5C00]/10 border-[#FF5C00]/50 text-[#F4F4F6]'
                  : 'bg-[#0A0B0E] border-white/10 text-[#8E93A4] hover:text-[#F4F4F6] hover:border-white/25'
              }`}
            >
              <span className="flex items-center gap-2">
                <PvIcon name="image" previewId="preview10" size={15} />
                {poseImage ? 'Đã chọn Pose mẫu' : 'Thêm Pose tham chiếu'}
              </span>
              <span className="font-mono text-[10px]">{poseImage ? 'OK' : '+'}</span>
            </button>

            {sampleAssets.characterUrl && (
              <button
                type="button"
                onClick={() => setCharacters((p) => p.map((c, i) => (i === 0 ? { ...c, image: sampleAssets.characterUrl! } : c)))}
                className="w-full py-2 rounded-xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] text-xs font-mono text-[#8E93A4] hover:text-[#F4F4F6]"
              >
                + Nạp ảnh nhân vật mẫu
              </button>
            )}
          </div>
        </div>

        {/* CENTER PANE: Darkroom Viewport & Command Composer (6 cols) */}
        <div className="lg:col-span-6 space-y-3">
          <div className="pv-panel pv-drafting-grid rounded-2xl min-h-[300px] sm:min-h-[380px] flex items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0A0B0E]/90 border border-white/10 font-mono text-[10px] text-[#8E93A4]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5C00]" />
              <span>VIEWPORT · {aspectRatio} · {resolution}</span>
            </div>

            {latestResultUrl ? (
              <div className="w-full space-y-3 text-center pt-6">
                <img src={latestResultUrl} alt="Kết quả AI" className="max-h-[380px] mx-auto rounded-xl border border-white/10 object-contain" />
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadAssetToBrowser(latestResultUrl, `audition-ai-${Date.now()}.png`)}
                    className="pv-btn-accent px-5 py-2 rounded-xl text-xs"
                  >
                    Tải ảnh {resolution}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateView?.('gallery')}
                    className="pv-btn-ghost px-4 py-2 rounded-xl text-xs"
                  >
                    Mở Lịch sử
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-2.5 max-w-sm">
                <div className="w-11 h-11 rounded-xl bg-[#181B23] border border-white/15 text-[#FF5C00] flex items-center justify-center mx-auto">
                  <PvIcon name="sparkles" previewId="preview10" size={20} />
                </div>
                <div className="pv-display text-lg font-bold text-[#F4F4F6]">
                  {activeModeMeta.label} · {MODEL_CARDS.find((m) => m.tier === aiModel)?.name}
                </div>
                <p className="text-xs text-[#8E93A4] leading-relaxed">
                  Tải ảnh nhân vật ở cột trái, chọn thông số ở cột phải và nhập kịch bản bên dưới để Render.
                </p>
              </div>
            )}
          </div>

          {/* Command Composer */}
          <div className="pv-panel rounded-2xl p-3.5 space-y-3">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Mô tả bối cảnh sân khấu Audition, ánh sáng, trang phục hoặc chọn Prompt Mẫu..."
              className="w-full bg-[#0A0B0E] border border-white/10 focus:border-[#FF5C00] rounded-xl p-3 text-sm text-[#F4F4F6] placeholder:text-[#5C6170] outline-none resize-none transition-colors"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateView?.('prompt_library')}
                  className="pv-btn-ghost px-3 py-1.5 rounded-xl text-xs font-semibold"
                >
                  Prompt Mẫu ↗
                </button>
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
                  {isSubmitting ? 'Đang gửi...' : 'Render Ảnh →'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Engine Inspector (3 cols, always open on lg+, collapsible on mobile) */}
        <div className={`lg:col-span-3 pv-panel rounded-2xl p-3.5 space-y-4 ${settingsOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#8E93A4]">Cấu hình Engine</span>
            <span className="font-mono text-[10px] text-[#F4F4F6]">{resolution}</span>
          </div>

          <div>
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase mb-1.5">Model AI</div>
            <div className="grid grid-cols-2 gap-1.5">
              {MODEL_CARDS.map((m) => (
                <button
                  key={m.tier}
                  type="button"
                  onClick={() => setAiModel(m.tier)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-semibold text-left border transition-colors ${
                    aiModel === m.tier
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
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase mb-1.5">Độ phân giải</div>
            <div className="flex gap-1.5">
              {availableResolutions.map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setResolution(res)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-mono font-bold border transition-colors ${
                    resolution === res
                      ? 'bg-[#FF5C00] text-[#0A0B0E] border-[#FF5C00]'
                      : 'bg-[#0A0B0E] text-[#8E93A4] border-white/10 hover:text-[#F4F4F6]'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase mb-1.5">Tỷ lệ khung hình</div>
            <div className="grid grid-cols-3 gap-1.5">
              {availableRatios.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAspectRatio(r)}
                  className={`py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-colors ${
                    aspectRatio === r
                      ? 'bg-[#F4F4F6] text-[#0A0B0E] border-[#F4F4F6]'
                      : 'bg-[#0A0B0E] text-[#8E93A4] border-white/10 hover:text-[#F4F4F6]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="font-mono text-[10px] text-[#8E93A4] uppercase">Máy chủ &amp; Tốc độ</div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={serverUi}
                onChange={(e) => setServerUi(e.target.value)}
                className="rounded-xl bg-[#0A0B0E] border border-white/10 px-2.5 py-2 text-xs text-[#F4F4F6] outline-none"
              >
                {availableServers.map((sv) => (
                  <option key={sv} value={sv} className="bg-[#12141A]">{sv}</option>
                ))}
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
