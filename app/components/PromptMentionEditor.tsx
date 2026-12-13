import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { withVideoThumbnailFragment } from './StudioWidgets';

export interface PromptMentionItem {
  token: string; // e.g. '@image1', '@video1', '@audio1'
  label: string; // e.g. 'Image 1', 'Video 1', 'Audio 1'
  kind: 'image' | 'video' | 'audio';
  url?: string;
  fileName?: string;
}

interface PromptMentionEditorProps {
  value: string;
  onChange: (next: string) => void;
  mentions: PromptMentionItem[];
  maxLength?: number;
  placeholder?: string;
  extraActions?: React.ReactNode;
}

const escapeHtml = (str: string) =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const buildChipHtml = (item: PromptMentionItem) => {
  const thumbHtml =
    item.kind === 'image' && item.url
      ? `<img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.label)}" class="w-4 h-4 rounded-[3px] object-cover shrink-0 pointer-events-none" />`
      : item.kind === 'video' && item.url
        ? `<video src="${escapeHtml(withVideoThumbnailFragment(item.url))}" muted playsinline preload="metadata" class="w-4 h-4 rounded-[3px] object-cover shrink-0 pointer-events-none"></video>`
        : `<span class="w-4 h-4 rounded-[3px] bg-[#0ea5ad]/20 text-[#076f77] inline-flex items-center justify-center text-[10px] font-bold shrink-0 pointer-events-none">${item.kind === 'audio' ? '♪' : '▶'}</span>`;

  return `<span contenteditable="false" data-mention-token="${escapeHtml(item.token)}" class="inline-flex items-center gap-1.5 px-1.5 py-0.5 mx-0.5 my-0.5 rounded-md border border-[#0ea5ad]/45 bg-[#0ea5ad]/12 text-[#076f77] text-xs font-bold align-middle select-none cursor-default">${thumbHtml}<span>${escapeHtml(item.label)}</span></span>`;
};

const renderValueToHtml = (text: string, mentionMap: Map<string, PromptMentionItem>) => {
  if (!text) return '';
  const tokenRegex = /@[a-z0-9_]+/gi;
  let result = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    result += escapeHtml(before).replace(/\n/g, '<br>');
    const rawToken = match[0];
    const item = mentionMap.get(rawToken.toLowerCase());
    if (item) {
      result += buildChipHtml(item);
    } else {
      result += escapeHtml(rawToken);
    }
    lastIndex = match.index + rawToken.length;
  }

  result += escapeHtml(text.slice(lastIndex)).replace(/\n/g, '<br>');
  return result;
};

const serializeEditorElement = (root: HTMLElement): string => {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/\u00A0/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const token = el.getAttribute('data-mention-token');
    if (token) return token;
    if (el.tagName === 'BR') return '\n';

    let out = '';
    el.childNodes.forEach((child) => {
      out += walk(child);
    });
    if ((el.tagName === 'DIV' || el.tagName === 'P') && el !== root && out && !out.endsWith('\n')) {
      out = `${out}\n`;
    }
    return out;
  };

  let text = '';
  root.childNodes.forEach((child) => {
    text += walk(child);
  });
  return text.replace(/\n$/, (m, offset) => (offset === text.length - 1 && text.endsWith('\n') ? '' : m));
};

export const PromptMentionEditor: React.FC<PromptMentionEditorProps> = ({
  value,
  onChange,
  mentions,
  maxLength = 20000,
  placeholder,
  extraActions,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastSyncedValueRef = useRef<string>('');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeQueryRangeRef = useRef<{ node: Text; startOffset: number; endOffset: number } | null>(null);
  const DEFAULT_EDITOR_HEIGHT = 112;
  const [editorHeight, setEditorHeight] = useState<number>(DEFAULT_EDITOR_HEIGHT);

  const handleResizeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const startY = e.clientY;
      const startH = editorRef.current?.getBoundingClientRect().height || editorHeight;

      const onMove = (moveEv: PointerEvent) => {
        const nextH = Math.min(620, Math.max(DEFAULT_EDITOR_HEIGHT, Math.round(startH + (moveEv.clientY - startY))));
        setEditorHeight(nextH);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [editorHeight],
  );

  const mentionMap = useMemo(() => {
    const map = new Map<string, PromptMentionItem>();
    for (const m of mentions) {
      map.set(m.token.toLowerCase(), m);
    }
    return map;
  }, [mentions]);

  const mentionSignature = useMemo(
    () => mentions.map((m) => `${m.token}:${m.url || ''}`).join('|'),
    [mentions],
  );

  // Sync external value or mention asset changes into DOM without disturbing active typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastSyncedValueRef.current || el.dataset.mentionSig !== mentionSignature) {
      el.innerHTML = renderValueToHtml(value, mentionMap);
      el.dataset.mentionSig = mentionSignature;
      lastSyncedValueRef.current = value;
    }
  }, [value, mentionMap, mentionSignature]);

  const filteredMentions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    if (!q) return mentions;
    return mentions.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.token.toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q),
    );
  }, [mentions, mentionQuery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [mentionQuery, filteredMentions.length]);

  const detectMentionQueryAtCaret = useCallback(() => {
    if (mentions.length === 0) {
      setMentionQuery(null);
      activeQueryRangeRef.current = null;
      return;
    }
    const sel = window.getSelection();
    const el = editorRef.current;
    if (!sel || sel.rangeCount === 0 || !el || !el.contains(sel.anchorNode)) {
      setMentionQuery(null);
      activeQueryRangeRef.current = null;
      return;
    }
    const range = sel.getRangeAt(0);
    if (!range.collapsed || range.startContainer.nodeType !== Node.TEXT_NODE) {
      setMentionQuery(null);
      activeQueryRangeRef.current = null;
      return;
    }
    const textNode = range.startContainer as Text;
    const beforeCaret = (textNode.textContent || '').slice(0, range.startOffset);
    const match = beforeCaret.match(/(^|\s)@([^\s@]*)$/);
    if (!match) {
      setMentionQuery(null);
      activeQueryRangeRef.current = null;
      return;
    }
    const atStart = beforeCaret.length - match[2].length - 1;
    activeQueryRangeRef.current = {
      node: textNode,
      startOffset: atStart,
      endOffset: range.startOffset,
    };
    setMentionQuery(match[2]);
  }, [mentions.length]);

  const syncFromDom = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    let next = serializeEditorElement(el);
    if (maxLength && next.length > maxLength) {
      next = next.slice(0, maxLength);
    }
    lastSyncedValueRef.current = next;
    onChange(next);
  }, [maxLength, onChange]);

  const insertMentionItem = useCallback(
    (item: PromptMentionItem, replaceActiveQuery: boolean) => {
      const el = editorRef.current;
      if (!el) {
        const next = value.trim() ? `${value.trim()} ${item.token} ` : `${item.token} `;
        onChange(next);
        return;
      }

      el.focus();
      const sel = window.getSelection();
      const chipWrap = document.createElement('span');
      chipWrap.innerHTML = buildChipHtml(item);
      const chipEl = chipWrap.firstElementChild as HTMLElement;
      const spaceNode = document.createTextNode(' ');

      if (replaceActiveQuery && activeQueryRangeRef.current) {
        const { node, startOffset, endOffset } = activeQueryRangeRef.current;
        if (el.contains(node)) {
          const r = document.createRange();
          r.setStart(node, startOffset);
          r.setEnd(node, endOffset);
          r.deleteContents();
          r.insertNode(spaceNode);
          r.insertNode(chipEl);
          r.setStartAfter(spaceNode);
          r.collapse(true);
          sel?.removeAllRanges();
          sel?.addRange(r);
          setMentionQuery(null);
          activeQueryRangeRef.current = null;
          syncFromDom();
          return;
        }
      }

      if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
        const r = sel.getRangeAt(0);
        r.deleteContents();
        r.insertNode(spaceNode);
        r.insertNode(chipEl);
        r.setStartAfter(spaceNode);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      } else {
        el.appendChild(chipEl);
        el.appendChild(spaceNode);
        const r = document.createRange();
        r.setStartAfter(spaceNode);
        r.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(r);
      }

      setMentionQuery(null);
      activeQueryRangeRef.current = null;
      syncFromDom();
    },
    [onChange, syncFromDom, value],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mentionQuery !== null && filteredMentions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % filteredMentions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + filteredMentions.length) % filteredMentions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = filteredMentions[activeIndex] || filteredMentions[0];
        if (chosen) insertMentionItem(chosen, true);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        activeQueryRangeRef.current = null;
        return;
      }
    }
  };

  return (
    <div className="relative w-full flex-1 flex flex-col">
      <div className="relative w-full flex-1 flex flex-col rounded-2xl bg-[#fcfdfe] border border-[#b8c6d2] focus-within:border-[#22d3ee] overflow-hidden transition-colors">
        <div className="relative w-full flex-1 flex flex-col">
          {!value && placeholder && (
            <div className="pointer-events-none absolute inset-0 p-3.5 text-sm text-[#8a98a9] select-none leading-relaxed">
              {placeholder}
            </div>
          )}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            onInput={() => {
              syncFromDom();
              detectMentionQueryAtCaret();
            }}
            onKeyUp={() => detectMentionQueryAtCaret()}
            onClick={() => detectMentionQueryAtCaret()}
            onKeyDown={handleKeyDown}
            onPaste={(e) => {
              e.preventDefault();
              const text = e.clipboardData.getData('text/plain');
              document.execCommand('insertText', false, text);
            }}
            style={{ height: `${editorHeight}px` }}
            className="relative z-10 w-full overflow-y-auto bg-transparent p-3.5 pb-7 text-sm text-[#263043] outline-none leading-relaxed break-words whitespace-pre-wrap"
          />

          {/* Character counter inside bottom-right corner */}
          {maxLength > 0 && (
            <div
              className={`pointer-events-none select-none absolute bottom-1 right-7 z-20 px-1.5 py-0.5 rounded-md text-[10px] font-semibold pv-mono tabular-nums backdrop-blur-xs ${
                value.length >= maxLength
                  ? 'bg-rose-500/15 text-rose-600'
                  : value.length >= Math.floor(maxLength * 0.9)
                    ? 'bg-amber-500/15 text-amber-600'
                    : 'bg-[#fcfdfe]/85 text-[#8a98a9]'
              }`}
            >
              {value.length.toLocaleString('vi-VN')} / {maxLength.toLocaleString('vi-VN')}
            </div>
          )}

          {/* Drag-to-resize handle (supports both mouse & mobile touch; double-click to reset) */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Kéo để mở rộng chiều cao ô nhập mô tả"
            title="Kéo xuống để mở rộng ô nhập (nhấp đúp để về kích thước gốc)"
            onPointerDown={handleResizeStart}
            onDoubleClick={() => setEditorHeight(DEFAULT_EDITOR_HEIGHT)}
            className="absolute bottom-0 right-0 z-20 w-7 h-5 flex items-end justify-end p-1.5 cursor-ns-resize touch-none text-[#8a98a9] hover:text-[#0ea5ad] transition-colors select-none"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <line x1="3" y1="11" x2="11" y2="3" />
              <line x1="7" y1="11" x2="11" y2="7" />
            </svg>
          </div>
        </div>

        {mentions.length > 0 && (
          <div className="px-3 py-2 border-t border-[#e2e8f0] bg-[var(--pv-panel,#f8fafc)] flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#64748b]">Tham chiếu:</span>
              {mentions.map((m) => (
                <button
                  key={m.token}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMentionItem(m, false);
                  }}
                  className="px-2 py-0.5 rounded-md text-[11px] font-bold border bg-[#0ea5ad]/12 border-[#0ea5ad]/35 text-[#076f77] hover:bg-[#0ea5ad]/20 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {m.kind === 'image' && m.url ? (
                    <img src={m.url} alt={m.label} className="w-3.5 h-3.5 rounded-[2px] object-cover" />
                  ) : m.kind === 'video' && m.url ? (
                    <video src={withVideoThumbnailFragment(m.url)} muted playsInline preload="metadata" className="w-3.5 h-3.5 rounded-[2px] object-cover" />
                  ) : (
                    <span>{m.kind === 'audio' ? '♪' : '▶'}</span>
                  )}
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
            {extraActions}
          </div>
        )}
      </div>

      {mentions.length > 0 && (
        <p className="mt-1.5 text-[11px] text-[#64748b] px-0.5">
          Gõ <span className="font-bold pv-mono text-[#076f77]">@</span> để chèn tệp mẫu vào mô tả (ví dụ <span className="font-bold pv-mono">@</span> rồi chọn Image 1).
        </p>
      )}

      {mentionQuery !== null && filteredMentions.length > 0 && (
        <div className="mt-1.5 rounded-xl border border-[#cfd9e2] bg-[#fcfdfe] shadow-lg p-1.5 space-y-1 max-h-48 overflow-y-auto z-30">
          {filteredMentions.map((m, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={m.token}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMentionItem(m, true);
                }}
                className={`w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                  isActive ? 'bg-[#d6f0f3]/70' : 'hover:bg-[#f1f5f9]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[#0ea5ad]/45 bg-[#0ea5ad]/12 text-[#076f77] text-xs font-bold shrink-0">
                  {m.kind === 'image' && m.url ? (
                    <img src={m.url} alt={m.label} className="w-4 h-4 rounded-[3px] object-cover" />
                  ) : m.kind === 'video' && m.url ? (
                    <video src={withVideoThumbnailFragment(m.url)} muted playsInline preload="metadata" className="w-4 h-4 rounded-[3px] object-cover" />
                  ) : (
                    <span>{m.kind === 'audio' ? '♪' : '▶'}</span>
                  )}
                  <span>{m.label}</span>
                </span>
                {m.fileName && (
                  <span className="text-xs text-[#4e687b] truncate flex-1">{m.fileName}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
