import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNotification } from '../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
  getGenerationProviderConfig,
  getModelPricing,
  getUserProfile,
  type GenerationProviderConfig,
  type ModelPricing,
} from '../../services/economyService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../services/serverQueueService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../services/storageService';
import {
  buildMaxH3PricingOptionId,
  getMaxH3ModelSpec,
  isLtxFastDurationAllowed,
  MAXH3_VIDEO_MODEL_SPECS,
  type MaxH3ModelSpec,
  type MaxH3VideoMode,
} from '../../shared/maxh3Models';
import { getAllowedModelsForFeature } from '../../shared/providerRouting';
import type { VideoGenerateRecipePayload } from '../../shared/queueRecipes';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { Preview10ModelSelector, type ModelProviderKey, type Preview10ModelOption } from '../components/ModelSelector';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../components/AssetPickerModal';
import { Preview10ResultDetailModal } from '../components/ResultDetailModal';
import { Preview10Select } from '../components/Select';
import { PromptMentionEditor, type PromptMentionItem } from '../components/PromptMentionEditor';
import {
  Preview10VideoTemplateModal,
  type VideoTemplateItem,
} from '../components/VideoTemplateModal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../components/StudioWidgets';

interface Preview10MaxH3VideoStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

type ReferenceMediaItem = {
  id: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  name: string;
};

const ASPECT_RATIO_META: Record<string, { label: string; hint: string; box: string }> = {
  auto: { label: 'Theo ảnh', hint: 'Theo ảnh tải lên', box: 'w-3.5 h-3.5' },
  '16:9': { label: '16:9', hint: 'Khung ngang', box: 'w-4 h-2.5' },
  '9:16': { label: '9:16', hint: 'Khung dọc', box: 'w-2.5 h-4' },
  '1:1': { label: '1:1', hint: 'Khung vuông', box: 'w-3.5 h-3.5' },
  '4:3': { label: '4:3', hint: 'Khung 4:3', box: 'w-3.5 h-3' },
  '3:4': { label: '3:4', hint: 'Khung 3:4', box: 'w-3 h-3.5' },
  '21:9': { label: '21:9', hint: 'Siêu rộng', box: 'w-4 h-2' },
};

const PROMPT_EXPANSION_LABELS: Record<'disabled' | 'balanced' | 'quality', string> = {
  disabled: 'Giữ nguyên',
  balanced: 'Cân bằng',
  quality: 'Kỹ lưỡng',
};

const MODE_LABELS: Record<MaxH3VideoMode, string> = {
  text: 'Từ chữ',
  image: 'Từ ảnh',
  reference: 'Nhiều ảnh',
};

export const Preview10MaxH3VideoStudio: React.FC<Preview10MaxH3VideoStudioProps> = ({
  feature,
}) => {
  const { notify } = useNotification();

  const [selectedModelId, setSelectedModelId] = useState<MaxH3ModelSpec['id']>('minimax-h3-max');
  const [mode, setMode] = useState<MaxH3VideoMode>('image');
  const [prompt, setPrompt] = useState('');
  const [startFrameUrl, setStartFrameUrl] = useState<string | null>(null);
  const [endFrameUrl, setEndFrameUrl] = useState<string | null>(null);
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
    return () => {
      mounted = false;
    };
  }, []);

  const refreshJobs = useCallback(async () => {
    try {
      const rows = await getAllImagesFromStorage();
      setAllJobs(rows);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshJobs();
    const onQueueSubmitted = () => void refreshJobs();
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
    return () => {
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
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
    const filtered = allowedModelIds
      ? MAXH3_VIDEO_MODEL_SPECS.filter((m) => allowedModelIds.includes(m.id))
      : MAXH3_VIDEO_MODEL_SPECS;
    return filtered.length > 0 ? filtered : MAXH3_VIDEO_MODEL_SPECS;
  }, [allowedModelIds]);

  useEffect(() => {
    if (!visibleSpecs.some((m) => m.id === selectedModelId) && visibleSpecs[0]) {
      setSelectedModelId(visibleSpecs[0].id);
    }
  }, [selectedModelId, visibleSpecs]);

  const getCostForModel = useCallback(
    (modelId: string, res?: string) => {
      const mSpec = getMaxH3ModelSpec(modelId);
      const optId = buildMaxH3PricingOptionId({ modelId, resolution: res });
      const row =
        auditionPricing.find((p) => p.model_id === modelId && p.option_id === optId) ||
        auditionPricing.find((p) => p.model_id === modelId && (p.option_id === 'maxh3-default' || p.option_id === 'default'));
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
      allJobs.filter(
        (j) =>
          j.assetType === 'video' &&
          (j.toolId === 'video_maxh3_gen' ||
            MAXH3_VIDEO_MODEL_SPECS.some((m) => String(j.engine || '').toLowerCase().includes(m.name.toLowerCase()))),
      ),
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
      setUploadedHistoryAssets((prev) => {
        const nextItem: PickerAssetItem = {
          id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url,
          label: file.name || (target === 'start' ? 'Ảnh bắt đầu' : 'Ảnh kết thúc'),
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
      const added: ReferenceMediaItem[] = [];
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

        const url = await uploadFileToR2(uploadTarget, 'inputs/maxh3-ref');
        if (kind === 'image') {
          setUploadedHistoryAssets((prev) => {
            const nextItem: PickerAssetItem = {
              id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              url,
              label: file.name || 'Ảnh mẫu',
            };
            return [nextItem, ...prev.filter((p) => p.url !== url)].slice(0, 40);
          });
        }
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind,
          url,
          name: file.name,
        });
      }
      if (added.length > 0) {
        setReferenceItems((prev) => [...prev, ...added]);
        notify(`Đã tải lên ${added.length} tệp mẫu.`, 'success');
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

      const recipePayload: VideoGenerateRecipePayload = {
        recipeType: 'video_generate_recipe_v1',
        provider: 'maxh3',
        mode,
        modelId: selectedModelId,
        prompt: prompt.trim().slice(0, spec.promptMaxChars),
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
        prompt: prompt.trim(),
        queuePayload: {
          ...recipePayload,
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

  return (
    <div className="w-full h-full">
      <input
        ref={startInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadSingleFrame(f, 'start');
          e.target.value = '';
        }}
      />
      <input
        ref={endInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadSingleFrame(f, 'end');
          e.target.value = '';
        }}
      />
      <input
        ref={refInputRef}
        type="file"
        accept="video/*,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleUploadReferenceFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* ==================== MOBILE SUB-TAB BAR ==================== */}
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

      <div className="tst-studio-layout">
        {/* ==================== LEFT CONFIGURATION PANEL (exact 1:1 with VideoStudio) ==================== */}
        <aside
          className={`tst-config-aside ${
            mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
          } flex-col justify-between relative bg-[#f3f6f9] border-r border-[#cfd9e2] transition-all duration-200 ${
            panelCollapsed ? 'is-collapsed' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setPanelCollapsed((p) => !p)}
            title="Thu gọn bảng cấu hình"
            className="hidden lg:flex absolute -right-[11px] top-1/2 -translate-y-1/2 z-20 w-5 h-14 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] items-center justify-center text-xs font-bold text-[#4e687b] hover:text-[#263043]"
          >
            «
          </button>

          <div className="p-4 lg:p-6 flex flex-col gap-4 overflow-y-auto flex-1 relative">
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[74px] bottom-0 w-px bg-[#b8c6d2]" />

            {/* Mode Switcher + Reset */}
            <div className={`flex items-center gap-2 shrink-0 ${spec.modes.length > 1 ? 'justify-between' : 'justify-end'}`}>
              {spec.modes.length > 1 && (
                <div className="flex-1 grid grid-cols-2 p-0.5 gap-1 rounded-full bg-[#dce4ec]">
                  {spec.modes.map((m) => {
                    const active = mode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`py-[3px] px-1.5 rounded-full text-[12px] font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          active ? 'tst-selected-soft' : 'text-[#4e687b] hover:text-[#263043]'
                        }`}
                      >
                        {active && <span className="tst-active-dot" />}
                        <span>{MODE_LABELS[m]}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setPrompt('');
                  setStartFrameUrl(null);
                  setEndFrameUrl(null);
                  setReferenceItems([]);
                }}
                className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>↺</span>
                <span>Đặt lại</span>
              </button>
            </div>

            {/* Numbered Timeline Steps */}
            <div className="flex flex-col gap-3.5">
              {/* Step 1: Mô tả video */}
              <div className="relative flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      1
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Mô tả video</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceTab('templates');
                        setMobileSubTab('results');
                      }}
                      className="lg:hidden px-2.5 py-1 rounded-full bg-[var(--pv-accent-soft)] border border-[#0ea5ad]/40 text-[#076f77] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <PvIcon name="sparkles" previewId="preview10" size={12} />
                      <span>Chọn video mẫu</span>
                    </button>
                    <span className="text-[11px] pv-mono text-[#8a98a9]">
                      {prompt.length.toLocaleString('vi-VN')} / {spec.promptMaxChars.toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
                <PromptMentionEditor
                  value={prompt}
                  onChange={setPrompt}
                  mentions={promptMentions}
                  maxLength={spec.promptMaxChars}
                  placeholder="Cận cảnh ly cà phê sữa đá trên bàn gỗ, ánh nắng sớm xiên qua cửa sổ, máy quay tiến chậm..."
                />
              </div>

              {/* Step 2: Khung hình / Tệp mẫu (theo mode của từng model MaxH3) */}
              {mode !== 'text' && (
                <div className="relative space-y-2 shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                        2
                      </span>
                      <span className="text-sm font-medium text-[#4e687b]">
                        {mode === 'reference' ? `Tệp mẫu (${referenceItems.length}/${spec.maxReferenceFiles})` : 'Khung hình bắt đầu'}
                      </span>
                    </div>
                    <span className="text-xs text-[#8a98a9]">Bắt buộc</span>
                  </div>

                  {mode === 'image' ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={uploadingMedia}
                        onClick={() => setPickerTarget('start')}
                        className="w-full min-h-[68px] px-4 py-2 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          {startFrameUrl ? (
                            <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-[#cfd9e2] shrink-0">
                              <img src={startFrameUrl} alt="Ảnh bắt đầu" className="w-full h-full object-cover" />
                              <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/75 text-[#22d3ee] text-[8px] font-extrabold pv-mono">
                                @image1
                              </span>
                            </div>
                          ) : (
                            <span className="w-10 h-10 rounded-full bg-[#f1f5f9] flex items-center justify-center text-[#4e687b]">
                              <PvIcon name="image" previewId="preview10" size={18} />
                            </span>
                          )}
                          <div className="text-left">
                            <div className="text-[13px] font-medium text-[#263043]">
                              {uploadingMedia ? 'Đang tải lên...' : startFrameUrl ? '✓ Đã chọn Ảnh bắt đầu' : 'Tải ảnh bắt đầu của video'}
                            </div>
                            <div className="text-[11px] text-[#8a98a9]">JPG, PNG, WEBP · tối đa 25 MB</div>
                          </div>
                        </div>
                        <span className="text-xl font-light text-[#4e687b]">+</span>
                      </button>

                      {spec.supportsEndFrame && (
                        <button
                          type="button"
                          disabled={uploadingMedia}
                          onClick={() => setPickerTarget('end')}
                          className="w-full min-h-[60px] px-4 py-2 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#cfd9e2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            {endFrameUrl ? (
                              <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-[#cfd9e2] shrink-0">
                                <img src={endFrameUrl} alt="Ảnh kết thúc" className="w-full h-full object-cover" />
                              </div>
                            ) : (
                              <span className="w-9 h-9 rounded-full bg-[#f1f5f9] flex items-center justify-center text-[#4e687b]">
                                <PvIcon name="image" previewId="preview10" size={16} />
                              </span>
                            )}
                            <div className="text-left">
                              <div className="text-[12.5px] font-medium text-[#263043]">
                                {endFrameUrl ? '✓ Đã chọn Ảnh kết thúc' : 'Ảnh kết thúc (không bắt buộc)'}
                              </div>
                              <div className="text-[11px] text-[#8a98a9]">Video sẽ kết thúc ở khung hình này</div>
                            </div>
                          </div>
                          {endFrameUrl ? (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEndFrameUrl(null);
                              }}
                              className="text-xs font-bold text-[#dc2626] px-2"
                            >
                              Xóa
                            </span>
                          ) : (
                            <span className="text-xl font-light text-[#4e687b]">+</span>
                          )}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={uploadingMedia || referenceItems.length >= spec.maxReferenceFiles}
                        onClick={() => setPickerTarget('reference')}
                        className="w-full min-h-[66px] px-4 py-2 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="text-left">
                          <div className="text-[13px] font-medium text-[#263043]">
                            {uploadingMedia ? 'Đang tải tệp mẫu...' : '+ Chọn / Tải ảnh mẫu'}
                          </div>
                          <div className="text-[11px] text-[#8a98a9]">
                            Tối đa 9 ảnh từ máy hoặc kho lịch sử (gọi Image 1, Image 2...)
                          </div>
                        </div>
                        <span className="text-xl font-light text-[#4e687b]">+</span>
                      </button>

                      <button
                        type="button"
                        disabled={uploadingMedia || referenceItems.length >= spec.maxReferenceFiles}
                        onClick={() => refInputRef.current?.click()}
                        className="w-full min-h-[66px] px-4 py-2 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="text-left">
                          <div className="text-[13px] font-medium text-[#263043]">
                            {uploadingMedia ? 'Đang tải tệp mẫu...' : '+ Tải video / âm thanh mẫu'}
                          </div>
                          <div className="text-[11px] text-[#8a98a9]">
                            Tối đa 3 video, 3 audio từ máy (gọi Video 1, Audio 1...)
                          </div>
                        </div>
                        <span className="text-xl font-light text-[#4e687b]">+</span>
                      </button>

                      {referenceItems.length > 0 && (
                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                          {referenceItems.map((item, idx) => (
                            <div
                              key={item.id}
                              className="relative rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] overflow-hidden aspect-square"
                            >
                              {item.kind === 'image' ? (
                                <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
                              ) : item.kind === 'video' ? (
                                <video src={item.url} className="w-full h-full object-cover" muted />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#076f77]">
                                  Audio
                                </div>
                              )}
                              <span
                                className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold leading-none shadow-sm"
                                style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)', color: '#ffffff' }}
                              >
                                {referenceLabels[idx]}
                              </span>
                              <button
                                type="button"
                                onClick={() => setReferenceItems((prev) => prev.filter((r) => r.id !== item.id))}
                                className="absolute top-1 right-1 w-4.5 h-4.5 rounded-full text-[11px] font-bold leading-none flex items-center justify-center cursor-pointer shadow-sm"
                                style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)', color: '#ffffff' }}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Model AI */}
              <div className="relative space-y-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="relative w-5 h-5 mr-0.5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    {mode === 'text' ? 2 : 3}
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Model AI</span>
                  <span className="h-6 px-2.5 rounded-full bg-[#e0f2fe] border border-[#bae6fd] text-[#0369a1] text-[11px] font-bold inline-flex items-center">
                    Tạo video trong {spec.etaLabel}
                  </span>
                  {discountActive && discountConfig && (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#92400e] text-[11px] font-bold inline-flex items-center gap-1">
                      Giảm đến {discountConfig.discountPercent}%
                    </span>
                  )}
                  {spec.hasAudio && (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#a54b08] text-[11px] font-bold inline-flex items-center">
                      Có Audio
                    </span>
                  )}
                </div>
                <Preview10ModelSelector
                  value={selectedModelId}
                  options={modelOptions}
                  onChange={(id) => setSelectedModelId(id as MaxH3ModelSpec['id'])}
                />
                {spec.resolutions.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                        Độ phân giải
                      </span>
                      <span className="text-[11px] font-semibold text-[#076f77] pv-mono">
                        {resolution === '2160p'
                          ? '4K Ultra HD'
                          : resolution === '1440p'
                            ? '2K QHD'
                            : resolution === '1080p' || resolution === '1080P'
                              ? 'Full HD'
                              : resolution === '720p' || resolution === '768P'
                                ? 'HD'
                                : resolution === '480P'
                                  ? 'SD'
                                  : resolution}
                      </span>
                    </div>
                    <div
                      className={`grid gap-1.5 p-1 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] ${
                        spec.resolutions.length === 4
                          ? 'grid-cols-2 sm:grid-cols-4'
                          : spec.resolutions.length === 2
                            ? 'grid-cols-2'
                            : 'grid-cols-3'
                      }`}
                    >
                      {spec.resolutions.map((r) => {
                        const active = resolution === r;
                        const qualityHint =
                          r === '2160p'
                            ? '4K UHD'
                            : r === '1440p'
                              ? '2K QHD'
                              : r === '1080p' || r === '1080P'
                                ? 'Full HD'
                                : r === '720p' || r === '768P'
                                  ? 'HD'
                                  : r === '480P'
                                    ? 'Tiêu chuẩn'
                                    : '';
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setResolution(r)}
                            className={`py-1.5 px-2 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center justify-center leading-tight ${
                              active
                                ? 'bg-[#d6f0f3] border-[#0ea5ad]/45 text-[#076f77] shadow-xs'
                                : 'bg-transparent border-transparent text-[#4e687b] hover:bg-[#f1f5f9] hover:text-[#263043]'
                            }`}
                          >
                            <span className="text-xs font-bold">{r}</span>
                            {qualityHint && (
                              <span className={`text-[9.5px] font-medium mt-0.5 ${active ? 'text-[#076f77]/85' : 'text-[#8a98a9]'}`}>
                                {qualityHint}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {spec.promptExpansionModes && spec.promptExpansionModes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                        AI viết lại mô tả
                      </span>
                      <span className="text-[11px] font-medium text-[#64748b]">
                        {PROMPT_EXPANSION_LABELS[promptExpansionMode]}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe]">
                      {spec.promptExpansionModes.map((opt) => {
                        const active = promptExpansionMode === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setPromptExpansionMode(opt)}
                            className={`py-1.5 px-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? 'bg-[#d6f0f3] border-[#0ea5ad]/45 text-[#076f77] shadow-xs'
                                : 'bg-transparent border-transparent text-[#4e687b] hover:bg-[#f1f5f9] hover:text-[#263043]'
                            }`}
                          >
                            {PROMPT_EXPANSION_LABELS[opt]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 4: Tỷ lệ, Thời lượng & FPS */}
              <div className="relative space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      {mode === 'text' ? 3 : 4}
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">
                      {spec.fpsOptions?.length ? 'Cấu hình xuất video' : 'Tỷ lệ & Thời lượng'}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#e6f7f8] border border-[#0ea5ad]/25 text-[11px] font-bold text-[#076f77] pv-mono">
                    {[
                      showAspectRatio ? (aspectRatio === 'auto' ? 'Theo ảnh' : aspectRatio) : null,
                      duration === 'auto' ? 'Auto' : `${duration}s`,
                      spec.fpsOptions?.length ? `${fps}fps` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>

                {showAspectRatio && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                        Tỷ lệ khung hình
                      </span>
                      <span className="text-[11px] font-medium text-[#64748b]">
                        {ASPECT_RATIO_META[aspectRatio]?.hint || aspectRatio}
                      </span>
                    </div>
                    <div
                      className={`grid gap-1.5 p-1 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] ${
                        spec.aspectRatios.length >= 6 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-3'
                      }`}
                    >
                      {spec.aspectRatios.map((ar) => {
                        const active = aspectRatio === ar;
                        const meta = ASPECT_RATIO_META[ar] || { label: ar, hint: ar, box: 'w-3.5 h-3.5' };
                        const compact = spec.aspectRatios.length >= 6;
                        return (
                          <button
                            key={ar}
                            type="button"
                            onClick={() => setAspectRatio(ar)}
                            className={`py-1.5 px-1.5 rounded-lg border transition-all cursor-pointer flex ${
                              compact ? 'flex-col gap-1' : 'flex-row gap-1.5'
                            } items-center justify-center ${
                              active
                                ? 'bg-[#d6f0f3] border-[#0ea5ad]/45 text-[#076f77] shadow-xs'
                                : 'bg-transparent border-transparent text-[#4e687b] hover:bg-[#f1f5f9] hover:text-[#263043]'
                            }`}
                          >
                            <span
                              className={`inline-block rounded-[2px] border-[1.5px] shrink-0 ${meta.box} ${
                                active ? 'border-[#076f77] bg-[#0ea5ad]/15' : 'border-[#8a98a9]'
                              }`}
                            />
                            <span className="text-[11.5px] font-bold whitespace-nowrap">{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                      Thời lượng
                    </span>
                    {spec.id === 'ltx-2.5-fast' &&
                    (['1440p', '2160p'].includes(resolution.toLowerCase()) || fps === 48 || fps === 50) ? (
                      <span className="text-[10.5px] font-semibold text-[#b45309] bg-[#fef3c7] px-2 py-0.5 rounded-full">
                        Giới hạn tối đa 10s
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-[#076f77]">
                        {duration === 'auto' ? 'AI tự cân đối' : `${duration} giây`}
                      </span>
                    )}
                  </div>

                  {spec.durationType === 'slider' ? (
                    <div className="rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] px-3 py-2">
                      <input
                        type="range"
                        aria-label="Thời lượng (giây)"
                        min={spec.durationMin ?? 1}
                        max={spec.durationMax ?? 15}
                        step={1}
                        value={typeof duration === 'number' ? duration : (spec.durationMin ?? 5)}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        className="w-full h-1.5 accent-[#22D3EE] cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-[#8a98a9] mt-1">
                        <span>{spec.durationMin}s</span>
                        <span>{spec.durationMax}s</span>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`grid gap-1.5 p-1.5 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] ${
                        (spec.durationOptions || []).length <= 4 ? 'grid-cols-4' : 'grid-cols-5'
                      }`}
                    >
                      {(spec.durationOptions || []).map((opt) => {
                        const disabled = spec.id === 'ltx-2.5-fast' && !isLtxFastDurationAllowed(opt, resolution, fps);
                        const active = duration === opt;
                        return (
                          <button
                            key={String(opt)}
                            type="button"
                            disabled={disabled}
                            title={disabled ? 'Ở 1440p/2160p hoặc 48/50 fps chỉ hỗ trợ tối đa 10s' : undefined}
                            onClick={() => setDuration(opt)}
                            className={`py-1.5 rounded-lg border text-xs font-bold transition-all ${
                              disabled
                                ? 'border-transparent bg-[#f1f5f9]/70 text-[#94a3b8] line-through opacity-50 cursor-not-allowed'
                                : active
                                  ? 'bg-[#d6f0f3] border-[#0ea5ad]/45 text-[#076f77] shadow-xs cursor-pointer'
                                  : 'bg-transparent border-transparent text-[#4e687b] hover:bg-[#f1f5f9] hover:text-[#263043] cursor-pointer'
                            }`}
                          >
                            {opt === 'auto' ? 'Auto' : `${opt}s`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {spec.fpsOptions && spec.fpsOptions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                        Tốc độ khung hình (FPS)
                      </span>
                      <span className="text-[11px] font-semibold text-[#076f77]">
                        {fps === 24
                          ? 'Chuẩn điện ảnh'
                          : fps === 25
                            ? 'Tiêu chuẩn PAL'
                            : fps === 48
                              ? 'Chuyển động mượt'
                              : fps === 50
                                ? 'Siêu mượt 50fps'
                                : `${fps} fps`}
                      </span>
                    </div>
                    <div
                      className={`grid gap-1.5 p-1 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] ${
                        spec.fpsOptions.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                      }`}
                    >
                      {spec.fpsOptions.map((val) => {
                        const active = fps === val;
                        const fpsHint =
                          val === 24
                            ? 'Điện ảnh'
                            : val === 25
                              ? 'Tiêu chuẩn'
                              : val === 48
                                ? 'Mượt cao'
                                : val === 50
                                  ? 'Siêu mượt'
                                  : '';
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setFps(val)}
                            className={`py-1.5 px-2 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center justify-center leading-tight ${
                              active
                                ? 'bg-[#d6f0f3] border-[#0ea5ad]/45 text-[#076f77] shadow-xs'
                                : 'bg-transparent border-transparent text-[#4e687b] hover:bg-[#f1f5f9] hover:text-[#263043]'
                            }`}
                          >
                            <span className="text-xs font-bold">{val} fps</span>
                            {fpsHint && (
                              <span className={`text-[9.5px] font-medium mt-0.5 ${active ? 'text-[#076f77]/85' : 'text-[#8a98a9]'}`}>
                                {fpsHint}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {spec.constraintNote && (
                  <div className="rounded-xl border border-[#f59e0b]/35 bg-[#fffbeb] px-3 py-2 flex items-start gap-2 text-[11px] text-[#92400e] leading-relaxed">
                    <span className="shrink-0 mt-0.5 font-bold">ⓘ</span>
                    <span>{spec.constraintNote}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9] space-y-2">
            {discountActive && discountConfig && originalCost > estimatedCost && (
              <Preview10DiscountSummaryCard
                label="Giá tạo video"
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
              disabled={isSubmitting || uploadingMedia}
              onClick={() => void handleRender()}
              className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              <PvIcon name="video" previewId="preview10" size={18} />
              <span>{isSubmitting ? 'Đang gửi lệnh tạo video...' : 'Tạo video'}</span>
              {!isSubmitting && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                  {estimatedCost} Vcoin
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* ==================== RIGHT WORKSPACE AREA (exact 1:1 with VideoStudio) ==================== */}
        <section
          className={`${
            mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'
          } flex-1 min-w-0 min-h-0 overflow-y-auto flex-col p-4 lg:p-6 gap-4 bg-[#e5ebf1]`}
        >
          {panelCollapsed && (
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              className="hidden lg:inline-flex self-start px-3 py-1.5 rounded-xl bg-[#fcfdfe] border border-[#cfd9e2] text-xs font-semibold text-[#263043]"
            >
              » Mở bảng cấu hình
            </button>
          )}

          {(() => {
            const completedJobs = videoJobs.filter((j) => j.status === 'completed' || (!j.status && Boolean(j.url)));
            const processingJobs = videoJobs.filter((j) => j.status === 'queued' || j.status === 'processing');
            const failedJobs = videoJobs.filter((j) => j.status === 'failed');
            const visibleJobs =
              statusFilter === 'completed'
                ? completedJobs
                : statusFilter === 'processing'
                  ? processingJobs
                  : statusFilter === 'failed'
                    ? failedJobs
                    : videoJobs;

            const handleBulkDelete = async () => {
              if (!selectedIds.length) return;
              for (const id of selectedIds) {
                const target = videoJobs.find((j) => j.id === id);
                await deleteImageFromStorage(id, userId, target?.url);
              }
              setAllJobs((prev) => prev.filter((j) => !selectedIds.includes(j.id)));
              setSelectedIds([]);
              setSelectMode(false);
              notify(`Đã xóa ${selectedIds.length} video đã chọn.`, 'info');
            };

            const effectiveGridCols = isCompactViewport ? Math.min(2, gridCols) : gridCols;
            const gridStyle: React.CSSProperties = {
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(6, effectiveGridCols))}, minmax(0, 1fr))`,
            };

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {workspaceTab === 'templates' && (
                    <div className="lg:hidden w-full flex items-center justify-between gap-2 pb-1">
                      <span className="text-sm font-extrabold text-[var(--pv-text)]">Chọn video mẫu</span>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceTab('results');
                          setMobileSubTab('config');
                        }}
                        className="px-3 py-1 rounded-full border border-[var(--pv-border)] bg-[var(--pv-surface)] text-xs font-bold text-[var(--pv-text)] cursor-pointer"
                      >
                        ← Quay lại Cấu hình
                      </button>
                    </div>
                  )}
                  <div className={`${workspaceTab === 'templates' ? 'hidden lg:flex' : 'flex'} flex-wrap items-center gap-2.5`}>
                    <div className="inline-flex p-0.5 gap-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2] shrink-0">
                      {[
                        { id: 'templates' as const, label: 'Xem mẫu' },
                        { id: 'results' as const, label: 'Kết quả' },
                        { id: 'uploads' as const, label: 'Tải lên' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setWorkspaceTab(tab.id)}
                          className={`${
                            tab.id === 'templates' ? 'hidden lg:inline-flex' : 'inline-flex'
                          } px-3.5 py-[3px] rounded-full text-[13px] font-semibold transition-colors items-center gap-2 whitespace-nowrap cursor-pointer ${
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

                    {workspaceTab === 'results' && (
                      <div className="inline-flex flex-wrap items-center p-0.5 gap-0.5 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
                        {[
                          { id: 'all' as const, label: 'Tất cả', count: videoJobs.length },
                          { id: 'completed' as const, label: 'Hoàn thành', count: completedJobs.length },
                          { id: 'processing' as const, label: 'Đang xử lý', count: processingJobs.length },
                          { id: 'failed' as const, label: 'Lỗi', count: failedJobs.length },
                        ].map((st) => {
                          const active = statusFilter === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setStatusFilter(st.id)}
                              className={`px-2.5 py-[3px] rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                                active ? 'bg-[#d6f0f3] text-[#076f77]' : 'text-[#4e687b] hover:text-[#263043]'
                              }`}
                            >
                              <span>{st.label}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{st.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    {workspaceTab === 'templates' ? (
                      <>
                        <input
                          type="text"
                          value={tplSearch}
                          onChange={(e) => setTplSearch(e.target.value)}
                          placeholder="Tìm prompt..."
                          className="h-[30px] w-40 sm:w-48 px-3 rounded-full border border-[#cfd9e2] bg-[#fcfdfe] text-xs text-[#263043] outline-none focus:border-[#0ea5ad]"
                        />
                        <Preview10Select
                          value={tplModel}
                          onChange={setTplModel}
                          className="min-w-[125px]"
                          options={[
                            { value: 'all', label: 'Tất cả Model' },
                            { value: 'seedance-2.0', label: 'Seedance 2.0' },
                            { value: 'kling-3.0-omni', label: 'Kling 3.0 Omni' },
                            { value: 'kling-2.6', label: 'Kling 2.6' },
                            { value: 'grok-i2v', label: 'Grok Video' },
                          ]}
                        />
                        <Preview10Select
                          value={tplSort}
                          onChange={(v) => setTplSort(v as 'random' | 'newest')}
                          className="min-w-[105px]"
                          options={[
                            { value: 'random', label: 'Ngẫu nhiên' },
                            { value: 'newest', label: 'Mới nhất' },
                          ]}
                        />
                        <span className="text-xs font-bold pv-mono text-[#4e687b] px-1">
                          {videoTemplatesTotal.toLocaleString('vi-VN')} mẫu
                        </span>
                      </>
                    ) : (
                      <>
                        {workspaceTab === 'results' && selectMode && selectedIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleBulkDelete()}
                            className="h-[30px] px-3 rounded-full bg-[#fef2f2] border border-[#fecaca] text-xs font-semibold text-[#dc2626] hover:bg-[#fee2e2]"
                          >
                            Xóa ({selectedIds.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setWorkspaceTab('results');
                            setSelectMode((p) => !p);
                            setSelectedIds([]);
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
                      </>
                    )}
                  </div>
                </div>

                {workspaceTab === 'templates' ? (
                  videoTemplatesLoading ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} className="aspect-[3/4] rounded-2xl bg-[#e2e8f0]/60 animate-pulse" />
                      ))}
                    </div>
                  ) : videoTemplates.length === 0 ? (
                    <div className="rounded-2xl border border-[#cfd9e2] bg-[#fcfdfe] p-10 text-center space-y-2">
                      <div className="text-sm font-bold text-[#263043]">Không tìm thấy mẫu video phù hợp</div>
                      <p className="text-xs text-[#4e687b]">Thử từ khóa khác hoặc chọn Tất cả Model.</p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="columns-2 sm:columns-3 lg:columns-4 xl:columns-5 gap-3 space-y-3">
                        {videoTemplates.map((tpl) => {
                          const aspectCls =
                            tpl.ratio === '9:16'
                              ? 'aspect-[9/16]'
                              : tpl.ratio === '16:9'
                                ? 'aspect-video'
                                : tpl.ratio === '1:1'
                                  ? 'aspect-square'
                                  : 'aspect-[3/4]';
                          return (
                            <div
                              key={tpl.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => setActiveTemplateModal(tpl)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveTemplateModal(tpl);
                                }
                              }}
                              className={`group relative w-full break-inside-avoid rounded-2xl overflow-hidden bg-[#0f172a] border border-[#cfd9e2] hover:border-[#22d3ee] transition-all cursor-pointer block ${aspectCls}`}
                            >
                              <video
                                src={tpl.output_url}
                                muted
                                loop
                                playsInline
                                preload="metadata"
                                onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
                                onMouseLeave={(e) => {
                                  e.currentTarget.pause();
                                  e.currentTarget.currentTime = 0;
                                }}
                                className="w-full h-full object-cover"
                              />
                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/55" />
                              <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#22d3ee] text-[#04212a] text-[10px] font-extrabold uppercase tracking-wide shadow">
                                {tpl.model_label || tpl.model || 'Video AI'}
                              </span>
                              <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center text-[10px]">
                                ▶
                              </span>
                              <div className="absolute inset-x-2.5 bottom-2.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    let resolvedPrompt = tpl.prompt_text || tpl.description || tpl.title || '';
                                    let resolvedRatio = tpl.ratio || '';
                                    try {
                                      const res = await fetch(`/api/video-templates?id=${encodeURIComponent(String(tpl.id))}`);
                                      if (res.ok) {
                                        const detail = await res.json();
                                        resolvedPrompt = detail?.prompt_text || detail?.description || resolvedPrompt;
                                        resolvedRatio = detail?.ratio || resolvedRatio;
                                      }
                                    } catch {
                                      // fallback to list item text
                                    }
                                    if (resolvedPrompt) setPrompt(resolvedPrompt);
                                    if (resolvedRatio && ['9:16', '16:9', '1:1'].includes(resolvedRatio)) {
                                      setAspectRatio(resolvedRatio);
                                    }
                                    setMobileSubTab('config');
                                    notify('Đã áp dụng kịch bản mẫu vào studio!', 'success');
                                  }}
                                  className="w-full h-9 rounded-full bg-[#22d3ee] hover:bg-[#06b6d4] text-[#04212a] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
                                >
                                  <span>✓</span>
                                  <span>Sử dụng</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {videoTemplates.length < videoTemplatesTotal && (
                        <div className="flex justify-center pt-1">
                          <button
                            type="button"
                            disabled={videoTemplatesLoadingMore}
                            onClick={() => void handleLoadMoreTemplates()}
                            className="px-6 py-2.5 rounded-full bg-[#d6f0f3] hover:bg-[#bae6fd] text-[#076f77] text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                          >
                            {videoTemplatesLoadingMore ? 'Đang tải...' : 'Tải thêm 20 mẫu'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                ) : workspaceTab === 'uploads' ? (
                  <Preview10UploadedAssetsGrid
                    gridCols={effectiveGridCols}
                    onUploadClick={() => startInputRef.current?.click()}
                    items={(() => {
                      const seen = new Set<string>();
                      const merged: Array<{ id: string; url: string; label?: string; kind: 'image' | 'video'; timestamp: number }> = [];
                      const push = (item: { id: string; url: string; label?: string; kind: 'image' | 'video'; timestamp: number }) => {
                        if (!item.url || seen.has(item.url)) return;
                        seen.add(item.url);
                        merged.push(item);
                      };
                      if (startFrameUrl) push({ id: 'maxh3-start', url: startFrameUrl, label: 'Ảnh bắt đầu', kind: 'image', timestamp: Date.now() });
                      if (endFrameUrl) push({ id: 'maxh3-end', url: endFrameUrl, label: 'Ảnh kết thúc', kind: 'image', timestamp: Date.now() });
                      for (const u of uploadedHistoryAssets) {
                        push({ id: u.id, url: u.url, label: u.label || 'Ảnh đã tải lên', kind: 'image', timestamp: Date.now() });
                      }
                      return merged;
                    })()}
                    onUse={(item) => {
                      setMode('image');
                      setStartFrameUrl(item.url);
                      setMobileSubTab('config');
                      notify('Đã chọn ảnh vào bảng cấu hình!', 'success');
                    }}
                  />
                ) : visibleJobs.length > 0 ? (
                  <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-5">
                    {groupItemsByDate(visibleJobs).map((grp) => (
                      <div key={grp.label} className="space-y-2.5">
                        <div className="flex items-center gap-2.5 text-[11px] font-bold tracking-wider text-[#4e687b] uppercase">
                          <span>{grp.label}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#fcfdfe] border border-[#cfd9e2]">
                            {grp.items.length}
                          </span>
                          <div className="flex-1 h-px bg-[#cfd9e2]" />
                        </div>

                        <div className="grid gap-4" style={gridStyle}>
                          {grp.items.map((job) => {
                            const isProcessing = job.status === 'queued' || job.status === 'processing';
                            const isSelected = selectedIds.includes(job.id);

                            if (isProcessing) {
                              return (
                                <Preview10ProcessingJobCard
                                  key={job.id}
                                  job={job}
                                  aspectClass="aspect-square"
                                  onCancel={(id) => {
                                    void cancelGenerationJob(id).then(() => {
                                      notify('Đã hủy job tạo video.', 'info');
                                      void refreshJobs();
                                    });
                                  }}
                                />
                              );
                            }

                            return (
                              <div
                                key={job.id}
                                onClick={() => {
                                  if (selectMode) {
                                    setSelectedIds((prev) =>
                                      prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id],
                                    );
                                  } else {
                                    setDetailJob(job);
                                  }
                                }}
                                className={`rounded-2xl bg-[#fcfdfe] border overflow-hidden flex flex-col transition-all cursor-pointer ${
                                  isSelected ? 'border-[#076f77] ring-2 ring-[#22D3EE]/40' : 'border-[#cfd9e2]'
                                }`}
                              >
                                <div className="relative aspect-square bg-[#0f172a] flex items-center justify-center overflow-hidden">
                                  {job.url ? (
                                    <Preview10ResilientMedia
                                      url={job.url}
                                      isVideo
                                      timestamp={job.timestamp}
                                      controls
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex flex-col items-center gap-2 text-[#fca5a5] p-4 text-center">
                                      <span className="text-xs font-bold">Lỗi tạo video</span>
                                      <span className="text-[11px] opacity-80 line-clamp-3">{job.error || 'Không thể xử lý yêu cầu.'}</span>
                                    </div>
                                  )}
                                </div>

                                <div className="p-3 flex items-center justify-between gap-2 border-t border-[#cfd9e2] bg-[#fcfdfe]">
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#263043] truncate">
                                      {job.prompt || 'AI Video'}
                                    </div>
                                    <div className="text-[10px] text-[#8a98a9]">
                                      {new Date(job.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                      {job.engine ? ` · ${job.engine}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
                    <div className="w-16 h-16 rounded-full bg-[#d6f0f3] text-[#076f77] flex items-center justify-center mb-4">
                      <PvIcon name="video" previewId="preview10" size={28} />
                    </div>
                    <h3 className="text-base font-bold text-[#263043]">Chưa có video nào</h3>
                    <p className="text-xs text-[#4e687b] mt-1 max-w-sm">
                      Chọn model AI, chế độ Từ chữ / Từ 1 ảnh / Nhiều ảnh và mô tả chuyển động ở bên trái rồi bấm Tạo video.
                    </p>
                    <div className="mt-5 rounded-2xl border border-dashed border-[#b8c6d2] bg-[#f3f6f9]/80 p-4 max-w-sm text-left space-y-1.5">
                      <div className="text-xs font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                      <p className="text-[11.5px] text-[#4e687b]">
                        MiniMax H3 Max nhận tới 12 tệp mẫu; Kling V3 Pro &amp; LTX 2.5 Fast hỗ trợ thêm Ảnh kết thúc.
                      </p>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
                        className="text-xs font-semibold text-[#076f77] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <PvIcon name="play" previewId="preview10" size={12} />
                        <span>Xem video · 1:11</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </section>
      </div>

      <Preview10ResultDetailModal
        job={detailJob}
        onClose={() => setDetailJob(null)}
        onRegenerate={(job) => {
          const p = job.userPrompt || job.prompt || '';
          if (p) setPrompt(p);
          notify('Đã nạp lại prompt để bạn tạo lại video.', 'info');
        }}
        onDelete={async (job) => {
          await deleteImageFromStorage(job.id, userId, job.url).catch(() => {});
          setAllJobs((prev) => prev.filter((x) => x.id !== job.id));
          notify('Đã xóa video.', 'info');
        }}
      />

      <Preview10VideoTemplateModal
        template={activeTemplateModal}
        onClose={() => setActiveTemplateModal(null)}
        onUseTemplate={(tpl) => {
          const nextPrompt = tpl.prompt_text || tpl.description || tpl.title || '';
          if (nextPrompt) setPrompt(nextPrompt);
          if (tpl.ratio && ['9:16', '16:9', '1:1'].includes(tpl.ratio)) {
            setAspectRatio(tpl.ratio);
          }
          setMobileSubTab('config');
          notify('Đã áp dụng kịch bản mẫu vào studio!', 'success');
        }}
      />

      <Preview10AssetPickerModal
        isOpen={Boolean(pickerTarget)}
        title={
          pickerTarget === 'start'
            ? 'Chọn ảnh bắt đầu'
            : pickerTarget === 'end'
              ? 'Chọn ảnh kết thúc'
              : 'Chọn ảnh mẫu (tối đa 9 ảnh)'
        }
        maxSelect={pickerTarget === 'reference' ? spec.maxReferenceImages : 1}
        outputItems={sessionOutputAssets}
        historyItems={sessionHistoryAssets}
        initialSelected={
          pickerTarget === 'start'
            ? startFrameUrl
              ? [startFrameUrl]
              : []
            : pickerTarget === 'end'
              ? endFrameUrl
                ? [endFrameUrl]
                : []
              : referenceItems.filter((r) => r.kind === 'image').map((r) => r.url)
        }
        onClose={() => setPickerTarget(null)}
        onConfirm={async (selectedUrls, newlyUploaded) => {
          const currentTarget = pickerTarget;
          setPickerTarget(null);

          setUploadingMedia(true);
          try {
            const uploadedUrlMap = new Map<string, string>();
            if (newlyUploaded.length > 0) {
              const syncedItems = await Promise.all(
                newlyUploaded.map(async (item) => {
                  const r2Url = await ensureR2Url(item.url, 'inputs/maxh3');
                  uploadedUrlMap.set(item.url, r2Url);
                  return { ...item, url: r2Url };
                }),
              );
              setUploadedHistoryAssets((prev) => {
                const existingUrls = new Set(syncedItems.map((s) => s.url));
                return [...syncedItems, ...prev.filter((p) => !existingUrls.has(p.url))].slice(0, 40);
              });
            }

            if (!currentTarget || selectedUrls.length === 0) return;

            const resolveUrl = async (raw: string, folder: string) =>
              uploadedUrlMap.get(raw) || (await ensureR2Url(raw, folder));

            if (currentTarget === 'start') {
              const url = await resolveUrl(selectedUrls[0], 'inputs/maxh3');
              setStartFrameUrl(url);
              notify('Đã chọn ảnh bắt đầu.', 'success');
            } else if (currentTarget === 'end') {
              const url = await resolveUrl(selectedUrls[0], 'inputs/maxh3');
              setEndFrameUrl(url);
              notify('Đã chọn ảnh kết thúc.', 'success');
            } else {
              const nonImages = referenceItems.filter((r) => r.kind !== 'image');
              const remainingSlots = Math.max(0, spec.maxReferenceFiles - nonImages.length);
              const targetUrls = selectedUrls.slice(0, Math.min(spec.maxReferenceImages, remainingSlots));
              const uploadedImages = await Promise.all(
                targetUrls.map(async (u, idx) => ({
                  id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
                  kind: 'image' as const,
                  url: await resolveUrl(u, 'inputs/maxh3-ref'),
                  name: `Image ${idx + 1}`,
                })),
              );
              setReferenceItems([...uploadedImages, ...nonImages]);
              notify(`Đã chọn ${uploadedImages.length} ảnh mẫu.`, 'success');
            }
          } catch (err: any) {
            notify(`Lỗi tải ảnh lên: ${err?.message || err}`, 'error');
          } finally {
            setUploadingMedia(false);
          }
        }}
      />
    </div>
  );
};
