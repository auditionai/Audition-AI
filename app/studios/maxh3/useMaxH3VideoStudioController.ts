import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
  getGenerationProviderConfig,
  getModelPricing,
  getUserProfile,
  type GenerationProviderConfig,
  type ModelPricing,
} from '../../../services/economyService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../../services/serverQueueService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../../services/storageService';
import {
  buildMaxH3PricingOptionId,
  getMaxH3ModelSpec,
  isLtxFastDurationAllowed,
  MAXH3_VIDEO_MODEL_SPECS,
  type MaxH3ModelSpec,
  type MaxH3VideoMode,
} from '../../../shared/maxh3Models';
import { buildAuditionVideoLockedPrompt } from '../../../shared/imagePromptDefaults';
import { getAllowedModelsForFeature } from '../../../shared/providerRouting';
import type { VideoGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { Preview10ModelSelector, type ModelProviderKey, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../../components/AssetPickerModal';
import {
  getLocalUploadHistory,
  LOCAL_UPLOAD_HISTORY_EVENT,
  saveLocalUploadHistoryItems,
} from '../../../services/localUploadHistoryService';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { Preview10Select } from '../../components/Select';
import { PromptMentionEditor, type PromptMentionItem } from '../../components/PromptMentionEditor';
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

export interface Preview10MaxH3VideoStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

export type ReferenceMediaItem = {
  id: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  name: string;
  uploading?: boolean;
  uploadProgress?: number;
};

export const ASPECT_RATIO_META: Record<string, { label: string; hint: string; box: string }> = {
  auto: { label: 'Theo ảnh', hint: 'Theo ảnh tải lên', box: 'w-3.5 h-3.5' },
  '16:9': { label: '16:9', hint: 'Khung ngang', box: 'w-4 h-2.5' },
  '9:16': { label: '9:16', hint: 'Khung dọc', box: 'w-2.5 h-4' },
  '1:1': { label: '1:1', hint: 'Khung vuông', box: 'w-3.5 h-3.5' },
  '4:3': { label: '4:3', hint: 'Khung 4:3', box: 'w-3.5 h-3' },
  '3:4': { label: '3:4', hint: 'Khung 3:4', box: 'w-3 h-3.5' },
  '21:9': { label: '21:9', hint: 'Siêu rộng', box: 'w-4 h-2' },
};

export const PROMPT_EXPANSION_LABELS: Record<'disabled' | 'balanced' | 'quality', string> = {
  disabled: 'Giữ nguyên',
  balanced: 'Cân bằng',
  quality: 'Kỹ lưỡng',
};

export const MODE_LABELS: Record<MaxH3VideoMode, string> = {
  text: 'Từ chữ',
  image: 'Từ ảnh',
  reference: 'Nhiều ảnh',
};

export function useMaxH3VideoStudioController({
  feature,
  onNavigateView,
}: Preview10MaxH3VideoStudioProps) {
const { notify } = useNotification();

  const [selectedModelId, setSelectedModelId] = useState<MaxH3ModelSpec['id']>('minimax-h3-max');
  const [mode, setMode] = useState<MaxH3VideoMode>('image');
  const [prompt, setPrompt] = useState('');
  const [startFrameUrl, setStartFrameUrl] = useState<string | null>(null);
  const [endFrameUrl, setEndFrameUrl] = useState<string | null>(null);
  const [showEndFrame, setShowEndFrame] = useState(false);
  const [referenceItems, setReferenceItems] = useState<ReferenceMediaItem[]>([]);
  const [duration, setDuration] = useState<number | 'auto'>(5);
  const [resolution, setResolution] = useState<string>('768P');
  const [fps, setFps] = useState<number>(25);
  const [aspectRatio, setAspectRatio] = useState<string>('16:9');
  const [promptExpansionMode, setPromptExpansionMode] = useState<'disabled' | 'balanced' | 'quality'>('disabled');

  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [userId, setUserId] = useState<string>('');
  const [userBalance, setUserBalance] = useState<number | null>(null);
  const [gridCols, setGridCols] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 6
  );
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | 'reference' | null>(null);
  const [uploadedHistoryAssets, setUploadedHistoryAssets] = useState<PickerAssetItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('maxh3_uploaded_assets_default');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x: any) => x && typeof x.url === 'string' && x.url.startsWith('http')) : [];
    } catch {
      return [];
    }
  });

  const [auditionPricing, setAuditionPricing] = useState<ModelPricing[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [liveModelMeta, setLiveModelMeta] = useState<Record<string, { available?: boolean; livePerVideoVnd?: number | null }>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [allJobs, setAllJobs] = useState<GeneratedImage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [detailJob, setDetailJob] = useState<GeneratedImage | null>(null);

  const [videoTemplates, setVideoTemplates] = useState<VideoTemplateItem[]>([]);
  const [videoTemplatesTotal, setVideoTemplatesTotal] = useState<number>(0);
  const [videoTemplatesLoading, setVideoTemplatesLoading] = useState(false);
  const [videoTemplatesLoadingMore, setVideoTemplatesLoadingMore] = useState(false);
  const [tplSearch, setTplSearch] = useState('');
  const [tplModel, setTplModel] = useState('all');
  const [tplSort, setTplSort] = useState<'random' | 'newest'>('random');
  const [tplSeed] = useState(() => String(Math.floor(Math.random() * 10000)));
  const [activeTemplateModal, setActiveTemplateModal] = useState<VideoTemplateItem | null>(null);

  const startInputRef = useRef<HTMLInputElement | null>(null);
  const endInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  const spec = useMemo(() => getMaxH3ModelSpec(selectedModelId), [selectedModelId]);

  useEffect(() => {
    let mounted = true;
    const loadMeta = async () => {
      try {
        const [profile, pricing, pCfg, dCfg, maxh3Res] = await Promise.all([
          getUserProfile().catch(() => null),
          getModelPricing().catch(() => []),
          getGenerationProviderConfig().catch(() => null),
          getGenerationDiscountConfig().catch(() => null),
          fetch('/api/maxh3-models').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!mounted) return;
        if (profile?.id) setUserId(profile.id);
        if (profile) setUserBalance(Number(profile.vcoin_balance || 0));
        setAuditionPricing(pricing);
        if (pCfg) setProviderConfig(pCfg);
        if (dCfg) setDiscountConfig(dCfg);
        if (Array.isArray(maxh3Res?.models)) {
          const map: Record<string, { available?: boolean; livePerVideoVnd?: number | null }> = {};
          for (const m of maxh3Res.models) {
            if (m?.id) map[String(m.id)] = { available: m.available !== false, livePerVideoVnd: m.livePerVideoVnd ?? null };
          }
          setLiveModelMeta(map);
        }
      } catch {
        // ignore transient metadata error
      }
    };
    void loadMeta();
    const syncBalance = () => {
      void getUserProfile({ force: true })
        .then((p) => {
          if (mounted && p) setUserBalance(Number(p.vcoin_balance || 0));
        })
        .catch(() => {});
    };
    window.addEventListener('balance_updated', syncBalance);
    return () => {
      mounted = false;
      window.removeEventListener('balance_updated', syncBalance);
    };
  }, []);

  const refreshJobs = useCallback(async (forceRefresh = false) => {
    try {
      const rows = await getAllImagesFromStorage({ forceRefresh });
      const fetched = rows || [];
      setAllJobs((prev) => {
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
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshJobs();
    const onQueueSubmitted = () => void refreshJobs(true);
    const onTerminal = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.asset_type === 'video') {
        const targetId = String(detail.id || detail.generation_id || '');
        const nextUrl = String(detail.image_url || detail.result_url || '');
        const nextStatus = detail.status === 'failed' ? 'failed' : 'completed';
        if (targetId) {
          setAllJobs((prev) =>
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
              toolId: String(detail.tool_id || 'video_maxh3_gen'),
              toolName: String(detail.tool_name || 'Video MaxH3'),
              engine: String(detail.engine || 'MiniMax H3 Max'),
              status: 'completed',
              progress: 100,
            }).catch(() => {});
          }
        }
        void refreshJobs(true);
      }
    };
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
    window.addEventListener('audition:generation-terminal', onTerminal);
    return () => {
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, [refreshJobs]);

  const hasActiveMaxH3Jobs = useMemo(
    () => allJobs.some((j) => j.assetType === 'video' && (j.status === 'queued' || j.status === 'processing')),
    [allJobs],
  );

  useEffect(() => {
    if (!hasActiveMaxH3Jobs) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      void refreshJobs();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasActiveMaxH3Jobs, refreshJobs]);

  useEffect(() => {
    const storageKey = `maxh3_uploaded_assets_${userId || 'default'}`;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter((x: any) => x && typeof x.url === 'string' && x.url.startsWith('http'));
        if (valid.length > 0) {
          setUploadedHistoryAssets((prev) => {
            const seen = new Set(prev.map((p) => p.url));
            return [...prev, ...valid.filter((v: PickerAssetItem) => !seen.has(v.url))].slice(0, 40);
          });
        }
      }
    } catch {
      // ignore storage read error
    }
    let active = true;
    const syncLocal = () => {
      void getLocalUploadHistory()
        .then((items) => {
          if (!active || items.length === 0) return;
          setUploadedHistoryAssets((prev) => {
            const seen = new Set(items.map((x) => x.url));
            return [
              ...items.map((it) => ({ id: it.id, url: it.url, label: it.label })),
              ...prev.filter((p) => !seen.has(p.url)),
            ].slice(0, 60);
          });
        })
        .catch(() => {});
    };
    syncLocal();
    window.addEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocal);
    return () => {
      active = false;
      window.removeEventListener(LOCAL_UPLOAD_HISTORY_EVENT, syncLocal);
    };
  }, [userId]);

  useEffect(() => {
    const persistable = uploadedHistoryAssets.filter((item) => item.url.startsWith('http')).slice(0, 40);
    try {
      const jsonStr = JSON.stringify(persistable);
      window.localStorage.setItem(`maxh3_uploaded_assets_${userId || 'default'}`, jsonStr);
      if (userId) {
        window.localStorage.setItem('maxh3_uploaded_assets_default', jsonStr);
      }
    } catch {
      // ignore quota error
    }
  }, [uploadedHistoryAssets, userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!discountConfig?.isActive) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [discountConfig?.isActive]);

  const [videoTemplatesPage, setVideoTemplatesPage] = useState(1);

  useEffect(() => {
    if (workspaceTab !== 'templates') return;
    let cancelled = false;
    setVideoTemplatesLoading(true);
    setVideoTemplatesPage(1);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        limit: '20',
        page: '1',
        sort: tplSort,
        ...(tplSort === 'random' ? { seed: tplSeed } : {}),
        ...(tplModel !== 'all' ? { model: tplModel } : {}),
        ...(tplSearch.trim() ? { q: tplSearch.trim() } : {}),
      });
      fetch(`/api/video-templates?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (cancelled || !data) return;
          setVideoTemplates(Array.isArray(data.prompts) ? data.prompts : []);
          setVideoTemplatesTotal(Number(data.total || 0));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setVideoTemplatesLoading(false);
        });
    }, tplSearch ? 300 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [workspaceTab, tplModel, tplSearch, tplSort, tplSeed]);

  const handleLoadMoreTemplates = async () => {
    if (videoTemplatesLoadingMore) return;
    const nextPage = videoTemplatesPage + 1;
    setVideoTemplatesLoadingMore(true);
    try {
      const params = new URLSearchParams({
        limit: '20',
        page: String(nextPage),
        sort: tplSort,
        ...(tplSort === 'random' ? { seed: tplSeed } : {}),
        ...(tplModel !== 'all' ? { model: tplModel } : {}),
        ...(tplSearch.trim() ? { q: tplSearch.trim() } : {}),
      });
      const res = await fetch(`/api/video-templates?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data?.prompts) ? data.prompts : [];
        setVideoTemplates((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...items.filter((r: VideoTemplateItem) => !seen.has(r.id))];
        });
        setVideoTemplatesPage(nextPage);
      }
    } finally {
      setVideoTemplatesLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!spec.modes.includes(mode)) {
      setMode(spec.modes.includes('image') ? 'image' : spec.modes[0]);
    }
    if (spec.resolutions.length > 0) {
      if (!spec.resolutions.includes(resolution)) {
        setResolution(spec.defaultResolution || spec.resolutions[0]);
      }
    } else {
      setResolution('');
    }
    if (spec.fpsOptions?.length) {
      if (!spec.fpsOptions.includes(fps)) {
        setFps(spec.defaultFps || spec.fpsOptions[0]);
      }
    }
    if (spec.durationType === 'slider') {
      const min = spec.durationMin ?? 1;
      const max = spec.durationMax ?? 15;
      if (typeof duration !== 'number' || duration < min || duration > max) {
        setDuration(spec.durationDefault);
      }
    } else if (spec.durationOptions?.length) {
      if (!spec.durationOptions.includes(duration)) {
        setDuration(spec.durationDefault);
      }
    }
    if (!spec.supportsEndFrame) {
      setEndFrameUrl(null);
    }
    if (spec.aspectRatios.length > 0) {
      if (!spec.aspectRatios.includes(aspectRatio)) {
        setAspectRatio(spec.defaultAspectRatio || spec.aspectRatios[0]);
      }
    } else if (aspectRatio) {
      setAspectRatio('');
    }
    if (spec.promptExpansionModes?.length) {
      if (!spec.promptExpansionModes.includes(promptExpansionMode)) {
        setPromptExpansionMode(spec.defaultPromptExpansionMode || spec.promptExpansionModes[0]);
      }
    }
  }, [spec]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (spec.id === 'ltx-2.5-fast' && !isLtxFastDurationAllowed(duration, resolution, fps)) {
      setDuration(10);
    }
  }, [spec.id, duration, resolution, fps]);

  const allowedModelIds = useMemo(
    () => getAllowedModelsForFeature(providerConfig, 'video_maxh3'),
    [providerConfig],
  );

  const visibleSpecs = useMemo(() => {
    const generalVideoSpecs = MAXH3_VIDEO_MODEL_SPECS.filter((m) => m.id !== 'minimax-h3-motion');
    const filtered = allowedModelIds
      ? generalVideoSpecs.filter((m) => allowedModelIds.includes(m.id))
      : generalVideoSpecs;
    return filtered.length > 0 ? filtered : generalVideoSpecs;
  }, [allowedModelIds]);

  useEffect(() => {
    if (!visibleSpecs.some((m) => m.id === selectedModelId) && visibleSpecs[0]) {
      setSelectedModelId(visibleSpecs[0].id);
    }
  }, [selectedModelId, visibleSpecs]);

  const getCostForModel = useCallback(
    (modelId: string, res?: string) => {
      const mSpec = getMaxH3ModelSpec(modelId);
      const optId = buildMaxH3PricingOptionId({ modelId, resolution: res }).toLowerCase();
      const norm = (v?: string) => String(v || '').trim().toLowerCase();
      const row =
        auditionPricing.find((p) => norm(p.model_id) === norm(modelId) && norm(p.option_id) === optId) ||
        auditionPricing.find(
          (p) => norm(p.model_id) === norm(modelId) && (norm(p.option_id) === 'maxh3-default' || norm(p.option_id) === 'default'),
        );
      return row && Number(row.audition_price_vcoin) > 0
        ? Math.ceil(Number(row.audition_price_vcoin))
        : mSpec.defaultVcoinPerVideo;
    },
    [auditionPricing],
  );

  const modelOptions: Preview10ModelOption[] = useMemo(
    () =>
      visibleSpecs.map((m) => {
        const meta = liveModelMeta[m.id];
        return {
          id: m.id,
          name: m.name,
          provider: m.providerLabel.toLowerCase() as ModelProviderKey,
          providerLabel: m.providerLabel,
          tag: meta?.available === false ? 'SẮP MỞ' : m.tag,
          costLabel: `${getCostForModel(m.id, m.defaultResolution)} VC`,
          speedLabel: m.etaLabel,
          resolutions: m.resolutions,
          extraLabel:
            m.durationType === 'slider'
              ? `${m.durationMin}–${m.durationMax}s`
              : `${m.durationOptions?.[0] || 6}–${m.durationOptions?.filter((d) => typeof d === 'number').slice(-1)[0] || 10}s`,
        };
      }),
    [getCostForModel, liveModelMeta, visibleSpecs],
  );

  const originalCost = useMemo(
    () => getCostForModel(selectedModelId, resolution),
    [getCostForModel, resolution, selectedModelId],
  );

  const discountActive = useMemo(() => {
    if (!discountConfig?.isActive || discountConfig.discountPercent <= 0) return false;
    const applies = discountConfig.appliesTo === 'all' || discountConfig.appliesTo === 'video';
    const activeTime =
      Date.parse(discountConfig.startTime || '') <= nowMs &&
      Date.parse(discountConfig.endTime || '') > nowMs;
    return applies && activeTime;
  }, [discountConfig, nowMs]);

  const estimatedCost = useMemo(() => {
    if (discountActive && discountConfig) {
      return Math.max(1, Math.floor((originalCost * (100 - discountConfig.discountPercent)) / 100));
    }
    return originalCost;
  }, [discountActive, discountConfig, originalCost]);

  const sessionOutputAssets = useMemo<PickerAssetItem[]>(() => {
    const seen = new Set<string>();
    const items: PickerAssetItem[] = [];
    for (const j of allJobs) {
      if (j.assetType === 'image' && j.url && (j.status === 'completed' || !j.status) && !seen.has(j.url)) {
        seen.add(j.url);
        items.push({ id: j.id, url: j.url, label: j.prompt || 'Ảnh AI' });
      }
    }
    return items.slice(0, 60);
  }, [allJobs]);

  const sessionHistoryAssets = useMemo<PickerAssetItem[]>(() => {
    const seen = new Set<string>();
    const merged: PickerAssetItem[] = [];
    for (const item of [...uploadedHistoryAssets, ...sessionOutputAssets]) {
      if (item.url && !seen.has(item.url)) {
        seen.add(item.url);
        merged.push(item);
      }
    }
    return merged;
  }, [sessionOutputAssets, uploadedHistoryAssets]);

  const ensureR2Url = useCallback(async (url: string, folder = 'inputs/maxh3') => {
    const trimmed = String(url || '').trim();
    if (!trimmed.startsWith('data:')) return trimmed;
    const res = await fetch(trimmed);
    const blob = await res.blob();
    const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const file = new File([blob], `upload-${Date.now()}.${ext}`, { type: blob.type || 'image/png' });
    return uploadFileToR2(file, folder);
  }, []);

  const videoJobs = useMemo(
    () =>
      allJobs.filter((j) => {
        if (j.assetType !== 'video') return false;
        const isMotionJob =
          j.toolId === 'motion_control_gen' ||
          j.queueKind === 'motion_generate' ||
          String(j.toolName || '').toLowerCase().includes('motion') ||
          String(j.engine || '').toLowerCase().includes('motion') ||
          String(j.id || '').startsWith('mc-');
        if (isMotionJob) return false;
        return (
          j.toolId === 'video_maxh3_gen' ||
          MAXH3_VIDEO_MODEL_SPECS.some((m) => String(j.engine || '').toLowerCase().includes(m.name.toLowerCase()))
        );
      }),
    [allJobs],
  );

  const handleUploadSingleFrame = async (file: File, target: 'start' | 'end') => {
    if (file.size > 25 * 1024 * 1024) {
      notify('Ảnh vượt quá giới hạn 25 MB.', 'warning');
      return;
    }
    setUploadingMedia(true);
    try {
      const url = await uploadFileToR2(file, 'inputs/maxh3');
      const frameLabel = file.name || (target === 'start' ? 'Ảnh bắt đầu' : 'Ảnh kết thúc');
      void saveLocalUploadHistoryItems([{ url, label: frameLabel }]);
      setUploadedHistoryAssets((prev) => {
        const nextItem: PickerAssetItem = {
          id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url,
          label: frameLabel,
        };
        return [nextItem, ...prev.filter((p) => p.url !== url)].slice(0, 40);
      });
      if (target === 'start') setStartFrameUrl(url);
      else setEndFrameUrl(url);
      notify(target === 'start' ? 'Đã tải ảnh bắt đầu.' : 'Đã tải ảnh kết thúc.', 'success');
    } catch (err: any) {
      notify(`Lỗi tải ảnh lên: ${err?.message || err}`, 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleUploadReferenceFiles = async (files: FileList) => {
    const incoming = Array.from(files);
    if (referenceItems.length + incoming.length > spec.maxReferenceFiles) {
      notify(`Tối đa ${spec.maxReferenceFiles} tệp mẫu cho MiniMax H3 Max.`, 'warning');
      return;
    }

    let imgCount = referenceItems.filter((i) => i.kind === 'image').length;
    let vidCount = referenceItems.filter((i) => i.kind === 'video').length;
    let audCount = referenceItems.filter((i) => i.kind === 'audio').length;

    setUploadingMedia(true);
    try {
      let uploadedCount = 0;
      for (const file of incoming) {
        const mime = String(file.type || '').toLowerCase();
        const ext = String(file.name.split('.').pop() || '').toLowerCase();
        const kind: 'image' | 'video' | 'audio' =
          mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv'].includes(ext)
            ? 'video'
            : mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'aac', 'ogg'].includes(ext)
              ? 'audio'
              : 'image';

        const fallbackMime =
          kind === 'video'
            ? ext === 'mov'
              ? 'video/quicktime'
              : ext === 'webm'
                ? 'video/webm'
                : 'video/mp4'
            : kind === 'audio'
              ? ext === 'wav'
                ? 'audio/wav'
                : ext === 'm4a'
                  ? 'audio/mp4'
                  : ext === 'aac'
                    ? 'audio/aac'
                    : ext === 'ogg'
                      ? 'audio/ogg'
                      : 'audio/mpeg'
              : 'image/png';
        const uploadTarget = file.type ? file : new File([file], file.name, { type: fallbackMime });

        if (kind === 'image') {
          if (imgCount >= spec.maxReferenceImages) {
            notify(`Tối đa ${spec.maxReferenceImages} ảnh mẫu.`, 'warning');
            continue;
          }
          if (file.size > 25 * 1024 * 1024) {
            notify(`${file.name} vượt quá 25 MB.`, 'warning');
            continue;
          }
          imgCount += 1;
        } else if (kind === 'video') {
          if (vidCount >= spec.maxReferenceVideos) {
            notify(`Tối đa ${spec.maxReferenceVideos} video mẫu.`, 'warning');
            continue;
          }
          if (file.size > 100 * 1024 * 1024) {
            notify(`${file.name} vượt quá 100 MB.`, 'warning');
            continue;
          }
          vidCount += 1;
        } else {
          if (audCount >= spec.maxReferenceAudios) {
            notify(`Tối đa ${spec.maxReferenceAudios} tệp âm thanh mẫu.`, 'warning');
            continue;
          }
          if (file.size > 50 * 1024 * 1024) {
            notify(`${file.name} vượt quá 50 MB.`, 'warning');
            continue;
          }
          audCount += 1;
        }

        const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const previewUrl = URL.createObjectURL(file);
        setReferenceItems((prev) => [
          ...prev,
          { id: tempId, kind, url: previewUrl, name: file.name, uploading: true, uploadProgress: 3 },
        ]);

        try {
          const url = await uploadFileToR2(uploadTarget, 'inputs/maxh3-ref', (pct) => {
            setReferenceItems((prev) =>
              prev.map((item) => (item.id === tempId ? { ...item, uploadProgress: pct } : item)),
            );
          });
          setReferenceItems((prev) =>
            prev.map((item) =>
              item.id === tempId ? { ...item, url, uploading: false, uploadProgress: 100 } : item,
            ),
          );
          window.setTimeout(() => URL.revokeObjectURL(previewUrl), 1500);
          if (kind === 'image') {
            void saveLocalUploadHistoryItems([{ url, label: file.name || 'Ảnh mẫu' }]);
            setUploadedHistoryAssets((prev) => {
              const nextItem: PickerAssetItem = {
                id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                url,
                label: file.name || 'Ảnh mẫu',
              };
              return [nextItem, ...prev.filter((p) => p.url !== url)].slice(0, 40);
            });
          }
          uploadedCount += 1;
        } catch (fileErr) {
          setReferenceItems((prev) => prev.filter((item) => item.id !== tempId));
          URL.revokeObjectURL(previewUrl);
          throw fileErr;
        }
      }
      if (uploadedCount > 0) {
        notify(`Đã tải lên ${uploadedCount} tệp mẫu.`, 'success');
      }
    } catch (err: any) {
      notify(`Lỗi tải tệp mẫu: ${err?.message || err}`, 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const referenceLabels = useMemo(() => {
    let i = 0;
    let v = 0;
    let a = 0;
    return referenceItems.map((item) => {
      if (item.kind === 'image') return `Image ${++i}`;
      if (item.kind === 'video') return `Video ${++v}`;
      return `Audio ${++a}`;
    });
  }, [referenceItems]);

  const promptMentions = useMemo<PromptMentionItem[]>(() => {
    if (mode === 'image') {
      return startFrameUrl
        ? [
            {
              token: '@image1',
              label: 'Image 1',
              kind: 'image',
              url: startFrameUrl,
              fileName: 'Ảnh bắt đầu',
            },
          ]
        : [];
    }
    if (mode === 'reference') {
      let i = 0;
      let v = 0;
      let a = 0;
      return referenceItems.map((item) => {
        if (item.kind === 'image') {
          i += 1;
          return { token: `@image${i}`, label: `Image ${i}`, kind: 'image', url: item.url, fileName: item.name };
        }
        if (item.kind === 'video') {
          v += 1;
          return { token: `@video${v}`, label: `Video ${v}`, kind: 'video', url: item.url, fileName: item.name };
        }
        a += 1;
        return { token: `@audio${a}`, label: `Audio ${a}`, kind: 'audio', url: item.url, fileName: item.name };
      });
    }
    return [];
  }, [mode, referenceItems, startFrameUrl]);

  const handleRender = async () => {
    if (isSubmitting || uploadingMedia) return;
    if (liveModelMeta[selectedModelId]?.available === false) {
      notify(`Model ${spec.name} hiện đang ở trạng thái Sắp mở bán.`, 'warning');
      return;
    }
    if (!prompt.trim()) {
      notify('Vui lòng nhập mô tả video.', 'warning');
      return;
    }
    if (mode === 'image' && !startFrameUrl) {
      notify('Vui lòng tải ảnh bắt đầu cho chế độ Từ 1 ảnh.', 'warning');
      return;
    }
    if (mode === 'reference' && referenceItems.length === 0) {
      notify('Vui lòng tải ít nhất 1 tệp mẫu cho chế độ Nhiều ảnh.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const refImages = referenceItems.filter((r) => r.kind === 'image').map((r) => r.url);
      const refVideos = referenceItems.filter((r) => r.kind === 'video').map((r) => r.url);
      const refAudios = referenceItems.filter((r) => r.kind === 'audio').map((r) => r.url);

      const normalizedPrompt = prompt
        .trim()
        .replace(/@image(\d+)\b/gi, 'Image $1')
        .replace(/@video(\d+)\b/gi, 'Video $1')
        .replace(/@audio(\d+)\b/gi, 'Audio $1')
        .slice(0, spec.promptMaxChars);
      const hasRefImage =
        (mode === 'image' && Boolean(startFrameUrl)) ||
        (mode === 'reference' && refImages.length > 0);
      const lockedMaxH3Prompt = buildAuditionVideoLockedPrompt(normalizedPrompt, {
        mode: 'video',
        hasReferenceImage: hasRefImage,
        maxChars: spec.promptMaxChars,
      });

      const recipePayload: VideoGenerateRecipePayload = {
        recipeType: 'video_generate_recipe_v1',
        provider: 'maxh3',
        mode,
        modelId: selectedModelId,
        prompt: lockedMaxH3Prompt,
        duration: String(duration),
        ...(resolution ? { resolution } : {}),
        ...(spec.fpsOptions?.length ? { fps } : {}),
        ...(spec.promptExpansionModes?.length ? { promptExpansionMode } : {}),
        ...(showAspectRatio && aspectRatio && aspectRatio !== 'auto' ? { aspectRatio } : {}),
        pricingOptionId: buildMaxH3PricingOptionId({ modelId: selectedModelId, resolution }),
        ...(mode === 'image' && startFrameUrl ? { keyframeImage: startFrameUrl } : {}),
        ...(mode === 'image' && spec.supportsEndFrame && endFrameUrl ? { endFrameImage: endFrameUrl } : {}),
        ...(mode === 'reference' && refImages.length ? { referenceImageUrls: refImages } : {}),
        ...(mode === 'reference' && refVideos.length ? { referenceVideoUrls: refVideos } : {}),
        ...(mode === 'reference' && refAudios.length ? { referenceAudioUrls: refAudios } : {}),
      };

      const jobId = crypto.randomUUID();
      const enqueueRes = await enqueueServerJob({
        id: jobId,
        engine: spec.name,
        queueKind: 'video_generate',
        assetType: 'video',
        toolId: 'video_maxh3_gen',
        toolName: `Tạo Video AI · ${spec.name}`,
        prompt: normalizedPrompt,
        queuePayload: {
          ...recipePayload,
          ...(mode === 'reference' && refImages.length ? { reference_image_urls: refImages } : {}),
          ...(mode === 'reference' && refVideos.length ? { reference_video_urls: refVideos } : {}),
          ...(mode === 'reference' && refAudios.length ? { reference_audio_urls: refAudios } : {}),
          ...(spec.promptExpansionModes?.length ? { prompt_expansion_mode: promptExpansionMode } : {}),
          __recipePayload: recipePayload,
        },
        costVcoin: estimatedCost,
      });

      const resolvedJobId = String(enqueueRes?.job?.id || jobId);
      const optimisticJob: GeneratedImage = {
        id: resolvedJobId,
        url: '',
        prompt: prompt.trim(),
        timestamp: Date.now(),
        updatedAt: Date.now(),
        toolId: 'video_maxh3_gen',
        toolName: `Tạo Video AI · ${spec.name}`,
        engine: spec.name,
        assetType: 'video',
        status: 'queued',
        queueKind: 'video_generate',
      };
      await saveImageToLocalCache(optimisticJob).catch(() => {});
      window.dispatchEvent(new Event('balance_updated'));
      setWorkspaceTab('results');
      setMobileSubTab('results');
      notify(`Đã đưa video ${spec.name} vào hàng đợi.`, 'success');
      void refreshJobs();
    } catch (err: any) {
      notify(err?.message || 'Không thể tạo video.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showAspectRatio =
    spec.aspectRatios.length > 0 &&
    (spec.aspectRatioModes ? spec.aspectRatioModes.includes(mode) : !spec.aspectRatioOnlyInTextMode || mode === 'text');

  
  return {
    feature,
    onNavigateView,
    notify,
    selectedModelId,
    setSelectedModelId,
    mode,
    setMode,
    prompt,
    setPrompt,
    startFrameUrl,
    setStartFrameUrl,
    endFrameUrl,
    setEndFrameUrl,
    showEndFrame,
    setShowEndFrame,
    referenceItems,
    setReferenceItems,
    duration,
    setDuration,
    resolution,
    setResolution,
    fps,
    setFps,
    aspectRatio,
    setAspectRatio,
    promptExpansionMode,
    setPromptExpansionMode,
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    isSubmitting,
    setIsSubmitting,
    uploadingMedia,
    setUploadingMedia,
    userId,
    setUserId,
    userBalance,
    setUserBalance,
    gridCols,
    setGridCols,
    isCompactViewport,
    setIsCompactViewport,
    selectMode,
    setSelectMode,
    selectedIds,
    setSelectedIds,
    pickerTarget,
    setPickerTarget,
    uploadedHistoryAssets,
    setUploadedHistoryAssets,
    auditionPricing,
    setAuditionPricing,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    liveModelMeta,
    setLiveModelMeta,
    nowMs,
    setNowMs,
    allJobs,
    setAllJobs,
    statusFilter,
    setStatusFilter,
    detailJob,
    setDetailJob,
    videoTemplates,
    setVideoTemplates,
    videoTemplatesTotal,
    setVideoTemplatesTotal,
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
    startInputRef,
    endInputRef,
    refInputRef,
    spec,
    refreshJobs,
    hasActiveMaxH3Jobs,
    videoTemplatesPage,
    setVideoTemplatesPage,
    handleLoadMoreTemplates,
    allowedModelIds,
    visibleSpecs,
    getCostForModel,
    modelOptions,
    originalCost,
    discountActive,
    estimatedCost,
    sessionOutputAssets,
    sessionHistoryAssets,
    ensureR2Url,
    videoJobs,
    handleUploadSingleFrame,
    handleUploadReferenceFiles,
    referenceLabels,
    promptMentions,
    handleRender,
    showAspectRatio,
  };
}

export type MaxH3VideoStudioController = ReturnType<typeof useMaxH3VideoStudioController>;
