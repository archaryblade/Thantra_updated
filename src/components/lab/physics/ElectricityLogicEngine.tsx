import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { solveDiodeNewtonRaphson, solveWheatstoneMna } from '../../../lib/labSolvers.ts';
import {
  LabButton,
  LabCanvasHeader,
  LabChip,
  LabExampleBar,
  LabSlider,
  type LabExamplePreset,
} from '../LabControls.tsx';

type GateType = '7408 AND' | '7432 OR' | '7400 NAND' | '7402 NOR' | '7486 XOR';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const ElectricityLogicEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  onSetInteractions,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'emf_cell');

  const [rheoCurrentA, setRheoCurrentA] = useState(0.3);
  const [coilTempC, setCoilTempC] = useState(50);
  const [jockeyCm, setJockeyCm] = useState(50);
  const [cellSel, setCellSel] = useState<'E1 (Leclanche)' | 'E2 (Daniell)'>('E1 (Leclanche)');
  const [lockedL1, setLockedL1] = useState<number | null>(null);
  const [lockedL2, setLockedL2] = useState<number | null>(null);
  const [shuntOhm, setShuntOhm] = useState(2);
  const [diodeV, setDiodeV] = useState(0.7);
  const [baseUa, setBaseUa] = useState(60);
  const [gateType, setGateType] = useState<GateType>('7408 AND');
  const [inX1, setInX1] = useState<0 | 1>(0);
  const [inX2, setInX2] = useState<0 | 1>(0);
  const [emfOverride, setEmfOverride] = useState<number>(Number(practical.simParams.emfV || 1.51));
  const [rOhmOverride, setROhmOverride] = useState<number>(Number(practical.simParams.rOhm || 0.45));
  const [kneeOverride, setKneeOverride] = useState<number>(Number(practical.simParams.kneeV || 0.68));
  const [betaOverride, setBetaOverride] = useState<number>(Number(practical.simParams.beta || 140));
  const [running, setRunning] = useState(true);
  const [flowPhase, setFlowPhase] = useState(0);
  const [smoothGalv, setSmoothGalv] = useState(0);
  const [keyClosed, setKeyClosed] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragTargetRef = useRef<null | 'jockey' | 'drive'>(null);
  const runningRef = useRef(running);
  runningRef.current = running;

  useEffect(() => {
    setRheoCurrentA(0.3);
    setCoilTempC(50);
    setJockeyCm(50);
    setCellSel('E1 (Leclanche)');
    setLockedL1(null);
    setLockedL2(null);
    setShuntOhm(2);
    setDiodeV(0.7);
    setBaseUa(60);
    setGateType('7408 AND');
    setInX1(0);
    setInX2(0);
    setEmfOverride(Number(practical.simParams.emfV || 1.51));
    setROhmOverride(Number(practical.simParams.rOhm || 0.45));
    setKneeOverride(Number(practical.simParams.kneeV || 0.68));
    setBetaOverride(Number(practical.simParams.beta || 140));
    setRunning(true);
    setKeyClosed(true);
  }, [practical.id, practical.simParams, resetSignal]);

  const emfV = emfOverride;
  const rOhm = rOhmOverride;
  const r0Ohm = Number(practical.simParams.r0Ohm || 10);
  const rbOhm = Number(practical.simParams.rbOhm || 10);
  const alpha = Number(practical.simParams.alpha || 0.004);
  const e1V = Number(practical.simParams.e1V || 1.5);
  const e2V = Number(practical.simParams.e2V || 1.1);
  const driverV = Number(practical.simParams.driverV || 2);
  const l0Cm = Number(practical.simParams.l0Cm || 75);
  const kneeV = kneeOverride;
  const beta = betaOverride;

  useEffect(() => {
    if (!onSetInteractions) return;
    onSetInteractions({
      highCurrent: mode === 'emf_cell' && rheoCurrentA >= 0.9,
    });
  }, [mode, rheoCurrentA, onSetInteractions]);

  const res = useMemo(() => {
    if (mode === 'emf_cell') {
      const termV = Number((emfV - rheoCurrentA * rOhm).toFixed(3));
      return { termV };
    }
    if (mode === 'metre_bridge') {
      const Rt = r0Ohm * (1 + alpha * coilTempC);
      const mna = solveWheatstoneMna(Rt, rbOhm, jockeyCm);
      return { exactL: mna.exactNullCm, galvMa: mna.galvMa, ratio: Number((Rt / rbOhm).toFixed(3)) };
    }
    if (mode === 'potentiometer_emf') {
      const targetV = cellSel.startsWith('E1') ? e1V : e2V;
      const exactL = Number(((targetV / driverV) * 100).toFixed(1));
      const galvMa = Number(((jockeyCm - exactL) * 0.4).toFixed(2));
      return { exactL, galvMa, ratio: Number((e1V / e2V).toFixed(2)) };
    }
    if (mode === 'potentiometer_r') {
      const exactL = Number(((l0Cm * shuntOhm) / (shuntOhm + rOhm)).toFixed(1));
      const galvMa = Number(((jockeyCm - exactL) * 0.4).toFixed(2));
      return { exactL, galvMa, invR: Number((1 / shuntOhm).toFixed(3)), invL: Number((1 / exactL).toFixed(4)) };
    }
    if (mode === 'diode') {
      const nr = solveDiodeNewtonRaphson(diodeV, kneeV, 6);
      return { iMa: nr.currentMa };
    }
    if (mode === 'transistor') {
      const icMa = Number(((beta * baseUa) / 1000).toFixed(2));
      return { icMa };
    }
    const y: 0 | 1 =
      gateType === '7408 AND'
        ? (inX1 & inX2) as 0 | 1
        : gateType === '7432 OR'
          ? (inX1 | inX2) as 0 | 1
          : gateType === '7400 NAND'
            ? ((inX1 & inX2) ? 0 : 1)
            : gateType === '7402 NOR'
              ? ((inX1 | inX2) ? 0 : 1)
              : (inX1 ^ inX2) as 0 | 1;
    return { y };
  }, [
    mode,
    emfV,
    rheoCurrentA,
    rOhm,
    r0Ohm,
    alpha,
    coilTempC,
    rbOhm,
    jockeyCm,
    cellSel,
    e1V,
    e2V,
    driverV,
    l0Cm,
    shuntOhm,
    diodeV,
    kneeV,
    beta,
    baseUa,
    gateType,
    inX1,
    inX2,
  ]);

  const effectiveGalv = keyClosed ? (res.galvMa ?? 0) : 0;
  const targetGalvRef = useRef(effectiveGalv);
  targetGalvRef.current = effectiveGalv;

  useLabRaf(running || Math.abs((res.galvMa ?? 0) - smoothGalv) > 0.01, (dt) => {
    if (runningRef.current) {
      setFlowPhase((p) => (p + dt * 0.9) % 1);
    }
    setSmoothGalv((cur) => {
      const diff = targetGalvRef.current - cur;
      if (Math.abs(diff) < 0.01) return targetGalvRef.current;
      return cur + diff * Math.min(1, dt * 10);
    });
  });

  const applyDrag = (target: 'jockey' | 'drive', clientX: number) => {
    onSetInteraction?.('interacted', true);
    const pt = getSvgCoords(svgRef.current, clientX, 0, 540, 205);
    if (target === 'jockey') {
      const cm = clamp((pt.x - 82) / 3.76, 10, 90);
      setJockeyCm(Number(cm.toFixed(1)));
    } else if (target === 'drive') {
      const frac = clamp((pt.x - 115) / 120, 0, 1);
      if (mode === 'emf_cell') {
        setRheoCurrentA(Number((0.1 + frac * 0.9).toFixed(2)));
      } else if (mode === 'diode') {
        setDiodeV(Number((0.2 + frac * 0.75).toFixed(2)));
      } else if (mode === 'transistor') {
        setBaseUa(Math.round((20 + frac * 100) / 10) * 10);
      }
    }
  };

  const beginDrag = (target: 'jockey' | 'drive', e: React.PointerEvent<Element>) => {
    e.preventDefault();
    e.stopPropagation();
    dragTargetRef.current = target;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    applyDrag(target, e.clientX);
  };

  const moveDrag = (e: React.PointerEvent<Element>) => {
    if (!dragTargetRef.current) return;
    applyDrag(dragTargetRef.current, e.clientX);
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
    if (mode === 'emf_cell') onCaptureRow({ I: rheoCurrentA, V: res.termV ?? 1.4 });
    else if (mode === 'metre_bridge') onCaptureRow({ theta: coilTempC, l: jockeyCm, ratio: res.ratio ?? 1.2 });
    else if (mode === 'potentiometer_emf') {
      const l1Obs = lockedL1 ?? (cellSel.startsWith('E1') ? Number(jockeyCm.toFixed(1)) : Number(((e1V / driverV) * 100).toFixed(1)));
      const l2Obs = lockedL2 ?? (cellSel.startsWith('E2') ? Number(jockeyCm.toFixed(1)) : Number(((e2V / driverV) * 100).toFixed(1)));
      onCaptureRow({
        cell: isSi ? 'ලෙක්ලාන්ෂේ / ඩැනියෙල්' : 'Leclanche / Daniell',
        l1: l1Obs,
        l2: l2Obs,
        ratio: Number((l1Obs / Math.max(0.1, l2Obs)).toFixed(2)),
      });
    } else if (mode === 'potentiometer_r') {
      const lObs = Number(jockeyCm.toFixed(1));
      onCaptureRow({
        R: shuntOhm,
        invR: res.invR ?? 0.5,
        l: lObs,
        invL: Number((1 / Math.max(1, lObs)).toFixed(4)),
      });
    } else if (mode === 'diode') onCaptureRow({ V: diodeV, I: res.iMa ?? 10 });
    else if (mode === 'transistor') onCaptureRow({ Ib: baseUa, Ic: res.icMa ?? 8.4 });
    else onCaptureRow({ gate: gateType, x1: inX1, x2: inX2, y: res.y ?? 0 });
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'emf_cell') {
      return [
        {
          id: 'fresh_dry',
          label: 'Fresh Dry Cell (1.51V, 0.45Ω)',
          labelSi: 'නැවුම් වියළි කෝෂය (1.51V)',
          active: Math.abs(emfV - 1.51) < 0.02,
          onSelect: () => {
            setEmfOverride(1.51);
            setROhmOverride(0.45);
          },
        },
        {
          id: 'aged_dry',
          label: 'Aged Cell (1.35V, 1.40Ω)',
          labelSi: 'පැරණි කෝෂය (1.35V, 1.40Ω)',
          active: Math.abs(emfV - 1.35) < 0.02,
          onSelect: () => {
            setEmfOverride(1.35);
            setROhmOverride(1.4);
          },
        },
        {
          id: 'daniell',
          label: 'Daniell Cell (1.10V, 0.80Ω)',
          labelSi: 'ඩැනියෙල් කෝෂය (1.10V)',
          active: Math.abs(emfV - 1.1) < 0.02,
          onSelect: () => {
            setEmfOverride(1.1);
            setROhmOverride(0.8);
          },
        },
      ];
    }
    if (mode === 'diode') {
      return [
        {
          id: 'silicon',
          label: 'Silicon Diode (0.68 V Knee)',
          labelSi: 'සිලිකන් දියෝඩය (0.68 V)',
          active: Math.abs(kneeV - 0.68) < 0.05,
          onSelect: () => {
            setKneeOverride(0.68);
            setDiodeV(0.7);
          },
        },
        {
          id: 'germanium',
          label: 'Germanium (0.28 V Knee)',
          labelSi: 'ජර්මේනියම් දියෝඩය (0.28 V)',
          active: Math.abs(kneeV - 0.28) < 0.05,
          onSelect: () => {
            setKneeOverride(0.28);
            setDiodeV(0.35);
          },
        },
      ];
    }
    if (mode === 'transistor') {
      return [
        {
          id: 'b80',
          label: 'Low Gain (β = 80)',
          labelSi: 'අඩු ලාභය (β = 80)',
          active: beta === 80,
          onSelect: () => setBetaOverride(80),
        },
        {
          id: 'b140',
          label: '2N2222 (β = 140)',
          labelSi: '2N2222 (β = 140)',
          active: beta === 140,
          onSelect: () => setBetaOverride(140),
        },
        {
          id: 'b220',
          label: 'High Gain BC547 (β = 220)',
          labelSi: 'ඉහළ ලාභය (β = 220)',
          active: beta === 220,
          onSelect: () => setBetaOverride(220),
        },
      ];
    }
    if (mode === 'logic_gates') {
      return [
        {
          id: 'and_11',
          label: '7408 AND (1, 1)',
          labelSi: '7408 AND (1, 1)',
          active: gateType === '7408 AND' && inX1 === 1 && inX2 === 1,
          onSelect: () => {
            setGateType('7408 AND');
            setInX1(1);
            setInX2(1);
          },
        },
        {
          id: 'nand_11',
          label: '7400 NAND (1, 1)',
          labelSi: '7400 NAND (1, 1)',
          active: gateType === '7400 NAND' && inX1 === 1 && inX2 === 1,
          onSelect: () => {
            setGateType('7400 NAND');
            setInX1(1);
            setInX2(1);
          },
        },
        {
          id: 'xor_10',
          label: '7486 XOR (1, 0)',
          labelSi: '7486 XOR (1, 0)',
          active: gateType === '7486 XOR' && inX1 === 1 && inX2 === 0,
          onSelect: () => {
            setGateType('7486 XOR');
            setInX1(1);
            setInX2(0);
          },
        },
      ];
    }
    return [
      {
        id: 'j30',
        label: 'Left of Null',
        labelSi: 'ශූන්‍ය ලක්ෂ්‍යයට වමින්',
        onSelect: () => setJockeyCm(Math.max(15, Number(((res.exactL ?? 50) - 18).toFixed(1)))),
      },
      {
        id: 'jnull',
        label: `Null Point (${res.exactL} cm)`,
        labelSi: `ශූන්‍ය ලක්ෂ්‍යය (${res.exactL} cm)`,
        active: Math.abs(jockeyCm - (res.exactL ?? 50)) < 0.2,
        onSelect: () => setJockeyCm(res.exactL ?? 50),
      },
      {
        id: 'j70',
        label: 'Right of Null',
        labelSi: 'ශූන්‍ය ලක්ෂ්‍යයට දකුණින්',
        onSelect: () => setJockeyCm(Math.min(88, Number(((res.exactL ?? 50) + 18).toFixed(1)))),
      },
    ];
  }, [mode, emfV, kneeV, beta, gateType, inX1, inX2, res.exactL, jockeyCm]);

  const isNull = Math.abs(res.galvMa ?? 0) < 0.35;
  const jockeyX = clamp(82 + jockeyCm * 3.76, 82, 458);

  const readoutText =
    mode === 'emf_cell'
      ? `I = ${rheoCurrentA.toFixed(2)} A · V = ${res.termV} V`
      : mode === 'metre_bridge' || mode === 'potentiometer_emf' || mode === 'potentiometer_r'
        ? `l = ${jockeyCm.toFixed(1)} cm · ${isSi ? 'ගැල්ව.' : 'Galv'} = ${isNull ? (isSi ? 'ශූන්‍ය (0.00)' : 'NULL (0.00)') : `${res.galvMa} mA`}`
        : mode === 'diode'
          ? `V_f = ${diodeV.toFixed(2)} V · I_f = ${res.iMa} mA`
          : mode === 'transistor'
            ? `I_B = ${baseUa} µA · I_C = ${res.icMa} mA`
            : `${gateType} · (${inX1}, ${inX2}) → Y = ${res.y}`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={
            mode === 'logic_gates'
              ? isSi
                ? 'TTL 74xx තර්ක ද්වාර පුවරුව'
                : 'TTL 74xx Breadboard Bench'
              : isSi
                ? 'සරල ධාරා පරිපථ, සේතු හා අර්ධ සන්නායක'
                : 'DC Circuits, Bridges & Semiconductors'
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
          viewBox="0 0 540 205"
          fill="currentColor"
          className="h-auto w-full select-none touch-none"
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* Studio Slate Wall + Wooden Lab Benchtop */}
          <rect x="0" y="0" width="540" height="172" fill="#0b1220" />
          <rect x="0" y="172" width="540" height="33" fill="#78350f" fillOpacity="0.6" />
          <line x1="0" y1="172" x2="540" y2="172" stroke="#d97706" strokeWidth="2" />

          {mode === 'logic_gates' ? (
            <>
              <line x1="60" y1="30" x2="480" y2="30" stroke="#ef4444" strokeOpacity="0.45" strokeWidth="2" />
              <line x1="60" y1="176" x2="480" y2="176" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2" />
              <text x="45" y="34" fill="#fca5a5" fontSize="9.5" fontFamily="monospace">+5V</text>
              <text x="45" y="180" fill="#7dd3fc" fontSize="9.5" fontFamily="monospace">GND</text>

              <rect x="195" y="56" width="150" height="92" rx="6" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              {Array.from({ length: 7 }).map((_, idx) => (
                <g key={idx}>
                  <rect x={208 + idx * 20} y="49" width="7" height="7" rx="1" fill="#94a3b8" />
                  <rect x={208 + idx * 20} y="148" width="7" height="7" rx="1" fill="#94a3b8" />
                </g>
              ))}
              <circle cx="207" cy="102" r="5" fill="#020617" stroke="#64748b" strokeWidth="1.5" />
              <text x="274" y="106" textAnchor="middle" fill="#7dd3fc" fontSize="14" fontWeight="bold" fontFamily="monospace">
                {gateType}
              </text>

              <line x1="108" y1="80" x2="195" y2="80" stroke={inX1 ? '#34d399' : '#64748b'} strokeWidth="4" />
              <line x1="108" y1="124" x2="195" y2="124" stroke={inX2 ? '#34d399' : '#64748b'} strokeWidth="4" />
              {inX1 === 1 && <circle cx={108 + flowPhase * 82} cy="80" r="3.5" fill="#fef08a" />}
              {inX2 === 1 && <circle cx={108 + flowPhase * 82} cy="124" r="3.5" fill="#fef08a" />}

              <g className="cursor-pointer" onClick={() => setInX1((v) => (v ? 0 : 1))}>
                <rect x="40" y="66" width="68" height="28" rx="5" fill={inX1 ? '#065f46' : '#1e293b'} stroke={inX1 ? '#34d399' : '#64748b'} strokeWidth="1.5" />
                <text x="74" y="84" textAnchor="middle" fill={inX1 ? '#34d399' : '#e2e8f0'} fontSize="11" fontWeight="bold" fontFamily="monospace">
                  X1 = {inX1}
                </text>
              </g>
              <g className="cursor-pointer" onClick={() => setInX2((v) => (v ? 0 : 1))}>
                <rect x="40" y="110" width="68" height="28" rx="5" fill={inX2 ? '#065f46' : '#1e293b'} stroke={inX2 ? '#34d399' : '#64748b'} strokeWidth="1.5" />
                <text x="74" y="128" textAnchor="middle" fill={inX2 ? '#34d399' : '#e2e8f0'} fontSize="11" fontWeight="bold" fontFamily="monospace">
                  X2 = {inX2}
                </text>
              </g>

              <line x1="345" y1="102" x2="425" y2="102" stroke={res.y ? '#34d399' : '#64748b'} strokeWidth="4" />
              {res.y === 1 && (
                <>
                  <circle cx={345 + flowPhase * 76} cy="102" r="3.5" fill="#fef08a" />
                  <circle cx="448" cy="102" r={26 + Math.sin(flowPhase * Math.PI * 2) * 3} fill="#10b981" fillOpacity="0.22" />
                </>
              )}
              <circle cx="448" cy="102" r="20" fill={res.y ? '#10b981' : '#334155'} stroke="#cbd5e1" strokeWidth="2" />
              <text x="448" y="106" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="bold" fontFamily="monospace">
                Y={res.y}
              </text>
              <text x="270" y="196" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                {isSi ? 'පුවරුවේ X1 / X2 ස්විච කෙලින්ම ක්ලික් කරන්න' : 'Click X1 / X2 switches directly on the breadboard'}
              </text>
            </>
          ) : (
            <>
              <rect x="65" y="34" width="410" height="128" rx="8" fill="none" stroke="#475569" strokeWidth="2" />
              {keyClosed && [0, 1, 2, 3].map((idx) => {
                const offset = (flowPhase + idx * 0.25) % 1;
                const cx = 85 + offset * 370;
                return <circle key={idx} cx={cx} cy="34" r="2.6" fill="#38bdf8" fillOpacity="0.7" />;
              })}

              {(mode === 'metre_bridge' || mode === 'potentiometer_emf' || mode === 'potentiometer_r') ? (
                <>
                  <line x1="82" y1="146" x2="458" y2="146" stroke="#f59e0b" strokeWidth="3.5" />
                  <g className="cursor-ew-resize" onPointerDown={(e) => beginDrag('jockey', e)}>
                    <circle cx={jockeyX} cy="146" r="16" fill="#34d399" fillOpacity="0.16" stroke="#34d399" strokeDasharray="3 2" />
                    <circle cx={jockeyX} cy="146" r="7" fill="#34d399" stroke="#ecfdf5" strokeWidth="1.5" />
                  </g>
                  <line x1="270" y1="112" x2={jockeyX} y2="146" stroke="#94a3b8" strokeDasharray="3 2" strokeWidth="1.4" />

                  <circle cx="270" cy="80" r="30" fill="#0f172a" stroke={isNull ? '#34d399' : '#38bdf8'} strokeWidth="2" />
                  <path d="M 248 69 A 26 26 0 0 1 292 69" fill="none" stroke="#475569" strokeWidth="1.5" />
                  {[-20, -10, 0, 10, 20].map((tick) => (
                    <line key={tick} x1={270 + tick} y1="53" x2={270 + tick} y2={tick === 0 ? '61' : '58'} stroke="#94a3b8" strokeWidth={tick === 0 ? '1.6' : '1'} />
                  ))}
                  <line
                    x1="270"
                    y1="98"
                    x2={270 + clamp(smoothGalv * 1.4, -22, 22)}
                    y2="58"
                    stroke={isNull ? '#34d399' : '#f43f5e'}
                    strokeWidth="2.6"
                  />
                  <circle cx="270" cy="98" r="3.5" fill="#cbd5e1" />

                  <text x="270" y="128" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                    {isSi ? `ගැල්වනොමීටරය G · l = ${jockeyCm.toFixed(1)} cm` : `Galvanometer G · l = ${jockeyCm.toFixed(1)} cm`}
                  </text>
                  <text x="270" y="186" textAnchor="middle" fill={isNull ? '#34d399' : '#94a3b8'} fontSize="10.5" fontFamily="monospace">
                    {isNull
                      ? isSi
                        ? 'සේතුව තුලනය විය — ශූන්‍ය උත්ක්‍රමණය'
                        : 'BRIDGE BALANCED — NULL DEFLECTION'
                      : isSi
                        ? 'G = 0 වන තෙක් කොළ ජොකිය කම්බිය දිගේ ඇදගන්න'
                        : 'Drag green jockey along wire until G reads 0'}
                  </text>
                </>
              ) : (
                <>
                  <g className="cursor-ew-resize" onPointerDown={(e) => beginDrag('drive', e)}>
                    <rect x="115" y="68" width="120" height="58" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.8" />
                    <text x="175" y="86" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                      {mode === 'emf_cell'
                        ? isSi
                          ? 'ප්‍රවාහ ධාරාව I'
                          : 'Load Current I'
                        : mode === 'diode'
                          ? isSi
                            ? 'පෙර නැඹුරු V'
                            : 'Forward Bias V'
                          : isSi
                            ? 'පාදම ධාරාව I_B'
                            : 'Base Current I_B'}
                    </text>
                    <text x="175" y="110" textAnchor="middle" fill="#7dd3fc" fontSize="14" fontWeight="bold" fontFamily="monospace">
                      {mode === 'emf_cell' ? `${rheoCurrentA.toFixed(2)} A` : mode === 'diode' ? `${diodeV.toFixed(2)} V` : `${baseUa} µA`}
                    </text>
                    <text x="175" y="122" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">
                      ‹ {isSi ? 'ඇදගන්න' : 'drag to tune'} ›
                    </text>
                  </g>

                  <rect x="305" y="68" width="120" height="58" rx="6" fill="#0f172a" stroke="#34d399" strokeWidth="1.8" />
                  <text x="365" y="88" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                    {mode === 'emf_cell'
                      ? isSi
                        ? 'අග්‍ර වෝල්ටීයතාව V'
                        : 'Terminal V'
                      : mode === 'diode'
                        ? isSi
                          ? 'දියෝඩ ධාරාව I'
                          : 'Diode Current I'
                        : isSi
                          ? 'සංග්‍රාහක I_C'
                          : 'Collector I_C'}
                  </text>
                  <text x="365" y="112" textAnchor="middle" fill="#34d399" fontSize="14" fontWeight="bold" fontFamily="monospace">
                    {mode === 'emf_cell' ? `${res.termV} V` : mode === 'diode' ? `${res.iMa} mA` : `${res.icMa} mA`}
                  </text>

                  {[0, 1, 2].map((idx) => (
                    <circle key={idx} cx={440 - ((flowPhase + idx * 0.33) % 1) * 340} cy="162" r="3" fill="#34d399" />
                  ))}
                  <text x="270" y="188" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                    {mode === 'emf_cell'
                      ? isSi
                        ? 'වියළි කෝෂයේ E.M.F. හා අභ්‍යන්තර ප්‍රතිරෝධ පරිපථය'
                        : 'Dry Cell EMF & Internal Resistance Circuit'
                      : mode === 'diode'
                        ? isSi
                          ? 'පෙර නැඹුරු p-n සන්ධි දියෝඩ ලාක්ෂණිකය'
                          : 'Forward-Biased p-n Junction Characteristic'
                        : isSi
                          ? 'පොදු විමෝචක NPN ට්‍රාන්සිස්ටර ලාක්ෂණික'
                          : 'Common-Emitter NPN Transistor Characteristics'}
                  </text>
                </>
              )}
            </>
          )}
        </svg>
      </div>

      <LabExampleBar examples={examples} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mode === 'emf_cell' && (
          <LabSlider
            label={isSi ? 'රියෝස්ටැට් ධාරාව I' : 'Rheostat Load Current I'}
            valueText={`${rheoCurrentA.toFixed(2)} A`}
            min={0.1}
            max={1.0}
            step={0.05}
            value={rheoCurrentA}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setRheoCurrentA(v);
            }}
          />
        )}

        {mode === 'metre_bridge' && (
          <LabSlider
            label={isSi ? 'තාපක උෂ්ණත්වය θ' : 'Bath Temperature θ'}
            valueText={`${coilTempC} °C`}
            min={30}
            max={90}
            step={15}
            value={coilTempC}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setCoilTempC(v);
            }}
          />
        )}

        {mode === 'potentiometer_emf' && (
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              {isSi ? 'ද්වි-මං යතුරු කෝෂය' : 'Two-Way Key Cell'}
            </div>
            <div className="flex flex-wrap gap-2">
              {(['E1 (Leclanche)', 'E2 (Daniell)'] as const).map((c) => (
                <LabChip
                  key={c}
                  selected={cellSel === c}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setCellSel(c);
                  }}
                >
                  {isSi ? (c.startsWith('E1') ? 'E1 (ලෙක්ලාන්ෂේ)' : 'E2 (ඩැනියෙල්)') : c}
                </LabChip>
              ))}
            </div>
          </div>
        )}

        {mode === 'potentiometer_r' && (
          <LabSlider
            label={isSi ? 'ෂන්ට් ප්‍රතිරෝධය R' : 'Shunt Resistance R'}
            valueText={`${shuntOhm} Ω`}
            min={1}
            max={6}
            step={1}
            value={shuntOhm}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setShuntOhm(v);
            }}
          />
        )}

        {(mode === 'metre_bridge' || mode === 'potentiometer_emf' || mode === 'potentiometer_r') && (
          <LabSlider
            label={isSi ? 'ජොකි පිහිටුම l' : 'Jockey Position l'}
            valueText={`${jockeyCm.toFixed(1)} cm`}
            min={10}
            max={90}
            step={0.1}
            value={jockeyCm}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setJockeyCm(v);
            }}
          />
        )}

        {mode === 'diode' && (
          <LabSlider
            label={isSi ? 'පෙර නැඹුරු වෝල්ටීයතාව V' : 'Forward Bias Voltage V'}
            valueText={`${diodeV.toFixed(2)} V`}
            min={0.2}
            max={0.95}
            step={0.05}
            value={diodeV}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setDiodeV(v);
            }}
          />
        )}

        {mode === 'transistor' && (
          <LabSlider
            label={isSi ? 'පාදම ධාරාව I_B' : 'Base Current I_B'}
            valueText={`${baseUa} µA`}
            min={20}
            max={120}
            step={20}
            value={baseUa}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setBaseUa(v);
            }}
          />
        )}

        {mode === 'logic_gates' && (
          <>
            <div className="glass-subtle rounded-xl p-3">
              <div className="mb-2 text-xs font-medium text-slate-800 dark:text-slate-100">
                {isSi ? '74xx TTL අයිසී තේරීම' : '74xx TTL IC Selection'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['7408 AND', '7432 OR', '7400 NAND', '7402 NOR', '7486 XOR'] as GateType[]).map((g) => (
                  <LabChip
                    key={g}
                    selected={gateType === g}
                    onClick={() => {
                      onSetInteraction?.('interacted', true);
                      setGateType(g);
                    }}
                    className="font-mono"
                  >
                    {g}
                  </LabChip>
                ))}
              </div>
            </div>
            <div className="glass-subtle flex flex-wrap items-center gap-2 rounded-xl p-3">
              <LabButton
                variant={inX1 ? 'emerald' : 'secondary'}
                onClick={() => {
                  onSetInteraction?.('interacted', true);
                  setInX1((v) => (v ? 0 : 1));
                }}
                className="font-mono"
              >
                {isSi ? `ආදානය X1 = ${inX1}` : `Switch X1 = ${inX1}`}
              </LabButton>
              <LabButton
                variant={inX2 ? 'emerald' : 'secondary'}
                onClick={() => {
                  onSetInteraction?.('interacted', true);
                  setInX2((v) => (v ? 0 : 1));
                }}
                className="font-mono"
              >
                {isSi ? `ආදානය X2 = ${inX2}` : `Switch X2 = ${inX2}`}
              </LabButton>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        {mode !== 'logic_gates' && (
          <LabButton
            size="xs"
            variant={keyClosed ? 'emerald' : 'amber'}
            onClick={() => {
              setKeyClosed((k) => !k);
              onSetInteraction?.('interacted', true);
            }}
          >
            {keyClosed
              ? isSi ? 'යතුර K: සංවෘතයි' : 'Tap Key K: CLOSED'
              : isSi ? 'යතුර K: විවෘතයි' : 'Tap Key K: OPEN'}
          </LabButton>
        )}
        {(mode === 'metre_bridge' || mode === 'potentiometer_emf' || mode === 'potentiometer_r') && (
          <LabButton variant="emerald" onClick={() => setJockeyCm(res.exactL ?? 50)}>
            {isSi ? `ශූන්‍ය ලක්ෂ්‍යයට (${res.exactL} cm)` : `Snap to Null Point (${res.exactL} cm)`}
          </LabButton>
        )}
        {mode === 'potentiometer_emf' && (
          <>
            <LabButton
              size="xs"
              variant={lockedL1 !== null ? 'active' : 'secondary'}
              onClick={() => setLockedL1(Number(jockeyCm.toFixed(1)))}
            >
              {lockedL1 !== null ? `l₁ = ${lockedL1} cm` : isSi ? 'l₁ (E₁) අගුළුලන්න' : 'Lock l₁ (E₁)'}
            </LabButton>
            <LabButton
              size="xs"
              variant={lockedL2 !== null ? 'active' : 'secondary'}
              onClick={() => setLockedL2(Number(jockeyCm.toFixed(1)))}
            >
              {lockedL2 !== null ? `l₂ = ${lockedL2} cm` : isSi ? 'l₂ (E₂) අගුළුලන්න' : 'Lock l₂ (E₂)'}
            </LabButton>
          </>
        )}
      </div>
    </div>
  );
};
