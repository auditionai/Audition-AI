import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNotification } from '../../../components/NotificationSystem';
import {
  getGenerationProviderConfig,
  getModelPricing,
  getTstServerAvailabilityConfig,
  saveGenerationProviderConfig,
  saveModelPricing,
  saveModelPricingBatch,
  saveTstServerAvailabilityConfig,
  syncTSTPrices,
  type GenerationProviderConfig,
  type GenerationProviderMode,
  type ModelPricing,
} from '../../../services/economyService';
import {
  clearTstCatalogCache,
  getMaxH3PricingRows,
  getPricingRows,
  isProviderServerEnabledForModel,
  tstServerToUi,
  tstSpeedToUi,
  type TstPricingRow,
  type TstServerAvailabilityConfig,
} from '../../../services/tstCatalog';
import {
  fetchProviderCatalog,
  GPTI2_SERVER_ID,
  GPTI2_SERVER_LABEL,
  MAXH3_SERVER_ID,
  MAXH3_SERVER_LABEL,
} from '../../../services/providerCatalog';
import {
  canonicalGenerationModelId,
  DEFAULT_ALLOWED_MODELS_BY_FEATURE,
  DEFAULT_PROVIDER_BY_FEATURE,
  GENERATION_PROVIDER_ROUTE_OPTIONS,
  getAllowedModelsForFeature,
  getVisibleVideoInterfaces,
  VEO3_VIDEO_MODELS,
  type GenerationProviderRouteKey,
  type VideoInterfaceId,
} from '../../../shared/providerRouting';
import { getGommoServerGroups } from '../../../shared/gommoServerRouting';

const PRICING_DRAFTS_KEY = 'audition_pv10_pricing_drafts_v1';

const MODEL_VISIBILITY_ROUTE_OPTIONS = GENERATION_PROVIDER_ROUTE_OPTIONS.filter(
  (route) => route.key === 'image_prompt' || route.key === 'video_generation' || route.key === 'video_maxh3' || route.key === 'motion_control'
);

const getModelFamilyLabel = (modelId: string) => {
  const normalized = modelId.trim().toLowerCase();
  if (normalized.includes('gpt-image') || normalized.includes('image-gpt')) return 'GPT Image';
  if (normalized.includes('nano-banana')) return 'Nano Banana';
  if (normalized.includes('grok')) return 'Grok';
  if (normalized.includes('seedance')) return 'Seedance';
  if (normalized.includes('kling')) return 'Kling';
  if (normalized.includes('veo')) return 'VEO';
  if (normalized.includes('motion-control')) return 'Motion Control';
  return 'Khác';
};

const groupModelsByFamily = <T extends { id: string }>(models: T[]) => {
  const groups = new Map<string, T[]>();
  for (const model of models) {
    const family = getModelFamilyLabel(model.id);
    groups.set(family, [...(groups.get(family) || []), model]);
  }
  return Array.from(groups.entries());
};

export const PricingPanel: React.FC = () => {
  const { notify } = useNotification();
  const [liveRows, setLiveRows] = useState<TstPricingRow[]>([]);
  const [dbPrices, setDbPrices] = useState<ModelPricing[]>([]);
  const [drafts, setDrafts] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(PRICING_DRAFTS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [providerConfig, setProviderConfig] = useState<GenerationProviderConfig>({
    provider: 'tst',
    providerByModel: {},
    providerByFeature: { ...DEFAULT_PROVIDER_BY_FEATURE } as any,
    providerPriorityByFeature: {},
    allowedModelsByFeature: {},
    defaultModelByFeature: {},
    smartFallbackEnabled: true,
  });
  const [serverAvailability, setServerAvailability] = useState<TstServerAvailabilityConfig>({
    disabledByModel: {},
    disabledByProviderModel: {},
    autoDisabledCombos: {},
    manualReopenedCombos: {},
    updatedAt: '',
  });
  const [gommoCatalog, setGommoCatalog] = useState<Awaited<ReturnType<typeof fetchProviderCatalog>> | null>(null);
  const [gommoCatalogError, setGommoCatalogError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [switchingProvider, setSwitchingProvider] = useState(false);
  const [reopeningKey, setReopeningKey] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | 'tst' | 'gpti2' | 'maxh3'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video' | 'motion-control' | 'edit'>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'missing'>('all');

  const load = useCallback(async () => {
    setSyncing(true);
    try {
      const [tstRows, prices, pCfg, sCfg, gommo] = await Promise.all([
        getPricingRows(true).catch(() => [] as TstPricingRow[]),
        getModelPricing().catch(() => [] as ModelPricing[]),
        getGenerationProviderConfig().catch(() => null),
        getTstServerAvailabilityConfig().catch(() => null),
        fetchProviderCatalog(false, false).catch((err: any) => {
          setGommoCatalogError(err?.message || '');
          return null;
        }),
      ]);
      setLiveRows(tstRows);
      setDbPrices(prices);
      if (pCfg) setProviderConfig(pCfg);
      if (sCfg) setServerAvailability(sCfg);
      if (gommo) {
        setGommoCatalog(gommo);
        setGommoCatalogError('');
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    try {
      localStorage.setItem(PRICING_DRAFTS_KEY, JSON.stringify(drafts));
    } catch {
      // ignore storage quota
    }
  }, [drafts]);

  const dbPriceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of dbPrices) {
      map.set(`${p.model_id}::${p.option_id}`, Number(p.audition_price_vcoin));
    }
    return map;
  }, [dbPrices]);

  const combinedRows = useMemo(() => {
    const tstTagged = liveRows.map((r) => ({ ...r, source: 'tst' as const }));
    const gpti2Mirrors = liveRows
      .filter((r) => r.type === 'image' && (r.modelId.includes('gpt') || r.modelId.includes('nano-banana')))
      .map((r) => ({
        ...r,
        server: GPTI2_SERVER_ID,
        source: 'gpti2' as const,
      }));
    const maxh3Tagged = getMaxH3PricingRows().map((r) => ({ ...r, source: 'maxh3' as const }));
    return [...tstTagged, ...gpti2Mirrors, ...maxh3Tagged];
  }, [liveRows]);

  const tstCount = useMemo(() => combinedRows.filter((r) => r.source === 'tst').length, [combinedRows]);
  const gpti2Count = useMemo(() => combinedRows.filter((r) => r.source === 'gpti2').length, [combinedRows]);
  const maxh3Count = useMemo(() => combinedRows.filter((r) => r.source === 'maxh3').length, [combinedRows]);

  const typeCounts = useMemo(() => {
    const base = providerFilter === 'all' ? combinedRows : combinedRows.filter((r) => r.source === providerFilter);
    return {
      all: base.length,
      image: base.filter((r) => r.type === 'image').length,
      video: base.filter((r) => r.type === 'video').length,
      'motion-control': base.filter((r) => r.type === 'motion-control').length,
      edit: base.filter((r) => r.type === 'edit').length,
    };
  }, [combinedRows, providerFilter]);

  const modelFilterOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const r of combinedRows) {
      if (providerFilter !== 'all' && r.source !== providerFilter) continue;
      if (typeFilter !== 'all' && r.type !== typeFilter) continue;
      const existing = map.get(r.modelId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(r.modelId, { id: r.modelId, name: r.modelName || r.modelId, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [combinedRows, providerFilter, typeFilter]);

  useEffect(() => {
    if (modelFilter !== 'all' && !modelFilterOptions.some((m) => m.id === modelFilter)) {
      setModelFilter('all');
    }
  }, [modelFilter, modelFilterOptions]);

  const providerFilteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedRows.filter((r) => {
      if (providerFilter !== 'all' && r.source !== providerFilter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (modelFilter !== 'all' && r.modelId !== modelFilter) return false;
      if (q) {
        const hay = `${r.modelName} ${r.modelId} ${r.configKey} ${r.server}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedRows, modelFilter, providerFilter, search, typeFilter]);

  const getRowCurrentVcoin = useCallback(
    (r: TstPricingRow) => {
      const key = `${r.modelId}::${r.configKey}`;
      return drafts[key] ?? dbPriceMap.get(key) ?? r.vcoin;
    },
    [dbPriceMap, drafts]
  );

  const missingTotalCount = useMemo(
    () => combinedRows.filter((r) => getRowCurrentVcoin(r) <= 0).length,
    [combinedRows, getRowCurrentVcoin]
  );

  const missingProviderCount = useMemo(
    () => providerFilteredRows.filter((r) => getRowCurrentVcoin(r) <= 0).length,
    [getRowCurrentVcoin, providerFilteredRows]
  );

  const filteredRows = useMemo(() => {
    if (priceFilter === 'missing') {
      return providerFilteredRows.filter((r) => getRowCurrentVcoin(r) <= 0);
    }
    return providerFilteredRows;
  }, [getRowCurrentVcoin, priceFilter, providerFilteredRows]);

  const featureModelOptions = useMemo(() => {
    const result = {} as Record<GenerationProviderRouteKey, Array<{ id: string; name: string }>>;
    for (const route of GENERATION_PROVIDER_ROUTE_OPTIONS) {
      const expectedType =
        route.key === 'video_generation'
          ? 'video'
          : route.key === 'motion_control'
            ? 'motion-control'
            : 'image';
      const models = new Map<string, string>();
      for (const row of liveRows) {
        if (row.type !== expectedType) continue;
        const id = canonicalGenerationModelId(row.modelId);
        if (id && !models.has(id)) models.set(id, row.modelName || row.modelId);
      }
      if (expectedType === 'image') {
        models.set('gpt-image-2.5-flare', 'GPT · GPT Image 2.5 Flare');
        models.set('gpt-image-2.5-sunburst', 'GPT · GPT Image 2.5 Sunburst');
        models.set('gpt-image-2.6-flare', 'GPT · GPT Image 2.6 Flare');
        models.set('gpt-image-2.6-sunburst', 'GPT · GPT Image 2.6 Sunburst');
        models.set('nano-banana-2.1', 'GPTi2 · Nano Banana 2.1');
        models.set('nano-banana-3', 'GPTi2 · Nano Banana 3');
        models.set('nano-banana-pro', 'GPTi2 · Nano Banana Pro');
      }
      if (route.key === 'video_maxh3') {
        for (const row of getMaxH3PricingRows()) {
          const id = canonicalGenerationModelId(row.modelId);
          if (id && !models.has(id)) models.set(id, row.modelName || row.modelId);
        }
      } else if (route.key === 'motion_control') {
        models.set('minimax-h3-motion', 'MiniMax H3 Motion Control (MaxH3)');
      } else if (route.key === 'video_generation') {
        const labels: Record<string, string> = {
          'veo3.1-fast': 'VEO 3.1 Fast',
          'veo3.1-lite': 'VEO 3.1 Lite',
          'veo3.1-omni': 'VEO 3.1 Omni',
          'veo3.1-quality': 'VEO 3.1 Quality',
        };
        for (const modelId of VEO3_VIDEO_MODELS) models.set(modelId, labels[modelId]);
      }
      result[route.key] = Array.from(models, ([id, name]) => ({ id, name })).sort((a, b) =>
        a.name.localeCompare(b.name, 'vi')
      );
    }
    return result;
  }, [liveRows]);

  const pricingServerGroups = useMemo(() => {
    const map = new Map<string, { modelId: string; modelName: string; type: string; servers: Set<string> }>();
    for (const row of liveRows) {
      if (row.type === 'edit' || !row.server) continue;
      const existing = map.get(row.modelId) || {
        modelId: row.modelId,
        modelName: row.modelName,
        type: row.type,
        servers: new Set<string>(),
      };
      existing.servers.add(row.server);
      map.set(row.modelId, existing);
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      servers: Array.from(g.servers).sort((a, b) => a.localeCompare(b)),
    }));
  }, [liveRows]);

  const activeAutoDisabledCombos = useMemo(() => {
    const now = Date.now();
    return Object.entries(serverAvailability.autoDisabledCombos || {})
      .flatMap(([modelId, combos]) =>
        (Array.isArray(combos) ? combos : [])
          .map((entry) => ({
            modelId,
            serverId: String(entry.serverId || '').trim().toLowerCase(),
            speed: String(entry.speed || '').trim().toLowerCase(),
            disabledUntil: String(entry.disabledUntil || ''),
            hiddenAt: entry.hiddenAt ? String(entry.hiddenAt) : undefined,
            reason: entry.reason ? String(entry.reason) : undefined,
            hitCount: Number(entry.hitCount || 0) || 0,
            windowHours: Number(entry.windowHours || 0) || 0,
          }))
          .filter((entry) => entry.serverId && entry.speed && new Date(entry.disabledUntil).getTime() > now)
      )
      .sort((a, b) => new Date(a.disabledUntil).getTime() - new Date(b.disabledUntil).getTime());
  }, [serverAvailability]);

  const persistProviderConfig = async (next: GenerationProviderConfig, okMsg: string) => {
    if (switchingProvider) return;
    setSwitchingProvider(true);
    try {
      const res = await saveGenerationProviderConfig(next);
      if (!res.success) {
        notify(`Không thể lưu cấu hình provider: ${res.error}`, 'error');
        return;
      }
      setProviderConfig(next);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('pv10:provider-config-updated'));
      }
      notify(okMsg, 'success');
    } finally {
      setSwitchingProvider(false);
    }
  };

  const handleMoveFeatureProvider = async (
    featureKey: GenerationProviderRouteKey,
    provider: GenerationProviderMode,
    direction: -1 | 1
  ) => {
    const isMaxH3Route = featureKey === 'video_maxh3';
    const isMotionRoute = featureKey === 'motion_control';
    const isVideoRoute = featureKey === 'video_generation';
    const allowedProviders: GenerationProviderMode[] = isMaxH3Route
      ? ['maxh3']
      : isMotionRoute
        ? ['maxh3', 'tst']
        : isVideoRoute
          ? ['tst']
          : ['gpti2', 'tst'];
    const current = (providerConfig.providerPriorityByFeature?.[featureKey] || allowedProviders).filter(
      (entry, index, list) => allowedProviders.includes(entry) && list.indexOf(entry) === index
    );
    for (const entry of allowedProviders) {
      if (!current.includes(entry)) current.push(entry);
    }
    const index = current.indexOf(provider);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return;
    [current[index], current[nextIndex]] = [current[nextIndex], current[index]];
    const next: GenerationProviderConfig = {
      ...providerConfig,
      provider: isMotionRoute || isMaxH3Route || isVideoRoute ? providerConfig.provider : current[0],
      providerPriorityByFeature: {
        ...(providerConfig.providerPriorityByFeature || {}),
        [featureKey]: current,
      },
    };
    await persistProviderConfig(next, 'Đã cập nhật thứ tự ưu tiên cho chức năng.');
  };

  const handleChangeFeatureAllowedModels = async (
    featureKey: GenerationProviderRouteKey,
    nextValue: 'default' | 'all' | string[]
  ) => {
    const nextAllowed = { ...(providerConfig.allowedModelsByFeature || {}) };
    if (nextValue === 'default') delete nextAllowed[featureKey];
    else if (nextValue === 'all') nextAllowed[featureKey] = ['*'];
    else if (nextValue.length > 0) {
      nextAllowed[featureKey] = Array.from(new Set(nextValue.map((v) => v.trim().toLowerCase()).filter(Boolean)));
    } else {
      notify('Mỗi chức năng bị giới hạn phải có ít nhất một model.', 'warning');
      return;
    }
    await persistProviderConfig(
      { ...providerConfig, allowedModelsByFeature: nextAllowed },
      'Đã cập nhật danh sách model cho chức năng.'
    );
  };

  const handleToggleModelVisibility = (featureKey: GenerationProviderRouteKey, modelId: string) => {
    const normalizedModelId = modelId.trim().toLowerCase();
    const configuredModels = getAllowedModelsForFeature(
      { allowedModelsByFeature: providerConfig.allowedModelsByFeature },
      featureKey
    );
    const availableModels = (featureModelOptions[featureKey] || []).map((m) => m.id);
    const visibleModels = configuredModels || availableModels;
    const nextModels = visibleModels.includes(normalizedModelId)
      ? visibleModels.filter((id) => id !== normalizedModelId)
      : [...visibleModels, normalizedModelId];
    void handleChangeFeatureAllowedModels(featureKey, nextModels);
  };

  const handleChangeDefaultModel = async (
    featureKey: GenerationProviderRouteKey,
    surface: 'desktop' | 'mobile',
    modelId: string
  ) => {
    const nextDefaults = {
      ...(providerConfig.defaultModelByFeature || {}),
      [featureKey]: {
        ...(providerConfig.defaultModelByFeature?.[featureKey] || {}),
        [surface]: modelId || undefined,
      },
    };
    await persistProviderConfig(
      { ...providerConfig, defaultModelByFeature: nextDefaults },
      'Đã cập nhật model mặc định.'
    );
  };

  const persistServerAvailability = async (next: TstServerAvailabilityConfig, okMsg: string) => {
    const res = await saveTstServerAvailabilityConfig(next);
    if (!res.success) {
      notify(`Lỗi lưu cấu hình server: ${res.error}`, 'error');
      return false;
    }
    setServerAvailability(next);
    notify(okMsg, 'success');
    return true;
  };

  const handleToggleProviderServer = async (
    provider: GenerationProviderMode,
    modelId: string,
    serverId: string
  ) => {
    const normalizedModelId = modelId.trim().toLowerCase();
    const normalizedServerId = serverId.trim().toLowerCase();
    if (!normalizedModelId || !normalizedServerId) return;

    if (provider === 'tst') {
      const currentDisabled = new Set(serverAvailability.disabledByModel?.[normalizedModelId] || []);
      if (currentDisabled.has(normalizedServerId)) currentDisabled.delete(normalizedServerId);
      else currentDisabled.add(normalizedServerId);
      const nextDisabled = { ...(serverAvailability.disabledByModel || {}) };
      if (currentDisabled.size > 0) nextDisabled[normalizedModelId] = Array.from(currentDisabled);
      else delete nextDisabled[normalizedModelId];

      await persistServerAvailability(
        {
          ...serverAvailability,
          disabledByModel: nextDisabled,
          updatedAt: new Date().toISOString(),
        },
        'Đã cập nhật trạng thái server TST.'
      );
      return;
    }

    const providerMap = serverAvailability.disabledByProviderModel || {};
    const gommoDisabled = { ...(providerMap.gommo || {}) };
    const set = new Set(gommoDisabled[normalizedModelId] || []);
    if (set.has(normalizedServerId)) set.delete(normalizedServerId);
    else set.add(normalizedServerId);
    if (set.size > 0) gommoDisabled[normalizedModelId] = Array.from(set);
    else delete gommoDisabled[normalizedModelId];

    await persistServerAvailability(
      {
        ...serverAvailability,
        disabledByProviderModel: { ...providerMap, gommo: gommoDisabled },
        updatedAt: new Date().toISOString(),
      },
      'Đã cập nhật máy chủ dự phòng.'
    );
  };

  const handleEnableAllServers = async () => {
    await persistServerAvailability(
      {
        disabledByModel: {},
        disabledByProviderModel: serverAvailability.disabledByProviderModel || {},
        autoDisabledCombos: serverAvailability.autoDisabledCombos || {},
        manualReopenedCombos: serverAvailability.manualReopenedCombos || {},
        updatedAt: new Date().toISOString(),
      },
      'Đã bật tất cả server.'
    );
  };

  const handleFastOnlyServers = async () => {
    const nextDisabled: Record<string, string[]> = {};
    for (const group of pricingServerGroups) {
      const id = group.modelId.trim().toLowerCase();
      const servers = group.servers.map((s) => s.trim().toLowerCase());
      if (!servers.includes('fast')) continue;
      const disabled = servers.filter((s) => s !== 'fast');
      if (disabled.length > 0) nextDisabled[id] = disabled;
    }
    await persistServerAvailability(
      {
        disabledByModel: nextDisabled,
        disabledByProviderModel: serverAvailability.disabledByProviderModel || {},
        autoDisabledCombos: serverAvailability.autoDisabledCombos || {},
        manualReopenedCombos: serverAvailability.manualReopenedCombos || {},
        updatedAt: new Date().toISOString(),
      },
      'Đã chuyển sang chế độ chỉ dùng FAST.'
    );
  };

  const handleManualReopenCombo = async (modelId: string, serverId: string, speed: string) => {
    const key = `${modelId}::${serverId}::${speed}`;
    setReopeningKey(key);
    try {
      const nextAutoDisabled = Object.fromEntries(
        Object.entries(serverAvailability.autoDisabledCombos || {})
          .map(([mId, combos]) => [
            mId,
            (Array.isArray(combos) ? combos : []).filter(
              (c) =>
                !(
                  mId === modelId &&
                  String(c?.serverId || '').trim().toLowerCase() === serverId &&
                  String(c?.speed || '').trim().toLowerCase() === speed
                )
            ),
          ])
          .filter(([, combos]) => Array.isArray(combos) && combos.length > 0)
      );

      await persistServerAvailability(
        {
          disabledByModel: serverAvailability.disabledByModel || {},
          disabledByProviderModel: serverAvailability.disabledByProviderModel || {},
          autoDisabledCombos: nextAutoDisabled,
          manualReopenedCombos: {
            ...(serverAvailability.manualReopenedCombos || {}),
            [modelId]: [
              ...((serverAvailability.manualReopenedCombos?.[modelId] || []).filter(
                (c) =>
                  !(
                    String(c?.serverId || '').trim().toLowerCase() === serverId &&
                    String(c?.speed || '').trim().toLowerCase() === speed
                  )
              )),
              { serverId, speed, reopenedAt: new Date().toISOString() },
            ],
          },
          updatedAt: new Date().toISOString(),
        },
        'Đã mở lại combo thủ công.'
      );
    } finally {
      setReopeningKey(null);
    }
  };

  const dirtyCount = Object.keys(drafts).length;
  const uniqueModelCount = useMemo(() => new Set(liveRows.map((r) => r.modelId)).size, [liveRows]);

  const handleSaveAll = async () => {
    if (dirtyCount === 0 || savingBatch) return;
    setSavingBatch(true);
    try {
      const updates: ModelPricing[] = Object.entries(drafts).map(([k, val]) => {
        const [modelId, optionId] = k.split('::');
        const existing = dbPrices.find((p) => p.model_id === modelId && p.option_id === optionId);
        const liveRow = combinedRows.find((r) => r.modelId === modelId && r.configKey === optionId);
        return {
          id: existing?.id || `${modelId}::${optionId}`,
          model_id: modelId,
          option_id: optionId,
          tst_price_credits: existing?.tst_price_credits ?? liveRow?.credits ?? 0,
          audition_price_vcoin: Number(val),
          updated_at: new Date().toISOString(),
        };
      });
      await saveModelPricingBatch(updates);
      setDrafts({});
      localStorage.removeItem(PRICING_DRAFTS_KEY);
      notify(`Đã lưu ${updates.length} mức giá lên Supabase!`, 'success');
      void load();
    } catch {
      notify('Lỗi khi lưu bảng giá hàng loạt.', 'error');
    } finally {
      setSavingBatch(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Header + Refresh 2 Providers */}
      <div className="tst-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="pv-display text-base font-extrabold text-[var(--pv-text)] uppercase tracking-wide">
            Bảng giá dịch vụ AI &amp; Đồng bộ nguồn cung
          </h2>
          <p className="text-xs text-[var(--pv-muted)] mt-1">
            Tùy chỉnh giá Vcoin tiêu thụ của từng mô hình AI render (Single/Couple Character, Video Motion, Tách nền...).
          </p>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={async () => {
            clearTstCatalogCache();
            await syncTSTPrices().catch(() => {});
            await fetchProviderCatalog(true, true).catch(() => {});
            await load();
            notify('Đã làm mới giá của hai nguồn theo thời gian thực.', 'success');
          }}
          className="px-4 py-2.5 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] hover:border-[var(--pv-accent)] text-xs font-extrabold text-[var(--pv-accent-deep)] shrink-0 cursor-pointer disabled:opacity-50"
        >
          {syncing ? 'Đang làm mới...' : 'Làm mới 2 provider'}
        </button>
      </div>

      {/* 1.5. Chọn giao diện Tạo Video AI hiển thị */}
      <section className="tst-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[var(--pv-accent)]/30">
        <div>
          <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)] uppercase tracking-wide">
            Hiển thị giao diện Tạo Video AI
          </h3>
          <p className="text-xs text-[var(--pv-muted)] mt-1">
            Chọn giao diện chức năng Tạo Video nào được hiển thị cho người dùng (TST, MaxH3 hoặc cả hai).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {([
            { id: 'tst' as VideoInterfaceId, label: 'Tạo Video AI (TST)' },
            { id: 'maxh3' as VideoInterfaceId, label: 'Tạo Video AI (MaxH3)' },
          ]).map((item) => {
            const visibleList = getVisibleVideoInterfaces(providerConfig);
            const enabled = visibleList.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={switchingProvider}
                onClick={() => {
                  const nextList: VideoInterfaceId[] = enabled
                    ? visibleList.filter((v) => v !== item.id)
                    : [...visibleList, item.id];
                  if (nextList.length === 0) {
                    notify('Phải giữ hiển thị ít nhất 1 giao diện Tạo Video AI.', 'warning');
                    return;
                  }
                  void persistProviderConfig(
                    { ...providerConfig, visibleVideoInterfaces: nextList },
                    `Đã cập nhật hiển thị giao diện Video (${nextList.map((v) => v.toUpperCase()).join(' + ')}).`
                  );
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  enabled
                    ? 'border-[var(--pv-accent)] bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                    : 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]'
                }`}
              >
                {enabled ? '✓ ' : ''}{item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Hiển thị model cho người dùng */}
      <section className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-[var(--pv-border)] pb-3.5">
          <div>
            <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)] uppercase tracking-wide">
              Hiển thị model cho người dùng
            </h3>
            <p className="text-xs text-[var(--pv-muted)] mt-1">
              Tắt model tại đây để ẩn khỏi giao diện tạo ảnh hoặc tạo video. Cấu hình cũng được kiểm tra lại khi nhận job để các yêu cầu cũ không thể dùng model đã tắt.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-[var(--pv-accent)]/40 bg-[var(--pv-accent-soft)] px-3 py-1 text-[10px] font-extrabold uppercase text-[var(--pv-accent-deep)]">
            Áp dụng ngay
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {MODEL_VISIBILITY_ROUTE_OPTIONS.map((route) => {
            const models = featureModelOptions[route.key] || [];
            const configuredModels = getAllowedModelsForFeature(
              { allowedModelsByFeature: providerConfig.allowedModelsByFeature },
              route.key
            );
            return (
              <div
                key={`visibility_${route.key}`}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-[var(--pv-text)]">{route.label}</div>
                    <div className="mt-1 text-[10.5px] leading-relaxed text-[var(--pv-muted)]">{route.description}</div>
                  </div>
                  <span className="rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] px-2 py-0.5 text-[10px] font-bold pv-mono text-[var(--pv-muted)] shrink-0">
                    {configuredModels ? `${configuredModels.length}/${models.length}` : `${models.length}/${models.length}`}
                  </span>
                </div>

                <div className="mt-3 max-h-60 space-y-3 overflow-y-auto pr-1">
                  {groupModelsByFamily(models).map(([family, familyModels]) => (
                    <div key={`${route.key}_${family}`} className="space-y-1.5">
                      <div className="px-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--pv-dim)]">
                        {family}
                      </div>
                      {familyModels.map((model) => {
                        const visible = configuredModels === null || configuredModels.includes(model.id);
                        return (
                          <div
                            key={`visibility_${route.key}_${model.id}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-bold text-[var(--pv-text)]">{model.name}</div>
                              <div className="truncate pv-mono text-[9.5px] text-[var(--pv-dim)]">{model.id}</div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={visible}
                              disabled={switchingProvider}
                              onClick={() => handleToggleModelVisibility(route.key, model.id)}
                              className={`relative h-5 w-10 shrink-0 rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                                visible
                                  ? 'border-emerald-500/50 bg-emerald-500'
                                  : 'border-[var(--pv-border)] bg-[var(--pv-panel)]'
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                                  visible ? 'translate-x-5' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  {models.length === 0 && (
                    <div className="rounded-xl border border-dashed border-[var(--pv-border)] px-3 py-5 text-center text-[11px] text-[var(--pv-dim)]">
                      Chưa có model khả dụng từ catalog.
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Provider, model và server theo từng chức năng */}
      <section className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div>
            <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)] uppercase tracking-wide">
              Provider, model và server theo từng chức năng
            </h3>
            <p className="text-xs text-[var(--pv-muted)] mt-1">
              Chọn API nào sẽ hiển thị model và server realtime của API đó. Trạng thái server được đồng bộ giữa giao diện và backend.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleEnableAllServers()}
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-300 cursor-pointer"
            >
              Bật toàn bộ máy chủ
            </button>
            <button
              type="button"
              onClick={() => void handleFastOnlyServers()}
              className="rounded-xl border border-[var(--pv-accent)]/40 bg-[var(--pv-accent-soft)] px-3 py-2 text-[11px] font-bold text-[var(--pv-accent-deep)] cursor-pointer"
            >
              Chỉ dùng FAST
            </button>
            <button
              type="button"
              onClick={() => void handleEnableAllServers()}
              className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] px-3 py-2 text-[11px] font-bold text-[var(--pv-text)] cursor-pointer"
            >
              Khôi phục dữ liệu live
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {GENERATION_PROVIDER_ROUTE_OPTIONS.map((route) => {
            const isMaxH3Route = route.key === 'video_maxh3';
            const isMotionRoute = route.key === 'motion_control';
            const isVideoRoute = route.key === 'video_generation';
            const providerOptions: GenerationProviderMode[] = isMaxH3Route
              ? ['maxh3']
              : isMotionRoute
                ? ['maxh3', 'tst']
                : isVideoRoute
                  ? ['tst']
                  : ['gpti2', 'tst'];
            const configuredPriority = providerConfig.providerPriorityByFeature?.[route.key] || [];
            const defaultProvider = isMaxH3Route
              ? 'maxh3'
              : isMotionRoute
                ? (providerConfig.providerByFeature?.[route.key] || DEFAULT_PROVIDER_BY_FEATURE[route.key] || 'maxh3')
                : isVideoRoute
                  ? 'tst'
                  : (providerConfig.providerByFeature?.[route.key] ||
                      DEFAULT_PROVIDER_BY_FEATURE[route.key] ||
                      providerConfig.provider);
            const featurePriority = [
              ...configuredPriority.filter((p) => providerOptions.includes(p)),
              ...(configuredPriority.length === 0 && providerOptions.includes(defaultProvider) ? [defaultProvider] : []),
              ...providerOptions.filter((p) => !configuredPriority.includes(p) && p !== defaultProvider),
            ];
            const effectiveProvider = featurePriority[0];
            const explicitModels = providerConfig.allowedModelsByFeature?.[route.key];
            const effectiveAllowedModels = getAllowedModelsForFeature(
              { allowedModelsByFeature: providerConfig.allowedModelsByFeature },
              route.key
            );
            const modelOptions = featureModelOptions[route.key] || [];
            const usesDefaultModels = !explicitModels;
            const allowsAllModels =
              explicitModels?.includes('*') || (!explicitModels && !DEFAULT_ALLOWED_MODELS_BY_FEATURE[route.key]);

            const providerModelOptions = modelOptions.filter((model) =>
              effectiveProvider === 'gpti2'
                ? [
                    'gpt-image-2.5-flare',
                    'gpt-image-2.5-sunburst',
                    'gpt-image-2.6-flare',
                    'gpt-image-2.6-sunburst',
                    'nano-banana-2.1',
                    'nano-banana-3',
                    'nano-banana-pro',
                  ].includes(model.id)
                : effectiveProvider === 'maxh3'
                  ? getMaxH3PricingRows().some((row) => row.modelId === model.id)
                  : liveRows.some((row) => row.modelId.trim().toLowerCase() === model.id)
            );
            const visibleModelOptions = effectiveAllowedModels
              ? providerModelOptions.filter((m) => effectiveAllowedModels.includes(m.id))
              : providerModelOptions;

            return (
              <div
                key={route.key}
                className="rounded-2xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[var(--pv-text)]">{route.label}</div>
                    <div className="mt-0.5 text-[10.5px] leading-relaxed text-[var(--pv-muted)]">{route.description}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--pv-accent-soft)] px-2.5 py-0.5 text-[9.5px] font-extrabold uppercase text-[var(--pv-accent-deep)]">
                    {effectiveProvider === 'gpti2' ? 'API 1 · GPTi2' : effectiveProvider === 'maxh3' ? 'API MaxH3' : 'API 2 · TST'}
                  </span>
                </div>

                {/* Priority order */}
                <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2.5 space-y-1.5">
                  <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--pv-dim)]">
                    Thứ tự ưu tiên (1 chạy trước)
                  </div>
                  {featurePriority.map((provider, index) => {
                    const label = provider === 'gpti2' ? 'API 1 · GPTi2' : provider === 'maxh3' ? 'API MaxH3' : 'API 2 · TST';
                    return (
                      <div
                        key={`${route.key}_${provider}`}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                          index === 0
                            ? 'border-[var(--pv-accent)]/45 bg-[var(--pv-accent-soft)]/50'
                            : 'border-[var(--pv-border)]'
                        }`}
                      >
                        <span className="text-[10.5px] font-bold text-[var(--pv-text)]">
                          {index + 1}. {label}
                        </span>
                        <span className="flex gap-1">
                          <button
                            type="button"
                            disabled={switchingProvider || index === 0}
                            onClick={() => void handleMoveFeatureProvider(route.key, provider, -1)}
                            className="rounded border border-[var(--pv-border)] px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-30 cursor-pointer"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={switchingProvider || index === featurePriority.length - 1}
                            onClick={() => void handleMoveFeatureProvider(route.key, provider, 1)}
                            className="rounded border border-[var(--pv-border)] px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-30 cursor-pointer"
                          >
                            ↓
                          </button>
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Allowed models */}
                <div className="border-t border-[var(--pv-border)] pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--pv-dim)]">
                      Model được phép
                    </span>
                    <span className="text-[10px] font-bold text-[var(--pv-muted)]">
                      {effectiveAllowedModels ? `${effectiveAllowedModels.length} model` : 'Không giới hạn'}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={switchingProvider}
                      onClick={() => void handleChangeFeatureAllowedModels(route.key, 'default')}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                        usesDefaultModels
                          ? 'border-[var(--pv-accent)] bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                          : 'border-[var(--pv-border)] text-[var(--pv-muted)]'
                      }`}
                    >
                      Mặc định
                    </button>
                    <button
                      type="button"
                      disabled={switchingProvider}
                      onClick={() => void handleChangeFeatureAllowedModels(route.key, 'all')}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                        allowsAllModels && !usesDefaultModels
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'border-[var(--pv-border)] text-[var(--pv-muted)]'
                      }`}
                    >
                      Tất cả
                    </button>
                  </div>
                  <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                    {providerModelOptions.map((model) => {
                      const checked = effectiveAllowedModels?.includes(model.id) ?? true;
                      return (
                        <label
                          key={`${route.key}_${model.id}`}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-surface)] px-2.5 py-1.5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={switchingProvider}
                            onChange={() => {
                              const current = effectiveAllowedModels || providerModelOptions.map((e) => e.id);
                              const next = checked
                                ? current.filter((id) => id !== model.id)
                                : [...current, model.id];
                              void handleChangeFeatureAllowedModels(route.key, next);
                            }}
                            className="h-3.5 w-3.5 accent-[#076f77]"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-[10.5px] font-bold text-[var(--pv-text)]">{model.name}</span>
                            <span className="block truncate pv-mono text-[9px] text-[var(--pv-dim)]">{model.id}</span>
                          </span>
                        </label>
                      );
                    })}
                    {providerModelOptions.length === 0 && (
                      <div className="text-[10.5px] text-amber-500">Chưa có model live phù hợp với chức năng này.</div>
                    )}
                  </div>
                </div>

                {/* Default models desktop/mobile */}
                {!isVideoRoute && (
                  <div className="grid grid-cols-2 gap-2">
                    {(['desktop', 'mobile'] as const).map((surface) => {
                      const configured = providerConfig.defaultModelByFeature?.[route.key]?.[surface] || '';
                      return (
                        <label key={`${route.key}_${surface}`} className="text-[9.5px] font-bold text-[var(--pv-muted)] space-y-1">
                          <span>Mặc định {surface === 'desktop' ? 'PC' : 'Mobile'}</span>
                          <select
                            value={configured}
                            disabled={switchingProvider}
                            onChange={(e) => void handleChangeDefaultModel(route.key, surface, e.target.value)}
                            className="w-full h-8 rounded-lg border border-[var(--pv-border)] bg-[var(--pv-surface)] px-2 text-[10.5px] font-bold text-[var(--pv-text)]"
                          >
                            <option value="">Theo model đầu tiên</option>
                            {modelOptions.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Realtime servers */}
                <div className="border-t border-[var(--pv-border)] pt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--pv-dim)]">
                      Server {effectiveProvider.toUpperCase()} realtime
                    </span>
                    <span className="text-[9.5px] text-[var(--pv-dim)]">Dùng chung toàn hệ thống</span>
                  </div>
                  <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                    {visibleModelOptions.map((model) => {
                      const tstGroup = pricingServerGroups.find((g) => g.modelId.trim().toLowerCase() === model.id);
                      const gommoModel = gommoCatalog?.models.find((e: any) => e.auditionModelId.trim().toLowerCase() === model.id);
                      const serverOptions =
                        effectiveProvider === 'gpti2'
                          ? [{ id: GPTI2_SERVER_ID, label: GPTI2_SERVER_LABEL }]
                          : effectiveProvider === 'maxh3'
                            ? [{ id: MAXH3_SERVER_ID, label: MAXH3_SERVER_LABEL }]
                            : effectiveProvider === 'tst'
                              ? (tstGroup?.servers || []).map((sid) => ({ id: sid, label: tstServerToUi(sid) }))
                              : gommoModel
                                ? getGommoServerGroups(gommoModel).map((g) => ({ id: g.id, label: g.label }))
                                : [];
                      return (
                        <div key={`${route.key}_${model.id}_srv`} className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2">
                          <div className="truncate text-[10.5px] font-bold text-[var(--pv-text)]">{model.name}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {serverOptions.map((so) => {
                              const enabled =
                                effectiveProvider === 'gpti2' || effectiveProvider === 'maxh3'
                                  ? true
                                  : isProviderServerEnabledForModel(serverAvailability, effectiveProvider, model.id, so.id);
                              return (
                                <button
                                  key={`${route.key}_${model.id}_${so.id}`}
                                  type="button"
                                  onClick={() => {
                                    if (effectiveProvider !== 'gpti2' && effectiveProvider !== 'maxh3') {
                                      void handleToggleProviderServer(effectiveProvider, model.id, so.id);
                                    }
                                  }}
                                  className={`rounded-lg border px-2 py-1 text-[9.5px] font-extrabold uppercase cursor-pointer ${
                                    enabled
                                      ? 'border-[var(--pv-accent)]/40 bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                                      : 'border-red-500/35 bg-red-500/10 text-red-500'
                                  }`}
                                >
                                  {so.label} · {enabled ? 'Bật' : 'Khóa'}
                                </button>
                              );
                            })}
                            {serverOptions.length === 0 && (
                              <span className="text-[10px] text-amber-500">API chưa trả server khả dụng.</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Backup thông minh cho job tạo ảnh */}
      <div className="tst-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="pv-display text-xs font-extrabold uppercase tracking-wider text-[var(--pv-text)]">
            Backup thông minh cho job tạo ảnh
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--pv-muted)]">
            Khi nguồn chính xác nhận job thất bại, hệ thống thử máy chủ khác đang bật của cùng model (ưu tiên FAST), rồi mới chuyển sang nguồn dự phòng. Không chuyển nguồn khi chỉ timeout để tránh tạo ảnh trùng; Vcoin chỉ trừ một lần.
          </p>
        </div>
        <button
          type="button"
          disabled={switchingProvider}
          onClick={() =>
            void persistProviderConfig(
              { ...providerConfig, smartFallbackEnabled: providerConfig.smartFallbackEnabled === false },
              'Đã cập nhật Smart Provider Fallback.'
            )
          }
          className={`min-w-[180px] rounded-xl border px-4 py-2.5 text-xs font-extrabold uppercase cursor-pointer disabled:opacity-50 ${
            providerConfig.smartFallbackEnabled !== false
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
              : 'border-[var(--pv-border)] bg-[var(--pv-panel)] text-[var(--pv-muted)]'
          }`}
        >
          {providerConfig.smartFallbackEnabled !== false ? 'Đang bật backup' : 'Đang tắt backup'}
        </button>
      </div>

      {/* 5. 4 Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="tst-card rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase text-[var(--pv-muted)]">Cấu hình live</div>
          <div className="pv-display text-2xl font-extrabold text-[var(--pv-text)] pv-mono">{combinedRows.length}</div>
          <div className="text-[10.5px] text-[var(--pv-dim)]">Bao gồm image, video, motion control, Grok và Nano Banana.</div>
        </div>
        <div className="tst-card rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase text-[var(--pv-muted)]">Models</div>
          <div className="pv-display text-2xl font-extrabold text-[#076f77] pv-mono">{uniqueModelCount}</div>
          <div className="text-[10.5px] text-[var(--pv-dim)]">Nguồn live lấy trực tiếp từ catalog của API.</div>
        </div>
        <div className="tst-card rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase text-[var(--pv-muted)]">Quy đổi gốc</div>
          <div className="text-xs font-extrabold text-[var(--pv-text)] pv-mono pt-1">1 Credit = 40đ · 1 Vcoin = 1.000đ</div>
          <div className="text-[10.5px] text-[var(--pv-dim)]">Tính lãi gộp tự động theo giá bán AUDITION AI.</div>
        </div>
        <div className="tst-card rounded-2xl p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase text-[var(--pv-muted)]">API 2 dự phòng</div>
          <div className={`text-lg font-extrabold pt-0.5 ${gommoCatalog?.configured ? 'text-emerald-500' : 'text-amber-500'}`}>
            {gommoCatalog?.configured ? `${gommoCatalog.models.length} model` : 'Chưa cấu hình'}
          </div>
          <div className="text-[10.5px] text-[var(--pv-dim)]">
            {gommoCatalogError ||
              (gommoCatalog?.vndPerCredit
                ? `Quy đổi ${gommoCatalog.vndPerCredit}đ / Credit.`
                : 'Giữ nguyên đơn vị Credit theo catalog.')}
          </div>
        </div>
      </div>

      {/* 6. Kling per-second warning */}
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs">
        <div className="font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">
          Kling tính phí theo giây
        </div>
        <p className="mt-1 text-[var(--pv-muted)] leading-relaxed">
          Các model Kling Video và Kling/Motion Control dùng đơn vị <b>Vcoin/s</b>. Trong bảng bên dưới, ô AUDITION AI của các dòng này là giá mỗi giây, không phải giá trọn gói. Tổng phí người dùng trả = giá mỗi giây × số giây video.
        </p>
      </div>

      {/* 7. Lưu giá AUDITION AI bar */}
      <div className="tst-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">Lưu giá AUDITION AI</h3>
          <p className="text-xs text-[var(--pv-muted)] mt-1">
            Mỗi thay đổi giá sẽ được giữ tạm ngay trên máy của bạn. Nếu chưa bấm lưu, F5 vẫn giữ bản nháp nhưng chưa cập nhật vào database.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-2 rounded-xl border text-xs font-bold ${
              dirtyCount > 0
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {dirtyCount > 0 ? `${dirtyCount} thay đổi chưa lưu` : 'Tất cả thay đổi đã được lưu'}
          </span>
          <button
            type="button"
            disabled={dirtyCount === 0 || savingBatch}
            onClick={() => void handleSaveAll()}
            className="px-4 py-2 rounded-xl bg-[var(--pv-accent)] text-[#04212a] text-xs font-extrabold disabled:opacity-45 cursor-pointer"
          >
            {savingBatch ? 'Đang lưu...' : 'Lưu tất cả thay đổi'}
          </button>
        </div>
      </div>

      {/* 8. Combo Auto-Hide Đang Hoạt Động */}
      <div className="tst-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">Combo Auto-Hide Đang Hoạt Động</h3>
            <p className="text-xs text-[var(--pv-muted)] mt-1">
              Tự động khóa tạm đúng combo model + tốc độ + server nếu có hơn 5 job timeout trong 5 giờ.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] text-xs font-bold pv-mono">
            {activeAutoDisabledCombos.length} combo
          </span>
        </div>

        {activeAutoDisabledCombos.length === 0 ? (
          <div className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 text-xs font-semibold text-[var(--pv-muted)]">
            Hiện chưa có combo nào đang bị auto-hide.
          </div>
        ) : (
          <div className="space-y-3">
            {activeAutoDisabledCombos.map((entry) => {
              const reopenKey = `${entry.modelId}::${entry.serverId}::${entry.speed}`;
              return (
                <div key={reopenKey} className="rounded-xl border border-[var(--pv-border)] bg-[var(--pv-panel)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="grid flex-1 grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
                    {[
                      { label: 'Model', value: entry.modelId },
                      { label: 'Tốc độ', value: tstSpeedToUi(entry.speed) || entry.speed },
                      { label: 'Server', value: tstServerToUi(entry.serverId) || entry.serverId.toUpperCase() },
                      { label: 'Lý do', value: entry.reason || 'image_timeout_cluster' },
                      { label: 'Timeout', value: String(entry.hitCount || 0) },
                      { label: 'Cửa sổ', value: `${entry.windowHours || 5} giờ` },
                      { label: 'Bắt đầu ẩn', value: entry.hiddenAt ? new Date(entry.hiddenAt).toLocaleString('vi-VN') : '-' },
                      { label: 'Mở lại lúc', value: entry.disabledUntil ? new Date(entry.disabledUntil).toLocaleString('vi-VN') : '-' },
                    ].map((item) => (
                      <div key={`${reopenKey}_${item.label}`} className="rounded-lg border border-[var(--pv-border)] bg-[var(--pv-surface)] p-2">
                        <div className="text-[9.5px] uppercase text-[var(--pv-dim)] font-bold">{item.label}</div>
                        <div className="mt-1 text-[11px] font-bold text-[var(--pv-text)] break-words">{item.value}</div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={reopeningKey === reopenKey}
                    onClick={() => void handleManualReopenCombo(entry.modelId, entry.serverId, entry.speed)}
                    className="px-4 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {reopeningKey === reopenKey ? 'Đang mở lại...' : 'Mở lại thủ công'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 9. Cấu hình giá Vcoin (Full 13-col table) */}
      <div className="tst-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="pv-display text-sm font-extrabold text-[var(--pv-text)]">
              Cấu hình giá Vcoin ({filteredRows.length} cấu hình)
            </h3>
            <p className="text-xs text-[var(--pv-muted)] mt-1">
              Giá AUDITION AI dùng chung cho hai nguồn; hiện còn <b>{missingTotalCount}</b> cấu hình chưa có giá.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 gap-1 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]">
              {[
                { id: 'all' as const, label: `Tất cả nguồn (${combinedRows.length})` },
                { id: 'tst' as const, label: `TST (${tstCount})` },
                { id: 'gpti2' as const, label: `GPTi2 (${gpti2Count})` },
                { id: 'maxh3' as const, label: `MaxH3 (${maxh3Count})` },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProviderFilter(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    providerFilter === p.id ? 'bg-[var(--pv-accent)] text-[#04212a]' : 'text-[var(--pv-muted)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="inline-flex p-1 gap-1 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)]">
              <button
                type="button"
                onClick={() => setPriceFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  priceFilter === 'all' ? 'bg-[#076f77] text-white' : 'text-[var(--pv-muted)]'
                }`}
              >
                Tất cả ({providerFilteredRows.length})
              </button>
              <button
                type="button"
                onClick={() => setPriceFilter('missing')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  priceFilter === 'missing' ? 'bg-amber-500 text-black' : 'text-amber-600 dark:text-amber-300'
                }`}
              >
                Chưa có giá ({missingProviderCount})
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="inline-flex flex-wrap p-1 gap-1 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] shrink-0">
            {[
              { id: 'all' as const, label: `Tất cả loại (${typeCounts.all})` },
              { id: 'image' as const, label: `Tạo ảnh (${typeCounts.image})` },
              { id: 'video' as const, label: `Tạo video (${typeCounts.video})` },
              { id: 'motion-control' as const, label: `Motion (${typeCounts['motion-control']})` },
              { id: 'edit' as const, label: `Edit (${typeCounts.edit})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  typeFilter === t.id ? 'bg-[var(--pv-accent)] text-[#04212a]' : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            aria-label="Lọc theo model"
            className="h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs font-semibold text-[var(--pv-text)] lg:w-64 shrink-0"
          >
            <option value="all">Tất cả model ({modelFilterOptions.length} model)</option>
            {modelFilterOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.count})
              </option>
            ))}
          </select>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên model, server, config key..."
            className="flex-1 min-w-[200px] h-9 px-3 rounded-xl bg-[var(--pv-panel)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)]"
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--pv-border)]">
          <table className="w-full text-left border-collapse min-w-[1160px]">
            <thead>
              <tr className="border-b border-[var(--pv-border)] bg-[var(--pv-panel)] text-[10px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
                <th className="py-2.5 px-3">Loại</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3">Server</th>
                <th className="py-2.5 px-2.5">Độ P.Giải</th>
                <th className="py-2.5 px-2.5">Chất lượng</th>
                <th className="py-2.5 px-2.5">Thời lượng</th>
                <th className="py-2.5 px-2.5">Tốc độ</th>
                <th className="py-2.5 px-2.5 text-center">Audio</th>
                <th className="py-2.5 px-2.5 text-right">TST Credits</th>
                <th className="py-2.5 px-2.5 text-right">TST VNĐ</th>
                <th className="py-2.5 px-3 text-right">AUDITION AI (VC)</th>
                <th className="py-2.5 px-3 text-right">Lãi gộp</th>
                <th className="py-2.5 px-3">Config Key</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pv-border)] text-xs">
              {filteredRows.map((r, idx) => {
                const key = `${r.modelId}::${r.configKey}`;
                const val = getRowCurrentVcoin(r);
                const costVnd = Math.round((r.credits || 0) * 40);
                const sellVnd = val * 1000;
                const profitVnd = sellVnd - costVnd;
                const isDirty = drafts[key] !== undefined;
                const hasAudio = Boolean((r as any).audio);

                return (
                  <tr key={`${key}-${r.source}-${idx}`} className="hover:bg-[var(--pv-panel)]/50">
                    <td className="py-2 px-3 uppercase text-[10.5px] font-bold text-[var(--pv-muted)]">{r.type}</td>
                    <td className="py-2 px-3 font-bold text-[var(--pv-text)]">{r.modelName}</td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded bg-[var(--pv-panel)] border border-[var(--pv-border)] text-[10.5px] font-bold">
                        {r.source === 'gpti2' ? GPTI2_SERVER_LABEL : r.source === 'maxh3' ? MAXH3_SERVER_LABEL : tstServerToUi(r.server || 'fast')}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 pv-mono text-[11px]">{r.resolution || '—'}</td>
                    <td className="py-2 px-2.5 text-[11px]">{r.quality || '—'}</td>
                    <td className="py-2 px-2.5 pv-mono text-[11px]">
                      {r.duration || '—'}
                      {r.billingUnit === 'second' && (
                        <span className="ml-1 px-1 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-bold">/s</span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-[11px]">{r.speed || '—'}</td>
                    <td className="py-2 px-2.5 text-center text-[11px]">{hasAudio ? '✓' : '—'}</td>
                    <td className="py-2 px-2.5 pv-mono text-[11px] text-right">{r.credits || 0}</td>
                    <td className="py-2 px-2.5 pv-mono text-[11px] text-right text-[var(--pv-muted)]">
                      {costVnd.toLocaleString('vi-VN')}đ
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <input
                          type="number"
                          value={val}
                          onChange={(e) => setDrafts((p) => ({ ...p, [key]: Number(e.target.value) }))}
                          className={`w-20 h-8 px-2 rounded-lg bg-[var(--pv-panel)] border text-right pv-mono font-bold text-xs ${
                            isDirty ? 'border-amber-500 text-amber-500' : 'border-[var(--pv-border)] text-[var(--pv-text)]'
                          }`}
                        />
                        {isDirty && (
                          <button
                            type="button"
                            onClick={async () => {
                              const existing = dbPrices.find((p) => p.model_id === r.modelId && p.option_id === r.configKey);
                              await saveModelPricing({
                                id: existing?.id || `${r.modelId}::${r.configKey}`,
                                model_id: r.modelId,
                                option_id: r.configKey,
                                tst_price_credits: existing?.tst_price_credits ?? r.credits ?? 0,
                                audition_price_vcoin: val,
                                updated_at: new Date().toISOString(),
                              });
                              setDrafts((p) => {
                                const cp = { ...p };
                                delete cp[key];
                                return cp;
                              });
                              notify(`Đã lưu ${r.configKey}`, 'success');
                              void load();
                            }}
                            className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold cursor-pointer"
                          >
                            Lưu
                          </button>
                        )}
                      </div>
                    </td>
                    <td
                      className={`py-2 px-3 text-right pv-mono font-bold ${
                        profitVnd >= 0 ? 'text-emerald-500' : 'text-red-500'
                      }`}
                    >
                      {profitVnd >= 0 ? '+' : ''}
                      {profitVnd.toLocaleString('vi-VN')}đ
                    </td>
                    <td className="py-2 px-3 pv-mono text-[10px] text-[var(--pv-dim)]">{r.configKey}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
