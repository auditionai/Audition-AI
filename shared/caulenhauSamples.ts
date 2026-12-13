export const PROMPT_LIBRARY_PAGE_SIZE = 30;
export const PROMPT_LIBRARY_PENDING_PROMPT_KEY = 'auditionai:pending-caulenhau-prompt';
export const PROMPT_LIBRARY_APPLY_EVENT = 'auditionai:apply-caulenhau-prompt';
const PROMPT_LIBRARY_CACHE_PREFIX = 'auditionai:caulenhau-samples:v2';
const PROMPT_LIBRARY_CACHE_TTL_MS = 5 * 60 * 1000;
const PROMPT_LIBRARY_NEW_WINDOW_MS = 48 * 60 * 60 * 1000;

export type CaulenhauSampleCategoryId = 'all' | 'single' | 'couple' | 'group3' | 'group4' | 'group5' | 'group6' | 'group7' | 'group8';
export type PromptLibrarySortMode = 'newest' | 'popular';

export interface CaulenhauSampleCategory {
  id: CaulenhauSampleCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  categoryId: number | null;
}

export interface CaulenhauSamplePrompt {
  id: string;
  title?: string;
  hashtags?: string[];
  image_url: string;
  thumbnail_url?: string;
  prompt: string;
  category: string;
  source_category_id?: number;
  category_ids?: number[];
  created_at?: string;
  views?: number;
  external_use_count?: number;
  local_use_count?: number;
  total_use_count?: number;
  searchScore?: number;
  searchLearningScore?: number;
}

export interface FetchCaulenhauSamplesOptions {
  query?: string;
  sortMode?: PromptLibrarySortMode;
}

export const CAULENHAU_SAMPLE_CATEGORIES: CaulenhauSampleCategory[] = [
  {
    id: 'all',
    label: 'Tất cả mẫu',
    shortLabel: 'Tất cả',
    description: 'Tìm trong toàn bộ prompt mẫu từ CauLenhAu.',
    categoryId: null,
  },
  {
    id: 'single',
    label: 'Ảnh đơn',
    shortLabel: 'Đơn',
    description: 'Lấy từ chuyên mục Ảnh Nam Nữ trên CauLenhAu.',
    categoryId: 2,
  },
  {
    id: 'couple',
    label: 'Ảnh đôi / Couple',
    shortLabel: 'Đôi',
    description: 'Lấy từ chuyên mục Ảnh Couple trên CauLenhAu.',
    categoryId: 3,
  },
  {
    id: 'group3',
    label: 'Nhóm 3',
    shortLabel: 'Nhóm 3',
    description: 'Lấy từ chuyên mục Ảnh Nhóm 3 trên CauLenhAu.',
    categoryId: 4,
  },
  {
    id: 'group4',
    label: 'Nhóm 4',
    shortLabel: 'Nhóm 4',
    description: 'Lấy từ chuyên mục Ảnh Nhóm 4 trên CauLenhAu.',
    categoryId: 5,
  },
  {
    id: 'group5',
    label: 'Nhóm 5',
    shortLabel: 'Nhóm 5',
    description: 'Lấy từ chuyên mục Ảnh Nhóm 5 trên CauLenhAu.',
    categoryId: 6,
  },
  {
    id: 'group6',
    label: 'Nhóm 6',
    shortLabel: 'Nhóm 6',
    description: 'Lấy từ chuyên mục Ảnh Nhóm 6 trên CauLenhAu.',
    categoryId: 7,
  },
  {
    id: 'group7',
    label: 'Nhóm 7',
    shortLabel: 'Nhóm 7',
    description: 'Lấy từ chuyên mục Ảnh Nhóm 7 trên CauLenhAu.',
    categoryId: 8,
  },
  {
    id: 'group8',
    label: 'Nhóm 8',
    shortLabel: 'Nhóm 8',
    description: 'Lấy từ chuyên mục Ảnh Nhóm 8 trên CauLenhAu.',
    categoryId: 9,
  },
];

const CAULENHAU_VISIBLE_CATEGORY_IDS = CAULENHAU_SAMPLE_CATEGORIES
  .map((category) => category.categoryId)
  .filter((categoryId): categoryId is number => categoryId !== null);

const PROMPT_LIBRARY_FEATURE_BY_CATEGORY_ID: Record<number, string> = {
  2: 'single_photo_gen',
  3: 'couple_photo_gen',
  4: 'group_3_gen',
  5: 'group_4_gen',
  6: 'group_5_gen',
  7: 'group_6_gen',
  8: 'group_7_gen',
  9: 'group_8_gen',
};

export const getPromptLibraryFeatureId = (sample: CaulenhauSamplePrompt) => (
  PROMPT_LIBRARY_FEATURE_BY_CATEGORY_ID[sample.source_category_id || 2] || 'single_photo_gen'
);

const SEMANTIC_SEARCH_TERMS: Record<string, string[]> = {
  'sinh nhat': ['sinh nhat', 'tiec sinh nhat', 'birthday', 'birth day', 'bday', 'birthday party', 'birthday cake', 'cake', 'candle', 'candles', 'celebration', 'balloon', 'balloons', 'gift', 'present', 'happy birthday'],
  'tinh yeu': ['tinh yeu', 'love', 'romantic', 'romance', 'couple', 'valentine', 'heart', 'lover'],
  'dam cuoi': ['dam cuoi', 'wedding', 'bride', 'groom', 'bridal', 'marriage', 'engagement'],
  'giang sinh': ['giang sinh', 'christmas', 'xmas', 'santa', 'snow', 'winter', 'holiday'],
  'tet': ['tet', 'new year', 'lunar new year', 'vietnamese new year', 'spring', 'mai vang', 'dao hoa'],
  'trung thu': ['trung thu', 'mid autumn', 'moon festival', 'lantern', 'mooncake'],
  'mua he': ['mua he', 'summer', 'beach', 'sea', 'sunset', 'vacation'],
  'mua dong': ['mua dong', 'winter', 'snow', 'cold', 'ice', 'coat'],
  'bien': ['bien', 'beach', 'sea', 'ocean', 'waves', 'coast'],
  'hoc duong': ['hoc duong', 'school', 'student', 'classroom', 'uniform', 'campus'],
  'cong chua': ['cong chua', 'princess', 'royal', 'castle', 'fairy tale'],
  'co dau': ['co dau', 'bride', 'bridal', 'wedding dress'],
  'cyberpunk': ['cyberpunk', 'neon', 'futuristic', 'sci fi', 'sci-fi', 'city night'],
  'gothic': ['gothic', 'dark', 'vampire', 'black dress', 'castle'],
  'co trang': ['co trang', 'ancient', 'hanfu', 'wuxia', 'traditional', 'historical'],
  'han quoc': ['han quoc', 'korean', 'kpop', 'idol', 'seoul'],
  'nhat ban': ['nhat ban', 'japanese', 'kimono', 'anime', 'tokyo'],
  'ca phe': ['ca phe', 'coffee', 'cafe', 'latte'],
  'xe': ['xe', 'car', 'supercar', 'motorbike', 'vehicle'],
};

const STOP_SEARCH_TOKENS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'by', 'for', 'from', 'in', 'is', 'of', 'on', 'or', 'the', 'to', 'with',
  'anh', 'ao', 'bo', 'cac', 'cho', 'co', 'cua', 'da', 'de', 'duoc', 'la', 'lam', 'mot', 'nguoi', 'nhu', 'tao', 'theo', 'trong', 'va', 'voi',
]);

const removeVietnameseTone = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[đĐ]/g, 'd');

export const normalizePromptSearchText = (value: string) => removeVietnameseTone(value || '')
  .toLowerCase()
  .replace(/[^a-z0-9\s-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export const expandPromptSearchTerms = (query: string) => {
  const normalized = normalizePromptSearchText(query);
  if (!normalized) return [];

  const terms = new Set<string>();
  terms.add(normalized);

  Object.entries(SEMANTIC_SEARCH_TERMS).forEach(([topic, synonyms]) => {
    const normalizedSynonyms = synonyms.map(normalizePromptSearchText);
    const matchesTopic = normalized.includes(topic) || topic.includes(normalized);
    const matchesSynonym = normalizedSynonyms.some((term) => normalized.includes(term) || term.includes(normalized));
    if (matchesTopic || matchesSynonym) {
      terms.add(topic);
      normalizedSynonyms.forEach((term) => terms.add(term));
    }
  });

  return Array.from(terms).filter(Boolean);
};

export const getPromptSearchLearningKey = (query: string) => normalizePromptSearchText(query);

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const promptHasTerm = (prompt: string, term: string) => {
  if (!term) return false;
  if (term.includes(' ')) return prompt.includes(term);
  return new RegExp(`(^|\\s)${escapeRegExp(term)}($|\\s)`).test(prompt);
};

const tokenizeSearchText = (value: string) => normalizePromptSearchText(value)
  .split(' ')
  .map((token) => token.trim())
  .filter((token) => token.length >= 2 && !STOP_SEARCH_TOKENS.has(token));

const findMatchedSearchTopic = (query: string) => {
  const normalized = normalizePromptSearchText(query);
  if (!normalized) return null;

  return Object.entries(SEMANTIC_SEARCH_TERMS).find(([topic, synonyms]) => {
    const normalizedSynonyms = synonyms.map(normalizePromptSearchText);
    return normalized === topic
      || normalized.includes(topic)
      || normalizedSynonyms.some((term) => normalized === term || normalized.includes(term));
  }) || null;
};

const scorePromptSample = (sample: CaulenhauSamplePrompt, query: string) => {
  const matchedTopic = findMatchedSearchTopic(query);
  const terms = matchedTopic
    ? [matchedTopic[0], ...matchedTopic[1].map(normalizePromptSearchText)]
    : expandPromptSearchTerms(query);
  if (terms.length === 0) return 1;

  const prompt = normalizePromptSearchText(`${sample.prompt} ${sample.category}`);
  const directQuery = normalizePromptSearchText(query);
  let score = promptHasTerm(prompt, directQuery) ? 30 : 0;

  terms.forEach((term) => {
    if (promptHasTerm(prompt, term)) score += term.includes(' ') ? 18 : 10;
  });

  if (!matchedTopic) {
    const queryTokens = tokenizeSearchText(query);
    const promptTokens = new Set(tokenizeSearchText(prompt));
    queryTokens.forEach((token) => {
      if (promptTokens.has(token)) score += 8;
    });
    if (queryTokens.length > 1 && queryTokens.every((token) => promptTokens.has(token))) score += 16;
  }

  if (matchedTopic && score === 0) return 0;
  return score;
};

const buildSampleQuery = (client: any, category: CaulenhauSampleCategory, selectColumns: string) => {
  const query = client.from('images').select(selectColumns);
  return category.categoryId === null
    ? query.in('image_categories.category_id', CAULENHAU_VISIBLE_CATEGORY_IDS)
    : query.eq('image_categories.category_id', category.categoryId);
};

const mapCaulenhauSample = (item: any, category: CaulenhauSampleCategory): CaulenhauSamplePrompt => {
  const categoryRows = Array.isArray(item.image_categories)
    ? item.image_categories
    : item.image_categories
      ? [item.image_categories]
      : [];
  const joinedCategoryId = categoryRows
    .map((row: any) => Number(row?.category_id))
    .find((categoryId: number) => CAULENHAU_VISIBLE_CATEGORY_IDS.includes(categoryId));
  const sourceCategoryId = category.categoryId || joinedCategoryId;
  const resolvedCategory = CAULENHAU_SAMPLE_CATEGORIES.find((candidate) => candidate.categoryId === sourceCategoryId);

  return {
    id: String(item.id),
    image_url: item.image_url,
    thumbnail_url: item.thumbnail_url || undefined,
    prompt: item.prompt || '',
    category: resolvedCategory?.label || category.label,
    source_category_id: sourceCategoryId,
    created_at: item.created_at || undefined,
    views: Number(item.views || 0) || 0,
    external_use_count: Number(item.views ?? item.use_count ?? item.usage_count ?? item.click_count ?? 0) || 0,
  };
};

export const fetchCaulenhauSamples = async (
  client: any,
  category: CaulenhauSampleCategory,
  page: number,
  pageSize = PROMPT_LIBRARY_PAGE_SIZE,
  options: FetchCaulenhauSamplesOptions = {},
): Promise<CaulenhauSamplePrompt[]> => {
  if (!client) {
    throw new Error('Chưa kết nối được dữ liệu CauLenhAu.');
  }

  const normalizedQuery = normalizePromptSearchText(options.query || '');
  const sortMode = options.sortMode || 'newest';
  const cacheKey = `${PROMPT_LIBRARY_CACHE_PREFIX}:${category.id}:${page}:${pageSize}:${sortMode}:${normalizedQuery}`;
  if (typeof window !== 'undefined') {
    try {
      const cached = window.sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as { savedAt?: number; samples?: CaulenhauSamplePrompt[] };
        if (parsed.savedAt && Date.now() - parsed.savedAt < PROMPT_LIBRARY_CACHE_TTL_MS && Array.isArray(parsed.samples)) {
          return parsed.samples;
        }
      }
    } catch {
      // Ignore cache errors; fetching fresh data is safe.
    }
  }

  const sourcePageSize = normalizedQuery ? pageSize * 20 : sortMode === 'popular' ? pageSize * 8 : pageSize;
  const from = page * sourcePageSize;
  const to = from + sourcePageSize - 1;

  const categoryJoin = ', image_categories!inner(category_id)';
  let queryBuilder = buildSampleQuery(
    client,
    category,
    `id, image_url, thumbnail_url, prompt, created_at, views${categoryJoin}`,
  );
  if (sortMode === 'popular' && !normalizedQuery) {
    queryBuilder = queryBuilder.order('views', { ascending: false, nullsFirst: false });
  }
  const response = await queryBuilder
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (response.error) {
    throw response.error;
  }

  let samples: CaulenhauSamplePrompt[] = (response.data || []).map((item: any) => mapCaulenhauSample(item, category));

  if (normalizedQuery) {
    samples = samples
      .map((sample: CaulenhauSamplePrompt) => ({ ...sample, searchScore: scorePromptSample(sample, normalizedQuery) }))
      .filter((sample: CaulenhauSamplePrompt) => (sample.searchScore || 0) > 0)
      .sort((a: CaulenhauSamplePrompt, b: CaulenhauSamplePrompt) => (b.searchScore || 0) - (a.searchScore || 0));
  }

  samples = samples.slice(0, pageSize);

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), samples }));
    } catch {
      // Ignore storage quota or privacy-mode failures.
    }
  }

  return samples;
};

const createSeededRandom = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const seededShuffle = <T,>(items: T[], seed: number): T[] => {
  const result = [...items];
  const rand = createSeededRandom(seed);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const getVietnamDayNumber = (nowMs = Date.now()) => {
  const vnOffsetMs = 7 * 60 * 60 * 1000;
  return Math.floor((nowMs + vnOffsetMs) / 86_400_000);
};

const TOP10_VERIFIED_CACHE_PREFIX = 'caulenhau:top10:verified:v1';

const isValidHttpImageUrl = (url?: string | null): url is string =>
  typeof url === 'string' && /^https?:\/\/\S+/i.test(url.trim());

const probeImageUrl = (url: string, timeoutMs = 4500): Promise<boolean> => {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(isValidHttpImageUrl(url));
  }
  if (!isValidHttpImageUrl(url)) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.referrerPolicy = 'no-referrer';
    img.src = url;
  });
};

const resolveWorkingSampleImage = async (
  sample: CaulenhauSamplePrompt,
): Promise<CaulenhauSamplePrompt | null> => {
  const candidates = Array.from(
    new Set([sample.image_url, sample.thumbnail_url].filter(isValidHttpImageUrl)),
  );
  for (const url of candidates) {
    if (await probeImageUrl(url)) {
      return url === sample.image_url ? sample : { ...sample, image_url: url };
    }
  }
  return null;
};

export const fetchCaulenhauTop10 = async (client: any): Promise<CaulenhauSamplePrompt[]> => {
  if (!client) {
    throw new Error('Chưa kết nối được dữ liệu CauLenhAu.');
  }

  const dayNumber = getVietnamDayNumber();
  const verifiedCacheKey = `${TOP10_VERIFIED_CACHE_PREFIX}:${dayNumber}`;
  if (typeof window !== 'undefined') {
    try {
      const cachedRaw = window.sessionStorage.getItem(verifiedCacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as { savedAt?: number; items?: CaulenhauSamplePrompt[] };
        if (
          parsed.savedAt &&
          Date.now() - parsed.savedAt < 30 * 60 * 1000 &&
          Array.isArray(parsed.items) &&
          parsed.items.length > 0
        ) {
          return parsed.items;
        }
      }
    } catch {
      // Ignore sessionStorage errors.
    }
  }

  const allCategory = CAULENHAU_SAMPLE_CATEGORIES[0];
  const [cmsRes, imagesRes] = await Promise.all([
    client.from('app_settings').select('value').eq('key', 'cms_config').maybeSingle(),
    buildSampleQuery(
      client,
      allCategory,
      'id, image_url, thumbnail_url, prompt, created_at, views, image_categories!inner(category_id)',
    )
      .order('views', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(0, 239),
  ]);

  if (imagesRes.error) {
    throw imagesRes.error;
  }

  const rawPrivateIds = Array.isArray(cmsRes?.data?.value?.privateIds)
    ? cmsRes.data.value.privateIds.map((id: unknown) => String(id))
    : [];
  const privateSet = new Set<string>(rawPrivateIds);

  const seen = new Set<string>();
  const pool: CaulenhauSamplePrompt[] = [];
  for (const row of imagesRes.data || []) {
    const idStr = String(row.id);
    if (seen.has(idStr) || privateSet.has(idStr)) continue;
    if (!isValidHttpImageUrl(row.image_url) && !isValidHttpImageUrl(row.thumbnail_url)) continue;
    seen.add(idStr);
    const mapped = mapCaulenhauSample(row, allCategory);
    const views = Number(row.views || 0) || 0;
    pool.push({
      ...mapped,
      views,
      external_use_count: views,
      total_use_count: views,
    });
    if (pool.length >= 200) break;
  }

  if (pool.length === 0) {
    return [];
  }

  // Rotate daily (00:00 GMT+7) in non-overlapping blocks of 10 so consecutive days never repeat the same samples.
  const daysPerCycle = Math.max(1, Math.floor(pool.length / 10));
  const cycleIndex = Math.floor(dayNumber / daysPerCycle);
  const slotIndex = dayNumber % daysPerCycle;
  const shuffledPool = pool.length > 10
    ? seededShuffle(pool, cycleIndex * 2654435761 + 1013904223)
    : pool;
  const startOffset = pool.length > 10 ? slotIndex * 10 : 0;
  const orderedCandidates = [
    ...shuffledPool.slice(startOffset),
    ...shuffledPool.slice(0, startOffset),
  ];

  // Probe the primary 10 images in parallel; any broken link is automatically replaced from reserve candidates.
  const primaryBatch = orderedCandidates.slice(0, 10);
  const primaryResults = await Promise.all(primaryBatch.map(resolveWorkingSampleImage));
  const verified: CaulenhauSamplePrompt[] = primaryResults.filter(
    (item): item is CaulenhauSamplePrompt => item !== null,
  );

  let cursor = primaryBatch.length;
  while (verified.length < Math.min(10, orderedCandidates.length) && cursor < orderedCandidates.length) {
    const needed = Math.min(10, orderedCandidates.length) - verified.length;
    const batchSize = Math.min(Math.max(needed * 2, 4), orderedCandidates.length - cursor);
    const batch = orderedCandidates.slice(cursor, cursor + batchSize);
    cursor += batchSize;
    const checked = await Promise.all(batch.map(resolveWorkingSampleImage));
    for (const item of checked) {
      if (item && verified.length < 10) {
        verified.push(item);
      }
    }
  }

  const finalTop10 = verified.sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  if (typeof window !== 'undefined' && finalTop10.length > 0) {
    try {
      window.sessionStorage.setItem(
        verifiedCacheKey,
        JSON.stringify({ savedAt: Date.now(), items: finalTop10 }),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }

  return finalTop10;
};

const NEWEST10_VERIFIED_CACHE_KEY = 'auditionai:caulenhau-newest10-verified:v1';

export const fetchCaulenhauNewest10 = async (client: any): Promise<CaulenhauSamplePrompt[]> => {
  if (!client) {
    throw new Error('Chưa kết nối được dữ liệu CauLenhAu.');
  }

  if (typeof window !== 'undefined') {
    try {
      const cachedRaw = window.sessionStorage.getItem(NEWEST10_VERIFIED_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as { savedAt?: number; items?: CaulenhauSamplePrompt[] };
        if (
          parsed.savedAt &&
          Date.now() - parsed.savedAt < 10 * 60 * 1000 &&
          Array.isArray(parsed.items) &&
          parsed.items.length > 0
        ) {
          return parsed.items;
        }
      }
    } catch {
      // Ignore sessionStorage errors.
    }
  }

  const allCategory = CAULENHAU_SAMPLE_CATEGORIES[0];
  const [cmsRes, imagesRes] = await Promise.all([
    client.from('app_settings').select('value').eq('key', 'cms_config').maybeSingle(),
    buildSampleQuery(
      client,
      allCategory,
      'id, image_url, thumbnail_url, prompt, created_at, views, image_categories!inner(category_id)',
    )
      .order('created_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
      .range(0, 59),
  ]);

  if (imagesRes.error) {
    throw imagesRes.error;
  }

  const rawPrivateIds = Array.isArray(cmsRes?.data?.value?.privateIds)
    ? cmsRes.data.value.privateIds.map((id: unknown) => String(id))
    : [];
  const privateSet = new Set<string>(rawPrivateIds);

  const seen = new Set<string>();
  const orderedCandidates: CaulenhauSamplePrompt[] = [];
  for (const row of imagesRes.data || []) {
    const idStr = String(row.id);
    if (seen.has(idStr) || privateSet.has(idStr)) continue;
    if (!isValidHttpImageUrl(row.image_url) && !isValidHttpImageUrl(row.thumbnail_url)) continue;
    seen.add(idStr);
    const mapped = mapCaulenhauSample(row, allCategory);
    const views = Number(row.views || 0) || 0;
    orderedCandidates.push({
      ...mapped,
      views,
      external_use_count: views,
      total_use_count: views,
    });
    if (orderedCandidates.length >= 45) break;
  }

  if (orderedCandidates.length === 0) {
    return [];
  }

  // Probe the newest 10 images in parallel; replace any broken image from the next newest candidates.
  const primaryBatch = orderedCandidates.slice(0, 10);
  const primaryResults = await Promise.all(primaryBatch.map(resolveWorkingSampleImage));
  const verified: CaulenhauSamplePrompt[] = primaryResults.filter(
    (item): item is CaulenhauSamplePrompt => item !== null,
  );

  let cursor = primaryBatch.length;
  while (verified.length < Math.min(10, orderedCandidates.length) && cursor < orderedCandidates.length) {
    const needed = Math.min(10, orderedCandidates.length) - verified.length;
    const batchSize = Math.min(Math.max(needed * 2, 4), orderedCandidates.length - cursor);
    const batch = orderedCandidates.slice(cursor, cursor + batchSize);
    cursor += batchSize;
    const checked = await Promise.all(batch.map(resolveWorkingSampleImage));
    for (const item of checked) {
      if (item && verified.length < 10) {
        verified.push(item);
      }
    }
  }

  if (typeof window !== 'undefined' && verified.length > 0) {
    try {
      window.sessionStorage.setItem(
        NEWEST10_VERIFIED_CACHE_KEY,
        JSON.stringify({ savedAt: Date.now(), items: verified }),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }

  return verified;
};

export const fetchPromptLibraryUsageStats = async (client: any, sampleIds: string[]): Promise<Map<string, number>> => {
  const uniqueIds = Array.from(new Set(sampleIds.filter(Boolean)));
  if (!client || uniqueIds.length === 0) return new Map<string, number>();

  const { data, error } = await client
    .from('prompt_library_sample_stats')
    .select('sample_id, use_count')
    .eq('sample_source', 'caulenhau')
    .in('sample_id', uniqueIds);

  if (error) {
    console.warn('[PromptLibrary] Could not load local usage stats:', error.message || error);
    return new Map<string, number>();
  }

  return new Map<string, number>((data || []).map((row: any) => [String(row.sample_id), Number(row.use_count || 0)]));
};

export const fetchPromptLibrarySearchLearningStats = async (client: any, query: string, sampleIds: string[]): Promise<Map<string, number>> => {
  const searchQuery = getPromptSearchLearningKey(query);
  const uniqueIds = Array.from(new Set(sampleIds.filter(Boolean)));
  if (!client || !searchQuery || uniqueIds.length === 0) return new Map<string, number>();

  const { data, error } = await client
    .from('prompt_library_search_sample_stats')
    .select('sample_id, selected_count')
    .eq('sample_source', 'caulenhau')
    .eq('search_query', searchQuery)
    .in('sample_id', uniqueIds);

  if (error) {
    console.warn('[PromptLibrary] Could not load search learning stats:', error.message || error);
    return new Map<string, number>();
  }

  return new Map<string, number>((data || []).map((row: any) => [String(row.sample_id), Number(row.selected_count || 0)]));
};

export const applyPromptLibraryLearningScores = (
  samples: CaulenhauSamplePrompt[],
  learningStats: Map<string, number>,
  query: string,
) => {
  if (!query.trim() || learningStats.size === 0) return samples;

  return samples
    .map((sample) => {
      const learningScore = learningStats.get(sample.id) || 0;
      return {
        ...sample,
        searchLearningScore: learningScore,
        searchScore: (sample.searchScore || 0) + Math.min(learningScore * 25, 250),
      };
    })
    .sort((a, b) => (b.searchScore || 0) - (a.searchScore || 0));
};

export const trackPromptLibrarySampleUse = async (client: any, sample: CaulenhauSamplePrompt, searchQuery = '') => {
  if (!client) return null;

  const payload = {
    p_sample_source: 'caulenhau',
    p_sample_id: sample.id,
    p_sample_category: sample.category,
    p_sample_prompt: sample.prompt || '',
    p_sample_image_url: sample.image_url || '',
    p_search_query: getPromptSearchLearningKey(searchQuery),
  };

  let { data, error } = await client.rpc('track_prompt_library_sample_use_v2', payload);

  if (error) {
    const fallback = await client.rpc('track_prompt_library_sample_use', {
      p_sample_source: payload.p_sample_source,
      p_sample_id: payload.p_sample_id,
      p_sample_category: payload.p_sample_category,
      p_sample_prompt: payload.p_sample_prompt,
      p_sample_image_url: payload.p_sample_image_url,
    });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    console.warn('[PromptLibrary] Could not track sample use:', error.message || error);
    return null;
  }

  return Number(data || 0);
};

export const getPromptLibraryTags = (sample: CaulenhauSamplePrompt) => {
  const tags: Array<'HOT' | 'NEW'> = [];
  const createdAt = sample.created_at ? new Date(sample.created_at).getTime() : 0;
  if (createdAt && Date.now() - createdAt <= PROMPT_LIBRARY_NEW_WINDOW_MS) tags.push('NEW');
  if ((sample.total_use_count || 0) >= 10) tags.push('HOT');
  return tags;
};

export const stashPromptForGenerator = (prompt: string) => {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(PROMPT_LIBRARY_PENDING_PROMPT_KEY, prompt);
  window.dispatchEvent(new CustomEvent(PROMPT_LIBRARY_APPLY_EVENT, { detail: { prompt } }));
};

export const consumeStashedPromptForGenerator = () => {
  if (typeof window === 'undefined') return '';
  const prompt = window.sessionStorage.getItem(PROMPT_LIBRARY_PENDING_PROMPT_KEY) || '';
  if (prompt) {
    window.sessionStorage.removeItem(PROMPT_LIBRARY_PENDING_PROMPT_KEY);
  }
  return prompt;
};

/* -------------------------------------------------------------------------- */
/* CAULENHAU-NATIVE FULL CATALOG SEARCH ENGINE (1-to-1 with caulenhau.io.vn)  */
/* Loads lightweight metadata (title, hashtags, categories, views) once,      */
/* filters across 100% of catalog in 0ms, and lazy-loads full prompt on use.  */
/* -------------------------------------------------------------------------- */
let caulenhauCatalogMemoryCache: { savedAt: number; items: CaulenhauSamplePrompt[] } | null = null;
const caulenhauFullPromptCache = new Map<string, string>();
const CAULENHAU_CATALOG_TTL_MS = 10 * 60 * 1000;

const fetchAllPagedRows = async <T = any>(
  buildQuery: (from: number, to: number) => Promise<{ data: T[] | null; error: any }>,
): Promise<T[]> => {
  const all: T[] = [];
  let from = 0;
  const pageSize = 1000;
  while (from < 10_000) {
    const { data, error } = await buildQuery(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
};

export const loadCaulenhauFullCatalog = async (
  client: any,
  force = false,
): Promise<CaulenhauSamplePrompt[]> => {
  if (!client) throw new Error('Chưa kết nối được dữ liệu CauLenhAu.');
  if (
    !force &&
    caulenhauCatalogMemoryCache &&
    Date.now() - caulenhauCatalogMemoryCache.savedAt < CAULENHAU_CATALOG_TTL_MS
  ) {
    return caulenhauCatalogMemoryCache.items;
  }

  const fetchImagesMetaSafe = async () => {
    try {
      return await fetchAllPagedRows((from, to) =>
        client
          .from('images')
          .select('id, title, image_url, thumbnail_url, views, created_at, hashtags')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to),
      );
    } catch {
      return await fetchAllPagedRows((from, to) =>
        client
          .from('images')
          .select('id, title, image_url, thumbnail_url, views, created_at')
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to),
      );
    }
  };

  const [links, imgs, cmsRes] = await Promise.all([
    fetchAllPagedRows((from, to) =>
      client.from('image_categories').select('image_id, category_id').order('image_id').range(from, to),
    ),
    fetchImagesMetaSafe(),
    client.from('app_settings').select('value').eq('key', 'cms_config').maybeSingle(),
  ]);

  const rawPrivateIds = Array.isArray(cmsRes?.data?.value?.privateIds)
    ? cmsRes.data.value.privateIds.map((id: unknown) => String(id))
    : [];
  const privateSet = new Set<string>(rawPrivateIds);

  const visibleCatSet = new Set<number>(CAULENHAU_VISIBLE_CATEGORY_IDS);
  const catLabelById = new Map<number, string>(
    CAULENHAU_SAMPLE_CATEGORIES.filter((c) => c.categoryId !== null).map((c) => [c.categoryId as number, c.label]),
  );

  const imgCatMap = new Map<string, number[]>();
  for (const l of links) {
    const cid = Number(l.category_id);
    if (!visibleCatSet.has(cid)) continue;
    const imgId = String(l.image_id);
    const arr = imgCatMap.get(imgId);
    if (arr) arr.push(cid);
    else imgCatMap.set(imgId, [cid]);
  }

  const items: CaulenhauSamplePrompt[] = [];
  for (const row of imgs) {
    const idStr = String(row.id);
    if (privateSet.has(idStr)) continue;
    if (!isValidHttpImageUrl(row.image_url) && !isValidHttpImageUrl(row.thumbnail_url)) continue;
    const catIds = imgCatMap.get(idStr) || [];
    if (catIds.length === 0) continue;
    const primaryCatId = catIds[0];
    const views = Number(row.views || 0) || 0;
    const hashtags: string[] = Array.isArray(row.hashtags)
      ? row.hashtags.map((t: unknown) => String(t || '').trim()).filter(Boolean)
      : [];

    items.push({
      id: idStr,
      title: typeof row.title === 'string' ? row.title.trim() : '',
      hashtags,
      image_url: row.image_url || row.thumbnail_url,
      thumbnail_url: row.thumbnail_url || undefined,
      prompt: caulenhauFullPromptCache.get(idStr) || '',
      category: catLabelById.get(primaryCatId) || 'Tất cả mẫu',
      source_category_id: primaryCatId,
      category_ids: catIds,
      created_at: row.created_at || undefined,
      views,
      external_use_count: views,
      total_use_count: views,
    });
  }

  caulenhauCatalogMemoryCache = { savedAt: Date.now(), items };
  return items;
};

export const filterCaulenhauCatalog = (
  catalog: CaulenhauSamplePrompt[],
  options: {
    categoryId: CaulenhauSampleCategoryId;
    query: string;
    sortMode: PromptLibrarySortMode;
  },
): CaulenhauSamplePrompt[] => {
  const catMeta = CAULENHAU_SAMPLE_CATEGORIES.find((c) => c.id === options.categoryId);
  const targetCatId = catMeta?.categoryId ?? null;

  const rawQ = String(options.query || '').trim().toLowerCase();
  const strippedQ = rawQ.replace(/^#/, '');
  const normQ = normalizePromptSearchText(strippedQ);
  const expandedTerms = normQ ? expandPromptSearchTerms(normQ) : [];

  let list = catalog.filter((item) => {
    if (targetCatId !== null) {
      const ids = item.category_ids || (item.source_category_id ? [item.source_category_id] : []);
      if (!ids.includes(targetCatId)) return false;
    }
    if (!normQ) return true;

    const normTitle = normalizePromptSearchText(item.title || '');
    const normCat = normalizePromptSearchText(item.category || '');
    const normTags = (item.hashtags || []).map((t) => normalizePromptSearchText(t.replace(/^#/, '')));
    const cachedPrompt = caulenhauFullPromptCache.get(item.id) || item.prompt || '';
    const normPrompt = cachedPrompt ? normalizePromptSearchText(cachedPrompt) : '';

    // 1. Direct CauLenhAu-exact match (title, category, hashtags, cached prompt)
    if (
      normTitle.includes(normQ) ||
      normCat.includes(normQ) ||
      normTags.some((t) => t.includes(normQ)) ||
      (normPrompt && normPrompt.includes(normQ))
    ) {
      return true;
    }

    // 2. Semantic topic / synonym expansion (e.g. "giang sinh" -> "noel", "christmas", "santa")
    if (expandedTerms.length > 1) {
      const combined = `${normTitle} ${normTags.join(' ')} ${normCat} ${normPrompt}`;
      return expandedTerms.some((term) => term && combined.includes(term));
    }

    return false;
  });

  if (options.sortMode === 'popular') {
    list = [...list].sort((a, b) => (b.views || 0) - (a.views || 0));
  }

  return list;
};

export const ensureCaulenhauFullPrompt = async (
  client: any,
  sample: CaulenhauSamplePrompt,
): Promise<string> => {
  if (sample.prompt && sample.prompt.trim()) {
    caulenhauFullPromptCache.set(sample.id, sample.prompt);
    return sample.prompt;
  }
  const cached = caulenhauFullPromptCache.get(sample.id);
  if (cached) return cached;
  if (!client) return '';

  const { data, error } = await client
    .from('images')
    .select('prompt')
    .eq('id', sample.id)
    .maybeSingle();

  if (error || !data?.prompt) return '';
  const resolved = String(data.prompt).trim();
  caulenhauFullPromptCache.set(sample.id, resolved);
  return resolved;
};
