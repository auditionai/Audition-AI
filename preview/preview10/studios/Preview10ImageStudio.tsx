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
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col lg:flex-row">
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

      {/* ==================== LEFT CONFIGURATION PANEL (Desktop 440px / Mobile Config Tab) ==================== */}
      <aside
        className={`${
          mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
        } flex-col justify-between relative bg-[var(--pv-panel)] border-r border-[var(--pv-border)] transition-all duration-200 ${
          panelCollapsed ? 'lg:w-0 lg:overflow-hidden lg:border-r-0' : 'w-full lg:w-[430px] xl:w-[460px] shrink-0'
        }`}
      >
        {/* Collapse Toggle Handle on Desktop */}
        <button
          type="button"
          onClick={() => setPanelCollapsed((p) => !p)}
          title="Thu gọn bảng cấu hình"
          className="hidden lg:flex absolute -right-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-10 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] shadow-md items-center justify-center text-xs font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)]"
        >
          «
        </button>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 relative">
          {/* Continuous Cyan Spine on far-left matching tramsangtao.com */}
          <div className="hidden sm:block pointer-events-none absolute left-3 top-14 bottom-0 w-[1.5px] bg-[#9fe4ec]" />

          {/* Single-Row Mode Switcher + Reset */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 grid grid-cols-2 p-1 rounded-full bg-[#e5edf3] border border-[#dce3ea]">
              <button
                type="button"
                onClick={() => onNavigateToFeature?.('single_photo_gen')}
                className={`py-1.5 rounded-full text-xs font-bold transition-colors ${
                  feature.id === 'single_photo_gen'
                    ? 'bg-[#d6f0f3] border border-[#8ce0ea] text-[#076f77]'
                    : 'text-[#4e687b] hover:text-[#263043]'
                }`}
              >
                • Ảnh Đơn
              </button>
              <select
                value={feature.id === 'single_photo_gen' ? 'couple_photo_gen' : feature.id}
                onChange={(e) => onNavigateToFeature?.(e.target.value)}
                className={`py-1.5 px-2 rounded-full text-xs font-bold text-center outline-none cursor-pointer transition-colors ${
                  feature.id !== 'single_photo_gen'
                    ? 'bg-[#d6f0f3] border border-[#8ce0ea] text-[#076f77]'
                    : 'bg-transparent text-[#4e687b]'
                }`}
                aria-label="Chọn Ảnh Đôi hoặc Nhóm 3-8"
              >
                {MODE_LIST.slice(1).map((m) => (
                  <option key={m.id} value={m.id} className="bg-[var(--pv-surface)] text-[var(--pv-text)]">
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
              className="text-xs font-semibold text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0"
            >
              <span>↺</span>
              <span>Đặt lại</span>
            </button>
          </div>

          {/* Numbered Timeline Steps */}
          <div className="space-y-4 sm:pl-4">
            {/* Step 1: Mô tả ảnh */}
            <div className="relative space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-white border border-[#9fe4ec] text-[#4e687b] text-[11px] font-bold flex items-center justify-center">
                    1
                  </span>
                  <span className="text-xs font-bold text-[var(--pv-text)]">Mô tả ảnh</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--pv-muted)]">
                  <button
                    type="button"
                    onClick={() => notify('Đã lưu nháp mô tả!', 'success')}
                    className="hover:text-[var(--pv-accent-deep)] font-medium"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateView?.('prompt_library')}
                    className="hover:text-[var(--pv-accent-deep)] font-medium"
                  >
                    Đã lưu
                  </button>
                </div>
              </div>

              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={5}
                placeholder="Mô tả ý tưởng hình ảnh của bạn chi tiết ở đây (bối cảnh, trang phục, ánh sáng sân khấu Audition)..."
                className="w-full rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] focus:border-[var(--pv-accent)] p-3 text-xs sm:text-sm text-[var(--pv-text)] placeholder:text-[var(--pv-dim)] outline-none resize-none"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--pv-dim)]">💡</span>
                  {['Chân dung', 'Couple', 'Sân khấu', 'Fam 8'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setPrompt((p) => (p ? `${p}, ${chip}` : chip))}
                      className="px-2.5 py-0.5 rounded-full bg-[#e5edf3] hover:bg-[#d6f0f3] text-[11px] font-medium text-[#4e687b] hover:text-[#076f77] transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateView?.('prompt_library')}
                  className="text-[11px] font-bold text-[var(--pv-accent-deep)] hover:underline shrink-0"
                >
                  Xem mẫu
                </button>
              </div>
            </div>

            {/* Step 2: Nhân vật & Pose */}
            <div className="relative space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-white border border-[#9fe4ec] text-[#4e687b] text-[11px] font-bold flex items-center justify-center">
                    2
                  </span>
                  <span className="text-xs font-bold text-[var(--pv-text)]">Ảnh nhân vật &amp; Pose</span>
                </div>
                {sampleAssets.characterUrl ? (
                  <button
                    type="button"
                    onClick={() => setCharacters((p) => p.map((c, i) => (i === 0 ? { ...c, image: sampleAssets.characterUrl! } : c)))}
                    className="text-[11px] font-bold text-[var(--pv-accent-deep)] hover:underline"
                  >
                    + Ảnh mẫu
                  </button>
                ) : (
                  <span className="text-[11px] text-[var(--pv-dim)]">Tùy chọn</span>
                )}
              </div>

              <div className={charCount === 1 ? 'space-y-2' : 'grid grid-cols-2 gap-2'}>
                {characters.map((char, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {char.image ? (
                        <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[var(--pv-border)]">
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
                          className="w-10 h-10 rounded-full bg-[#eaf1f7] flex items-center justify-center text-[#4e687b] hover:text-[#076f77] shrink-0"
                        >
                          <PvIcon name="image" previewId="preview10" size={16} />
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--pv-text)]">
                          {charCount === 1 ? 'Tải ảnh nhân vật lên' : `Nhân vật ${idx + 1}`}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCharacters((p) =>
                              p.map((c, i) => (i === idx ? { ...c, gender: c.gender === 'female' ? 'male' : 'female' } : c))
                            )
                          }
                          className="text-[11px] font-medium text-[var(--pv-muted)] hover:text-[var(--pv-accent-deep)]"
                        >
                          Giới tính: <strong className="text-[var(--pv-accent-deep)]">{char.gender === 'female' ? 'Nữ ↻' : 'Nam ↻'}</strong>
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => triggerFilePick({ kind: 'char', index: idx })}
                      className="text-lg font-light text-[var(--pv-muted)] hover:text-[var(--pv-accent-deep)] px-1 shrink-0"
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
                className="w-full py-2 px-3 rounded-xl bg-[var(--pv-surface)] border border-dashed border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)] flex items-center justify-between text-[11px] font-semibold text-[var(--pv-muted)]"
              >
                <span className="flex items-center gap-2">
                  <PvIcon name="image" previewId="preview10" size={14} className="text-[var(--pv-accent-deep)]" />
                  {poseImage ? '✓ Đã chọn ảnh Pose mẫu' : 'Thêm ảnh Pose tham chiếu (Tùy chọn)'}
                </span>
                <span>+</span>
              </button>
            </div>

            {/* Step 3: Model AI */}
            <div className="relative space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-white border border-[#9fe4ec] text-[#4e687b] text-[11px] font-bold flex items-center justify-center">
                  3
                </span>
                <span className="text-xs font-bold text-[var(--pv-text)]">Model AI</span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                  ✓ Chuẩn 4K
                </span>
              </div>
              <select
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value as TstGenerationTier)}
                className="w-full rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border-strong)] px-3.5 py-2.5 text-xs font-bold text-[var(--pv-text)] outline-none"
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
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-white border border-[#9fe4ec] text-[#4e687b] text-[11px] font-bold flex items-center justify-center">
                  4
                </span>
                <span className="text-xs font-bold text-[var(--pv-text)]">Tỷ lệ khung hình</span>
              </div>
              <div className="grid grid-cols-6 p-1 rounded-xl bg-[#e5edf3] gap-1">
                {availableRatios.slice(0, 6).map((r) => {
                  const active = aspectRatio === r;
                  const boxClass =
                    r === '9:16'
                      ? 'w-2.5 h-4'
                      : r === '2:3' || r === '3:4'
                      ? 'w-3 h-3.5'
                      : r === '1:1'
                      ? 'w-3.5 h-3.5'
                      : r === '4:3' || r === '3:2'
                      ? 'w-4 h-3'
                      : 'w-4 h-2.5';
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setAspectRatio(r)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-colors ${
                        active
                          ? 'bg-[#d6f0f3] border border-[#8ce0ea] text-[#076f77]'
                          : 'text-[#4e687b] hover:text-[#263043]'
                      }`}
                    >
                      <span className={`${boxClass} rounded-[2px] border-[1.5px] border-current`} />
                      <span>{r}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tùy chỉnh thêm */}
            <div className="pt-1 border-t border-[var(--pv-border)]">
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                className="w-full flex items-center justify-between py-2 text-xs font-bold text-[var(--pv-text)]"
              >
                <span className="flex items-center gap-2">
                  <PvIcon name="settings" previewId="preview10" size={14} className="text-[var(--pv-muted)]" />
                  <span>Tùy chỉnh thêm</span>
                </span>
                <PvIcon name="chevronDown" previewId="preview10" size={14} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
              {settingsOpen && (
                <div className="grid grid-cols-3 gap-2 pt-1.5">
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] px-2.5 py-2 text-xs font-semibold text-[var(--pv-text)]"
                  >
                    {availableResolutions.map((res) => (
                      <option key={res} value={res}>{res}</option>
                    ))}
                  </select>
                  <select
                    value={serverUi}
                    onChange={(e) => setServerUi(e.target.value)}
                    className="rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] px-2.5 py-2 text-xs font-semibold text-[var(--pv-text)]"
                  >
                    {availableServers.map((sv) => (
                      <option key={sv} value={sv}>{sv}</option>
                    ))}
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
        </div>

        {/* Sticky Bottom CTA matching tramsangtao.com */}
        <div className="sticky bottom-[61px] lg:static z-20 p-4 border-t border-[var(--pv-border)] bg-[var(--pv-panel)]">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleRender()}
            className="tst-btn-cyan-rect w-full py-3 text-sm shadow-sm disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <PvIcon name="image" previewId="preview10" size={16} />
            <span>{isSubmitting ? 'Đang gửi lệnh tạo ảnh...' : `Tạo ảnh · ${estimatedCost} Vcoin`}</span>
          </button>
        </div>
      </aside>

      {/* ==================== RIGHT WORKSPACE / GALLERY AREA ==================== */}
      <section className={`${mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 flex-col p-4 sm:p-6 space-y-4`}>
        {/* Expand handle if collapsed */}
        {panelCollapsed && (
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            className="hidden lg:inline-flex self-start px-3 py-1.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs font-bold text-[var(--pv-text)]"
          >
            » Mở bảng cấu hình
          </button>
        )}

        {/* Single-Row Top Toolbar: Mẫu | Kết quả | Tải lên  +  Tất cả | Hoàn thành | Đang xử lý  +  Chọn & Slider */}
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
                { label: 'Tất cả', count: latestResultUrl ? 1 : 0, active: true },
                { label: 'Hoàn thành', count: latestResultUrl ? 1 : 0, active: false },
                { label: 'Đang xử lý', count: queueStats.myImageProcessing, active: false },
                { label: 'Lỗi', count: 0, active: false },
              ].map((st) => (
                <span
                  key={st.label}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    st.active
                      ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                      : 'text-[var(--pv-muted)]'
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

        {/* Main Stage Content */}
        {workspaceTab === 'templates' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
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
                className="tst-card rounded-2xl overflow-hidden text-left group relative"
              >
                <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#0ea5ad] text-white text-[9px] font-extrabold">
                  {tpl.model}
                </span>
                <img src={tpl.img} alt={tpl.title} className="w-full aspect-[3/4] object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="p-2.5 text-xs font-bold text-[var(--pv-text)] truncate">{tpl.title}</div>
              </button>
            ))}
          </div>
        ) : latestResultUrl ? (
          <div className="tst-card rounded-3xl p-5 space-y-4 flex flex-col items-center">
            <img src={latestResultUrl} alt="Kết quả AI" className="max-h-[460px] rounded-2xl object-contain border border-[var(--pv-border)]" />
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
                className="px-5 py-2.5 rounded-full border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold text-[var(--pv-text)]"
              >
                Xem trong Lịch sử
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6 space-y-4">
            <div className="w-16 h-16 rounded-full bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] flex items-center justify-center">
              <PvIcon name="image" previewId="preview10" size={28} />
            </div>
            <div className="space-y-1">
              <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">Chưa có ảnh nào</h3>
              <p className="text-xs text-[var(--pv-muted)]">
                Tải ảnh nhân vật và mô tả bối cảnh ở bên trái rồi bấm Tạo ảnh.
              </p>
            </div>
            <div className="tst-card rounded-2xl p-4 max-w-sm text-left space-y-2 bg-[var(--pv-accent-soft)]/35">
              <div className="text-xs font-extrabold text-[var(--pv-text)]">Mới dùng? Xem 1 phút</div>
              <p className="text-[11px] text-[var(--pv-muted)]">
                Từ một ảnh nhân vật Audition chụp trong game ra ảnh nghệ thuật 4K trong 4 bước.
              </p>
              <button
                type="button"
                onClick={() => onNavigateView?.('guide')}
                className="text-xs font-bold text-[var(--pv-accent-deep)] hover:underline"
              >
                Xem hướng dẫn · 1:30 →
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
