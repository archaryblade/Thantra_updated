import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Plus, RotateCcw } from 'lucide-react';
import type { SimEngineProps } from '../physics/types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { useLabRaf } from '../useLabRaf.ts';
import {
  LabButton,
  LabCanvasHeader,
  LabChip,
  LabExampleBar,
  LabSlider,
  type LabExamplePreset,
} from '../LabControls.tsx';

const NEUT_PAIRS = [
  { label: 'HCl + NaOH', labelSi: 'HCl + NaOH (ප්‍රබල)', dT: 6.84, dH: -57.3 },
  { label: 'HNO₃ + KOH', labelSi: 'HNO₃ + KOH (ප්‍රබල)', dT: 6.82, dH: -57.1 },
  { label: 'CH₃COOH + NaOH', labelSi: 'CH₃COOH + NaOH (දුබල අම්ල)', dT: 6.60, dH: -55.2 },
  { label: 'HCl + NH₄OH', labelSi: 'HCl + NH₄OH (දුබල භෂ්ම)', dT: 6.18, dH: -51.8 },
];

const HESS_STEPS = [
  { label: 'Path I: ΔH₁ (Dissolve NaOH)', labelSi: 'මාර්ග I: ΔH₁ (NaOH දියකිරීම)', dT: 10.6, dH: -44.5 },
  { label: 'Path I: ΔH₂ (Neutralize NaOH(aq)+HCl)', labelSi: 'මාර්ග I: ΔH₂ (උදාසීනීකරණය)', dT: 6.84, dH: -57.3 },
  { label: 'Path II: ΔH₃+ΔH₄ (Direct NaOH(s)+HCl)', labelSi: 'මාර්ග II: ΔH₃+ΔH₄ (සෘජු)', dT: 12.1, dH: -101.5 },
];

export const ThermochemistryEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'neutralization');

  const [pairIdx, setPairIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [molarity, setMolarity] = useState(1.0);
  const [heatCapCorr, setHeatCapCorr] = useState(true);
  const [mixed, setMixed] = useState(false);
  const [mixProgress, setMixProgress] = useState(0);
  const [running, setRunning] = useState(true);
  const [stirPhase, setStirPhase] = useState(0);

  const runningRef = useRef(running);
  runningRef.current = running;
  const mixedRef = useRef(mixed);
  mixedRef.current = mixed;

  useEffect(() => {
    setPairIdx(0);
    setStepIdx(0);
    setMixed(false);
    setMixProgress(0);
    setMolarity(1.0);
    setHeatCapCorr(true);
    setRunning(true);
  }, [practical.id, resetSignal]);

  useLabRaf(running, (dt) => {
    setStirPhase((s) => s + dt * 6);
    if (mixedRef.current) {
      setMixProgress((p) => Math.min(1, p + dt * 0.55));
    }
  });

  const curNeut = NEUT_PAIRS[pairIdx] || NEUT_PAIRS[0];
  const curHess = HESS_STEPS[stepIdx] || HESS_STEPS[0];

  const effDT = useMemo(() => {
    const base = (mode === 'neutralization' ? curNeut.dT : curHess.dT) * molarity;
    return mixed ? Number((heatCapCorr ? base : base * 0.94).toFixed(2)) : 0;
  }, [mode, curNeut.dT, curHess.dT, molarity, mixed, heatCapCorr]);

  const effDH = useMemo(() => {
    const base = mode === 'neutralization' ? curNeut.dH : curHess.dH;
    return mixed ? Number((heatCapCorr ? base : base * 0.94).toFixed(1)) : 0;
  }, [mode, curNeut.dH, curHess.dH, mixed, heatCapCorr]);

  const liveDT = Number((effDT * Math.min(1, mixProgress * 1.4)).toFixed(2));
  const mercuryY = Math.max(40, 128 - liveDT * 4.5);
  const stirY = Math.sin(stirPhase) * (mixed ? 7 : 1.5);

  const handleCapture = () => {
    if (!mixed) return;
    if (mode === 'neutralization') {
      onCaptureRow({
        pair: isSi ? curNeut.labelSi : curNeut.label,
        dT: effDT,
        dH: effDH,
      });
    } else {
      onCaptureRow({
        step: isSi ? curHess.labelSi : curHess.label,
        dT: effDT,
        dH: effDH,
      });
    }
  };

  const examples: LabExamplePreset[] = useMemo(
    () => [
      {
        id: 'm05',
        label: '0.5 mol dm⁻³ Reactants',
        labelSi: '0.5 mol dm⁻³ ප්‍රතික්‍රියක',
        active: Math.abs(molarity - 0.5) < 0.05,
        onSelect: () => {
          setMolarity(0.5);
          setMixed(true);
          setMixProgress(0.05);
        },
      },
      {
        id: 'm10',
        label: '1.0 mol dm⁻³ Standard',
        labelSi: '1.0 mol dm⁻³ සම්මත',
        active: Math.abs(molarity - 1.0) < 0.05,
        onSelect: () => {
          setMolarity(1.0);
          setMixed(true);
          setMixProgress(0.05);
        },
      },
      {
        id: 'm15',
        label: '1.5 mol dm⁻³ Concentrated',
        labelSi: '1.5 mol dm⁻³ සාන්ද්‍ර',
        active: Math.abs(molarity - 1.5) < 0.05,
        onSelect: () => {
          setMolarity(1.5);
          setMixed(true);
          setMixProgress(0.05);
        },
      },
    ],
    [molarity],
  );

  const curvePoints = useMemo(() => {
    if (!mixed || mixProgress <= 0.02) return '262,134 322,134';
    const peakY = Math.max(42, 134 - effDT * 4.5);
    const coolEndY = Math.max(52, 134 - effDT * 3.8);
    if (mixProgress < 0.35) {
      const k = mixProgress / 0.35;
      return `262,134 322,134 ${322 + k * 14},${134 + (peakY - 134) * k}`;
    }
    const k = (mixProgress - 0.35) / 0.65;
    return `262,134 322,134 336,${peakY.toFixed(1)} ${(336 + k * 144).toFixed(1)},${(peakY + (coolEndY - peakY) * k).toFixed(1)}`;
  }, [mixed, mixProgress, effDT]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? 'පොලිස්ටයිරින් කෝප්ප කැලරිමීටරය' : 'Polystyrene Cup Calorimeter'}
          readout={
            mixed
              ? `T = ${(28 + liveDT).toFixed(2)} °C (ΔT = +${effDT.toFixed(2)} °C) · ΔH = ${effDH} kJ mol⁻¹`
              : isSi
                ? 'ආරම්භක T₀ = 28.00 °C — මිශ්‍ර කිරීමට සූදානම්'
                : 'Initial T₀ = 28.00 °C — Ready to mix'
          }
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
        />

        <svg viewBox="0 0 540 195" fill="currentColor" className="h-auto w-full select-none">
          <polygon points="94,58 214,58 198,172 110,172" fill="#1e293b" fillOpacity="0.4" stroke="#475569" strokeWidth="1.5" />
          <polygon points="104,64 204,64 190,166 118,166" fill="#e2e8f0" fillOpacity="0.16" stroke="#cbd5e1" strokeWidth="2" />
          <polygon
            points="111,102 197,102 188,163 120,163"
            fill={mixed ? '#f97316' : '#0284c7'}
            fillOpacity={mixed ? 0.5 : 0.4}
          />
          <line x1="128" y1={42 + stirY} x2="128" y2={145 + stirY} stroke="#cbd5e1" strokeWidth="2.2" />
          <ellipse cx="128" cy={145 + stirY} rx="12" ry="3" fill="none" stroke="#cbd5e1" strokeWidth="1.8" />

          <rect x="154" y="24" width="10" height="118" rx="5" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
          <rect x="157" y={mercuryY} width="4" height={138 - mercuryY} fill="#ef4444" />
          <circle cx="159" cy="140" r="8" fill="#ef4444" />

          <rect x="242" y="24" width="268" height="148" rx="6" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          <line x1="262" y1="134" x2="492" y2="134" stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
          <polyline points={curvePoints} fill="none" stroke="#34d399" strokeWidth="2.6" />
          {mixed && mixProgress > 0.35 && (
            <line
              x1="322"
              y1="134"
              x2="336"
              y2={Math.max(42, 134 - effDT * 4.5)}
              stroke="#fbbf24"
              strokeDasharray="3 2"
              strokeWidth="1.4"
            />
          )}
          <text x="376" y="42" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="monospace">
            {isSi ? 'කාල-උෂ්ණත්ව සිසිලන ප්‍රස්තාරය' : 'Time–Temperature Cooling Extrapolation'}
          </text>
          <text x="376" y="158" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="monospace">
            {isSi ? 'කාලය (min) →' : 'Time (min) →'}{' '}
            {mixed ? `ΔT = +${effDT.toFixed(2)} °C` : isSi ? 'ආරම්භක T₀ = 28.0 °C' : 'Baseline T₀ = 28.0 °C'}
          </text>
        </svg>
      </div>

      <LabExampleBar examples={examples} />

      <div className="flex flex-wrap gap-2">
        {(mode === 'neutralization' ? NEUT_PAIRS : HESS_STEPS).map((item, idx) => (
          <LabChip
            key={item.label}
            selected={(mode === 'neutralization' ? pairIdx : stepIdx) === idx}
            onClick={() => {
              if (mode === 'neutralization') setPairIdx(idx);
              else setStepIdx(idx);
              setMixed(false);
              setMixProgress(0);
            }}
          >
            {isSi ? item.labelSi : item.label}
          </LabChip>
        ))}
      </div>

      <LabSlider
        label={isSi ? 'ප්‍රතික්‍රියක සාන්ද්‍රණය' : 'Reactant Molarity'}
        valueText={`${molarity.toFixed(1)} mol dm⁻³`}
        min={0.5}
        max={2.0}
        step={0.5}
        value={molarity}
        onChange={(v) => {
          onSetInteraction?.('interacted', true);
          setMolarity(v);
          setMixed(false);
          setMixProgress(0);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <LabButton
          variant="emerald"
          onClick={() => {
            onSetInteraction?.('interacted', true);
            setMixed(true);
            setMixProgress(0.05);
          }}
        >
          <Flame className="h-3.5 w-3.5" />
          {isSi ? 'ප්‍රතික්‍රියක මිශ්‍ර කර කලතන්න' : 'Mix Reactants & Stir'}
        </LabButton>
        <LabChip selected={heatCapCorr} onClick={() => setHeatCapCorr((v) => !v)}>
          {isSi
            ? `කැලරිමීටර තාප ධාරිතා ශෝධනය: ${heatCapCorr ? 'සක්‍රීය' : 'අක්‍රීය'}`
            : `Heat Capacity Correction: ${heatCapCorr ? 'ON' : 'OFF'}`}
        </LabChip>
        <LabButton variant="primary" disabled={!mixed} onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        <LabButton
          onClick={() => {
            setMixed(false);
            setMixProgress(0);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t('common.reset')}
        </LabButton>
      </div>
    </div>
  );
};
