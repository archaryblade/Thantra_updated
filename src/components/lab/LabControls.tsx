import React from 'react';
import { Slider } from 'radix-ui';
import { Pause, Play, Sparkles } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';

export type LabButtonVariant = 'primary' | 'secondary' | 'emerald' | 'amber' | 'active';

interface LabButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LabButtonVariant;
  size?: 'xs' | 'sm';
}

const VARIANT_CLASSES: Record<LabButtonVariant, string> = {
  primary: 'accent-btn font-medium shadow-xs',
  secondary:
    'border border-slate-300/80 bg-white text-slate-800 hover:bg-slate-50 hover:text-slate-950 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-100 dark:hover:bg-white/[0.08] font-medium',
  emerald:
    'bg-emerald-600 text-white hover:bg-emerald-500 font-medium shadow-xs',
  amber:
    'border border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/18 dark:text-amber-300 dark:hover:bg-amber-500/20 font-medium',
  active:
    'border border-[var(--accent-primary)] bg-[var(--accent-soft)] text-sky-800 dark:text-sky-200 font-medium',
};

export const LabButton: React.FC<LabButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-2.5 py-1 text-[11px] rounded-md'
      : 'px-3 py-1.5 text-xs rounded-lg';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:pointer-events-none disabled:opacity-50 ${sizeCls} ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

interface LabChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export const LabChip: React.FC<LabChipProps> = ({
  selected = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
        selected
          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-sky-800 dark:text-sky-200'
          : 'border-slate-200/90 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

interface LabSliderProps {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
  highlighted?: boolean;
  className?: string;
}

export const LabSlider: React.FC<LabSliderProps> = ({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
  highlighted = false,
  className = '',
}) => {
  return (
    <div
      className={`rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 transition-colors dark:border-white/10 dark:bg-white/[0.03] ${
        highlighted ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40' : ''
      } ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
        <span className="truncate">{label}</span>
        <span className="shrink-0 min-w-[3.5rem] text-right font-mono text-xs font-semibold text-sky-700 tabular-nums dark:text-sky-300">
          {valueText}
        </span>
      </div>
      <Slider.Root
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(vals) => {
          if (typeof vals[0] === 'number' && Number.isFinite(vals[0])) {
            onChange(vals[0]);
          }
        }}
        aria-label={label}
        className="relative flex h-5 w-full cursor-pointer touch-none select-none items-center"
      >
        <Slider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-slate-200 dark:bg-white/15">
          <Slider.Range className="absolute h-full rounded-full bg-[var(--accent-primary)]" />
        </Slider.Track>
        <Slider.Thumb className="block h-4 w-4 rounded-full border-2 border-white bg-[var(--accent-primary)] shadow-sm transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)] dark:border-slate-900" />
      </Slider.Root>
    </div>
  );
};

export interface LabExamplePreset {
  id: string;
  label: string;
  labelSi?: string;
  active?: boolean;
  onSelect: () => void;
}

interface LabExampleBarProps {
  examples: LabExamplePreset[];
  label?: string;
}

export const LabExampleBar: React.FC<LabExampleBarProps> = ({ examples, label }) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  if (examples.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]">
      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
        <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
        {label || t('lab.testExamples')}:
      </span>
      {examples.map((ex) => (
        <LabChip
          key={ex.id}
          selected={ex.active}
          onClick={ex.onSelect}
          className="px-2 py-0.5 text-[11px]"
        >
          {isSi && ex.labelSi ? ex.labelSi : ex.label}
        </LabChip>
      ))}
    </div>
  );
};

interface LabCanvasHeaderProps {
  title: string;
  hint?: string;
  readout: string;
  running?: boolean;
  onToggleRun?: () => void;
  pauseLabel?: string;
  playLabel?: string;
}

export const LabCanvasHeader: React.FC<LabCanvasHeaderProps> = ({
  title,
  hint,
  readout,
  running,
  onToggleRun,
  pauseLabel,
  playLabel,
}) => {
  const { t } = useI18n();
  return (
    <div className="mb-3 flex min-h-[30px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-white/10 pb-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-100">
          {title}
        </span>
        {hint && (
          <span className="hidden max-w-[220px] truncate text-[11px] text-slate-400 sm:inline-block">
            · {hint}
          </span>
        )}
        {onToggleRun && (
          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[11px] font-medium text-slate-100 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {running ? pauseLabel || t('common.pause') : playLabel || t('common.resume')}
          </button>
        )}
      </div>
      <span className="min-w-0 break-words font-mono text-[11px] font-semibold text-emerald-400 tabular-nums sm:shrink-0 sm:whitespace-nowrap sm:text-xs">
        {readout}
      </span>
    </div>
  );
};
