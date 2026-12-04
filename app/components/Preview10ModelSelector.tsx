import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type ModelProviderKey = 'openai' | 'google' | 'bytedance' | 'grok' | 'kling' | 'minimax' | 'lightricks';

export interface Preview10ModelOption {
  id: string;
  name: string;
  provider: ModelProviderKey;
  providerLabel: string;
  tag?: string;
  costLabel?: string;
  originalCostLabel?: string;
  discountBadge?: string;
  speedLabel?: string;
  resolutions?: string[];
  extraLabel?: string;
  popular?: boolean;
}

interface Preview10ModelSelectorProps {
  value: string;
  options: Preview10ModelOption[];
  onChange: (id: string) => void;
}

export const ModelBrandIcon: React.FC<{ provider: ModelProviderKey; size?: number }> = ({
  provider,
  size = 18,
}) => {
  switch (provider) {
    case 'openai':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="shrink-0">
          <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
        </svg>
      );
    case 'google':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0">
          <path
            fill="#4285F4"
            d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-1.99 3.02v2.5h3.22c1.89-1.74 2.99-4.3 2.99-7.36Z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.7 0 4.96-.9 6.61-2.41l-3.22-2.5c-.9.6-2.04.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.06v2.58A9.99 9.99 0 0 0 12 22Z"
          />
          <path
            fill="#FBBC05"
            d="M6.39 13.92A6.01 6.01 0 0 1 6.07 12c0-.67.12-1.32.32-1.92V7.5H3.06A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.06 4.5l3.33-2.58Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.95c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.95 14.7 2 12 2A9.99 9.99 0 0 0 3.06 7.5l3.33 2.58c.79-2.37 3-4.13 5.61-4.13Z"
          />
        </svg>
      );
    case 'bytedance':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="shrink-0">
          <rect x="3" y="6" width="3" height="12" rx="1.5" fill="#38bdf8" />
          <rect x="8.5" y="9" width="3" height="9" rx="1.5" fill="#22d3ee" />
          <rect x="14" y="4" width="3" height="14" rx="1.5" fill="#0ea5e9" />
          <rect x="19" y="8" width="2.5" height="10" rx="1.25" fill="#0284c7" />
        </svg>
      );
    case 'grok':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="shrink-0">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M6.5 17.5 17.5 6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'kling':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="shrink-0">
          <defs>
            <linearGradient id="klingRing" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="8" stroke="url(#klingRing)" strokeWidth="3.2" />
          <circle cx="12" cy="12" r="3" fill="currentColor" opacity="0.2" />
        </svg>
      );
    case 'minimax':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="shrink-0">
          <defs>
            <linearGradient id="minimaxGrad" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="50%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#8b5cf6" />
            </linearGradient>
          </defs>
          <path
            d="M4 16.5V8.8c0-1.1 1.3-1.7 2.1-.9L12 13.5l5.9-5.6c.8-.8 2.1-.2 2.1.9v7.7"
            stroke="url(#minimaxGrad)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="6.2" r="1.7" fill="#ec4899" />
        </svg>
      );
    case 'lightricks':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="shrink-0">
          <defs>
            <linearGradient id="ltxGrad" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>
          </defs>
          <polygon points="12,3 20.5,8 20.5,16 12,21 3.5,16 3.5,8" stroke="url(#ltxGrad)" strokeWidth="2.1" strokeLinejoin="round" />
          <path d="M9.5 8.5v7h5.5" stroke="url(#ltxGrad)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

const getTagStyle = (tag?: string) => {
  switch (tag?.toUpperCase()) {
    case 'ĐA PHƯƠNG TIỆN':
      return 'bg-gradient-to-r from-fuchsia-500/15 to-violet-500/15 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-500/35';
    case 'PRO':
    case '4K · 20S':
      return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40';
    case 'ĐIỆN ẢNH':
    case 'BEST':
    case 'HOT':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40';
    case 'MỚI':
    case 'NHANH':
    case 'SIÊU NHANH':
      return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40';
    case 'ỔN ĐỊNH':
    case 'GIÁ RẺ':
    case 'RẺ':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40';
    default:
      return 'bg-[var(--pv-sunken)] text-[var(--pv-muted)] border border-[var(--pv-border)]';
  }
};

export const Preview10ModelSelector: React.FC<Preview10ModelSelectorProps> = ({
  value,
  options,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'popular' | ModelProviderKey>('popular');
  const [coords, setCoords] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  }>({
    left: 24,
    bottom: 120,
    width: 600,
    maxHeight: 430,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.id === value) || options[0],
    [options, value]
  );

  const providerGroups = useMemo(() => {
    const map = new Map<ModelProviderKey, { key: ModelProviderKey; label: string; count: number }>();
    for (const o of options) {
      const existing = map.get(o.provider);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(o.provider, { key: o.provider, label: o.providerLabel, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [options]);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return options.filter((m) => {
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.providerLabel.toLowerCase().includes(q) ||
          (m.tag || '').toLowerCase().includes(q)
        );
      }
      if (activeFilter === 'popular') return true;
      return m.provider === activeFilter;
    });
  }, [options, search, activeFilter]);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popWidth = Math.min(
      window.innerWidth - 24,
      Math.max(rect.width, window.innerWidth < 640 ? window.innerWidth - 24 : 690)
    );
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - popWidth - 12));
    const headerSafeTop = 72;
    const viewportSafeBottom = 16;
    const spaceAbove = Math.max(0, rect.top - headerSafeTop);
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - viewportSafeBottom);
    const openUp = spaceAbove >= 340 || spaceAbove >= spaceBelow;

    if (openUp) {
      const bottom = Math.max(viewportSafeBottom, window.innerHeight - rect.top + 8);
      const maxHeight = Math.min(430, Math.max(220, spaceAbove - 8));
      setCoords({ left, bottom, width: popWidth, maxHeight });
    } else {
      const top = Math.max(headerSafeTop, rect.bottom + 8);
      const maxHeight = Math.min(430, Math.max(220, spaceBelow - 8));
      setCoords({ left, top, width: popWidth, maxHeight });
    }
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onViewportChange = () => updatePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  if (!selected) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={`w-full h-[42px] rounded-2xl px-3.5 flex items-center justify-between gap-2.5 border transition-all text-left ${
          open
            ? 'bg-[var(--pv-surface)] border-[var(--pv-accent)] shadow-[0_0_0_3px_rgba(34,211,238,0.16)]'
            : 'bg-[var(--pv-surface)] border-[var(--pv-border-strong)] hover:border-[var(--pv-accent)]/70'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[var(--pv-panel)] border border-[var(--pv-border)] flex items-center justify-center text-[var(--pv-text)] shrink-0">
            <ModelBrandIcon provider={selected.provider} size={15} />
          </span>
          <span className="text-sm font-semibold text-[var(--pv-text)] truncate">{selected.name}</span>
          {selected.discountBadge ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#fef3c7] border border-[#f0c36b]/80 text-[#92400e] dark:bg-amber-500/20 dark:border-amber-400/35 dark:text-amber-300 text-[10.5px] font-bold shrink-0">
              Ưu đãi {selected.discountBadge}
            </span>
          ) : (
            selected.tag && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${getTagStyle(selected.tag)}`}>
                {selected.tag}
              </span>
            )
          )}
        </div>

        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`text-[var(--pv-muted)] transition-transform duration-200 shrink-0 ${
            open ? 'rotate-180 text-[var(--pv-accent-deep)]' : ''
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open &&
        createPortal(
          <div
            className="pv-root pv-theme-10"
            data-pv-mode={triggerRef.current?.closest('[data-pv-mode="dark"]') ? 'dark' : 'light'}
          >
            <div
              ref={popoverRef}
              style={{
                position: 'fixed',
                left: `${coords.left}px`,
                ...(coords.top !== undefined ? { top: `${coords.top}px` } : { bottom: `${coords.bottom}px` }),
                width: `${coords.width}px`,
                maxHeight: `${coords.maxHeight}px`,
              }}
              className="z-[180] pv-modal-pop rounded-2xl border border-[var(--pv-border-strong)] bg-[var(--pv-surface)] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col sm:flex-row"
            >
              {/* Left Sidebar: Search + Hay dùng + Providers (desktop/tablet only) */}
              <div className="hidden sm:flex sm:w-[172px] shrink-0 bg-[var(--pv-panel)] sm:border-r border-[var(--pv-border)] p-2.5 flex-col gap-2">
                <div className="relative">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--pv-dim)]"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--pv-surface)] border border-[var(--pv-border)] text-xs text-[var(--pv-text)] placeholder:text-[var(--pv-dim)] outline-none focus:border-[var(--pv-accent)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('popular');
                    setSearch('');
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                    activeFilter === 'popular' && !search
                      ? 'tst-selected-soft'
                      : 'text-[var(--pv-muted)] hover:text-[var(--pv-text)] hover:bg-[var(--pv-surface)]/70'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="text-[var(--pv-accent)]">★</span>
                    <span>Hay dùng</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--pv-sunken)] text-[var(--pv-text)]">
                      {options.length}
                    </span>
                  </span>
                  {activeFilter === 'popular' && !search && <span className="text-[11px]">›</span>}
                </button>

                <div className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-[var(--pv-dim)]">
                  Tất cả
                </div>

                <div className="space-y-0.5 overflow-y-auto">
                  {providerGroups.map((grp) => {
                    const isActive = activeFilter === grp.key && !search;
                    return (
                      <button
                        key={grp.key}
                        type="button"
                        onClick={() => {
                          setActiveFilter(grp.key);
                          setSearch('');
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                          isActive
                            ? 'tst-selected-soft'
                            : 'text-[var(--pv-text)] hover:bg-[var(--pv-surface)]/80'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ModelBrandIcon provider={grp.key} size={16} />
                          <span className="truncate">{grp.label}</span>
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--pv-sunken)] text-[var(--pv-muted)]">
                          {grp.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Rich Model Cards */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 bg-[var(--pv-surface)]">
                {filteredModels.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--pv-muted)]">
                    Không tìm thấy model phù hợp.
                  </div>
                ) : (
                  filteredModels.map((m) => {
                    const isSelected = m.id === selected.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onChange(m.id);
                          setOpen(false);
                        }}
                        className={`w-full text-left rounded-xl p-3 border transition-all space-y-2 ${
                          isSelected
                            ? 'tst-selected-soft'
                            : 'border-transparent hover:border-[var(--pv-border)] hover:bg-[var(--pv-panel)]/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ModelBrandIcon provider={m.provider} size={16} />
                            <span className="text-[14px] font-bold text-[var(--pv-text)] truncate">{m.name}</span>
                            {m.tag && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${getTagStyle(
                                  m.tag
                                )}`}
                              >
                                {m.tag}
                              </span>
                            )}
                          </div>
                          {m.costLabel && (
                            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                              {m.originalCostLabel && (
                                <span className="text-[11px] line-through text-[var(--pv-muted)]">
                                  {m.originalCostLabel}
                                </span>
                              )}
                              <span className="text-xs font-extrabold text-[var(--pv-accent-deep)]">
                                {m.costLabel}
                              </span>
                              {m.discountBadge && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-extrabold">
                                  {m.discountBadge}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {m.speedLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] font-semibold">
                              ⚡ {m.speedLabel}
                            </span>
                          )}
                          {m.resolutions?.map((res) => (
                            <span
                              key={res}
                              className="px-2 py-0.5 rounded-md bg-[var(--pv-sunken)] text-[var(--pv-text)] font-semibold"
                            >
                              {res}
                            </span>
                          ))}
                          {m.extraLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-300 font-semibold">
                              ⊞ {m.extraLabel}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
