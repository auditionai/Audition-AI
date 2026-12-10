import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../../types';
import { PvIcon } from '../../../preview/shared/PreviewIcons';
import { PromptMentionEditor, type PromptMentionItem } from '../../components/PromptMentionEditor';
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
  useConcurrency,
} from '../../../services/concurrencyService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../../services/storageService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../../services/serverQueueService';
import {
  applyServerAvailabilityToRuntimeModels,
  fetchTstModels,
  fetchTstPricing,
  getMotionCostBreakdown,
  sanitizePricingEntriesWithRuntimeModels,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../../services/tstCatalog';
import {
  buildMaxH3PricingOptionId,
  getMaxH3ModelSpec,
  isMaxH3VideoModel,
} from '../../../shared/maxh3Models';
import { getAllowedModelsForFeature } from '../../../shared/providerRouting';
import type { MotionGenerateRecipePayload, VideoGenerateRecipePayload } from '../../../shared/queueRecipes';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../../components/AssetPickerModal';
import {
  getLocalUploadHistory,
  LOCAL_UPLOAD_HISTORY_EVENT,
} from '../../../services/localUploadHistoryService';
import { Preview10ModelSelector, type Preview10ModelOption } from '../../components/ModelSelector';
import { Preview10ResultDetailModal } from '../../components/ResultDetailModal';
import { Preview10Select } from '../../components/Select';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../../components/StudioWidgets';

export interface Preview10MotionStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

export type ReferenceMediaItem = {
  id: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  name: string;
  durationSec?: number;
};

export const MINIMAX_H3_MAX_SPEC = getMaxH3ModelSpec('minimax-h3-max');

export const ASPECT_RATIO_META: Record<string, { label: string; hint: string; box: string }> = {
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

export const buildUniversalMotionPrompt = (
  imageTokens: string[],
  videoTokens: string[],
  audioTokens: string[] = [],
  extraSceneHint?: string,
) => {
  const imgTag = imageTokens.length > 0 ? imageTokens.join(', ') : '@image1';
  const vidTag = videoTokens.length > 0 ? videoTokens.join(', ') : '@video1';
  const audioLine =
    audioTokens.length > 0
      ? `\n- Âm thanh: đồng bộ nhịp chuyển động và khẩu hình khớp với ${audioTokens.join(', ')}.`
      : '';
  const extraLine = extraSceneHint?.trim() ? `\n- Phong cách & bối cảnh bổ sung: ${extraSceneHint.trim()}` : '';

  return [
    `NHIỆM VỤ CHÍNH — THAY THẾ NHÂN VẬT & CHUYỂN GIAO CHUYỂN ĐỘNG:`,
    `Thay thế hoàn toàn người xuất hiện trong ${vidTag} bằng nhân vật nguyên bản từ ${imgTag}. Nhân vật trong video đầu ra PHẢI là nhân vật của ${imgTag}, tuyệt đối không được giữ lại khuôn mặt, kiểu tóc, cơ thể hay trang phục của người trong ${vidTag}.`,
    `- Vai trò của ${imgTag} (nguồn nhân vật duy nhất, ưu tiên tuyệt đối): giữ chính xác 100% khuôn mặt, ngũ quan, mắt, kiểu tóc, màu tóc, màu da, tỷ lệ đầu-cơ thể, trang phục, giày dép, phụ kiện và phong cách đồ họa 3D Game cách điệu nguyên bản (không biến thành người thật).`,
    `- Vai trò của ${vidTag} (chỉ làm nguồn điều khiển chuyển động): tái tạo chính xác từng khung hình vũ đạo, tư thế toàn thân, chuyển động tay/ngón tay/đầu/hông/chân, biểu cảm khuôn mặt, hướng nhìn, nhịp điệu, góc camera và bối cảnh của ${vidTag} áp dụng lên nhân vật ${imgTag} (không sao chép nền đen từ ${imgTag}).${audioLine}${extraLine}`,
    `- Chất lượng đầu ra: sắc nét, ánh sáng tự nhiên hòa hợp với bối cảnh ${vidTag}, giữ ổn định nhận diện nhân vật ${imgTag} xuyên suốt toàn bộ video, không biến dạng mặt/tay, không nhấp nháy.`,
  ].join('\n');
};

export const MOTION_TEMPLATES = [
  {
    title: 'Motion Control Chuẩn (Đa dụng)',
    resolution: '768P',
    sceneHint: '',
    summary: 'Thay nhân vật chính bằng nhân vật ảnh mẫu, khóa chặt nhận diện, trang phục, phong cách 3D Game và sao chép sát 100% chuyển động + camera từ video mẫu.',
  },
  {
    title: 'Vũ đạo Trend TikTok',
    resolution: '1080P',
    sceneHint: 'Nhịp vũ đạo dứt khoát, động tác tay và ngón tay sắc nét, giữ biểu cảm tự nhiên cuốn hút theo từng beat nhạc.',
    summary: 'Tối ưu cho clip nhảy trend TikTok: khóa mặt & outfit nhân vật, bám sát từng nhịp động tác nhanh.',
  },
  {
    title: 'Sân khấu Audition Neon',
    resolution: '1080P',
    sceneHint: 'Ánh đèn sân khấu neon phản chiếu hài hòa lên trang phục và mái tóc mà vẫn bảo toàn nguyên màu gốc và chất liệu 3D Game của nhân vật.',
    summary: 'Phù hợp nhân vật Audition 3D biểu diễn trên sân khấu ánh sáng mạnh, giữ mượt tóc và phụ kiện.',
  },
];

export const MAX_MOTION_IMAGES = 9;

export const MAX_MOTION_VIDEOS = 1;

export const MAX_MOTION_FILES = MAX_MOTION_IMAGES + MAX_MOTION_VIDEOS;

export const MAX_MOTION_VIDEO_SECONDS = 15;

export const SUPPORTED_RATIO_VALUES: Array<{ id: string; value: number }> = [
  { id: '16:9', value: 16 / 9 },
  { id: '9:16', value: 9 / 16 },
  { id: '1:1', value: 1 },
  { id: '4:3', value: 4 / 3 },
  { id: '3:4', value: 3 / 4 },
  { id: '21:9', value: 21 / 9 },
];

export const detectClosestAspectRatio = (width: number, height: number): string => {
  if (!width || !height || !Number.isFinite(width / height)) return '9:16';
  const target = width / height;
  let best = SUPPORTED_RATIO_VALUES[0];
  let minDiff = Math.abs(target - best.value);
  for (const candidate of SUPPORTED_RATIO_VALUES.slice(1)) {
    const diff = Math.abs(target - candidate.value);
    if (diff < minDiff) {
      minDiff = diff;
      best = candidate;
    }
  }
  return best.id;
};

export const measureVideoMetadata = (src: string): Promise<{ duration: number; aspectRatio: string }> =>
  new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () =>
      resolve({
        duration: Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5,
        aspectRatio: detectClosestAspectRatio(v.videoWidth, v.videoHeight),
      });
    v.onerror = () => resolve({ duration: 5, aspectRatio: '9:16' });
    v.src = src;
  });

export function useMotionStudioController({
  feature,
  onNavigateView,
}: Preview10MotionStudioProps) {
const { notify } = useNotification();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, 'tst');
  const queueLimits = getProviderConcurrencyLimits('tst');

  const [referenceItems, setReferenceItems] = useState<ReferenceMediaItem[]>([]);
  const [prompt, setPrompt] = useState('');
  const [motionModel, setMotionModel] = useState<string>('minimax-h3-max');
  const [resolution, setResolution] = useState<string>('768P');
  const [aspectRatio, setAspectRatio] = useState<string>('9:16');
  const [promptExpansionMode, setPromptExpansionMode] = useState<'disabled' | 'balanced' | 'quality'>('balanced');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [userBalance, setUserBalance] = useState(0);
  const [userId, setUserId] = useState<string | undefined>(undefined);
  const [allJobs, setAllJobs] = useState<GeneratedImage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [gridCols, setGridCols] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 6
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailJob, setDetailJob] = useState<GeneratedImage | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const [uploadedHistoryAssets, setUploadedHistoryAssets] = useState<PickerAssetItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('maxh3_uploaded_assets_default');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x: any) => x && typeof x.url === 'string' && x.url.startsWith('http')) : [];
    } catch {
      return [];
    }
  });

  const [runtimeModels, setRuntimeModels] = useState<TstRuntimeModel[]>([]);
  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [auditionPricing, setAuditionPricing] = useState<ModelPricing[]>([]);
  const [overrides, setOverrides] = useState<AuditionPricingOverride[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const refVideoAudioInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoPromptRef = useRef<string>('');
  const defaultModelAppliedRef = useRef<boolean>(false);

  const isMaxH3Selected = isMaxH3VideoModel(motionModel);

  const refImages = useMemo(() => referenceItems.filter((item) => item.kind === 'image'), [referenceItems]);
  const refVideos = useMemo(() => referenceItems.filter((item) => item.kind === 'video'), [referenceItems]);
  const refAudios = useMemo(() => referenceItems.filter((item) => item.kind === 'audio'), [referenceItems]);

  const primaryVideoDurationSec = useMemo(() => {
    const firstVid = refVideos[0];
    return firstVid?.durationSec && firstVid.durationSec > 0 ? firstVid.durationSec : 5;
  }, [refVideos]);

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
  }, [referenceItems]);

  const imageTokens = useMemo(
    () => promptMentions.filter((m) => m.kind === 'image').map((m) => m.token),
    [promptMentions],
  );
  const videoTokens = useMemo(
    () => promptMentions.filter((m) => m.kind === 'video').map((m) => m.token),
    [promptMentions],
  );
  const audioTokens = useMemo(
    () => promptMentions.filter((m) => m.kind === 'audio').map((m) => m.token),
    [promptMentions],
  );

  // Auto-populate or auto-sync @image / @video / @audio tags in prompt when user uploads reference media
  useEffect(() => {
    if (imageTokens.length === 0 && videoTokens.length === 0) return;
    const autoPrompt = buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens);
    setPrompt((prev) => {
      const trimmed = prev.trim();
      if (!trimmed || prev === lastAutoPromptRef.current) {
        lastAutoPromptRef.current = autoPrompt;
        return autoPrompt;
      }
      return prev;
    });
  }, [audioTokens, imageTokens, videoTokens]);

  // Sync resolution options cleanly when switching between MiniMax H3 Max and TST Motion Control
  useEffect(() => {
    if (isMaxH3Selected) {
      if (!MINIMAX_H3_MAX_SPEC.resolutions.includes(resolution)) {
        setResolution(MINIMAX_H3_MAX_SPEC.defaultResolution || '768P');
      }
    } else {
      if (resolution !== '720P' && resolution !== '1080P') {
        setResolution('1080P');
      }
    }
  }, [isMaxH3Selected, resolution]);

  const loadJobs = useCallback(async () => {
    try {
      const all = await getAllImagesFromStorage();
      setAllJobs(all || []);
    } catch {
      // ignore storage load error
    }
  }, []);

  const videoJobs = useMemo(
    () =>
      allJobs.filter(
        (item) =>
          item.assetType === 'video' &&
          (item.toolId === 'motion_control_gen' ||
            String(item.engine || '').toLowerCase().includes('motion') ||
            String(item.id || '').startsWith('mc-'))
      ),
    [allJobs],
  );

  const hasActiveJobs = useMemo(
    () => videoJobs.some((j) => j.status === 'queued' || j.status === 'processing'),
    [videoJobs],
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      void loadJobs();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, loadJobs]);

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
    window.addEventListener('balance_updated', loadProfile);
    window.addEventListener(QUEUE_SUBMITTED_EVENT, loadJobs);
    window.addEventListener('storage_updated', loadJobs);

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
        setAuditionPricing(modelPrices || []);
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
        void loadJobs();
      }
    };
    window.addEventListener('audition:generation-terminal', onTerminal);
    return () => {
      mounted = false;
      window.removeEventListener('balance_updated', loadProfile);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, loadJobs);
      window.removeEventListener('storage_updated', loadJobs);
      window.removeEventListener('audition:generation-terminal', onTerminal);
    };
  }, [loadJobs]);

  useEffect(() => {
    if (!discountConfig?.isActive) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [discountConfig?.isActive]);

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

  const getMaxH3Cost = useCallback(
    (res?: string) => {
      const optId = buildMaxH3PricingOptionId({ modelId: 'minimax-h3-max', resolution: res });
      const row =
        auditionPricing.find((p) => p.model_id === 'minimax-h3-max' && p.option_id === optId) ||
        auditionPricing.find(
          (p) => p.model_id === 'minimax-h3-max' && (p.option_id === 'maxh3-default' || p.option_id === 'default'),
        );
      return row && Number(row.audition_price_vcoin) > 0
        ? Math.ceil(Number(row.audition_price_vcoin))
        : MINIMAX_H3_MAX_SPEC.defaultVcoinPerVideo;
    },
    [auditionPricing],
  );

  const tstCostBreakdown = useMemo(
    () =>
      getMotionCostBreakdown({
        modelId: isMaxH3Selected ? 'motion-control-3.0' : motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: primaryVideoDurationSec,
        pricingEntries,
        pricingOverrides: overrides,
      }),
    [isMaxH3Selected, motionModel, overrides, pricingEntries, primaryVideoDurationSec, resolution, serverUi, speedUi],
  );

  const originalCost = isMaxH3Selected
    ? getMaxH3Cost(resolution)
    : tstCostBreakdown.available
      ? tstCostBreakdown.vcoin
      : Math.max(15, primaryVideoDurationSec * 5);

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

  const liveMotionModelOptions = useMemo<Preview10ModelOption[]>(() => {
    const allowed = getAllowedModelsForFeature(providerConfig, 'motion_control');
    const priority = providerConfig?.providerPriorityByFeature?.motion_control || ['maxh3', 'tst'];
    const minimaxBaseCost = getMaxH3Cost(isMaxH3Selected ? resolution : MINIMAX_H3_MAX_SPEC.defaultResolution);
    const minimaxFinalCost =
      discountActive && discountConfig
        ? Math.max(1, Math.floor((minimaxBaseCost * (100 - discountConfig.discountPercent)) / 100))
        : minimaxBaseCost;

    const minimaxOpt: Preview10ModelOption = {
      id: 'minimax-h3-max',
      name: 'MiniMax H3 Max',
      provider: 'minimax',
      providerLabel: 'MiniMax',
      tag: 'ĐA PHƯƠNG TIỆN',
      costLabel: `${minimaxFinalCost} VC`,
      discountBadge: discountActive && discountConfig ? `-${discountConfig.discountPercent}%` : undefined,
      speedLabel: MINIMAX_H3_MAX_SPEC.etaLabel,
      resolutions: MINIMAX_H3_MAX_SPEC.resolutions,
      extraLabel: '1–15s · Nhiều ảnh',
    };

    const buildTstOpt = (id: string, name: string, speedLabel: string, fallbackCost: string): Preview10ModelOption => {
      const bd = getMotionCostBreakdown({
        modelId: id,
        resolution: resolution === '720P' || resolution === '1080P' ? resolution.toLowerCase() : '1080p',
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: primaryVideoDurationSec,
        pricingEntries,
        pricingOverrides: overrides,
      });
      const discounted =
        bd.available && discountActive && discountConfig
          ? Math.max(1, Math.floor((bd.vcoin * (100 - discountConfig.discountPercent)) / 100))
          : bd.vcoin;
      return {
        id,
        name,
        provider: 'kling',
        providerLabel: 'Kling · TST',
        tag: 'DỰ PHÒNG',
        costLabel: bd.available ? `${discounted} VC` : fallbackCost,
        discountBadge: bd.available && discountActive && discountConfig ? `-${discountConfig.discountPercent}%` : undefined,
        speedLabel,
        resolutions: ['720P', '1080P'],
        extraLabel: '3–30s',
      };
    };

    const tstOpts: Preview10ModelOption[] = [
      buildTstOpt('motion-control-3.0', 'Motion Control 3.0', 'Mượt nhất', 'Từ 25 VC'),
      buildTstOpt('motion-control-2.6', 'Motion Control 2.6', 'Nhanh', 'Từ 20 VC'),
    ];

    const ordered = priority[0] === 'tst' ? [...tstOpts, minimaxOpt] : [minimaxOpt, ...tstOpts];
    const filtered = allowed ? ordered.filter((opt) => allowed.includes(opt.id)) : ordered;
    return filtered.length > 0 ? filtered : ordered;
  }, [
    discountActive,
    discountConfig,
    getMaxH3Cost,
    isMaxH3Selected,
    overrides,
    pricingEntries,
    primaryVideoDurationSec,
    providerConfig,
    resolution,
    serverUi,
    speedUi,
  ]);

  // Apply Admin default model for motion_control once config loads
  useEffect(() => {
    if (!providerConfig || defaultModelAppliedRef.current) return;
    defaultModelAppliedRef.current = true;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024;
    const surface = isMobile ? 'mobile' : 'desktop';
    const configuredDefault = providerConfig.defaultModelByFeature?.motion_control?.[surface];
    if (configuredDefault && liveMotionModelOptions.some((opt) => opt.id === configuredDefault)) {
      setMotionModel(configuredDefault);
      return;
    }
    if (liveMotionModelOptions[0] && !liveMotionModelOptions.some((opt) => opt.id === motionModel)) {
      setMotionModel(liveMotionModelOptions[0].id);
    }
  }, [liveMotionModelOptions, motionModel, providerConfig]);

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

  const ensureR2Url = useCallback(async (url: string, folder = 'inputs/motion-control') => {
    const trimmed = String(url || '').trim();
    if (!trimmed.startsWith('data:')) return trimmed;
    const res = await fetch(trimmed);
    const blob = await res.blob();
    const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const file = new File([blob], `upload-${Date.now()}.${ext}`, { type: blob.type || 'image/png' });
    return uploadFileToR2(file, folder);
  }, []);

  const handleUploadMotionVideo = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    const mime = String(file.type || '').toLowerCase();
    const ext = String(file.name.split('.').pop() || '').toLowerCase();
    const isVideo = mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv'].includes(ext);
    if (!isVideo) {
      notify('Chỉ hỗ trợ tải lên tệp video (MP4, MOV, WEBM). Không cần tải riêng audio vì video đã có sẵn âm thanh.', 'warning');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      notify(`${file.name} vượt quá 100 MB.`, 'warning');
      return;
    }

    setUploadingMedia(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      const { duration: rawDuration, aspectRatio: detectedAspectRatio } = await measureVideoMetadata(objectUrl);
      URL.revokeObjectURL(objectUrl);

      if (rawDuration > MAX_MOTION_VIDEO_SECONDS) {
        notify(
          `Video mẫu dài ${rawDuration.toFixed(1)}s — vượt quá giới hạn tối đa ${MAX_MOTION_VIDEO_SECONDS} giây, không thể tải lên.`,
          'warning',
        );
        return;
      }

      const durationSec = Math.max(1, Math.min(MAX_MOTION_VIDEO_SECONDS, Math.round(rawDuration)));
      const fallbackMime =
        ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4';
      const uploadTarget = file.type ? file : new File([file], file.name, { type: fallbackMime });
      const url = await uploadFileToR2(uploadTarget, 'inputs/motion-control');

      const nextVideoItem: ReferenceMediaItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind: 'video',
        url,
        name: file.name,
        durationSec,
      };
      setReferenceItems((prev) => [...prev.filter((item) => item.kind !== 'video'), nextVideoItem]);
      setAspectRatio(detectedAspectRatio);
      notify(`Đã tải video mẫu (${durationSec}s · ${detectedAspectRatio}).`, 'success');
    } catch (err: any) {
      notify(`Lỗi tải video mẫu: ${err?.message || err}`, 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleApplyStandardPrompt = useCallback(
    (sceneHint?: string) => {
      const generated = buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens, sceneHint);
      lastAutoPromptRef.current = generated;
      setPrompt(generated);
      notify(
        `Đã áp dụng mẫu Motion Control chuẩn (${imageTokens.join(', ') || '@image1'} + ${videoTokens.join(', ') || '@video1'}).`,
        'success',
      );
    },
    [audioTokens, imageTokens, notify, videoTokens],
  );

  const handleRender = async () => {
    if (isSubmitting || uploadingMedia) return;
    if (refImages.length === 0) {
      notify('Vui lòng tải lên ít nhất 1 Ảnh nhân vật trước khi tạo Motion Control.', 'warning');
      return;
    }
    if (refVideos.length === 0) {
      notify('Vui lòng tải lên ít nhất 1 Video mẫu chuyển động.', 'warning');
      return;
    }

    if (primaryVideoDurationSec > MAX_MOTION_VIDEO_SECONDS) {
      notify(`Video gốc dài ${primaryVideoDurationSec}s — vượt quá giới hạn tối đa ${MAX_MOTION_VIDEO_SECONDS} giây.`, 'warning');
      return;
    }

    if (!isMaxH3Selected && (primaryVideoDurationSec < 3 || primaryVideoDurationSec > MAX_MOTION_VIDEO_SECONDS)) {
      notify(`Video gốc dài ${primaryVideoDurationSec}s — Motion Control TST chỉ hỗ trợ từ 3 đến ${MAX_MOTION_VIDEO_SECONDS} giây.`, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      let freshBalance = Number(userBalance ?? 0);
      let freshProfileId = userId;
      if (freshBalance < estimatedCost) {
        const freshProfile = await getUserProfile({ force: true }).catch(() => null);
        freshBalance = Number(freshProfile?.vcoin_balance ?? freshBalance);
        freshProfileId = freshProfile?.id || userId;
        setUserBalance(freshBalance);
      }

      if (freshBalance < estimatedCost) {
        notify(`Số dư (${freshBalance} VC) chưa đủ ${estimatedCost} VC.`, 'warning');
        onNavigateView?.('topup');
        return;
      }

      if (!isMaxH3Selected) {
        if (queueStats.myVideoProcessing >= queueLimits.user.videoProcessing) {
          notify(`Bạn đang có ${queueStats.myVideoProcessing}/${queueLimits.user.videoProcessing} video đang xử lý. Vui lòng chờ hoàn tất.`, 'warning');
          return;
        }
        if (queueStats.myQueued >= queueLimits.user.queued) {
          notify(`Hàng chờ của bạn đã đạt tối đa ${queueLimits.user.queued} job.`, 'warning');
          return;
        }
      }

      const rawPrompt =
        prompt.trim() || buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens);
      // MaxH3 MiniMax H3 Max reference mode expects clean "Image 1", "Video 1", "Audio 1" tokens
      const maxH3NormalizedPrompt = rawPrompt
        .replace(/@image(\d+)\b/gi, 'Image $1')
        .replace(/@video(\d+)\b/gi, 'Video $1')
        .replace(/@audio(\d+)\b/gi, 'Audio $1');
      const finalPrompt = isMaxH3Selected ? maxH3NormalizedPrompt : rawPrompt;

      setWorkspaceTab('results');
      setMobileSubTab('results');

      if (isMaxH3Selected) {
        const uploadedImages = await Promise.all(refImages.map((r) => ensureR2Url(r.url, 'inputs/motion-control')));
        const uploadedVideos = await Promise.all(refVideos.map((r) => ensureR2Url(r.url, 'inputs/motion-control')));
        const uploadedAudios = await Promise.all(refAudios.map((r) => ensureR2Url(r.url, 'inputs/motion-control')));

        if (uploadedImages.some((u) => !u || u.startsWith('data:'))) {
          throw new Error('Không thể tải ảnh nhân vật lên R2. Vui lòng thử lại.');
        }
        if (uploadedVideos.some((u) => !u || u.startsWith('data:'))) {
          throw new Error('Không thể tải video mẫu lên R2. Vui lòng thử lại.');
        }

        const recipePayload: VideoGenerateRecipePayload = {
          recipeType: 'video_generate_recipe_v1',
          provider: 'maxh3',
          mode: 'reference',
          modelId: 'minimax-h3-max',
          prompt: finalPrompt.slice(0, MINIMAX_H3_MAX_SPEC.promptMaxChars),
          duration: String(Math.max(1, Math.min(MAX_MOTION_VIDEO_SECONDS, primaryVideoDurationSec))),
          resolution,
          promptExpansionMode,
          aspectRatio,
          pricingOptionId: buildMaxH3PricingOptionId({ modelId: 'minimax-h3-max', resolution }),
          referenceImageUrls: uploadedImages,
          referenceVideoUrls: uploadedVideos,
          ...(uploadedAudios.length > 0 ? { referenceAudioUrls: uploadedAudios } : {}),
        };

        const jobId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const enqueueRes = await enqueueServerJob({
          id: jobId,
          engine: 'MiniMax H3 Max',
          queueKind: 'video_generate',
          assetType: 'video',
          toolId: 'motion_control_gen',
          toolName: 'Motion Control · MiniMax H3 Max',
          prompt: finalPrompt,
          queuePayload: {
            ...recipePayload,
            reference_image_urls: uploadedImages,
            reference_video_urls: uploadedVideos,
            ...(uploadedAudios.length > 0 ? { reference_audio_urls: uploadedAudios } : {}),
            prompt_expansion_mode: promptExpansionMode,
            __recipePayload: recipePayload,
          },
          costVcoin: estimatedCost,
        });

        const resolvedJobId = String(enqueueRes?.job?.id || jobId);
        const optimisticJob: GeneratedImage = {
          id: resolvedJobId,
          jobId: resolvedJobId,
          url: '',
          prompt: finalPrompt,
          timestamp: Date.now(),
          updatedAt: Date.now(),
          toolId: 'motion_control_gen',
          toolName: 'Motion Control · MiniMax H3 Max',
          engine: 'MiniMax H3 Max',
          assetType: 'video',
          status: 'queued',
          userId: freshProfileId,
          queueKind: 'video_generate',
        };
        await saveImageToLocalCache(optimisticJob).catch(() => {});
        notify(`Đã gửi lệnh Motion Control · MiniMax H3 Max (${estimatedCost} Vcoin).`, 'success');
      } else {
        const stagedImg = await ensureR2Url(refImages[0].url, 'inputs/motion-control');
        const stagedVid = await ensureR2Url(refVideos[0].url, 'inputs/motion-control');
        if (!stagedImg || !stagedVid || stagedImg.startsWith('data:') || stagedVid.startsWith('data:')) {
          throw new Error('Không thể tải tệp lên Cloudflare R2. Vui lòng thử lại.');
        }

        const jobId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const queuePayload: MotionGenerateRecipePayload = {
          recipeType: 'motion_generate_recipe_v1',
          modelId: motionModel,
          prompt: finalPrompt,
          resolution: resolution.toLowerCase(),
          speed: uiSpeedToTst(speedUi),
          serverId: uiServerToTst(serverUi),
          backgroundSource: 'input_image',
          characterImage: stagedImg,
          motionVideoDataUrl: stagedVid,
          motionVideoDurationSeconds: primaryVideoDurationSec,
        };
        const enqueueRes = await enqueueServerJob({
          id: jobId,
          prompt: finalPrompt,
          toolId: feature.id,
          toolName: feature.name.en,
          engine: motionModel,
          assetType: 'video',
          costVcoin: estimatedCost,
          queueKind: 'motion_generate',
          clientPlatform: 'desktop',
          queuePayload,
        });

        const resolvedJobId = String(enqueueRes?.job?.id || jobId);
        const optimisticJob: GeneratedImage = {
          id: resolvedJobId,
          url: '',
          prompt: finalPrompt,
          timestamp: Date.now(),
          updatedAt: Date.now(),
          toolId: feature.id,
          toolName: feature.name.en,
          engine: motionModel,
          assetType: 'video',
          status: 'queued',
          userId: freshProfileId,
          queueKind: 'motion_generate',
        };
        await saveImageToLocalCache(optimisticJob).catch(() => {});
        notify(`Đã gửi lệnh Motion Control (${estimatedCost} Vcoin).`, 'success');
      }

      window.dispatchEvent(new Event('balance_updated'));
      window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
      void loadJobs();
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh Motion Control.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeResolutions = isMaxH3Selected ? MINIMAX_H3_MAX_SPEC.resolutions : ['720P', '1080P'];
  const promptMaxChars = isMaxH3Selected ? MINIMAX_H3_MAX_SPEC.promptMaxChars : 2500;

  
  return {
    feature,
    onNavigateView,
    notify,
    rawQueueStats,
    queueStats,
    queueLimits,
    referenceItems,
    setReferenceItems,
    prompt,
    setPrompt,
    motionModel,
    setMotionModel,
    resolution,
    setResolution,
    aspectRatio,
    setAspectRatio,
    promptExpansionMode,
    setPromptExpansionMode,
    speedUi,
    setSpeedUi,
    serverUi,
    setServerUi,
    settingsOpen,
    setSettingsOpen,
    isSubmitting,
    setIsSubmitting,
    uploadingMedia,
    setUploadingMedia,
    pickerOpen,
    setPickerOpen,
    userBalance,
    setUserBalance,
    userId,
    setUserId,
    allJobs,
    setAllJobs,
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
    workspaceTab,
    setWorkspaceTab,
    mobileSubTab,
    setMobileSubTab,
    panelCollapsed,
    setPanelCollapsed,
    uploadedHistoryAssets,
    setUploadedHistoryAssets,
    runtimeModels,
    setRuntimeModels,
    pricingEntries,
    setPricingEntries,
    auditionPricing,
    setAuditionPricing,
    overrides,
    setOverrides,
    providerConfig,
    setProviderConfig,
    discountConfig,
    setDiscountConfig,
    nowMs,
    setNowMs,
    refVideoAudioInputRef,
    lastAutoPromptRef,
    defaultModelAppliedRef,
    isMaxH3Selected,
    refImages,
    refVideos,
    refAudios,
    primaryVideoDurationSec,
    referenceLabels,
    promptMentions,
    imageTokens,
    videoTokens,
    audioTokens,
    loadJobs,
    videoJobs,
    hasActiveJobs,
    getMaxH3Cost,
    tstCostBreakdown,
    originalCost,
    discountActive,
    estimatedCost,
    liveMotionModelOptions,
    sessionOutputAssets,
    sessionHistoryAssets,
    ensureR2Url,
    handleUploadMotionVideo,
    handleApplyStandardPrompt,
    handleRender,
    activeResolutions,
    promptMaxChars,
  };
}

export type MotionStudioController = ReturnType<typeof useMotionStudioController>;
