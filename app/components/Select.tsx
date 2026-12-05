import React, { useEffect, useRef, useState } from 'react';
import { PvIcon } from '../../preview/shared/PreviewIcons';

export interface Preview10SelectOption {
  value: string;
  label: string;
  badge?: string;
  description?: string;
  disabled?: boolean;
}

interface Preview10SelectProps {
  value: string;
  options: Preview10SelectOption[];
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  placement?: 'auto' | 'up' | 'down';
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
}

export const Preview10Select: React.FC<Preview10SelectProps> = ({
  value,
  options,
  onChange,
  label,
  placeholder = 'Chọn...',
  placement = 'auto',
  disabled = false,
  className = '',
  buttonClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return;

    if (placement === 'up') {
      setOpenUp(true);
    } else if (placement === 'down') {
      setOpenUp(false);
    } else if (rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUp(spaceBelow < 220 && rect.top > 180);
    }

    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, placement]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--pv-muted)]">
          {label}
        </div>
      )}

      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className={`w-full h-9 px-3 rounded-xl bg-[var(--pv-surface)] border text-xs font-semibold text-[var(--pv-text)] flex items-center justify-between gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? 'border-[#22d3ee] ring-2 ring-[#22d3ee]/20 shadow-sm'
            : 'border-[var(--pv-border)] hover:border-[#22d3ee]/70'
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          <span className="truncate">{selected?.label || placeholder}</span>
          {selected?.badge && (
            <span className="px-1.5 py-0.5 rounded-md bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)] text-[9.5px] font-extrabold shrink-0">
              {selected.badge}
            </span>
          )}
        </span>
        <PvIcon
          name="chevronDown"
          previewId="preview10"
          size={14}
          className={`shrink-0 text-[var(--pv-muted)] transition-transform duration-150 ${open ? 'rotate-180 text-[#076f77]' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 z-50 min-w-[170px] rounded-2xl bg-[var(--pv-surface)] border border-[var(--pv-border)] shadow-[0_14px_34px_rgba(15,23,42,0.16)] p-1.5 max-h-60 overflow-y-auto ${
            openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {options.map((opt) => {
            const isActive = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isActive}
                disabled={opt.disabled}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isActive
                    ? 'bg-[var(--pv-accent-soft)] text-[var(--pv-accent-deep)]'
                    : 'text-[var(--pv-text)] hover:bg-[var(--pv-panel)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs truncate ${isActive ? 'font-extrabold' : 'font-semibold'}`}>
                      {opt.label}
                    </span>
                    {opt.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0 ${
                          isActive
                            ? 'bg-white/75 text-[#076f77]'
                            : 'bg-[var(--pv-panel)] text-[var(--pv-muted)]'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  {opt.description && (
                    <div className="text-[10px] text-[var(--pv-muted)] truncate mt-0.5">
                      {opt.description}
                    </div>
                  )}
                </div>

                {isActive && (
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0 text-[#076f77]"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
