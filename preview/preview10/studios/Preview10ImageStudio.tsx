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
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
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
    <div className="tst-studio-layout">
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* ==================== MOBILE SUB-TAB BAR (Cấu hình | Kết quả + Xem cách làm) ==================== */}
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

      {/* ==================== LEFT CONFIGURATION PANEL (Desktop 440px — exact tramsangtao.com/image) ==================== */}
      <aside
        className={`tst-config-aside ${
          mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
        } flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2] transition-all duration-200 ${
          panelCollapsed ? 'is-collapsed' : ''
        }`}
      >
        {/* Collapse Toggle Handle (20x56px) */}
        <button
          type="button"
          onClick={() => setPanelCollapsed((p) => !p)}
          title="Thu gọn bảng cấu hình"
          className="hidden lg:flex absolute -right-[11px] top-1/2 -translate-y-1/2 z-20 w-5 h-14 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] items-center justify-center text-xs font-bold text-[#4e687b] hover:text-[#263043]"
        >
          «
        </button>

        <div className="p-4 lg:p-6 space-y-4 overflow-y-auto flex-1 relative">
          {/* Continuous Vertical Route Spine (x=12px) */}
          <div className="hidden sm:block pointer-events-none absolute left-3 top-[74px] bottom-0 w-px bg-[#b8c6d2]" />

          {/* Mode Switcher (rounded-lg / rounded-md, 30.6px tall) + Đặt lại */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 grid grid-cols-2 p-0.5 gap-1 rounded-lg bg-[#dce4ec]">
              <button
                type="button"
                onClick={() => onNavigateToFeature?.('single_photo_gen')}
                className={`py-[3px] rounded-md text-[13px] font-semibold transition-colors ${
                  feature.id === 'single_photo_gen'
                    ? 'tst-selected-soft'
                    : 'text-[#4e687b] hover:text-[#263043]'
                }`}
              >
                • Ảnh Đơn
              </button>
              <select
                value={feature.id === 'single_photo_gen' ? 'couple_photo_gen' : feature.id}
                onChange={(e) => onNavigateToFeature?.(e.target.value)}
                className={`py-[3px] px-2 rounded-md text-[13px] font-semibold text-center outline-none cursor-pointer transition-colors ${
                  feature.id !== 'single_photo_gen'
                    ? 'tst-selected-soft'
                    : 'bg-transparent text-[#4e687b]'
                }`}
                aria-label="Chọn Ảnh Đôi hoặc Nhóm 3-8"
              >
                {MODE_LIST.slice(1).map((m) => (
                  <option key={m.id} value={m.id} className="bg-[#fcfdfe] text-[#263043]">
                    ⚡ {m.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setPrompt('');
                setPoseImage(null);
                setCharacters(Array.from({ length: charCount }, () => ({ gender: 'female', image: null })));
              }}
              className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0"
            >
              <span>↺</span>
              <span>Đặt lại</span>
            </button>
          </div>

          {/* Numbered Timeline Steps */}
          <div className="space-y-4">
            {/* Step 1: Mô tả ảnh */}
            <div className="relative space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    1
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Mô tả ảnh</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-[#4e687b]">
                  <button
                    type="button"
                    onClick={() => notify('Đã lưu nháp mô tả!', 'success')}
                    className="hover:text-[#076f77]"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateView?.('prompt_library')}
                    className="hover:text-[#076f77]"
                  >
                    Đã lưu
                  </button>
                </div>
              </div>

              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={7}
                placeholder="Mô tả ý tưởng hình ảnh của bạn chi tiết ở đây (bối cảnh, trang phục, ánh sáng sân khấu Audition)..."
                className="w-full min-h-[180px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] focus:border-[#22d3ee] p-3 text-sm text-[#263043] placeholder:text-[#8a98a9] outline-none resize-none"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm text-[#8a98a9]">💡</span>
                  {['Chân dung', 'Couple', 'Sân khấu', 'Fam 8'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setPrompt((p) => (p ? `${p}, ${chip}` : chip))}
                      className="px-2 py-1 rounded-full bg-[#dce4ec] hover:bg-[#d6f0f3] text-xs font-normal text-[#4e687b] hover:text-[#076f77] transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('prompt_library')}
                  className="text-xs font-medium text-[#076f77] hover:underline shrink-0"
                >
                  Xem mẫu
                </button>
              </div>
            </div>

            {/* Step 2: Nhân vật & Pose */}
            <div className="relative space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    2
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Ảnh nhân vật</span>
                </div>
                {sampleAssets.characterUrl ? (
                  <button
                    type="button"
                    onClick={() => setCharacters((p) => p.map((c, i) => (i === 0 ? { ...c, image: sampleAssets.characterUrl! } : c)))}
                    className="text-xs font-medium text-[#076f77] hover:underline"
                  >
                    + Ảnh mẫu
                  </button>
                ) : (
                  <span className="text-xs text-[#8a98a9]">Tùy chọn</span>
                )}
              </div>

              <div className={charCount === 1 ? 'space-y-2' : 'grid grid-cols-2 gap-2'}>
                {characters.map((char, idx) => (
                  <div
                    key={idx}
                    className="min-h-[88px] rounded-lg bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] px-4 py-3 flex items-center justify-between gap-3.5 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {char.image ? (
                        <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[#cfd9e2]">
                          <img src={char.image} alt={`NV ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, image: null } : c)))}
                            className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 flex items-center justify-center text-white"
                          >
                            <PvIcon name="close" previewId="preview10" size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => triggerFilePick({ kind: 'char', index: idx })}
                          className="w-10 h-10 rounded-full bg-[#dce4ec] flex items-center justify-center text-[#4e687b] hover:text-[#076f77] shrink-0"
                        >
                          <PvIcon name="image" previewId="preview10" size={20} />
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#263043]">
                          {charCount === 1 ? 'Tải ảnh lên' : `Nhân vật ${idx + 1}`}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCharacters((p) =>
                              p.map((c, i) => (i === idx ? { ...c, gender: c.gender === 'female' ? 'male' : 'female' } : c))
                            )
                          }
                          className="text-xs text-[#4e687b] hover:text-[#076f77]"
                        >
                          Giới tính: <strong className="text-[#076f77]">{char.gender === 'female' ? 'Nữ ↻' : 'Nam ↻'}</strong>
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => triggerFilePick({ kind: 'char', index: idx })}
                      className="text-xl font-light text-[#4e687b] hover:text-[#076f77] px-1 shrink-0"
                      aria-label="Tải ảnh"
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => triggerFilePick({ kind: 'pose' })}
                className="w-full py-2 px-3 rounded-lg bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between text-xs font-medium text-[#4e687b]"
              >
                <span className="flex items-center gap-2">
                  <PvIcon name="image" previewId="preview10" size={15} className="text-[#076f77]" />
                  {poseImage ? '✓ Đã chọn ảnh Pose mẫu' : 'Thêm ảnh Pose tham chiếu (Tùy chọn)'}
                </span>
                <span>+</span>
              </button>
            </div>

            {/* Step 3: Model AI */}
            <div className="relative space-y-2">
              <div className="flex items-center gap-2">
                <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                  3
                </span>
                <span className="text-sm font-medium text-[#4e687b]">Model AI</span>
                <span className="h-7 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#a54b08] text-xs font-bold inline-flex items-center">
                  ✓ Chuẩn 4K
                </span>
              </div>
              <select
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value as TstGenerationTier)}
                className="w-full h-[42px] rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-3.5 text-base font-semibold text-[#263043] outline-none"
              >
                {MODEL_CARDS.map((m) => (
                  <option key={m.tier} value={m.tier}>
                    {m.name} [{m.tag}]
                  </option>
                ))}
              </select>
            </div>

            {/* Step 4: Tỷ lệ khung hình */}
            <div className="relative space-y-2">
              <div className="flex items-center">
                <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                  4
                </span>
                <span className="text-sm font-medium text-[#4e687b]">Tỷ lệ khung hình</span>
              </div>
              <div className="grid grid-cols-6 p-1 gap-1 rounded-lg bg-[#dce4ec]">
                {['9:16', '2:3', '3:4', '1:1', '4:3', '16:9']
                  .filter((r) => availableRatios.includes(r) || availableRatios.length === 0)
                  .concat(availableRatios.filter((r) => !['9:16', '2:3', '3:4', '1:1', '4:3', '16:9'].includes(r)))
                  .slice(0, 6)
                  .map((r) => {
                    const active = aspectRatio === r;
                    const boxStyle =
                      r === '9:16'
                        ? 'w-[9px] h-[16px]'
                        : r === '2:3'
                        ? 'w-[11px] h-[16px]'
                        : r === '3:4'
                        ? 'w-[12px] h-[16px]'
                        : r === '1:1'
                        ? 'w-[16px] h-[16px]'
                        : r === '4:3'
                        ? 'w-[16px] h-[12px]'
                        : 'w-[16px] h-[9px]';
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAspectRatio(r)}
                        className={`h-[42px] rounded-md text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                          active
                            ? 'bg-[#d6f0f3] text-[#263043]'
                            : 'text-[#4e687b] hover:text-[#263043]'
                        }`}
                      >
                        <span className={`${boxStyle} rounded-[3px] border-[1.5px] ${active ? 'border-[#076f77]' : 'border-current'}`} />
                        <span>{r}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Tùy chỉnh thêm */}
            <div className="border-t border-[#cfd9e2] pt-3.5 pb-0.5">
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                className="w-full flex items-center justify-between text-sm font-medium text-[#263043]"
              >
                <span className="flex items-center gap-2">
                  <PvIcon name="settings" previewId="preview10" size={16} className="text-[#4e687b]" />
                  <span>Tùy chỉnh thêm</span>
                </span>
                <PvIcon name="chevronDown" previewId="preview10" size={16} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
              {settingsOpen && (
                <div className="grid grid-cols-3 gap-2 pt-2.5">
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-2.5 py-2 text-xs font-semibold text-[#263043]"
                  >
                    {availableResolutions.map((res) => (
                      <option key={res} value={res}>{res}</option>
                    ))}
                  </select>
                  <select
                    value={serverUi}
                    onChange={(e) => setServerUi(e.target.value)}
                    className="rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-2.5 py-2 text-xs font-semibold text-[#263043]"
                  >
                    {availableServers.map((sv) => (
                      <option key={sv} value={sv}>{sv}</option>
                    ))}
                  </select>
                  <select
                    value={speedUi}
                    onChange={(e) => setSpeedUi(e.target.value as any)}
                    className="rounded-lg bg-[#fcfdfe] border border-[#b8c6d2] px-2.5 py-2 text-xs font-semibold text-[#263043]"
                  >
                    <option value="Nhanh">Nhanh</option>
                    <option value="Tiết kiệm">Tiết kiệm</option>
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Bottom CTA matching tramsangtao.com */}
        <div className="sticky bottom-[61px] lg:static z-20 p-4 lg:p-6 lg:pt-3 border-t border-[#cfd9e2] bg-[#f3f6f9]">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleRender()}
            className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-base font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <PvIcon name="image" previewId="preview10" size={20} />
            <span>{isSubmitting ? 'Đang gửi lệnh tạo ảnh...' : `Tạo ảnh · ${estimatedCost} Vcoin`}</span>
          </button>
        </div>
      </aside>

      {/* ==================== RIGHT WORKSPACE / GALLERY AREA ==================== */}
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

        {/* Row 1: Segmented Tabs (Mẫu | Kết quả | Tải lên) */}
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
              { label: 'Tất cả', count: latestResultUrl ? 1 : 0, active: true },
              { label: 'Hoàn thành', count: latestResultUrl ? 1 : 0, active: false },
              { label: 'Đang xử lý', count: queueStats.myImageProcessing, active: false },
              { label: 'Lỗi', count: 0, active: false },
            ].map((st) => (
              <span
                key={st.label}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                  st.active
                    ? 'bg-[#d6f0f3] text-[#076f77]'
                    : 'text-[#4e687b]'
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

        {/* Main Stage Content */}
        {workspaceTab === 'templates' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 overflow-y-auto">
            {[
              { title: 'Chân dung Studio ánh sáng mềm', model: 'NANO BANANA 2.1', img: 'https://tramsangtao.com/latest-model/nano-banana-2.1/hero-portrait.webp' },
              { title: 'Ảnh sản phẩm chuyên nghiệp', model: 'GPT IMAGE 2', img: 'https://cdn.tramsangtao.com/tools/covers/tao-anh-san-pham-after.png?v=1775206619' },
              { title: 'Thời trang Lookbook 4K', model: 'SEEDREAM 5 PRO', img: 'https://tramsangtao.com/hero/hero-card-tryon.webp' },
              { title: 'Tạo nền sản phẩm tự nhiên', model: 'FLUX PRO', img: 'https://cdn.tramsangtao.com/tools/covers/tao-nen-san-pham-after.png?v=1775206619' },
            ].map((tpl) => (
              <button
                key={tpl.title}
                type="button"
                onClick={() => {
                  setPrompt(tpl.title);
                  setWorkspaceTab('results');
                  setMobileSubTab('config');
                }}
                className="rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] overflow-hidden text-left group relative"
              >
                <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#0ea5ad] text-white text-[9px] font-extrabold">
                  {tpl.model}
                </span>
                <img src={tpl.img} alt={tpl.title} className="w-full aspect-[3/4] object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="p-2.5 text-xs font-bold text-[#263043] truncate">{tpl.title}</div>
              </button>
            ))}
          </div>
        ) : latestResultUrl ? (
          <div className="rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2] p-5 space-y-4 flex flex-col items-center">
            <img src={latestResultUrl} alt="Kết quả AI" className="max-h-[460px] rounded-xl object-contain border border-[#cfd9e2]" />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void downloadAssetToBrowser(latestResultUrl, `audition-ai-${Date.now()}.png`)}
                className="tst-btn-cyan px-6 py-2.5 text-xs"
              >
                Tải ảnh {resolution}
              </button>
              <button
                type="button"
                onClick={() => onNavigateView?.('gallery')}
                className="px-5 py-2.5 rounded-xl border border-[#cfd9e2] bg-[#f3f6f9] text-xs font-bold text-[#263043]"
              >
                Xem trong Lịch sử
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6">
            <div className="w-20 h-20 rounded-full bg-[#d6f0f3] border border-[#076f77]/30 text-[#076f77] flex items-center justify-center mb-5">
              <PvIcon name="image" previewId="preview10" size={36} />
            </div>
            <h3 className="pv-display text-base font-semibold text-[#263043] mb-2">Chưa có ảnh nào</h3>
            <p className="text-sm text-[#4e687b]">
              Mô tả nhân vật ở bên trái rồi bấm Tạo ảnh.
            </p>
            <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
              <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
              <p className="text-[12.5px] leading-5 text-[#4e687b]">
                Từ một tấm ảnh chụp trong game ra ảnh nghệ thuật 4K trong 4 bước.
              </p>
              <div className="flex items-center gap-4 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateView?.('guide')}
                  className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                >
                  <PvIcon name="play" previewId="preview10" size={12} />
                  <span>Xem video · 1:30</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('templates')}
                  className="text-[#4e687b] hover:text-[#263043]"
                >
                  Xem mẫu
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
