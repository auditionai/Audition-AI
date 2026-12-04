import React, { useEffect, useMemo, useState } from 'react';
import { caulenhauClient, supabase } from '../../services/supabaseClient';
import {
  CAULENHAU_SAMPLE_CATEGORIES,
  CaulenhauSampleCategoryId,
  CaulenhauSamplePrompt,
  fetchCaulenhauSamples,
  getPromptLibraryFeatureId,
  stashPromptForGenerator,
  trackPromptLibrarySampleUse,
} from '../../shared/caulenhauSamples';
import { useNotification } from '../../components/NotificationSystem';
import { PvIcon } from '../../preview/shared/PreviewIcons';

interface Preview10PromptLibraryProps {
  onUsePrompt: (featureId: string) => void;
}

export const Preview10PromptLibrary: React.FC<Preview10PromptLibraryProps> = ({ onUsePrompt }) => {
  const { notify } = useNotification();
  const [samples, setSamples] = useState<CaulenhauSamplePrompt[]>([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<CaulenhauSampleCategoryId>('all');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const activeCategory = useMemo(
    () => CAULENHAU_SAMPLE_CATEGORIES.find((c) => c.id === categoryId) || CAULENHAU_SAMPLE_CATEGORIES[0],
    [categoryId]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPage(0);
    void fetchCaulenhauSamples(caulenhauClient, activeCategory, 0, 30, { query: search.trim() })
      .then((rows) => {
        if (!active) return;
        const list = Array.isArray(rows) ? rows : [];
        setSamples(list);
        setHasMore(list.length >= 30);
      })
      .catch(() => {
        if (!active) return;
        setSamples([]);
        setHasMore(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeCategory, search]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const rows = await fetchCaulenhauSamples(caulenhauClient, activeCategory, nextPage, 30, { query: search.trim() });
      const list = Array.isArray(rows) ? rows : [];
      setSamples((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const item of list) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      setPage(nextPage);
      setHasMore(list.length >= 30);
    } catch {
      notify('Không thể tải thêm prompt mẫu.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleUse = (item: CaulenhauSamplePrompt) => {
    const featureId = getPromptLibraryFeatureId(item);
    stashPromptForGenerator(item.prompt);
    void trackPromptLibrarySampleUse(supabase, item);
    onUsePrompt(featureId);
  };

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CAULENHAU_SAMPLE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryId(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                categoryId === cat.id
                  ? 'bg-[var(--pv-accent-soft)] border-[var(--pv-accent)] text-[var(--pv-accent-deep)]'
                  : 'bg-[var(--pv-surface)] border-[var(--pv-border)] text-[var(--pv-muted)] hover:text-[var(--pv-text)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm prompt mẫu..."
            className="w-full sm:w-64 px-4 py-2 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] focus:border-[var(--pv-accent)] text-xs text-[var(--pv-text)] outline-none"
          />
          <span className="text-xs pv-mono font-bold text-[var(--pv-muted)] shrink-0">
            {samples.length} mẫu
          </span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3">
          {Array.from({ length: 14 }).map((_, i) => (
            <div key={i} className="tst-card rounded-2xl aspect-[4/5] animate-pulse" />
          ))}
        </div>
      ) : samples.length === 0 ? (
        <div className="tst-card rounded-3xl p-10 text-center space-y-2">
          <div className="pv-display text-base font-extrabold text-[var(--pv-text)]">Không tìm thấy prompt phù hợp</div>
          <p className="text-xs text-[var(--pv-muted)]">Thử từ khóa khác hoặc chọn danh mục Tất cả.</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3">
            {samples.map((item) => (
              <div key={item.id} className="tst-card rounded-2xl overflow-hidden flex flex-col justify-between group">
                <div className="relative aspect-[4/5] bg-[var(--pv-panel)] overflow-hidden">
                  {item.category && (
                    <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#0ea5ad] text-white text-[9px] font-extrabold uppercase">
                      {item.category}
                    </span>
                  )}
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.category || 'Prompt'}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--pv-muted)]">
                      <PvIcon name="sparkles" previewId="preview10" size={20} />
                    </div>
                  )}
                </div>

                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                  <p className="text-[11px] text-[var(--pv-text)] line-clamp-2 leading-snug">{item.prompt}</p>
                  <div className="flex items-center gap-1.5 pt-1.5 border-t border-[var(--pv-border)]">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(item.prompt);
                        notify('Đã sao chép prompt!', 'success');
                      }}
                      className="px-2 py-1 rounded-full border border-[var(--pv-border)] text-[10px] font-bold text-[var(--pv-muted)] hover:text-[var(--pv-text)]"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUse(item)}
                      className="tst-btn-cyan flex-1 py-1 text-[10px]"
                    >
                      Dùng ngay →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="px-6 py-2.5 rounded-full bg-[var(--pv-surface)] border border-[var(--pv-border)] hover:border-[var(--pv-accent)] text-xs font-bold text-[var(--pv-text)] transition-colors disabled:opacity-60"
              >
                {loadingMore ? 'Đang tải thêm...' : 'Xem thêm mẫu prompt'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
