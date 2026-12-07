import React, { useEffect, useMemo, useRef, useState } from 'react';
import { evaluate } from 'mathjs';
import { Droplet, Plus, RotateCcw } from 'lucide-react';
import type { SimEngineProps } from '../physics/types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { ScaleLoupe } from '../ScaleLoupe.tsx';
import { LabViewportTabs } from '../LabViewportTabs.tsx';
import { createSeededRng, sampleGaussian } from '../../../lib/labSimUtils.ts';
import {
  LabButton,
  LabCanvasHeader,
  LabChip,
  LabExampleBar,
  LabSlider,
  type LabExamplePreset,
} from '../LabControls.tsx';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function safeEval(expr: string, scope: Record<string, number>, decimals: number, fallback = 0): number {
  try {
    const raw = evaluate(expr, scope);
    const n = Number(raw);
    return Number.isFinite(n) ? Number(n.toFixed(decimals)) : fallback;
  } catch {
    return fallback;
  }
}

export const TitrationBenchEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  benchState,
  onSetInteraction,
  onSetInteractions,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'kmno4_fe2');
  const attemptSeed = benchState?.attemptSeed ?? 31;
  const baseEndpointMl = Number(practical.simParams.endpointMl || 24);
  const v1Ml = Number(practical.simParams.v1Ml || 12.5);
  const analyteLabel = String(practical.simParams.analyteLabel || '25.0 cm³ Analyte');
  const analyteLabelSi = useMemo(() => {
    const map: Record<string, string> = {
      '25.0 cm³ Analyte': '25.0 cm³ විශ්ලේෂ්‍යය',
      '25.0 cm³ Fe²⁺ + dil. H₂SO₄': '25.0 cm³ Fe²⁺ + තනුක H₂SO₄',
      '25.0 cm³ KIO₃ + KI + H₂SO₄': '25.0 cm³ KIO₃ + KI + H₂SO₄',
      '25.0 cm³ C₂O₄²⁻ + H₂SO₄ (60°C)': '25.0 cm³ C₂O₄²⁻ + H₂SO₄ (60°C)',
      '25.0 cm³ Na₂CO₃ / NaOH Mix': '25.0 cm³ Na₂CO₃ / NaOH මිශ්‍රණය',
      '25.0 cm³ Sat. Ca(OH)₂(aq)': '25.0 cm³ සංතෘප්ත Ca(OH)₂(aq)',
      '25.0 cm³ Diluted Vinegar': '25.0 cm³ තනුක විනාකිරි',
      '100 cm³ Fixed O₂ Sample': '100 cm³ සවිකළ O₂ නියැදිය',
    };
    return map[analyteLabel] || analyteLabel.replace(/Analyte/g, 'විශ්ලේෂ්‍යය');
  }, [analyteLabel]);

  const [addedMl, setAddedMl] = useState(0);
  const [smoothMl, setSmoothMl] = useState(0);
  const [sampleScale, setSampleScale] = useState(1.0);
  const [starchAdded, setStarchAdded] = useState(false);
  const [kspCond, setKspCond] = useState<'25C' | '60C' | 'CommonIon'>('25C');
  const [partitionLayer, setPartitionLayer] = useState<'organic' | 'aqueous'>('organic');
  const [parallaxLevel, setParallaxLevel] = useState(0);
  const [trialNo, setTrialNo] = useState(1);
  const [running, setRunning] = useState(true);
  const [dropProgress, setDropProgress] = useState(0);
  const [ripplePhase, setRipplePhase] = useState(0);
  const [funnelShaken, setFunnelShaken] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingBuretteRef = useRef(false);
  const targetMlRef = useRef(addedMl);
  targetMlRef.current = addedMl;
  const dropActiveRef = useRef(false);

  const batchEpJitter = useMemo(() => {
    const rng = createSeededRng(`${practical.id}-ep-${attemptSeed}`);
    return Number((sampleGaussian(rng, 0, 0.12)).toFixed(2));
  }, [practical.id, attemptSeed]);

  useEffect(() => {
    setAddedMl(0);
    setSmoothMl(0);
    setSampleScale(1.0);
    setStarchAdded(false);
    setKspCond('25C');
    setPartitionLayer('organic');
    setParallaxLevel(0);
    setTrialNo(1);
    setFunnelShaken(true);
    setRunning(true);
  }, [practical.id, resetSignal]);

  const needsAnim =
    running &&
    (Math.abs(targetMlRef.current - smoothMl) > 0.008 || dropProgress > 0 || ripplePhase > 0.01);

  useLabRaf(needsAnim, (dt) => {
    setSmoothMl((cur) => {
      const diff = targetMlRef.current - cur;
      if (Math.abs(diff) < 0.01) return targetMlRef.current;
      return cur + diff * Math.min(1, dt * 10);
    });
    if (dropActiveRef.current) {
      setDropProgress((p) => {
        const next = p + dt * 2.4;
        if (next >= 1) {
          dropActiveRef.current = false;
          setRipplePhase(1);
          return 0;
        }
        return next;
      });
    }
    setRipplePhase((r) => (r > 0 ? Math.max(0, r - dt * 1.6) : 0));
  });

  const effectiveEndpoint = useMemo(() => {
    if (mode === 'ksp_caoh2') {
      const base = kspCond === '25C' ? 11.2 : kspCond === '60C' ? 7.8 : 2.1;
      return Number(Math.max(1.2, base + batchEpJitter).toFixed(2));
    }
    if (mode === 'kd_partition') {
      const base = partitionLayer === 'organic' ? 16.5 : 10.0;
      return Number(Math.max(1.0, base * sampleScale + batchEpJitter).toFixed(2));
    }
    return Number((baseEndpointMl * sampleScale + batchEpJitter).toFixed(2));
  }, [mode, baseEndpointMl, sampleScale, kspCond, partitionLayer, batchEpJitter]);

  const effectiveV1 = Number((v1Ml * sampleScale).toFixed(2));

  useEffect(() => {
    onSetInteractions?.({
      overTitrated: addedMl > effectiveEndpoint + 0.35,
      missingStarch:
        (mode === 'iodometric_kio3' || mode === 'winkler_do') &&
        addedMl >= effectiveEndpoint - 3.5 &&
        addedMl < effectiveEndpoint &&
        !starchAdded,
      parallaxOffset: parallaxLevel * 0.05,
    });
  }, [addedMl, effectiveEndpoint, mode, starchAdded, parallaxLevel, onSetInteractions]);

  const flaskAppearance = useMemo(() => {
    const v = addedMl;
    if (mode === 'kmno4_fe2' || mode === 'kmno4_oxalate') {
      if (v >= effectiveEndpoint) {
        return {
          color: '#ec4899',
          label: isSi ? 'ස්ථිර ලා රෝස අන්ත ලක්ෂ්‍යය!' : 'Permanent Faint Pink Endpoint!',
        };
      }
      return { color: '#e2e8f0', label: isSi ? 'අවර්ණ (Mn²⁺ සෑදේ)' : 'Colourless (Mn²⁺ formed)' };
    }
    if (mode === 'iodometric_kio3' || mode === 'winkler_do') {
      if (v >= effectiveEndpoint) {
        return {
          color: '#e2e8f0',
          label: isSi ? 'අවර්ණ අන්ත ලක්ෂ්‍යය (I₂ අවසන්)' : 'Colourless Endpoint (I₂ consumed)',
        };
      }
      if (starchAdded && v >= effectiveEndpoint - 3) {
        return {
          color: '#1e3a8a',
          label: isSi ? 'තද නිල්-කළු පිෂ්ඨ-I₃⁻ සංකීර්ණය' : 'Blue-Black Starch–I₃⁻ Complex',
        };
      }
      if (v >= effectiveEndpoint - 3.5) {
        return {
          color: '#fef08a',
          label: isSi ? 'ලා පිදුරු කහ (දැන් පිෂ්ඨය දමන්න!)' : 'Pale Straw Yellow (Add starch now!)',
        };
      }
      return {
        color: '#92400e',
        label: isSi ? 'තද රතු-දුඹුරු ට්‍රයිඅයඩයිඩ් (I₃⁻)' : 'Dark Red-Brown Triiodide (I₃⁻)',
      };
    }
    if (mode === 'double_indicator') {
      if (v < effectiveV1) {
        return {
          color: '#ec4899',
          label: isSi ? 'ෆීනෝල්ෆ්තැලීන් රෝස (CO₃²⁻ → HCO₃⁻)' : 'Phenolphthalein Pink (CO₃²⁻ → HCO₃⁻)',
        };
      }
      if (v < effectiveEndpoint) {
        return {
          color: '#fbbf24',
          label: isSi ? 'මෙතිල් ඔරේන්ජ් කහ (HCO₃⁻ → H₂CO₃)' : 'Switch to Methyl Orange: Yellow (HCO₃⁻ → H₂CO₃)',
        };
      }
      return {
        color: '#f97316',
        label: isSi ? 'මෙතිල් ඔරේන්ජ් පීච්-රතු අන්ත ලක්ෂ්‍යය V₂!' : 'Methyl Orange Peach-Red Endpoint V₂!',
      };
    }
    if (mode === 'ksp_caoh2' || mode === 'vinegar_acid') {
      if (v >= effectiveEndpoint) {
        return {
          color: '#ec4899',
          label: isSi ? 'ස්ථිර ලා රෝස අන්ත ලක්ෂ්‍යය!' : 'Permanent Pale Pink Endpoint!',
        };
      }
      return {
        color: '#e2e8f0',
        label: isSi ? 'අවර්ණ ද්‍රාවණය + ෆීනෝල්ෆ්තැලීන්' : 'Colourless Solution + Phenolphthalein',
      };
    }
    if (v >= effectiveEndpoint) {
      return {
        color: '#f8fafc',
        label: isSi ? 'නිල්-කළු පැහැය ඉවත් වූ අන්ත ලක්ෂ්‍යය!' : 'Blue-Black Discharged → Colourless Endpoint!',
      };
    }
    return {
      color: '#1e40af',
      label: isSi ? 'නිල්-කළු පිෂ්ඨ අන්ත ලක්ෂ්‍යයට ආසන්නයි' : 'Blue-Black Starch Endpoint Approach',
    };
  }, [addedMl, effectiveEndpoint, mode, starchAdded, effectiveV1, isSi]);

  const observedVol = useMemo(
    () => Number(Math.max(0, addedMl + parallaxLevel * 0.05).toFixed(2)),
    [addedMl, parallaxLevel],
  );

  const derivedMetric = useMemo(() => {
    if (addedMl <= 0) return 0;
    const v = Math.max(0.05, observedVol);
    if (mode === 'iodometric_kio3') return safeEval('6 * 0.02 * 25 / V', { V: v }, 3);
    if (mode === 'kmno4_fe2') return safeEval('(5 * 0.02 * V) / 25', { V: v }, 4);
    if (mode === 'kmno4_oxalate') return safeEval('(2 * 0.05 * 25) / (5 * V)', { V: v }, 4);
    if (mode === 'double_indicator') {
      return addedMl <= effectiveV1 + 0.5
        ? safeEval('(0.1 * V) / 25', { V: v }, 4)
        : safeEval('(0.1 * V) / (2 * 25)', { V: v }, 4);
    }
    if (mode === 'ksp_caoh2') {
      const s = (0.05 * v) / (2 * 25);
      const val = 4 * Math.pow(s, 3) * 1e5;
      return Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
    }
    if (mode === 'kd_partition') return safeEval('(0.5 * V) / 10', { V: v }, 3);
    if (mode === 'vinegar_acid') return safeEval('((0.2 * V / 25) * 10 * 60.05) / 10', { V: v }, 2);
    return safeEval('(V * 0.8)', { V: v }, 2);
  }, [addedMl, observedVol, mode, effectiveV1]);

  const addVol = (dv: number) => {
    dropActiveRef.current = true;
    setDropProgress(0.05);
    setAddedMl((v) => Number(Math.min(40, v + dv).toFixed(2)));
    onSetInteraction?.('interacted', true);
  };

  const updateBuretteFromPointer = (clientY: number) => {
    const pt = getSvgCoords(svgRef.current, 0, clientY, 540, 212);
    const ml = clamp((pt.y - 18) / 2.1, 0, 40);
    setAddedMl(Number(ml.toFixed(2)));
    onSetInteraction?.('interacted', true);
  };

  const handleCapture = () => {
    if (addedMl <= 0) return;
    const v = observedVol;
    onSetInteraction?.('interacted', true);
    if (mode === 'ksp_caoh2') {
      const condLabel =
        kspCond === 'CommonIon'
          ? isSi
            ? 'පොදු අයන'
            : 'CommonIon'
          : kspCond === '60C'
            ? '60°C'
            : '25°C';
      onCaptureRow({ trial: `${condLabel} #${trialNo}`, vFinal: v, ksp: derivedMetric });
    } else if (mode === 'vinegar_acid') {
      onCaptureRow({ trial: isSi ? `වාරය ${trialNo}` : `Trial ${trialNo}`, vFinal: v, pct: derivedMetric });
    } else if (mode === 'winkler_do') {
      onCaptureRow({ trial: isSi ? `නියැදිය ${trialNo}` : `Sample ${trialNo}`, vFinal: v, doPpm: derivedMetric });
    } else if (mode === 'kd_partition') {
      onCaptureRow({
        trial:
          partitionLayer === 'organic'
            ? isSi
              ? 'බියුටන්-1-ඕල් ස්තරය'
              : 'Butan-1-ol layer'
            : isSi
              ? 'ජලීය ස්තරය'
              : 'Aqueous layer',
        vFinal: v,
        conc: derivedMetric,
      });
    } else if (mode === 'double_indicator') {
      onCaptureRow({
        trial:
          addedMl <= effectiveV1 + 0.5
            ? isSi
              ? 'V₁ ෆීනෝල්ෆ්තැලීන්'
              : 'V1 Phenolphthalein'
            : isSi
              ? 'V₂ මෙතිල් ඔරේන්ජ්'
              : 'V2 Methyl Orange',
        vFinal: v,
        conc: derivedMetric,
      });
    } else {
      onCaptureRow({ trial: isSi ? `වාරය ${trialNo}` : `Trial ${trialNo}`, vFinal: v, conc: derivedMetric });
    }
    setTrialNo((n) => n + 1);
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'ksp_caoh2') {
      return [
        {
          id: 'ksp25',
          label: '25 °C Pure Ca(OH)₂ (11.2 cm³)',
          labelSi: '25 °C පිරිසිදු Ca(OH)₂',
          active: kspCond === '25C',
          onSelect: () => {
            setKspCond('25C');
            setAddedMl(0);
          },
        },
        {
          id: 'ksp60',
          label: '60 °C Hot Ca(OH)₂ (7.8 cm³)',
          labelSi: '60 °C උණු Ca(OH)₂',
          active: kspCond === '60C',
          onSelect: () => {
            setKspCond('60C');
            setAddedMl(0);
          },
        },
        {
          id: 'ksp_ci',
          label: '0.05 M CaCl₂ Common Ion (2.1 cm³)',
          labelSi: 'පොදු අයන ආචරණය (CaCl₂)',
          active: kspCond === 'CommonIon',
          onSelect: () => {
            setKspCond('CommonIon');
            setAddedMl(0);
          },
        },
      ];
    }
    if (mode === 'kd_partition') {
      return [
        {
          id: 'kd_org',
          label: 'Organic Top Layer (16.5 cm³)',
          labelSi: 'කාබනික ඉහළ ස්තරය (16.5 cm³)',
          active: partitionLayer === 'organic',
          onSelect: () => {
            setPartitionLayer('organic');
            setAddedMl(0);
          },
        },
        {
          id: 'kd_aq',
          label: 'Aqueous Bottom Layer (10.0 cm³)',
          labelSi: 'ජලීය පහළ ස්තරය (10.0 cm³)',
          active: partitionLayer === 'aqueous',
          onSelect: () => {
            setPartitionLayer('aqueous');
            setAddedMl(0);
          },
        },
      ];
    }
    return [
      {
        id: 'std',
        label: `Standard Analyte (EP ${baseEndpointMl.toFixed(1)} cm³)`,
        labelSi: `සම්මත නියැදිය (${baseEndpointMl.toFixed(1)} cm³)`,
        active: Math.abs(sampleScale - 1.0) < 0.05,
        onSelect: () => {
          setSampleScale(1.0);
          setAddedMl(0);
        },
      },
      {
        id: 'dilute',
        label: `Dilute Sample 0.6× (EP ${(baseEndpointMl * 0.6).toFixed(1)} cm³)`,
        labelSi: `තනුක නියැදිය 0.6×`,
        active: Math.abs(sampleScale - 0.6) < 0.05,
        onSelect: () => {
          setSampleScale(0.6);
          setAddedMl(0);
        },
      },
      {
        id: 'conc',
        label: `Concentrated 1.35× (EP ${(baseEndpointMl * 1.35).toFixed(1)} cm³)`,
        labelSi: `සාන්ද්‍ර නියැදිය 1.35×`,
        active: Math.abs(sampleScale - 1.35) < 0.05,
        onSelect: () => {
          setSampleScale(1.35);
          setAddedMl(0);
        },
      },
    ];
  }, [mode, kspCond, partitionLayer, baseEndpointMl, sampleScale]);

  const buretteStart = mode === 'kd_partition' ? 210 : 148;
  const flaskCx = buretteStart + 10;

  return (
    <div className="space-y-4">
      <LabViewportTabs
        preset="titration_bench"
        accentColor={Number.parseInt(flaskAppearance.color.slice(1), 16) || 0x38bdf8}
        liquidLevel={Math.max(0.08, 1 - addedMl / 40)}
        caption3d={`V = ${addedMl.toFixed(2)} cm³ · ${flaskAppearance.label}`}
      >
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={
            mode === 'kd_partition'
              ? isSi
                ? 'වෙන්කිරීමේ පුනීලය හා බියුරෙට්ටු පීඨිකාව'
                : 'Separating Funnel & Volumetric Burette'
              : isSi
                ? `පරිමාමිතික බියුරෙට්ටු පීඨිකාව · ${analyteLabelSi}`
                : `Volumetric Burette Bench · ${analyteLabel}`
          }
          hint={isSi ? 'බියුරෙට්ටු මට්ටම ඇදගන්න / කරාමය ක්ලික් කරන්න' : 'Drag burette meniscus or click stopcock'}
          readout={`V = ${addedMl.toFixed(2)} cm³ · ${flaskAppearance.label}`}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
        />

        <svg
          ref={svgRef}
          viewBox="0 0 540 212"
          fill="currentColor"
          className="h-auto w-full select-none touch-none"
          onPointerMove={(e) => {
            if (draggingBuretteRef.current) updateBuretteFromPointer(e.clientY);
          }}
          onPointerUp={() => {
            draggingBuretteRef.current = false;
          }}
          onPointerCancel={() => {
            draggingBuretteRef.current = false;
          }}
        >
          <defs>
            <linearGradient id="titrGlassTube" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#1e293b" stopOpacity="0.65" />
              <stop offset="35%" stopColor="#94a3b8" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.7" />
            </linearGradient>
            <clipPath id="loupeClip">
              <rect x="292" y="20" width="228" height="170" rx="10" />
            </clipPath>
          </defs>

          {mode === 'kd_partition' && (
            <g className="cursor-pointer" onClick={() => setFunnelShaken((s) => !s)}>
              <path d="M 48 48 Q 82 22 116 48 L 88 122 L 76 122 Z" fill="url(#titrGlassTube)" stroke="#cbd5e1" strokeWidth="1.8" />
              <path d="M 54 52 Q 82 40 110 52 L 99 82 L 65 82 Z" fill={funnelShaken ? '#f59e0b' : '#fbbf24'} fillOpacity={partitionLayer === 'organic' ? '0.68' : '0.35'} />
              <polygon points="65,82 99,82 88,120 76,120" fill="#38bdf8" fillOpacity={partitionLayer === 'aqueous' ? '0.68' : '0.35'} />
              <line x1="65" y1="82" x2="99" y2="82" stroke="#f8fafc" strokeWidth="1.4" />
              <rect x="79" y="122" width="6" height="44" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.2" />
              <rect x="72" y="126" width="20" height="6" rx="2" fill="#f59e0b" />
              <text x="82" y="182" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
                {isSi ? 'වෙන්කිරීමේ පුනීලය' : 'Separating Funnel'}
              </text>
              <text x="82" y="196" textAnchor="middle" fill="#fcd34d" fontSize="9" fontFamily="monospace">
                {partitionLayer === 'organic' ? (isSi ? 'කාබනික ස්තරය' : 'Organic Layer') : isSi ? 'ජලීය ස්තරය' : 'Aqueous Layer'}
              </text>
            </g>
          )}

          {/* Draggable Burette Body */}
          <g
            className="cursor-ns-resize"
            onPointerDown={(e) => {
              e.preventDefault();
              draggingBuretteRef.current = true;
              updateBuretteFromPointer(e.clientY);
            }}
          >
            <rect x={buretteStart} y="14" width="20" height="104" fill="url(#titrGlassTube)" stroke="#cbd5e1" strokeWidth="1.5" />
            {[0, 10, 20, 30, 40].map((mark) => (
              <line key={mark} x1={buretteStart} y1={18 + mark * 2.1} x2={buretteStart + 6} y2={18 + mark * 2.1} stroke="#cbd5e1" strokeOpacity="0.55" strokeWidth="1" />
            ))}
            <rect
              x={buretteStart + 2}
              y={18 + smoothMl * 2.1}
              width="16"
              height={Math.max(5, 96 - smoothMl * 2.1)}
              fill={mode.startsWith('kmno4') ? '#a855f7' : '#38bdf8'}
              fillOpacity="0.7"
            />
            <line
              x1={buretteStart - 4}
              y1={18 + smoothMl * 2.1}
              x2={buretteStart + 24}
              y2={18 + smoothMl * 2.1}
              stroke="#34d399"
              strokeWidth="1.8"
            />
          </g>

          {/* Clickable Stopcock adds 0.20 cm³ drop */}
          <g className="cursor-pointer" onClick={() => addVol(0.2)}>
            <rect x={buretteStart - 4} y="118" width="28" height="7" rx="2" fill="#f59e0b" />
          </g>

          {dropProgress > 0 && (
            <circle
              cx={flaskCx}
              cy={126 + dropProgress * 44}
              r="3.2"
              fill={mode.startsWith('kmno4') ? '#d946ef' : '#7dd3fc'}
            />
          )}

          <polygon
            points={`${flaskCx - 13},138 ${flaskCx + 13},138 ${flaskCx + 38},196 ${flaskCx - 38},196`}
            fill={flaskAppearance.color}
            fillOpacity="0.58"
            stroke="#cbd5e1"
            strokeWidth="2"
          />
          {ripplePhase > 0.02 && (
            <ellipse
              cx={flaskCx}
              cy="176"
              rx={8 + (1 - ripplePhase) * 24}
              ry={3 + (1 - ripplePhase) * 6}
              fill="none"
              stroke={addedMl >= effectiveEndpoint ? '#ec4899' : '#38bdf8'}
              strokeOpacity={ripplePhase}
              strokeWidth="2"
            />
          )}

          <rect x="292" y="20" width="228" height="170" rx="10" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <g clipPath="url(#loupeClip)">
            <text x="306" y="42" fill="#7dd3fc" fontSize="10" fontFamily="monospace">
              {isSi ? 'මෙනිස්කසය විශාලනය' : 'MENISCUS ZOOM LOUPE'}
            </text>
            {[-1, 0, 1, 2].map((off) => {
              const mark = Math.max(0, Math.floor(smoothMl) + off);
              const my = 84 + (mark - smoothMl) * 24;
              if (my < 48 || my > 124) return null;
              return (
                <g key={off}>
                  <line x1="316" y1={my} x2="378" y2={my} stroke="#94a3b8" strokeWidth="1.2" />
                  <text x="388" y={my + 3} fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                    {mark.toFixed(1)}
                  </text>
                </g>
              );
            })}
            <path d="M 320 79 Q 348 89 376 79" fill="none" stroke="#34d399" strokeWidth="2.5" />
            <text x="306" y="148" fill="#ffffff" fontSize="12" fontWeight="bold" fontFamily="monospace">
              {isSi ? 'පාඨාංකය' : 'Reading'} = {addedMl.toFixed(2)} cm³
            </text>
            <text x="306" y="170" fill="#34d399" fontSize="10.5" fontFamily="monospace">
              {isSi ? 'ගණනය කළ අගය' : 'Calc Value'} = {derivedMetric}
            </text>
          </g>
        </svg>
      </div>
      </LabViewportTabs>

      <LabExampleBar examples={examples} />

      <LabSlider
        label={isSi ? 'බියුරෙට්ටු පරිමාව (කෙලින්ම ඇද සීරුමාරු කරන්න)' : 'Burette Volume Delivered (Continuous Control)'}
        valueText={`${addedMl.toFixed(2)} cm³`}
        min={0}
        max={40}
        step={0.05}
        value={addedMl}
        onChange={(v) => {
          setAddedMl(Number(v.toFixed(2)));
          onSetInteraction?.('interacted', true);
        }}
      />

      <ScaleLoupe
        kind="burette_meniscus"
        value={addedMl}
        unit="cm³"
        leastCount={0.05}
        stepUnit={0.05}
        onNudgeStep={(delta) => {
          setAddedMl((v) => clamp(Number((v + delta).toFixed(2)), 0, 40));
          onSetInteraction?.('interacted', true);
        }}
        parallaxLevel={parallaxLevel}
        onParallaxChange={setParallaxLevel}
        enableReadingCheck
        onReadingVerified={() => onSetInteraction?.('interacted', true)}
        verifyLabel={isSi ? 'බියුරෙට්ටු පාඨාංකය (cm³):' : 'Verify burette reading (cm³):'}
      />

      <div className="flex flex-wrap items-center gap-2">
        {mode === 'kd_partition' && (
          <>
            <LabButton variant="amber" onClick={() => setFunnelShaken((s) => !s)}>
              {funnelShaken
                ? isSi
                  ? 'සමතුලිතයි (ස්තරය ලබා ගන්නා ලදී)'
                  : 'Equilibrated (Tap Layer Drawn)'
                : isSi
                  ? 'වෙන්කිරීමේ පුනීලය සොලවන්න'
                  : 'Shake Separating Funnel'}
            </LabButton>
            <LabChip
              selected={partitionLayer === 'organic'}
              onClick={() => {
                setPartitionLayer('organic');
                setAddedMl(0);
              }}
            >
              {isSi ? 'කාබනික ස්තරය (10 cm³)' : 'Organic Layer (10 cm³)'}
            </LabChip>
            <LabChip
              selected={partitionLayer === 'aqueous'}
              onClick={() => {
                setPartitionLayer('aqueous');
                setAddedMl(0);
              }}
            >
              {isSi ? 'ජලීය ස්තරය (10 cm³)' : 'Aqueous Layer (10 cm³)'}
            </LabChip>
          </>
        )}
        <LabButton onClick={() => addVol(1.0)} className="font-mono">
          <Droplet className="h-3.5 w-3.5 text-sky-400" /> +1.00 cm³
        </LabButton>
        <LabButton onClick={() => addVol(0.2)} className="font-mono">
          +0.20 cm³
        </LabButton>
        <LabButton variant="emerald" onClick={() => addVol(0.05)} className="font-mono">
          {isSi ? '+0.05 cm³ (බිංදු 1)' : '+0.05 cm³ (1 Drop)'}
        </LabButton>
        {(mode === 'iodometric_kio3' || mode === 'winkler_do') && (
          <LabChip selected={starchAdded} onClick={() => setStarchAdded((s) => !s)}>
            {starchAdded
              ? isSi
                ? 'පිෂ්ඨ දර්ශකය එක් කළා'
                : 'Starch Added'
              : isSi
                ? 'පිෂ්ඨ දර්ශකය එක් කරන්න'
                : 'Add Starch Indicator'}
          </LabChip>
        )}
        <LabButton variant="primary" disabled={addedMl <= 0} onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        <LabButton
          onClick={() => {
            setAddedMl(0);
            setStarchAdded(false);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {isSi ? 'නැවත පුරවන්න' : 'Refill'}
        </LabButton>
      </div>
    </div>
  );
};
