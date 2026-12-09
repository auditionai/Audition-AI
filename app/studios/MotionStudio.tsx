import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
import { PromptMentionEditor, type PromptMentionItem } from '../components/PromptMentionEditor';
import { useNotification } from '../../components/NotificationSystem';
import {
  getGenerationDiscountConfig,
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
  useConcurrency,
} from '../../services/concurrencyService';
import {
  cancelGenerationJob,
  deleteImageFromStorage,
  getAllImagesFromStorage,
  saveImageToLocalCache,
  uploadFileToR2,
} from '../../services/storageService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../services/serverQueueService';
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
} from '../../services/tstCatalog';
import {
  buildMaxH3PricingOptionId,
  getMaxH3ModelSpec,
  isMaxH3VideoModel,
} from '../../shared/maxh3Models';
import { getAllowedModelsForFeature } from '../../shared/providerRouting';
import type { MotionGenerateRecipePayload, VideoGenerateRecipePayload } from '../../shared/queueRecipes';
import { Preview10AssetPickerModal, type PickerAssetItem } from '../components/AssetPickerModal';
import { Preview10ModelSelector, type Preview10ModelOption } from '../components/ModelSelector';
import { Preview10ResultDetailModal } from '../components/ResultDetailModal';
import { Preview10Select } from '../components/Select';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../components/StudioWidgets';

interface Preview10MotionStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

type ReferenceMediaItem = {
  id: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  name: string;
  durationSec?: number;
};

const MINIMAX_H3_MAX_SPEC = getMaxH3ModelSpec('minimax-h3-max');

const ASPECT_RATIO_META: Record<string, { label: string; hint: string; box: string }> = {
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

const buildUniversalMotionPrompt = (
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
    `[MOTION CONTROL & CHARACTER REPLACEMENT]`,
    `Thay thế hoàn toàn nhân vật chính trong ${vidTag} bằng nhân vật từ ${imgTag}, tái tạo chính xác toàn bộ chuyển động, vũ đạo, tư thế, nhịp độ, biểu cảm và chuyển động camera của ${vidTag}.`,
    `- Khóa nhận diện & phong cách (${imgTag} ưu tiên tuyệt đối): giữ nguyên 100% khuôn mặt, ngũ quan, mắt, kiểu tóc, màu da, tỷ lệ đầu-cơ thể, vóc dáng, trang phục, giày dép, phụ kiện và phong cách đồ họa nguyên bản (nếu là nhân vật 3D Game cách điệu thì giữ nguyên 3D Game, không biến thành người thật/anime/Pixar). Tuyệt đối không lấy mặt, tóc, hình thể hay trang phục từ ${vidTag}.`,
    `- Chuyển giao chuyển động (${vidTag}): sao chép sát từng khung hình chuyển động toàn thân, đầu, vai, tay, ngón tay, chân, trọng tâm, hướng nhìn, chớp mắt và biểu cảm môi/mặt thích ứng theo tỷ lệ cơ thể gốc của ${imgTag}; không tự thêm hoặc bỏ bớt hành động.`,
    `- Camera, bối cảnh & ánh sáng: giữ nguyên góc quay, cỡ cảnh, chuyển động camera, phối cảnh và bối cảnh gốc của ${vidTag} (không sao chép nền ảnh của ${imgTag}); hòa ánh sáng và bóng đổ tự nhiên lên nhân vật mà không làm sai lệch màu gốc.${audioLine}${extraLine}`,
    `- Chất lượng & tránh lỗi: sắc nét cao, ổn định nhận diện xuyên suốt mọi khung hình, chuyển động tóc/vải mượt; tránh biến dạng mặt/tay/ngón tay, thừa thiếu chi, đổi phong cách, nhấp nháy, bóng ma, watermark.`,
  ].join('\n');
};

const MOTION_TEMPLATES = [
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

const measureVideoDuration = (src: string): Promise<number> =>
  new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 5);
    v.onerror = () => resolve(5);
    v.src = src;
  });

export const Preview10MotionStudio: React.FC<Preview10MotionStudioProps> = ({
  feature,
  onNavigateView,
}) => {
  const { notify } = useNotification();
  const { queueStats: rawQueueStats } = useConcurrency();
  const queueStats = getProviderQueueStats(rawQueueStats, 'tst');
  const queueLimits = getProviderConcurrencyLimits('tst');

  const [referenceItems, setReferenceItems] = useState<ReferenceMediaItem[]>([]);
  const [prompt, setPrompt] = useState('');
  const [motionModel, setMotionModel] = useState<string>('minimax-h3-max');
  const [resolution, setResolution] = useState<string>('768P');
  const [duration, setDuration] = useState<number>(5);
  const [aspectRatio, setAspectRatio] = useState<string>('9:16');
  const [promptExpansionMode, setPromptExpansionMode] = useState<'disabled' | 'balanced' | 'quality'>('disabled');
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
    typeof window !== 'undefined' && window.innerWidth < 640 ? 2 : 4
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

  const handleUploadVideoOrAudioFiles = async (files: FileList) => {
    const incoming = Array.from(files);
    if (referenceItems.length + incoming.length > MINIMAX_H3_MAX_SPEC.maxReferenceFiles) {
      notify(`Tối đa ${MINIMAX_H3_MAX_SPEC.maxReferenceFiles} tệp mẫu.`, 'warning');
      return;
    }

    let vidCount = refVideos.length;
    let audCount = refAudios.length;
    let imgCount = refImages.length;

    setUploadingMedia(true);
    try {
      const added: ReferenceMediaItem[] = [];
      let detectedVideoSec: number | null = null;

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

        let durationSec: number | undefined;
        if (kind === 'video') {
          if (vidCount >= MINIMAX_H3_MAX_SPEC.maxReferenceVideos) {
            notify(`Tối đa ${MINIMAX_H3_MAX_SPEC.maxReferenceVideos} video mẫu.`, 'warning');
            continue;
          }
          if (file.size > 100 * 1024 * 1024) {
            notify(`${file.name} vượt quá 100 MB.`, 'warning');
            continue;
          }
          const objectUrl = URL.createObjectURL(file);
          durationSec = await measureVideoDuration(objectUrl);
          URL.revokeObjectURL(objectUrl);
          if (detectedVideoSec === null) detectedVideoSec = durationSec;
          vidCount += 1;
        } else if (kind === 'audio') {
          if (audCount >= MINIMAX_H3_MAX_SPEC.maxReferenceAudios) {
            notify(`Tối đa ${MINIMAX_H3_MAX_SPEC.maxReferenceAudios} tệp âm thanh mẫu.`, 'warning');
            continue;
          }
          if (file.size > 50 * 1024 * 1024) {
            notify(`${file.name} vượt quá 50 MB.`, 'warning');
            continue;
          }
          audCount += 1;
        } else {
          if (imgCount >= MINIMAX_H3_MAX_SPEC.maxReferenceImages) {
            notify(`Tối đa ${MINIMAX_H3_MAX_SPEC.maxReferenceImages} ảnh mẫu.`, 'warning');
            continue;
          }
          if (file.size > 25 * 1024 * 1024) {
            notify(`${file.name} vượt quá 25 MB.`, 'warning');
            continue;
          }
          imgCount += 1;
        }

        const url = await uploadFileToR2(uploadTarget, 'inputs/motion-control');
        if (kind === 'image') {
          setUploadedHistoryAssets((prev) => {
            const nextItem: PickerAssetItem = {
              id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              url,
              label: file.name || 'Ảnh nhân vật',
            };
            return [nextItem, ...prev.filter((p) => p.url !== url)].slice(0, 40);
          });
        }
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind,
          url,
          name: file.name,
          durationSec,
        });
      }

      if (added.length > 0) {
        setReferenceItems((prev) => [...prev, ...added]);
        if (detectedVideoSec !== null) {
          setDuration(Math.min(15, Math.max(1, detectedVideoSec)));
        }
        notify(`Đã tải lên ${added.length} tệp mẫu.`, 'success');
      }
    } catch (err: any) {
      notify(`Lỗi tải tệp mẫu: ${err?.message || err}`, 'error');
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

    if (!isMaxH3Selected && (primaryVideoDurationSec < 3 || primaryVideoDurationSec > 30)) {
      notify(`Video gốc dài ${primaryVideoDurationSec}s — Motion Control TST chỉ hỗ trợ từ 3 đến 30 giây.`, 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const freshProfile = await getUserProfile({ force: true });
      const freshBalance = Number(freshProfile?.vcoin_balance ?? userBalance);
      setUserBalance(freshBalance);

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

      const finalPrompt =
        prompt.trim() || buildUniversalMotionPrompt(imageTokens, videoTokens, audioTokens);

      setWorkspaceTab('results');
      setMobileSubTab('results');

      if (isMaxH3Selected) {
        const uploadedImages = await Promise.all(refImages.map((r) => ensureR2Url(r.url, 'inputs/motion-control')));
        const uploadedVideos = await Promise.all(refVideos.map((r) => ensureR2Url(r.url, 'inputs/motion-control')));
        const uploadedAudios = await Promise.all(refAudios.map((r) => ensureR2Url(r.url, 'inputs/motion-control')));

        const recipePayload: VideoGenerateRecipePayload = {
          recipeType: 'video_generate_recipe_v1',
          provider: 'maxh3',
          mode: 'reference',
          modelId: 'minimax-h3-max',
          prompt: finalPrompt.slice(0, MINIMAX_H3_MAX_SPEC.promptMaxChars),
          duration: String(duration),
          resolution,
          promptExpansionMode,
          aspectRatio,
          pricingOptionId: buildMaxH3PricingOptionId({ modelId: 'minimax-h3-max', resolution }),
          referenceImageUrls: uploadedImages,
          referenceVideoUrls: uploadedVideos,
          ...(uploadedAudios.length > 0 ? { referenceAudioUrls: uploadedAudios } : {}),
        };

        const jobId = `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
            __recipePayload: recipePayload,
          },
          costVcoin: estimatedCost,
        });

        const resolvedJobId = String(enqueueRes?.job?.id || jobId);
        const optimisticJob: GeneratedImage = {
          id: resolvedJobId,
          url: '',
          prompt: finalPrompt,
          timestamp: Date.now(),
          updatedAt: Date.now(),
          toolId: 'motion_control_gen',
          toolName: 'Motion Control · MiniMax H3 Max',
          engine: 'MiniMax H3 Max',
          assetType: 'video',
          status: 'queued',
          userId: freshProfile?.id || userId,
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

        const jobId = `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
          userId: freshProfile?.id || userId,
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

  return (
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col">
      <input
        ref={refVideoAudioInputRef}
        type="file"
        accept="video/*,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleUploadVideoOrAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Mobile Sub-tab Bar */}
      <div className="lg:hidden bg-[var(--pv-surface)] border-b border-[var(--pv-border)] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileSubTab('config')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'config' ? 'border-[#0ea5ad] text-[var(--pv-text)]' : 'border-transparent text-[var(--pv-muted)]'
            }`}
          >
            Cấu hình
          </button>
          <button
            type="button"
            onClick={() => setMobileSubTab('results')}
            className={`pb-1.5 text-xs font-bold border-b-2 transition-colors ${
              mobileSubTab === 'results' ? 'border-[#0ea5ad] text-[var(--pv-text)]' : 'border-transparent text-[var(--pv-muted)]'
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
        {/* LEFT CONFIG PANEL (matched to MaxH3VideoStudio reference mode) */}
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

            {/* Mode Header + Reset (MaxH3 reference mode style) */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex-1 p-0.5 rounded-full bg-[#dce4ec]">
                <div className="py-[3px] px-2.5 rounded-full text-[12px] font-semibold text-center tst-selected-soft inline-flex w-full items-center justify-center gap-1.5">
                  <span className="tst-active-dot" />
                  <span>{isMaxH3Selected ? 'Nhiều ảnh · Motion Control' : 'TST Motion Control (Dự phòng)'}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPrompt('');
                  lastAutoPromptRef.current = '';
                  setReferenceItems([]);
                  setDuration(5);
                }}
                className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <span>↺</span>
                <span>Đặt lại</span>
              </button>
            </div>

            {/* Numbered Timeline Steps */}
            <div className="flex flex-col gap-3.5">
              {/* Step 1: Mô tả Motion Control */}
              <div data-tour-id="desktop.video.prompt" className="relative flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      1
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Mô tả Motion Control</span>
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
                      <span>Chọn mẫu</span>
                    </button>
                    <span className="text-[11px] pv-mono text-[#8a98a9]">
                      {prompt.length.toLocaleString('vi-VN')} / {promptMaxChars.toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
                <PromptMentionEditor
                  value={prompt}
                  onChange={setPrompt}
                  mentions={promptMentions}
                  maxLength={promptMaxChars}
                  placeholder="Tải ảnh nhân vật & video mẫu ở Bước 2 — hệ thống tự gắn tag @image1, @video1 và điền mẫu Motion Control chuẩn..."
                  extraActions={
                    <button
                      type="button"
                      onClick={() => handleApplyStandardPrompt()}
                      className="px-2.5 py-0.5 rounded-full bg-[#0ea5ad] text-white text-[10.5px] font-bold hover:bg-[#0891b2] transition cursor-pointer"
                    >
                      ✨ Mẫu Motion chuẩn
                    </button>
                  }
                />
              </div>

              {/* Step 2: Tệp mẫu (MaxH3 reference mode UI) */}
              <div data-tour-id="desktop.video.upload" className="relative space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#b8c6d2] bg-[#f3f6f9] text-[#4e687b] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      2
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">
                      Tệp mẫu ({referenceItems.length}/{MINIMAX_H3_MAX_SPEC.maxReferenceFiles})
                    </span>
                  </div>
                  <span className="text-xs text-[#8a98a9]">Bắt buộc</span>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={uploadingMedia || referenceItems.length >= MINIMAX_H3_MAX_SPEC.maxReferenceFiles}
                    onClick={() => setPickerOpen(true)}
                    className="w-full min-h-[66px] px-4 py-2 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="text-left">
                      <div className="text-[13px] font-medium text-[#263043]">
                        {uploadingMedia ? 'Đang tải tệp mẫu...' : '+ Chọn / Tải ảnh nhân vật'}
                      </div>
                      <div className="text-[11px] text-[#8a98a9]">
                        Tối đa 9 ảnh từ máy hoặc kho lịch sử (tự gắn Image 1, Image 2...)
                      </div>
                    </div>
                    <span className="text-xl font-light text-[#4e687b]">+</span>
                  </button>

                  <button
                    type="button"
                    disabled={uploadingMedia || referenceItems.length >= MINIMAX_H3_MAX_SPEC.maxReferenceFiles}
                    onClick={() => refVideoAudioInputRef.current?.click()}
                    className="w-full min-h-[66px] px-4 py-2 rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="text-left">
                      <div className="text-[13px] font-medium text-[#263043]">
                        {uploadingMedia ? 'Đang tải tệp mẫu...' : '+ Tải video chuyển động / âm thanh mẫu'}
                      </div>
                      <div className="text-[11px] text-[#8a98a9]">
                        {isMaxH3Selected
                          ? 'Tối đa 3 video, 3 audio từ máy (tự gắn Video 1, Audio 1...)'
                          : 'Video mẫu 3–30 giây (TST dùng Image 1 + Video 1)'}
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
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/75 text-white text-[8.5px] font-bold">
                            {referenceLabels[idx]}
                            {item.kind === 'video' && item.durationSec ? ` · ${item.durationSec}s` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReferenceItems((prev) => prev.filter((r) => r.id !== item.id))}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white text-[10px] flex items-center justify-center cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {!isMaxH3Selected && (refImages.length > 1 || refVideos.length > 1) && (
                    <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      Model TST dự phòng chỉ sử dụng <b>Image 1</b> làm ảnh nhân vật và <b>Video 1</b> làm video chuyển động.
                    </div>
                  )}
                </div>
              </div>

              {/* Step 3: Model AI + Độ phân giải + AI viết lại mô tả */}
              <div data-tour-id="desktop.video.model" className="relative space-y-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="relative w-5 h-5 mr-0.5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Model AI</span>
                  {isMaxH3Selected && (
                    <span className="h-6 px-2.5 rounded-full bg-[#e0f2fe] border border-[#bae6fd] text-[#0369a1] text-[11px] font-bold inline-flex items-center">
                      Tạo video trong {MINIMAX_H3_MAX_SPEC.etaLabel}
                    </span>
                  )}
                  {discountActive && discountConfig && (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#92400e] text-[11px] font-bold inline-flex items-center gap-1">
                      Giảm đến {discountConfig.discountPercent}%
                    </span>
                  )}
                  {isMaxH3Selected && MINIMAX_H3_MAX_SPEC.hasAudio && (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#a54b08] text-[11px] font-bold inline-flex items-center">
                      Có Audio
                    </span>
                  )}
                </div>

                <Preview10ModelSelector
                  value={motionModel}
                  options={liveMotionModelOptions}
                  onChange={setMotionModel}
                />

                {/* Độ phân giải (MaxH3 style) */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                      Độ phân giải
                    </span>
                    <span className="text-[11px] font-semibold text-[#076f77] pv-mono">
                      {resolution === '1080P'
                        ? 'Full HD'
                        : resolution === '768P' || resolution === '720P'
                          ? 'HD'
                          : resolution === '480P'
                            ? 'SD'
                            : resolution}
                    </span>
                  </div>
                  <div
                    className={`grid gap-1.5 p-1 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] ${
                      activeResolutions.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                    }`}
                  >
                    {activeResolutions.map((r) => {
                      const active = resolution === r;
                      const qualityHint =
                        r === '1080P' ? 'Full HD' : r === '768P' || r === '720P' ? 'HD' : r === '480P' ? 'Tiêu chuẩn' : '';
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

                {/* AI viết lại mô tả (MiniMax H3 Max only) */}
                {isMaxH3Selected && MINIMAX_H3_MAX_SPEC.promptExpansionModes && (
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
                      {MINIMAX_H3_MAX_SPEC.promptExpansionModes.map((opt) => {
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

              {/* Step 4: Tỷ lệ & Thời lượng (MiniMax H3 Max) OR Tùy chỉnh TST (Fallback) */}
              {isMaxH3Selected ? (
                <div className="relative space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center">
                      <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                        4
                      </span>
                      <span className="text-sm font-medium text-[#4e687b]">Tỷ lệ &amp; Thời lượng</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#e6f7f8] border border-[#0ea5ad]/25 text-[11px] font-bold text-[#076f77] pv-mono">
                      {aspectRatio} · {duration}s
                    </span>
                  </div>

                  {/* Tỷ lệ khung hình */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                        Tỷ lệ khung hình
                      </span>
                      <span className="text-[11px] font-medium text-[#64748b]">
                        {ASPECT_RATIO_META[aspectRatio]?.hint || aspectRatio}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-1 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe]">
                      {MINIMAX_H3_MAX_SPEC.aspectRatios.map((ar) => {
                        const active = aspectRatio === ar;
                        const meta = ASPECT_RATIO_META[ar] || { label: ar, hint: ar, box: 'w-3.5 h-3.5' };
                        return (
                          <button
                            key={ar}
                            type="button"
                            onClick={() => setAspectRatio(ar)}
                            className={`py-1.5 px-1.5 rounded-lg border transition-all cursor-pointer flex flex-col gap-1 items-center justify-center ${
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

                  {/* Thời lượng slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                        Thời lượng
                      </span>
                      <span className="text-[11px] font-semibold text-[#076f77]">{duration} giây</span>
                    </div>
                    <div className="rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] px-3 py-2">
                      <input
                        type="range"
                        aria-label="Thời lượng (giây)"
                        min={MINIMAX_H3_MAX_SPEC.durationMin ?? 1}
                        max={MINIMAX_H3_MAX_SPEC.durationMax ?? 15}
                        step={1}
                        value={duration}
                        onChange={(e) => setDuration(Number(e.target.value))}
                        className="w-full h-1.5 accent-[#22D3EE] cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-[#8a98a9] mt-1">
                        <span>{MINIMAX_H3_MAX_SPEC.durationMin}s</span>
                        <span>{MINIMAX_H3_MAX_SPEC.durationMax}s</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border-t border-[#cfd9e2] pt-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((p) => !p)}
                    className="w-full flex items-center justify-between text-[13px] font-medium text-[#263043]"
                  >
                    <span className="flex items-center gap-2">
                      <PvIcon name="settings" previewId="preview10" size={15} className="text-[#4e687b]" />
                      <span>Tùy chỉnh thêm (TST)</span>
                    </span>
                    <PvIcon name="chevronDown" previewId="preview10" size={15} className={settingsOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
                  </button>
                  {settingsOpen && (
                    <div className="grid grid-cols-2 gap-2.5 pt-2.5">
                      <Preview10Select
                        label="Máy chủ"
                        value={serverUi}
                        placement="up"
                        onChange={setServerUi}
                        options={[
                          { value: 'VIP 2', label: 'VIP 2', badge: 'Ổn định' },
                          { value: 'VIP 1', label: 'VIP 1', badge: 'Nhanh' },
                        ]}
                      />
                      <Preview10Select
                        label="Tốc độ"
                        value={speedUi}
                        placement="up"
                        onChange={(val) => setSpeedUi(val as any)}
                        options={[
                          { value: 'Nhanh', label: 'Nhanh', badge: 'Ưu tiên' },
                          { value: 'Tiết kiệm', label: 'Tiết kiệm', badge: 'Giá rẻ' },
                        ]}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div data-tour-id="desktop.video.generate" className="sticky bottom-[61px] lg:static z-20 p-4 lg:px-5 lg:py-3 border-t border-[#cfd9e2] bg-[#f3f6f9] space-y-2">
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
              <PvIcon name="film" previewId="preview10" size={18} />
              <span>
                {uploadingMedia
                  ? 'Đang tải tệp mẫu...'
                  : isSubmitting
                    ? 'Đang gửi lệnh Motion Control...'
                    : 'Tạo video'}
              </span>
              {!isSubmitting && !uploadingMedia && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                  {estimatedCost} Vcoin
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* RIGHT WORKSPACE AREA */}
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

            const gridStyle: React.CSSProperties = {
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(6, gridCols))}, minmax(0, 1fr))`,
            };

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  {workspaceTab === 'templates' && (
                    <div className="lg:hidden w-full flex items-center justify-between gap-2 pb-1">
                      <span className="text-sm font-extrabold text-[var(--pv-text)]">Chọn mẫu Motion Control</span>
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

                    {workspaceTab === 'results' && (
                      <div className="inline-flex flex-wrap items-center p-0.5 gap-0.5 rounded-full bg-[#f3f6f9] border border-[#cfd9e2]">
                        {[
                          { id: 'all' as const, label: 'Tất cả', count: videoJobs.length },
                          { id: 'completed' as const, label: 'Hoàn thành', count: completedJobs.length },
                          { id: 'processing' as const, label: 'Đang xử lý', count: Math.max(processingJobs.length, queueStats.myVideoProcessing) },
                          { id: 'failed' as const, label: 'Lỗi', count: failedJobs.length },
                        ].map((pill) => {
                          const active = statusFilter === pill.id;
                          return (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setStatusFilter(pill.id)}
                              className={`px-2.5 py-[3px] rounded-full text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                                active ? 'bg-[#d6f0f3] text-[#076f77]' : 'text-[#4e687b] hover:text-[#263043]'
                              }`}
                            >
                              <span>{pill.label}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/70 font-semibold">{pill.count}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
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
                      className={`h-[30px] px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                        selectMode
                          ? 'bg-[#d6f0f3] border-[#076f77]/40 text-[#076f77]'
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

                {workspaceTab === 'templates' ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {MOTION_TEMPLATES.map((tpl) => (
                      <div key={tpl.title} className="rounded-2xl bg-[#fcfdfe] border border-[#cfd9e2] p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#263043]">{tpl.title}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#d6f0f3] text-[#076f77]">
                              {tpl.resolution}
                            </span>
                          </div>
                          <p className="text-xs text-[#4e687b] leading-relaxed">{tpl.summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleApplyStandardPrompt(tpl.sceneHint);
                            if (activeResolutions.includes(tpl.resolution)) {
                              setResolution(tpl.resolution);
                            }
                            setWorkspaceTab('results');
                            setMobileSubTab('config');
                          }}
                          className="w-full py-2 rounded-xl bg-[#d6f0f3] hover:bg-[#bae6fd] text-[#076f77] text-xs font-bold transition-colors cursor-pointer"
                        >
                          Dùng kịch bản này
                        </button>
                      </div>
                    ))}
                  </div>
                ) : workspaceTab === 'uploads' ? (
                  <Preview10UploadedAssetsGrid
                    gridCols={gridCols}
                    onUploadClick={() => setPickerOpen(true)}
                    items={referenceItems.map((item, idx) => ({
                      id: item.id,
                      url: item.url,
                      label: `${referenceLabels[idx]}${item.durationSec ? ` (${item.durationSec}s)` : ''}`,
                      kind: item.kind === 'video' ? ('video' as const) : ('image' as const),
                      timestamp: Date.now(),
                    }))}
                    onUse={() => {
                      setMobileSubTab('config');
                      notify('Tệp đang sẵn sàng trong bảng cấu hình!', 'success');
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
                            const isFailed = job.status === 'failed';
                            const isSelected = selectedIds.includes(job.id);

                            if (isProcessing) {
                              return (
                                <Preview10ProcessingJobCard
                                  key={job.id}
                                  job={job}
                                  aspectClass="aspect-square"
                                  onCancel={(id) => {
                                    void cancelGenerationJob(id).then(() => {
                                      notify('Đã hủy job Motion Control.', 'info');
                                      void loadJobs();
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
                                      prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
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

                                  {selectMode && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedIds((prev) =>
                                          prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
                                        );
                                      }}
                                      className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold ${
                                        isSelected
                                          ? 'bg-[#076f77] border-[#076f77] text-white'
                                          : 'bg-white/85 border-[#cfd9e2] text-[#263043]'
                                      }`}
                                    >
                                      {isSelected ? '✓' : ''}
                                    </button>
                                  )}
                                </div>

                                <div className="p-3 flex items-center justify-between gap-2 border-t border-[#cfd9e2] bg-[#fcfdfe]">
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#263043] truncate">
                                      {job.prompt || 'Motion Control'}
                                    </div>
                                    <div className="text-[10px] text-[#8a98a9]">
                                      {new Date(job.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                      {job.engine ? ` · ${job.engine}` : ''}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {job.url && (
                                      <a
                                        href={job.url}
                                        download={`motion-${job.id}.mp4`}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        title="Tải xuống"
                                        className="w-7 h-7 rounded-lg border border-[#cfd9e2] bg-[#f3f6f9] hover:bg-[#d6f0f3] text-[#4e687b] hover:text-[#076f77] flex items-center justify-center"
                                      >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void deleteImageFromStorage(job.id, userId, job.url).then(() => {
                                          setAllJobs((prev) => prev.filter((x) => x.id !== job.id));
                                          notify(isFailed ? 'Đã xóa job lỗi.' : 'Đã xóa video.', 'info');
                                        });
                                      }}
                                      title="Xóa"
                                      className="w-7 h-7 rounded-lg border border-[#cfd9e2] bg-[#f3f6f9] hover:bg-[#fef2f2] text-[#4e687b] hover:text-[#dc2626] flex items-center justify-center text-xs"
                                    >
                                      ×
                                    </button>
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
                  <div className="flex-1 min-h-[340px] flex flex-col items-center justify-center text-center p-6">
                    <div className="w-20 h-20 rounded-full bg-[#d6f0f3] border border-[#076f77]/30 text-[#076f77] flex items-center justify-center mb-5">
                      <PvIcon name="film" previewId="preview10" size={36} />
                    </div>
                    <h3 className="pv-display text-base font-semibold text-[#263043] mb-2">Chưa có video nào</h3>
                    <p className="text-sm text-[#4e687b]">
                      Tải lên ảnh nhân vật và video chuyển động mẫu ở bên trái — hệ thống sẽ tự gắn tag @image1, @video1 vào prompt Motion Control chuẩn.
                    </p>
                    <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
                      <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                      <p className="text-[12.5px] leading-5 text-[#4e687b]">
                        Chọn <b>MiniMax H3 Max</b> (chế độ nhiều ảnh) để khóa nhận diện 3D Game &amp; giữ âm thanh gốc, hoặc chọn <b>TST Motion Control</b> dự phòng.
                      </p>
                      <div className="flex items-center gap-4 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new Event('pv10:open-guide-video'))}
                          className="font-semibold text-[#076f77] hover:underline flex items-center gap-1"
                        >
                          <PvIcon name="play" previewId="preview10" size={12} />
                          <span>Xem video · 1:09</span>
                        </button>
                      </div>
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
          notify('Đã nạp lại prompt để bạn tạo lại.', 'info');
        }}
        onDelete={async (job) => {
          await deleteImageFromStorage(job.id, userId, job.url).catch(() => {});
          setAllJobs((prev) => prev.filter((x) => x.id !== job.id));
          notify('Đã xóa video.', 'info');
        }}
      />

      <Preview10AssetPickerModal
        isOpen={pickerOpen}
        title="Chọn ảnh nhân vật (tối đa 9 ảnh)"
        maxSelect={MINIMAX_H3_MAX_SPEC.maxReferenceImages}
        outputItems={sessionOutputAssets}
        historyItems={sessionHistoryAssets}
        initialSelected={refImages.map((r) => r.url)}
        onClose={() => setPickerOpen(false)}
        onConfirm={async (selectedUrls, newlyUploaded) => {
          setPickerOpen(false);
          setUploadingMedia(true);
          try {
            const uploadedUrlMap = new Map<string, string>();
            if (newlyUploaded.length > 0) {
              const syncedItems = await Promise.all(
                newlyUploaded.map(async (item) => {
                  const r2Url = await ensureR2Url(item.url, 'inputs/motion-control');
                  uploadedUrlMap.set(item.url, r2Url);
                  return { ...item, url: r2Url };
                }),
              );
              setUploadedHistoryAssets((prev) => {
                const existingUrls = new Set(syncedItems.map((s) => s.url));
                return [...syncedItems, ...prev.filter((p) => !existingUrls.has(p.url))].slice(0, 40);
              });
            }

            if (selectedUrls.length === 0) return;

            const nonImages = referenceItems.filter((r) => r.kind !== 'image');
            const remainingSlots = Math.max(0, MINIMAX_H3_MAX_SPEC.maxReferenceFiles - nonImages.length);
            const targetUrls = selectedUrls.slice(0, Math.min(MINIMAX_H3_MAX_SPEC.maxReferenceImages, remainingSlots));
            const uploadedImages = await Promise.all(
              targetUrls.map(async (u, idx) => ({
                id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
                kind: 'image' as const,
                url: uploadedUrlMap.get(u) || (await ensureR2Url(u, 'inputs/motion-control')),
                name: `Image ${idx + 1}`,
              })),
            );
            setReferenceItems([...uploadedImages, ...nonImages]);
            notify(`Đã chọn ${uploadedImages.length} ảnh nhân vật.`, 'success');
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
