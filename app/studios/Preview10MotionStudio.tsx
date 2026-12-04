import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feature, GeneratedImage, GenerationDiscountConfig, ViewId } from '../../types';
import { PvIcon } from '../../preview/shared/PreviewIcons';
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
  useActiveQueueProvider,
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
  getMotionCompatibleResolutions,
  getMotionCompatibleServers,
  getMotionCompatibleSpeeds,
  getMotionCostBreakdown,
  getMotionModelSpecs,
  sanitizePricingEntriesWithRuntimeModels,
  tstServerToUi,
  uiServerToTst,
  uiSpeedToTst,
  type AuditionPricingOverride,
  type TstPricingEntry,
  type TstRuntimeModel,
} from '../../services/tstCatalog';
import type { MotionGenerateRecipePayload } from '../../shared/queueRecipes';
import { Preview10ModelSelector, type Preview10ModelOption } from '../components/Preview10ModelSelector';
import { Preview10ResultDetailModal } from '../components/Preview10ResultDetailModal';
import { Preview10Select } from '../components/Preview10Select';
import {
  formatFeatureDiscountTitle,
  Preview10DiscountSummaryCard,
  Preview10ProcessingJobCard,
  Preview10ResilientMedia,
  Preview10UploadedAssetsGrid,
  groupItemsByDate,
} from '../components/Preview10StudioWidgets';

interface Preview10MotionStudioProps {
  feature: Feature;
  onNavigateToFeature?: (featureId: string) => void;
  onNavigateView?: (view: ViewId) => void;
}

const MOTION_MODELS = [
  { id: 'motion-control-2.6', name: 'Motion Control 2.6' },
  { id: 'motion-control-3.0', name: 'Motion Control 3.0' },
];

const MOTION_MODEL_OPTIONS: Preview10ModelOption[] = [
  {
    id: 'motion-control-2.6',
    name: 'Motion Control 2.6',
    provider: 'kling',
    providerLabel: 'Kling',
    tag: 'ỔN ĐỊNH',
    costLabel: 'Từ 20 VC',
    speedLabel: 'Nhanh',
    resolutions: ['720P', '1080P'],
    extraLabel: '3–30s',
  },
  {
    id: 'motion-control-3.0',
    name: 'Motion Control 3.0',
    provider: 'kling',
    providerLabel: 'Kling',
    tag: 'MỚI',
    costLabel: 'Từ 25 VC',
    speedLabel: 'Mượt nhất',
    resolutions: ['720P', '1080P'],
    extraLabel: '3–30s',
  },
];

const MOTION_TEMPLATES = [
  {
    title: 'Vũ đạo Trend TikTok',
    resolution: '1080P',
    prompt: 'Character performs the reference dance smoothly with crisp hand gestures, dynamic stage spotlights, stable face identity.',
  },
  {
    title: 'Sân khấu Audition Neon',
    resolution: '1080P',
    prompt: '3D dancer matches every beat of the choreography on a glowing neon dance floor, clean hair & outfit physics.',
  },
  {
    title: 'Chuyển động Studio Sáng',
    resolution: '720P',
    prompt: 'Clean studio lighting, smooth full-body motion transfer preserving character outfit details and facial expression.',
  },
];

const measureVideoDuration = (src: string): Promise<number> =>
  new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? Math.round(v.duration) : 5);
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

  const [keyframe, setKeyframe] = useState<string | null>(null);
  const [motionVideo, setMotionVideo] = useState<string | null>(null);
  const [motionDurationSec, setMotionDurationSec] = useState<number>(5);
  const [prompt, setPrompt] = useState('');
  const [motionModel, setMotionModel] = useState(MOTION_MODELS[1].id);
  const [resolution, setResolution] = useState('1080P');
  const [speedUi, setSpeedUi] = useState<'Nhanh' | 'Tiết kiệm'>('Nhanh');
  const [serverUi, setServerUi] = useState('VIP 2');
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userBalance, setUserBalance] = useState(0);
  const [userId, setUserId] = useState<string | undefined>(undefined);
  const [videoJobs, setVideoJobs] = useState<GeneratedImage[]>([]);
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

  const [runtimeModels, setRuntimeModels] = useState<TstRuntimeModel[]>([]);
  const [pricingEntries, setPricingEntries] = useState<TstPricingEntry[]>([]);
  const [overrides, setOverrides] = useState<AuditionPricingOverride[]>([]);
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig | null>(null);
  const [discountConfig, setDiscountConfig] = useState<GenerationDiscountConfig | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const keyframeInputRef = useRef<HTMLInputElement | null>(null);
  const motionVideoInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);

  const buildStrictMotionPrompt = useCallback(
    () =>
      'Chuyển động nhân vật @image1 theo đúng vũ đạo và chuyển động của @video1. Giữ nguyên 100% gương mặt, biểu cảm, lớp hoá trang makeup, kiểu tóc, trang phục, phụ kiện và giày dép của @image1. Không lấy trang phục, gương mặt hay phụ kiện từ @video1.',
    []
  );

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

  const loadJobs = useCallback(async () => {
    try {
      const all = await getAllImagesFromStorage();
      const motionJobs = (all || []).filter(
        (item) =>
          item.assetType === 'video' &&
          (item.toolId === 'motion_control_gen' ||
            String(item.engine || '').toLowerCase().includes('motion') ||
            String(item.id || '').startsWith('mc-'))
      );
      setVideoJobs(motionJobs);
    } catch {
      // ignore storage load error
    }
  }, []);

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

  const costBreakdown = useMemo(
    () =>
      getMotionCostBreakdown({
        modelId: motionModel,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: motionDurationSec,
        pricingEntries,
        pricingOverrides: overrides,
      }),
    [motionDurationSec, motionModel, overrides, pricingEntries, resolution, serverUi, speedUi]
  );

  const originalCost = costBreakdown.available ? costBreakdown.vcoin : Math.max(15, motionDurationSec * 5);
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
    return MOTION_MODEL_OPTIONS.map((opt) => {
      const bd = getMotionCostBreakdown({
        modelId: opt.id,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi) || 'fast',
        serverId: uiServerToTst(serverUi) || 'vip2',
        durationSeconds: motionDurationSec,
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
  }, [discountActive, discountConfig, motionDurationSec, overrides, pricingEntries, resolution, serverUi, speedUi]);

  const handleRender = async () => {
    if (isSubmitting) return;
    if (!keyframe) {
      notify('Vui lòng tải lên Ảnh nhân vật trước khi tạo Motion Control.', 'warning');
      return;
    }
    if (!motionVideo) {
      notify('Vui lòng tải lên Video gốc (3–30 giây) cho Motion Control.', 'warning');
      return;
    }
    if (motionDurationSec < 3 || motionDurationSec > 30) {
      notify(`Video gốc dài ${motionDurationSec}s — chỉ hỗ trợ từ 3 đến 30 giây.`, 'warning');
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

      const stagedImg = await uploadFileToR2(keyframe, 'inputs/motion-control');
      const stagedVid = await uploadFileToR2(motionVideo, 'inputs/motion-control');
      if (!stagedImg || !stagedVid || stagedImg.startsWith('data:') || stagedVid.startsWith('data:')) {
        throw new Error('Không thể tải tệp lên Cloudflare R2. Vui lòng thử lại.');
      }

      const jobId = `mc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const promptText = prompt.trim() || 'Character performs the reference dance smoothly';
      const queuePayload: MotionGenerateRecipePayload = {
        recipeType: 'motion_generate_recipe_v1',
        modelId: motionModel,
        prompt: promptText,
        resolution: resolution.toLowerCase(),
        speed: uiSpeedToTst(speedUi),
        serverId: uiServerToTst(serverUi),
        backgroundSource: 'input_image',
        characterImage: stagedImg,
        motionVideoDataUrl: stagedVid,
        motionVideoDurationSeconds: motionDurationSec,
      };
      await enqueueServerJob({
        id: jobId,
        prompt: prompt.trim() || feature.name.vi,
        toolId: feature.id,
        toolName: feature.name.en,
        engine: motionModel,
        assetType: 'video',
        costVcoin: estimatedCost,
        queueKind: 'motion_generate',
        clientPlatform: 'desktop',
        queuePayload,
      });

      const optimisticJob: GeneratedImage = {
        id: jobId,
        url: '',
        prompt: prompt.trim() || feature.name.vi,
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
      notify(`Đã gửi lệnh Motion Control (${estimatedCost} Vcoin).`, 'success');
      window.dispatchEvent(new Event('balance_updated'));
      window.dispatchEvent(new Event(QUEUE_SUBMITTED_EVENT));
      setWorkspaceTab('results');
      setMobileSubTab('results');
    } catch (err: any) {
      notify(err?.message || 'Không thể gửi lệnh Motion Control.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full min-h-[calc(100vh-68px)] flex flex-col">
      <input
        ref={keyframeInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = () => setKeyframe(String(r.result || ''));
          r.readAsDataURL(f);
        }}
      />
      <input
        ref={motionVideoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const r = new FileReader();
          r.onload = async () => {
            const dataUrl = String(r.result || '');
            const sec = await measureVideoDuration(dataUrl);
            setMotionDurationSec(sec);
            setMotionVideo(dataUrl);
            if (sec < 3 || sec > 30) {
              notify(`Video dài ${sec}s — Motion Control yêu cầu video từ 3 đến 30 giây.`, 'warning');
            }
          };
          r.readAsDataURL(f);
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
        {/* LEFT CONFIG PANEL (exact ImageStudio 1:1) */}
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
            <div className="hidden sm:block pointer-events-none absolute left-3 top-[66px] bottom-0 w-px bg-[#b8c6d2]" />

            <div className="flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPrompt('');
                  setKeyframe(null);
                  setMotionVideo(null);
                  setMotionDurationSec(5);
                }}
                className="text-xs text-[#4e687b] hover:text-[#263043] flex items-center gap-1"
              >
                <span>↺</span>
                <span>Đặt lại</span>
              </button>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-4 min-h-0">
              {/* Step 1: Video gốc + Ảnh nhân vật */}
              <div data-tour-id="desktop.video.upload" className="space-y-2 shrink-0">
                <div className="flex items-center">
                  <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    1
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Video gốc &amp; Ảnh nhân vật</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => motionVideoInputRef.current?.click()}
                    className="relative min-h-[116px] rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] p-3.5 text-center space-y-2 transition-colors"
                  >
                    {motionVideo && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/75 text-[#c4b5fd] text-[9.5px] font-extrabold pv-mono shadow">
                        @video1
                      </span>
                    )}
                    <div className="w-10 h-10 rounded-full bg-[#dce4ec] text-[#4e687b] flex items-center justify-center mx-auto">
                      <PvIcon name="video" previewId="preview10" size={18} />
                    </div>
                    <div className="text-[12.5px] font-semibold text-[#263043]">
                      {motionVideo ? `✓ Đã chọn (${motionDurationSec}s)` : 'Video gốc'}
                    </div>
                    <div className="text-[11px] text-[#8a98a9]">Dài 3–30 giây</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => keyframeInputRef.current?.click()}
                    className="relative min-h-[116px] rounded-2xl bg-[#fcfdfe] border border-dashed border-[#b8c6d2] hover:border-[#22d3ee] p-3.5 text-center space-y-2 transition-colors"
                  >
                    {keyframe ? (
                      <>
                        <img src={keyframe} alt="Nhân vật" className="w-12 h-12 rounded-lg object-cover mx-auto border border-[#cfd9e2]" />
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/75 text-[#22d3ee] text-[9.5px] font-extrabold pv-mono shadow">
                          @image1
                        </span>
                      </>
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[var(--pv-panel,#f1f5f9)] text-[#4e687b] flex items-center justify-center mx-auto">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21" />
                          <path d="m14 19.5 3-3 3 3" />
                          <path d="M17 22v-5.5" />
                          <circle cx="9" cy="9" r="2" />
                        </svg>
                      </div>
                    )}
                    <div className="text-[12.5px] font-semibold text-[#263043]">
                      {keyframe ? '✓ Đã chọn Ảnh' : 'Ảnh nhân vật'}
                    </div>
                    <div className="text-[11px] text-[#8a98a9]">Rõ mặt &amp; cơ thể</div>
                  </button>
                </div>
              </div>

              {/* Step 2: Mô tả bổ sung (expands cleanly on 1920x1080) */}
              <div data-tour-id="desktop.video.prompt" className="flex-1 flex flex-col gap-2 min-h-[110px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center">
                    <span className="relative w-5 h-5 mr-2 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                      2
                    </span>
                    <span className="text-sm font-medium text-[#4e687b]">Mô tả chuyển động (Tùy chọn)</span>
                  </div>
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
                </div>
                <div className="w-full flex-1 flex flex-col rounded-2xl bg-[#fcfdfe] border border-[#b8c6d2] focus-within:border-[#22d3ee] overflow-hidden transition-colors">
                  <textarea
                    ref={promptInputRef}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={3}
                    placeholder="Mô tả ánh sáng sân khấu, biểu cảm hoặc bấm @image1 / @video1 bên dưới..."
                    className="w-full flex-1 min-h-[76px] bg-transparent p-3.5 text-sm text-[#263043] placeholder:text-[#8a98a9] outline-none resize-none"
                  />
                  {(keyframe || motionVideo) && (
                    <div className="px-3 py-2 border-t border-[#e2e8f0] bg-[var(--pv-panel,#f8fafc)] flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[#64748b]">Tham chiếu:</span>
                        {keyframe && (
                          <button
                            type="button"
                            onClick={() => insertReferenceTag('@image1')}
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold pv-mono border bg-[#0ea5ad]/12 border-[#0ea5ad]/35 text-[#076f77] hover:bg-[#0ea5ad]/20 transition cursor-pointer"
                          >
                            @image1
                          </button>
                        )}
                        {motionVideo && (
                          <button
                            type="button"
                            onClick={() => insertReferenceTag('@video1')}
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold pv-mono border bg-violet-500/12 border-violet-500/35 text-violet-700 hover:bg-violet-500/20 transition cursor-pointer"
                          >
                            @video1
                          </button>
                        )}
                      </div>
                      {keyframe && motionVideo && (
                        <button
                          type="button"
                          onClick={() => {
                            setPrompt(buildStrictMotionPrompt());
                            notify('Đã chèn lệnh Motion Control chuẩn (@image1 + @video1)', 'success');
                          }}
                          className="px-2 py-0.5 rounded-full bg-[#0ea5ad] text-white text-[10.5px] font-bold hover:bg-[#0891b2] transition cursor-pointer"
                        >
                          ✨ Lệnh Motion chuẩn
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Step 3: Model AI + Độ phân giải */}
              <div data-tour-id="desktop.video.model" className="relative space-y-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="relative w-5 h-5 rounded-full border-[1.5px] border-[#076f77]/55 bg-[#f3f6f9] text-[#076f77] text-[11px] font-bold flex items-center justify-center shrink-0 before:content-[''] before:hidden sm:before:block before:absolute before:right-full before:mr-[1.5px] before:w-3 before:h-px before:bg-[#b8c6d2]">
                    3
                  </span>
                  <span className="text-sm font-medium text-[#4e687b]">Model AI</span>
                  {discountActive && discountConfig && (
                    <span className="h-6 px-2.5 rounded-full bg-[#fef3c7] border border-[#f0c36b] text-[#92400e] text-[11px] font-bold inline-flex items-center gap-1">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 shrink-0">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M9 15 15 9" />
                        <circle cx="9.5" cy="9.5" r="0.8" fill="currentColor" />
                        <circle cx="14.5" cy="14.5" r="0.8" fill="currentColor" />
                      </svg>
                      <span>Giảm đến {discountConfig.discountPercent}%</span>
                    </span>
                  )}
                </div>
                <Preview10ModelSelector
                  value={motionModel}
                  options={liveMotionModelOptions}
                  onChange={setMotionModel}
                />
                <div className="grid grid-cols-3 p-1 gap-1 rounded-lg bg-[#dce4ec]">
                  {['480P', '720P', '1080P'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setResolution(r)}
                      className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        resolution === r ? 'bg-[#d6f0f3] text-[#263043]' : 'text-[#4e687b] hover:text-[#263043]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tùy chỉnh thêm */}
              <div className="border-t border-[#cfd9e2] pt-2.5 shrink-0">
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
              disabled={isSubmitting}
              onClick={() => void handleRender()}
              className="tst-btn-cyan-rect tst-cta-route w-full h-12 text-sm font-bold text-[#04212A] disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <PvIcon name="film" previewId="preview10" size={18} />
              <span>
                {isSubmitting ? 'Đang gửi lệnh Motion Control...' : 'Tạo video'}
              </span>
              {!isSubmitting && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/40 text-xs font-semibold text-[#04212A]">
                  {estimatedCost} Vcoin
                </span>
              )}
            </button>
          </div>
        </aside>

        {/* RIGHT WORKSPACE AREA (exact ImageStudio 1:1) */}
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
              setVideoJobs((prev) => prev.filter((j) => !selectedIds.includes(j.id)));
              setSelectedIds([]);
              setSelectMode(false);
              notify(`Đã xóa ${selectedIds.length} video đã chọn.`, 'info');
            };

            const gridStyle: React.CSSProperties = {
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(6, gridCols))}, minmax(0, 1fr))`,
            };

            return (
              <>
                {/* Single-Row Top Toolbar (exact ImageStudio & VideoStudio 1:1) */}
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
                          <p className="text-xs text-[#4e687b] leading-relaxed">{tpl.prompt}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPrompt(tpl.prompt);
                            setResolution(tpl.resolution);
                            setWorkspaceTab('results');
                            setMobileSubTab('config');
                            notify(`Đã áp dụng mẫu "${tpl.title}"`, 'success');
                          }}
                          className="w-full py-2 rounded-xl bg-[#d6f0f3] hover:bg-[#bae6fd] text-[#076f77] text-xs font-bold transition-colors"
                        >
                          Dùng kịch bản này
                        </button>
                      </div>
                    ))}
                  </div>
                ) : workspaceTab === 'uploads' ? (
                  <Preview10UploadedAssetsGrid
                    gridCols={gridCols}
                    onUploadClick={() => motionVideoInputRef.current?.click()}
                    items={[
                      ...(motionVideo
                        ? [{ id: 'mv-current', url: motionVideo, label: `Video mẫu (${motionDurationSec}s)`, kind: 'video' as const, timestamp: Date.now() }]
                        : []),
                      ...(keyframe
                        ? [{ id: 'kf-current', url: keyframe, label: 'Ảnh nhân vật', kind: 'image' as const, timestamp: Date.now() }]
                        : []),
                    ]}
                    onUse={(item) => {
                      if (item.kind === 'video') setMotionVideo(item.url);
                      else setKeyframe(item.url);
                      setMobileSubTab('config');
                      notify('Đã chọn tệp vào bảng cấu hình!', 'success');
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
                                      onClick={() =>
                                        setSelectedIds((prev) =>
                                          prev.includes(job.id) ? prev.filter((x) => x !== job.id) : [...prev, job.id]
                                        )
                                      }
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
                                        title="Tải xuống"
                                        className="w-7 h-7 rounded-lg border border-[#cfd9e2] bg-[#f3f6f9] hover:bg-[#d6f0f3] text-[#4e687b] hover:text-[#076f77] flex items-center justify-center"
                                      >
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void deleteImageFromStorage(job.id, userId, job.url).then(() => {
                                          setVideoJobs((prev) => prev.filter((x) => x.id !== job.id));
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
                      Tải lên 1 video chuyển động mẫu (3–30s) và 1 ảnh nhân vật ở bên trái rồi bấm Tạo video.
                    </p>
                    <div className="w-[384px] max-w-full px-3.5 py-3 mt-6 rounded-xl border border-dashed border-[#b8c6d2] bg-[#d6f0f3]/40 text-left space-y-1.5">
                      <div className="text-[13.5px] font-bold text-[#263043]">Mới dùng? Xem 1 phút</div>
                      <p className="text-[12.5px] leading-5 text-[#4e687b]">
                        Dán một video trend TikTok, thêm một ảnh nhân vật để AI chuyển vũ đạo khớp từng nhịp.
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
          setVideoJobs((prev) => prev.filter((x) => x.id !== job.id));
          notify('Đã xóa video.', 'info');
        }}
      />
    </div>
  );
};
