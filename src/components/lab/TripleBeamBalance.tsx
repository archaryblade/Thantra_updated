import React, { useEffect, useMemo, useState } from 'react';
import Konva from 'konva';
import { CheckCircle2, ChevronLeft, ChevronRight, Scale, Sparkles, AlertTriangle } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';
import { KonvaCanvas } from './KonvaStage.tsx';
import { LabButton } from './LabControls.tsx';

export interface TripleBeamBalanceProps {
  /** True unknown mass resting on the weighing pan (grams) */
  targetMassG: number;
  /** Label of what is currently sitting on the pan */
  panItemLabel: string;
  /** Visual kind of object shown on the left weighing pan */
  panItemKind?: 'empty_cup' | 'cup_water' | 'cup_water_ice' | 'solid' | 'beaker';
  /** Called when student enters and verifies the balanced reading within +-0.2 g */
  onVerified?: (measuredMassG: number) => void;
  /** Optional already-verified value to display badge */
  verifiedValueG?: number | null;
  /** Hide quick auto-balance button if desired */
  allowQuickZero?: boolean;
  className?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Authentic interactive Triple-Beam Balance powered by Konva:
 * - 100 g notch beam (0..500 g)
 * - 10 g notch beam (0..100 g)
 * - 0.1 g fine sliding rider (0..10 g)
 * - Magnified fine-scale view + zero-equilibrium pointer gauge
 * - Student reading verification input (never leaks answer before student balances!)
 */
export const TripleBeamBalance: React.FC<TripleBeamBalanceProps> = ({
  targetMassG,
  panItemLabel,
  panItemKind = 'empty_cup',
  onVerified,
  verifiedValueG = null,
  allowQuickZero = true,
  className = '',
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  const [rider100, setRider100] = useState<number>(0);
  const [rider10, setRider10] = useState<number>(0);
  const [rider01, setRider01] = useState<number>(0);
  const [entryText, setEntryText] = useState<string>('');
  const [feedback, setFeedback] = useState<'idle' | 'ok' | 'off_zero' | 'mismatch'>('idle');

  // Reset rider feedback whenever target object changes
  useEffect(() => {
    setFeedback('idle');
    setEntryText(verifiedValueG !== null ? verifiedValueG.toFixed(1) : '');
  }, [targetMassG, panItemLabel, verifiedValueG]);

  const riderSumG = useMemo(
    () => Number((rider100 + rider10 + rider01).toFixed(1)),
    [rider100, rider10, rider01]
  );

  // Beam tilts up (+) if pan is heavier than riders, down (-) if riders exceed pan mass
  const diffG = targetMassG - riderSumG;
  const isZeroed = Math.abs(diffG) <= 0.15;
  const beamAngleDeg = clamp(diffG * 0.45, -10, 10);

  const handleAutoZero = () => {
    const rounded = Math.max(0, Math.min(609.9, Math.round(targetMassG * 10) / 10));
    const h = Math.min(500, Math.floor(rounded / 100) * 100);
    const rem1 = rounded - h;
    const t = Math.min(90, Math.floor(rem1 / 10) * 10);
    const ones = Number(Math.max(0, Math.min(10, rem1 - t)).toFixed(1));
    setRider100(h);
    setRider10(t);
    setRider01(ones);
    setFeedback('idle');
  };

  const handleVerify = () => {
    if (!isZeroed) {
      setFeedback('off_zero');
      return;
    }
    const parsed = Number(entryText.trim());
    if (!Number.isFinite(parsed) || Math.abs(parsed - targetMassG) > 0.25) {
      setFeedback('mismatch');
      return;
    }
    setFeedback('ok');
    onVerified?.(Number(parsed.toFixed(1)));
  };

  const adjustFineRider = (delta: number) => {
    setRider01((cur) => clamp(Number((cur + delta).toFixed(1)), 0, 10));
    setFeedback('idle');
  };

  return (
    <div className={`glass-subtle rounded-xl p-3 space-y-2.5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
          <Scale className="h-3.5 w-3.5 text-amber-500" />
          <span>{isSi ? 'ත්‍රිත්ව දණ්ඩ තුලාව (0.1 g)' : 'Triple-Beam Balance (0.1 g)'}</span>
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
            {panItemLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {verifiedValueG !== null && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              <CheckCircle2 className="h-3 w-3" />
              {verifiedValueG.toFixed(1)} g
            </span>
          )}
          {allowQuickZero && (
            <LabButton size="xs" variant="secondary" onClick={handleAutoZero}>
              <Sparkles className="h-3 w-3 text-amber-500" />
              {isSi ? 'ස්වයං තුලනය' : 'Auto-Zero'}
            </LabButton>
          )}
        </div>
      </div>

      {/* Main Konva Interactive Balance Stage + Magnified Fine Rider & Zero Pointer */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950 lg:col-span-7">
          <KonvaCanvas
            logicalWidth={460}
            logicalHeight={188}
            deps={[rider100, rider10, rider01, beamAngleDeg, panItemKind, isZeroed]}
            onBuildStage={(_stage, layer) => {
              // Studio bench surface
              layer.add(
                new Konva.Rect({ x: 0, y: 0, width: 460, height: 152, fill: '#0f172a' }),
                new Konva.Rect({ x: 0, y: 152, width: 460, height: 36, fill: '#854d0e', opacity: 0.55 }),
                new Konva.Line({ points: [0, 152, 460, 152], stroke: '#d97706', strokeWidth: 2 })
              );

              // Balance heavy base & fulcrum pillar
              layer.add(
                new Konva.Rect({
                  x: 34,
                  y: 144,
                  width: 382,
                  height: 16,
                  cornerRadius: 4,
                  fill: '#1e293b',
                  stroke: '#64748b',
                  strokeWidth: 1.5,
                }),
                new Konva.Rect({
                  x: 122,
                  y: 66,
                  width: 14,
                  height: 78,
                  fill: '#475569',
                  stroke: '#94a3b8',
                  strokeWidth: 1.2,
                }),
                // Right pointer arrest column
                new Konva.Rect({
                  x: 404,
                  y: 52,
                  width: 18,
                  height: 92,
                  cornerRadius: 3,
                  fill: '#1e293b',
                  stroke: '#64748b',
                  strokeWidth: 1.2,
                }),
                new Konva.Line({
                  points: [406, 92, 420, 92],
                  stroke: isZeroed ? '#34d399' : '#f8fafc',
                  strokeWidth: 2.2,
                })
              );

              // Pivoting Beam Assembly around fulcrum (129, 76)
              const pivotGroup = new Konva.Group({
                x: 129,
                y: 76,
                rotation: -beamAngleDeg,
              });

              // Pan hanger & weighing pan on left (-66 from fulcrum)
              pivotGroup.add(
                new Konva.Line({
                  points: [-66, 0, -90, 36, -42, 36, -66, 0],
                  stroke: '#cbd5e1',
                  strokeWidth: 1.8,
                }),
                new Konva.Rect({
                  x: -98,
                  y: 36,
                  width: 64,
                  height: 7,
                  cornerRadius: 3,
                  fill: '#e2e8f0',
                  stroke: '#94a3b8',
                  strokeWidth: 1.2,
                })
              );

              // Object sitting on the weighing pan
              if (panItemKind === 'solid') {
                pivotGroup.add(
                  new Konva.Rect({
                    x: -80,
                    y: 12,
                    width: 28,
                    height: 24,
                    cornerRadius: 4,
                    fill: '#b45309',
                    stroke: '#fbbf24',
                    strokeWidth: 1.5,
                  })
                );
              } else {
                // Calorimeter / Beaker on pan
                pivotGroup.add(
                  new Konva.Rect({
                    x: -84,
                    y: 4,
                    width: 36,
                    height: 32,
                    cornerRadius: 3,
                    fill: panItemKind === 'beaker' ? '#0ea5e9' : '#92400e',
                    opacity: panItemKind === 'beaker' ? 0.35 : 1,
                    stroke: panItemKind === 'beaker' ? '#7dd3fc' : '#f59e0b',
                    strokeWidth: 1.8,
                  })
                );
                if (panItemKind === 'cup_water' || panItemKind === 'cup_water_ice') {
                  pivotGroup.add(
                    new Konva.Rect({
                      x: -81,
                      y: 16,
                      width: 30,
                      height: 18,
                      cornerRadius: 2,
                      fill: '#38bdf8',
                      opacity: 0.72,
                    })
                  );
                }
                if (panItemKind === 'cup_water_ice') {
                  pivotGroup.add(
                    new Konva.Rect({
                      x: -72,
                      y: 13,
                      width: 11,
                      height: 9,
                      cornerRadius: 2,
                      fill: '#e0f2fe',
                      stroke: '#7dd3fc',
                      strokeWidth: 1,
                    })
                  );
                }
              }

              // Main 3 graduated beams extending right (+0 .. +275)
              const beams = [
                { y: -12, val: rider100, max: 500, step: 100, color: '#f59e0b', label: '100g' },
                { y: 2, val: rider10, max: 100, step: 10, color: '#38bdf8', label: '10g' },
                { y: 16, val: rider01, max: 10, step: 0.1, color: '#34d399', label: '0.1g' },
              ];

              beams.forEach((b, bIdx) => {
                pivotGroup.add(
                  new Konva.Rect({
                    x: -56,
                    y: b.y - 3,
                    width: 332,
                    height: 6,
                    cornerRadius: 2,
                    fill: '#cbd5e1',
                    stroke: '#64748b',
                    strokeWidth: 0.8,
                  })
                );

                // Tick notches from x=20 .. 255
                const notches = bIdx === 0 ? 5 : 10;
                for (let i = 0; i <= notches; i++) {
                  const tx = 20 + (i / notches) * 235;
                  pivotGroup.add(
                    new Konva.Line({
                      points: [tx, b.y - 3, tx, b.y + 3],
                      stroke: '#0f172a',
                      strokeWidth: 1.2,
                    })
                  );
                }

                // Sliding draggable rider block
                const rx = 20 + (b.val / b.max) * 235;
                const riderNode = new Konva.Rect({
                  x: rx - 7,
                  y: b.y - 6,
                  width: 14,
                  height: 12,
                  cornerRadius: 2,
                  fill: b.color,
                  stroke: '#0f172a',
                  strokeWidth: 1.4,
                  draggable: true,
                  dragBoundFunc: (pos) => {
                    // Constrain horizontal slide on local beam coordinates
                    return { x: pos.x, y: riderNode.getAbsolutePosition().y };
                  },
                });
                riderNode.on('mouseenter', () => {
                  _stage.container().style.cursor = 'ew-resize';
                });
                riderNode.on('mouseleave', () => {
                  _stage.container().style.cursor = 'default';
                });
                riderNode.on('dragend', () => {
                  const localX = riderNode.x() + 7;
                  const frac = clamp((localX - 20) / 235, 0, 1);
                  const raw = frac * b.max;
                  const snapped =
                    bIdx === 0
                      ? Math.round(raw / 100) * 100
                      : bIdx === 1
                        ? Math.min(90, Math.round(raw / 10) * 10)
                        : Number(raw.toFixed(1));
                  if (bIdx === 0) setRider100(snapped);
                  else if (bIdx === 1) setRider10(snapped);
                  else setRider01(snapped);
                  setFeedback('idle');
                });
                pivotGroup.add(riderNode);
              });

              // Pointer tip at far right
              pivotGroup.add(
                new Konva.Line({
                  points: [274, 16, 286, 16],
                  stroke: isZeroed ? '#34d399' : '#fbbf24',
                  strokeWidth: 3,
                  lineCap: 'round',
                })
              );

              layer.add(pivotGroup);
            }}
          />
        </div>

        {/* Right: Magnified 0-10g Fine Scale + Equilibrium Pointer + Manual Reading Entry */}
        <div className="flex flex-col justify-between gap-2 rounded-lg border border-slate-700/80 bg-slate-950 p-2.5 text-slate-100 lg:col-span-5">
          {/* Magnified fine ruler window + Zero Equilibrium Meter */}
          <div className="flex items-stretch gap-2">
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-300">
                <span>{isSi ? 'සියුම් ධාවකය (0–10 g)' : 'Fine Rider (0–10 g)'}</span>
                <span className={isZeroed ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                  {isZeroed ? (isSi ? 'සමතුලිතයි ✓' : 'ZEROED ✓') : (isSi ? 'සකසන්න' : 'ADJUST')}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => adjustFineRider(-0.1)}
                  title="-0.1 g"
                  className="flex h-12 w-7 shrink-0 items-center justify-center rounded border border-slate-700 bg-slate-900 text-amber-400 hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="relative h-12 flex-1 overflow-hidden rounded border border-slate-700 bg-slate-900 px-2">
                  <svg viewBox="0 0 180 42" className="h-full w-full select-none">
                    <line x1="8" y1="28" x2="172" y2="28" stroke="#94a3b8" strokeWidth="1.2" />
                    {Array.from({ length: 21 }).map((_, idx) => {
                      const val = clamp(Math.floor(rider01 * 10) / 10 - 1 + idx * 0.1, 0, 10);
                      const tx = 90 + (val - rider01) * 58;
                      if (tx < 8 || tx > 172) return null;
                      const isWhole = Math.abs(val - Math.round(val)) < 0.05;
                      const isHalf = Math.abs((val * 2) - Math.round(val * 2)) < 0.05;
                      return (
                        <g key={idx}>
                          <line
                            x1={tx}
                            y1="28"
                            x2={tx}
                            y2={isWhole ? 12 : isHalf ? 17 : 21}
                            stroke="#e2e8f0"
                            strokeWidth={isWhole ? 1.5 : 0.9}
                          />
                          {isWhole && (
                            <text x={tx} y="9" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="monospace">
                              {Math.round(val)}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {/* Red rider hairline */}
                    <line x1="90" y1="4" x2="90" y2="38" stroke="#ef4444" strokeWidth="2" />
                  </svg>
                </div>
                <button
                  type="button"
                  onClick={() => adjustFineRider(0.1)}
                  title="+0.1 g"
                  className="flex h-12 w-7 shrink-0 items-center justify-center rounded border border-slate-700 bg-slate-900 text-amber-400 hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Zero-Equilibrium Deflection Gauge */}
            <div className="flex w-16 shrink-0 flex-col items-center justify-between rounded border border-slate-700 bg-slate-900 p-1.5">
              <span className="font-mono text-[9px] text-slate-400">0</span>
              <svg viewBox="0 0 40 46" className="h-10 w-10">
                <line x1="6" y1="23" x2="34" y2="23" stroke={isZeroed ? '#34d399' : '#64748b'} strokeWidth="2" />
                <line
                  x1="6"
                  y1={23 + clamp(beamAngleDeg * 1.4, -15, 15)}
                  x2="30"
                  y2={23 + clamp(beamAngleDeg * 1.4, -15, 15)}
                  stroke={isZeroed ? '#34d399' : '#fbbf24'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-mono text-[9px] text-slate-400">
                {diffG > 0.15 ? '▲' : diffG < -0.15 ? '▼' : '●'}
              </span>
            </div>
          </div>

          {/* 100g & 10g Rider Quick Selectors */}
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div className="flex items-center justify-between rounded bg-slate-900 px-2 py-1">
              <span className="text-amber-300">100g: {rider100}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setRider100((v) => Math.max(0, v - 100));
                    setFeedback('idle');
                  }}
                  className="rounded bg-slate-800 px-1.5 hover:bg-slate-700"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRider100((v) => Math.min(500, v + 100));
                    setFeedback('idle');
                  }}
                  className="rounded bg-slate-800 px-1.5 hover:bg-slate-700"
                >
                  +
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between rounded bg-slate-900 px-2 py-1">
              <span className="text-sky-300">10g: {rider10}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setRider10((v) => Math.max(0, v - 10));
                    setFeedback('idle');
                  }}
                  className="rounded bg-slate-800 px-1.5 hover:bg-slate-700"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRider10((v) => Math.min(90, v + 10));
                    setFeedback('idle');
                  }}
                  className="rounded bg-slate-800 px-1.5 hover:bg-slate-700"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Student Reading Input & Check */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <input
              type="number"
              step="0.1"
              value={entryText}
              onChange={(e) => {
                setEntryText(e.target.value);
                setFeedback('idle');
              }}
              placeholder={isSi ? 'කියවීම (g)' : 'Read mass (g)'}
              className="w-24 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-white tabular-nums focus:border-teal-400 focus:outline-none"
            />
            <span className="font-mono text-[11px] text-slate-400">g</span>
            <LabButton size="xs" variant="emerald" onClick={handleVerify}>
              {isSi ? 'තහවුරු කරන්න' : 'Verify'}
            </LabButton>
          </div>

          {feedback !== 'idle' && (
            <div className="flex items-center gap-1 text-[10.5px]">
              {feedback === 'ok' ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isSi ? 'නිවැරදියි!' : 'Verified!'}
                </span>
              ) : feedback === 'off_zero' ? (
                <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {isSi ? 'පළමුව තුලාව ශූන්‍යයට සකසන්න.' : 'Zero the balance pointer first.'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {isSi ? 'දණ්ඩ තුනේ එකතුව නැවත කියවන්න.' : 'Sum all 3 beams (100g + 10g + 0.1g) carefully.'}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
