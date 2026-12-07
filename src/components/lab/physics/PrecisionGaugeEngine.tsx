import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, Plus, RotateCcw } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { ScaleLoupe, type ScaleLoupeKind } from '../ScaleLoupe.tsx';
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

export const PrecisionGaugeEngine: React.FC<SimEngineProps> = ({
  practical,
  activeStep,
  onCaptureRow,
  onSetInteraction,
  onSetInteractions,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'vernier');
  const maxMm = Number(practical.simParams.maxMm || 60);
  const defaultVal = Number(practical.simParams.defaultValMm || 21.4);

  const [trueValMm, setTrueValMm] = useState<number>(defaultVal);
  const [smoothValMm, setSmoothValMm] = useState<number>(defaultVal);
  const [zeroErrorMm, setZeroErrorMm] = useState<number>(0);
  const [zeChecked, setZeChecked] = useState<boolean>(false);
  const [microAxis, setMicroAxis] = useState<'Horizontal' | 'Vertical'>('Horizontal');
  const [microStage, setMicroStage] = useState<'x' | 'y' | 'z'>('x');
  const [spheroA, setSpheroA] = useState<number>(40);
  const [trialNo, setTrialNo] = useState<number>(1);
  const [firstPinMm, setFirstPinMm] = useState<number>(24.12);
  const [blockIndexMm, setBlockIndexMm] = useState<number>(1.52);
  const [isDragging, setIsDragging] = useState(false);
  const [specimenKind, setSpecimenKind] = useState<'cylinder' | 'tube' | 'wire' | 'slide' | 'sphere' | 'watch_glass'>('tube');
  const [blindScale, setBlindScale] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragActiveRef = useRef(false);

  useEffect(() => {
    const def = Number(practical.simParams.defaultValMm || 21.4);
    setTrueValMm(def);
    setSmoothValMm(def);
    setZeroErrorMm(0);
    setZeChecked(false);
    setTrialNo(1);
    setMicroAxis('Horizontal');
    setMicroStage('x');
    setSpheroA(40);
    setFirstPinMm(24.12);
    setBlockIndexMm(1.52);
    setSpecimenKind(mode === 'micrometer' ? 'wire' : mode === 'spherometer' ? 'watch_glass' : 'tube');
    setBlindScale(false);
  }, [practical.id, practical.simParams.defaultValMm, resetSignal, mode]);

  useEffect(() => {
    onSetInteractions?.({
      zeroErrorPresent: zeroErrorMm !== 0,
      zeChecked,
    });
  }, [zeroErrorMm, zeChecked, onSetInteractions]);

  const isSettling = Math.abs(trueValMm - smoothValMm) > 0.005;
  useLabRaf(isSettling, () => {
    setSmoothValMm((cur) => {
      const diff = trueValMm - cur;
      if (Math.abs(diff) < 0.005) return trueValMm;
      return cur + diff * 0.28;
    });
  });

  const observedMm = useMemo(() => {
    if (mode === 'refractive_microscope') {
      const baseX = Number(practical.simParams.xMm || 12.14);
      const baseZ = Number(practical.simParams.zMm || 37.14);
      const thickness = baseZ - baseX;
      const appDepth = thickness / blockIndexMm;
      const y = Number((baseZ - appDepth).toFixed(2));
      return microStage === 'x' ? baseX : microStage === 'y' ? y : baseZ;
    }
    return Math.max(0, Number((trueValMm + zeroErrorMm).toFixed(2)));
  }, [mode, trueValMm, zeroErrorMm, microStage, practical.simParams, blockIndexMm]);

  const readout = useMemo(() => {
    if (mode === 'vernier') {
      const msr = Math.floor(observedMm);
      const vsr = Math.round((observedMm - msr) * 10);
      const corrected = Number((observedMm - zeroErrorMm).toFixed(2));
      return { msr, sub: vsr, raw: Number(observedMm.toFixed(1)), corrected };
    }
    if (mode === 'micrometer') {
      const halfStep = Math.floor(observedMm * 2) / 2;
      const csr = Math.round((observedMm - halfStep) / 0.01);
      const corrected = Number((observedMm - zeroErrorMm).toFixed(2));
      return { msr: halfStep, sub: csr, raw: Number(observedMm.toFixed(2)), corrected };
    }
    if (mode === 'spherometer') {
      const msr = Math.floor(observedMm);
      const csr = Math.round((observedMm - msr) * 100);
      const corrected = Number((observedMm - zeroErrorMm).toFixed(2));
      const R = corrected > 0 ? Number(((spheroA * spheroA) / (6 * corrected) + corrected / 2).toFixed(1)) : 0;
      return { msr, sub: csr, raw: Number(observedMm.toFixed(2)), corrected, R };
    }
    const msr = Math.floor(observedMm * 2) / 2;
    const vsr = Math.round((observedMm - msr) / 0.01);
    return { msr, sub: vsr, raw: Number(observedMm.toFixed(2)), corrected: Number(observedMm.toFixed(2)) };
  }, [mode, observedMm, zeroErrorMm, spheroA]);

  const stepHl = practical.steps[activeStep]?.highlightControl || '';

  const updateFromSvgPointer = (clientX: number, clientY: number) => {
    const pt = getSvgCoords(svgRef.current, clientX, clientY, 600, 190);
    onSetInteraction?.('interacted', true);
    if (mode === 'vernier') {
      const val = clamp(((pt.x - 54) / 265) * maxMm, 0, maxMm);
      setTrueValMm(Number(val.toFixed(1)));
    } else if (mode === 'micrometer') {
      const val = clamp(((pt.x - 200) / 80) * maxMm, 0, maxMm);
      setTrueValMm(Number(val.toFixed(2)));
    } else if (mode === 'spherometer') {
      const val = clamp((54 - pt.y) / 0.7, 0, maxMm);
      setTrueValMm(Number(val.toFixed(2)));
    } else if (mode === 'microscope') {
      const delta = microAxis === 'Horizontal' ? pt.x - 190 : pt.y - 76;
      const val = clamp(25 + delta / 8, 0, maxMm);
      setTrueValMm(Number(val.toFixed(2)));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<Element>) => {
    if (mode === 'refractive_microscope') return;
    e.preventDefault();
    e.stopPropagation();
    dragActiveRef.current = true;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    updateFromSvgPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<Element>) => {
    if (!dragActiveRef.current) return;
    updateFromSvgPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<Element>) => {
    if (!dragActiveRef.current) return;
    dragActiveRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCapture = () => {
    onSetInteraction?.('interacted', true);
    if (mode === 'vernier') {
      onCaptureRow({ trial: `${trialNo}`, msr: readout.msr, vsr: readout.sub, reading: readout.corrected });
      setTrialNo((n) => n + 1);
    } else if (mode === 'micrometer') {
      onCaptureRow({ trial: `${isSi ? 'ස්ථානය' : 'Pos'} ${trialNo}`, msr: readout.msr, csr: readout.sub, reading: readout.corrected });
      setTrialNo((n) => n + 1);
    } else if (mode === 'spherometer') {
      onCaptureRow({ trial: `${isSi ? 'වක්‍රය' : 'Curve'} ${trialNo}`, h: readout.corrected, a: spheroA, R: readout.R ?? 0 });
      setTrialNo((n) => n + 1);
    } else if (mode === 'microscope') {
      const diff = Number(Math.abs(readout.raw - firstPinMm).toFixed(2));
      onCaptureRow({
        axis: isSi ? (microAxis === 'Horizontal' ? 'තිරස්' : 'සිරස්') : microAxis,
        x1: firstPinMm,
        x2: readout.raw,
        diff,
      });
    } else {
      const stageLabel =
        microStage === 'x'
          ? isSi ? 'x (තීන්ත ලකුණ)' : 'x (Ink mark)'
          : microStage === 'y'
            ? isSi ? 'y (දෘශ්‍ය ලකුණ)' : 'y (Apparent mark)'
            : isSi ? 'z (ලයිකොපෝඩියම් ඉහළ)' : 'z (Lycopodium top)';
      onCaptureRow({ stage: stageLabel, y: readout.raw });
    }
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'vernier') {
      return [
        {
          id: 'pvc',
          label: 'PVC Pipe (21.4 mm)',
          labelSi: 'PVC නළය (21.4 mm)',
          active: Math.abs(trueValMm - 21.4) < 0.05 && zeroErrorMm === 0,
          onSelect: () => {
            setTrueValMm(21.4);
            setZeroErrorMm(0);
            setSpecimenKind('tube');
          },
        },
        {
          id: 'beaker',
          label: 'Boiling Tube (16.8 mm, +0.2 ZE)',
          labelSi: 'නළය (16.8 mm, +0.2 ZE)',
          active: Math.abs(trueValMm - 16.8) < 0.05 && zeroErrorMm === 0.2,
          onSelect: () => {
            setTrueValMm(16.8);
            setZeroErrorMm(0.2);
            setSpecimenKind('tube');
          },
        },
        {
          id: 'cylinder',
          label: 'Brass Cylinder (34.6 mm, -0.2 ZE)',
          labelSi: 'පිත්තල සිලින්ඩරය (34.6 mm)',
          active: Math.abs(trueValMm - 34.6) < 0.05 && zeroErrorMm === -0.2,
          onSelect: () => {
            setTrueValMm(34.6);
            setZeroErrorMm(-0.2);
            setSpecimenKind('cylinder');
          },
        },
      ];
    }
    if (mode === 'micrometer') {
      return [
        {
          id: 'copper',
          label: 'Copper Wire (0.91 mm)',
          labelSi: 'තඹ කම්බිය (0.91 mm)',
          active: Math.abs(trueValMm - 0.91) < 0.01 && zeroErrorMm === 0,
          onSelect: () => {
            setTrueValMm(0.91);
            setZeroErrorMm(0);
            setSpecimenKind('wire');
          },
        },
        {
          id: 'slide',
          label: 'Glass Slide (1.24 mm, +0.03 ZE)',
          labelSi: 'වීදුරු කැබැල්ල (1.24 mm)',
          active: Math.abs(trueValMm - 1.24) < 0.01 && zeroErrorMm === 0.03,
          onSelect: () => {
            setTrueValMm(1.24);
            setZeroErrorMm(0.03);
            setSpecimenKind('slide');
          },
        },
        {
          id: 'bearing',
          label: 'Steel Bearing (6.35 mm)',
          labelSi: 'වානේ බෝලය (6.35 mm)',
          active: Math.abs(trueValMm - 6.35) < 0.01,
          onSelect: () => {
            setTrueValMm(6.35);
            setZeroErrorMm(0);
            setSpecimenKind('sphere');
          },
        },
      ];
    }
    if (mode === 'spherometer') {
      return [
        {
          id: 'shallow',
          label: 'Watch Glass (h = 2.40 mm)',
          labelSi: 'ඔරලෝසු වීදුරුව (h = 2.40 mm)',
          active: Math.abs(trueValMm - 2.4) < 0.02,
          onSelect: () => {
            setTrueValMm(2.4);
            setSpheroA(40);
          },
        },
        {
          id: 'steep',
          label: 'Concave Mirror (h = 5.15 mm)',
          labelSi: 'අවතල දර්පණය (h = 5.15 mm)',
          active: Math.abs(trueValMm - 5.15) < 0.02,
          onSelect: () => {
            setTrueValMm(5.15);
            setSpheroA(40);
          },
        },
      ];
    }
    if (mode === 'microscope') {
      return [
        {
          id: 'cap1',
          label: 'Capillary Bore (0.85 mm)',
          labelSi: 'කේශික කුහරය (0.85 mm)',
          active: Math.abs(Math.abs(trueValMm - firstPinMm) - 0.85) < 0.02,
          onSelect: () => {
            setFirstPinMm(24.12);
            setTrueValMm(24.97);
          },
        },
        {
          id: 'cap2',
          label: 'Wide Bore (1.42 mm)',
          labelSi: 'පළල් කුහරය (1.42 mm)',
          active: Math.abs(Math.abs(trueValMm - firstPinMm) - 1.42) < 0.02,
          onSelect: () => {
            setFirstPinMm(24.12);
            setTrueValMm(25.54);
          },
        },
      ];
    }
    return [
      {
        id: 'crown',
        label: 'Crown Glass (n = 1.52)',
        labelSi: 'ක්‍රවුන් වීදුරු (n = 1.52)',
        active: Math.abs(blockIndexMm - 1.52) < 0.01,
        onSelect: () => setBlockIndexMm(1.52),
      },
      {
        id: 'flint',
        label: 'Flint Glass (n = 1.65)',
        labelSi: 'ෆ්ලින්ට් වීදුරු (n = 1.65)',
        active: Math.abs(blockIndexMm - 1.65) < 0.01,
        onSelect: () => setBlockIndexMm(1.65),
      },
      {
        id: 'perspex',
        label: 'Perspex Block (n = 1.49)',
        labelSi: 'පර්ස්පෙක්ස් (n = 1.49)',
        active: Math.abs(blockIndexMm - 1.49) < 0.01,
        onSelect: () => setBlockIndexMm(1.49),
      },
    ];
  }, [mode, trueValMm, zeroErrorMm, firstPinMm, blockIndexMm]);

  const visualObserved = Math.max(0, smoothValMm + zeroErrorMm);
  const vernierShiftPx = Math.min(265, (visualObserved / maxMm) * 265);
  const micrometerShiftPx = Math.min(115, (visualObserved / maxMm) * 115);

  const canvasTitle =
    mode === 'vernier'
      ? isSi
        ? 'වර්නියර් කැලිපරය · LC = 0.1 mm'
        : 'Vernier Callipers · LC = 0.1 mm'
      : mode === 'micrometer'
        ? isSi
          ? 'මයික්‍රොමීටර ඉස්කුරුප්පු ආමානය · LC = 0.01 mm'
          : 'Micrometer Screw Gauge · LC = 0.01 mm'
        : mode === 'spherometer'
          ? isSi
            ? `ගෝලමානය · a = ${spheroA} mm · LC = 0.01 mm`
            : `Spherometer · a = ${spheroA} mm · LC = 0.01 mm`
          : mode === 'microscope'
            ? isSi
              ? `චල අන්වීක්ෂය · ${microAxis === 'Horizontal' ? 'තිරස්' : 'සිරස්'} අක්ෂය · LC = 0.01 mm`
              : `Travelling Microscope · ${microAxis} Axis · LC = 0.01 mm`
            : isSi
              ? 'චල අන්වීක්ෂය · දෘශ්‍ය ගැඹුර ක්‍රමය'
              : 'Travelling Microscope · Apparent Depth Method';

  const readoutText = `${readout.corrected.toFixed(mode === 'vernier' ? 1 : 2)} mm${
    zeroErrorMm !== 0
      ? ` (${isSi ? 'මූලික' : 'Raw'} ${readout.raw.toFixed(mode === 'vernier' ? 1 : 2)} · ${isSi ? 'ශූ.දෝ.' : 'ZE'} ${zeroErrorMm > 0 ? `+${zeroErrorMm}` : zeroErrorMm})`
      : ''
  }`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={canvasTitle}
          hint={
            mode === 'refractive_microscope'
              ? isSi
                ? 'නාභිගත මට්ටම් ක්ලික් කරන්න'
                : 'Click focus levels'
              : isSi
                ? 'මානය කෙලින්ම ඇදගන්න'
                : 'Drag gauge directly'
          }
          readout={readoutText}
        />

        {mode === 'vernier' && (
          <svg
            ref={svgRef}
            viewBox="0 0 600 190"
            className="h-auto w-full select-none touch-none"
            fill="currentColor"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {/* Studio Wall & Oak Workbench Surface */}
            <rect x="0" y="0" width="600" height="154" fill="#0b1220" />
            <rect x="0" y="154" width="600" height="36" fill="#78350f" fillOpacity="0.65" />
            <line x1="0" y1="154" x2="600" y2="154" stroke="#d97706" strokeWidth="2" />

            <rect x="34" y="54" width="335" height="36" rx="3" fill="#334155" stroke="#64748b" />
            <polygon points="34,54 34,148 54,132 54,90" fill="#475569" stroke="#94a3b8" />
            <polygon points="34,54 34,26 48,38 48,54" fill="#475569" stroke="#94a3b8" />

            {visualObserved > 0.5 && (
              specimenKind === 'cylinder' ? (
                <g>
                  <rect
                    x="54"
                    y="98"
                    width={Math.max(4, vernierShiftPx)}
                    height="32"
                    rx="3"
                    fill="#b45309"
                    fillOpacity="0.82"
                    stroke="#fbbf24"
                  />
                  <line x1="54" y1="106" x2={54 + Math.max(4, vernierShiftPx)} y2="106" stroke="#fde68a" strokeOpacity="0.35" strokeWidth="2" />
                </g>
              ) : (
                <g>
                  <rect
                    x="54"
                    y="98"
                    width={Math.max(4, vernierShiftPx)}
                    height="32"
                    rx="3"
                    fill="#0284c7"
                    fillOpacity="0.52"
                    stroke="#38bdf8"
                  />
                  {vernierShiftPx > 14 && (
                    <rect
                      x="60"
                      y="102"
                      width={Math.max(2, vernierShiftPx - 12)}
                      height="24"
                      rx="2"
                      fill="#0b1220"
                      stroke="#7dd3fc"
                      strokeOpacity="0.45"
                    />
                  )}
                </g>
              )
            )}

            {Array.from({ length: 61 }).map((_, mm) => {
              const tx = 54 + (mm / maxMm) * 265;
              const isTen = mm % 10 === 0;
              const isFive = mm % 5 === 0;
              return (
                <g key={mm}>
                  <line
                    x1={tx}
                    y1={90}
                    x2={tx}
                    y2={90 - (isTen ? 14 : isFive ? 10 : 6)}
                    stroke="#e2e8f0"
                    strokeWidth={isTen ? 1.4 : 0.8}
                  />
                  {isTen && (
                    <text x={tx} y={71} textAnchor="middle" fill="#e2e8f0" className="font-mono text-[9px] tabular-nums">
                      {mm / 10}
                    </text>
                  )}
                </g>
              );
            })}

            <g
              transform={`translate(${vernierShiftPx}, 0)`}
              className="cursor-ew-resize"
              onPointerDown={handlePointerDown}
            >
              <polygon points="54,90 54,148 72,132 72,90" fill="#1e293b" stroke={isDragging ? '#34d399' : '#38bdf8'} strokeWidth="1.5" />
              <rect x="54" y="88" width="96" height="26" rx="2" fill="#0f172a" stroke={isDragging ? '#34d399' : '#38bdf8'} strokeWidth="1.4" />
              <text x="128" y="103" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="monospace">
                ‹ ›
              </text>
              {Array.from({ length: 11 }).map((_, v) => {
                const actualVx = 54 + v * ((9 / 10 / maxMm) * 265);
                const aligned = v === readout.sub;
                return (
                  <g key={v}>
                    <line
                      x1={actualVx}
                      y1={88}
                      x2={actualVx}
                      y2={aligned ? 105 : 98}
                      stroke={aligned ? '#34d399' : '#bae6fd'}
                      strokeWidth={aligned ? 1.8 : 0.9}
                    />
                    {(v === 0 || v === 5 || v === 10 || aligned) && (
                      <text
                        x={actualVx}
                        y={112}
                        textAnchor="middle"
                        fill={aligned ? '#34d399' : '#7dd3fc'}
                        className="font-mono text-[8px] font-bold tabular-nums"
                      >
                        {v}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            <text x="200" y="175" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
              {isSi ? 'වර්නියර් හනුව තිරස්ව ඇදගන්න' : 'Drag sliding Vernier jaw horizontally'}
            </text>

            <g transform="translate(390, 18)">
              <rect width="194" height="150" rx="8" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
              <text x="14" y="22" fill="#7dd3fc" className="font-mono text-[10px] font-semibold">
                {isSi ? 'පරිමාණ විශාලකය' : 'OPTICAL LOUPE'}
              </text>
              <text x="14" y="48" fill="#cbd5e1" className="font-mono text-[11px] tabular-nums">
                MSR = {readout.msr} mm
              </text>
              <text x="14" y="70" fill="#34d399" className="font-mono text-[11px] tabular-nums">
                VSR = {readout.sub} × 0.1 = {(readout.sub * 0.1).toFixed(1)} mm
              </text>
              <line x1="14" y1="84" x2="180" y2="84" stroke="#334155" />
              <text x="14" y="106" fill="#ffffff" className="font-mono text-xs font-bold tabular-nums">
                {isSi ? 'මූලික' : 'Raw'} = {readout.raw.toFixed(1)} mm
              </text>
              <text x="14" y="128" fill="#fcd34d" className="font-mono text-[10px]">
                {isSi ? `සමපාත ලකුණ: V${readout.sub}` : `Coinciding mark: V${readout.sub}`}
              </text>
            </g>
          </svg>
        )}

        {(mode === 'micrometer' || mode === 'spherometer') && (
          <svg
            ref={svgRef}
            viewBox="0 0 600 190"
            className="h-auto w-full select-none touch-none"
            fill="currentColor"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {/* Studio Wall & Oak Workbench Surface */}
            <rect x="0" y="0" width="600" height="154" fill="#0b1220" />
            <rect x="0" y="154" width="600" height="36" fill="#78350f" fillOpacity="0.65" />
            <line x1="0" y1="154" x2="600" y2="154" stroke="#d97706" strokeWidth="2" />

            {mode === 'micrometer' ? (
              <>
                <path
                  d="M 48 86 C 48 156, 188 156, 188 86 L 168 86 C 168 134, 68 134, 68 86 Z"
                  fill="#334155"
                  stroke="#94a3b8"
                />
                <rect x="58" y="71" width="22" height="18" fill="#64748b" stroke="#cbd5e1" />
                {specimenKind === 'sphere' ? (
                  <circle
                    cx={80 + Math.max(4, micrometerShiftPx * 0.32)}
                    cy="80"
                    r={Math.max(4, Math.min(18, micrometerShiftPx * 0.32))}
                    fill="#94a3b8"
                    stroke="#e2e8f0"
                    strokeWidth="1.5"
                  />
                ) : specimenKind === 'wire' ? (
                  <rect
                    x="80"
                    y="75"
                    width={Math.max(3, micrometerShiftPx * 0.65)}
                    height="10"
                    rx="3"
                    fill="#d97706"
                    stroke="#fbbf24"
                  />
                ) : (
                  <rect
                    x="80"
                    y="68"
                    width={Math.max(4, micrometerShiftPx * 0.65)}
                    height="24"
                    fill="#0284c7"
                    fillOpacity="0.58"
                    stroke="#7dd3fc"
                  />
                )}
                <rect x={80 + micrometerShiftPx * 0.65} y="74" width={190 - micrometerShiftPx * 0.65} height="12" fill="#94a3b8" />
                <rect x="188" y="61" width="120" height="38" rx="2" fill="#1e293b" stroke="#64748b" />
                <line x1="194" y1="80" x2="308" y2="80" stroke="#38bdf8" strokeWidth="1.3" />
                {Array.from({ length: 21 }).map((_, i) => {
                  const sx = 198 + i * 5;
                  return (
                    <g key={i}>
                      <line x1={sx} y1="80" x2={sx} y2={i % 5 === 0 ? 68 : 73} stroke="#e2e8f0" strokeWidth="1" />
                      <line x1={sx + 2.5} y1="80" x2={sx + 2.5} y2="88" stroke="#94a3b8" strokeWidth="0.8" />
                    </g>
                  );
                })}
                <g
                  transform={`translate(${Math.min(100, micrometerShiftPx * 0.7)}, 0)`}
                  className="cursor-ew-resize"
                  onPointerDown={handlePointerDown}
                >
                  <rect x="200" y="49" width="84" height="62" rx="4" fill="#0f172a" stroke={isDragging ? '#34d399' : '#38bdf8'} strokeWidth="1.5" />
                  <text x="262" y="83" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="monospace">
                    ‹ ›
                  </text>
                  {[-2, -1, 0, 1, 2].map((off) => {
                    const div = (readout.sub + off + 50) % 50;
                    const dy = 80 - off * 11;
                    const isCenter = off === 0;
                    return (
                      <g key={off}>
                        <line x1="200" y1={dy} x2="218" y2={dy} stroke={isCenter ? '#34d399' : '#94a3b8'} strokeWidth={isCenter ? 2 : 1} />
                        <text
                          x="226"
                          y={dy + 3}
                          fill={isCenter ? '#34d399' : '#cbd5e1'}
                          className="font-mono text-[9px] font-bold tabular-nums"
                        >
                          {div}
                        </text>
                      </g>
                    );
                  })}
                </g>
                <text x="190" y="172" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                  {isSi ? 'තිම්බලය තිරස්ව කරකවා ඇදගන්න' : 'Drag rotating thimble horizontally'}
                </text>
              </>
            ) : (
              <>
                <path d="M 55 140 Q 185 108 315 140" fill="none" stroke="#38bdf8" strokeWidth="4" />
                <line x1="90" y1="90" x2="90" y2="130" stroke="#cbd5e1" strokeWidth="4" />
                <line x1="280" y1="90" x2="280" y2="130" stroke="#cbd5e1" strokeWidth="4" />
                <rect x="78" y="82" width="214" height="10" rx="3" fill="#475569" stroke="#94a3b8" />
                <rect x="176" y="25" width="18" height="62" fill="#1e293b" stroke="#64748b" />
                <line x1="185" y1={28} x2="185" y2={122 - smoothValMm * 1.8} stroke="#f59e0b" strokeWidth="3.5" />
                <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                  <ellipse cx="185" cy={54 - smoothValMm * 0.7} rx="48" ry="13" fill="#0f172a" stroke={isDragging ? '#34d399' : '#38bdf8'} strokeWidth="1.6" />
                  <text x="185" y={58 - smoothValMm * 0.7} textAnchor="middle" fill="#34d399" className="font-mono text-[10px] font-bold tabular-nums">
                    ↕ CSR = {readout.sub}
                  </text>
                </g>
                <text x="185" y="164" textAnchor="middle" fill="#cbd5e1" className="font-mono text-[10px] tabular-nums">
                  R = a²/(6h) + h/2 = {readout.R} mm
                </text>
              </>
            )}

            <g transform="translate(365, 20)">
              <rect width="215" height="148" rx="8" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.3" />
              <text x="14" y="24" fill="#7dd3fc" className="font-mono text-[10px] font-semibold">
                {isSi ? 'වෘත්තාකාර පරිමාණය' : 'MICROMETER / PITCH LOUPE'}
              </text>
              <text x="14" y="50" fill="#cbd5e1" className="font-mono text-[11px] tabular-nums">
                MSR = {readout.msr.toFixed(1)} mm
              </text>
              <text x="14" y="72" fill="#34d399" className="font-mono text-[11px] tabular-nums">
                CSR = {readout.sub} × 0.01 = {(readout.sub * 0.01).toFixed(2)} mm
              </text>
              <text x="14" y="98" fill="#ffffff" className="font-mono text-xs font-bold tabular-nums">
                {isSi ? 'පාඨාංකය' : 'Reading'} = {readout.corrected.toFixed(2)} mm
              </text>
              {mode === 'spherometer' && (
                <text x="14" y="124" fill="#fcd34d" className="font-mono text-[11px] tabular-nums">
                  {isSi ? 'වක්‍රතා අරය R' : 'Radius R'} = {readout.R} mm
                </text>
              )}
            </g>
          </svg>
        )}

        {(mode === 'microscope' || mode === 'refractive_microscope') && (
          <svg
            ref={svgRef}
            viewBox="0 0 600 190"
            className="h-auto w-full select-none touch-none"
            fill="currentColor"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            {/* Studio Wall & Oak Workbench Surface */}
            <rect x="0" y="0" width="600" height="154" fill="#0b1220" />
            <rect x="0" y="154" width="600" height="36" fill="#78350f" fillOpacity="0.65" />
            <line x1="0" y1="154" x2="600" y2="154" stroke="#d97706" strokeWidth="2" />

            <rect x="40" y="138" width="300" height="14" rx="2" fill="#475569" stroke="#94a3b8" />
            {mode === 'refractive_microscope' ? (
              <>
                <rect x="135" y="110" width="110" height="28" fill="#0284c7" fillOpacity="0.35" stroke="#38bdf8" />
                <text x="190" y="128" textAnchor="middle" fill="#bae6fd" className="font-mono text-[9px] tabular-nums">
                  {isSi ? `වීදුරු කුට්ටිය (n ≈ ${blockIndexMm.toFixed(2)})` : `Glass Block (n ≈ ${blockIndexMm.toFixed(2)})`}
                </text>
                <line
                  x1="190"
                  y1="30"
                  x2="190"
                  y2={microStage === 'x' ? 138 : microStage === 'y' ? 122 : 110}
                  stroke="#f59e0b"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
                {(
                  [
                    ['z', 110, isSi ? 'z ඉහළ පෘෂ්ඨය' : 'z Top'],
                    ['y', 124, isSi ? 'y දෘශ්‍ය ලකුණ' : 'y App'],
                    ['x', 138, isSi ? 'x තීන්ත ලකුණ' : 'x Mark'],
                  ] as const
                ).map(([st, cy, lbl]) => (
                  <g key={st} className="cursor-pointer" onClick={() => setMicroStage(st)}>
                    <circle cx="190" cy={cy} r={microStage === st ? 5.5 : 4} fill={microStage === st ? '#34d399' : '#64748b'} stroke="#e2e8f0" strokeWidth="1" />
                    <text x="255" y={cy + 3} fill={microStage === st ? '#34d399' : '#94a3b8'} fontSize="8.5" fontFamily="monospace">
                      {lbl}
                    </text>
                  </g>
                ))}
              </>
            ) : (
              <>
                <g
                  className={microAxis === 'Horizontal' ? 'cursor-ew-resize' : 'cursor-ns-resize'}
                  onPointerDown={handlePointerDown}
                >
                  <circle cx="190" cy="76" r="44" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
                  <circle cx="190" cy="76" r="14" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
                  {(() => {
                    const offsetPx = Math.max(-28, Math.min(28, (smoothValMm - 25) * 8));
                    const cx = microAxis === 'Horizontal' ? 190 + offsetPx : 190;
                    const cy = microAxis === 'Vertical' ? 76 + offsetPx : 76;
                    return (
                      <g>
                        <line x1={cx - 28} y1={cy} x2={cx + 28} y2={cy} stroke="#34d399" strokeWidth="1.4" />
                        <line x1={cx} y1={cy - 28} x2={cx} y2={cy + 28} stroke="#34d399" strokeWidth="1.4" />
                        <circle cx={cx} cy={cy} r="5" fill="#34d399" fillOpacity="0.25" stroke="#34d399" />
                      </g>
                    );
                  })()}
                </g>
                <text x="190" y="172" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                  {isSi
                    ? `උපනෙත තුළ හරස් රේඛා ඇදගන්න (${microAxis === 'Horizontal' ? 'තිරස්' : 'සිරස්'})`
                    : `Drag crosshair inside eyepiece (${microAxis})`}
                </text>
              </>
            )}

            <g transform="translate(365, 20)">
              <rect width="215" height="148" rx="8" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.3" />
              <text x="14" y="24" fill="#7dd3fc" className="font-mono text-[10px] font-semibold">
                {isSi ? 'අන්වීක්ෂ වර්නියරය' : 'MICROSCOPE VERNIER'}
              </text>
              <text x="14" y="52" fill="#cbd5e1" className="font-mono text-[11px] tabular-nums">
                MSR = {readout.msr.toFixed(1)} mm
              </text>
              <text x="14" y="74" fill="#34d399" className="font-mono text-[11px] tabular-nums">
                VSR = {readout.sub} × 0.01 = {(readout.sub * 0.01).toFixed(2)} mm
              </text>
              <text x="14" y="104" fill="#ffffff" className="font-mono text-sm font-bold tabular-nums">
                y = {readout.raw.toFixed(2)} mm
              </text>
              {mode === 'microscope' && (
                <text x="14" y="128" fill="#fcd34d" className="font-mono text-[10px] tabular-nums">
                  {isSi ? `පළමු දාරය: ${firstPinMm.toFixed(2)} mm` : `Edge 1 set: ${firstPinMm.toFixed(2)} mm`}
                </text>
              )}
            </g>
          </svg>
        )}
      </div>

      <LabExampleBar examples={examples} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mode === 'refractive_microscope' ? (
          <div className="glass-subtle col-span-full flex flex-wrap gap-2 rounded-xl p-3">
            {(
              [
                ['x', isSi ? 'අදියර x: තීන්ත ලකුණ (කුට්ටිය නැතිව)' : 'Stage x: Ink Mark (No Block)'],
                ['y', isSi ? 'අදියර y: දෘශ්‍ය ලකුණ (කුට්ටිය හරහා)' : 'Stage y: Apparent Mark (Thru Block)'],
                ['z', isSi ? 'අදියර z: ලයිකොපෝඩියම් ඉහළ පෘෂ්ඨය' : 'Stage z: Lycopodium Top Surface'],
              ] as const
            ).map(([k, lbl]) => (
              <LabChip key={k} selected={microStage === k} onClick={() => setMicroStage(k)}>
                {lbl}
              </LabChip>
            ))}
          </div>
        ) : (
          <LabSlider
            label={isSi ? 'මිනුම් ස්ථානය / පරතරය' : 'Adjust Instrument Position'}
            valueText={`${trueValMm.toFixed(mode === 'vernier' ? 1 : 2)} mm`}
            min={0}
            max={maxMm}
            step={mode === 'vernier' ? 0.1 : 0.01}
            value={trueValMm}
            onChange={(v) => {
              setTrueValMm(v);
              onSetInteraction?.('interacted', true);
            }}
            highlighted={stepHl.includes('jaw') || stepHl.includes('thimble') || stepHl.includes('crosshair')}
          />
        )}

        {(mode === 'vernier' || mode === 'micrometer' || mode === 'spherometer') && (
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-100">
              <span>{isSi ? 'ශූන්‍ය දෝෂය (Zero Error)' : 'Zero Error Injection'}</span>
              <span className="font-mono font-semibold text-[var(--accent-hover)] tabular-nums">
                {zeroErrorMm > 0 ? `+${zeroErrorMm}` : zeroErrorMm} mm
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(mode === 'vernier' ? [-0.2, 0, 0.2] : [-0.03, 0, 0.03]).map((ze) => (
                <LabChip
                  key={ze}
                  selected={zeroErrorMm === ze}
                  onClick={() => {
                    setZeroErrorMm(ze);
                    setZeChecked(false);
                    onSetInteraction?.('interacted', true);
                  }}
                  className="font-mono tabular-nums"
                >
                  {ze > 0 ? `+${ze}` : ze === 0 ? '0.00' : ze} mm
                </LabChip>
              ))}
              {zeroErrorMm !== 0 ? (
                <LabButton
                  size="xs"
                  variant={zeChecked ? 'emerald' : 'amber'}
                  onClick={() => setZeChecked(true)}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {zeChecked
                    ? isSi ? 'ශූන්‍ය දෝෂය නිවැරදි කළා' : 'ZE Subtracted'
                    : isSi ? 'ශූන්‍ය දෝෂය සටහන් කරන්න' : 'Verify Zero Error'}
                </LabButton>
              ) : (
                <LabButton size="xs" variant="secondary" disabled>
                  <CheckCircle2 className="h-3 w-3" />
                  {isSi ? 'ශූන්‍ය දෝෂයක් නැත' : 'No Zero Error'}
                </LabButton>
              )}
            </div>
          </div>
        )}

        {mode === 'spherometer' && (
          <LabSlider
            label={isSi ? 'පාද අතර දුර (a)' : 'Leg Pitch (a)'}
            valueText={`${spheroA} mm`}
            min={30}
            max={50}
            step={1}
            value={spheroA}
            onChange={(v) => {
              setSpheroA(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}

        {mode === 'microscope' && (
          <div className="glass-subtle flex flex-wrap items-center gap-2 rounded-xl p-3">
            <LabButton onClick={() => setMicroAxis((a) => (a === 'Horizontal' ? 'Vertical' : 'Horizontal'))}>
              <Eye className="h-3.5 w-3.5" />
              {isSi ? `අක්ෂය: ${microAxis === 'Horizontal' ? 'තිරස්' : 'සිරස්'}` : `Axis: ${microAxis}`}
            </LabButton>
            <LabButton variant="amber" onClick={() => setFirstPinMm(readout.raw)}>
              {isSi
                ? `දාරය 1 සුරකින්න (${firstPinMm.toFixed(2)} mm)`
                : `Lock Edge 1 (${firstPinMm.toFixed(2)} mm)`}
            </LabButton>
          </div>
        )}
      </div>

      {/* Reusable High-Contrast Scale Loupe with Optional Blind Scale-Reading Practice */}
      <div className="space-y-2">
        <div className="flex items-center justify-end">
          <LabButton
            size="xs"
            variant={blindScale ? 'amber' : 'secondary'}
            onClick={() => setBlindScale((b) => !b)}
          >
            <Eye className="h-3 w-3" />
            {blindScale
              ? isSi ? 'අභියෝග මාදිලිය: සක්‍රීයයි' : 'Blind Scale Read: ON'
              : isSi ? 'මමම පරිමාණය කියවමි' : 'Practice Reading Without Hint'}
          </LabButton>
        </div>
        <ScaleLoupe
          kind={
            (mode === 'vernier'
              ? 'vernier'
              : mode === 'micrometer'
                ? 'micrometer'
                : mode === 'spherometer'
                  ? 'spherometer'
                  : 'travelling_microscope') as ScaleLoupeKind
          }
          value={readout.raw}
          unit="mm"
          leastCount={mode === 'vernier' ? 0.1 : 0.01}
          zeroError={zeroErrorMm}
          blindReadout={blindScale}
          stepUnit={mode === 'vernier' ? 0.1 : 0.01}
          onNudgeStep={
            mode === 'refractive_microscope'
              ? undefined
              : (delta) => {
                  setTrueValMm((v) => clamp(Number((v + delta).toFixed(mode === 'vernier' ? 1 : 2)), 0, maxMm));
                  onSetInteraction?.('interacted', true);
                }
          }
          enableReadingCheck
          onReadingVerified={() => onSetInteraction?.('interacted', true)}
          verifyLabel={isSi ? 'ඔබ කියවූ මූලික පාඨාංකය (mm):' : 'Check scale reading (mm):'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        <LabButton
          onClick={() => {
            setTrueValMm(defaultVal);
            setZeroErrorMm(0);
            setZeChecked(false);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {t('common.reset')}
        </LabButton>
      </div>
    </div>
  );
};
