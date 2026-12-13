import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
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
import { compressDataImageForDirector, generateVideoScriptWithClaude } from '../../../services/videoScriptDirectorService';
import { buildAuditionVideoLockedPrompt } from '../../../shared/imagePromptDefaults';
import { compileVideoScriptForDuration } from '../../../shared/videoScriptCompiler';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getMotionCostBreakdown,
  getVideoCompatibleDurations,
  getVideoCompatibleResolutions,
  getVideoCompatibleServers,
  getVideoCompatibleSpeeds,
  getVideoCostBreakdown,
  getVideoModelSpecs,
  sanitizePricingEntriesWithRuntimeModels,
  tstServerToUi,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import type { MotionGenerateRecipePayload, VideoGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { PromptMentionEditor } from '../../components/PromptMentionEditor';
import { Preview10ModelSelector, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { Preview10Select } from '../../components/Select';
import {
  Preview10VideoTemplateModal,
  type VideoTemplateItem,
} from '../../components/VideoTemplateModal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../../components/StudioWidgets';

export interface Preview10VideoStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

export const VIDEO_MODELS = [
  { id: 'grok-i2v', name: 'Grok Imagine' },
  { id: 'seedance-2.0', name: 'Seedance 2.0' },
  { id: 'kling-3.0-video', name: 'Kling 3.0' },
];

export const VIDEO_MODEL_OPTIONS: Preview10ModelOption[] = [
  {
    id: 'grok-i2v',
    name: 'Grok Imagine',
    provider: 'grok',
    providerLabel: 'Grok',
    tag: 'NHANH',
    costLabel: 'Từ 15 VC',
    speedLabel: 'Nhanh',
    resolutions: ['480P', '720P'],
    extraLabel: '6–10s',
  },
  {
    id: 'seedance-2.0',
    name: 'Seedance 2.0',
    provider: 'bytedance',
    providerLabel: 'Bytedance',
    tag: 'PRO',
    costLabel: 'Từ 20 VC',
    speedLabel: 'Ổn định',
    resolutions: ['480P', '720P', '1080P'],
    extraLabel: '5–15s',
  },
  {
    id: 'kling-3.0-video',
    name: 'Kling 3.0',
    provider: 'kling',
    providerLabel: 'Kling',
    tag: 'HOT',
    costLabel: 'Từ 25 VC',
    speedLabel: 'Điện ảnh',
    resolutions: ['720P', '1080P'],
    extraLabel: '5–10s',
  },
];

export const MOTION_MODELS = [
  { id: 'motion-control-2.6', name: 'Motion 2.6' },
  { id: 'motion-control-3.0', name: 'Motion 3.0' },
];

export const VIDEO_TEMPLATES = [
  {
    title: 'Sân khấu K-Pop Neon',
    aspectRatio: '9:16',
    duration: '5S',
    prompt: 'Camera orbits smoothly around the 3D dancer on a glowing neon concert stage, volumetric spotlights, crisp choreography, cinematic 60fps.',
  },
  {
    title: 'Close-up Thời trang 3D',
    aspectRatio: '3:4',
    duration: '5S',
    prompt: 'Slow dolly-in portrait with subtle hair and fabric motion, studio rim lighting, sparkling particles, photorealistic editorial look.',
  },
  {
    title: 'Vũ đạo Đêm Phố',
    aspectRatio: '16:9',
    duration: '10S',
    prompt: 'Wide tracking shot following the character dancing on a rainy cyberpunk street with neon reflections, dynamic camera tilt.',
  },
];

export const measureVideoDuration = (src: string): Promise<number> =>
  new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? Math.round(v.duration) : 5);
    v.onerror = () => resolve(5);
    v.src = src;
  });

export function useVideoStudioController({
  feature,
  onNavigateToFeature,
  onNavigateView,
}: Preview10VideoStudioProps) {
const { notify } = useNotification();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, 'tst');
  const queueLimits = getProviderConcurrencyLimits('tst');

  const isMotion = feature.id === 'motion_control_gen';
  const [keyframe, setKeyframe] = useState<string | null>(null);
  const [motionVideo, setMotionVideo] = useState<string | null>(null);
  const [motionDurationSec, setMotionDurationSec] = useState<number>(5);
  const [prompt, setPrompt] = useState('');
  const [videoModel, setVideoModel] = useState('grok-i2v');
  const [motionModel, setMotionModel] = useState('motion-control-2.6');
  const [resolution, setResolution] = useState('720P');
  const [duration, setDuration] = useState('6S');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [isDirecting, setIsDirecting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userBalance, setUserBalance] = useState<number | null>(null);
  const [userId, setUserId] = useState<string | undefined>(undefined);
  const [videoJobs, setVideoJobs] = useState<GeneratedImage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [gridCols, setGridCols] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 6
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailJob, setDetailJob] = useState<GeneratedImage | null>(null);

  const [videoTemplates, setVideoTemplates] = useState<VideoTemplateItem[]>([]);
  const [videoTemplatesTotal, setVideoTemplatesTotal] = useState<number>(0);
  const [videoTemplatesPage, setVideoTemplatesPage] = useState<number>(1);
  const [videoTemplatesLoading, setVideoTemplatesLoading] = useState<boolean>(false);
  const [videoTemplatesLoadingMore, setVideoTemplatesLoadingMore] = useState<boolean>(false);
  const [tplSearch, setTplSearch] = useState<string>('');
  const [tplModel, setTplModel] = useState<string>('all');
  const [tplSort, setTplSort] = useState<'random' | 'newest'>('random');
  const [tplSeed] = useState<string>(() => Math.random().toString(36).slice(2, 12));
  const [activeTemplateModal, setActiveTemplateModal] = useState<VideoTemplateItem | null>(null);

  const [runtimeModels, setRuntimeModels] = useState<TstRuntimeModel[]>([]);
  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [overrides, setOverrides] = useState<AuditionPricingOverride[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const keyframeInputRef = useRef<HTMLInputElement | null>(null);
  const motionVideoInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);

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
    setPrompt(`${before}${inserted}${after}`);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = before.length + inserted.length;
      el.setSelectionRange(caret, caret);
    });
  }, [prompt]);

  const loadJobs = useCallback(async (forceRefresh = false) => {
    try {
      const all = await getAllImagesFromStorage({ forceRefresh });
      const fetched = (all || []).filter(
        (item) =>
          item.assetType === 'video' &&
          item.toolId !== 'motion_control_gen' &&
          item.toolId !== 'video_maxh3_gen',
      );
      setVideoJobs((prev) => {
        const prevById = new Map<string, GeneratedImage>(prev.map((j) => [j.id, j]));
        const mergedFetched = fetched.map((f) => {
          const existing = prevById.get(f.id);
          if (existing && existing.status === 'completed' && existing.url && (f.status !== 'completed' || !f.url)) {
            return { ...f, status: 'completed' as const, progress: 100, url: existing.url };
          }
          return f;
        });
        const fetchedIds = new Set(mergedFetched.map((f) => f.id));
        const recentLocal = prev.filter(
          (item) =>
            !fetchedIds.has(item.id) &&
            Date.now() - (item.timestamp || 0) < 180_000 &&
            (item.status === 'queued' || item.status === 'processing' || (item.status === 'completed' && Boolean(item.url)))
        );
        return [...recentLocal, ...mergedFetched];
      });
    } catch {
      // ignore storage load errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    setVideoTemplatesLoading(true);
    setVideoTemplatesPage(1);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        sort: tplSort,
        page: '1',
        limit: '20',
      });
      if (tplSort === 'random') params.set('seed', tplSeed);
      if (tplModel !== 'all') params.set('model', tplModel);
      if (tplSearch.trim()) params.set('q', tplSearch.trim());

      void fetch(`/api/video-templates?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data) return;
          setVideoTemplates(Array.isArray(data.prompts) ? data.prompts : []);
          setVideoTemplatesTotal(Number(data.total || 0));
        })
        .catch(() => {
          if (active) setVideoTemplates([]);
        })
        .finally(() => {
          if (active) setVideoTemplatesLoading(false);
        });
    }, tplSearch ? 300 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [tplSearch, tplModel, tplSort, tplSeed]);

  const handleLoadMoreTemplates = async () => {
    if (videoTemplatesLoadingMore || videoTemplates.length >= videoTemplatesTotal) return;
    const nextPage = videoTemplatesPage + 1;
    setVideoTemplatesLoadingMore(true);
    try {
      const params = new URLSearchParams({
        sort: tplSort,
        page: String(nextPage),
        limit: '20',
      });
      if (tplSort === 'random') params.set('seed', tplSeed);
      if (tplModel !== 'all') params.set('model', tplModel);
      if (tplSearch.trim()) params.set('q', tplSearch.trim());

      const res = await fetch(`/api/video-templates?${params.toString()}`);
      const data = res.ok ? await res.json() : null;
      const rows = Array.isArray(data?.prompts) ? (data.prompts as VideoTemplateItem[]) : [];
      setVideoTemplates((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...rows.filter((r) => !seen.has(r.id))];
      });
      setVideoTemplatesPage(nextPage);
    } catch {
      notify('Không thể tải thêm mẫu video.', 'error');
    } finally {
      setVideoTemplatesLoadingMore(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const loadProfile = () => {
      void getUserProfile()
        .then((p) => {
          if (mounted && p) {
            setUserBalance(Number(p.vcoin_balance || 0));
            setUserId(p.id);
          }
        })
        .catch(() => {});
    };
    loadProfile();
    void loadJobs();
    const onStorageUpdated = () => void loadJobs(true);
    window.addEventListener('balance_updated', loadProfile);
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onStorageUpdated);
    window.addEventListener('storage_updated', onStorageUpdated);

    Promise.all([
      fetchTstModels(),
      fetchTstPricing(),
      getModelPricing(),
      getTstServerAvailabilityConfig(),
      getGenerationProviderConfig(),
      getGenerationDiscountConfig(),
    ])
      .then(([models, pricing, modelPrices, availability, provCfg, discCfg]) => {
        if (!mounted) return;
        const filteredModels: TstRuntimeModel[] = applyServerAvailabilityToRuntimeModels(models || [], availability);
        setRuntimeModels(filteredModels);
        setPricingEntries(sanitizePricingEntriesWithRuntimeModels(pricing || [], filteredModels));
        setOverrides(
          (modelPrices || []).map((mp: ModelPricing) => ({
            modelId: mp.model_id,
            optionId: mp.option_id,
            auditionPriceVcoin: Number((mp as any).audition_price_vcoin ?? (mp as any).price_vcoin ?? 0),
          }))
        );
        if (provCfg) setProviderConfig(provCfg);
        if (discCfg) setDiscountConfig(discCfg);
      })
      .catch(() => {});

    const onTerminal = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.asset_type === 'video') {
        const targetId = String(detail.id || detail.generation_id || '');
        const nextUrl = String(detail.image_url || detail.result_url || '');
        const nextStatus = detail.status === 'failed' ? 'failed' : 'completed';
        if (targetId) {
          setVideoJobs((prev) =>
            prev.map((j) =>
              j.id === targetId || j.jobId === targetId
                ? {
                    ...j,
                    status: nextStatus,
                    progress: nextStatus === 'completed' ? 100 : j.progress,
                    url: nextUrl || j.url,
                    error: detail.error_message || j.error,
                  }
                : j,
            ),
          );
          if (nextStatus === 'completed' && nextUrl) {
            void saveImageToLocalCache({
              id: targetId,
              jobId: targetId,
              url: nextUrl,
              prompt: String(detail.prompt || ''),
              timestamp: Date.now(),
              updatedAt: Date.now(),
              assetType: 'video',
              toolId: String(detail.tool_id || 'video_gen'),
              toolName: String(detail.tool_name || 'Video AI'),
              engine: String(detail.engine || 'Video AI'),
              status: 'completed',
              progress: 100,
            }).catch(() => {});
          }
        }
        void loadJobs(true);
      }
    };
    window.addEventListener('audition:generation-terminal', onTerminal);
    return () => {
      mounted = false;
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onStorageUpdated);
      window.removeEventListener('storage_updated', onStorageUpdated);
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, [loadJobs]);

  useEffect(() => {
    if (!discountConfig?.isActive) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [discountConfig?.isActive]);

  const costBreakdown = useMemo(() => {
    if (isMotion) {
      return getMotionCostBreakdown({
        modelId: motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: motionDurationSec,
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
  }, [duration, isMotion, motionDurationSec, motionModel, overrides, pricingEntries, resolution, serverUi, speedUi, videoModel]);

  const originalCost = costBreakdown.available ? costBreakdown.vcoin : isMotion ? Math.max(15, motionDurationSec * 5) : 15;
  const discountActive = Boolean(
    discountConfig &&
      discountConfig.isActive &&
      discountConfig.discountPercent > 0 &&
      (discountConfig.appliesTo === 'all' || discountConfig.appliesTo === 'video') &&
      Date.parse(discountConfig.startTime) <= nowMs &&
      Date.parse(discountConfig.endTime) > nowMs
  );
  const estimatedCost =
    discountActive && discountConfig
      ? Math.max(1, Math.floor((originalCost * (100 - discountConfig.discountPercent)) / 100))
      : originalCost;

  const liveVideoSpecs = useMemo(
    () => getVideoModelSpecs(pricingEntries, runtimeModels),
    [pricingEntries, runtimeModels]
  );

  useEffect(() => {
    if (liveVideoSpecs.length === 0) return;
    if (!liveVideoSpecs.some((s) => s.modelId === videoModel)) {
      setVideoModel(liveVideoSpecs[0].modelId);
    }
  }, [liveVideoSpecs, videoModel]);

  const activeVideoSpec = useMemo(
    () => liveVideoSpecs.find((s) => s.modelId === videoModel) || liveVideoSpecs[0] || null,
    [liveVideoSpecs, videoModel]
  );

  const availableResolutions = useMemo(() => {
    const compat = getVideoCompatibleResolutions({
      modelId: videoModel,
      duration: duration.toLowerCase(),
      speed: uiSpeedToTst(speedUi) || undefined,
      serverId: uiServerToTst(serverUi) || undefined,
      pricingEntries,
    });
    const base = compat.length > 0 ? compat : activeVideoSpec?.resolutions || ['480p', '720p', '1080p'];
    return base.map((r) => r.toUpperCase());
  }, [activeVideoSpec, duration, pricingEntries, serverUi, speedUi, videoModel]);

  const availableDurations = useMemo(() => {
    const compat = getVideoCompatibleDurations({
      modelId: videoModel,
      resolution: resolution.toLowerCase(),
      speed: uiSpeedToTst(speedUi) || undefined,
      serverId: uiServerToTst(serverUi) || undefined,
      pricingEntries,
    });
    const base = compat.length > 0 ? compat : activeVideoSpec?.durations || (videoModel === 'grok-i2v' ? ['6s', '10s'] : ['5s', '8s', '10s']);
    return base.map((d) => d.toUpperCase());
  }, [activeVideoSpec, pricingEntries, resolution, serverUi, speedUi, videoModel]);

  const availableAspectRatios = useMemo(() => {
    const ratios = activeVideoSpec?.aspectRatios?.filter((r) => r !== 'auto') || [];
    return ratios.length > 0 ? ratios : ['9:16', '16:9', '1:1'];
  }, [activeVideoSpec]);

  const availableServers = useMemo(() => {
    const compat = getVideoCompatibleServers({
      modelId: videoModel,
      resolution: resolution.toLowerCase(),
      duration: duration.toLowerCase(),
      speed: uiSpeedToTst(speedUi) || undefined,
      pricingEntries,
    });
    const base = compat.length > 0 ? compat : activeVideoSpec?.servers || ['vip2', 'vip1'];
    return base.map((s) => tstServerToUi(s));
  }, [activeVideoSpec, duration, pricingEntries, resolution, speedUi, videoModel]);

  const availableSpeeds = useMemo(() => {
    const compat = getVideoCompatibleSpeeds({
      modelId: videoModel,
      resolution: resolution.toLowerCase(),
      duration: duration.toLowerCase(),
      serverId: uiServerToTst(serverUi) || undefined,
      pricingEntries,
    });
    const base = compat.length > 0 ? compat : activeVideoSpec?.speeds || ['fast'];
    const mapped = base.map((sp) => (sp === 'slow' ? ('Tiết kiệm' as const) : ('Nhanh' as const)));
    return Array.from(new Set(mapped));
  }, [activeVideoSpec, duration, pricingEntries, resolution, serverUi, videoModel]);

  useEffect(() => {
    if (availableResolutions.length > 0 && !availableResolutions.includes(resolution)) {
      setResolution(availableResolutions[0]);
    }
  }, [availableResolutions, resolution]);

  useEffect(() => {
    if (availableDurations.length > 0 && !availableDurations.includes(duration)) {
      setDuration(availableDurations[0]);
    }
  }, [availableDurations, duration]);

  useEffect(() => {
    if (availableAspectRatios.length > 0 && !availableAspectRatios.includes(aspectRatio)) {
      setAspectRatio(availableAspectRatios[0]);
    }
  }, [availableAspectRatios, aspectRatio]);

  useEffect(() => {
    if (availableServers.length > 0 && !availableServers.includes(serverUi)) {
      setServerUi(availableServers[0]);
    }
  }, [availableServers, serverUi]);

  useEffect(() => {
    if (availableSpeeds.length > 0 && !availableSpeeds.includes(speedUi)) {
      setSpeedUi(availableSpeeds[0]);
    }
  }, [availableSpeeds, speedUi]);

  const liveVideoModelOptions = useMemo<Preview10ModelOption[]>(() => {
    const sourceList: Preview10ModelOption[] =
      liveVideoSpecs.length > 0
        ? liveVideoSpecs.map((spec) => {
            const lower = spec.modelId.toLowerCase();
            const provider = lower.includes('grok')
              ? 'grok'
              : lower.includes('seedance')
                ? 'bytedance'
                : lower.includes('veo')
                  ? 'google'
                  : 'kling';
            const providerLabel =
              provider === 'grok'
                ? 'Grok'
                : provider === 'bytedance'
                  ? 'Bytedance'
                  : provider === 'google'
                    ? 'Google'
                    : 'Kling';
            return {
              id: spec.modelId,
              name: spec.displayName || spec.modelId,
              provider,
              providerLabel,
              tag: lower.includes('grok') ? 'NHANH' : lower.includes('seedance') ? 'PRO' : 'HOT',
              costLabel: `Từ ${spec.minCredits} VC`,
              speedLabel: spec.speeds.includes('fast') ? 'Nhanh' : 'Ổn định',
              resolutions: spec.resolutions.map((r) => r.toUpperCase()),
              extraLabel: spec.durations.length > 0 ? spec.durations.join(', ') : undefined,
            };
          })
        : VIDEO_MODEL_OPTIONS;

    return sourceList.map((opt) => {
      const bd = getVideoCostBreakdown({
        modelId: opt.id,
        resolution: resolution.toLowerCase(),
        duration: duration.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        pricingEntries,
        pricingOverrides: overrides,
      });
      if (!bd.available) return opt;
      const discounted =
        discountActive && discountConfig
          ? Math.max(1, Math.floor((bd.vcoin * (100 - discountConfig.discountPercent)) / 100))
          : bd.vcoin;
      return {
        ...opt,
        costLabel: `${discounted} VC`,
        discountBadge: discountActive && discountConfig ? `-${discountConfig.discountPercent}%` : undefined,
      };
    });
  }, [discountActive, discountConfig, duration, liveVideoSpecs, overrides, pricingEntries, resolution, serverUi, speedUi]);

  const handleAiDirector = async () => {
    if (!keyframe) {
      notify('Vui lòng tải ảnh Keyframe trước khi nhờ Đạo diễn AI viết kịch bản.', 'warning');
      return;
    }
    setIsDirecting(true);
    try {
      const compressed = await compressDataImageForDirector(keyframe);
      const imageUrl = await uploadFileToR2(compressed, 'inputs/video-script-reference');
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
      notify('Vui lòng tải video chuyển động mẫu (3–30s) cho Motion Control.', 'warning');
      return;
    }
    if (isMotion && (motionDurationSec < 3 || motionDurationSec > 30)) {
      notify(`Video gốc dài ${motionDurationSec}s — chỉ hỗ trợ từ 3 đến 30 giây.`, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      let freshBalance = Number(userBalance ?? 0);
      if (freshBalance < estimatedCost) {
        const freshProfile = await getUserProfile({ force: true }).catch(() => null);
        freshBalance = Number(freshProfile?.vcoin_balance ?? freshBalance);
        setUserBalance(freshBalance);
      }

      if (freshBalance < estimatedCost) {
        notify(`Số dư (${freshBalance} VC) chưa đủ ${estimatedCost} VC.`, 'warning');
        onNavigateView?.('topup');
        return;
      }

      if (queueStats.myVideoProcessing >= queueLimits.user.videoProcessing) {
        notify(`Bạn đang có ${queueStats.myVideoProcessing}/${queueLimits.user.videoProcessing} video đang xử lý. Vui lòng chờ hoàn tất.`, 'warning');
        return;
      }
      if (queueStats.myQueued >= queueLimits.user.queued) {
        notify(`Hàng chờ của bạn đã đạt tối đa ${queueLimits.user.queued} job.`, 'warning');
        return;
      }

      setWorkspaceTab('results');
      setMobileSubTab('results');

      const stagedImg = await uploadFileToR2(keyframe, isMotion ? 'inputs/motion-control' : 'inputs/video-generate/keyframe');
      const stagedVid = isMotion && motionVideo
        ? await uploadFileToR2(motionVideo, 'inputs/motion-control')
        : null;

      if (!stagedImg || stagedImg.startsWith('data:') || (isMotion && (!stagedVid || stagedVid.startsWith('data:')))) {
        throw new Error('Không thể tải tệp lên Cloudflare R2. Vui lòng thử lại.');
      }

      const compiledPrompt = !isMotion ? compileVideoScriptForDuration(prompt, duration) : prompt;
      const lockedVideoPrompt = buildAuditionVideoLockedPrompt(
        compiledPrompt || (isMotion ? 'Character performs the reference dance smoothly' : 'Cinematic 3D character performance on stage'),
        { mode: isMotion ? 'motion' : 'video', hasReferenceImage: Boolean(stagedImg) },
      );
      const jobId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const queuePayload: VideoGenerateRecipePayload | MotionGenerateRecipePayload = isMotion
        ? {
            recipeType: 'motion_generate_recipe_v1',
            modelId: motionModel,
            prompt: lockedVideoPrompt,
            resolution: resolution.toLowerCase(),
            speed: uiSpeedToTst(speedUi),
            serverId: uiServerToTst(serverUi),
            backgroundSource: 'input_image',
            characterImage: stagedImg,
            motionVideoDataUrl: stagedVid!,
            motionVideoDurationSeconds: motionDurationSec,
          }
        : {
            recipeType: 'video_generate_recipe_v1',
            modelId: videoModel,
            prompt: lockedVideoPrompt,
            duration: duration.toLowerCase(),
            resolution: resolution.toLowerCase(),
            aspectRatio,
            speed: uiSpeedToTst(speedUi),
            serverId: uiServerToTst(serverUi),
            keyframeImage: stagedImg,
          };

      await enqueueServerJob({
        id: jobId,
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

      const optimisticJob: GeneratedImage = {
        id: jobId,
        url: '',
        prompt: compiledPrompt || 'AI Video Generation',
        timestamp: Date.now(),
        updatedAt: Date.now(),
        toolId: feature.id,
        toolName: feature.name.en,
        engine: isMotion ? motionModel : videoModel,
        assetType: 'video',
        status: 'queued',
        userId,
        queueKind: isMotion ? 'motion_generate' : 'video_generate',
      };
      window.dispatchEvent(new Event('balance_updated'));
      window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
      setWorkspaceTab('results');
      setMobileSubTab('results');
      notify(`Đã gửi job render Video AI (${estimatedCost} Vcoin)!`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi job tạo video.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  
  return {
    feature,
    onNavigateToFeature,
    onNavigateView,
    notify,
    rawQueueStats,
    queueStats,
    queueLimits,
    isMotion,
    keyframe,
    setKeyframe,
    motionVideo,
    setMotionVideo,
    motionDurationSec,
    setMotionDurationSec,
    prompt,
    setPrompt,
    videoModel,
    setVideoModel,
    motionModel,
    setMotionModel,
    resolution,
    setResolution,
    duration,
    setDuration,
    aspectRatio,
    setAspectRatio,
    speedUi,
    setSpeedUi,
    serverUi,
    setServerUi,
    settingsOpen,
    setSettingsOpen,
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    isDirecting,
    setIsDirecting,
    isSubmitting,
    setIsSubmitting,
    userBalance,
    setUserBalance,
    userId,
    setUserId,
    videoJobs,
    setVideoJobs,
    statusFilter,
    setStatusFilter,
    gridCols,
    setGridCols,
    selectMode,
    setSelectMode,
    selectedIds,
    setSelectedIds,
    detailJob,
    setDetailJob,
    videoTemplates,
    setVideoTemplates,
    videoTemplatesTotal,
    setVideoTemplatesTotal,
    videoTemplatesPage,
    setVideoTemplatesPage,
    videoTemplatesLoading,
    setVideoTemplatesLoading,
    videoTemplatesLoadingMore,
    setVideoTemplatesLoadingMore,
    tplSearch,
    setTplSearch,
    tplModel,
    setTplModel,
    tplSort,
    setTplSort,
    tplSeed,
    activeTemplateModal,
    setActiveTemplateModal,
    runtimeModels,
    setRuntimeModels,
    pricingEntries,
    setPricingEntries,
    overrides,
    setOverrides,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    nowMs,
    setNowMs,
    keyframeInputRef,
    motionVideoInputRef,
    promptInputRef,
    insertReferenceTag,
    loadJobs,
    handleLoadMoreTemplates,
    costBreakdown,
    originalCost,
    discountActive,
    estimatedCost,
    liveVideoSpecs,
    activeVideoSpec,
    availableResolutions,
    availableDurations,
    availableAspectRatios,
    availableServers,
    availableSpeeds,
    liveVideoModelOptions,
    handleAiDirector,
    handleRender,
  };
}

export type VideoStudioController = ReturnType<typeof useVideoStudioController>;
