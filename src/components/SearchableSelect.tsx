import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SearchableSelectOption {
  value: string;
  label: string;
  description?: string;
  keywords?: string;
  group?: string;
  disabled?: boolean;
}

export interface SearchableSelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (event: { target: { value: string; name?: string } }) => void;
  onValueChange?: (value: string) => void;
  options?: SearchableSelectOption[];
  children?: React.ReactNode;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  clearValue?: string;
  maxRecentItems?: number;
  recentStorageKey?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

interface RecentSearchItem {
  value: string;
  label: string;
  query?: string;
}

const RECENT_STORAGE_PREFIX = 'la501_dropdown_recent_v1:';

function readRecentSearches(storageKey: string): RecentSearchItem[] {
  if (typeof window === 'undefined' || !storageKey.startsWith(RECENT_STORAGE_PREFIX)) return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw || raw.length > 4096) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentSearchItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          !Array.isArray(item) &&
          typeof item.value === 'string' &&
          typeof item.label === 'string' &&
          item.value.length <= 120 &&
          item.label.length <= 200,
      )
      .map((item) => ({
        value: item.value.slice(0, 120),
        label: item.label.slice(0, 200),
      }))
      .slice(0, 5);
  } catch {
    return [];
  }
}

function writeRecentSearches(storageKey: string, items: RecentSearchItem[]): void {
  if (typeof window === 'undefined' || !storageKey.startsWith(RECENT_STORAGE_PREFIX)) return;
  try {
    const sanitized = items.slice(0, 5).map((item) => ({
      value: String(item.value || '').slice(0, 120),
      label: String(item.label || '').slice(0, 200),
    }));
    window.localStorage.setItem(storageKey, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function normalizeArabicSearch(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ');
}

function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

function parseChildrenToOptions(
  children: React.ReactNode,
  groupName?: string,
): SearchableSelectOption[] {
  const result: SearchableSelectOption[] = [];

  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;

    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...parseChildrenToOptions(fragProps.children, groupName));
      return;
    }

    if (child.type === 'optgroup') {
      const grpProps = child.props as { label?: string; children?: React.ReactNode };
      result.push(...parseChildrenToOptions(grpProps.children, grpProps.label));
      return;
    }

    if (child.type === 'option') {
      const optProps = child.props as {
        value?: string | number;
        disabled?: boolean;
        title?: string;
        'data-keywords'?: string;
        children?: React.ReactNode;
      };
      const label = extractNodeText(optProps.children).trim();
      const val =
        optProps.value !== undefined ? String(optProps.value) : label;
      result.push({
        value: val,
        label: label || val,
        keywords: optProps['data-keywords'] || optProps.title,
        group: groupName,
        disabled: Boolean(optProps.disabled),
      });
    }
  });

  return result;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxListHeight: number;
}

export function SearchableSelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  onValueChange,
  options: propOptions,
  children,
  placeholder = 'اختر من القائمة...',
  searchPlaceholder = 'ابحث بالاسم أو الرمز...',
  emptyText = 'لا توجد خيارات مطابقة للبحث',
  disabled = false,
  required = false,
  clearable,
  clearValue,
  maxRecentItems = 5,
  recentStorageKey,
  className = '',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: SearchableSelectProps) {
  const generatedId = useId();
  const controlId = id || `searchable-select-${generatedId}`;
  const listboxId = `${controlId}-listbox`;
  const storageKey = useMemo(() => {
    const base =
      recentStorageKey ||
      id ||
      name ||
      ariaLabel ||
      ariaLabelledBy ||
      'default';
    return `${RECENT_STORAGE_PREFIX}${base}`;
  }, [recentStorageKey, id, name, ariaLabel, ariaLabelledBy]);

  const parsedOptions = useMemo(() => {
    if (propOptions && propOptions.length > 0) return propOptions;
    return parseChildrenToOptions(children);
  }, [propOptions, children]);

  const [internalValue, setInternalValue] = useState<string>(() => {
    if (defaultValue !== undefined) return defaultValue;
    return parsedOptions[0]?.value ?? '';
  });

  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [recentItems, setRecentItems] = useState<RecentSearchItem[]>(() =>
    readRecentSearches(storageKey),
  );

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setRecentItems(readRecentSearches(storageKey));
  }, [storageKey]);

  const selectedOption = useMemo(
    () => parsedOptions.find((opt) => opt.value === currentValue),
    [parsedOptions, currentValue],
  );

  // Determine whether a natural reset/all option exists for quick clear
  const inferredClearTarget = useMemo(() => {
    if (clearValue !== undefined) return clearValue;
    const resetOpt = parsedOptions.find(
      (opt) => !opt.disabled && (opt.value === 'all' || opt.value === ''),
    );
    return resetOpt?.value;
  }, [clearValue, parsedOptions]);

  const showClearButton =
    !disabled &&
    inferredClearTarget !== undefined &&
    (clearable ?? true) &&
    currentValue !== inferredClearTarget &&
    currentValue !== '';

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeArabicSearch(searchQuery);
    if (!normalizedQuery) return parsedOptions;

    const tokens = normalizedQuery.split(' ').filter(Boolean);
    return parsedOptions.filter((opt) => {
      const haystack = normalizeArabicSearch(
        `${opt.label} ${opt.value} ${opt.description || ''} ${opt.keywords || ''} ${opt.group || ''}`,
      );
      return tokens.every((token) => haystack.includes(token));
    });
  }, [parsedOptions, searchQuery]);

  // Resolve valid recent searched items matching current non-disabled options (shown when search input is empty)
  const visibleRecentEntries = useMemo(() => {
    if (searchQuery.trim() !== '') return [];
    const seen = new Set<string>();
    const resolved: Array<{ option: SearchableSelectOption; query?: string }> = [];
    for (const item of recentItems) {
      if (seen.has(item.value)) continue;
      const matched = parsedOptions.find(
        (opt) => opt.value === item.value && !opt.disabled,
      );
      if (matched) {
        seen.add(matched.value);
        resolved.push({ option: matched, query: item.query });
      }
      if (resolved.length >= maxRecentItems) break;
    }
    return resolved;
  }, [recentItems, parsedOptions, searchQuery, maxRecentItems]);

  const recentOffset = visibleRecentEntries.length;

  // Unified flat list for keyboard navigation (recent items first when visible, then main options)
  const navigableOptions = useMemo(
    () => [
      ...visibleRecentEntries.map((entry) => entry.option),
      ...filteredOptions,
    ],
    [visibleRecentEntries, filteredOptions],
  );

  // Group filtered options cleanly while preserving display order
  const groupedEntries = useMemo(() => {
    const items: Array<
      | { type: 'group'; label: string }
      | { type: 'option'; option: SearchableSelectOption; flatIndex: number }
    > = [];
    let lastGroup: string | undefined;
    let flatIndex = recentOffset;

    for (const opt of filteredOptions) {
      if (opt.group && opt.group !== lastGroup) {
        items.push({ type: 'group', label: opt.group });
        lastGroup = opt.group;
      } else if (!opt.group && lastGroup !== undefined) {
        lastGroup = undefined;
      }
      items.push({ type: 'option', option: opt, flatIndex });
      flatIndex += 1;
    }

    return items;
  }, [filteredOptions, recentOffset]);

  const updateMenuPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;

    const desiredWidth = Math.min(viewportW - margin * 2, Math.max(rect.width, 260));
    const isRtl = getComputedStyle(trigger).direction === 'rtl';

    const preferredLeft = isRtl ? rect.right - desiredWidth : rect.left;
    const left = Math.max(margin, Math.min(preferredLeft, viewportW - desiredWidth - margin));

    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < 240 && spaceAbove > spaceBelow;

    if (openUpward) {
      const availableHeight = Math.max(140, Math.min(340, spaceAbove - 6));
      setCoords({
        bottom: viewportH - rect.top + 4,
        left,
        width: desiredWidth,
        maxListHeight: Math.max(120, availableHeight - 86),
      });
    } else {
      const availableHeight = Math.max(140, Math.min(340, spaceBelow - 6));
      setCoords({
        top: rect.bottom + 4,
        left,
        width: desiredWidth,
        maxListHeight: Math.max(120, availableHeight - 86),
      });
    }
  };

  const openMenu = (initialChar?: string) => {
    if (disabled) return;
    updateMenuPosition();
    const initial = initialChar || '';
    setSearchQuery(initial);
    const initialRecentOffset = initial.trim() === '' ? visibleRecentEntries.length : 0;
    const selectedIdx = parsedOptions.findIndex(
      (opt) => opt.value === currentValue && !opt.disabled,
    );
    setActiveIndex(selectedIdx >= 0 ? initialRecentOffset + selectedIdx : 0);
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    setSearchQuery('');
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const recordRecentSearch = (selectedVal: string, usedQuery?: string) => {
    const matchedOpt = parsedOptions.find((opt) => opt.value === selectedVal);
    if (!matchedOpt) return;
    const trimmedQuery = (usedQuery ?? searchQuery).trim();
    const alreadyInRecent = recentItems.some((item) => item.value === selectedVal);
    if (!trimmedQuery && !alreadyInRecent) return;

    const existingEntry = recentItems.find((item) => item.value === selectedVal);
    const nextEntry: RecentSearchItem = {
      value: matchedOpt.value,
      label: matchedOpt.label,
      query: trimmedQuery || existingEntry?.query,
    };
    const nextList = [
      nextEntry,
      ...recentItems.filter((item) => item.value !== selectedVal),
    ].slice(0, maxRecentItems);

    setRecentItems(nextList);
    writeRecentSearches(storageKey, nextList);
  };

  const clearRecentSearches = () => {
    setRecentItems([]);
    writeRecentSearches(storageKey, []);
    searchInputRef.current?.focus();
  };

  const removeRecentSearchItem = (val: string) => {
    const nextList = recentItems.filter((item) => item.value !== val);
    setRecentItems(nextList);
    writeRecentSearches(storageKey, nextList);
    searchInputRef.current?.focus();
  };

  const commitSelection = (
    nextValue: string,
    options?: { skipRecentRecord?: boolean; queryHint?: string },
  ) => {
    if (!options?.skipRecentRecord) {
      recordRecentSearch(nextValue, options?.queryHint);
    }
    if (!isControlled) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
    onChange?.({ target: { value: nextValue, name } });
    closeMenu(true);
  };

  // Focus search input and clamp active index when menu opens or filter changes
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (navigableOptions.length === 0) {
      setActiveIndex(-1);
      return;
    }
    const selIdx = filteredOptions.findIndex(
      (opt) => opt.value === currentValue && !opt.disabled,
    );
    if (searchQuery.trim() === '' && selIdx >= 0) {
      setActiveIndex(recentOffset + selIdx);
    } else {
      const firstEnabled = navigableOptions.findIndex((opt) => !opt.disabled);
      setActiveIndex(firstEnabled);
    }
  }, [searchQuery, open, filteredOptions.length, recentOffset]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl = optionRefs.current[activeIndex];
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  // Outside click, Escape, and viewport reposition listeners
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleViewportChange = () => {
      updateMenuPosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open]);

  const moveActiveIndex = (direction: 1 | -1) => {
    if (navigableOptions.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < navigableOptions.length; step += 1) {
      next = (next + direction + navigableOptions.length) % navigableOptions.length;
      if (!navigableOptions[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu();
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openMenu(e.key);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveActiveIndex(1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveActiveIndex(-1);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      const firstEnabled = navigableOptions.findIndex((o) => !o.disabled);
      if (firstEnabled >= 0) setActiveIndex(firstEnabled);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      for (let i = navigableOptions.length - 1; i >= 0; i -= 1) {
        if (!navigableOptions[i]?.disabled) {
          setActiveIndex(i);
          break;
        }
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = navigableOptions[activeIndex];
      if (chosen && !chosen.disabled) {
        const recentMatch =
          activeIndex < recentOffset ? visibleRecentEntries[activeIndex] : undefined;
        commitSelection(chosen.value, {
          queryHint: recentMatch?.query,
        });
      }
      return;
    }
    if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  const isFullWidth = /\bw-full\b|\bflex-1\b/.test(className);

  return (
    <div className={`relative ${isFullWidth ? 'w-full' : 'inline-block max-w-full'}`}>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentValue}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      )}

      <button
        ref={triggerRef}
        id={controlId}
        type="button"
        role="combobox"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md text-right transition-colors duration-state-change hover:border-light-primary/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-light-primary disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      >
        <span className="truncate min-w-0 flex-1 text-right">
          {selectedOption ? selectedOption.label : placeholder}
        </span>

        <span className="inline-flex items-center gap-1 shrink-0 text-light-on-surface-variant">
          {showClearButton && inferredClearTarget !== undefined && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="إعادة ضبط الاختيار"
              title="إعادة ضبط الاختيار"
              onClick={(e) => {
                e.stopPropagation();
                commitSelection(inferredClearTarget, { skipRecentRecord: true });
              }}
              className="inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-light-surface-container-high hover:text-light-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                close
              </span>
            </span>
          )}
          <span
            className={`material-symbols-outlined text-[18px] transition-transform duration-state-change ${
              open ? 'rotate-180 text-light-primary' : ''
            }`}
            aria-hidden="true"
          >
            expand_more
          </span>
        </span>
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
            }}
            dir="rtl"
            className="surface-enter z-[90] bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-xl flex flex-col overflow-hidden"
          >
            {/* Search Box Header */}
            <div className="p-2 border-b border-light-outline-variant bg-light-surface-container-low/60 flex items-center gap-1.5">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant shrink-0"
                aria-hidden="true"
              >
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                aria-label="بحث داخل القائمة"
                className="w-full !border-0 !p-1 bg-transparent text-light-on-surface font-body text-body-sm placeholder:text-light-on-surface-variant/75 focus:!shadow-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="مسح نص البحث"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    close
                  </span>
                </button>
              )}
              <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums shrink-0 px-1">
                {filteredOptions.length}/{parsedOptions.length}
              </span>
            </div>

            {/* Scrollable Options */}
            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              style={{ maxHeight: coords.maxListHeight }}
              className="overflow-y-auto p-1 flex flex-col gap-0.5"
            >
              {/* Recent Searches Section (last 5 searched selections) */}
              {visibleRecentEntries.length > 0 && (
                <div className="mb-1 pb-1 border-b border-light-outline-variant flex flex-col gap-0.5">
                  <div className="px-2.5 py-1 flex items-center justify-between gap-2 text-light-on-surface-variant">
                    <span className="inline-flex items-center gap-1 font-label text-label-sm">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        history
                      </span>
                      <span>عمليات البحث الأخيرة</span>
                    </span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="font-label text-label-sm text-light-primary hover:underline"
                    >
                      مسح السجل
                    </button>
                  </div>
                  {visibleRecentEntries.map((entry, idx) => {
                    const isSelected = entry.option.value === currentValue;
                    const isHighlighted = idx === activeIndex;
                    return (
                      <div
                        key={`recent-${entry.option.value}`}
                        className={`rounded flex items-center gap-1 transition-colors duration-state-change ${
                          isSelected
                            ? 'bg-light-primary/10 text-light-primary'
                            : isHighlighted
                              ? 'bg-light-surface-container-low text-light-on-surface'
                              : 'text-light-on-surface hover:bg-light-surface-container-low'
                        }`}
                      >
                        <button
                          ref={(el) => {
                            optionRefs.current[idx] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            commitSelection(entry.option.value, { queryHint: entry.query })
                          }
                          className={`flex-1 min-w-0 text-right px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                            isSelected ? 'font-semibold' : ''
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <span
                              className="material-symbols-outlined text-[15px] text-light-on-surface-variant shrink-0"
                              aria-hidden="true"
                            >
                              history
                            </span>
                            <div className="flex flex-col min-w-0 flex-1 text-right">
                              <span className="font-body text-body-sm leading-snug truncate">
                                {entry.option.label}
                              </span>
                              {entry.query && (
                                <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                                  بحث: {entry.query}
                                </span>
                              )}
                            </div>
                          </div>
                          {isSelected && (
                            <span
                              className="material-symbols-outlined text-[16px] text-light-primary shrink-0"
                              aria-hidden="true"
                            >
                              check
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          aria-label={`إزالة ${entry.option.label} من البحث الأخير`}
                          title="إزالة من السجل"
                          onClick={() => removeRecentSearchItem(entry.option.value)}
                          className="inline-flex items-center justify-center w-6 h-6 ml-1 rounded-full text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface shrink-0"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            close
                          </span>
                        </button>
                      </div>
                    );
                  })}
                  <div className="px-2.5 pt-1 text-[11px] font-label text-light-on-surface-variant">
                    جميع الخيارات
                  </div>
                </div>
              )}

              {filteredOptions.length === 0 ? (
                <div className="py-5 px-3 text-center flex flex-col items-center gap-2">
                  <span
                    className="material-symbols-outlined text-[24px] text-light-on-surface-variant/60"
                    aria-hidden="true"
                  >
                    search_off
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {emptyText}
                  </p>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="px-2.5 py-1 rounded border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low"
                    >
                      مسح البحث
                    </button>
                  )}
                </div>
              ) : (
                groupedEntries.map((entry, entryIdx) => {
                  if (entry.type === 'group') {
                    return (
                      <div
                        key={`grp-${entry.label}-${entryIdx}`}
                        className="px-2.5 py-1 mt-1 first:mt-0 rounded bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm"
                      >
                        {entry.label}
                      </div>
                    );
                  }

                  const { option, flatIndex } = entry;
                  const isSelected = option.value === currentValue;
                  const isHighlighted = flatIndex === activeIndex;

                  return (
                    <button
                      key={`${option.value}-${flatIndex}`}
                      ref={(el) => {
                        optionRefs.current[flatIndex] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={option.disabled}
                      onMouseEnter={() => {
                        if (!option.disabled) setActiveIndex(flatIndex);
                      }}
                      onClick={() => {
                        if (!option.disabled) commitSelection(option.value);
                      }}
                      className={`w-full text-right px-2.5 py-2.5 min-h-[42px] rounded flex items-center justify-between gap-2 transition-colors duration-state-change ${
                        option.disabled
                          ? 'opacity-45 cursor-not-allowed'
                          : isSelected
                            ? 'bg-light-primary/10 text-light-primary font-semibold'
                            : isHighlighted
                              ? 'bg-light-surface-container-low text-light-on-surface'
                              : 'text-light-on-surface hover:bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex flex-col min-w-0 flex-1 text-right">
                        <span className="font-body text-body-sm leading-snug break-words">
                          {option.label}
                        </span>
                        {option.description && (
                          <span className="font-body text-[11px] text-light-on-surface-variant truncate">
                            {option.description}
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <span
                          className="material-symbols-outlined text-[17px] text-light-primary shrink-0"
                          aria-hidden="true"
                        >
                          check
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Keyboard Hint */}
            <div className="px-2.5 py-1.5 border-t border-light-outline-variant bg-light-surface-container-low/50 flex items-center justify-between text-[11px] text-light-on-surface-variant">
              <span>↑↓ للتنقل · Enter للاختيار · Esc للإغلاق</span>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
