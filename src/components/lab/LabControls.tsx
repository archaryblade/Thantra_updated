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
  primary: 'accent-btn font-semibold',
  secondary:
    'glass-subtle text-slate-800 dark:text-slate-100 hover:text-slate-950 dark:hover:text-white font-medium',
  emerald:
    'bg-emerald-600 text-white hover:bg-emerald-500 font-semibold',
  amber:
    'border border-amber-500/45 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-300 dark:hover:bg-amber-500/25 font-medium',
  active:
    'border border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)] dark:text-sky-300 font-semibold hover:brightness-110',
};

export const LabButton: React.FC<LabButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const sizeCls = size === 'xs' ? 'px-2.5 py-1 text-[11px] rounded-md' : 'px-3 py-2 text-xs rounded-lg';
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
        selected
          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-sky-800 dark:text-sky-200'
          : 'glass-subtle text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white'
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
      className={`glass-subtle rounded-xl p-3 transition-colors ${
        highlighted ? 'ring-1 ring-[var(--accent-primary)]' : ''
      } ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
        <span className="truncate">{label}</span>
        <span className="shrink-0 font-mono text-xs font-semibold text-[var(--accent-hover)] tabular-nums">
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
        className="relative flex h-5 w-full touch-none select-none items-center cursor-pointer"
      >
        <Slider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-slate-300/70 dark:bg-white/15">
          <Slider.Range className="absolute h-full rounded-full bg-[var(--accent-primary)]" />
        </Slider.Track>
        <Slider.Thumb className="block h-4 w-4 rounded-full border-2 border-white bg-[var(--accent-primary)] shadow-md transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)]" />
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
    <div className="glass-subtle flex flex-wrap items-center gap-1.5 rounded-xl px-3 py-2">
      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
        {label || t('lab.testExamples')}:
      </span>
      {examples.map((ex) => (
        <LabChip
          key={ex.id}
          selected={ex.active}
          onClick={ex.onSelect}
          className="px-2 py-1 text-[11px]"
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
    <div className="mb-3 flex min-h-[28px] items-center justify-between gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <span className="truncate font-mono text-xs uppercase tracking-wider text-sky-400">
          {title}
        </span>
        {hint && (
          <span className="hidden shrink-0 truncate rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300 sm:inline-block max-w-[200px]">
            {hint}
          </span>
        )}
        {onToggleRun && (
          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {running ? pauseLabel || t('common.pause') : playLabel || t('common.resume')}
          </button>
        )}
      </div>
      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-semibold text-emerald-400 tabular-nums">
        {readout}
      </span>
    </div>
  );
};
