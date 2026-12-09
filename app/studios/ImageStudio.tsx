import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
  getGenerationGuideImages,
  getGenerationProviderConfig,
  getModelPricing,
  getTstServerAvailabilityConfig,
  getUserProfile,
  type GenerationProviderConfig,
  type ModelPricing,
} from '../../services/economyService';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  setActiveQueueProvider,
  useActiveQueueProvider,
  useConcurrency,
} from '../../services/concurrencyService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../services/serverQueueService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../services/storageService';
import { downloadAssetToBrowser } from '../../services/downloadService';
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
  getVertexEditResolutionCostMap,
  getVertexEditToolCostBreakdown,
  resolveGenerationSelection,
  sanitizePricingEntriesWithRuntimeModels,
  tstServerToUi,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstGenerationTier,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../services/tstCatalog';
import {
  getAuditionProviderPricing,
  GPTI2_SERVER_ID,
  GPTI2_SERVER_LABEL,
  resolveProviderForModel,
} from '../../services/providerCatalog';
import {
  canonicalGenerationModelId,
  getAllowedModelsForFeature,
  getImageProviderRouteKey,
  type GenerationProviderRouteKey,
} from '../../shared/providerRouting';
import type { GeneratedImage, GenerationDiscountConfig } from '../../types';
import {
  buildAuditionKoreaMmoStylePrompt,
  DEFAULT_IMAGE_NEGATIVE_PROMPT,
  GPT_IMAGE_25_REFERENCE_LOCK_PROMPT,
} from '../../shared/imagePromptDefaults';
import {
  analyzeCharacterAppearanceProfile,
  calculateAspectRatioString,
  loadImageWithTimeout,
} from '../../utils/imageProcessor';
import type {
  CharacterReferenceGroup,
  ImageEditRecipePayload,
  ImageGenerateRecipePayload,
} from '../../shared/queueRecipes';
import { DIRECT_IMAGE_EDIT_QUEUE_KIND } from '../../shared/queueKinds';
import { runDirectImageEdit } from '../../services/directImageEditService';
import { Preview10ResultDetailModal } from '../components/ResultDetailModal';
import { buildEnhancedVertexEditInstruction } from '../../services/characterImageAssistService';
import { caulenhauClient, supabase } from '../../services/supabaseClient';
import {
  CAULENHAU_SAMPLE_CATEGORIES,
  consumeStashedPromptForGenerator,
  type CaulenhauSampleCategoryId,
  type CaulenhauSamplePrompt,
  fetchCaulenhauSamples,
  PROMPT_LIBRARY_APPLY_EVENT,
  trackPromptLibrarySampleUse,
} from '../../shared/caulenhauSamples';
import { Feature, ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { PromptMentionEditor, type PromptMentionItem } from '../components/PromptMentionEditor';
import { Preview10ModelSelector, type Preview10ModelOption } from '../components/ModelSelector';
import { Preview10Select } from '../components/Select';
import { Preview10ModalPortal } from '../components/ModalPortal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../components/StudioWidgets';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../components/AssetPickerModal';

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

const GPTI2_IMAGE_RESOLUTIONS = ['1K', '2K', '4K'];
const GPTI2_NANO_RESOLUTIONS = ['1K', '2K', '4K'];
const GPTI2_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '2.35:1'];
const GPTI2_NANO_ASPECT_RATIOS = GPTI2_ASPECT_RATIOS.filter((ratio) => ratio !== '2.35:1');

const EDIT_MODE_LIST = [
  { id: 'magic_editor_pro', label: 'Chỉnh sửa' },
  { id: 'remove_bg_pro', label: 'Tách nền' },
  { id: 'sharpen_upscale', label: 'Làm nét' },
];

const BASE_IMAGE_MODEL_OPTIONS: Array<{
  tier: TstGenerationTier;
  name: string;
  provider: 'openai' | 'google';
  providerLabel: string;
  tag: string;
  speedLabel: string;
}> = [
  {
    tier: 'gpt_flare',
    name: 'GPT Image 2.5 Flare',
    provider: 'openai',
    providerLabel: 'OpenAI',
    tag: 'MỚI',
    speedLabel: 'Nhanh',
  },
  {
    tier: 'gpt_sunburst',
    name: 'GPT Image 2.5 Sunburst',
    provider: 'openai',
    providerLabel: 'OpenAI',
    tag: 'PRO',
    speedLabel: 'Ổn định',
  },
  {
    tier: 'gpt_26_flare',
    name: 'GPT Image 2.6 Flare',
    provider: 'openai',
    providerLabel: 'OpenAI',
    tag: 'MỚI',
    speedLabel: 'Nhanh nhất',
  },
  {
    tier: 'gpt_26_sunburst',
    name: 'GPT Image 2.6 Sunburst',
    provider: 'openai',
    providerLabel: 'OpenAI',
    tag: 'PRO',
    speedLabel: 'Chi tiết cao',
  },
  {
    tier: 'flash',
    name: 'Nano Banana 2.1',
    provider: 'google',
    providerLabel: 'Google',
    tag: 'GIÁ RẺ',
    speedLabel: 'Siêu nhanh',
  },
  {
    tier: 'pro',
    name: 'Nano Banana Pro',
    provider: 'google',
    providerLabel: 'Google',
    tag: 'HOT',
    speedLabel: 'Cân bằng',
  },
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
  const [showPoseSlot, setShowPoseSlot] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [aiModel, setAiModel] = useState<TstGenerationTier>('gpt_26_flare');
  const [resolution, setResolution] = useState('1K');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [gptQuality, setGptQuality] = useState<'low' | 'medium' | 'high'>('low');
  const [editTier, setEditTier] = useState<'flash' | 'pro'>('flash');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState<string>('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [latestResultUrl, setLatestResultUrl] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState<number>(0);
  const [sampleAssets, setSampleAssets] = useState<{ characterUrl?: string; sampleUrl?: string }>({});

  const [runtimeModels, setRuntimeModels] = useState<TstRuntimeModel[]>([]);
  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [auditionPricing, setAuditionPricing] = useState<ModelPricing[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetRef = useRef<{ kind: 'char'; index: number } | { kind: 'pose' }>({ kind: 'char', index: 0 });
  const [pickerTarget, setPickerTarget] = useState<{ kind: 'char'; index: number } | { kind: 'pose' } | null>(null);
  const [sessionOutputAssets, setSessionOutputAssets] = useState<PickerAssetItem[]>([]);
  const [sessionHistoryAssets, setSessionHistoryAssets] = useState<PickerAssetItem[]>([]);
  const [dbJobs, setDbJobs] = useState<GeneratedImage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [gridCols, setGridCols] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 5
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [detailJob, setDetailJob] = useState<GeneratedImage | null>(null);

  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const prevPoseImageRef = useRef<string | null>(null);

  const promptMentions = useMemo<PromptMentionItem[]>(() => {
    const items: PromptMentionItem[] = [];
    characters.forEach((c, idx) => {
      if (c.image) {
        items.push({
          token: `@image${idx + 1}`,
          label: `Image ${idx + 1}`,
          kind: 'image',
          url: c.image,
          fileName: `Nhân vật ${idx + 1}`,
        });
      }
    });
    if (poseImage && feature.toolType !== 'editing') {
      items.push({
        token: '@posemau',
        label: 'Pose mẫu',
        kind: 'image',
        url: poseImage,
        fileName: 'Ảnh mẫu / Tư thế',
      });
    }
    return items;
  }, [characters, feature.toolType, poseImage]);

  const buildStrictPosePrompt = useCallback(() => {
    const uploadedTags = characters
      .slice(0, charCount)
      .map((c, idx) => (c.image ? `@image${idx + 1}` : null))
      .filter((v): v is string => Boolean(v));
    const targetTags =
      uploadedTags.length > 0
        ? uploadedTags
        : Array.from({ length: Math.max(1, charCount) }, (_, idx) => `@image${idx + 1}`);
    const charRefText = targetTags.join(', ');
    if (targetTags.length > 1) {
      return `Xoá hoàn toàn tất cả ${targetTags.length} nhân vật gốc trong @posemau trước, sau đó thay thế (swap) lần lượt từng nhân vật (${charRefText}) vào đúng các vị trí tương ứng trong @posemau để tạo 1 bức ảnh mới giống bố cục, tư thế, tương tác, góc chụp, ánh sáng và bối cảnh của @posemau (chỉ có ${charRefText}, không giữ lại người cũ và không thừa hay thiếu người). Giữ nguyên 100% gương mặt, biểu cảm, lớp hoá trang makeup, kiểu tóc, quần áo, trang phục, phụ kiện (kính, khuyên tai, mũ) và giày dép của từng nhân vật ${charRefText}. Tuyệt đối không lấy gương mặt, tóc, trang phục hay phụ kiện của các nhân vật cũ trong @posemau, không tự ý hoán đổi đồ giữa các nhân vật, không xoá chi tiết hay sáng tạo lại gương mặt của ${charRefText}.`;
    }
    return `Xoá hoàn toàn nhân vật gốc trong @posemau trước, sau đó thay thế (swap) trực tiếp nhân vật ${charRefText} vào đúng vị trí đó để tạo 1 bức ảnh mới giống bố cục, tư thế, góc chụp, ánh sáng và bối cảnh của @posemau (chỉ có ${charRefText}, không giữ lại người cũ). Giữ nguyên 100% gương mặt, biểu cảm, lớp hoá trang makeup, kiểu tóc, quần áo, trang phục, phụ kiện (kính, khuyên tai, mũ) và giày dép của ${charRefText}. Tuyệt đối không lấy gương mặt, tóc, trang phục hay phụ kiện của nhân vật cũ trong @posemau, không tự ý xoá chi tiết hay sáng tạo lại gương mặt của ${charRefText}.`;
  }, [charCount, characters]);

  const insertReferenceTag = useCallback((tag: string) => {
    const el = promptInputRef.current;
    if (!el) {
      setPrompt((prev) => {
        const trimmed = prev.trimEnd();
        return trimmed ? `${trimmed} ${tag} ` : `${tag} `;
      });
      return;
    }
    const start = el.selectionStart ?? prompt.length;
    const end = el.selectionEnd ?? prompt.length;
    const before = prompt.slice(0, start);
    const after = prompt.slice(end);
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length === 0 || !/^\s/.test(after);
    const inserted = `${needsLeadingSpace ? ' ' : ''}${tag}${needsTrailingSpace ? ' ' : ''}`;
    const nextValue = `${before}${inserted}${after}`;
    setPrompt(nextValue);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = before.length + inserted.length;
      el.setSelectionRange(caret, caret);
    });
  }, [prompt]);

  useEffect(() => {
    if (poseImage && !prevPoseImageRef.current && feature.toolType !== 'editing' && !prompt.trim()) {
      setPrompt(buildStrictPosePrompt());
    }
    prevPoseImageRef.current = poseImage;
  }, [buildStrictPosePrompt, feature.toolType, poseImage, prompt]);

  const featureToSampleCategory = (featureId: string): CaulenhauSampleCategoryId => {
    switch (featureId) {
      case 'single_photo_gen':
        return 'single';
      case 'couple_photo_gen':
        return 'couple';
      case 'group_3_gen':
        return 'group3';
      case 'group_4_gen':
        return 'group4';
      case 'group_5_gen':
        return 'group5';
      case 'group_6_gen':
        return 'group6';
      case 'group_7_gen':
        return 'group7';
      case 'group_8_gen':
        return 'group8';
      default:
        return 'all';
    }
  };

  const [templateCategoryId, setTemplateCategoryId] = useState<CaulenhauSampleCategoryId>(() =>
    featureToSampleCategory(feature.id)
  );
  const [templateSamples, setTemplateSamples] = useState<CaulenhauSamplePrompt[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesLoadingMore, setTemplatesLoadingMore] = useState(false);
  const [templatesPage, setTemplatesPage] = useState(0);
  const [templatesHasMore, setTemplatesHasMore] = useState(false);

  useEffect(() => {
    setTemplateCategoryId(featureToSampleCategory(feature.id));
  }, [feature.id]);

  useEffect(() => {
    if (feature.toolType === 'editing' && workspaceTab === 'templates') {
      setWorkspaceTab('results');
    }
  }, [feature.toolType, workspaceTab]);

  useEffect(() => {
    if (feature.toolType === 'editing' || workspaceTab !== 'templates') return;
    let active = true;
    const category =
      CAULENHAU_SAMPLE_CATEGORIES.find((item) => item.id === templateCategoryId) || CAULENHAU_SAMPLE_CATEGORIES[0];
    setTemplatesLoading(true);
    setTemplatesPage(0);
    fetchCaulenhauSamples(caulenhauClient, category, 0, 24, { sortMode: 'popular' })
      .then((items) => {
        if (!active) return;
        setTemplateSamples(items);
        setTemplatesHasMore(items.length >= 24);
      })
      .catch(() => {
        if (!active) return;
        setTemplateSamples([]);
        setTemplatesHasMore(false);
      })
      .finally(() => {
        if (active) setTemplatesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceTab, templateCategoryId]);

  const handleLoadMoreTemplates = async () => {
    if (templatesLoadingMore || !templatesHasMore) return;
    const nextPage = templatesPage + 1;
    const category =
      CAULENHAU_SAMPLE_CATEGORIES.find((item) => item.id === templateCategoryId) || CAULENHAU_SAMPLE_CATEGORIES[0];
    setTemplatesLoadingMore(true);
    try {
      const nextItems = await fetchCaulenhauSamples(caulenhauClient, category, nextPage, 24, { sortMode: 'popular' });
      setTemplateSamples((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of nextItems) {
          if (!existingIds.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setTemplatesPage(nextPage);
      setTemplatesHasMore(nextItems.length >= 24);
    } catch {
      notify('Không thể tải thêm mẫu prompt lúc này', 'error');
    } finally {
      setTemplatesLoadingMore(false);
    }
  };

  useEffect(() => {
    setCharacters((prev) =>
      Array.from({ length: charCount }, (_, idx) => prev[idx] || { gender: 'female', image: null })
    );
  }, [charCount]);

  useEffect(() => {
    let mounted = true;
    const loadProfile = () => {
      void getUserProfile()
        .then((p) => {
          if (mounted && p) setUserBalance(Number(p.vcoin_balance || 0));
        })
        .catch(() => {});
    };
    loadProfile();
    window.addEventListener('balance_updated', loadProfile);

    Promise.all([
      fetchTstModels(),
      fetchTstPricing(),
      getModelPricing(),
      getTstServerAvailabilityConfig(),
      getGenerationGuideImages(),
      getGenerationProviderConfig(),
      getGenerationDiscountConfig(),
    ])
      .then(([models, pricing, modelPrices, availability, guideImgs, provCfg, discCfg]) => {
        if (!mounted) return;
        const filteredModels = applyServerAvailabilityToRuntimeModels(models || [], availability);
        setRuntimeModels(filteredModels);
        setPricingEntries(sanitizePricingEntriesWithRuntimeModels(pricing || [], filteredModels));
        setAuditionPricing(modelPrices || []);
        if (guideImgs) setSampleAssets(guideImgs as any);
        if (provCfg) setProviderConfig(provCfg);
        if (discCfg) setDiscountConfig(discCfg);
      })
      .catch(() => {});

    const stashedPrompt = consumeStashedPromptForGenerator();
    if (stashedPrompt?.trim()) {
      setPrompt(stashedPrompt.trim());
      setWorkspaceTab('results');
    }

    const onApplyPrompt = (ev: Event) => {
      const nextPrompt = (ev as CustomEvent<{ prompt?: string }>).detail?.prompt?.trim();
      if (nextPrompt) {
        setPrompt(nextPrompt);
        setWorkspaceTab('results');
        setMobileSubTab('config');
      }
    };
    window.addEventListener(PROMPT_LIBRARY_APPLY_EVENT, onApplyPrompt);

    const loadDbJobs = () => {
      void getAllImagesFromStorage()
        .then((rows) => {
          if (!mounted || !Array.isArray(rows)) return;
          const imgOnly = rows.filter((r) => {
            if (r.assetType === 'video') return false;
            const isLegacyGhost =
              /^(img|vid|mot)-/i.test(r.id) &&
              (r.status === 'queued' || r.status === 'processing') &&
              !r.url;
            if (isLegacyGhost) {
              void deleteImageFromStorage(r.id, r.userId).catch(() => {});
              return false;
            }
            return true;
          });
          setDbJobs(imgOnly);
          const completed = imgOnly
            .filter((r) => r.status === 'completed' && r.url)
            .slice(0, 30)
            .map((r) => ({ id: r.id, url: r.url, label: r.toolName || 'Ảnh AI' }));
          if (completed.length > 0) {
            setSessionHistoryAssets((prev) => {
              const seen = new Set(prev.map((x) => x.url));
              const merged = [...prev];
              for (const item of completed) {
                if (!seen.has(item.url)) {
                  seen.add(item.url);
                  merged.push(item);
                }
              }
              return merged;
            });
          }
        })
        .catch(() => {});
    };
    loadDbJobs();

    const onUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      const targetId = String(detail.id || detail.generation_id || '');
      if (!targetId) return;
      setDbJobs((prev) =>
        prev.map((j) =>
          j.id === targetId || j.jobId === targetId
            ? {
                ...j,
                status: detail.status || j.status,
                progress: detail.progress ?? j.progress,
                url: detail.image_url || detail.result_url || j.url,
                error: detail.error_message || j.error,
              }
            : j
        )
      );
    };

    const onTerminal = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      const targetId = String(detail.id || detail.generation_id || '');
      if (targetId) {
        setDbJobs((prev) =>
          prev.map((j) =>
            j.id === targetId || j.jobId === targetId
              ? {
                  ...j,
                  status: detail.status || 'completed',
                  progress: detail.status === 'completed' ? 100 : j.progress,
                  url: detail.image_url || detail.result_url || j.url,
                  error: detail.error_message || j.error,
                }
              : j
          )
        );
      }
      if (detail.asset_type === 'image' && detail.status === 'completed' && detail.image_url) {
        setLatestResultUrl(detail.image_url);
        setSessionOutputAssets((prev) =>
          prev.some((item) => item.url === detail.image_url)
            ? prev
            : [{ id: `out-${Date.now()}`, url: detail.image_url, label: 'Kết quả AI' }, ...prev]
        );
      }
      loadDbJobs();
    };
    window.addEventListener('audition:generation-update', onUpdate);
    window.addEventListener('audition:generation-terminal', onTerminal);
    window.addEventListener(QUEUE_SUBMITTED_EVENT, loadDbJobs);
    return () => {
      mounted = false;
      window.removeEventListener(PROMPT_LIBRARY_APPLY_EVENT, onApplyPrompt);
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener('audition:generation-update', onUpdate);
      window.removeEventListener('audition:generation-terminal', onTerminal);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, loadDbJobs);
    };
  }, []);

  useEffect(() => {
    if (!discountConfig?.isActive) return;
    const discountTimer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(discountTimer);
  }, [discountConfig?.isActive]);

  const hasActiveJobs = useMemo(
    () => dbJobs.some((j) => j.status === 'processing' || j.status === 'queued'),
    [dbJobs]
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    let active = true;
    const poll = () => {
      void getAllImagesFromStorage()
        .then((rows) => {
          if (!active || !Array.isArray(rows)) return;
          setDbJobs(rows.filter((r) => r.assetType !== 'video'));
        })
        .catch(() => {});
    };
    const timer = window.setInterval(poll, 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hasActiveJobs]);

  const overrides: AuditionPricingOverride[] = useMemo(
    () =>
      auditionPricing.map((row) => ({
        modelId: row.model_id,
        optionId: row.option_id,
        auditionPriceVcoin: Number((row as any).audition_price_vcoin ?? (row as any).price_vcoin ?? 0),
      })),
    [auditionPricing]
  );

  const modelId = getGenerationModelId(aiModel);
  const isGptImageTier = ['gpt', 'gpt_flare', 'gpt_sunburst', 'gpt_26_flare', 'gpt_26_sunburst'].includes(aiModel);
  const providerRouteKey = getImageProviderRouteKey(charCount);
  const selectedProvider = providerConfig
    ? resolveProviderForModel(providerConfig, modelId, providerRouteKey)
    : 'tst';
  const isGpti2Selected = selectedProvider === 'gpti2';

  useEffect(() => {
    setActiveQueueProvider(selectedProvider);
  }, [selectedProvider]);

  const generationSpeedId = uiSpeedToTst(speedUi) || 'fast';
  const generationServerId = isGpti2Selected ? GPTI2_SERVER_ID : uiServerToTst(serverUi) || 'vip2';

  const availableServers = useMemo(() => {
    if (isGpti2Selected) return [GPTI2_SERVER_LABEL];
    const raw = getCompatibleGenerationServers({
      tier: aiModel,
      pricingEntries,
      speed: generationSpeedId,
      resolution: resolution.toLowerCase() as any,
      quality: aiModel === 'gpt' ? gptQuality : undefined,
    });
    return raw.length > 0 ? raw.map((s) => tstServerToUi(s)) : ['VIP 2', 'VIP 1'];
  }, [aiModel, generationSpeedId, gptQuality, isGpti2Selected, pricingEntries, resolution]);

  const availableResolutions = useMemo(() => {
    if (isGpti2Selected) {
      return isGptImageTier ? GPTI2_IMAGE_RESOLUTIONS : GPTI2_NANO_RESOLUTIONS;
    }
    const res = getCompatibleGenerationResolutions({
      tier: aiModel,
      pricingEntries,
      serverId: generationServerId,
      speed: generationSpeedId,
      quality: isGptImageTier ? gptQuality : undefined,
    });
    if (res.length > 0) return res.map((r) => r.toUpperCase());
    const runtimeRes =
      runtimeModels
        .find((m) => m.model.trim().toLowerCase() === modelId)
        ?.capabilities?.resolutions?.map((v) => String(v || '').trim().toUpperCase())
        .filter(Boolean) || [];
    return runtimeRes.length > 0 ? Array.from(new Set(runtimeRes)) : ['1K', '2K', '4K'];
  }, [aiModel, generationServerId, generationSpeedId, gptQuality, isGptImageTier, isGpti2Selected, modelId, pricingEntries, runtimeModels]);

  const availableSpeeds = useMemo(() => {
    if (isGpti2Selected) return ['Nhanh'] as const;
    const raw = getCompatibleGenerationSpeeds({
      tier: aiModel,
      pricingEntries,
      resolution: resolution.toLowerCase() as any,
      quality: isGptImageTier ? gptQuality : undefined,
    });
    const labels: Array<'Nhanh' | 'Tiết kiệm'> = [];
    if (raw.includes('fast')) labels.push('Nhanh');
    if (raw.includes('slow')) labels.push('Tiết kiệm');
    return labels.length > 0 ? labels : (['Nhanh', 'Tiết kiệm'] as const);
  }, [aiModel, gptQuality, isGptImageTier, isGpti2Selected, pricingEntries, resolution]);

  const availableRatios = useMemo(() => {
    if (isGpti2Selected) {
      return modelId.startsWith('nano-banana') ? GPTI2_NANO_ASPECT_RATIOS : GPTI2_ASPECT_RATIOS;
    }
    const ratios = getGenerationAspectRatios(aiModel, runtimeModels);
    return ratios.length > 0 ? ratios : ['1:1', '3:4', '4:3', '9:16', '16:9'];
  }, [aiModel, isGpti2Selected, modelId, runtimeModels]);

  const gpti2SelectedPricing = useMemo(() => {
    if (!isGpti2Selected) return null;
    return getAuditionProviderPricing(
      auditionPricing,
      modelId,
      {
        resolution,
        quality: isGptImageTier ? gptQuality : undefined,
        speed: generationSpeedId,
      },
      { allowGenericFallback: true }
    );
  }, [auditionPricing, generationSpeedId, gptQuality, isGptImageTier, isGpti2Selected, modelId, resolution]);

  const costBreakdown = useMemo(() => {
    const speeds = getCompatibleGenerationSpeeds({
      tier: aiModel,
      pricingEntries,
      serverId: uiServerToTst(serverUi),
      resolution: resolution.toLowerCase() as any,
      quality: isGptImageTier ? gptQuality : undefined,
    });
    const resolved = resolveGenerationSelection({
      tier: aiModel,
      pricingEntries,
      serverId: uiServerToTst(serverUi) || 'vip2',
      resolution: resolution.toLowerCase(),
      speed: speeds.includes(uiSpeedToTst(speedUi) as any) ? (uiSpeedToTst(speedUi) || 'fast') : (speeds[0] || 'fast'),
      quality: isGptImageTier ? gptQuality : undefined,
    });
    return getGenerationCostBreakdown({
      tier: aiModel,
      resolution: (resolved.resolution || resolution.toLowerCase()) as any,
      quality: isGptImageTier ? gptQuality : undefined,
      speed: (resolved.speed || uiSpeedToTst(speedUi) || 'fast') as any,
      serverId: resolved.serverId || uiServerToTst(serverUi) || 'vip2',
      pricingEntries,
      pricingOverrides: overrides,
    });
  }, [aiModel, gptQuality, isGptImageTier, overrides, pricingEntries, resolution, serverUi, speedUi]);

  const isEditMode = feature.toolType === 'editing';
  const activeEditTier = 'flash' as const;

  const configuredEditModelId = useMemo(() => {
    const routeKey = feature.id as GenerationProviderRouteKey;
    const fromDefault =
      providerConfig?.defaultModelByFeature?.[routeKey]?.desktop ||
      providerConfig?.defaultModelByFeature?.[routeKey]?.mobile;
    if (fromDefault) return canonicalGenerationModelId(fromDefault);
    const allowed = getAllowedModelsForFeature(providerConfig, routeKey);
    if (allowed?.length) return canonicalGenerationModelId(allowed[0]);
    return 'gpt-image-2.5-flare';
  }, [feature.id, providerConfig]);

  const configuredEditModelLabel = useMemo(() => {
    const matchedOption = BASE_IMAGE_MODEL_OPTIONS.find(
      (m) => canonicalGenerationModelId(getGenerationModelId(m.tier)) === configuredEditModelId,
    );
    if (matchedOption) return matchedOption.name.toUpperCase();
    const runtimeMatch = runtimeModels.find(
      (m) => canonicalGenerationModelId(m.model) === configuredEditModelId,
    );
    if (runtimeMatch?.name) return runtimeMatch.name.toUpperCase();
    return configuredEditModelId.replace(/[-_]+/g, ' ').toUpperCase();
  }, [configuredEditModelId, runtimeModels]);

  const editCostBreakdown = useMemo(
    () =>
      getVertexEditToolCostBreakdown({
        toolId: feature.id,
        tier: activeEditTier,
        resolution: resolution as any,
        pricingOverrides: overrides,
      }),
    [activeEditTier, feature.id, overrides, resolution]
  );

  const editResolutionMap = useMemo(
    () =>
      getVertexEditResolutionCostMap({
        toolId: feature.id,
        tier: activeEditTier,
        pricingOverrides: overrides,
      }),
    [activeEditTier, feature.id, overrides]
  );

  const originalCost = isEditMode
    ? editCostBreakdown.available
      ? editCostBreakdown.vcoin
      : 5
    : isGpti2Selected
      ? gpti2SelectedPricing?.vcoin ?? (costBreakdown.available ? costBreakdown.vcoin : charCount * 5)
      : costBreakdown.available
        ? costBreakdown.vcoin
        : charCount * 5;

  const discountActive = Boolean(
    discountConfig &&
      discountConfig.isActive &&
      discountConfig.discountPercent > 0 &&
      (discountConfig.appliesTo === 'all' || discountConfig.appliesTo === 'image') &&
      Date.parse(discountConfig.startTime) <= nowMs &&
      Date.parse(discountConfig.endTime) > nowMs
  );

  const estimatedCost = discountActive && discountConfig
    ? Math.max(1, Math.floor((originalCost * (100 - discountConfig.discountPercent)) / 100))
    : originalCost;

  const discountCountdown = useMemo(() => {
    if (!discountActive || !discountConfig) return null;
    const total = Math.max(0, Math.floor((Date.parse(discountConfig.endTime) - nowMs) / 1000));
    return {
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60,
    };
  }, [discountActive, discountConfig, nowMs]);

  const IMAGE_MODEL_OPTIONS: Preview10ModelOption[] = useMemo(() => {
    return BASE_IMAGE_MODEL_OPTIONS.map((m) => {
      const mId = getGenerationModelId(m.tier);
      const mProvider = providerConfig ? resolveProviderForModel(providerConfig, mId, providerRouteKey) : 'tst';
      const mIsGpt = ['gpt', 'gpt_flare', 'gpt_sunburst', 'gpt_26_flare', 'gpt_26_sunburst'].includes(m.tier);
      let basePrice = 5;

      if (mProvider === 'gpti2') {
        const p = getAuditionProviderPricing(
          auditionPricing,
          mId,
          { resolution: '1K', quality: mIsGpt ? 'low' : undefined, speed: 'fast' },
          { allowGenericFallback: true }
        );
        if (p) basePrice = p.vcoin;
      } else {
        const tstCost = getGenerationCostBreakdown({
          tier: m.tier,
          resolution: '1k' as any,
          quality: mIsGpt ? 'low' : undefined,
          speed: 'fast',
          serverId: 'vip2',
          pricingEntries,
          pricingOverrides: overrides,
        });
        if (tstCost.available && tstCost.vcoin > 0) basePrice = tstCost.vcoin;
      }

      const finalPrice =
        discountActive && discountConfig
          ? Math.max(1, Math.floor((basePrice * (100 - discountConfig.discountPercent)) / 100))
          : basePrice;

      return {
        id: m.tier,
        name: m.name,
        provider: m.provider,
        providerLabel: m.providerLabel,
        tag: m.tag,
        costLabel: `Từ ${finalPrice} VC`,
        originalCostLabel: discountActive && finalPrice < basePrice ? `${basePrice} VC` : undefined,
        discountBadge: discountActive && discountConfig ? `-${discountConfig.discountPercent}%` : undefined,
        speedLabel: m.speedLabel,
        resolutions: ['1K', '2K', '4K'],
        extraLabel: mProvider === 'gpti2' ? 'AUDITION AI' : 'TST',
      };
    });
  }, [auditionPricing, discountActive, discountConfig, overrides, pricingEntries, providerConfig, providerRouteKey]);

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

    if (isEditMode && feature.id === 'magic_editor_pro' && !prompt.trim()) {
      notify('Vui lòng nhập yêu cầu chỉnh sửa ảnh.', 'warning');
      return;
    }

    const imgLimit = queueLimits.user.imageProcessing;
    if (Number.isFinite(imgLimit) && queueStats.myImageProcessing >= imgLimit) {
      notify(`Bạn đang chạy tối đa ${imgLimit} luồng tạo ảnh. Vui lòng đợi hoàn tất.`, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const freshProfile = await getUserProfile({ force: true }).catch(() => null);
      const currentBal = Number(freshProfile?.vcoin_balance ?? userBalance ?? 0);
      setUserBalance(currentBal);
      if (currentBal < estimatedCost) {
        notify(`Số dư không đủ (cần ${estimatedCost} Vcoin, hiện có ${currentBal} Vcoin).`, 'warning');
        onNavigateView?.('topup');
        return;
      }

      setWorkspaceTab('results');
      setMobileSubTab('results');

      if (isEditMode) {
        const sourceImg = characters[0].image!;
        const stagedSource = sourceImg.startsWith('http')
          ? sourceImg
          : await uploadFileToR2(sourceImg, `inputs/editing/${feature.id}`);
        let detectedRatio = '1:1';
        try {
          const imgEl = await loadImageWithTimeout(sourceImg);
          detectedRatio = calculateAspectRatioString(imgEl.width, imgEl.height);
        } catch {
          // fallback 1:1
        }
        const instructionPrompt =
          feature.id === 'magic_editor_pro'
            ? prompt.trim()
            : feature.id === 'sharpen_upscale'
              ? buildEnhancedVertexEditInstruction('sharpen_upscale', resolution as any)
              : buildEnhancedVertexEditInstruction('remove_bg_pro', resolution as any);
        const editJobId = `edit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const editPayload: ImageEditRecipePayload = {
          recipeType: 'image_edit_recipe_v1',
          modelId: configuredEditModelId,
          prompt: instructionPrompt,
          sourceImage: stagedSource,
          resolution: resolution as any,
          aspectRatio: detectedRatio,
        };
        const placeholderJob: GeneratedImage = {
          id: editJobId,
          url: '',
          prompt: prompt.trim() || feature.name.vi,
          timestamp: Date.now(),
          assetType: 'image',
          queueKind: DIRECT_IMAGE_EDIT_QUEUE_KIND,
          toolId: feature.id,
          toolName: feature.name.en,
          engine: `${configuredEditModelLabel} ${resolution}`,
          status: 'processing',
          cost: estimatedCost,
        };
        await saveImageToLocalCache(placeholderJob).catch(() => {});
        setDbJobs((prev) => [placeholderJob, ...prev]);
        setWorkspaceTab('results');
        setMobileSubTab('results');
        notify('Đang xử lý chỉnh sửa ảnh trực tiếp...', 'info');
        const res = await runDirectImageEdit({
          id: editJobId,
          prompt: prompt.trim() || feature.name.vi,
          toolId: feature.id,
          toolName: feature.name.en,
          engine: `${configuredEditModelLabel} ${resolution}`,
          costVcoin: estimatedCost,
          showInGenerationHistory: true,
          queuePayload: editPayload,
        });
        if (res.imageUrl) {
          setLatestResultUrl(res.imageUrl);
          await saveImageToLocalCache({
            ...placeholderJob,
            url: res.imageUrl,
            status: 'completed',
            progress: 100,
          }).catch(() => {});
          setDbJobs((prev) =>
            prev.map((j) => (j.id === editJobId ? { ...j, url: res.imageUrl!, status: 'completed', progress: 100 } : j))
          );
          notify('Đã hoàn thành chỉnh sửa ảnh!', 'success');
        }
        window.dispatchEvent(new Event('balance_updated'));
        return;
      }

      const stagedGroups: CharacterReferenceGroup[] = await Promise.all(
        characters.map(async (c, idx) => {
          const uploaded = c.image!.startsWith('http')
            ? c.image!
            : await uploadFileToR2(c.image!, `inputs/generation/${feature.id}/char-${idx + 1}`);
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
        ? poseImage.startsWith('http')
          ? poseImage
          : await uploadFileToR2(poseImage, `inputs/generation/${feature.id}/sample`)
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
        quality: isGptImageTier ? gptQuality : undefined,
        speed: isGpti2Selected ? 'fast' : generationSpeedId,
        serverId: generationServerId,
        pricingOptionId: isGpti2Selected ? gpti2SelectedPricing?.optionId : undefined,
        negativePrompt: DEFAULT_IMAGE_NEGATIVE_PROMPT,
        characterReferenceGroups: stagedGroups,
        characterImages: stagedGroups.flatMap((g) => g.references.map((r) => r.source)),
        sampleImage: stagedSample,
        sampleAnalysisImage: stagedSample,
        styleImage: null,
        styleAnalysisImage: null,
        stylePrompt: styleDirective,
      };

      const jobId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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

      setWorkspaceTab('results');
      setMobileSubTab('results');
      window.dispatchEvent(new Event('balance_updated'));
      window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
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
          onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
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

        <div className="p-4 lg:p-6 flex flex-col gap-4 overflow-y-auto flex-1 relative">
          {/* Continuous Vertical Route Spine (x=12px) */}
          <div className="hidden sm:block pointer-events-none absolute left-3 top-[74px] bottom-0 w-px bg-[#b8c6d2]" />

          {/* Mode Switcher: Clean 1-click grid */}
          {(() => {
            const isEditMode = feature.toolType === 'editing';
            return (
              <div data-tour-id="desktop.generation.modes" className="space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#4e687b]">
                    {isEditMode ? 'Công cụ Edit Ảnh' : `Số lượng nhân vật (${charCount} NV)`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt('');
                      setPoseImage(null);
                      setCharacters(Array.from({ length: isEditMode ? 1 : charCount }, () => ({ gender: 'female', image: null })));
                    }}
                    className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0"
                  >
                    <span>↺</span>
                    <span>Đặt lại</span>
                  </button>
                </div>

                <div className={`grid ${isEditMode ? 'grid-cols-3' : 'grid-cols-4'} gap-1.5 p-1.5 rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2]`}>
                  {(isEditMode ? EDIT_MODE_LIST : MODE_LIST).map((m) => {
                    const isActive = feature.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onNavigateToFeature?.(m.id)}
                        className={`h-8 px-1.5 rounded-xl text-[12px] font-semibold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          isActive
                            ? 'tst-selected-soft'
                            : 'text-[#4e687b] hover:text-[#263043] hover:bg-[#f3f6f9] border border-transparent'
                        }`}
                      >
                        {isActive && <span className="tst-active-dot" />}
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Numbered Timeline Steps — Step 1 flex-1 expands cleanly on taller monitors */}
          <div className="flex flex-col gap-3.5">
            {/* Step 1: Mô tả ảnh */}
            <div data-tour-id="desktop.generation.prompt" className="relative flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    1
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">
                    {feature.toolType === 'editing' ? 'Yêu cầu chỉnh sửa' : 'Mô tả ảnh'}
                  </span>
                </div>
                {!isEditMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceTab('templates');
                      setMobileSubTab('results');
                    }}
                    className="lg:hidden px-2.5 py-1 rounded-full bg-[var(--pv-accent-soft)] border border-[#0ea5ad]/40 text-[#076f77] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PvIcon name="sparkles" previewId="preview10" size={12} />
                    <span>Chọn ảnh mẫu</span>
                  </button>
                )}
              </div>

              <PromptMentionEditor
                value={prompt}
                onChange={setPrompt}
                mentions={promptMentions}
                placeholder={
                  feature.toolType === 'editing'
                    ? feature.id === 'magic_editor_pro'
                      ? 'Mô tả chi tiết yêu cầu chỉnh sửa (trang phục, bối cảnh, tóc, phụ kiện...)'
                      : feature.id === 'remove_bg_pro'
                        ? 'Tách nền AI tự động đưa về nền sạch 100% (có thể bỏ trống)...'
                        : 'Làm nét 4K khôi phục khuôn mặt và trang phục (có thể bỏ trống)...'
                    : 'Mô tả ý tưởng hình ảnh của bạn chi tiết ở đây (có thể gõ @ hoặc bấm tag bên dưới để chèn)...'
                }
                extraActions={
                  poseImage && !isEditMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPrompt(buildStrictPosePrompt());
                        notify('Đã áp dụng lệnh swap nhân vật vào @posemau', 'success');
                      }}
                      className="px-2 py-0.5 rounded-full bg-[#0ea5ad] text-white text-[10.5px] font-bold hover:bg-[#0891b2] transition cursor-pointer"
                    >
                      ✨ Lệnh Pose chuẩn
                    </button>
                  ) : undefined
                }
              />
            </div>

            {/* Step 2: Nhân vật & Pose (Tramsangtao Style) */}
            <div data-tour-id="desktop.generation.characters" className="relative space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                    2
                  </span>
                  <span className="text-[13px] font-semibold text-[#4e687b]">
                    {feature.toolType === 'editing' ? 'Ảnh gốc cần chỉnh sửa' : 'Ảnh nhân vật'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {!isEditMode && feature.id !== 'group_8_gen' && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showPoseSlot}
                      onClick={() => {
                        setShowPoseSlot((prev) => {
                          const next = !prev;
                          if (!next) setPoseImage(null);
                          return next;
                        });
                      }}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[#4e687b] hover:text-[#076f77] cursor-pointer"
                    >
                      <span>Pose mẫu</span>
                      <span
                        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                          showPoseSlot ? 'bg-[#0ea5ad]' : 'bg-[#cbd5e1] dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            showPoseSlot ? 'translate-x-[15px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-start gap-2.5">
                {characters.map((char, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5 w-[84px]">
                    <div
                      onClick={() => setPickerTarget({ kind: 'char', index: idx })}
                      className={`relative w-[84px] h-[84px] rounded-2xl overflow-hidden cursor-pointer transition group flex items-center justify-center ${
                        char.image
                          ? 'border border-[#076f77]/50 bg-[#fcfdfe]'
                          : 'border border-dashed border-[#b8c6d2] hover:border-[#076f77] bg-[#fcfdfe]'
                      }`}
                    >
                      {char.image ? (
                        <>
                          <img src={char.image} alt={`NV ${idx + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[#22d3ee] text-[9.5px] font-extrabold pv-mono shadow">
                            @image{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCharacters((p) => p.map((c, i) => (i === idx ? { ...c, image: null } : c)));
                            }}
                            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition"
                            aria-label={`Xóa ảnh nhân vật ${idx + 1}`}
                          >
                            <PvIcon name="close" previewId="preview10" size={10} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[#4e687b] group-hover:text-[#076f77] transition">
                          <span className="w-9 h-9 rounded-full bg-[var(--pv-panel,#f1f5f9)] flex items-center justify-center">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                              <path d="m14 19.5 3-3 3 3" />
                              <path d="M17 22v-5.5" />
                              <circle cx="9" cy="9" r="2" />
                            </svg>
                          </span>
                          {charCount > 1 && <span className="text-[10px] font-semibold">NV {idx + 1}</span>}
                        </div>
                      )}
                    </div>

                    {/* Prominent per-slot Gender Segmented Pill (hidden in Edit mode) */}
                    {!isEditMode && (
                    <div
                      className="w-full grid grid-cols-2 p-0.5 rounded-lg bg-[#fcfdfe] border border-[#cfd9e2]"
                      role="group"
                      aria-label={`Chọn giới tính nhân vật ${idx + 1}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCharacters((p) =>
                            p.map((c, i) => (i === idx ? { ...c, gender: 'female' } : c))
                          )
                        }
                        className={`py-0.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-0.5 transition-all ${
                          char.gender === 'female'
                            ? 'bg-pink-500/15 text-pink-600 border border-pink-400/50'
                            : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                        }`}
                      >
                        <span>♀</span>
                        <span>Nữ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCharacters((p) =>
                            p.map((c, i) => (i === idx ? { ...c, gender: 'male' } : c))
                          )
                        }
                        className={`py-0.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-0.5 transition-all ${
                          char.gender === 'male'
                            ? 'bg-sky-500/15 text-sky-600 border border-sky-400/50'
                            : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                        }`}
                      >
                        <span>♂</span>
                        <span>Nam</span>
                      </button>
                    </div>
                    )}
                  </div>
                ))}

                {/* Dedicated Pose Reference Square Slot */}
                {!isEditMode && feature.id !== 'group_8_gen' && (showPoseSlot || Boolean(poseImage)) && (
                  <div className="flex flex-col items-center gap-1.5 w-[84px]">
                    <div
                      onClick={() => setPickerTarget({ kind: 'pose' })}
                      className={`relative w-[84px] h-[84px] rounded-2xl overflow-hidden cursor-pointer transition group flex items-center justify-center ${
                        poseImage
                          ? 'border border-[#076f77]/50 bg-[#fcfdfe]'
                          : 'border border-dashed border-[#b8c6d2] hover:border-[#076f77] bg-[#fcfdfe]'
                      }`}
                    >
                      {poseImage ? (
                        <>
                          <img src={poseImage} alt="Pose mẫu" className="w-full h-full object-cover" />
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[#c4b5fd] text-[9.5px] font-extrabold pv-mono shadow">
                            @posemau
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPoseImage(null);
                            }}
                            className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition"
                            aria-label="Xóa ảnh Pose mẫu"
                          >
                            <PvIcon name="close" previewId="preview10" size={10} />
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[#4e687b] group-hover:text-[#076f77] transition">
                          <span className="w-9 h-9 rounded-full bg-[var(--pv-panel,#f1f5f9)] flex items-center justify-center">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                              <path d="m14 19.5 3-3 3 3" />
                              <path d="M17 22v-5.5" />
                              <circle cx="9" cy="9" r="2" />
                            </svg>
                          </span>
                          <span className="text-[10px] font-semibold">Pose mẫu</span>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-[#4e687b]">Tùy chọn</span>
                  </div>
                )}
              </div>

              {(isEditMode || (feature.id !== 'group_8_gen' && (showPoseSlot || Boolean(poseImage)))) && (
                <p className="text-[11px] text-[#4e687b] leading-snug">
                  {isEditMode
                    ? 'Tải lên 1 ảnh cần xử lý. Tỷ lệ khung hình được giữ nguyên tự động theo ảnh gốc.'
                    : 'Khi tải lên ảnh Pose mẫu, AI sẽ giữ đúng nhân vật của bạn và tạo ảnh theo dáng đứng, bố cục giống ảnh Pose mẫu.'}
                </p>
              )}
            </div>

            {isEditMode ? (
              <>
                {/* Edit Ảnh Step 3: Cấu hình & Độ phân giải (Exact Audition AI EditingTool Parity) */}
                <div className="relative space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                      3
                    </span>
                    <span className="text-[13px] font-semibold text-[#4e687b]">Cấu hình &amp; Độ phân giải</span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                      Chất lượng &amp; Độ phân giải
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['1K', '2K', '4K'] as const).map((r) => {
                        const costEntry = editResolutionMap[r];
                        const disabled = !costEntry || costEntry.vcoin < 0;
                        const active = resolution === r;
                        const presetLabel = r === '1K' ? 'Giá rẻ' : r === '2K' ? 'Cân bằng' : 'Nét nhất';
                        return (
                          <button
                            key={r}
                            type="button"
                            disabled={disabled}
                            onClick={() => !disabled && setResolution(r)}
                            className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-center gap-0.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                              active
                                ? 'bg-[#d6f0f3]/80 border-[#0ea5ad] text-[#076f77] shadow-xs'
                                : 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b] hover:border-[#94a3b8] hover:text-[#263043]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                              {r === '1K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="8" cy="8" r="6" />
                                  <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
                                  <path d="M7 6h1v4" />
                                  <path d="m16.71 13.88.7.71-2.82 2.82" />
                                </svg>
                              ) : r === '2K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="M7 21h10" />
                                  <path d="M12 3v18" />
                                  <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
                                </svg>
                              ) : (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M6 3h12l4 6-10 13L2 9Z" />
                                  <path d="M11 3 8 9l4 13 4-13-3-6" />
                                  <path d="M2 9h20" />
                                </svg>
                              )}
                              <span>{presetLabel}</span>
                            </span>
                            <span className={`text-[11px] font-semibold pv-mono pl-5 ${active ? 'text-[#076f77]' : 'text-[#64748b]'}`}>
                              {r}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                      Engine AI
                    </span>
                    <div className="h-9 px-3 rounded-xl tst-selected-soft text-xs font-extrabold flex items-center justify-between gap-2">
                      <span>Engine AI mặc định</span>
                      <span className="pv-mono text-[#076f77] truncate">{configuredEditModelLabel}</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
            {/* Step 3: Model AI */}
            <div data-tour-id="desktop.generation.settings" className="relative space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                  3
                </span>
                <span className="text-[13px] font-semibold text-[#4e687b]">Model AI</span>
                <span className="h-6 px-2.5 rounded-full bg-[#e0f2fe] border border-[#bae6fd] text-[#0369a1] text-[11px] font-bold inline-flex items-center">
                  Tạo ảnh trong ~60s
                </span>
              </div>
              <Preview10ModelSelector
                value={aiModel}
                options={IMAGE_MODEL_OPTIONS}
                onChange={(id) => setAiModel(id as TstGenerationTier)}
              />
            </div>

            {/* Step 4: Tỷ lệ khung hình */}
            <div className="relative space-y-1.5">
              <div className="flex items-center">
                <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-2.5 before:h-px before:bg-[#b8c6d2]">
                  4
                </span>
                <span className="text-[13px] font-semibold text-[#4e687b]">Tỷ lệ khung hình</span>
              </div>
              <div className="grid grid-cols-6 p-1 gap-1 rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2]">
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
                        className={`h-[40px] rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${
                          active
                            ? 'tst-selected-soft'
                            : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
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
            <div className="border-t border-[#cfd9e2] pt-2.5">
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
                <div className="space-y-3 pt-2.5">
                  <div className="space-y-1.5">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                      Chất lượng &amp; Độ phân giải
                    </span>
                    <div
                      className={`grid gap-2 ${
                        availableResolutions.length <= 2
                          ? 'grid-cols-2'
                          : availableResolutions.length === 4
                            ? 'grid-cols-2 sm:grid-cols-4'
                            : 'grid-cols-3'
                      }`}
                    >
                      {availableResolutions.map((res) => {
                        const upper = res.toUpperCase();
                        const preset =
                          upper === '1K'
                            ? { label: 'Giá rẻ', quality: 'low' as const }
                            : upper === '2K'
                              ? { label: 'Cân bằng', quality: 'medium' as const }
                              : upper === '4K'
                                ? { label: 'Nét nhất', quality: 'high' as const }
                                : { label: upper, quality: 'medium' as const };
                        const active = resolution === res;
                        return (
                          <button
                            key={res}
                            type="button"
                            onClick={() => {
                              setResolution(res);
                              if (isGptImageTier) {
                                setGptQuality(preset.quality);
                              }
                            }}
                            className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex flex-col justify-center gap-0.5 ${
                              active
                                ? 'bg-[#d6f0f3]/80 border-[#0ea5ad] text-[#076f77] shadow-xs'
                                : 'bg-[#fcfdfe] border-[#cfd9e2] text-[#4e687b] hover:border-[#94a3b8] hover:text-[#263043]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                              {upper === '1K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="8" cy="8" r="6" />
                                  <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
                                  <path d="M7 6h1v4" />
                                  <path d="m16.71 13.88.7.71-2.82 2.82" />
                                </svg>
                              ) : upper === '2K' ? (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
                                  <path d="M7 21h10" />
                                  <path d="M12 3v18" />
                                  <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
                                </svg>
                              ) : (
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M6 3h12l4 6-10 13L2 9Z" />
                                  <path d="M11 3 8 9l4 13 4-13-3-6" />
                                  <path d="M2 9h20" />
                                </svg>
                              )}
                              <span>{preset.label}</span>
                            </span>
                            <span className={`text-[11px] font-semibold pv-mono pl-5 ${active ? 'text-[#076f77]' : 'text-[#64748b]'}`}>
                              {res}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className={`grid gap-2 ${isGpti2Selected ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    <div className="space-y-1">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                        Máy chủ
                      </span>
                      {isGpti2Selected ? (
                        <div className="h-8 px-3 rounded-lg tst-selected-soft text-xs font-extrabold flex items-center justify-center">
                          {GPTI2_SERVER_LABEL}
                        </div>
                      ) : (
                        <Preview10Select
                          value={serverUi}
                          placement="up"
                          onChange={setServerUi}
                          options={availableServers.map((sv) => ({
                            value: sv,
                            label: sv,
                            badge: sv === 'VIP 2' ? 'Ổn định' : sv === 'VIP 1' ? 'Nhanh' : undefined,
                          }))}
                        />
                      )}
                    </div>

                    {!isGpti2Selected && (
                      <div className="space-y-1">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#4e687b]">
                          Tốc độ
                        </span>
                        <Preview10Select
                          value={speedUi}
                          placement="up"
                          onChange={(val) => setSpeedUi(val as any)}
                          options={availableSpeeds.map((sp) => ({
                            value: sp,
                            label: sp,
                            badge: sp === 'Nhanh' ? 'Ưu tiên' : 'Giá rẻ',
                          }))}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
              </>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA + Event Discount + Queue Progress Bar */}
        <div data-tour-id="desktop.generation.generate" className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9] space-y-2">
          {discountActive && discountConfig && estimatedCost < originalCost && (
            <Preview10DiscountSummaryCard
              label="Giá tạo ảnh"
              title={formatFeatureDiscountTitle(feature.name?.vi)}
              discountPercent={discountConfig.discountPercent}
              originalCost={originalCost}
              finalCost={estimatedCost}
              endTime={discountConfig.endTime}
              nowMs={nowMs}
            />
          )}

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleRender()}
            className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <PvIcon name="image" previewId="preview10" size={18} />
            <span>
              {isSubmitting
                ? 'Đang gửi lệnh xử lý...'
                : feature.id === 'remove_bg_pro'
                  ? 'Tách nền'
                  : feature.id === 'sharpen_upscale'
                    ? 'Làm nét'
                    : feature.toolType === 'editing'
                      ? 'Chỉnh sửa ảnh'
                      : 'Tạo ảnh'}
            </span>
            {!isSubmitting && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                {estimatedCost} Vcoin
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* ==================== RIGHT WORKSPACE / GALLERY AREA ==================== */}
      <section className={`${mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'} flex-1 min-w-0 min-h-0 overflow-y-auto flex-col p-4 lg:p-6 gap-4 bg-[#e5ebf1]`}>
        {panelCollapsed && (
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            className="hidden lg:inline-flex self-start px-3 py-1.5 rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] text-xs font-semibold text-[#263043]"
          >
            » Mở bảng cấu hình
          </button>
        )}

        {/* Single-Row Top Toolbar (matching tramsangtao.com) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {!isEditMode && workspaceTab === 'templates' && (
            <div className="lg:hidden w-full flex items-center justify-between gap-2 pb-1">
              <span className="text-sm font-extrabold text-[var(--pv-text)]">Chọn ảnh mẫu</span>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceTab('results');
                  setMobileSubTab('config');
                }}
                className="px-3 py-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)] text-xs font-bold text-[var(--pv-text)]"
              >
                ← Quay lại Cấu hình
              </button>
            </div>
          )}
          <div className={`${!isEditMode && workspaceTab === 'templates' ? 'hidden lg:flex' : 'flex'} flex-wrap items-center gap-2.5`}>
            <div className="inline-flex p-0.5 gap-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] shrink-0">
              {[
                ...(!isEditMode ? [{ id: 'templates' as const, label: 'Xem mẫu' }] : []),
                { id: 'results' as const, label: 'Kết quả' },
                { id: 'uploads' as const, label: 'Tải lên' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={`${
                    tab.id === 'templates' ? 'hidden lg:inline-flex' : 'inline-flex'
                  } px-3.5 py-[3px] rounded-full text-[13px] font-semibold transition-colors items-center gap-2 whitespace-nowrap ${
                    workspaceTab === tab.id
                      ? 'tst-selected-soft'
                      : 'text-[#4e687b] hover:text-[#263043] border border-transparent'
                  }`}
                >
                  {workspaceTab === tab.id && <span className="tst-active-dot" />}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="inline-flex flex-wrap items-center p-0.5 gap-0.5 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
              {(
                [
                  { id: 'all' as const, label: 'Tất cả', count: dbJobs.length },
                  {
                    id: 'completed' as const,
                    label: 'Hoàn thành',
                    count: dbJobs.filter((j) => j.status === 'completed').length,
                  },
                  {
                    id: 'processing' as const,
                    label: 'Đang xử lý',
                    count: dbJobs.filter((j) => j.status === 'processing' || j.status === 'queued').length,
                  },
                  {
                    id: 'failed' as const,
                    label: 'Lỗi',
                    count: dbJobs.filter((j) => j.status === 'failed').length,
                  },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st.id);
                    setWorkspaceTab('results');
                  }}
                  className={`px-2.5 py-[3px] rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                    statusFilter === st.id
                      ? 'bg-[#d6f0f3] text-[#076f77]'
                      : 'text-[#4e687b] hover:text-[#263043]'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">
                    {st.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {selectMode && selectedJobIds.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await Promise.all(selectedJobIds.map((id) => deleteImageFromStorage(id).catch(() => {})));
                  setDbJobs((prev) => prev.filter((j) => !selectedJobIds.includes(j.id)));
                  setSelectedJobIds([]);
                  setSelectMode(false);
                  notify(`Đã xóa ${selectedJobIds.length} ảnh.`, 'success');
                }}
                className="h-[30px] px-3 rounded-full bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Xóa ({selectedJobIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectMode((p) => !p);
                setSelectedJobIds([]);
              }}
              className={`h-[30px] px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                selectMode
                  ? 'tst-selected-soft'
                  : 'bg-[#f3f6f9] border-[#cfd9e2] text-[#4e687b] hover:text-[#263043]'
              }`}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                <path d="M14 4.1 12 6" />
                <path d="m5.1 8-2.9-.8" />
                <path d="m6 12-1.9 2" />
                <path d="M7.2 2.2 8 5.1" />
                <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
              </svg>
              <span>{selectMode ? 'Hủy chọn' : 'Chọn'}</span>
            </button>
            <div className="hidden md:flex items-center gap-2 h-[30px] px-3 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
              <PvIcon name="grid" previewId="preview10" size={14} className="text-[#4e687b]" />
              <input
                type="range"
                min={2}
                max={6}
                value={gridCols}
                onChange={(e) => setGridCols(Number(e.target.value))}
                aria-label="Kích thước lưới"
                className="w-20 h-1 accent-[#22D3EE] cursor-pointer"
              />
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#4e687b]"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
            </div>
          </div>
        </div>

        {/* Main Stage Content */}
        {!isEditMode && workspaceTab === 'templates' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-1">
            {templatesLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] overflow-hidden animate-pulse"
                  >
                    <div className="w-full aspect-[4/5] bg-[#f3f6f9]" />
                    <div className="p-2 space-y-2">
                      <div className="h-3 bg-[#dce4ec] rounded w-4/5" />
                      <div className="h-7 bg-[#dce4ec] rounded-lg w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : templateSamples.length === 0 ? (
              <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-[#b8c6d2] bg-[#fcfdfe] p-6">
                <p className="text-sm font-bold text-[#263043]">Chưa có mẫu prompt cho chuyên mục này</p>
                <p className="text-xs text-[#4e687b] mt-1">Vui lòng chọn chế độ tạo ảnh khác ở bảng bên trái.</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {templateSamples.map((tpl) => {
                    const applySample = () => {
                      setPrompt(tpl.prompt);
                      void trackPromptLibrarySampleUse(supabase, tpl);
                      setWorkspaceTab('results');
                      setMobileSubTab('config');
                      notify('Đã áp dụng prompt mẫu vào mô tả ảnh', 'success');
                    };
                    return (
                      <div
                        key={tpl.id}
                        className="rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] hover:border-[#076f77] overflow-hidden text-left group relative flex flex-col transition"
                      >
                        <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#0ea5ad] text-white text-[9px] font-extrabold shadow">
                          {tpl.category}
                        </span>
                        <div
                          onClick={applySample}
                          className="w-full aspect-[4/5] overflow-hidden bg-[#f3f6f9] cursor-pointer"
                        >
                          <img
                            src={tpl.image_url}
                            alt={tpl.category}
                            loading="lazy"
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                        <div className="p-2 flex flex-col gap-2 flex-1 justify-between">
                          <p className="text-[11px] leading-snug text-[#4e687b] line-clamp-2">
                            {tpl.prompt}
                          </p>
                          <button
                            type="button"
                            onClick={applySample}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-[#0ea5ad] hover:bg-[#06b6d4] text-white text-[11px] font-extrabold transition cursor-pointer"
                          >
                            Sử dụng mẫu
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {templatesHasMore && (
                  <div className="flex justify-center pt-1 pb-2">
                    <button
                      type="button"
                      onClick={handleLoadMoreTemplates}
                      disabled={templatesLoadingMore}
                      className="px-4 py-2 rounded-xl bg-[#fcfdfe] hover:bg-[#f3f6f9] border border-[#cfd9e2] text-xs font-bold text-[#076f77] transition disabled:opacity-50"
                    >
                      {templatesLoadingMore ? 'Đang tải thêm...' : 'Xem thêm mẫu'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : workspaceTab === 'uploads' ? (
          <Preview10UploadedAssetsGrid
            gridCols={gridCols}
            onUploadClick={() => triggerFilePick({ kind: 'char', index: 0 })}
            items={[
              ...characters
                .filter((c) => c.image)
                .map((c, i) => ({
                  id: `char-${i}`,
                  url: c.image!,
                  label: `Nhân vật ${i + 1}`,
                  kind: 'image' as const,
                  timestamp: Date.now(),
                })),
              ...(poseImage
                ? [{ id: 'pose', url: poseImage, label: 'Pose mẫu', kind: 'image' as const, timestamp: Date.now() }]
                : []),
              ...sessionHistoryAssets.map((a, idx) => ({
                id: a.id || `hist-${idx}`,
                url: a.url,
                label: a.label,
                kind: 'image' as const,
                timestamp: (a as any).timestamp || Date.now() - 86400000,
              })),
            ]}
            onUse={(item) => {
              setCharacters((prev) => prev.map((c, idx) => (idx === 0 ? { ...c, image: item.url } : c)));
              setMobileSubTab('config');
              notify('Đã chọn ảnh làm Nhân vật 1!', 'success');
            }}
          />
        ) : (() => {
          const filteredJobs = dbJobs.filter((j) => {
            if (statusFilter === 'completed') return j.status === 'completed';
            if (statusFilter === 'processing') return j.status === 'processing' || j.status === 'queued';
            if (statusFilter === 'failed') return j.status === 'failed';
            return true;
          });
          if (filteredJobs.length === 0 && latestResultUrl && statusFilter === 'all') {
            return (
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
            );
          }
          if (filteredJobs.length === 0) {
            return (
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
                      onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
                      className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                    >
                      <PvIcon name="play" previewId="preview10" size={12} />
                      <span>Xem video · 1:30</span>
                    </button>
                    {!isEditMode && (
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('templates')}
                        className="text-[#4e687b] hover:text-[#263043]"
                      >
                        Xem mẫu
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }
          return (
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5">
              {groupItemsByDate(filteredJobs).map((grp) => (
                <div key={grp.label} className="space-y-2.5">
                  <div className="flex items-center gap-2.5 text-[11px] font-bold tracking-wider text-[#4e687b] uppercase">
                    <span>{grp.label}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2]">
                      {grp.items.length}
                    </span>
                    <div className="flex-1 h-px bg-[#cfd9e2]" />
                  </div>

                  <div
                    className="grid gap-3"
                    style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
                  >
                    {grp.items.map((job) => {
                      const isProc = job.status === 'processing' || job.status === 'queued';
                      const isFailed = job.status === 'failed';
                      const isChecked = selectedJobIds.includes(job.id);

                      if (isProc) {
                        return (
                          <Preview10ProcessingJobCard
                            key={job.id}
                            job={job}
                            aspectClass="aspect-square"
                            onCancel={(id) => {
                              void cancelGenerationJob(id).catch(() => {});
                              setDbJobs((prev) => prev.filter((x) => x.id !== id));
                              notify('Đã hủy tác vụ.', 'info');
                            }}
                          />
                        );
                      }

                      return (
                        <div
                          key={job.id}
                          onClick={() => {
                            if (selectMode) {
                              setSelectedJobIds((prev) =>
                                prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
                              );
                            } else {
                              setDetailJob(job);
                            }
                          }}
                          className={`rounded-xl bg-[#fcfdfe] border overflow-hidden flex flex-col transition relative group cursor-pointer ${
                            isChecked ? 'border-[#0ea5ad] ring-2 ring-[#22d3ee]/40' : 'border-[#cfd9e2]'
                          }`}
                        >
                          {selectMode && (
                            <span
                              className={`absolute top-2 left-2 z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                isChecked ? 'bg-[#0ea5ad] text-white' : 'bg-black/45 text-white'
                              }`}
                            >
                              {isChecked ? '✓' : ''}
                            </span>
                          )}
                          <div className="aspect-square bg-[#f3f6f9] flex items-center justify-center overflow-hidden relative">
                            {isFailed ? (
                              <div className="p-3 text-center space-y-2">
                                <span className="text-xs font-bold text-rose-500 block">Render thất bại</span>
                                <p className="text-[10px] text-[#4e687b] line-clamp-3">{job.error || 'Lỗi xử lý'}</p>
                              </div>
                            ) : (
                              <Preview10ResilientMedia
                                url={job.url}
                                isVideo={false}
                                timestamp={job.timestamp}
                                alt={job.toolName || 'Kết quả AI'}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </section>

      {zoomImageUrl && (
        <Preview10ModalPortal>
        <div
          className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <img
            src={zoomImageUrl}
            alt="Zoom preview"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
        </Preview10ModalPortal>
      )}

      <Preview10ResultDetailModal
        job={detailJob}
        onClose={() => setDetailJob(null)}
        onRegenerate={(job) => {
          const p = job.userPrompt || job.prompt || '';
          if (p) setPrompt(p);
          notify('Đã nạp lại prompt để bạn tạo lại.', 'info');
        }}
        onCreateVideo={
          onNavigateToFeature
            ? () => onNavigateToFeature('video_ai_gen')
            : undefined
        }
        onDelete={async (job) => {
          await deleteImageFromStorage(job.id, job.userId, job.url).catch(() => {});
          setDbJobs((prev) => prev.filter((x) => x.id !== job.id));
          notify('Đã xóa tác vụ.', 'info');
        }}
      />

      <Preview10AssetPickerModal
        isOpen={Boolean(pickerTarget)}
        title="Chọn thành phần"
        maxSelect={1}
        outputItems={sessionOutputAssets}
        historyItems={sessionHistoryAssets}
        initialSelected={
          pickerTarget?.kind === 'pose'
            ? poseImage
              ? [poseImage]
              : []
            : pickerTarget?.kind === 'char'
              ? characters[pickerTarget.index]?.image
                ? [characters[pickerTarget.index].image!]
                : []
              : []
        }
        onClose={() => setPickerTarget(null)}
        onConfirm={(selectedUrls, newlyUploaded) => {
          if (newlyUploaded.length > 0) {
            setSessionHistoryAssets((prev) => [...newlyUploaded, ...prev]);
          }
          const chosenUrl = selectedUrls[0];
          if (chosenUrl && pickerTarget) {
            if (pickerTarget.kind === 'pose') {
              setPoseImage(chosenUrl);
            } else {
              const targetIdx = pickerTarget.index;
              setCharacters((prev) =>
                prev.map((c, i) => (i === targetIdx ? { ...c, image: chosenUrl } : c))
              );
            }
          }
          setPickerTarget(null);
        }}
      />
    </div>
  );
};
