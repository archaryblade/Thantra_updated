import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { LabViewportTabs } from '../LabViewportTabs.tsx';
import { solvePrismSnell } from '../../../lib/labSolvers.ts';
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

function pointOnRay(x1: number, y1: number, x2: number, y2: number, t: number): { x: number; y: number } {
  return {
    x: x1 + (x2 - x1) * t,
    y: y1 + (y2 - y1) * t,
  };
}

type OpticsDrag = null | 'inc_ray' | 'crit_ray' | 'obj_pin' | 'search_pin';

export const OpticsRayEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'prism_dev');

  const [incDeg, setIncDeg] = useState(48);
  const [prismPos, setPrismPos] = useState<'T1' | 'T2'>('T1');
  const [specColor, setSpecColor] = useState<'Violet' | 'Sodium D' | 'Red'>('Sodium D');
  const [objUcm, setObjUcm] = useState(25);
  const [eyeShift, setEyeShift] = useState(0);
  const [searchPinCm, setSearchPinCm] = useState(37.5);
  const [nGlassOverride, setNGlassOverride] = useState<number>(Number(practical.simParams.n || 1.52));
  const [focalOverride, setFocalOverride] = useState<number>(Number(practical.simParams.focalCm || 15));
  const [running, setRunning] = useState(true);
  const [phase, setPhase] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragTargetRef = useRef<OpticsDrag>(null);
  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    setIncDeg(48);
    setPrismPos('T1');
    setSpecColor('Sodium D');
    setObjUcm(25);
    setEyeShift(0);
    setSearchPinCm(mode === 'lens_concave' ? 9.4 : 37.5);
    setNGlassOverride(Number(practical.simParams.n || 1.52));
    setFocalOverride(Number(practical.simParams.focalCm || 15));
    setRunning(true);
  }, [practical.id, practical.simParams, mode, resetSignal]);

  useLabRaf(running, (dt) => {
    if (runningRef.current) {
      setPhase((p) => (p + dt * 0.85) % 1);
    }
  });

  const nGlass = nGlassOverride;
  const apexDeg = Number(practical.simParams.apexDeg || 60);
  const focalCm = focalOverride;

  const optics = useMemo(() => {
    if (mode === 'prism_dev' || mode === 'spectrometer_D') {
      const nEff =
        specColor === 'Violet' ? nGlass + 0.02 : specColor === 'Red' ? nGlass - 0.01 : nGlass;
      const snell = solvePrismSnell(incDeg, apexDeg, nEff);
      return { dDeg: snell.devDeg, tir: snell.tir, nEff: Number(nEff.toFixed(3)), minD: snell.minDevDeg };
    }
    if (mode === 'critical_angle') {
      const cDeg = Number(((Math.asin(clamp(1 / nGlass, -0.999, 0.999)) * 180) / Math.PI).toFixed(2));
      const isTir = incDeg >= cDeg;
      return { cDeg, twoC: Number((2 * cDeg).toFixed(2)), isTir };
    }
    if (mode === 'spectrometer_A') {
      const t1 = 120.2;
      const t2 = Number((t1 + 2 * apexDeg).toFixed(1));
      return { t1, t2, twoA: Number((t2 - t1).toFixed(1)), apex: apexDeg };
    }
    const f = mode === 'lens_convex' ? focalCm : -focalCm;
    const uSign = -objUcm;
    const invV = 1 / f + 1 / uSign;
    const vCm = invV !== 0 ? 1 / invV : 999;
    const absV = Number(Math.abs(vCm).toFixed(2));
    return {
      vCm: Number(vCm.toFixed(2)),
      absV,
      invU: Number((1 / objUcm).toFixed(4)),
      invV: Number((1 / vCm).toFixed(4)),
      parallaxErr: Number((searchPinCm - absV).toFixed(1)),
    };
  }, [mode, specColor, nGlass, apexDeg, incDeg, focalCm, objUcm, searchPinCm]);

  const applyDrag = (target: OpticsDrag, clientX: number, clientY: number) => {
    onSetInteraction?.('interacted', true);
    const pt = getSvgCoords(svgRef.current, clientX, clientY, 540, 210);
    if (target === 'inc_ray') {
      const deg = Math.round(clamp(30 + (128 - pt.y) / 1.1, 30, 70));
      setIncDeg(deg);
    } else if (target === 'crit_ray') {
      const angRad = Math.atan2(Math.max(10, 270 - pt.x), Math.max(10, pt.y - 105));
      const deg = Math.round(clamp((angRad * 180) / Math.PI, 30, 70));
      setIncDeg(deg);
    } else if (target === 'obj_pin') {
      const u = Math.round(clamp((270 - pt.x) / 3.8, 18, 50) / 2) * 2;
      setObjUcm(u);
    } else if (target === 'search_pin') {
      const rawDist = mode === 'lens_convex' ? (pt.x - 270) / 3.2 : (270 - pt.x) / 3.2;
      const v = clamp(Math.round(rawDist * 2) / 2, 5, 65);
      setSearchPinCm(v);
    }
  };

  const beginDrag = (target: OpticsDrag, e: React.PointerEvent<Element>) => {
    e.preventDefault();
    e.stopPropagation();
    dragTargetRef.current = target;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    applyDrag(target, e.clientX, e.clientY);
  };

  const moveDrag = (e: React.PointerEvent<Element>) => {
    if (!dragTargetRef.current) return;
    applyDrag(dragTargetRef.current, e.clientX, e.clientY);
  };

  const endDrag = (e: React.PointerEvent<Element>) => {
    if (!dragTargetRef.current) return;
    dragTargetRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCapture = () => {
    if (mode === 'prism_dev') {
      onCaptureRow({ i: incDeg, d: optics.dDeg ?? 39 });
    } else if (mode === 'critical_angle') {
      onCaptureRow({
        trial: isSi ? 'AB මුහුණත' : 'Face AB',
        twoC: optics.twoC ?? 82.3,
        c: optics.cDeg ?? 41.15,
        n: nGlass,
      });
    } else if (mode === 'spectrometer_A') {
      const t1Val = optics.t1 ?? 120.2;
      const t2Val = optics.t2 ?? Number((t1Val + 2 * apexDeg).toFixed(1));
      onCaptureRow({
        position: prismPos === 'T1' ? (isSi ? 'පරාවර්තනය T₁' : 'Reflected T1') : (isSi ? 'පරාවර්තනය T₂' : 'Reflected T2'),
        deg: prismPos === 'T1' ? t1Val : t2Val,
        angleA: Number(((t2Val - t1Val) / 2).toFixed(1)),
      });
    } else if (mode === 'spectrometer_D') {
      const colorLbl = isSi ? (specColor === 'Violet' ? 'දම්' : specColor === 'Red' ? 'රතු' : 'සෝඩියම් D') : specColor;
      onCaptureRow({ color: colorLbl, D: optics.minD ?? 38.9, n: optics.nEff ?? nGlass });
    } else {
      const recordedV = Number(searchPinCm.toFixed(1));
      onCaptureRow({
        u: objUcm,
        v: recordedV,
        invU: optics.invU ?? 0.04,
        invV: Number((1 / Math.max(0.1, recordedV)).toFixed(4)),
      });
    }
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'prism_dev' || mode === 'spectrometer_D' || mode === 'critical_angle') {
      return [
        {
          id: 'crown',
          label: 'Crown Glass (n = 1.52)',
          labelSi: 'ක්‍රවුන් වීදුරු (n = 1.52)',
          active: Math.abs(nGlass - 1.52) < 0.01,
          onSelect: () => setNGlassOverride(1.52),
        },
        {
          id: 'flint',
          label: 'Dense Flint (n = 1.65)',
          labelSi: 'ෆ්ලින්ට් වීදුරු (n = 1.65)',
          active: Math.abs(nGlass - 1.65) < 0.01,
          onSelect: () => setNGlassOverride(1.65),
        },
        {
          id: 'water_p',
          label: 'Water Prism (n = 1.33)',
          labelSi: 'ජල ප්‍රිස්මය (n = 1.33)',
          active: Math.abs(nGlass - 1.33) < 0.01,
          onSelect: () => setNGlassOverride(1.33),
        },
      ];
    }
    if (mode === 'spectrometer_A') {
      const t1Val = optics.t1 ?? 120.2;
      const t2Val = optics.t2 ?? Number((t1Val + 2 * apexDeg).toFixed(1));
      return [
        {
          id: 't1',
          label: `Left Face T₁ (${t1Val}°)`,
          labelSi: `වම් පෘෂ්ඨය T₁ (${t1Val}°)`,
          active: prismPos === 'T1',
          onSelect: () => setPrismPos('T1'),
        },
        {
          id: 't2',
          label: `Right Face T₂ (${t2Val}°)`,
          labelSi: `දකුණු පෘෂ්ඨය T₂ (${t2Val}°)`,
          active: prismPos === 'T2',
          onSelect: () => setPrismPos('T2'),
        },
      ];
    }
    return [
      {
        id: 'f10',
        label: 'Short Focal (f = 10 cm)',
        labelSi: 'කෙටි නාභි දුර (f = 10 cm)',
        active: focalCm === 10,
        onSelect: () => setFocalOverride(10),
      },
      {
        id: 'f15',
        label: 'Standard Lens (f = 15 cm)',
        labelSi: 'සාමාන්‍ය කාචය (f = 15 cm)',
        active: focalCm === 15,
        onSelect: () => setFocalOverride(15),
      },
      {
        id: 'f20',
        label: 'Long Focal (f = 20 cm)',
        labelSi: 'දිගු නාභි දුර (f = 20 cm)',
        active: focalCm === 20,
        onSelect: () => setFocalOverride(20),
      },
    ];
  }, [mode, nGlass, prismPos, focalCm, optics.t1, optics.t2, apexDeg]);

  const rayColor = specColor === 'Violet' ? '#c084fc' : specColor === 'Red' ? '#f87171' : '#facc15';
  const incY1 = clamp(128 - (incDeg - 30) * 1.1, 65, 145);
  const emY2 = optics.tir ? 156 : clamp(98 + ((optics.dDeg ?? 39) - 34) * 1.8, 65, 165);

  const pIn = pointOnRay(82, incY1, 232, 98, phase);
  const pMid = pointOnRay(232, 98, 308, 102, phase);
  const pOut = pointOnRay(308, 102, 445, emY2, phase);

  const critInX = clamp(270 - Math.sin((incDeg * Math.PI) / 180) * 92, 165, 265);
  const critInY = clamp(105 + Math.cos((incDeg * Math.PI) / 180) * 92, 105, 182);
  const critOutX = optics.isTir ? critInX : 395;
  const critOutY = optics.isTir ? clamp(105 - Math.cos((incDeg * Math.PI) / 180) * 92, 24, 105) : 78;
  const pCrit1 = pointOnRay(critInX, critInY, 270, 105, phase);
  const pCrit2 = pointOnRay(270, 105, critOutX, critOutY, phase);

  const readoutText =
    mode === 'prism_dev' || mode === 'spectrometer_D'
      ? `i = ${incDeg}° · d = ${optics.tir ? (isSi ? 'පූ.අ.ප.' : 'TIR') : `${optics.dDeg}°`} · D_min = ${optics.minD}°`
      : mode === 'critical_angle'
        ? `θ = ${incDeg}° · C = ${optics.cDeg}° (2C = ${optics.twoC}°)`
        : mode === 'spectrometer_A'
          ? `T₁ = ${optics.t1}° · T₂ = ${optics.t2}° · 2A = ${optics.twoA}° · A = ${apexDeg.toFixed(1)}°`
          : `u = ${objUcm} cm · ${isSi ? 'අල්පෙනෙති v' : 'pin v'} = ${searchPinCm.toFixed(1)} cm · Δ = ${optics.parallaxErr} cm`;

  const can3d = mode === 'prism_dev' || mode === 'spectrometer_D' || mode === 'spectrometer_A';
  const stageNode = (
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? 'ජ්‍යාමිතික ප්‍රකාශ විද්‍යා හා කිරණ සටහන' : 'Geometrical Optics & Ray Tracer'}
          hint={t('lab.dragHint')}
          readout={readoutText}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
          pauseLabel={t('lab.pauseRays')}
          playLabel={t('lab.resumeRays')}
        />

        <svg
          ref={svgRef}
          viewBox="0 0 540 210"
          fill="currentColor"
          className="h-auto w-full select-none touch-none"
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <defs>
            <linearGradient id="optGlassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.48" />
              <stop offset="45%" stopColor="#0284c7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0369a1" stopOpacity="0.42" />
            </linearGradient>
            <radialGradient id="optTableGrad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#1e293b" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0" />
            </radialGradient>
            <marker id="optArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f59e0b" />
            </marker>
            <marker id="optArrowOut" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={rayColor} />
            </marker>
          </defs>

          <rect x="0" y="0" width="540" height="176" fill="url(#optTableGrad)" className="pointer-events-none" />
          <rect x="0" y="176" width="540" height="34" fill="#1e293b" fillOpacity="0.85" className="pointer-events-none" />
          <line x1="0" y1="176" x2="540" y2="176" stroke="#475569" strokeWidth="1.6" className="pointer-events-none" />

          {(mode === 'prism_dev' || mode === 'spectrometer_D' || mode === 'spectrometer_A') && (
            <>
              <circle cx="270" cy="112" r="82" fill="none" stroke="#334155" strokeDasharray="2 6" strokeWidth="1.2" />
              <polygon points="270,32 192,164 348,164" fill="url(#optGlassGrad)" stroke="#7dd3fc" strokeWidth="2" />
              <line x1="270" y1="36" x2="210" y2="156" stroke="#e0f2fe" strokeOpacity="0.22" strokeWidth="2.5" />
              <text x="270" y="24" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="monospace">
                A = {apexDeg}°
              </text>

              <line x1="202" y1="78" x2="262" y2="118" stroke="#64748b" strokeDasharray="3 3" strokeWidth="1.2" />
              <line x1="278" y1="120" x2="342" y2="82" stroke="#64748b" strokeDasharray="3 3" strokeWidth="1.2" />

              {mode === 'spectrometer_A' ? (
                <>
                  <line x1="78" y1="92" x2="232" y2="92" stroke="#f59e0b" strokeWidth="2.4" markerEnd="url(#optArrow)" />
                  <line
                    x1="232"
                    y1="92"
                    x2={prismPos === 'T1' ? 140 : 395}
                    y2={42}
                    stroke="#34d399"
                    strokeWidth="2.4"
                    markerEnd="url(#optArrowOut)"
                  />
                  <line x1="232" y1="92" x2="308" y2="92" stroke="#64748b" strokeDasharray="3 3" strokeWidth="1.4" />
                  <circle cx={pIn.x} cy={92} r="3.2" fill="#fde047" />
                  <g className="cursor-pointer" onClick={() => setPrismPos('T1')}>
                    <circle cx="140" cy="42" r="11" fill={prismPos === 'T1' ? '#34d399' : '#334155'} fillOpacity="0.45" stroke="#34d399" />
                    <text x="140" y="45" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontFamily="monospace">T₁</text>
                  </g>
                  <g className="cursor-pointer" onClick={() => setPrismPos('T2')}>
                    <circle cx="395" cy="42" r="11" fill={prismPos === 'T2' ? '#34d399' : '#334155'} fillOpacity="0.45" stroke="#34d399" />
                    <text x="395" y="45" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontFamily="monospace">T₂</text>
                  </g>
                  <text x="270" y="188" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                    {prismPos === 'T1'
                      ? isSi
                        ? `T₁ / T₂ ක්ලික් කරන්න · වම් පෘෂ්ඨ පරාවර්තනය: ${optics.t1}°`
                        : `Click T₁ / T₂ · Left Face Reflection: ${optics.t1}°`
                      : isSi
                        ? `T₁ / T₂ ක්ලික් කරන්න · දකුණු පෘෂ්ඨ පරාවර්තනය: ${optics.t2}°`
                        : `Click T₁ / T₂ · Right Face Reflection: ${optics.t2}°`}
                  </text>
                </>
              ) : (
                <>
                  <line x1="82" y1={incY1} x2="232" y2="98" stroke="#f59e0b" strokeWidth="2.4" markerEnd="url(#optArrow)" />
                  <line x1="232" y1="98" x2="308" y2="102" stroke="#fde047" strokeWidth="2.2" />
                  {mode === 'spectrometer_D' && !optics.tir ? (
                    <>
                      <line x1="308" y1="102" x2="445" y2={clamp(emY2 - 14, 58, 172)} stroke="#f87171" strokeWidth="1.8" strokeOpacity={specColor === 'Red' ? 1 : 0.45} />
                      <line x1="308" y1="102" x2="445" y2={emY2} stroke="#facc15" strokeWidth="2.0" strokeOpacity={specColor === 'Sodium D' ? 1 : 0.45} />
                      <line x1="308" y1="102" x2="445" y2={clamp(emY2 + 16, 60, 178)} stroke="#c084fc" strokeWidth="1.8" strokeOpacity={specColor === 'Violet' ? 1 : 0.45} />
                      <text x="454" y={clamp(emY2 - 12, 62, 172)} fill="#fca5a5" fontSize="9" fontFamily="monospace">{isSi ? 'රතු' : 'Red'}</text>
                      <text x="454" y={emY2 + 3} fill="#fde047" fontSize="9" fontFamily="monospace">Na-D</text>
                      <text x="454" y={clamp(emY2 + 18, 66, 180)} fill="#d8b4fe" fontSize="9" fontFamily="monospace">{isSi ? 'දම්' : 'Violet'}</text>
                    </>
                  ) : (
                    <line
                      x1="308"
                      y1="102"
                      x2="445"
                      y2={emY2}
                      stroke={rayColor}
                      strokeWidth="2.4"
                      markerEnd="url(#optArrowOut)"
                    />
                  )}
                  <circle cx={pIn.x} cy={pIn.y} r="3.4" fill="#fde047" />
                  <circle cx={pMid.x} cy={pMid.y} r="3" fill="#fef08a" />
                  <circle cx={pOut.x} cy={pOut.y} r="3.4" fill={rayColor} />

                  <g className="cursor-ns-resize" onPointerDown={(e) => beginDrag('inc_ray', e)}>
                    <circle cx="82" cy={incY1} r="13" fill="#f59e0b" fillOpacity="0.2" stroke="#fbbf24" strokeDasharray="3 2" />
                    <circle cx="82" cy={incY1} r="6" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
                  </g>

                  <text x="108" y={incY1 - 12} fill="#fbbf24" fontSize="9.5" fontFamily="monospace">
                    i = {incDeg}° {isSi ? '(↕)' : '(drag ray ↕)'}
                  </text>
                  <text x="270" y="188" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                    {isSi
                      ? `ප්‍රිස්ම වීදුරු n = ${optics.nEff ?? nGlass} · අවම අපගමනය D_min = ${optics.minD}°`
                      : `Prism Glass n = ${optics.nEff ?? nGlass} · Minimum Deviation D_min = ${optics.minD}°`}
                  </text>
                </>
              )}
            </>
          )}

          {mode === 'critical_angle' && (
            <>
              <rect x="190" y="45" width="160" height="120" rx="4" fill="url(#optGlassGrad)" stroke="#7dd3fc" strokeWidth="2" />
              <rect x="266" y="42" width="8" height="126" fill="#0f172a" stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1.2" />
              <line x1="175" y1="105" x2="365" y2="105" stroke="#64748b" strokeDasharray="4 3" strokeWidth="1.2" />

              <line x1={critInX} y1={critInY} x2="270" y2="105" stroke="#f59e0b" strokeWidth="2.5" markerEnd="url(#optArrow)" />
              <line
                x1="270"
                y1="105"
                x2={critOutX}
                y2={critOutY}
                stroke={optics.isTir ? '#34d399' : '#38bdf8'}
                strokeWidth="2.5"
              />
              <circle cx={pCrit1.x} cy={pCrit1.y} r="3.4" fill="#fde047" />
              <circle cx={pCrit2.x} cy={pCrit2.y} r="3.4" fill={optics.isTir ? '#34d399' : '#38bdf8'} />

              <g className="cursor-grab active:cursor-grabbing" onPointerDown={(e) => beginDrag('crit_ray', e)}>
                <circle cx={critInX} cy={critInY} r="13" fill="#f59e0b" fillOpacity="0.2" stroke="#fbbf24" strokeDasharray="3 2" />
                <circle cx={critInX} cy={critInY} r="6" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
              </g>

              <text x="270" y="30" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="monospace">
                {isSi
                  ? `වායු පටල වීදුරු කෝෂය (C = ${optics.cDeg}°) · ලක්ෂ්‍යය ඇදගන්න`
                  : `Air-Film Parallel Glass Cell (C = ${optics.cDeg}°) · Drag emitter dot`}
              </text>
              <text x="270" y="192" textAnchor="middle" fill={optics.isTir ? '#34d399' : '#cbd5e1'} fontSize="10.5" fontFamily="monospace">
                {optics.isTir
                  ? isSi
                    ? 'වායු පටලයේදී පූර්ණ අභ්‍යන්තර පරාවර්තනය (TIR)!'
                    : 'TOTAL INTERNAL REFLECTION AT AIR FILM (FIELD EXTINGUISHED)'
                  : isSi
                    ? `වායු හිඩැස හරහා කිරණය ගමන් කරයි (> ${optics.cDeg}° කරකවන්න)`
                    : `Ray transmitted across air gap (rotate > ${optics.cDeg}°)`}
              </text>
            </>
          )}

          {(mode === 'lens_convex' || mode === 'lens_concave') && (
            <>
              <rect x="24" y="168" width="492" height="10" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1" />
              {Array.from({ length: 13 }).map((_, idx) => (
                <line key={idx} x1={40 + idx * 38} y1="168" x2={40 + idx * 38} y2="174" stroke="#64748b" strokeWidth="1" />
              ))}
              <line x1="24" y1="108" x2="516" y2="108" stroke="#475569" strokeDasharray="4 3" strokeWidth="1.3" />
              {mode === 'lens_convex' ? (
                <ellipse cx="270" cy="108" rx="9" ry="62" fill="url(#optGlassGrad)" stroke="#7dd3fc" strokeWidth="2" />
              ) : (
                <path d="M 258 46 Q 270 108 258 170 L 282 170 Q 270 108 282 46 Z" fill="url(#optGlassGrad)" stroke="#7dd3fc" strokeWidth="2" />
              )}
              <text x="270" y="34" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="monospace">
                {isSi
                  ? `ප්‍රකාශ කේන්ද්‍රය O (f = ${mode === 'lens_convex' ? `+${focalCm}` : `-${focalCm}`} cm)`
                  : `Optical Centre O (f = ${mode === 'lens_convex' ? `+${focalCm}` : `-${focalCm}`} cm)`}
              </text>

              {(() => {
                const ox = clamp(270 - objUcm * 3.8, 38, 236);
                const ix =
                  mode === 'lens_convex'
                    ? clamp(270 + (optics.absV ?? 30) * 3.2, 295, 495)
                    : clamp(270 - (optics.absV ?? 10) * 3.2, 46, 248);
                const sx =
                  mode === 'lens_convex'
                    ? clamp(270 + searchPinCm * 3.2, 286, 502)
                    : clamp(270 - searchPinCm * 3.2, 40, 254);
                const rawShift = (searchPinCm - (optics.absV ?? 20)) * eyeShift * 0.45;
                const shift = clamp(rawShift, -32, 32);
                const imgY = mode === 'lens_convex' ? 152 : 76;

                const rTop = pointOnRay(ox, 64, 270, 64, phase);
                const rEmerg = pointOnRay(270, 64, ix, imgY, phase);

                return (
                  <g>
                    <line x1={ox} y1="64" x2="270" y2="64" stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="1.4" />
                    <line x1="270" y1="64" x2={ix} y2={imgY} stroke="#34d399" strokeOpacity="0.65" strokeWidth="1.4" />
                    <line x1={ox} y1="64" x2={ix} y2={imgY} stroke="#38bdf8" strokeOpacity="0.45" strokeDasharray="3 3" strokeWidth="1.2" />
                    <circle cx={rTop.x} cy={rTop.y} r="2.8" fill="#fbbf24" />
                    <circle cx={rEmerg.x} cy={rEmerg.y} r="2.8" fill="#34d399" />

                    <g className="cursor-ew-resize" onPointerDown={(e) => beginDrag('obj_pin', e)}>
                      <rect x={ox - 12} y="54" width="24" height="62" fill="transparent" />
                      <line x1={ox} y1="108" x2={ox} y2="64" stroke="#f59e0b" strokeWidth="3" />
                      <circle cx={ox} cy="64" r="5" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.2" />
                      <text x={ox} y="50" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontFamily="monospace">
                        ‹{isSi ? 'වස්තුව' : 'Obj'} {objUcm}cm›
                      </text>
                    </g>

                    <line x1={ix} y1="108" x2={ix} y2={imgY} stroke="#34d399" strokeWidth="2.8" />
                    <circle cx={ix} cy={imgY} r="3.5" fill="#34d399" />

                    <g className="cursor-ew-resize" onPointerDown={(e) => beginDrag('search_pin', e)}>
                      <rect x={clamp(sx + shift, 30, 510) - 14} y={Math.min(108, imgY) - 6} width="28" height={Math.abs(108 - imgY) + 14} fill="transparent" />
                      <line
                        x1={clamp(sx + shift, 30, 510)}
                        y1="108"
                        x2={clamp(sx + shift, 30, 510)}
                        y2={imgY}
                        stroke="#f43f5e"
                        strokeWidth="2.6"
                        strokeDasharray="3 2"
                      />
                      <circle cx={clamp(sx + shift, 30, 510)} cy={imgY} r="5" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1.2" />
                    </g>
                    <text
                      x={clamp(sx + shift, 95, 445)}
                      y="188"
                      textAnchor="middle"
                      fill={Math.abs(optics.parallaxErr ?? 0) < 0.6 ? '#34d399' : '#fda4af'}
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {Math.abs(optics.parallaxErr ?? 0) < 0.6
                        ? isSi
                          ? `අසම්පාතය ශූන්‍යයි! (v = ${optics.absV} cm)`
                          : `NO PARALLAX MATCH! (v = ${optics.absV} cm)`
                        : isSi
                          ? `රතු අල්පෙනෙත්ත ඇදගන්න (Δ = ${optics.parallaxErr} cm)`
                          : `Drag red Search Pin (Δ = ${optics.parallaxErr} cm)`}
                    </text>
                  </g>
                );
              })()}
            </>
          )}
        </svg>
      </div>
  );

  return (
    <div className="space-y-4">
      {can3d ? (
        <LabViewportTabs
          preset="optics_ray"
          accentColor={Number.parseInt(rayColor.slice(1), 16) || 0xfacc15}
          angleDeg={mode === 'spectrometer_A' ? (prismPos === 'T1' ? -30 : 30) : (optics.dDeg ?? 39)}
          caption3d={readoutText}
        >
          {stageNode}
        </LabViewportTabs>
      ) : (
        stageNode
      )}

      <LabExampleBar examples={examples} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(mode === 'prism_dev' || mode === 'critical_angle' || mode === 'spectrometer_D') && (
          <LabSlider
            label={isSi ? 'පතන කෝණය i' : 'Angle of Incidence i'}
            valueText={`${incDeg}°`}
            min={30}
            max={70}
            step={1}
            value={incDeg}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setIncDeg(v);
            }}
          />
        )}

        {mode === 'spectrometer_D' && (
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              {isSi ? 'වර්ණාවලි තරංග ආයාමය' : 'Spectral Wavelength'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['Violet', 'Sodium D', 'Red'] as const).map((c) => (
                <LabChip
                  key={c}
                  selected={specColor === c}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setSpecColor(c);
                  }}
                >
                  {isSi ? (c === 'Violet' ? 'දම්' : c === 'Red' ? 'රතු' : 'සෝඩියම් D') : c}
                </LabChip>
              ))}
            </div>
          </div>
        )}

        {mode === 'spectrometer_A' && (
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              {isSi ? 'දුරේක්ෂ අතේ පිහිටීම' : 'Telescope Arm Position'}
            </div>
            <div className="flex gap-2">
              {(['T1', 'T2'] as const).map((pos) => (
                <LabChip
                  key={pos}
                  selected={prismPos === pos}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setPrismPos(pos);
                  }}
                  className="font-mono"
                >
                  {isSi ? `පරාවර්තනය ${pos}` : `Reflected ${pos}`}
                </LabChip>
              ))}
            </div>
          </div>
        )}

        {(mode === 'lens_convex' || mode === 'lens_concave') && (
          <>
            <LabSlider
              label={isSi ? 'වස්තු දුර u' : 'Object Distance u'}
              valueText={`${objUcm} cm`}
              min={18}
              max={50}
              step={2}
              value={objUcm}
              onChange={(v) => {
                onSetInteraction?.('interacted', true);
                setObjUcm(v);
              }}
            />
            <LabSlider
              label={isSi ? 'සෙවුම් අල්පෙනෙති දුර (v)' : 'Search Pin Position (v)'}
              valueText={`${searchPinCm.toFixed(1)} cm`}
              min={5}
              max={65}
              step={0.5}
              value={searchPinCm}
              onChange={(v) => {
                onSetInteraction?.('interacted', true);
                setSearchPinCm(v);
              }}
            />
            <LabSlider
              label={isSi ? 'ඇස චලනය කර අසම්පාතය බලන්න' : 'Observer Eye Parallax Shift'}
              valueText={eyeShift > 0 ? `+${eyeShift}` : `${eyeShift}`}
              min={-5}
              max={5}
              step={1}
              value={eyeShift}
              onChange={(v) => {
                onSetInteraction?.('interacted', true);
                setEyeShift(v);
              }}
              className="sm:col-span-2"
            />
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        {(mode === 'lens_convex' || mode === 'lens_concave') && (
          <>
            <LabButton variant="amber" onClick={() => setEyeShift((s) => (s >= 3 ? -3 : s + 3))}>
              {isSi ? 'ඇස දෙපසට චලනය කරන්න' : 'Test Eye-Shift Parallax'}
            </LabButton>
            <LabButton variant="emerald" onClick={() => setSearchPinCm(optics.absV ?? 30)}>
              {isSi ? `අසම්පාත රහිත ස්ථානයට (${optics.absV} cm)` : `Snap No-Parallax (${optics.absV} cm)`}
            </LabButton>
          </>
        )}
      </div>
    </div>
  );
};
