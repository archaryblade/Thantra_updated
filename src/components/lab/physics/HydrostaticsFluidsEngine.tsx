import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Pause, Play, Plus } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { LabViewportTabs } from '../LabViewportTabs.tsx';
import { createSeededRng, quantizeWithNoise } from '../../../lib/labSimUtils.ts';
import {
  LabButton,
  LabCanvasHeader,
  LabExampleBar,
  LabSlider,
  type LabExamplePreset,
} from '../LabControls.tsx';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const HydrostaticsFluidsEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  benchState,
  onSetInteraction,
  onSetInteractions,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'utube');
  const attemptSeed = benchState?.attemptSeed ?? 77;

  const [hlCm, setHlCm] = useState(14);
  const [tubeLoadG, setTubeLoadG] = useState(10);
  const [quillHcm, setQuillHcm] = useState(0);
  const [headCm, setHeadCm] = useState(20);
  const [slideWidthCm, setSlideWidthCm] = useState(7.5);
  const [capRadiusMm, setCapRadiusMm] = useState(0.4);
  const [jaegerH1, setJaegerH1] = useState(2);
  const [rdOverride, setRdOverride] = useState<number>(Number(practical.simParams.rd || 0.92));
  const [liquidLabel, setLiquidLabel] = useState<string>(String(practical.simParams.liquidName || 'Coconut Oil'));
  const liquidDisplay = useMemo(() => {
    if (!isSi) return liquidLabel;
    const map: Record<string, string> = {
      'Coconut Oil': 'පොල්තෙල්',
      Paraffin: 'භූමිතෙල්',
      'Brine (Miscible!)': 'ලුණු ද්‍රාවණය (මිශ්‍ර!)',
      'CuSO₄': 'CuSO₄ ද්‍රාවණය',
      'CuSO4 Solution': 'CuSO₄ ද්‍රාවණය',
      'NaCl Brine': 'NaCl ද්‍රාවණය',
      Ethanol: 'එතනෝල්',
      Water: 'ජලය',
    };
    return map[liquidLabel] || liquidLabel;
  }, [isSi, liquidLabel]);
  const [tensionOverride, setTensionOverride] = useState<number>(Number(practical.simParams.tensionMnm || 72));
  const [etaOverride, setEtaOverride] = useState<number>(Number(practical.simParams.etaMpas || 0.89));

  // Realistic Sandbox faults
  const [airBubble, setAirBubble] = useState(false);
  const [clipLeak, setClipLeak] = useState(false);
  const [columnAdjusted, setColumnAdjusted] = useState(false);

  const [running, setRunning] = useState(true);
  const [animPhase, setAnimPhase] = useState(0);
  const [trialCount, setTrialCount] = useState(1);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragActiveRef = useRef(false);

  useEffect(() => {
    setHlCm(14);
    setTubeLoadG(10);
    setQuillHcm(0);
    setHeadCm(20);
    setSlideWidthCm(7.5);
    setCapRadiusMm(0.4);
    setJaegerH1(2);
    setTrialCount(1);
    setRdOverride(Number(practical.simParams.rd || 0.92));
    setLiquidLabel(String(practical.simParams.liquidName || 'Coconut Oil'));
    setTensionOverride(Number(practical.simParams.tensionMnm || 72));
    setEtaOverride(Number(practical.simParams.etaMpas || 0.89));
    setAirBubble(false);
    setClipLeak(false);
    setColumnAdjusted(false);
    setRunning(true);
  }, [practical.id, practical.simParams, resetSignal]);

  useLabRaf(running, (dt) => {
    setAnimPhase((p) => (p + dt * 2.8) % (Math.PI * 20));
    if (mode === 'hares' && clipLeak) {
      setHlCm((h) => (h > 6 ? Number(Math.max(6, h - dt * 0.65).toFixed(2)) : 6));
    }
  });

  const miscibleLiquid = mode === 'utube' && rdOverride > 1.05;

  useEffect(() => {
    if (!onSetInteractions) return;
    onSetInteractions({
      airBubble: mode === 'utube' ? airBubble : false,
      miscibleLiquid,
      clipLeak: mode === 'hares' ? clipLeak : false,
      columnAdjusted,
    });
  }, [mode, airBubble, miscibleLiquid, clipLeak, columnAdjusted, onSetInteractions]);

  const rd = rdOverride;
  const areaCm2 = Number(practical.simParams.areaCm2 || 4.91);
  const Hcm = Number(practical.simParams.Hcm || 76);
  const l0Cm = Number(practical.simParams.l0Cm || 20);
  const etaMpas = etaOverride;
  const capLenCm = Number(practical.simParams.lenCm || 28);
  const radiusMm = Number(practical.simParams.radiusMm || 0.55);
  const tensionMnm = tensionOverride;
  const thickCm = Number(practical.simParams.thickCm || 0.1);

  const out = useMemo(() => {
    const rng = createSeededRng(`${practical.id}-${attemptSeed}-${hlCm}-${tubeLoadG}-${quillHcm}-${headCm}-${capRadiusMm}`);
    if (mode === 'utube' || mode === 'hares') {
      const bubbleBias = mode === 'utube' && airBubble ? 1.45 : 0;
      const hwIdeal = hlCm * rd + bubbleBias;
      const hwCm = quantizeWithNoise(rng, hwIdeal, 0.05, 0.45);
      return { hwCm };
    }
    if (mode === 'weighted_tube') {
      return { lCm: quantizeWithNoise(rng, 3.6 + tubeLoadG / (areaCm2 * rd), 0.05, 0.35) };
    }
    if (mode === 'quill') {
      const l = quantizeWithNoise(rng, (Hcm * l0Cm) / (Hcm + quillHcm), 0.05, 0.35);
      return { l, invL: Number((1 / l).toFixed(4)) };
    }
    if (mode === 'poiseuille') {
      const rM = radiusMm * 1e-3;
      const hM = headCm * 1e-2;
      const lM = capLenCm * 1e-2;
      const eta = etaMpas * 1e-3;
      const Qm3 = (Math.PI * 1000 * 9.81 * hM * Math.pow(rM, 4)) / (8 * eta * lM);
      return { rate: quantizeWithNoise(rng, Qm3 * 1e6, 0.002, 0.4) };
    }
    if (mode === 'slide_tension') {
      const perim = Number((2 * (slideWidthCm + thickCm)).toFixed(1));
      const massG = Number((((tensionMnm * 1e-3 * perim * 1e-2) / 9.81) * 1000).toFixed(3));
      return { perim, massG };
    }
    if (mode === 'capillary_rise') {
      const hCm = quantizeWithNoise(rng, ((2 * (tensionMnm * 1e-3)) / (1000 * 9.81 * (capRadiusMm * 1e-3))) * 100, 0.02, 0.4);
      return { hCm };
    }
    const h2 = quantizeWithNoise(rng, jaegerH1 + (2 * (tensionMnm * 1e-3)) / (1000 * 9.81 * (radiusMm * 1e-3)) * 100, 0.05, 0.35);
    return { h2 };
  }, [
    practical.id,
    attemptSeed,
    mode,
    hlCm,
    rd,
    airBubble,
    tubeLoadG,
    areaCm2,
    Hcm,
    l0Cm,
    quillHcm,
    radiusMm,
    headCm,
    capLenCm,
    etaMpas,
    slideWidthCm,
    thickCm,
    tensionMnm,
    capRadiusMm,
    jaegerH1,
  ]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const pt = getSvgCoords(svgRef.current, clientX, clientY, 540, 225);
    onSetInteraction?.('interacted', true);
    if (mode === 'utube' || mode === 'hares') {
      setHlCm(Math.round(clamp((155 - pt.y) / 3.8, 6, 24)));
      setColumnAdjusted(true);
    } else if (mode === 'weighted_tube') {
      const m = Math.round(clamp(((pt.y - 45) / 40) * 20 + 5, 5, 25) / 5) * 5;
      setTubeLoadG(m);
    } else if (mode === 'quill') {
      const h = Math.round(clamp((105 - pt.y) / 3, -15, 15));
      setQuillHcm(h);
    } else if (mode === 'poiseuille') {
      setHeadCm(Math.round(clamp((175 - pt.y) / 3.2, 10, 30)));
    } else if (mode === 'slide_tension') {
      const w = clamp((pt.x - 195) / 20, 5, 8);
      setSlideWidthCm(Number((Math.round(w * 2) / 2).toFixed(1)));
    } else if (mode === 'capillary_rise') {
      const r = clamp((115 - pt.y) / 140, 0.25, 0.65);
      setCapRadiusMm(Number((Math.round(r * 20) / 20).toFixed(2)));
    } else {
      setJaegerH1(Math.round(clamp((pt.y - 110) / 10, 1, 5)));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<Element>) => {
    e.preventDefault();
    e.stopPropagation();
    dragActiveRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<Element>) => {
    if (!dragActiveRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<Element>) => {
    if (!dragActiveRef.current) return;
    dragActiveRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCapture = () => {
    onSetInteraction?.('interacted', true);
    if (mode === 'utube' || mode === 'hares') {
      onCaptureRow({ hl: Number(hlCm.toFixed(1)), hw: out.hwCm ?? 10 });
    } else if (mode === 'weighted_tube') {
      onCaptureRow({ m: tubeLoadG, l: out.lCm ?? 5 });
    } else if (mode === 'quill') {
      onCaptureRow({ h: quillHcm, l: out.l ?? 20, invL: out.invL ?? 0.05 });
    } else if (mode === 'poiseuille') {
      onCaptureRow({ h: headCm, rate: out.rate ?? 0.25 });
    } else if (mode === 'slide_tension') {
      onCaptureRow({ trial: String(trialCount), perim: out.perim ?? 15.2, mass: out.massG ?? 1.1, T: tensionMnm });
      setTrialCount((c) => c + 1);
    } else if (mode === 'capillary_rise') {
      onCaptureRow({ r: capRadiusMm, h: out.hCm ?? 3.6, T: tensionMnm });
    } else {
      onCaptureRow({ h1: jaegerH1, h2: out.h2 ?? 4.9, T: tensionMnm });
    }
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'utube') {
      return [
        {
          id: 'oil',
          label: 'Coconut Oil (RD 0.92)',
          labelSi: 'පොල්තෙල් (RD 0.92)',
          active: Math.abs(rd - 0.92) < 0.01,
          onSelect: () => {
            setRdOverride(0.92);
            setLiquidLabel('Coconut Oil');
          },
        },
        {
          id: 'paraffin',
          label: 'Paraffin (RD 0.80)',
          labelSi: 'භූමිතෙල් (RD 0.80)',
          active: Math.abs(rd - 0.8) < 0.01,
          onSelect: () => {
            setRdOverride(0.8);
            setLiquidLabel('Paraffin');
          },
        },
        {
          id: 'brine',
          label: 'Salt Brine (Miscible Test)',
          labelSi: 'ලුණු ද්‍රාවණය (මිශ්‍ර පරීක්ෂාව)',
          active: Math.abs(rd - 1.2) < 0.01,
          onSelect: () => {
            setRdOverride(1.2);
            setLiquidLabel('Brine (Miscible!)');
          },
        },
      ];
    }
    if (mode === 'hares') {
      return [
        {
          id: 'cuso4',
          label: 'CuSO₄ Solution (RD 1.18)',
          labelSi: 'CuSO₄ ද්‍රාවණය (RD 1.18)',
          active: Math.abs(rd - 1.18) < 0.01,
          onSelect: () => {
            setRdOverride(1.18);
            setLiquidLabel('CuSO₄');
          },
        },
        {
          id: 'brine',
          label: 'Salt Brine (RD 1.20)',
          labelSi: 'ලුණු ද්‍රාවණය (RD 1.20)',
          active: Math.abs(rd - 1.2) < 0.01,
          onSelect: () => {
            setRdOverride(1.2);
            setLiquidLabel('NaCl Brine');
          },
        },
        {
          id: 'ethanol',
          label: 'Ethanol (RD 0.79)',
          labelSi: 'එතනෝල් (RD 0.79)',
          active: Math.abs(rd - 0.79) < 0.01,
          onSelect: () => {
            setRdOverride(0.79);
            setLiquidLabel('Ethanol');
          },
        },
      ];
    }
    if (mode === 'weighted_tube') {
      return [
        {
          id: 'nacl',
          label: 'NaCl Solution (RD 1.12)',
          labelSi: 'NaCl ද්‍රාවණය (RD 1.12)',
          active: Math.abs(rd - 1.12) < 0.01,
          onSelect: () => setRdOverride(1.12),
        },
        {
          id: 'water',
          label: 'Water (RD 1.00)',
          labelSi: 'ජලය (RD 1.00)',
          active: Math.abs(rd - 1.0) < 0.01,
          onSelect: () => setRdOverride(1.0),
        },
      ];
    }
    if (mode === 'quill') {
      return [
        {
          id: 'vertUp',
          label: 'Vertical Open-Up (+15 cm)',
          labelSi: 'සිරස්ව ඉහළට (+15 cm)',
          active: quillHcm === 15,
          onSelect: () => setQuillHcm(15),
        },
        {
          id: 'horiz',
          label: 'Horizontal (0 cm)',
          labelSi: 'තිරස් (0 cm)',
          active: quillHcm === 0,
          onSelect: () => setQuillHcm(0),
        },
        {
          id: 'vertDown',
          label: 'Inverted (-15 cm)',
          labelSi: 'සිරස්ව පහළට (-15 cm)',
          active: quillHcm === -15,
          onSelect: () => setQuillHcm(-15),
        },
      ];
    }
    if (mode === 'poiseuille') {
      return [
        {
          id: 'water25',
          label: 'Water 25°C (0.89 mPa·s)',
          labelSi: 'ජලය 25°C (0.89 mPa·s)',
          active: Math.abs(etaMpas - 0.89) < 0.02,
          onSelect: () => setEtaOverride(0.89),
        },
        {
          id: 'cold10',
          label: 'Cold Water (1.31 mPa·s)',
          labelSi: 'සිසිල් ජලය (1.31 mPa·s)',
          active: Math.abs(etaMpas - 1.31) < 0.02,
          onSelect: () => setEtaOverride(1.31),
        },
      ];
    }
    return [
      {
        id: 'water_st',
        label: 'Pure Water (72 mN/m)',
        labelSi: 'පිරිසිදු ජලය (72 mN/m)',
        active: Math.abs(tensionMnm - 72) < 0.5,
        onSelect: () => setTensionOverride(72),
      },
      {
        id: 'soap_st',
        label: 'Soap Solution (28 mN/m)',
        labelSi: 'සබන් ද්‍රාවණය (28 mN/m)',
        active: Math.abs(tensionMnm - 28) < 0.5,
        onSelect: () => setTensionOverride(28),
      },
    ];
  }, [mode, rd, quillHcm, etaMpas, tensionMnm]);

  const bob = Math.sin(animPhase) * 1.1;
  const dropProgress = (animPhase * (mode === 'poiseuille' ? (headCm / 20) * 0.45 : 0.35)) % 1;
  const bubblePulse = 3 + ((animPhase * 0.35) % 1) * 7;

  const readoutText =
    mode === 'utube' || mode === 'hares'
      ? `h_l = ${hlCm.toFixed(1)} cm · h_w = ${out.hwCm} cm · ${liquidDisplay}`
      : mode === 'weighted_tube'
        ? `m = ${tubeLoadG} g · l = ${out.lCm} cm · ${isSi ? 'සා.ඝ.' : 'RD'} = ${rd}`
        : mode === 'quill'
          ? `h = ${quillHcm} cm · l = ${out.l} cm · 1/l = ${out.invL}`
          : mode === 'poiseuille'
            ? `h = ${headCm} cm · Q = ${out.rate} cm³/s`
            : mode === 'slide_tension'
              ? `${isSi ? 'පරිමිතිය' : 'Perim'} = ${out.perim} cm · m = ${out.massG} g`
              : mode === 'capillary_rise'
                ? `r = ${capRadiusMm} mm · h = ${out.hCm} cm`
                : `h₁ = ${jaegerH1} cm · h₂ = ${out.h2} cm`;

  // Geometry helpers for continuous U-Tube (phy-7)
  const utubeLeftX = 205;
  const utubeRightX = 335;
  const utubeBendCenterY = 148;
  const utubeRadius = 65; // inner/center radius so left=205, right=335, center=270
  const pxPerCm = 3.8;
  const yInterface = clamp(128 + (hlCm - 12) * 1.1, 118, 146);
  const hwPx = clamp((out.hwCm ?? 10) * pxPerCm, 18, 102);
  const hlPx = clamp(hlCm * pxPerCm, 18, 104);
  const yWaterTop = clamp(yInterface - hwPx + bob * 0.5, 22, yInterface - 8);
  const yOilTop = clamp(yInterface - hlPx - bob * 0.5, 22, yInterface - 8);

  // Geometry helpers for Hare's Inverted U-Tube (phy-8)
  const haresLeftX = 200;
  const haresRightX = 340;
  const beakerSurfaceY = 172;
  const haresHwPx = clamp((out.hwCm ?? 12) * 4.2, 20, 122);
  const haresHlPx = clamp(hlCm * 4.2, 20, 122);
  const haresYWaterTop = clamp(beakerSurfaceY - haresHwPx + bob * 0.4, 42, beakerSurfaceY - 10);
  const haresYRightTop = clamp(beakerSurfaceY - haresHlPx - bob * 0.4, 42, beakerSurfaceY - 10);

  const can3d = mode === 'weighted_tube';
  const stageNode = (
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={
            mode === 'utube'
              ? isSi ? 'U-නළ සාපේක්ෂ ඝනත්ව මේසය' : 'Glass U-Tube Balance Apparatus'
              : mode === 'hares'
                ? isSi ? 'හෙයාර් උඩුකුරු U-නළ උපකරණය' : "Hare's Inverted U-Tube Apparatus"
                : isSi ? 'ද්‍රවස්ථිතික හා පෘෂ්ඨික ආතති මේසය' : 'Hydrostatics & Surface Tension Bench'
          }
          hint={t('lab.dragHint')}
          readout={readoutText}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
          pauseLabel={t('lab.pauseFlow')}
          playLabel={t('lab.resumeFlow')}
        />

        <svg
          ref={svgRef}
          viewBox="0 0 540 225"
          className="h-auto w-full select-none touch-none"
          fill="currentColor"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Studio Lab Backdrop: Slate Wall + Grounded Wooden Workbench Surface */}
          <rect x="0" y="0" width="540" height="190" fill="#0b1220" />
          <rect x="0" y="190" width="540" height="35" fill="#78350f" fillOpacity="0.65" />
          <line x1="0" y1="190" x2="540" y2="190" stroke="#d97706" strokeWidth="2" />

          {mode === 'utube' && (
            <>
              {/* Vertical Stand & Wooden Base */}
              <rect x="135" y="210" width="270" height="8" rx="3" fill="#475569" />
              <rect x="266" y="16" width="8" height="196" fill="#334155" />
              <rect x="172" y="18" width="16" height="160" rx="2" fill="#0f172a" stroke="#334155" strokeWidth="1" />
              {/* mm scale ticks alongside left limb */}
              {Array.from({ length: 13 }).map((_, idx) => {
                const ty = 32 + idx * 11;
                return (
                  <g key={idx}>
                    <line x1="181" y1={ty} x2="188" y2={ty} stroke="#94a3b8" strokeWidth={idx % 2 === 0 ? 1.2 : 0.7} />
                  </g>
                );
              })}

              {/* Continuous Water Column Path around bottom U-bend */}
              <path
                d={`M ${utubeLeftX} ${yWaterTop} L ${utubeLeftX} ${utubeBendCenterY} A ${utubeRadius} ${utubeRadius} 0 0 0 ${utubeRightX} ${utubeBendCenterY} L ${utubeRightX} ${yInterface}`}
                fill="none"
                stroke="#0284c7"
                strokeOpacity="0.88"
                strokeWidth="16"
                strokeLinecap="butt"
              />

              {/* Coconut Oil / Immiscible Liquid Column sitting above interface datum in right limb */}
              <path
                d={`M ${utubeRightX} ${yInterface} L ${utubeRightX} ${yOilTop}`}
                fill="none"
                stroke={miscibleLiquid ? '#6366f1' : '#f59e0b'}
                strokeOpacity={miscibleLiquid ? 0.68 : 0.9}
                strokeWidth="16"
                strokeLinecap="butt"
                className="cursor-ns-resize"
                onPointerDown={handlePointerDown}
              />

              {/* Concave menisci */}
              <path d={`M ${utubeLeftX - 8} ${yWaterTop - 2} Q ${utubeLeftX} ${yWaterTop + 4} ${utubeLeftX + 8} ${yWaterTop - 2}`} fill="none" stroke="#7dd3fc" strokeWidth="2" />
              <path d={`M ${utubeRightX - 8} ${yOilTop - 2} Q ${utubeRightX} ${yOilTop + 4} ${utubeRightX + 8} ${yOilTop - 2}`} fill="none" stroke="#fde047" strokeWidth="2" />

              {/* Outer Glass Walls of U-Tube */}
              <path
                d={`M ${utubeLeftX - 9} 20 L ${utubeLeftX - 9} ${utubeBendCenterY} A ${utubeRadius + 9} ${utubeRadius + 9} 0 0 0 ${utubeRightX + 9} ${utubeBendCenterY} L ${utubeRightX + 9} 20`}
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="2.2"
              />
              <path
                d={`M ${utubeLeftX + 9} 20 L ${utubeLeftX + 9} ${utubeBendCenterY} A ${utubeRadius - 9} ${utubeRadius - 9} 0 0 0 ${utubeRightX - 9} ${utubeBendCenterY} L ${utubeRightX - 9} 20`}
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="2.2"
              />

              {/* Trapped air bubble in U-bend if Sandbox fault active */}
              {airBubble && (
                <g>
                  <ellipse cx="270" cy={utubeBendCenterY + utubeRadius} rx="12" ry="7" fill="#0f172a" stroke="#f43f5e" strokeWidth="1.6" />
                  <text x="270" y="198" textAnchor="middle" fill="#fb7185" fontSize="9.5" fontFamily="monospace">
                    {isSi ? 'වායු බුබුළ!' : 'AIR BUBBLE!'}
                  </text>
                </g>
              )}

              {/* Dashed Horizontal Interface Datum across both limbs */}
              <line
                x1="158"
                y1={yInterface}
                x2="386"
                y2={yInterface}
                stroke="#34d399"
                strokeDasharray="5 3"
                strokeWidth="1.4"
              />
              <text x="392" y={yInterface + 3} fill="#34d399" fontSize="9.5" fontFamily="monospace">
                {isSi ? 'පොදු අතුරු මුහුණත' : 'Interface Datum'}
              </text>

              {/* Left h_w vertical dimension & label */}
              <line x1="164" y1={yWaterTop} x2="164" y2={yInterface} stroke="#7dd3fc" strokeWidth="1.5" />
              <line x1="159" y1={yWaterTop} x2="169" y2={yWaterTop} stroke="#7dd3fc" strokeWidth="1.5" />
              <text x="154" y={(yWaterTop + yInterface) / 2 + 3} textAnchor="end" fill="#7dd3fc" fontSize="10.5" fontFamily="monospace">
                h_w = {out.hwCm} cm
              </text>

              {/* Right interactive drag handle + h_l label */}
              <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                <rect x="315" y="20" width="48" height="145" fill="transparent" />
                <line x1="364" y1={yOilTop} x2="364" y2={yInterface} stroke="#fcd34d" strokeWidth="1.5" />
                <line x1="359" y1={yOilTop} x2="369" y2={yOilTop} stroke="#fcd34d" strokeWidth="1.5" />
                <circle cx={utubeRightX} cy={yOilTop} r="4.5" fill="#fde047" />
              </g>
              <text x="376" y={(yOilTop + yInterface) / 2 + 3} fill="#fcd34d" fontSize="10.5" fontFamily="monospace">
                h_l = {hlCm} cm (↕)
              </text>
            </>
          )}

          {mode === 'hares' && (
            <>
              {/* Bench Base */}
              <rect x="115" y="208" width="310" height="8" rx="3" fill="#475569" />

              {/* Top Rubber Suction Tube + T-Junction + Pinch Clip */}
              <line x1="270" y1="30" x2="270" y2="10" stroke="#94a3b8" strokeWidth="5" />
              <rect
                x="258"
                y="12"
                width="24"
                height="9"
                rx="2"
                fill={clipLeak ? '#ef4444' : '#10b981'}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text x="290" y="19" fill={clipLeak ? '#fb7185' : '#34d399'} fontSize="9.5" fontFamily="monospace">
                {clipLeak ? (isSi ? 'කාන්දුවක්!' : 'Clip LEAK!') : (isSi ? 'ක්ලිප් වැසී ඇත' : 'Clip Sealed')}
              </text>

              {/* Left Beaker: Distilled Water */}
              <rect x="165" y="156" width="70" height="52" rx="4" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.6" />
              <rect x="167" y={beakerSurfaceY} width="66" height="34" fill="#0284c7" fillOpacity="0.45" />
              <text x="200" y="200" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontFamily="monospace">
                {isSi ? 'ජලය' : 'Water'}
              </text>

              {/* Right Beaker: CuSO4 / Test Liquid */}
              <rect x="305" y="156" width="70" height="52" rx="4" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.6" />
              <rect x="307" y={beakerSurfaceY} width="66" height="34" fill="#2563eb" fillOpacity="0.58" />
              <text x="340" y="200" textAnchor="middle" fill="#93c5fd" fontSize="9.5" fontFamily="monospace">
                {liquidDisplay}
              </text>

              {/* Inverted Glass U-Tube Frame */}
              <path
                d={`M ${haresLeftX} 184 L ${haresLeftX} 44 Q ${haresLeftX} 30 218 30 L 322 30 Q ${haresRightX} 30 ${haresRightX} 44 L ${haresRightX} 184`}
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="16"
                strokeLinecap="butt"
              />
              <path
                d={`M ${haresLeftX} 184 L ${haresLeftX} 44 Q ${haresLeftX} 30 218 30 L 322 30 Q ${haresRightX} 30 ${haresRightX} 44 L ${haresRightX} 184`}
                fill="none"
                stroke="#0f172a"
                strokeWidth="12"
                strokeLinecap="butt"
              />

              {/* Sucked Liquid Columns inside Inverted Limbs */}
              <line x1={haresLeftX} y1="184" x2={haresLeftX} y2={haresYWaterTop} stroke="#38bdf8" strokeWidth="10" />
              <path d={`M ${haresLeftX - 5} ${haresYWaterTop - 2} Q ${haresLeftX} ${haresYWaterTop + 3} ${haresLeftX + 5} ${haresYWaterTop - 2}`} fill="none" stroke="#e0f2fe" strokeWidth="1.6" />

              <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                <rect x="322" y="34" width="38" height="150" fill="transparent" />
                <line x1={haresRightX} y1="184" x2={haresRightX} y2={haresYRightTop} stroke="#3b82f6" strokeWidth="10" />
                <circle cx={haresRightX} cy={haresYRightTop} r="4.5" fill="#fde047" />
              </g>

              {/* Trapped Reduced-Pressure Air Cushion */}
              <text x="270" y="47" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace">
                {isSi ? 'අඩු පීඩන වායු කලාපය' : 'Reduced-Pressure Air Trap'}
              </text>

              {/* Vertical height markers above free surfaces */}
              <line x1="154" y1={haresYWaterTop} x2="154" y2={beakerSurfaceY} stroke="#7dd3fc" strokeWidth="1.5" />
              <line x1="149" y1={haresYWaterTop} x2="159" y2={haresYWaterTop} stroke="#7dd3fc" strokeWidth="1.5" />
              <text x="145" y={(haresYWaterTop + beakerSurfaceY) / 2 + 3} textAnchor="end" fill="#7dd3fc" fontSize="10.5" fontFamily="monospace">
                h_w = {out.hwCm} cm
              </text>

              <line x1="386" y1={haresYRightTop} x2="386" y2={beakerSurfaceY} stroke="#fde047" strokeWidth="1.5" />
              <line x1="381" y1={haresYRightTop} x2="391" y2={haresYRightTop} stroke="#fde047" strokeWidth="1.5" />
              <text x="396" y={(haresYRightTop + beakerSurfaceY) / 2 + 3} fill="#fde047" fontSize="10.5" fontFamily="monospace">
                h_l = {hlCm.toFixed(1)} cm (↕)
              </text>
            </>
          )}

          {mode === 'weighted_tube' && (
            <>
              <rect x="160" y="65" width="200" height="125" rx="6" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              <rect x="162" y="88" width="196" height="100" fill="#0284c7" fillOpacity="0.35" />
              <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                <rect x="242" y={Math.min(78, 30 + (out.lCm ?? 5) * 3.4 + bob)} width="36" height="104" rx="6" fill="#e2e8f0" fillOpacity="0.2" stroke="#38bdf8" strokeWidth="2" />
                <circle cx="260" cy={Math.min(168, 120 + (out.lCm ?? 5) * 3.4 + bob)} r="6" fill="#94a3b8" />
              </g>
              <text x="260" y="205" textAnchor="middle" fill="#bae6fd" className="font-mono text-[10px] tabular-nums">
                {isSi ? `ගිලුණු උස l = ${out.lCm} cm (↕ ඇදගන්න)` : `Submerged l = ${out.lCm} cm (drag tube ↕)`}
              </text>
            </>
          )}

          {mode === 'quill' && (
            <>
              <g
                className="cursor-ns-resize"
                onPointerDown={handlePointerDown}
                transform={`rotate(${Math.asin(Math.max(-1, Math.min(1, quillHcm / 32))) * (-180 / Math.PI)} 260 105)`}
              >
                <rect x="95" y="88" width="320" height="34" fill="transparent" />
                <rect x="95" y="96" width="320" height="18" rx="4" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
                <rect x="99" y="98" width={Math.min(220, (out.l ?? 20) * 6.2)} height="14" fill="#38bdf8" fillOpacity="0.25" />
                <rect x={99 + Math.min(220, (out.l ?? 20) * 6.2)} y="98" width="52" height="14" fill="#cbd5e1" />
                <circle cx="408" cy="105" r="5" fill="#38bdf8" />
              </g>
              <text x="260" y="198" textAnchor="middle" fill="#cbd5e1" className="font-mono text-[10px] tabular-nums">
                {isSi
                  ? `වායු කඳ l = ${out.l} cm · රසදිය හිස h = ${quillHcm} cm (ඇල කරන්න ↕)`
                  : `Trapped Air l = ${out.l} cm · Mercury Head h = ${quillHcm} cm (drag tube tilt ↕)`}
              </text>
            </>
          )}

          {mode === 'poiseuille' && (
            <>
              <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                <rect x="70" y="35" width="75" height="145" rx="4" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
                <rect x="72" y={175 - headCm * 3.2} width="71" height={headCm * 3.2} fill="#0284c7" fillOpacity="0.6" />
                <line x1="70" y1={175 - headCm * 3.2} x2="145" y2={175 - headCm * 3.2} stroke="#7dd3fc" strokeWidth="2.2" />
              </g>
              <rect x="145" y="155" width="220" height="8" fill="#38bdf8" fillOpacity="0.7" stroke="#94a3b8" />
              {[0, 0.33, 0.66].map((off, idx) => (
                <circle key={idx} cx={150 + (((dropProgress + off) % 1) * 210)} cy="159" r="2.5" fill="#bae6fd" />
              ))}
              <circle cx="395" cy={160 + dropProgress * 28} r="3.5" fill="#38bdf8" />
              <rect x="372" y="162" width="50" height="35" rx="3" fill="#0f172a" stroke="#64748b" />
              <text x="260" y="95" textAnchor="middle" fill="#34d399" className="font-mono text-xs font-semibold tabular-nums">
                V/t = {out.rate} cm³/s {isSi ? '(මට්ටම ඇදගන්න ↕)' : '(drag head level ↕)'}
              </text>
            </>
          )}

          {mode === 'slide_tension' && (
            <>
              <rect x="130" y="135" width="260" height="45" fill="#0284c7" fillOpacity="0.35" stroke="#38bdf8" />
              <g className="cursor-ew-resize" onPointerDown={handlePointerDown}>
                <rect x="195" y={73 + bob * 0.6} width={slideWidthCm * 17} height="62" fill="#e2e8f0" fillOpacity="0.22" stroke="#cbd5e1" strokeWidth="2" />
                <path d={`M 195 ${135 + bob * 0.6} Q ${195 + (slideWidthCm * 17) / 2} 126 ${195 + slideWidthCm * 17} ${135 + bob * 0.6}`} fill="none" stroke="#38bdf8" strokeWidth="2.5" />
              </g>
              <text x="260" y="55" textAnchor="middle" fill="#fcd34d" className="font-mono text-xs tabular-nums">
                T = {tensionMnm.toFixed(1)} mN/m · m = {out.massG} g {isSi ? '(පළල ↔)' : '(drag width ↔)'}
              </text>
            </>
          )}

          {(mode === 'capillary_rise' || mode === 'jaegers') && (
            <>
              <rect x="145" y="110" width="230" height="75" fill="#0284c7" fillOpacity="0.3" stroke="#64748b" strokeWidth="2" />
              <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                <rect x="242" y="25" width="36" height="150" fill="transparent" />
                <rect x="252" y="25" width={mode === 'capillary_rise' ? 14 : 16} height="145" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.5" />
                <rect
                  x="253"
                  y={mode === 'capillary_rise' ? Math.max(30, 110 - (out.hCm ?? 3) * 14) : 110 + (jaegerH1 - 2) * 8}
                  width={mode === 'capillary_rise' ? 12 : 14}
                  height={mode === 'capillary_rise' ? Math.min(138, (out.hCm ?? 3) * 14 + 58) : 42}
                  fill="#38bdf8"
                  fillOpacity="0.7"
                />
              </g>
              {mode === 'jaegers' && (
                <>
                  <circle cx="260" cy={156 + (jaegerH1 - 2) * 5} r={bubblePulse} fill="#38bdf8" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="2" />
                  <circle cx="265" cy={156 + (jaegerH1 - 2) * 5 - dropProgress * 42} r="3" fill="#bae6fd" fillOpacity={1 - dropProgress} />
                </>
              )}
              <text x="260" y="205" textAnchor="middle" fill="#cbd5e1" className="font-mono text-[10px] tabular-nums">
                {mode === 'capillary_rise'
                  ? isSi
                    ? `කේශික උස h = ${out.hCm} cm (↕ ඇදගන්න)`
                    : `Meniscus Rise h = ${out.hCm} cm (drag meniscus ↕)`
                  : isSi
                    ? `බුබුළු පීඩනය h₂ = ${out.h2} cm (↕ ඇදගන්න)`
                    : `Bubble Pressure h₂ = ${out.h2} cm (drag jet depth ↕)`}
              </text>
            </>
          )}
        </svg>
      </div>
  );

  return (
    <div className="space-y-4">
      {can3d ? (
        <LabViewportTabs
          preset="weighted_tube"
          accentColor={0x38bdf8}
          liquidLevel={Math.min(1, Math.max(0.1, ((out.lCm ?? 5) - 3) / 10))}
          caption3d={readoutText}
        >
          {stageNode}
        </LabViewportTabs>
      ) : (
        stageNode
      )}

      <LabExampleBar examples={examples} />

      {/* Sandbox / Realistic Apparatus Fault Toggles for U-Tube & Hare's */}
      {(mode === 'utube' || mode === 'hares') && (
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'utube' && (
            <LabButton
              size="xs"
              variant={airBubble ? 'amber' : 'secondary'}
              onClick={() => setAirBubble((b) => !b)}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {airBubble
                ? isSi ? 'U-වංගුවේ වායු බුබුළ ඉවත් කරන්න' : 'Purge Trapped Air Bubble'
                : isSi ? 'වායු බුබුළක් සිරවීම අනුකරණය' : 'Simulate Air Bubble in U-Bend'}
            </LabButton>
          )}
          {mode === 'hares' && (
            <LabButton
              size="xs"
              variant={clipLeak ? 'amber' : 'emerald'}
              onClick={() => setClipLeak((l) => !l)}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {clipLeak
                ? isSi ? 'පින්ච් ක්ලිප් එක තද කරන්න' : 'Seal Pinch Clip Airtight'
                : isSi ? 'ක්ලිප් කාන්දුවක් අනුකරණය' : 'Simulate Pinch Clip Leak'}
            </LabButton>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(mode === 'utube' || mode === 'hares') && (
          <LabSlider
            label={isSi ? 'ද්‍රව කඳ උස h_l' : 'Liquid Column h_l'}
            valueText={`${hlCm.toFixed(1)} cm`}
            min={6}
            max={24}
            step={1}
            value={hlCm}
            onChange={(v) => {
              setHlCm(v);
              setColumnAdjusted(true);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
        {mode === 'weighted_tube' && (
          <LabSlider
            label={isSi ? 'එක් කළ ඊයම් බර m' : 'Added Lead Shot Mass m'}
            valueText={`${tubeLoadG} g`}
            min={5}
            max={25}
            step={5}
            value={tubeLoadG}
            onChange={(v) => {
              setTubeLoadG(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
        {mode === 'quill' && (
          <LabSlider
            label={isSi ? 'සිරස් රසදිය හිස h' : 'Mercury Vertical Head h'}
            valueText={`${quillHcm} cm`}
            min={-15}
            max={15}
            step={5}
            value={quillHcm}
            onChange={(v) => {
              setQuillHcm(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
        {mode === 'poiseuille' && (
          <LabSlider
            label={isSi ? 'නියත පීඩන හිස h' : 'Constant Pressure Head h'}
            valueText={`${headCm} cm`}
            min={10}
            max={30}
            step={5}
            value={headCm}
            onChange={(v) => {
              setHeadCm(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
        {mode === 'slide_tension' && (
          <LabSlider
            label={isSi ? 'කදාවේ පළල' : 'Slide Width'}
            valueText={`${slideWidthCm} cm`}
            min={5}
            max={8}
            step={0.5}
            value={slideWidthCm}
            onChange={(v) => {
              setSlideWidthCm(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
        {mode === 'capillary_rise' && (
          <LabSlider
            label={isSi ? 'කේශික නළ අරය r' : 'Capillary Bore Radius r'}
            valueText={`${capRadiusMm.toFixed(2)} mm`}
            min={0.25}
            max={0.65}
            step={0.05}
            value={capRadiusMm}
            onChange={(v) => {
              setCapRadiusMm(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
        {mode === 'jaegers' && (
          <LabSlider
            label={isSi ? 'ජෙට් ගිල්වූ ගැඹුර h₁' : 'Jet Immersion Depth h₁'}
            valueText={`${jaegerH1} cm`}
            min={1}
            max={5}
            step={1}
            value={jaegerH1}
            onChange={(v) => {
              setJaegerH1(v);
              onSetInteraction?.('interacted', true);
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        <LabButton onClick={() => setRunning((r) => !r)}>
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? t('lab.pauseFlow') : t('lab.resumeFlow')}
        </LabButton>
      </div>
    </div>
  );
};
