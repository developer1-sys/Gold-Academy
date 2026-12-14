import React, { useEffect, useState } from 'react';

interface NumericThresholdInputProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  ariaLabel?: string;
  unitLabel?: string;
  compact?: boolean;
  onCommit: (nextValue: number) => void;
}

function clampAndRound(raw: number, min: number, max: number, decimals: number): number {
  const clamped = Math.max(min, Math.min(max, raw));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function NumericThresholdInput({
  id,
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  ariaLabel,
  unitLabel,
  compact = false,
  onCommit,
}: NumericThresholdInputProps) {
  const formatVal = (num: number) =>
    decimals > 0 ? num.toFixed(decimals) : String(num);

  const [draft, setDraft] = useState<string>(() => formatVal(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, focused, decimals]);

  const commitDraft = (candidateText: string) => {
    const parsed = Number(candidateText);
    if (candidateText.trim() === '' || Number.isNaN(parsed)) {
      setDraft(formatVal(value));
      return;
    }
    const next = clampAndRound(parsed, min, max, decimals);
    setDraft(formatVal(next));
    if (next !== value) {
      onCommit(next);
    }
  };

  const handleStep = (delta: number) => {
    const base = Number.isNaN(Number(draft)) ? value : Number(draft);
    const next = clampAndRound(base + delta, min, max, decimals);
    setDraft(formatVal(next));
    if (next !== value) {
      onCommit(next);
    }
  };

  return (
    <div className="inline-flex items-center gap-1 max-w-full">
      <div className="inline-flex items-center rounded border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden focus-within:ring-1 focus-within:ring-light-primary">
        <button
          type="button"
          onClick={() => handleStep(-step)}
          disabled={value <= min}
          aria-label={`إنقاص ${ariaLabel || 'القيمة'}`}
          className={`inline-flex items-center justify-center ${
            compact ? 'w-7 h-9' : 'w-9 h-10'
          } text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors duration-state-change shrink-0`}
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            remove
          </span>
        </button>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={step}
          value={draft}
          aria-label={ariaLabel}
          onFocus={(e) => {
            setFocused(true);
            e.target.select();
          }}
          onChange={(e) => {
            const nextText = e.target.value;
            setDraft(nextText);
            const parsed = Number(nextText);
            if (
              nextText.trim() !== '' &&
              !Number.isNaN(parsed) &&
              parsed >= min &&
              parsed <= max &&
              !nextText.endsWith('.')
            ) {
              const rounded = clampAndRound(parsed, min, max, decimals);
              if (rounded !== value) {
                onCommit(rounded);
              }
            }
          }}
          onBlur={() => {
            setFocused(false);
            commitDraft(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft(draft);
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'Escape') {
              setDraft(formatVal(value));
              (e.target as HTMLInputElement).blur();
            }
          }}
          className={`${
            compact ? 'w-14 !px-1 text-body-sm' : 'w-20 !px-2 text-body-md'
          } !border-0 !rounded-none !min-h-[36px] text-center font-mono tabular-nums bg-transparent text-light-on-surface focus:!shadow-none`}
        />
        <button
          type="button"
          onClick={() => handleStep(step)}
          disabled={value >= max}
          aria-label={`زيادة ${ariaLabel || 'القيمة'}`}
          className={`inline-flex items-center justify-center ${
            compact ? 'w-7 h-9' : 'w-9 h-10'
          } text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-primary disabled:opacity-35 disabled:cursor-not-allowed transition-colors duration-state-change shrink-0`}
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            add
          </span>
        </button>
      </div>
      {unitLabel && (
        <span className="font-body text-body-xs text-light-on-surface-variant whitespace-nowrap">
          {unitLabel}
        </span>
      )}
    </div>
  );
}
