import React, { useMemo, useState } from 'react';
import { evaluate } from 'mathjs';
import type { LabPractical } from '../../lib/labTypes.ts';
import { getLocalizedPractical } from '../../lib/labCatalogSi.ts';
import { useI18n } from '../../hooks/useI18n.ts';

interface LabGraphPlotterProps {
  practical: LabPractical;
  rows: Array<Record<string, number | string>>;
}

interface Point2D {
  x: number;
  y: number;
  idx: number;
}

function toNum(v: number | string | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const cleaned = v.trim();
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function formatNum(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 1000 || abs < 0.01) return v.toPrecision(4);
  return Number(v.toFixed(digits)).toString();
}

export const LabGraphPlotter: React.FC<LabGraphPlotterProps> = ({ practical, rows }) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const locPractical = useMemo(() => getLocalizedPractical(practical, lang), [practical, lang]);
  const cfg = locPractical.graphConfig;

  const analysis = useMemo(() => {
    if (!cfg) return null;
    const points: Point2D[] = [];
    rows.forEach((r, idx) => {
      const xv = toNum(r[cfg.xKey]);
      const yv = toNum(r[cfg.yKey]);
      if (xv !== null && yv !== null) {
        points.push({ x: xv, y: yv, idx });
      }
    });

    if (points.length === 0) {
      return { points, reg: null, derived: null as number | null };
    }

    if (points.length < 2) {
      return { points, reg: null, derived: null as number | null };
    }

    const n = points.length;
    const sumX = points.reduce((s, p) => s + p.x, 0);
    const sumY = points.reduce((s, p) => s + p.y, 0);
    const meanX = sumX / n;
    const meanY = sumY / n;

    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (const p of points) {
      const dx = p.x - meanX;
      const dy = p.y - meanY;
      sxx += dx * dx;
      sxy += dx * dy;
      syy += dy * dy;
    }

    if (sxx === 0) {
      return { points, reg: null, derived: null as number | null };
    }

    const slope = sxy / sxx;
    const intercept = meanY - slope * meanX;
    const ssRes = points.reduce((s, p) => {
      const pred = slope * p.x + intercept;
      return s + (p.y - pred) * (p.y - pred);
    }, 0);
    const r2 = syy > 0 ? Math.max(0, 1 - ssRes / syy) : 1;
    const seSlope = n > 2 ? Math.sqrt(ssRes / (n - 2) / sxx) : 0;

    let derived: number | null = null;
    if (cfg.deriveFromRegression?.expr) {
      try {
        const res = evaluate(cfg.deriveFromRegression.expr, { slope, intercept });
        const num = Number(res);
        if (Number.isFinite(num)) {
          derived = num;
        }
      } catch {
        derived = null;
      }
    }

    return {
      points,
      reg: { slope, intercept, r2, seSlope },
      derived,
    };
  }, [cfg, rows]);

  // Optional secondary cooling curve (e.g. phy-26 liquid vs water cooling curves)
  const secondaryPoints = useMemo(() => {
    if (practical.id !== 'phy-26' || !cfg) return [] as Point2D[];
    const pts: Point2D[] = [];
    rows.forEach((r, idx) => {
      const xv = toNum(r[cfg.xKey]);
      const yv = toNum(r['tempL']);
      if (xv !== null && yv !== null) {
        pts.push({ x: xv, y: yv, idx });
      }
    });
    return pts.sort((a, b) => a.x - b.x);
  }, [practical.id, cfg, rows]);

  // Summary fallback for practicals without a graphConfig or with a direct measured standardValue
  const directMean = useMemo(() => {
    if (!locPractical.standardValue) return null;
    const lastCol = locPractical.tableColumns[locPractical.tableColumns.length - 1];
    if (!lastCol) return null;
    const vals = rows
      .map((r) => toNum(r[lastCol.key]))
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return {
      colLabel: lastCol.label,
      unit: lastCol.unit || locPractical.standardValue.unit,
      mean: avg,
      count: vals.length,
    };
  }, [locPractical.standardValue, locPractical.tableColumns, rows]);

  const stdRef = cfg?.deriveFromRegression?.standardValue ?? locPractical.standardValue?.value;
  const measuredVal = analysis?.derived ?? directMean?.mean ?? null;
  const pctError =
    stdRef !== undefined && stdRef !== 0 && measuredVal !== null
      ? Math.abs(((measuredVal - stdRef) / stdRef) * 100)
      : null;

  // SVG dimensions
  const W = 540;
  const H = 260;
  const padL = 56;
  const padR = 20;
  const padT = 18;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const chartBounds = useMemo(() => {
    if (!analysis || analysis.points.length === 0) {
      return { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
    }
    const xs = [...analysis.points.map((p) => p.x), ...secondaryPoints.map((p) => p.x)];
    const ys = [...analysis.points.map((p) => p.y), ...secondaryPoints.map((p) => p.y)];
    let xMin = Math.min(...xs);
    let xMax = Math.max(...xs);
    let yMin = Math.min(...ys);
    let yMax = Math.max(...ys);

    if (xMin === xMax) {
      xMin -= 1;
      xMax += 1;
    }
    if (yMin === yMax) {
      yMin -= 1;
      yMax += 1;
    }

    const xPad = (xMax - xMin) * 0.1;
    const yPad = (yMax - yMin) * 0.14;
    return {
      xMin: xMin - xPad,
      xMax: xMax + xPad,
      yMin: yMin - yPad,
      yMax: yMax + yPad,
    };
  }, [analysis, secondaryPoints]);

  const toPx = (x: number) =>
    padL + ((x - chartBounds.xMin) / (chartBounds.xMax - chartBounds.xMin)) * plotW;
  const toPy = (y: number) =>
    padT + plotH - ((y - chartBounds.yMin) / (chartBounds.yMax - chartBounds.yMin)) * plotH;

  const isLinearFit =
    Boolean(cfg?.deriveFromRegression) ||
    Boolean(analysis?.reg && analysis.reg.r2 >= 0.88 && analysis.points.length >= 3);

  const sortedPoints = useMemo(() => {
    if (!analysis) return [];
    return [...analysis.points].sort((a, b) => a.x - b.x);
  }, [analysis]);

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (f) => chartBounds.xMin + f * (chartBounds.xMax - chartBounds.xMin)
  );
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (f) => chartBounds.yMin + f * (chartBounds.yMax - chartBounds.yMin)
  );

  const hoveredPoint =
    hoverIdx !== null && analysis ? analysis.points.find((p) => p.idx === hoverIdx) ?? null : null;

  return (
    <div className="rounded-lg border border-slate-200/80 bg-slate-50/40 p-3 dark:border-white/10 dark:bg-white/[0.02]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t('lab.graphPlotter')}
          </h3>
          {cfg ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {cfg.yLabel} {isSi ? 'එදිරිව' : 'vs'} {cfg.xLabel}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isSi
                ? 'සටහන් කළ දත්ත හා සම්මත අගය සැසඳීම'
                : 'Recorded observation verification & deviation check'}
            </p>
          )}
        </div>
        {analysis?.reg && isLinearFit && (
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
            <span>
              m = <strong className="text-slate-900 dark:text-white">{formatNum(analysis.reg.slope, 4)}</strong>
            </span>
            <span>·</span>
            <span>
              c = <strong className="text-slate-900 dark:text-white">{formatNum(analysis.reg.intercept, 3)}</strong>
            </span>
            <span>·</span>
            <span>
              R² = <strong className="text-emerald-600 dark:text-emerald-400">{analysis.reg.r2.toFixed(4)}</strong>
            </span>
          </div>
        )}
      </div>

      {cfg ? (
        analysis && analysis.points.length > 0 ? (
          <div className="relative overflow-hidden rounded-lg border border-slate-200/80 bg-white p-2 dark:border-white/10 dark:bg-slate-950/60">
            {practical.id === 'phy-26' && secondaryPoints.length > 0 && (
              <div className="mb-1 flex items-center justify-end gap-3 px-1 text-[10.5px] text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-sky-600" />
                  {isSi ? 'ජලය' : 'Water'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  {isSi ? 'ද්‍රවය' : 'Liquid'}
                </span>
              </div>
            )}
            <svg viewBox={`0 0 ${W} ${H}`} fill="currentColor" className="h-auto w-full select-none">
              {/* Grid lines & axis ticks */}
              {xTicks.map((xv, i) => {
                const px = toPx(xv);
                return (
                  <g key={`xt-${i}`}>
                    <line
                      x1={px}
                      y1={padT}
                      x2={px}
                      y2={padT + plotH}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={i === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={px}
                      y={padT + plotH + 14}
                      textAnchor="middle"
                      fill="currentColor"
                      className="font-mono text-[9px] text-slate-600 tabular-nums dark:text-slate-300"
                    >
                      {formatNum(xv, 2)}
                    </text>
                  </g>
                );
              })}

              {yTicks.map((yv, i) => {
                const py = toPy(yv);
                return (
                  <g key={`yt-${i}`}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={padL + plotW}
                      y2={py}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={i === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 6}
                      y={py + 3}
                      textAnchor="end"
                      fill="currentColor"
                      className="font-mono text-[9px] text-slate-600 tabular-nums dark:text-slate-300"
                    >
                      {formatNum(yv, 2)}
                    </text>
                  </g>
                );
              })}

              {/* Axes border */}
              <line
                x1={padL}
                y1={padT}
                x2={padL}
                y2={padT + plotH}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-600"
                strokeWidth="1.2"
              />
              <line
                x1={padL}
                y1={padT + plotH}
                x2={padL + plotW}
                y2={padT + plotH}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-600"
                strokeWidth="1.2"
              />

              {/* Axis labels */}
              <text
                x={padL + plotW / 2}
                y={H - 6}
                textAnchor="middle"
                fill="currentColor"
                className="text-[10px] font-medium text-slate-700 dark:text-slate-200"
              >
                {cfg.xLabel}
              </text>
              <text
                x={14}
                y={padT + plotH / 2}
                textAnchor="middle"
                transform={`rotate(-90 14 ${padT + plotH / 2})`}
                fill="currentColor"
                className="text-[10px] font-medium text-slate-700 dark:text-slate-200"
              >
                {cfg.yLabel}
              </text>

              {/* Best-fit OLS line + gradient triangle */}
              {analysis.reg && isLinearFit && (() => {
                const x1 = chartBounds.xMin + (chartBounds.xMax - chartBounds.xMin) * 0.04;
                const x2 = chartBounds.xMax - (chartBounds.xMax - chartBounds.xMin) * 0.04;
                const y1 = analysis.reg.slope * x1 + analysis.reg.intercept;
                const y2 = analysis.reg.slope * x2 + analysis.reg.intercept;

                const tx1 = chartBounds.xMin + (chartBounds.xMax - chartBounds.xMin) * 0.25;
                const tx2 = chartBounds.xMin + (chartBounds.xMax - chartBounds.xMin) * 0.72;
                const ty1 = analysis.reg.slope * tx1 + analysis.reg.intercept;
                const ty2 = analysis.reg.slope * tx2 + analysis.reg.intercept;
                const px1 = toPx(tx1);
                const px2 = toPx(tx2);
                const py1 = toPy(ty1);
                const py2 = toPy(ty2);
                const dxLabel = formatNum(tx2 - tx1, 2);
                const dyLabel = formatNum(ty2 - ty1, 2);
                const dxY = Math.min(padT + plotH - 4, Math.max(padT + 10, py1 + (py2 <= py1 ? 11 : -5)));
                const dyX = Math.min(W - padR - 4, px2 + 5);
                const dyAnchor = px2 + 52 > W - padR ? 'end' : 'start';
                const dyXPos = dyAnchor === 'end' ? px2 - 5 : dyX;

                return (
                  <g>
                    <line
                      x1={toPx(x1)}
                      y1={toPy(y1)}
                      x2={toPx(x2)}
                      y2={toPy(y2)}
                      stroke="#0ea5e9"
                      strokeWidth="2"
                    />
                    <polyline
                      points={`${px1},${py1} ${px2},${py1} ${px2},${py2}`}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.4"
                      strokeDasharray="4 3"
                    />
                    <text
                      x={(px1 + px2) / 2}
                      y={dxY}
                      textAnchor="middle"
                      fill="#10b981"
                      className="font-mono text-[8.5px] font-semibold tabular-nums"
                    >
                      Δx = {dxLabel}
                    </text>
                    <text
                      x={dyXPos}
                      y={(py1 + py2) / 2 + 3}
                      textAnchor={dyAnchor}
                      fill="#10b981"
                      className="font-mono text-[8.5px] font-semibold tabular-nums"
                    >
                      Δy = {dyLabel}
                    </text>
                  </g>
                );
              })()}

              {/* Smooth polyline for nonlinear curves */}
              {!isLinearFit && sortedPoints.length >= 2 && (
                <polyline
                  points={sortedPoints.map((p) => `${toPx(p.x)},${toPy(p.y)}`).join(' ')}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="2"
                />
              )}

              {/* Secondary cooling curve (Liquid) for Newton's Law of Cooling */}
              {secondaryPoints.length >= 2 && (
                <>
                  <polyline
                    points={secondaryPoints.map((p) => `${toPx(p.x)},${toPy(p.y)}`).join(' ')}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2"
                    strokeDasharray="5 3"
                  />
                  {secondaryPoints.map((p) => (
                    <circle
                      key={`sec-${p.idx}`}
                      cx={toPx(p.x)}
                      cy={toPy(p.y)}
                      r="3.5"
                      fill="#f59e0b"
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                  ))}
                </>
              )}

              {/* Data points */}
              {analysis.points.map((p) => {
                const cx = toPx(p.x);
                const cy = toPy(p.y);
                const isHover = hoverIdx === p.idx;
                return (
                  <g
                    key={`pt-${p.idx}`}
                    onMouseEnter={() => setHoverIdx(p.idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHover ? 6 : 4.2}
                      fill={isHover ? '#f59e0b' : '#0284c7'}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    {/* Crosshair hit area */}
                    <line x1={cx - 6} y1={cy} x2={cx + 6} y2={cy} stroke="transparent" strokeWidth="10" />
                  </g>
                );
              })}

              {/* Hover tooltip inside SVG */}
              {hoveredPoint && (
                <g
                  transform={`translate(${Math.min(W - 124, Math.max(padL + 6, toPx(hoveredPoint.x) + 8))}, ${Math.max(
                    padT + 4,
                    toPy(hoveredPoint.y) - 24
                  )})`}
                >
                  <rect
                    width="116"
                    height="22"
                    rx="4"
                    fill="#0f172a"
                    fillOpacity="0.92"
                  />
                  <text
                    x="58"
                    y="14"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="9.5"
                    fontFamily="monospace"
                  >
                    ({formatNum(hoveredPoint.x, 3)}, {formatNum(hoveredPoint.y, 3)})
                  </text>
                </g>
              )}
            </svg>
          </div>
        ) : (
          <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
            {isSi
              ? 'ප්‍රස්තාරය ඇඳීමට අවම වශයෙන් කියවීම් 2 ක් වත් සටහන් කරන්න හෝ නියැදි දත්ත පූරණය කරන්න.'
              : 'Record at least 2 readings (or load sample readings) to plot the best-fit graph.'}
          </div>
        )
      ) : null}

      {/* Derived Quantity & Standard Reference Verification */}
      {(cfg?.deriveFromRegression || locPractical.standardValue) && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              {cfg?.deriveFromRegression?.label || t('lab.measuredValue')}
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
              {measuredVal !== null
                ? `${formatNum(measuredVal, 3)} ${cfg?.deriveFromRegression?.unit || locPractical.standardValue?.unit || ''}`
                : '—'}
            </div>
            {cfg?.deriveFromRegression?.formulaDesc && (
              <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                {cfg.deriveFromRegression.formulaDesc}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              {t('lab.standardValue')}
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
              {stdRef !== undefined
                ? `${formatNum(stdRef, 3)} ${cfg?.deriveFromRegression?.unit || locPractical.standardValue?.unit || ''}`
                : '—'}
            </div>
            {locPractical.standardValue?.label && (
              <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                {locPractical.standardValue.label}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              {t('lab.percentError')}
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                pctError === null
                  ? 'text-slate-500 dark:text-slate-400'
                  : pctError <= 5
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : pctError <= 12
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {pctError !== null ? `${pctError.toFixed(2)}%` : '—'}
            </div>
            <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {rows.length} {t('lab.pointsLogged')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
