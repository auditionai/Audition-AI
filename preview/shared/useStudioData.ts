import { useCallback, useEffect, useMemo, useState } from 'react';
import { APP_CONFIG } from '../../constants';
import {
  getActivePromotion,
  getGenerationDiscountConfig,
  getGiftcodePromoConfig,
  getModelPricing,
  getPackages,
  getStylePresets,
  getTopupGiftcodes,
  getUnifiedHistory,
  redeemGiftcode,
  createPaymentLink,
  updateMyProfile,
  type TopupGiftcodeOffer,
} from '../../services/economyService';
import {
  getUserImagesFromStorage,
  deleteImageFromStorage,
  cancelGenerationJob,
  getGenerationCancellationPreview,
  publishImageToShowcase,
  uploadFileToR2,
  getHistoryRetentionDays,
  getShowcaseImages,
} from '../../services/storageService';
import { enqueueServerJob, QUEUE_SUBMITTED_EVENT } from '../../services/serverQueueService';
import { runDirectImageEdit } from '../../services/directImageEditService';
import { runCharacterAssistantAction } from '../../services/characterImageAssistService';
import { generateVideoScriptWithClaude } from '../../services/videoScriptDirectorService';
import { getDanceVideoTemplates, createDanceVideoOrder } from '../../services/danceVideoService';
import { downloadAssetToBrowser } from '../../services/downloadService';
import { updatePasswordWithVerification, supabase, caulenhauClient } from '../../services/supabaseClient';
import {
  CAULENHAU_SAMPLE_CATEGORIES,
  PROMPT_LIBRARY_PENDING_PROMPT_KEY,
  fetchCaulenhauSamples,
  trackPromptLibrarySampleUse,
  type CaulenhauSampleCategoryId,
  type CaulenhauSamplePrompt,
} from '../../shared/caulenhauSamples';
import { fetchTstModels, fetchTstPricing, getGenerationCostBreakdown } from '../../services/tstCatalog';
import type {
  CreditPackage,
  DanceVideoTemplate,
  Feature,
  GeneratedImage,
  GenerationDiscountConfig,
  PromotionCampaign,
  StylePreset,
} from '../../types';

export const ASPECT_RATIOS = [
  { id: '1:1', label: '1:1', orientation: 'Vuông' },
  { id: '16:9', label: '16:9', orientation: 'Ngang' },
  { id: '9:16', label: '9:16', orientation: 'Dọc' },
  { id: '4:3', label: '4:3', orientation: 'Ngang' },
  { id: '3:4', label: '3:4', orientation: 'Dọc' },
  { id: '3:2', label: '3:2', orientation: 'Ngang' },
  { id: '2:3', label: '2:3', orientation: 'Dọc' },
  { id: '2.35:1', label: '2.35:1', orientation: 'Ngang' },
] as const;

export const IMAGE_MODELS = [
  { id: 'gpt_26_flare', name: 'GPT Image 2.6 Flare', badge: 'Mới', desc: 'Chi tiết sắc nét, ánh sáng chân thực' },
  { id: 'gpt_26_sunburst', name: 'GPT Image 2.6 Sunburst', badge: 'Pro', desc: 'Màu sắc rực rỡ, giữ mặt tốt' },
  { id: 'gpt_flare', name: 'GPT Image 2.5 Flare', badge: 'Ổn định', desc: 'Tốc độ nhanh, cân bằng bố cục' },
  { id: 'gpt_sunburst', name: 'GPT Image 2.5 Sunburst', badge: 'Đẹp', desc: 'Chuyên chân dung Audition 3D' },
  { id: 'flash', name: 'Nano Banana 2 (Flash)', badge: 'Nhanh', desc: 'Render siêu tốc, tiết kiệm Vcoin' },
  { id: 'pro', name: 'Nano Banana Pro', badge: 'HD', desc: 'Độ phân giải cao, ánh sáng studio' },
] as const;

export const VIDEO_MODELS = [
  { id: 'kling-2.5-turbo', name: 'Kling 2.5 Turbo', badge: 'Nhanh', desc: 'Chuyển động mượt, tối ưu chi phí' },
  { id: 'kling-2.6', name: 'Kling 2.6', badge: 'HD', desc: 'Chuyển động tự nhiên, ổn định khuôn mặt' },
  { id: 'kling-3.0-video', name: 'Kling 3.0 Video', badge: 'Pro', desc: 'Chất lượng điện ảnh cao cấp' },
  { id: 'veo-3-fast', name: 'Veo 3 Fast', badge: 'Audio', desc: 'Hỗ trợ âm thanh đồng bộ' },
] as const;

export const MAGIC_EDIT_CHIPS = [
  'Thay đổi background sang bãi biển hoàng hôn',
  'Chuyển sang phong cách Cyberpunk neon',
  'Thêm hiệu ứng tuyết rơi lãng mạn',
  'Đổi trang phục sang đồ dạ hội sang trọng',
  'Ánh sáng studio điện ảnh, xóa người thừa',
  'Biến thành nhân vật anime 3D cao cấp',
];

export function useSortedPackages() {
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [promotion, setPromotion] = useState<PromotionCampaign | null>(null);
  const [giftcodes, setGiftcodes] = useState<TopupGiftcodeOffer[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [pkgs, promo, codes] = await Promise.all([
        getPackages(),
        getActivePromotion(),
        getTopupGiftcodes().catch(() => []),
      ]);
      const sorted = [...pkgs].sort((a, b) => (a.vcoin || 0) - (b.vcoin || 0));
      setPackages(sorted);
      setPromotion(promo);
      setGiftcodes(codes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { packages, promotion, giftcodes, loading, reload, createPaymentLink };
}

export function useGalleryData(isAuthenticated: boolean, userId?: string | null) {
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!isAuthenticated || !userId) {
      setImages([]);
      setTransactions([]);
      return;
    }
    setLoading(true);
    try {
      const [imgs, txs] = await Promise.all([
        getUserImagesFromStorage(userId, 80).catch(() => []),
        getUnifiedHistory(userId).catch(() => []),
      ]);
      setImages(imgs);
      setTransactions(txs);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, userId]);

  useEffect(() => {
    void reload();
    const onUpdate = () => void reload();
    window.addEventListener('audition:generation-update', onUpdate);
    window.addEventListener(QUEUE_SUBMITTED_EVENT, onUpdate);
    return () => {
      window.removeEventListener('audition:generation-update', onUpdate);
      window.removeEventListener(QUEUE_SUBMITTED_EVENT, onUpdate);
    };
  }, [reload]);

  return {
    images,
    transactions,
    loading,
    retentionDays: getHistoryRetentionDays(),
    reload,
    deleteItem: deleteImageFromStorage,
    cancelJob: cancelGenerationJob,
    previewCancel: getGenerationCancellationPreview,
    publishItem: publishImageToShowcase,
    downloadItem: downloadAssetToBrowser,
  };
}

export function usePromptLibraryData() {
  const [samples, setSamples] = useState<CaulenhauSamplePrompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryId, setCategoryId] = useState<CaulenhauSampleCategoryId>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'popular'>('popular');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const catObj =
        CAULENHAU_SAMPLE_CATEGORIES.find((c) => c.id === categoryId) || CAULENHAU_SAMPLE_CATEGORIES[0];
      const items = await fetchCaulenhauSamples(caulenhauClient, catObj, 1, 48, {
        query: search.trim() || undefined,
        sortMode: sortBy,
      });
      setSamples(items || []);
    } catch {
      setSamples([]);
    } finally {
      setLoading(false);
    }
  }, [categoryId, search, sortBy]);

  useEffect(() => {
    void load();
  }, [load]);

  const trackUse = useCallback(
    (sample: CaulenhauSamplePrompt) => trackPromptLibrarySampleUse(supabase, sample, search),
    [search],
  );

  const stashForGenerator = useCallback((sample: CaulenhauSamplePrompt) => {
    try {
      window.sessionStorage.setItem(PROMPT_LIBRARY_PENDING_PROMPT_KEY, JSON.stringify({ prompt: sample.prompt, id: sample.id }));
    } catch {
      // ignore
    }
  }, []);

  return {
    samples,
    categories: CAULENHAU_SAMPLE_CATEGORIES,
    loading,
    categoryId,
    setCategoryId,
    search,
    setSearch,
    sortBy,
    setSortBy,
    reload: load,
    trackUse,
    stashForGenerator,
  };
}

export function useDanceOrdersData(isAuthenticated: boolean) {
  const [templates, setTemplates] = useState<DanceVideoTemplate[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const tpls = await getDanceVideoTemplates();
      setTemplates(tpls);
      if (isAuthenticated && supabase) {
        const { data } = await supabase
          .from('dance_video_jobs')
          .select('*, template:dance_video_templates(*)')
          .order('created_at', { ascending: false })
          .limit(30);
        setOrders(data || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { templates, orders, loading, reload, createOrder: createDanceVideoOrder, uploadFileToR2 };
}

export function useImageStudioEngine(feature: Feature) {
  const [stylePresets, setStylePresets] = useState<StylePreset[]>([]);
  const [discount, setDiscount] = useState<GenerationDiscountConfig | null>(null);
  const [pricingRows, setPricingRows] = useState<any[]>([]);
  const [tstPricing, setTstPricing] = useState<any[]>([]);
  const [tstModels, setTstModels] = useState<any[]>([]);

  useEffect(() => {
    void getStylePresets().then(setStylePresets).catch(() => {});
    void getGenerationDiscountConfig().then(setDiscount).catch(() => {});
    void getModelPricing().then(setPricingRows).catch(() => {});
    void fetchTstPricing().then(setTstPricing).catch(() => {});
    void fetchTstModels().then(setTstModels).catch(() => {});
  }, []);

  const characterCount = useMemo(() => {
    const map: Record<string, number> = {
      single_photo_gen: 1,
      couple_photo_gen: 2,
      group_3_gen: 3,
      group_4_gen: 4,
      group_5_gen: 5,
      group_6_gen: 6,
      group_7_gen: 7,
      group_8_gen: 8,
    };
    return map[feature.id] || 1;
  }, [feature.id]);

  const consumeStashedPrompt = useCallback((): { prompt?: string } | null => {
    try {
      const raw = window.sessionStorage.getItem(PROMPT_LIBRARY_PENDING_PROMPT_KEY);
      if (!raw) return null;
      window.sessionStorage.removeItem(PROMPT_LIBRARY_PENDING_PROMPT_KEY);
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, []);

  return {
    stylePresets,
    discount,
    pricingRows,
    tstPricing,
    tstModels,
    characterCount,
    consumeStashedPrompt,
    getCost: getGenerationCostBreakdown,
    enqueueServerJob,
    runDirectImageEdit,
    runCharacterAssistantAction,
    generateVideoScriptWithClaude,
    uploadFileToR2,
    getShowcaseImages,
    updateMyProfile,
    updatePasswordWithVerification,
    redeemGiftcode,
    getGiftcodePromoConfig,
    allFeatures: APP_CONFIG.main_features,
  };
}
