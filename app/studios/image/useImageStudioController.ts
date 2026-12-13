import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
  getGenerationGuideImages,
  getGenerationProviderConfig,
  getModelPricing,
  getTstServerAvailabilityConfig,
  getUserProfile,
  type GenerationProviderConfig,
  type ModelPricing,
} from '../../../services/economyService';
import {
  getProviderConcurrencyLimits,
  getProviderQueueStats,
  setActiveQueueProvider,
  useActiveQueueProvider,
  useConcurrency,
} from '../../../services/concurrencyService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../../services/serverQueueService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../../services/storageService';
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
} from '../../../services/tstCatalog';
import {
  getAuditionProviderPricing,
  GPTI2_SERVER_ID,
  GPTI2_SERVER_LABEL,
  resolveProviderForModel,
} from '../../../services/providerCatalog';
import {
  canonicalGenerationModelId,
  getAllowedModelsForFeature,
  getImageProviderRouteKey,
  type GenerationProviderRouteKey,
} from '../../../shared/providerRouting';
import type { GeneratedImage, GenerationDiscountConfig } from '../../../types';
import {
  buildAuditionKoreaMmoStylePrompt,
  DEFAULT_IMAGE_NEGATIVE_PROMPT,
  GPT_IMAGE_25_REFERENCE_LOCK_PROMPT,
} from '../../../shared/imagePromptDefaults';
import {
  analyzeCharacterAppearanceProfile,
  calculateAspectRatioString,
  loadImageWithTimeout,
} from '../../../utils/imageProcessor';
import type {
  CharacterReferenceGroup,
  ImageEditRecipePayload,
  ImageGenerateRecipePayload,
} from '../../../shared/queueRecipes';
import { DIRECT_IMAGE_EDIT_QUEUE_KIND } from '../../../shared/queueKinds';
import { runDirectImageEdit } from '../../../services/directImageEditService';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { buildEnhancedVertexEditInstruction } from '../../../services/characterImageAssistService';
import { caulenhauClient, supabase } from '../../../services/supabaseClient';
import {
  CAULENHAU_SAMPLE_CATEGORIES,
  consumeStashedPromptForGenerator,
  type CaulenhauSampleCategoryId,
  type CaulenhauSamplePrompt,
  fetchCaulenhauSamples,
  PROMPT_LIBRARY_APPLY_EVENT,
  trackPromptLibrarySampleUse,
} from '../../../shared/caulenhauSamples';
import { Feature, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { PromptMentionEditor, type PromptMentionItem } from '../../components/PromptMentionEditor';
import { Preview10ModelSelector, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10Select } from '../../components/Select';
import { Preview10ModalPortal } from '../../components/ModalPortal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../../components/StudioWidgets';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../../components/AssetPickerModal';
import {
  getLocalUploadHistory,
  LOCAL_UPLOAD_HISTORY_EVENT,
  saveLocalUploadHistoryItems,
} from '../../../services/localUploadHistoryService';

export interface Preview10ImageStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

export const MODE_LIST = [
  { id: 'single_photo_gen', label: 'Ảnh Đơn', count: 1 },
  { id: 'couple_photo_gen', label: 'Ảnh Đôi', count: 2 },
  { id: 'group_3_gen', label: 'Nhóm 3', count: 3 },
  { id: 'group_4_gen', label: 'Nhóm 4', count: 4 },
  { id: 'group_5_gen', label: 'Nhóm 5', count: 5 },
  { id: 'group_6_gen', label: 'Nhóm 6', count: 6 },
  { id: 'group_7_gen', label: 'Nhóm 7', count: 7 },
  { id: 'group_8_gen', label: 'Nhóm 8', count: 8 },
] as const;

export const GPTI2_IMAGE_RESOLUTIONS = ['1K', '2K', '4K'];

export const GPTI2_NANO_RESOLUTIONS = ['1K', '2K', '4K'];

export const GPTI2_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '2.35:1'];

export const GPTI2_NANO_ASPECT_RATIOS = GPTI2_ASPECT_RATIOS.filter((ratio) => ratio !== '2.35:1');

export const EDIT_MODE_LIST = [
  { id: 'magic_editor_pro', label: 'Chỉnh sửa' },
  { id: 'remove_bg_pro', label: 'Tách nền' },
  { id: 'sharpen_upscale', label: 'Làm nét' },
];

export const BASE_IMAGE_MODEL_OPTIONS: Array<{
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
    tier: 'nano_3',
    name: 'Nano Banana 3',
    provider: 'google',
    providerLabel: 'Google',
    tag: 'MỚI NHẤT',
    speedLabel: 'Siêu nét 4K/8K',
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

export function useImageStudioController({
  feature,
  onNavigateToFeature,
  onNavigateView,
}: Preview10ImageStudioProps) {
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
  const [showNameOverlay, setShowNameOverlay] = useState(false);
  const [characterNames, setCharacterNames] = useState<string[]>(() =>
    Array.from({ length: charCount }, () => '')
  );
  const [groupTitleName, setGroupTitleName] = useState('');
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
  const [userBalance, setUserBalance] = useState<number | null>(null);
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

  useEffect(() => {
    let active = true;
    const syncLocalUploads = () => {
      void getLocalUploadHistory()
        .then((items) => {
          if (!active || items.length === 0) return;
          setSessionHistoryAssets((prev) => {
            const seen = new Set(items.map((x) => x.url));
            return [
              ...items.map((it) => ({ id: it.id, url: it.url, label: it.label })),
              ...prev.filter((p) => !seen.has(p.url)),
            ];
          });
        })
        .catch(() => {});
    };
    syncLocalUploads();
    window.addEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocalUploads);
    return () => {
      active = false;
      window.removeEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocalUploads);
    };
  }, []);
  const [dbJobs, setDbJobs] = useState<GeneratedImage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [gridCols, setGridCols] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 6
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
    fetchCaulenhauSamples(caulenhauClient, category, 0, 24, { sortMode: 'newest' })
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
      const nextItems = await fetchCaulenhauSamples(caulenhauClient, category, nextPage, 24, { sortMode: 'newest' });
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
    setCharacterNames((prev) =>
      Array.from({ length: charCount }, (_, idx) => prev[idx] || '')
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

    const loadDbJobs = (forceRefresh = false) => {
      void getAllImagesFromStorage({ forceRefresh })
        .then((rows) => {
          if (!mounted || !Array.isArray(rows)) return;
          const imgOnly = rows.filter((r) => r.assetType !== 'video');
          setDbJobs((prev) => {
            const prevById = new Map<string, GeneratedImage>(prev.map((item) => [item.id, item]));
            const mergedFetched = imgOnly.map((fetched) => {
              const existing = prevById.get(fetched.id);
              // Never downgrade an already-completed in-memory result back to processing/queued from a stale cache
              if (
                existing &&
                existing.status === 'completed' &&
                existing.url &&
                (fetched.status !== 'completed' || !fetched.url)
              ) {
                return { ...fetched, status: 'completed' as const, progress: 100, url: existing.url };
              }
              return fetched;
            });
            const fetchedIds = new Set(mergedFetched.map((r) => r.id));
            // Keep active OR recently-completed local items until server returns them
            const recentLocal = prev.filter(
              (item) =>
                !fetchedIds.has(item.id) &&
                Date.now() - (item.timestamp || 0) < 180_000 &&
                (item.status === 'queued' || item.status === 'processing' || (item.status === 'completed' && Boolean(item.url)))
            );
            return [...recentLocal, ...mergedFetched];
          });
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
      const nextUrl = String(detail.image_url || detail.result_url || '');
      const nextStatus = detail.status === 'failed' ? 'failed' : 'completed';
      if (targetId) {
        setDbJobs((prev) => {
          const matched = prev.some((j) => j.id === targetId || j.jobId === targetId);
          if (matched) {
            return prev.map((j) =>
              j.id === targetId || j.jobId === targetId
                ? {
                    ...j,
                    status: nextStatus,
                    progress: nextStatus === 'completed' ? 100 : j.progress,
                    url: nextUrl || j.url,
                    error: detail.error_message || j.error,
                  }
                : j
            );
          }
          if (detail.asset_type !== 'video' && nextUrl) {
            const synthetic: GeneratedImage = {
              id: targetId,
              jobId: targetId,
              url: nextUrl,
              prompt: String(detail.prompt || ''),
              timestamp: Date.now(),
              assetType: 'image',
              toolId: String(detail.tool_id || ''),
              toolName: String(detail.tool_name || 'Ảnh AI 3D'),
              engine: String(detail.engine || 'Audition AI'),
              status: nextStatus,
              progress: nextStatus === 'completed' ? 100 : 0,
              error: detail.error_message,
            };
            return [synthetic, ...prev];
          }
          return prev;
        });
      }
      if (detail.asset_type === 'image' && nextStatus === 'completed' && nextUrl) {
        setLatestResultUrl(nextUrl);
        setSessionOutputAssets((prev) =>
          prev.some((item) => item.url === nextUrl)
            ? prev
            : [{ id: `out-${Date.now()}`, url: nextUrl, label: 'Kết quả AI' }, ...prev]
        );
        if (targetId) {
          void saveImageToLocalCache({
            id: targetId,
            jobId: targetId,
            url: nextUrl,
            prompt: String(detail.prompt || ''),
            timestamp: Date.now(),
            updatedAt: Date.now(),
            assetType: 'image',
            toolId: String(detail.tool_id || ''),
            toolName: String(detail.tool_name || 'Ảnh AI 3D'),
            engine: String(detail.engine || 'Audition AI'),
            status: 'completed',
            progress: 100,
          }).catch(() => {});
        }
      }
      loadDbJobs(true);
    };
    const onQueueSubmitted = () => loadDbJobs(true);
    window.addEventListener('audition:generation-update', onUpdate);
    window.addEventListener('audition:generation-terminal', onTerminal);
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
    return () => {
      mounted = false;
      window.removeEventListener(PROMPT_LIBRARY_APPLY_EVENT, onApplyPrompt);
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener('audition:generation-update', onUpdate);
      window.removeEventListener('audition:generation-terminal', onTerminal);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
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
          const imgOnly = rows.filter((r) => r.assetType !== 'video');
          setDbJobs((prev) => {
            const fetchedIds = new Set(imgOnly.map((r) => r.id));
            const pendingLocal = prev.filter(
              (item) =>
                !fetchedIds.has(item.id) &&
                (item.status === 'queued' || item.status === 'processing') &&
                Date.now() - (item.timestamp || 0) < 180_000
            );
            return [...pendingLocal, ...imgOnly];
          });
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
      { allowGenericFallback: false }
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

  const activeEditTier: 'flash' | 'pro' =
    feature.id === 'magic_editor_pro' && configuredEditModelId.toLowerCase().includes('pro')
      ? 'pro'
      : 'flash';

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

  const unitGenerationCost = isGpti2Selected
    ? gpti2SelectedPricing?.vcoin ?? (costBreakdown.available ? costBreakdown.vcoin : 5)
    : costBreakdown.available
      ? costBreakdown.vcoin
      : 5;

  const originalCost = isEditMode
    ? editCostBreakdown.available
      ? editCostBreakdown.vcoin
      : 5
    : Math.max(1, Math.ceil(unitGenerationCost * Math.max(1, charCount)));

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
      let unitBasePrice = 5;

      if (mProvider === 'gpti2') {
        const p = getAuditionProviderPricing(
          auditionPricing,
          mId,
          { resolution: '1K', quality: mIsGpt ? 'low' : undefined, speed: 'fast' },
          { allowGenericFallback: false }
        );
        if (p) {
          unitBasePrice = p.vcoin;
        } else {
          const tstFallback = getGenerationCostBreakdown({
            tier: m.tier,
            resolution: '1k' as any,
            quality: mIsGpt ? 'low' : undefined,
            speed: 'fast',
            serverId: 'vip2',
            pricingEntries,
            pricingOverrides: overrides,
          });
          if (tstFallback.available && tstFallback.vcoin > 0) unitBasePrice = tstFallback.vcoin;
        }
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
        if (tstCost.available && tstCost.vcoin > 0) unitBasePrice = tstCost.vcoin;
      }

      const basePrice = Math.max(1, Math.ceil(unitBasePrice * Math.max(1, charCount)));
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
  }, [auditionPricing, charCount, discountActive, discountConfig, overrides, pricingEntries, providerConfig, providerRouteKey]);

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
      if (dataUrl) {
        void saveLocalUploadHistoryItems([{ url: dataUrl, label: file.name || 'Ảnh đã tải lên' }]);
      }
      if (uploadTargetRef.current.kind === 'pose') {
        setPoseImage(dataUrl);
      } else {
        const idx = uploadTargetRef.current.index;
        setCharacters((prev) => prev.map((c, i) => (i === idx ? { ...c, image: dataUrl } : c)));
      }
    };
    reader.readAsDataURL(file);
  };

  const buildCharacterNameOverlayPrompt = useCallback(() => {
    if (!showNameOverlay) return '';
    const namedEntries = characterNames
      .slice(0, Math.max(1, charCount))
      .map((raw, idx) => ({ index: idx + 1, name: raw.trim() }))
      .filter((entry) => entry.name.length > 0);
    const sharedTitle = charCount >= 2 ? groupTitleName.trim() : '';

    if (namedEntries.length === 0 && !sharedTitle) return '';

    if (charCount === 1 && namedEntries.length === 1) {
      const targetName = namedEntries[0].name;
      return [
        '[CHARACTER NAME OVERLAY DIRECTIVE]',
        `Add the exact character name "${targetName}" for the character from @image1 into an open, prominent area of the background near the character.`,
        '- Visual & Typography Harmony: Design the lettering in a polished, artistic display style (such as glowing script, neon calligraphy, brushed signature, or stylized emblem) whose typography, color palette, lighting, and subtle decorative accents harmonize naturally with the scene theme and tone while remaining crisp, high-contrast, and effortlessly legible.',
        '- Non-Overlapping Placement: Position the name cleanly in open background negative space adjacent to or slightly above the character. STRICTLY NEVER print, stick, or overlap the text onto the character\'s face, hair, skin, body, clothing, or accessories.',
        `- Exact Spelling: Render "${targetName}" verbatim with zero typos, no extra characters, and no distorted letters.`,
      ].join('\n');
    }

    const mappingLines = namedEntries.map(
      (entry) =>
        `- Character from @image${entry.index} (NV ${entry.index}): display the exact name "${entry.name}" positioned clearly above or immediately beside the character from @image${entry.index} so it unmistakably belongs to @image${entry.index}.`
    );
    if (sharedTitle) {
      mappingLines.push(
        `- Shared ${charCount === 2 ? 'couple' : 'group'} title: display the exact title "${sharedTitle}" as a cohesive, prominent decorative headline in open background space.`
      );
    }
    const pairSummary = namedEntries.map((e) => `@image${e.index}="${e.name}"`).join(', ');

    return [
      '[STRICT PER-CHARACTER NAME MAPPING & OVERLAY DIRECTIVE]',
      'Add artistic character names into the open background space of the artwork, strictly mapped 1-to-1 to each corresponding reference character:',
      ...mappingLines,
      `- Strict Identity-to-Name Binding: NEVER swap, mix up, merge, or misassign names between characters (${pairSummary || sharedTitle}). Each name must visually stay tightly anchored beside or above its exact matched character.`,
      '- Cohesive Typography & Aesthetic: Style all names in a unified, high-aesthetic typography (harmonious font style, theme-matched color palette, subtle glow or soft shadow, and minimal decorative accents) that stands out clearly and cleanly against the background.',
      '- Non-Overlapping Placement: Place every name strictly in clean background negative space; NEVER let any letter touch or overlap any character\'s face, hair, skin, outfit, or accessories.',
      '- Exact Spelling: Spell every name verbatim with zero typos, omissions, or duplicated text.',
    ].join('\n');
  }, [charCount, characterNames, groupTitleName, showNameOverlay]);

  const activeFilledNameCount = useMemo(() => {
    if (!showNameOverlay) return 0;
    const count = characterNames.slice(0, Math.max(1, charCount)).filter((n) => n.trim().length > 0).length;
    return count + (charCount >= 2 && groupTitleName.trim().length > 0 ? 1 : 0);
  }, [charCount, characterNames, groupTitleName, showNameOverlay]);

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
      let currentBal = Number(userBalance ?? 0);
      if (currentBal < estimatedCost) {
        const freshProfile = await getUserProfile({ force: true }).catch(() => null);
        currentBal = Number(freshProfile?.vcoin_balance ?? currentBal);
        setUserBalance(currentBal);
      }
      if (currentBal < estimatedCost) {
        notify(`Số dư không đủ (cần ${estimatedCost} Vcoin, hiện có ${currentBal} Vcoin).`, 'warning');
        onNavigateView?.('topup');
        return;
      }

      setWorkspaceTab('results');
      setMobileSubTab('results');

      if (isEditMode) {
        const sourceImg = characters[0].image!;
        const editJobId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `edit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const displayPrompt =
          feature.id === 'remove_bg_pro'
            ? prompt.trim() || 'Tách nền ảnh nhân vật'
            : feature.id === 'sharpen_upscale'
              ? prompt.trim() || `Làm nét ảnh nhân vật ${resolution}`
              : prompt.trim() || feature.name.vi;
        const placeholderJob: GeneratedImage = {
          id: editJobId,
          jobId: editJobId,
          url: '',
          prompt: displayPrompt,
          timestamp: Date.now(),
          updatedAt: Date.now(),
          assetType: 'image',
          queueKind: DIRECT_IMAGE_EDIT_QUEUE_KIND,
          showInGenerationHistory: true,
          toolId: feature.id,
          toolName: feature.name.en,
          engine: `${configuredEditModelLabel} ${resolution}`,
          status: 'processing',
          progress: 15,
          cost: estimatedCost,
        };
        await saveImageToLocalCache(placeholderJob).catch(() => {});
        setDbJobs((prev) => [placeholderJob, ...prev.filter((j) => j.id !== editJobId)]);
        setStatusFilter('all');
        setWorkspaceTab('results');
        setMobileSubTab('results');
        notify('Đang xử lý chỉnh sửa ảnh trực tiếp...', 'info');

        try {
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
          const extractMimeType = (input: string) =>
            input.startsWith('data:') ? input.substring(input.indexOf(':') + 1, input.indexOf(';')) : undefined;
          const nameOverlayDirective = feature.id === 'magic_editor_pro' ? buildCharacterNameOverlayPrompt() : '';
          const instructionPrompt =
            feature.id === 'magic_editor_pro'
              ? [
                  `Act as a professional photo editor. Perform the following edit on the image: "${prompt.trim()}".\nCRITICAL RULES:\n1. KEEP ORIGINAL IMAGE QUALITY AND SIZE. DO NOT DOWNSCALE.\n2. Maintain the original identity, face, and outfit fidelity unless explicitly requested otherwise.\n3. Preserve character stylization and do not humanize or photorealize the subject.\n4. Ensure clean compositing, coherent lighting, and high-detail render quality.\n5. Output a polished high-fidelity result without inventing unrelated elements.`,
                  nameOverlayDirective,
                ]
                  .filter(Boolean)
                  .join('\n\n')
              : feature.id === 'sharpen_upscale'
                ? buildEnhancedVertexEditInstruction('sharpen_upscale', resolution as any)
                : buildEnhancedVertexEditInstruction('remove_bg_pro', resolution as any);
          const editPayload: ImageEditRecipePayload = {
            recipeType: 'image_edit_recipe_v1',
            modelId: configuredEditModelId,
            prompt: instructionPrompt,
            sourceImage: stagedSource,
            mimeType: extractMimeType(stagedSource) || extractMimeType(sourceImg),
            resolution: resolution as any,
            aspectRatio: detectedRatio,
          };
          const res = await runDirectImageEdit({
            id: editJobId,
            prompt: displayPrompt,
            toolId: feature.id,
            toolName: feature.name.en,
            engine: `${configuredEditModelLabel} ${resolution}`,
            costVcoin: estimatedCost,
            showInGenerationHistory: true,
            queuePayload: editPayload,
          });
          if (res.imageUrl) {
            setLatestResultUrl(res.imageUrl);
            const completedJob: GeneratedImage = {
              ...placeholderJob,
              url: res.imageUrl,
              status: 'completed',
              progress: 100,
              updatedAt: Date.now(),
            };
            await saveImageToLocalCache(completedJob).catch(() => {});
            setDbJobs((prev) => {
              const exists = prev.some((j) => j.id === editJobId);
              return exists
                ? prev.map((j) => (j.id === editJobId ? completedJob : j))
                : [completedJob, ...prev];
            });
            notify('Đã hoàn thành chỉnh sửa ảnh!', 'success');
          }
          window.dispatchEvent(new Event('balance_updated'));
          window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
          return;
        } catch (editErr: any) {
          const errMsg = editErr?.message || 'Không thể xử lý chỉnh sửa ảnh.';
          await saveImageToLocalCache({
            ...placeholderJob,
            status: 'failed',
            error: errMsg,
            updatedAt: Date.now(),
          }).catch(() => {});
          setDbJobs((prev) =>
            prev.map((j) => (j.id === editJobId ? { ...j, status: 'failed', error: errMsg } : j))
          );
          throw editErr;
        }
      }

      const jobId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticJob: GeneratedImage = {
        id: jobId,
        jobId,
        url: '',
        prompt: prompt.trim() || feature.name.vi,
        timestamp: Date.now(),
        assetType: 'image',
        queueKind: 'image_generate',
        toolId: feature.id,
        toolName: feature.name.en,
        engine: `${aiModel.toUpperCase()} ${resolution}`,
        status: 'queued',
        progress: 5,
        cost: estimatedCost,
      };
      setDbJobs((prev) => [optimisticJob, ...prev.filter((j) => j.id !== jobId)]);
      setStatusFilter('all');
      setWorkspaceTab('results');
      setMobileSubTab('results');
      notify('Đang gửi yêu cầu tạo ảnh 3D...', 'info');

      try {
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

        const userPromptText = prompt.trim();
        const styleDirective = buildAuditionKoreaMmoStylePrompt(feature.defaultPrompt || '');
        const nameOverlayDirective = buildCharacterNameOverlayPrompt();
        const fullPrompt = isGptImageTier
          ? [
              GPT_IMAGE_25_REFERENCE_LOCK_PROMPT,
              styleDirective,
              userPromptText || feature.defaultPrompt || '',
              nameOverlayDirective,
            ]
              .filter(Boolean)
              .join('\n\n')
              .trim()
          : (() => {
              const reservedLen = nameOverlayDirective ? nameOverlayDirective.length + 2 : 0;
              const bodyLimit = Math.max(400, 4000 - reservedLen);
              const baseBody = userPromptText
                ? (userPromptText.length > bodyLimit - 500
                    ? userPromptText.slice(0, bodyLimit)
                    : `${styleDirective}\n\n${userPromptText}`.slice(0, bodyLimit))
                : styleDirective.slice(0, bodyLimit);
              return [baseBody, nameOverlayDirective].filter(Boolean).join('\n\n').slice(0, 4000);
            })();

        const queuePayload: ImageGenerateRecipePayload = {
          recipeType: 'image_generate_recipe_v1',
          modelId,
          prompt: fullPrompt,
          userPromptInput: userPromptText,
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

        const enqueueRes = await enqueueServerJob({
          id: jobId,
          prompt: userPromptText || fullPrompt,
          toolId: feature.id,
          toolName: feature.name.en,
          engine: `${aiModel.toUpperCase()} ${resolution}`,
          assetType: 'image',
          costVcoin: estimatedCost,
          queueKind: 'image_generate',
          clientPlatform: 'desktop',
          queuePayload,
        });

        const resolvedJobId = String(enqueueRes?.job?.id || jobId);
        setDbJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? { ...j, id: resolvedJobId, jobId: resolvedJobId, status: 'processing', progress: 12 }
              : j
          )
        );
        window.dispatchEvent(new Event('balance_updated'));
        window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
        notify('Đã gửi yêu cầu tạo ảnh 3D! Đang xử lý trên khung Kết quả.', 'success');
      } catch (submitErr) {
        setDbJobs((prev) => prev.filter((j) => j.id !== jobId));
        throw submitErr;
      }
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh tạo ảnh.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  
  const scopedDbJobs = useMemo(() => {
    const editToolIds = new Set(['magic_editor_pro', 'remove_bg_pro', 'sharpen_upscale']);
    return dbJobs.filter((j) => {
      const isEditJob =
        editToolIds.has(String(j.toolId || '')) ||
        j.queueKind === DIRECT_IMAGE_EDIT_QUEUE_KIND ||
        j.queueKind === 'image_edit';
      return isEditMode ? isEditJob : !isEditJob;
    });
  }, [dbJobs, isEditMode]);

  return {
    feature,
    onNavigateToFeature,
    onNavigateView,
    notify,
    activeProvider,
    rawQueueStats,
    queueStats,
    queueLimits,
    activeModeMeta,
    charCount,
    characters,
    setCharacters,
    poseImage,
    setPoseImage,
    showPoseSlot,
    setShowPoseSlot,
    showNameOverlay,
    setShowNameOverlay,
    characterNames,
    setCharacterNames,
    groupTitleName,
    setGroupTitleName,
    activeFilledNameCount,
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    prompt,
    setPrompt,
    aiModel,
    setAiModel,
    resolution,
    setResolution,
    aspectRatio,
    setAspectRatio,
    gptQuality,
    setGptQuality,
    editTier,
    setEditTier,
    speedUi,
    setSpeedUi,
    serverUi,
    setServerUi,
    settingsOpen,
    setSettingsOpen,
    isSubmitting,
    setIsSubmitting,
    latestResultUrl,
    setLatestResultUrl,
    userBalance,
    setUserBalance,
    sampleAssets,
    setSampleAssets,
    runtimeModels,
    setRuntimeModels,
    pricingEntries,
    setPricingEntries,
    auditionPricing,
    setAuditionPricing,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    nowMs,
    setNowMs,
    fileInputRef,
    uploadTargetRef,
    pickerTarget,
    setPickerTarget,
    sessionOutputAssets,
    setSessionOutputAssets,
    sessionHistoryAssets,
    setSessionHistoryAssets,
    dbJobs: scopedDbJobs,
    setDbJobs,
    statusFilter,
    setStatusFilter,
    gridCols,
    setGridCols,
    selectMode,
    setSelectMode,
    selectedJobIds,
    setSelectedJobIds,
    zoomImageUrl,
    setZoomImageUrl,
    detailJob,
    setDetailJob,
    promptInputRef,
    prevPoseImageRef,
    promptMentions,
    buildStrictPosePrompt,
    insertReferenceTag,
    featureToSampleCategory,
    templateCategoryId,
    setTemplateCategoryId,
    templateSamples,
    setTemplateSamples,
    templatesLoading,
    setTemplatesLoading,
    templatesLoadingMore,
    setTemplatesLoadingMore,
    templatesPage,
    setTemplatesPage,
    templatesHasMore,
    setTemplatesHasMore,
    handleLoadMoreTemplates,
    hasActiveJobs,
    overrides,
    modelId,
    isGptImageTier,
    providerRouteKey,
    selectedProvider,
    isGpti2Selected,
    generationSpeedId,
    generationServerId,
    availableServers,
    availableResolutions,
    availableSpeeds,
    availableRatios,
    gpti2SelectedPricing,
    costBreakdown,
    isEditMode,
    activeEditTier,
    configuredEditModelId,
    configuredEditModelLabel,
    editCostBreakdown,
    editResolutionMap,
    originalCost,
    discountActive,
    estimatedCost,
    discountCountdown,
    IMAGE_MODEL_OPTIONS,
    triggerFilePick,
    handleFileChange,
    handleRender,
  };
}

export type ImageStudioController = ReturnType<typeof useImageStudioController>;
