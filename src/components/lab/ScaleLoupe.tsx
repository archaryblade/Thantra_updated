import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Eye, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';
import { LabButton, LabSlider } from './LabControls.tsx';

export type ScaleLoupeKind =
  | 'vernier'
  | 'micrometer'
  | 'spherometer'
  | 'travelling_microscope'
  | 'thermometer'
  | 'burette_meniscus';

export interface ScaleLoupeProps {
  kind: ScaleLoupeKind;
  /** True physical reading on the instrument scale (before eye parallax) */
  value: number;
  unit: string;
  leastCount: number;
  title?: string;
  /** Signed zero error already visible on scale (optional, for vernier/micrometer/spherometer) */
  zeroError?: number;
  /** Parallax shift in eye angle (-2 = looking from above, 0 = eye level, +2 = looking from below) */
  parallaxLevel?: number;
  onParallaxChange?: (next: number) => void;
  /** Optional fine-step nudge handler (< and > stepper buttons flanking the magnified scale) */
  onNudgeStep?: (delta: number) => void;
  stepUnit?: number;
  /** Optional "Enter your reading" verification gate before logging */
  enableReadingCheck?: boolean;
  onReadingVerified?: (enteredVal: number) => void;
  verifyLabel?: string;
  /** Optional thermometer / scale range label e.g. "(0-50) °C" */
  rangeLabel?: string;
  /** When true, masks the numeric digital answer inside the loupe until verified or toggled */
  blindReadout?: boolean;
  className?: string;
}

export const ScaleLoupe: React.FC<ScaleLoupeProps> = ({
  kind,
  value,
  unit,
  leastCount,
  title,
  zeroError = 0,
  parallaxLevel = 0,
  onParallaxChange,
  onNudgeStep,
  stepUnit,
  enableReadingCheck = false,
  onReadingVerified,
  verifyLabel,
  rangeLabel,
  blindReadout = false,
  className = '',
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const [entryText, setEntryText] = useState('');
  const [checkFeedback, setCheckFeedback] = useState<'idle' | 'ok' | 'mismatch'>('idle');
  const [revealDigital, setRevealDigital] = useState(!blindReadout);

  useEffect(() => {
    setRevealDigital(!blindReadout);
  }, [blindReadout]);

  const decimals = Math.max(0, Math.ceil(-Math.log10(Math.max(1e-6, leastCount))));

  // Compute apparent value when parallax applies (thermometer or burette)
  const parallaxShift =
    kind === 'thermometer'
      ? parallaxLevel * 0.25
      : kind === 'burette_meniscus'
        ? parallaxLevel * 0.05
        : 0;
  const apparentVal = Number((value + parallaxShift).toFixed(decimals));
  const hasParallax = Math.abs(parallaxShift) > 1e-4;

  useEffect(() => {
    setCheckFeedback('idle');
  }, [value, kind]);

  const defaultTitle =
    kind === 'vernier'
      ? isSi ? 'වර්නියර් පරිමාණ විශාලකය' : 'Vernier Scale Loupe'
      : kind === 'micrometer'
        ? isSi ? 'මයික්‍රොමීටර විශාලකය' : 'Micrometer Sleeve & Thimble Loupe'
        : kind === 'spherometer'
          ? isSi ? 'ගෝලමාන වෘත්තාකාර පරිමාණය' : 'Spherometer Circular Loupe'
          : kind === 'travelling_microscope'
            ? isSi ? 'චල අන්වීක්ෂ වර්නියරය' : 'Microscope Vernier Loupe'
            : kind === 'thermometer'
              ? isSi ? 'උෂ්ණත්වමාන ඇස්-මට්ටම් විශාලකය' : 'Thermometer Eye-Level Loupe'
              : isSi ? 'බියුරෙට්ටු මෙනිස්කස් විශාලකය' : 'Burette Meniscus Loupe';

  const handleCheck = () => {
    const parsed = Number(entryText.trim());
    if (!Number.isFinite(parsed)) {
      setCheckFeedback('mismatch');
      return;
    }
    const tol = Math.max(leastCount * 1.1, 0.01);
    if (Math.abs(parsed - value) <= tol && !hasParallax) {
      setCheckFeedback('ok');
      onReadingVerified?.(parsed);
    } else {
      setCheckFeedback('mismatch');
    }
  };

  // Breakdown ticks for Vernier / Micrometer / Spherometer
  const msr =
    kind === 'micrometer' || kind === 'travelling_microscope'
      ? Math.floor(apparentVal * 2) / 2
      : Math.floor(apparentVal);
  const subDiv =
    kind === 'vernier'
      ? Math.round((apparentVal - msr) * 10)
      : Math.round((apparentVal - msr) / 0.01);

  return (
    <div className={`glass-subtle rounded-xl p-3 ${className}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
          <Eye className="h-3.5 w-3.5 text-sky-500" />
          <span>{title || defaultTitle}</span>
          {rangeLabel && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-700 dark:text-sky-300">
              {rangeLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {blindReadout && (
            <button
              type="button"
              onClick={() => setRevealDigital((r) => !r)}
              className="rounded border border-slate-300/70 bg-slate-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 hover:bg-slate-500/20 dark:border-white/15 dark:text-slate-300"
            >
              {revealDigital
                ? isSi ? 'අගය සඟවන්න' : 'Hide Hint'
                : isSi ? 'අගය පෙන්වන්න' : 'Show Hint'}
            </button>
          )}
          <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            LC = {leastCount} {unit}
            {zeroError !== 0 ? ` · ZE = ${zeroError > 0 ? `+${zeroError}` : zeroError} ${unit}` : ''}
          </span>
        </div>
      </div>

      {/* High-contrast dark optical lens stage + optional fine < / > steppers */}
      <div className="flex items-stretch gap-1.5">
        {onNudgeStep && (
          <button
            type="button"
            onClick={() => onNudgeStep(-(stepUnit ?? leastCount))}
            aria-label={isSi ? 'අඩු කරන්න' : 'Decrease reading'}
            title={`-${stepUnit ?? leastCount} ${unit}`}
            className="flex w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-amber-400 transition-colors hover:border-[var(--accent-primary)] hover:bg-slate-800 hover:text-amber-300"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0 flex-1 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950 p-1.5 text-slate-100">
          <svg viewBox="0 0 320 112" fill="currentColor" className="mx-auto max-h-[124px] w-full select-none">
          {(kind === 'thermometer' || kind === 'burette_meniscus') && (() => {
            const centerVal = value;
            const stepUnit = kind === 'thermometer' ? 1 : 0.2;
            const pxPerUnit = kind === 'thermometer' ? 22 : 115;
            const eyeY = 56 + parallaxLevel * 12;

            return (
              <>
                <rect x="44" y="10" width="46" height="92" rx="4" fill="#0f172a" stroke="#64748b" strokeWidth="1.4" />
                {kind === 'thermometer' ? (
                  <>
                    {/* Red mercury column up to true reading */}
                    <rect x="63" y={56} width="8" height="46" fill="#ef4444" />
                    <rect x="63" y="12" width="8" height="44" fill="#1e293b" />
                  </>
                ) : (
                  <>
                    {/* Burette meniscus curve: bottom of concave meniscus sits at y=56 */}
                    <rect x="46" y="56" width="42" height="44" fill="#38bdf8" fillOpacity="0.45" />
                    <path d="M 46 50 Q 67 60 88 50" fill="none" stroke="#7dd3fc" strokeWidth="2.4" />
                  </>
                )}

                {/* Graduated scale ticks */}
                {[-2, -1, 0, 1, 2].map((off) => {
                  const baseTick = Math.round(centerVal / stepUnit) * stepUnit + off * stepUnit;
                  // For thermometer upward = higher T; for burette downward = higher mL
                  const dy =
                    kind === 'thermometer'
                      ? (centerVal - baseTick) * pxPerUnit
                      : (baseTick - centerVal) * pxPerUnit;
                  const ty = 56 + dy;
                  if (ty < 14 || ty > 100) return null;
                  return (
                    <g key={off}>
                      <line x1="88" y1={ty} x2="108" y2={ty} stroke="#e2e8f0" strokeWidth="1.2" />
                      <text x="114" y={ty + 3.5} fill="#cbd5e1" className="font-mono text-[9.5px] tabular-nums">
                        {baseTick.toFixed(kind === 'thermometer' ? 0 : 1)}
                      </text>
                    </g>
                  );
                })}

                {/* Observer sight line */}
                <line
                  x1="28"
                  y1={eyeY}
                  x2="132"
                  y2={56}
                  stroke={hasParallax ? '#f59e0b' : '#34d399'}
                  strokeWidth="1.6"
                  strokeDasharray={hasParallax ? '4 3' : undefined}
                />
                <circle cx="24" cy={eyeY} r="4.5" fill={hasParallax ? '#f59e0b' : '#34d399'} />
                <text x="16" y={Math.max(18, Math.min(98, eyeY - 7))} fill={hasParallax ? '#fbbf24' : '#34d399'} className="font-mono text-[8.5px]">
                  {isSi ? 'ඇස' : 'Eye'}
                </text>

                {/* Readout summary card */}
                <rect x="160" y="14" width="148" height="84" rx="6" fill="#0f172a" stroke="#334155" strokeWidth="1" />
                <text x="170" y="34" fill="#94a3b8" className="font-mono text-[9.5px]">
                  {hasParallax
                    ? isSi ? 'දෘශ්‍ය කියවීම (දෝෂ සහිත)' : 'Apparent (Parallax!)'
                    : isSi ? 'ඇස් මට්ටමේ පාඨාංකය' : 'Eye-Level Reading'}
                </text>
                <text
                  x="170"
                  y="60"
                  fill={hasParallax ? '#fbbf24' : '#34d399'}
                  className="font-mono text-[15px] font-bold tabular-nums"
                >
                  {revealDigital || checkFeedback === 'ok'
                    ? `${apparentVal.toFixed(decimals)} ${unit}`
                    : `??.? ${unit}`}
                </text>
                <text x="170" y="82" fill="#7dd3fc" className="font-mono text-[9px]">
                  {hasParallax
                    ? isSi ? 'ඇස් මට්ටම 0 ට සකසන්න' : 'Set eye level to 0.0'
                    : kind === 'burette_meniscus'
                      ? isSi ? 'මෙනිස්කස පතුල කියවන්න' : 'Read bottom of meniscus'
                      : isSi ? 'රසදිය ශීර්ෂය කෙළින්' : 'Tangent to meniscus'}
                </text>
              </>
            );
          })()}

          {(kind === 'vernier' || kind === 'micrometer' || kind === 'spherometer' || kind === 'travelling_microscope') && (
            <>
              {/* Main scale strip */}
              <rect x="16" y="18" width="166" height="32" rx="3" fill="#1e293b" stroke="#64748b" strokeWidth="1.2" />
              {Array.from({ length: 11 }).map((_, idx) => {
                const tx = 26 + idx * 14.5;
                const tickVal = Math.floor(msr) - 2 + idx;
                return (
                  <g key={idx}>
                    <line x1={tx} y1="50" x2={tx} y2={tickVal % 5 === 0 ? 32 : 39} stroke="#e2e8f0" strokeWidth={tickVal % 5 === 0 ? 1.4 : 0.9} />
                    {tickVal >= 0 && tickVal % 2 === 0 && (
                      <text x={tx} y="28" textAnchor="middle" fill="#cbd5e1" className="font-mono text-[8px] tabular-nums">
                        {tickVal}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Vernier / Circular coinciding marks strip */}
              <rect x="16" y="54" width="166" height="32" rx="3" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.2" />
              {[-2, -1, 0, 1, 2].map((off) => {
                const div =
                  kind === 'vernier'
                    ? (subDiv + off + 10) % 10
                    : (subDiv + off + 50) % 50;
                const vx = 98 + off * 22;
                const match = off === 0;
                return (
                  <g key={off}>
                    <line x1={vx} y1="54" x2={vx} y2={match ? 72 : 66} stroke={match ? '#34d399' : '#94a3b8'} strokeWidth={match ? 2.2 : 1} />
                    <text x={vx} y="82" textAnchor="middle" fill={match ? '#34d399' : '#cbd5e1'} className="font-mono text-[8.5px] font-bold tabular-nums">
                      {div}
                    </text>
                  </g>
                );
              })}

              {/* Alignment guide */}
              <line x1="98" y1="32" x2="98" y2="72" stroke="#34d399" strokeDasharray="3 2" strokeWidth="1.2" />

              {/* Readout panel */}
              <rect x="192" y="16" width="118" height="80" rx="6" fill="#0f172a" stroke="#334155" strokeWidth="1" />
              <text x="200" y="34" fill="#cbd5e1" className="font-mono text-[9.5px] tabular-nums">
                MSR = {msr.toFixed(kind === 'vernier' ? 0 : 1)} {unit}
              </text>
              <text x="200" y="52" fill="#34d399" className="font-mono text-[9.5px] tabular-nums">
                {kind === 'vernier' || kind === 'travelling_microscope' ? 'VSR' : 'CSR'} = {subDiv} × {leastCount}
              </text>
              <text x="200" y="76" fill="#ffffff" className="font-mono text-[13px] font-bold tabular-nums">
                {revealDigital || checkFeedback === 'ok'
                  ? `${apparentVal.toFixed(decimals)} ${unit}`
                  : `??.? ${unit}`}
              </text>
            </>
          )}
        </svg>
        </div>
        {onNudgeStep && (
          <button
            type="button"
            onClick={() => onNudgeStep(stepUnit ?? leastCount)}
            aria-label={isSi ? 'වැඩි කරන්න' : 'Increase reading'}
            title={`+${stepUnit ?? leastCount} ${unit}`}
            className="flex w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-amber-400 transition-colors hover:border-[var(--accent-primary)] hover:bg-slate-800 hover:text-amber-300"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {onParallaxChange && (kind === 'thermometer' || kind === 'burette_meniscus') && (
        <div className="mt-2.5 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <LabSlider
              label={isSi ? 'ඇස් මට්ටම (අසම්පාතය)' : 'Eye-Level Angle (Parallax)'}
              valueText={parallaxLevel === 0 ? (isSi ? 'නිවැරදි 0.0' : 'Eye-Level (0)') : `${parallaxLevel > 0 ? '+' : ''}${parallaxLevel.toFixed(1)}`}
              min={-2}
              max={2}
              step={0.5}
              value={parallaxLevel}
              onChange={onParallaxChange}
            />
          </div>
          <LabButton
            size="xs"
            variant={hasParallax ? 'emerald' : 'secondary'}
            disabled={!hasParallax}
            onClick={() => onParallaxChange(0)}
            className="shrink-0"
          >
            {isSi ? 'ඇස් මට්ටමට' : 'Align Eye'}
          </LabButton>
        </div>
      )}

      {enableReadingCheck && (
        <div className="mt-2.5 space-y-1.5 border-t border-slate-200/70 pt-2.5 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
              {verifyLabel || (isSi ? 'ඔබේ පාඨාංකය ඇතුළත් කරන්න:' : 'Enter your reading:')}
            </label>
            <input
              type="number"
              step={leastCount}
              value={entryText}
              onChange={(e) => {
                setEntryText(e.target.value);
                setCheckFeedback('idle');
              }}
              placeholder={apparentVal.toFixed(decimals)}
              className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-900 dark:text-white"
            />
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{unit}</span>
            <LabButton size="xs" variant="active" onClick={handleCheck}>
              {isSi ? 'පරීක්ෂා කරන්න' : 'Verify Reading'}
            </LabButton>
          </div>
          <div className="flex min-h-[20px] items-center text-[11px]">
            {checkFeedback === 'ok' ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {isSi ? 'නිවැරදියි!' : 'Verified!'}
              </span>
            ) : checkFeedback === 'mismatch' ? (
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {hasParallax
                  ? isSi ? 'පළමුව ඇස් මට්ටම 0 ට සකසන්න.' : 'Align eye level to 0 first.'
                  : isSi ? `±${leastCount} ${unit} ඇතුළත නැවත කියවන්න.` : `Check scale within ±${leastCount} ${unit}.`}
              </span>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                {isSi ? 'විශාලක පරිමාණය කියවා අගය ඇතුළත් කරන්න' : 'Read the magnified scale above and enter your value'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
