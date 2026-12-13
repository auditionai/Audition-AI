import React, { useEffect, useMemo, useRef, useState } from 'react';
import { caulenhauClient, supabase } from '../../services/supabaseClient';
import {
  CAULENHAU_SAMPLE_CATEGORIES,
  CaulenhauSampleCategoryId,
  CaulenhauSamplePrompt,
  ensureCaulenhauFullPrompt,
  filterCaulenhauCatalog,
  getPromptLibraryFeatureId,
  loadCaulenhauFullCatalog,
  PromptLibrarySortMode,
  stashPromptForGenerator,
  trackPromptLibrarySampleUse,
} from '../../shared/caulenhauSamples';
import { useNotification } from '../../components/NotificationSystem';
import { PvIcon } from '../../preview/shared/PreviewIcons';

interface Preview10PromptLibraryProps {
  onUsePrompt: (featureId: string) => void;
}

const ITEMS_PER_PAGE = 30;

export const Preview10PromptLibrary: React.FC<Preview10PromptLibraryProps> = ({ onUsePrompt }) => {
  const { notify } = useNotification();
  const [catalog, setCatalog] = useState<CaulenhauSamplePrompt[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryId, setCategoryId] = useState<CaulenhauSampleCategoryId>('all');
  const [sortMode, setSortMode] = useState<PromptLibrarySortMode>('newest');
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Load full CaulenhAu metadata catalog once (1-to-1 with caulenhau.io.vn)
  useEffect(() => {
    let active = true;
    setLoading(true);
    void loadCaulenhauFullCatalog(caulenhauClient)
      .then((items) => {
        if (!active) return;
        setCatalog(items);
      })
      .catch(() => {
        if (active) setCatalog([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // 180ms debounce like caulenhau.io.vn
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput);
      setVisibleCount(ITEMS_PER_PAGE);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Ctrl+K / Cmd+K quick focus like caulenhau.io.vn
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filtered = useMemo(
    () =>
      filterCaulenhauCatalog(catalog, {
        categoryId,
        query: searchQuery,
        sortMode,
      }),
    [catalog, categoryId, searchQuery, sortMode],
  );

  const visibleSamples = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const hasMore = visibleCount < filtered.length;

  const handleCopy = async (item: CaulenhauSamplePrompt) => {
    setBusyId(item.id);
    try {
      const fullPrompt = await ensureCaulenhauFullPrompt(caulenhauClient, item);
      if (!fullPrompt) {
        notify('Không tải được nội dung câu lệnh.', 'error');
        return;
      }
      await navigator.clipboard?.writeText(fullPrompt);
      notify('Đã sao chép prompt!', 'success');
    } catch {
      notify('Không thể sao chép prompt.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUse = async (item: CaulenhauSamplePrompt) => {
    setBusyId(item.id);
    try {
      const fullPrompt = await ensureCaulenhauFullPrompt(caulenhauClient, item);
      if (!fullPrompt) {
        notify('Không tải được nội dung câu lệnh.', 'error');
        return;
      }
      const featureId = getPromptLibraryFeatureId(item);
      stashPromptForGenerator(fullPrompt);
      void trackPromptLibrarySampleUse(supabase, { ...item, prompt: fullPrompt }, searchQuery);
      onUsePrompt(featureId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CAULENHAU_SAMPLE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategoryId(cat.id);
                setVisibleCount(ITEMS_PER_PAGE);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                categoryId === cat.id
                  ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                  : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sort toggle (Mới nhất / Xem nhiều) */}
          <div className="inline-flex p-0.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)]">
            <button
              type="button"
              onClick={() => setSortMode('newest')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                sortMode === 'newest'
                  ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                  : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              Mới nhất
            </button>
            <button
              type="button"
              onClick={() => setSortMode('popular')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                sortMode === 'popular'
                  ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                  : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              Xem nhiều
            </button>
          </div>

          {/* Search box matching caulenhau.io.vn (Title + #Hashtags + Category + Synonyms) */}
          <div className="relative flex-1 sm:flex-none">
            <input
              ref={searchInputRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm câu lệnh, #hashtag, phong cách... (Ctrl+K)"
              className="w-full sm:w-72 pl-4 pr-8 py-2 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] focus:border-[var(--pv-accent)] text-xs text-[var(--pv-text)] outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchQuery('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--pv-panel)] text-[var(--pv-muted)] hover:text-[var(--pv-text)] text-xs font-bold flex items-center justify-center cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                ×
              </button>
            )}
          </div>

          <span className="text-xs pv-mono font-bold text-[var(--pv-muted)] shrink-0">
            {filtered.length.toLocaleString('vi-VN')} mẫu
          </span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="tst-card rounded-2xl aspect-[4/5] animate-pulse" />
          ))}
        </div>
      ) : visibleSamples.length === 0 ? (
        <div className="tst-card rounded-3xl p-10 text-center space-y-2">
          <div className="pv-display text-base font-extrabold text-[var(--pv-text)]">Không tìm thấy prompt phù hợp</div>
          <p className="text-xs text-[var(--pv-muted)]">
            Thử từ khóa khác (ví dụ: noel, tết, sinh nhật, cyberpunk, #couple...) hoặc chọn danh mục Tất cả.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3">
            {visibleSamples.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div key={item.id} className="tst-card rounded-2xl overflow-hidden flex flex-col justify-between group">
                  <div className="relative aspect-[4/5] bg-[var(--pv-panel)] overflow-hidden">
                    {item.category && (
                      <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#0ea5ad] text-white text-[9px] font-extrabold uppercase">
                        {item.category}
                      </span>
                    )}
                    {(item.views || 0) > 0 && (
                      <span className="absolute bottom-2 left-2 z-10 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[#67e8f9] text-[9.5px] font-bold pv-mono">
                        👁 {(item.views || 0).toLocaleString('vi-VN')}
                      </span>
                    )}
                    {item.image_url ? (
                      <img
                        src={item.thumbnail_url || item.image_url}
                        alt={item.title || item.category || 'Prompt'}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (item.image_url && img.src !== item.image_url) {
                            img.src = item.image_url;
                          }
                        }}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--pv-muted)]">
                        <PvIcon name="sparkles" previewId="preview10" size={20} />
                      </div>
                    )}
                  </div>

                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold text-[var(--pv-text)] line-clamp-2 leading-snug">
                        {item.title || item.prompt || item.category}
                      </p>
                      {item.hashtags && item.hashtags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {item.hashtags.slice(0, 3).map((tag) => {
                            const clean = tag.startsWith('#') ? tag : `#${tag}`;
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setSearchInput(clean)}
                                className="px-1.5 py-0.5 rounded bg-[var(--pv-panel)] border border-[var(--pv-border)] hover:border-[var(--pv-accent)] text-[9.5px] font-semibold text-[#0ea5ad] truncate max-w-[96px] cursor-pointer"
                              >
                                {clean}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1.5 border-t border-[var(--pv-border)]">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCopy(item)}
                        className="px-2 py-1 rounded-full border border-[var(--pv-border)] text-[10px] font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)] cursor-pointer disabled:opacity-50"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUse(item)}
                        className="tst-btn-cyan flex-1 py-1 text-[10px] cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'Đang tải...' : 'Dùng ngay →'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + ITEMS_PER_PAGE)}
                className="px-6 py-2.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] hover:border-[var(--pv-accent)] text-xs font-bold text-[var(--pv-text)] transition-colors cursor-pointer"
              >
                Xem thêm mẫu prompt ({(filtered.length - visibleSamples.length).toLocaleString('vi-VN')} còn lại)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
