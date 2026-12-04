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
import { Preview10ModelSelector, type ModelProviderKey, type Preview10ModelOption } from '../components/Preview10ModelSelector';
import { Preview10ResultDetailModal } from '../components/Preview10ResultDetailModal';
import {
  Preview10VideoTemplateModal,
  type VideoTemplateItem,
} from '../components/Preview10VideoTemplateModal';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../components/Preview10StudioWidgets';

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

const PROMPT_PRESETS = [
  {
    label: 'Đồ uống',
    prompt: 'Cận cảnh ly cà phê sữa đá trên bàn gỗ, ánh nắng sớm xiên qua cửa sổ, hơi lạnh đọng trên thành ly, máy quay tiến chậm.',
  },
  {
    label: 'Phong cảnh',
    prompt: 'Toàn cảnh ruộng bậc thang Mù Cang Chải buổi sớm mai, sương mù bảng lảng trôi qua thung lũng, ánh nắng vàng dịu, flycam bay chậm.',
  },
  {
    label: 'Con vật',
    prompt: 'Chú mèo mướp nằm cuộn tròn bên cửa sổ ngắm mưa rơi, ánh sáng ấm áp trong phòng, chuyển động lông mềm mại tự nhiên.',
  },
  {
    label: 'Sản phẩm',
    prompt: 'Chai nước hoa thủy tinh sang trọng xoay chậm trên bệ đá cẩm thạch đen, giọt nước bắn nhẹ, ánh sáng studio cao cấp.',
  },
];

const ASPECT_RATIO_OPTIONS = [
  { id: '16:9', label: '16:9 Ngang' },
  { id: '9:16', label: '9:16 Dọc' },
  { id: '1:1', label: '1:1 Vuông' },
];

const MODE_LABELS: Record<MaxH3VideoMode, string> = {
  text: 'Từ chữ',
  image: 'Từ 1 ảnh',
  reference: 'Nhiều ảnh',
};

export const Preview10MaxH3VideoStudio: React.FC<Preview10MaxH3VideoStudioProps> = ({
  feature,
  onNavigateToFeature,
  onNavigateView,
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

  const [workspaceTab, setWorkspaceTab] = useState<'templates' | 'results' | 'uploads'>('results');
  const [mobileSubTab, setMobileSubTab] = useState<'config' | 'results'>('config');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [userBalance, setUserBalance] = useState<number>(0);

  const [auditionPricing, setAuditionPricing] = useState<ModelPricing[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [liveModelMeta, setLiveModelMeta] = useState<Record<string, { available?: boolean; livePerVideoVnd?: number | null }>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [allJobs, setAllJobs] = useState<GeneratedImage[]>([]);
  const [resultFilter, setResultFilter] = useState<'all' | 'completed' | 'processing'>('all');
  const [selectedJob, setSelectedJob] = useState<GeneratedImage | null>(null);
  const [activeTemplate, setActiveTemplate] = useState<VideoTemplateItem | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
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
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      void refreshJobs();
    }, 4000);
    const onQueueSubmitted = () => void refreshJobs();
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onQueueSubmitted);
    };
  }, [refreshJobs]);

  // Sync defaults when switching model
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
  }, [spec]); // eslint-disable-line react-hooks/exhaustive-deps

  // Enforce LTX 2.5 Fast duration <= 10s when 1440p/2160p or 48/50fps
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
          disabled: meta?.available === false,
        };
      }),
    [getCostForModel, liveModelMeta, visibleSpecs],
  );

  const estimatedCost = useMemo(() => {
    const base = getCostForModel(selectedModelId, resolution);
    if (discountConfig?.isActive && discountConfig.discountPercent > 0) {
      const applies = discountConfig.appliesTo === 'all' || discountConfig.appliesTo === 'video';
      const activeTime =
        Date.parse(discountConfig.startTime || '') <= nowMs &&
        Date.parse(discountConfig.endTime || '') > nowMs;
      if (applies && activeTime) {
        return Math.max(1, Math.floor((base * (100 - discountConfig.discountPercent)) / 100));
      }
    }
    return base;
  }, [discountConfig, getCostForModel, nowMs, resolution, selectedModelId]);

  const videoJobs = useMemo(
    () =>
      allJobs.filter(
        (j) =>
          j.assetType === 'video' &&
          (j.toolId === 'video_maxh3_gen' || MAXH3_VIDEO_MODEL_SPECS.some((m) => String(j.engine || '').toLowerCase().includes(m.name.toLowerCase()))),
      ),
    [allJobs],
  );

  const completedJobs = useMemo(
    () => videoJobs.filter((j) => j.status === 'completed' || !j.status),
    [videoJobs],
  );
  const processingJobs = useMemo(
    () => videoJobs.filter((j) => j.status === 'queued' || j.status === 'processing'),
    [videoJobs],
  );

  const filteredResults = useMemo(() => {
    if (resultFilter === 'completed') return completedJobs;
    if (resultFilter === 'processing') return processingJobs;
    return videoJobs;
  }, [completedJobs, processingJobs, resultFilter, videoJobs]);

  const groupedResults = useMemo(() => groupItemsByDate(filteredResults), [filteredResults]);

  const insertTokenAtCursor = useCallback((token: string) => {
    const el = promptInputRef.current;
    if (!el) {
      setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${token}` : token));
      return;
    }
    const start = el.selectionStart ?? prompt.length;
    const end = el.selectionEnd ?? prompt.length;
    const before = prompt.slice(0, start);
    const after = prompt.slice(end);
    const needsSpaceBefore = before.length > 0 && !/\s$/.test(before);
    const needsSpaceAfter = after.length > 0 && !/^\s/.test(after);
    const inserted = `${needsSpaceBefore ? ' ' : ''}${token}${needsSpaceAfter ? ' ' : ''}`;
    const next = `${before}${inserted}${after}`;
    setPrompt(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = before.length + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  }, [prompt]);

  const handleUploadSingleFrame = async (file: File, target: 'start' | 'end') => {
    if (file.size > 25 * 1024 * 1024) {
      notify('Ảnh vượt quá giới hạn 25 MB của MaxH3.', 'warning');
      return;
    }
    setUploadingMedia(true);
    try {
      const url = await uploadFileToR2(file, 'inputs/maxh3');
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
        const kind: 'image' | 'video' | 'audio' = mime.startsWith('video/')
          ? 'video'
          : mime.startsWith('audio/')
            ? 'audio'
            : 'image';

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

        const url = await uploadFileToR2(file, 'inputs/maxh3-ref');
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

  const canSubmit = useMemo(() => {
    if (isSubmitting || uploadingMedia) return false;
    if (liveModelMeta[selectedModelId]?.available === false) return false;
    if (!prompt.trim()) return false;
    if (mode === 'image' && !startFrameUrl) return false;
    if (mode === 'reference' && referenceItems.length === 0) return false;
    return true;
  }, [isSubmitting, liveModelMeta, mode, prompt, referenceItems.length, selectedModelId, startFrameUrl, uploadingMedia]);

  const handleSubmit = async () => {
    if (!canSubmit) return;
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
        ...(!spec.aspectRatioOnlyInTextMode || mode === 'text' ? { aspectRatio } : {}),
        pricingOptionId: buildMaxH3PricingOptionId({ modelId: selectedModelId, resolution }),
        ...(mode === 'image' && startFrameUrl ? { keyframeImage: startFrameUrl } : {}),
        ...(mode === 'image' && spec.supportsEndFrame && endFrameUrl ? { endFrameImage: endFrameUrl } : {}),
        ...(mode === 'reference' && refImages.length ? { referenceImageUrls: refImages } : {}),
        ...(mode === 'reference' && refVideos.length ? { referenceVideoUrls: refVideos } : {}),
        ...(mode === 'reference' && refAudios.length ? { referenceAudioUrls: refAudios } : {}),
      };

      const job = await enqueueServerJob({
        id: crypto.randomUUID(),
        engine: spec.name,
        queueKind: 'video_generate',
        assetType: 'video',
        toolId: 'video_maxh3_gen',
        toolName: `Tạo Video AI (MaxH3 · ${spec.name})`,
        prompt: prompt.trim(),
        queuePayload: {
          ...recipePayload,
          __recipePayload: recipePayload,
        },
        costVcoin: estimatedCost,
      });

      if (job) {
        await saveImageToLocalCache(job);
      }
      setWorkspaceTab('results');
      setMobileSubTab('results');
      notify(`Đã đưa video ${spec.name} vào hàng đợi MaxH3.`, 'success');
      void refreshJobs();
    } catch (err: any) {
      notify(err?.message || 'Không thể tạo video MaxH3.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      await cancelGenerationJob(jobId);
      notify('Đã hủy đơn và hoàn Vcoin.', 'info');
      void refreshJobs();
    } catch (err: any) {
      notify(err?.message || 'Không thể hủy đơn.', 'error');
    }
  };

  const handleDeleteJob = async (job: GeneratedImage) => {
    try {
      await deleteImageFromStorage(job.id);
      if (selectedJob?.id === job.id) setSelectedJob(null);
      void refreshJobs();
    } catch {
      // ignore
    }
  };

  const showAspectRatio = !spec.aspectRatioOnlyInTextMode || mode === 'text';

  return (
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col lg:flex-row">
      {/* Mobile Sub-tab Switcher */}
      <div className="lg:hidden sticky top-0 z-20 flex items-center gap-2 px-3 py-2 border-b border-[var(--pv-border)] bg-[var(--pv-surface)]">
        <button
          type="button"
          onClick={() => setMobileSubTab('config')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
            mobileSubTab === 'config'
              ? 'bg-[var(--pv-accent)] text-[#04212a]'
              : 'text-[var(--pv-muted)] bg-[var(--pv-panel)]'
          }`}
        >
          Thiết lập MaxH3
        </button>
        <button
          type="button"
          onClick={() => setMobileSubTab('results')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
            mobileSubTab === 'results'
              ? 'bg-[var(--pv-accent)] text-[#04212a]'
              : 'text-[var(--pv-muted)] bg-[var(--pv-panel)]'
          }`}
        >
          Kết quả ({videoJobs.length})
        </button>
      </div>

      {/* Left Control Panel */}
      <aside
        className={`${
          mobileSubTab === 'config' ? 'flex' : 'hidden lg:flex'
        } flex-col shrink-0 border-r border-[var(--pv-border)] bg-[var(--pv-surface)] transition-all duration-200 ${
          panelCollapsed ? 'lg:w-[56px]' : 'w-full lg:w-[390px] xl:w-[410px]'
        }`}
      >
        {panelCollapsed ? (
          <div className="p-2 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setPanelCollapsed(false)}
              className="w-9 h-9 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] flex items-center justify-center text-[var(--pv-text)] hover:border-[var(--pv-accent)]"
              title="Mở bảng thiết lập"
            >
              <PvIcon name="chevronRight" previewId="preview10" className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[var(--pv-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="pv-display text-sm font-extrabold text-[var(--pv-text)] truncate">
                    {feature.name.vi}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                    MAXH3
                  </span>
                </div>
                <p className="text-[11px] text-[var(--pv-muted)] truncate mt-0.5">
                  {spec.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanelCollapsed(true)}
                className="hidden lg:flex w-8 h-8 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] items-center justify-center text-[var(--pv-muted)] hover:text-[var(--pv-text)]"
                title="Thu gọn"
              >
                <PvIcon name="close" previewId="preview10" className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 1. Model Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    1. Mẫu AI (MaxH3)
                  </label>
                  <span className="text-[11px] font-semibold text-[var(--pv-accent-deep)]">
                    {spec.etaLabel}
                  </span>
                </div>
                <Preview10ModelSelector
                  options={modelOptions}
                  value={selectedModelId}
                  onChange={(id) => setSelectedModelId(id as MaxH3ModelSpec['id'])}
                />
              </div>

              {/* 2. Mode Tabs */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                  2. Cách tạo
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]">
                  {spec.modes.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`py-2 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        mode === m
                          ? 'bg-[var(--pv-accent)] text-[#04212a] shadow-sm'
                          : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                      }`}
                    >
                      {MODE_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Upload Slots by Mode */}
              {mode === 'image' && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/70 p-2.5 text-[11px] text-[var(--pv-muted)] leading-relaxed">
                    {spec.supportsEndFrame
                      ? 'Ảnh của bạn là khung hình mở đầu; có thể thêm ảnh kết thúc.'
                      : 'Ảnh của bạn là khung hình mở đầu của video.'}
                    {spec.id !== 'minimax-h3-max' && ' Muốn đưa nhiều tệp mẫu, đổi sang mẫu MiniMax H3 Max.'}
                  </div>

                  {/* Start Frame (Required) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[var(--pv-text)]">
                        Ảnh bắt đầu <span className="text-rose-500">(bắt buộc)</span>
                      </span>
                      {startFrameUrl && (
                        <button
                          type="button"
                          onClick={() => setStartFrameUrl(null)}
                          className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                        >
                          Xóa ảnh
                        </button>
                      )}
                    </div>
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
                    {startFrameUrl ? (
                      <div className="relative rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-black/20">
                        <img src={startFrameUrl} alt="Ảnh bắt đầu" className="w-full h-36 object-cover" />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/70 text-cyan-300">
                          @image1
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={uploadingMedia}
                        onClick={() => startInputRef.current?.click()}
                        className="w-full rounded-2xl border border-dashed border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[var(--pv-accent)] p-4 text-center transition cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[var(--pv-text)]">
                          {uploadingMedia ? 'Đang tải lên...' : '+ Chọn ảnh bắt đầu'}
                        </div>
                        <div className="text-[10.5px] text-[var(--pv-muted)] mt-1">
                          JPG, PNG, WEBP · Tối đa 25 MB
                        </div>
                      </button>
                    )}
                  </div>

                  {/* End Frame (Optional - Kling V3 Pro & LTX 2.5 Fast) */}
                  {spec.supportsEndFrame && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[var(--pv-text)]">
                          Ảnh kết thúc <span className="text-[var(--pv-muted)] font-normal">(không bắt buộc)</span>
                        </span>
                        {endFrameUrl && (
                          <button
                            type="button"
                            onClick={() => setEndFrameUrl(null)}
                            className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                          >
                            Xóa ảnh
                          </button>
                        )}
                      </div>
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
                      {endFrameUrl ? (
                        <div className="relative rounded-2xl overflow-hidden border border-[var(--pv-border)] bg-black/20">
                          <img src={endFrameUrl} alt="Ảnh kết thúc" className="w-full h-32 object-cover" />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/70 text-amber-300">
                            End Frame
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={uploadingMedia}
                          onClick={() => endInputRef.current?.click()}
                          className="w-full rounded-2xl border border-dashed border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[var(--pv-accent)] p-3 text-center transition cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[var(--pv-text)]">+ Chọn ảnh kết thúc</div>
                          <div className="text-[10.5px] text-[var(--pv-muted)] mt-0.5">
                            Video sẽ chuyển mượt tới khung hình này
                          </div>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {mode === 'reference' && spec.supportsReferenceFiles && (
                <div className="space-y-2.5">
                  <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)]/70 p-2.5 text-[11px] text-[var(--pv-muted)] leading-relaxed">
                    Đưa tới <b>9 ảnh</b>, <b>3 video</b> và <b>3 âm thanh</b> mẫu (tối đa 12 tệp). Trong mô tả hãy gọi là <b>Image 1</b>, <b>Image 2</b>… (<b>Video 1</b>, <b>Audio 1</b>) theo thứ tự tải lên.
                  </div>

                  <input
                    ref={refInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) void handleUploadReferenceFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />

                  <button
                    type="button"
                    disabled={uploadingMedia || referenceItems.length >= spec.maxReferenceFiles}
                    onClick={() => refInputRef.current?.click()}
                    className="w-full rounded-2xl border border-dashed border-[var(--pv-border)] bg-[var(--pv-panel)] hover:border-[var(--pv-accent)] p-3.5 text-center transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="text-xs font-bold text-[var(--pv-text)]">
                      {uploadingMedia ? 'Đang tải tệp mẫu...' : `+ Chọn tệp mẫu (${referenceItems.length}/${spec.maxReferenceFiles})`}
                    </div>
                    <div className="text-[10.5px] text-[var(--pv-muted)] mt-1">
                      Ảnh ≤ 25 MB · Video ≤ 100 MB (2–15s) · Audio ≤ 50 MB (2–15s)
                    </div>
                  </button>

                  {referenceItems.length > 0 && (
                    <div className="grid grid-cols-3 gap-2">
                      {referenceItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className="relative rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] overflow-hidden group"
                        >
                          {item.kind === 'image' ? (
                            <img src={item.url} alt={item.name} className="w-full h-20 object-cover" />
                          ) : item.kind === 'video' ? (
                            <video src={item.url} className="w-full h-20 object-cover" muted />
                          ) : (
                            <div className="w-full h-20 flex flex-col items-center justify-center px-1 text-center">
                              <PvIcon name="sparkles" previewId="preview10" className="w-5 h-5 text-[var(--pv-accent)]" />
                              <span className="text-[10px] text-[var(--pv-muted)] truncate w-full mt-1">{item.name}</span>
                            </div>
                          )}
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[9.5px] font-extrabold text-white">
                            {referenceLabels[idx]}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReferenceItems((prev) => prev.filter((r) => r.id !== item.id))}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white text-[11px] flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                            title="Xóa"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 4. Prompt */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    3. Mô tả cảnh quay
                  </label>
                  <span className="text-[10.5px] pv-mono text-[var(--pv-muted)]">
                    {prompt.length.toLocaleString('vi-VN')} / {spec.promptMaxChars.toLocaleString('vi-VN')}
                  </span>
                </div>
                <textarea
                  ref={promptInputRef}
                  rows={4}
                  maxLength={spec.promptMaxChars}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Cận cảnh ly cà phê sữa đá trên bàn gỗ, ánh nắng sớm xiên qua cửa sổ, máy quay tiến chậm."
                  className="tst-input w-full rounded-2xl p-3 text-xs leading-relaxed resize-y"
                />

                {/* Clickable reference chips */}
                {((mode === 'image' && startFrameUrl) || (mode === 'reference' && referenceLabels.length > 0)) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10.5px] font-bold text-[var(--pv-muted)]">Chèn nhanh:</span>
                    {mode === 'image' && startFrameUrl && (
                      <button
                        type="button"
                        onClick={() => insertTokenAtCursor('@image1')}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/30 cursor-pointer"
                      >
                        +@image1
                      </button>
                    )}
                    {mode === 'reference' &&
                      referenceLabels.map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => insertTokenAtCursor(lbl)}
                          className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] border border-[var(--pv-accent)]/30 cursor-pointer"
                        >
                          +{lbl}
                        </button>
                      ))}
                  </div>
                )}

                {/* Preset Suggestions */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10.5px] text-[var(--pv-muted)]">Gợi ý:</span>
                  {PROMPT_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setPrompt(p.prompt)}
                      className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold border border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)] hover:border-[var(--pv-accent)] cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Duration */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    4. Thời lượng
                  </label>
                  <span className="text-xs font-extrabold text-[var(--pv-accent-deep)]">
                    {duration === 'auto' ? 'Tự động' : `${duration} giây`}
                  </span>
                </div>
                {spec.durationType === 'slider' ? (
                  <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] px-3 py-2.5">
                    <input
                      type="range"
                      aria-label="Thời lượng (giây)"
                      min={spec.durationMin ?? 1}
                      max={spec.durationMax ?? 15}
                      step={1}
                      value={typeof duration === 'number' ? duration : (spec.durationMin ?? 5)}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      className="w-full accent-[var(--pv-accent)] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-[var(--pv-muted)] mt-1">
                      <span>{spec.durationMin}s</span>
                      <span>{spec.durationMax}s</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {(spec.durationOptions || []).map((opt) => {
                      const disabled =
                        spec.id === 'ltx-2.5-fast' && !isLtxFastDurationAllowed(opt, resolution, fps);
                      const active = duration === opt;
                      return (
                        <button
                          key={String(opt)}
                          type="button"
                          disabled={disabled}
                          onClick={() => setDuration(opt)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                            disabled
                              ? 'opacity-35 cursor-not-allowed border-[var(--pv-border)] text-[var(--pv-muted)]'
                              : active
                                ? 'bg-[var(--pv-accent)] text-[#04212a] border-transparent cursor-pointer'
                                : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-text)] hover:border-[var(--pv-accent)] cursor-pointer'
                          }`}
                        >
                          {opt === 'auto' ? 'Tự động' : `${opt}s`}
                        </button>
                      );
                    })}
                  </div>
                )}
                {spec.constraintNote && (
                  <p className="text-[10.5px] text-amber-500 font-medium">{spec.constraintNote}</p>
                )}
              </div>

              {/* 6. Resolution */}
              {spec.resolutions.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    Độ phân giải
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {spec.resolutions.map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          resolution === res
                            ? 'bg-[var(--pv-accent)] text-[#04212a] border-transparent'
                            : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-text)] hover:border-[var(--pv-accent)]'
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 7. FPS (LTX 2.5 Pro / Fast) */}
              {spec.fpsOptions && spec.fpsOptions.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    Số khung hình/giây (FPS)
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {spec.fpsOptions.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFps(val)}
                        className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          fps === val
                            ? 'bg-[var(--pv-accent)] text-[#04212a] border-transparent'
                            : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-text)] hover:border-[var(--pv-accent)]'
                        }`}
                      >
                        {val} fps
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 8. Aspect Ratio */}
              {showAspectRatio && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    Khung hình
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ASPECT_RATIO_OPTIONS.map((ratio) => (
                      <button
                        key={ratio.id}
                        type="button"
                        onClick={() => setAspectRatio(ratio.id)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          aspectRatio === ratio.id
                            ? 'bg-[var(--pv-accent)] text-[#04212a] border-transparent'
                            : 'bg-[var(--pv-panel)] border-[var(--pv-border)] text-[var(--pv-text)] hover:border-[var(--pv-accent)]'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Audio Info */}
              {spec.hasAudio && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                  🔊 Video của mẫu này có tiếng (tự động tạo âm thanh).
                </div>
              )}

              {discountConfig?.isActive && discountConfig.discountPercent > 0 && (
                <Preview10DiscountSummaryCard
                  label={formatFeatureDiscountTitle('video_maxh3_gen')}
                  discountPercent={discountConfig.discountPercent}
                  originalCost={getCostForModel(selectedModelId, resolution)}
                  finalCost={estimatedCost}
                />
              )}
            </div>

            {/* Submit Footer */}
            <div className="p-4 border-t border-[var(--pv-border)] bg-[var(--pv-surface)] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--pv-muted)]">
                <span>Số dư: <b className="text-[var(--pv-text)]">{userBalance} VC</b></span>
                <span>Chi phí: <b className="text-[var(--pv-accent-deep)]">{estimatedCost} Vcoin</b></span>
              </div>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
                className="tst-btn-primary w-full py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <PvIcon name="video" previewId="preview10" className="w-4 h-4" />
                {isSubmitting ? 'Đang gửi đơn...' : `Tạo video (${estimatedCost} Vcoin)`}
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Right Workspace */}
      <main className={`${mobileSubTab === 'results' ? 'flex' : 'hidden lg:flex'} flex-1 flex-col min-w-0 bg-[var(--pv-bg)]`}>
        <div className="px-4 sm:px-6 py-3.5 border-b border-[var(--pv-border)] bg-[var(--pv-surface)] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 gap-1 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]">
            {[
              { id: 'results' as const, label: `Kết quả (${videoJobs.length})` },
              { id: 'uploads' as const, label: 'Tệp đã tải' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setWorkspaceTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  workspaceTab === t.id ? 'bg-[var(--pv-accent)] text-[#04212a]' : 'text-[var(--pv-muted)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {workspaceTab === 'results' && (
            <div className="flex items-center gap-1.5">
              {[
                { id: 'all' as const, label: `Tất cả (${videoJobs.length})` },
                { id: 'completed' as const, label: `Hoàn thành (${completedJobs.length})` },
                { id: 'processing' as const, label: `Đang xử lý (${processingJobs.length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setResultFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    resultFilter === f.id
                      ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {workspaceTab === 'uploads' ? (
            <Preview10UploadedAssetsGrid
              gridCols={3}
              onUploadClick={() => startInputRef.current?.click()}
              items={[
                ...(startFrameUrl
                  ? [{ id: 'maxh3-start', url: startFrameUrl, label: 'Ảnh bắt đầu', kind: 'image' as const, timestamp: Date.now() }]
                  : []),
                ...(endFrameUrl
                  ? [{ id: 'maxh3-end', url: endFrameUrl, label: 'Ảnh kết thúc', kind: 'image' as const, timestamp: Date.now() }]
                  : []),
              ]}
              onUse={(item) => {
                setMode('image');
                setStartFrameUrl(item.url);
                setMobileSubTab('config');
                notify('Đã chọn ảnh làm khung hình bắt đầu.', 'success');
              }}
            />
          ) : groupedResults.length === 0 ? (
            <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center p-6">
              <div className="w-14 h-14 rounded-2xl bg-[var(--pv-panel)] border border-[var(--pv-border)] flex items-center justify-center mb-3">
                <PvIcon name="video" previewId="preview10" className="w-7 h-7 text-[var(--pv-accent)]" />
              </div>
              <h3 className="pv-display text-base font-extrabold text-[var(--pv-text)]">
                Chưa có video MaxH3 nào
              </h3>
              <p className="text-xs text-[var(--pv-muted)] max-w-md mt-1.5 leading-relaxed">
                Chọn một trong 5 mẫu AI (MiniMax H3 Max, MiniMax H3 Max Turbo, Kling V3 Pro, LTX 2.5 Pro, LTX 2.5 Fast), chọn chế độ Từ chữ / Từ 1 ảnh / Nhiều ảnh rồi bấm Tạo video.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedResults.map((group) => (
                <div key={group.label} className="space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--pv-muted)]">
                    {group.label}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {group.items.map((job) =>
                      job.status === 'queued' || job.status === 'processing' ? (
                        <Preview10ProcessingJobCard
                          key={job.id}
                          job={job}
                          onCancel={() => void handleCancelJob(job.id)}
                        />
                      ) : (
                        <div
                          key={job.id}
                          onClick={() => setSelectedJob(job)}
                          className="tst-card rounded-2xl overflow-hidden cursor-pointer group hover:border-[var(--pv-accent)] transition"
                        >
                          <div className="relative aspect-video bg-black/30 overflow-hidden">
                            <Preview10ResilientMedia
                              url={job.url}
                              isVideo
                              timestamp={job.timestamp}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/70 text-white">
                              {job.engine || 'MaxH3'}
                            </span>
                          </div>
                          <div className="p-3">
                            <p className="text-xs text-[var(--pv-text)] line-clamp-2 font-medium">{job.prompt}</p>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {selectedJob && (
        <Preview10ResultDetailModal
          job={selectedJob}
          onClose={() => setSelectedJob(null)}
          onDelete={(j) => void handleDeleteJob(j)}
        />
      )}

      {activeTemplate && (
        <Preview10VideoTemplateModal
          template={activeTemplate}
          onClose={() => setActiveTemplate(null)}
          onUseTemplate={(tpl) => {
            setPrompt(tpl.prompt_text || tpl.description || tpl.title || '');
            setActiveTemplate(null);
          }}
        />
      )}

      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setGuideOpen(false)}>
          <div className="tst-card rounded-2xl max-w-md w-full p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h4 className="pv-display text-sm font-extrabold">Hướng dẫn Tạo Video MaxH3</h4>
            <p className="text-xs text-[var(--pv-muted)] leading-relaxed">
              Dùng MiniMax H3 Max khi cần đưa nhiều ảnh/video/âm thanh mẫu (tối đa 12 tệp). Dùng Kling V3 Pro hoặc LTX 2.5 Fast khi cần ảnh mở đầu + ảnh kết thúc.
            </p>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="tst-btn-primary w-full py-2 rounded-xl text-xs font-bold"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
