import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Plus, Volume2, VolumeX } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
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

export const WavesAcousticsEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  onSetInteraction,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'sonometer_mass');

  const [tensionKg, setTensionKg] = useState(2);
  const [forkHz, setForkHz] = useState(320);
  const [bridgeLcm, setBridgeLcm] = useState(24);
  const [tubeLenCm, setTubeLenCm] = useState(16.1);
  const [lockedL1, setLockedL1] = useState<number | null>(null);
  const [lockedL2, setLockedL2] = useState<number | null>(null);
  const [wireDensity, setWireDensity] = useState<number>(Number(practical.simParams.linearDensity || 0.0012));
  const [airSpeedMs, setAirSpeedMs] = useState<number>(Number(practical.simParams.speedMs || 348));
  const [audioOn, setAudioOn] = useState(false);
  const [running, setRunning] = useState(true);
  const [phase, setPhase] = useState(0);
  const [strikePulse, setStrikePulse] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragActiveRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  useEffect(() => {
    setTensionKg(2);
    setForkHz(320);
    setBridgeLcm(24);
    setTubeLenCm(16.1);
    setLockedL1(null);
    setLockedL2(null);
    setWireDensity(Number(practical.simParams.linearDensity || 0.0012));
    setAirSpeedMs(Number(practical.simParams.speedMs || 348));
    setRunning(true);
  }, [practical.id, practical.simParams, resetSignal]);

  const targetFreq = Number(practical.simParams.targetFreqHz || 320);
  const waveSpeed = Number(practical.simParams.waveSpeed || 156);
  const endCorrCm = Number(practical.simParams.endCorrCm || 0.9);
  const singleForkHz = Number(practical.simParams.freqHz || 512);

  useLabRaf(running, (dt) => {
    setPhase((p) => (p + dt * 15) % (Math.PI * 2));
    setStrikePulse((s) => (s > 0.01 ? Math.max(0, s - dt * 1.4) : 0));
  });

  const currentFreq = mode === 'resonance_one' ? singleForkHz : mode === 'sonometer_mass' ? targetFreq : forkHz;

  useEffect(() => {
    if (!audioOn) {
      if (oscRef.current) {
        try {
          oscRef.current.stop();
        } catch {
          // ignore
        }
        oscRef.current = null;
      }
      return;
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = currentFreq;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      oscRef.current = osc;
      return () => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      };
    } catch {
      return undefined;
    }
  }, [audioOn, currentFreq]);

  useEffect(() => {
    return () => {
      if (oscRef.current) {
        try {
          oscRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const resInfo = useMemo(() => {
    if (mode === 'sonometer_mass') {
      const exactLcm = (1 / (2 * targetFreq)) * Math.sqrt((tensionKg * 9.81) / wireDensity) * 100;
      const diff = Math.abs(bridgeLcm - exactLcm);
      const resonant = diff < 0.7;
      return { exactLcm: Number(exactLcm.toFixed(1)), resonant, l2: Number(((exactLcm * exactLcm) / 10000).toFixed(4)) };
    }
    if (mode === 'sonometer_freq') {
      const exactLcm = (waveSpeed / (2 * forkHz)) * 100;
      const diff = Math.abs(bridgeLcm - exactLcm);
      const resonant = diff < 0.7;
      return { exactLcm: Number(exactLcm.toFixed(1)), resonant, invF: Number((1000 / forkHz).toFixed(2)) };
    }
    const fUse = mode === 'resonance_one' ? singleForkHz : forkHz;
    const lambdaCm = (airSpeedMs / fUse) * 100;
    const l1 = lambdaCm / 4 - endCorrCm;
    const l2 = (3 * lambdaCm) / 4 - endCorrCm;
    const hit1 = Math.abs(tubeLenCm - l1) < 0.8;
    const hit2 = Math.abs(tubeLenCm - l2) < 0.8;
    const speedEst = Number((2 * fUse * ((l2 - l1) / 100)).toFixed(1));
    return {
      exactLcm: Number(l1.toFixed(1)),
      l2Cm: Number(l2.toFixed(1)),
      resonant: hit1 || hit2,
      hit1,
      hit2,
      invF: Number((1000 / fUse).toFixed(3)),
      speedEst,
    };
  }, [
    mode,
    targetFreq,
    tensionKg,
    wireDensity,
    bridgeLcm,
    waveSpeed,
    forkHz,
    singleForkHz,
    airSpeedMs,
    endCorrCm,
    tubeLenCm,
  ]);

  const isSonometer = mode === 'sonometer_mass' || mode === 'sonometer_freq';

  const updateFromPointer = (clientX: number, clientY: number) => {
    onSetInteraction?.('interacted', true);
    const pt = getSvgCoords(svgRef.current, clientX, clientY, 520, 195);
    if (isSonometer) {
      const l = clamp((pt.x - 91) / 7.5, 10, 42);
      setBridgeLcm(Number(l.toFixed(1)));
    } else {
      const l = clamp((pt.y - 30) / 2.2, 10, 60);
      setTubeLenCm(Number(l.toFixed(1)));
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
    if (mode === 'sonometer_mass') {
      const lm = bridgeLcm / 100;
      onCaptureRow({ M: tensionKg, l: Number(lm.toFixed(3)), l2: Number((lm * lm).toFixed(4)) });
    } else if (mode === 'sonometer_freq') {
      onCaptureRow({ f: forkHz, invF: Number((1000 / forkHz).toFixed(2)), l: Number(bridgeLcm.toFixed(1)) });
    } else if (mode === 'resonance_one') {
      const l1Val = lockedL1 ?? Number(tubeLenCm.toFixed(1));
      const l2Val = lockedL2 ?? Number((resInfo.l2Cm ?? 50).toFixed(1));
      const vMeasured = Number((2 * singleForkHz * (Math.abs(l2Val - l1Val) / 100)).toFixed(1));
      onCaptureRow({ fork: singleForkHz, l1: l1Val, l2: l2Val, v: vMeasured });
    } else {
      onCaptureRow({ f: forkHz, invF: Number((1000 / forkHz).toFixed(3)), l: Number(tubeLenCm.toFixed(1)) });
    }
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'sonometer_mass') {
      return [
        {
          id: 'std_wire',
          label: 'Standard Steel (1.2 g/m)',
          labelSi: 'සාමාන්‍ය වානේ (1.2 g/m)',
          active: Math.abs(wireDensity - 0.0012) < 0.0001,
          onSelect: () => setWireDensity(0.0012),
        },
        {
          id: 'thin_wire',
          label: 'Thin Guitar Wire (0.7 g/m)',
          labelSi: 'සිහින් කම්බිය (0.7 g/m)',
          active: Math.abs(wireDensity - 0.0007) < 0.0001,
          onSelect: () => setWireDensity(0.0007),
        },
        {
          id: 'thick_wire',
          label: 'Thick Brass Wire (2.2 g/m)',
          labelSi: 'ඝන පිත්තල කම්බිය (2.2 g/m)',
          active: Math.abs(wireDensity - 0.0022) < 0.0001,
          onSelect: () => setWireDensity(0.0022),
        },
      ];
    }
    if (mode === 'sonometer_freq') {
      return [
        {
          id: 'f256',
          label: 'C-Fork 256 Hz',
          labelSi: 'සරසුල 256 Hz',
          active: forkHz === 256,
          onSelect: () => setForkHz(256),
        },
        {
          id: 'f320',
          label: 'E-Fork 320 Hz',
          labelSi: 'සරසුල 320 Hz',
          active: forkHz === 320,
          onSelect: () => setForkHz(320),
        },
        {
          id: 'f512',
          label: 'C₅-Fork 512 Hz',
          labelSi: 'සරසුල 512 Hz',
          active: forkHz === 512,
          onSelect: () => setForkHz(512),
        },
      ];
    }
    return [
      {
        id: 'room28',
        label: 'Room Air 28°C (348 m/s)',
        labelSi: 'කාමර උෂ්ණ. 28°C (348 m/s)',
        active: airSpeedMs === 348,
        onSelect: () => setAirSpeedMs(348),
      },
      {
        id: 'cool15',
        label: 'Cool Air 15°C (340 m/s)',
        labelSi: 'සිසිල් වාතය 15°C (340 m/s)',
        active: airSpeedMs === 340,
        onSelect: () => setAirSpeedMs(340),
      },
      {
        id: 'warm40',
        label: 'Warm Air 40°C (355 m/s)',
        labelSi: 'උණුසුම් වාතය 40°C (355 m/s)',
        active: airSpeedMs === 355,
        onSelect: () => setAirSpeedMs(355),
      },
    ];
  }, [mode, wireDensity, forkHz, airSpeedMs]);

  const readoutText = resInfo.resonant
    ? isSi
      ? 'අනුනාදය ඇති විය!'
      : 'RESONANCE ACHIEVED!'
    : isSonometer
      ? `${isSi ? 'සේතුව l' : 'Bridge l'} = ${bridgeLcm.toFixed(1)} cm (${isSi ? 'අනුනාදය' : 'Res'} ≈ ${resInfo.exactLcm} cm)`
      : `${isSi ? 'වායු කඳ l' : 'Air Column l'} = ${tubeLenCm.toFixed(1)} cm (l₁ ≈ ${resInfo.exactLcm} cm)`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={
            isSonometer
              ? isSi
                ? 'සොනොමීටරය හා කඩදාසි අශ්වයා අනුනාදය'
                : 'Sonometer & Paper Rider Resonance'
              : isSi
                ? 'සංවෘත වායු කඳ අනුනාද නළය'
                : 'Closed Air Column Resonance Tube'
          }
          hint={
            isSonometer
              ? isSi
                ? 'සේතුව B ඇදගන්න'
                : 'Drag bridge B'
              : isSi
                ? 'ජල මට්ටම ඇදගන්න'
                : 'Drag water level'
          }
          readout={readoutText}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
          pauseLabel={t('lab.pauseWave')}
          playLabel={t('lab.resumeWave')}
        />

        <svg
          ref={svgRef}
          viewBox="0 0 520 195"
          className="h-auto w-full select-none touch-none"
          fill="currentColor"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <defs>
            <linearGradient id="wavWoodGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#b45309" />
              <stop offset="50%" stopColor="#78350f" />
              <stop offset="100%" stopColor="#451a03" />
            </linearGradient>
            <linearGradient id="wavGlassTube" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#334155" stopOpacity="0.4" />
              <stop offset="30%" stopColor="#94a3b8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          {/* Studio Slate Wall + Wooden Lab Benchtop */}
          <rect x="0" y="0" width="520" height="164" fill="#0b1220" />
          <rect x="0" y="164" width="520" height="31" fill="#78350f" fillOpacity="0.65" />
          <line x1="0" y1="164" x2="520" y2="164" stroke="#d97706" strokeWidth="2" />

          {isSonometer ? (
            <>
              <rect x="60" y="120" width="380" height="45" rx="4" fill="url(#wavWoodGrad)" stroke="#d97706" strokeWidth="1.5" />
              <circle cx="250" cy="142" r="12" fill="#271204" stroke="#92400e" strokeWidth="1" />
              <circle cx="456" cy="118" r="10" fill="#64748b" stroke="#cbd5e1" />
              <line x1="466" y1="118" x2="466" y2="165" stroke="#cbd5e1" strokeWidth="2" />
              <g
                className={mode === 'sonometer_mass' ? 'cursor-pointer' : ''}
                onClick={() => {
                  if (mode === 'sonometer_mass') {
                    setTensionKg((m) => (m >= 4 ? 1 : m + 0.5));
                  }
                }}
              >
                <rect x="446" y="160" width="40" height="22" rx="3" fill="#0284c7" stroke="#7dd3fc" strokeWidth="1" />
                <text x="466" y="175" textAnchor="middle" fill="#ffffff" className="font-mono text-[9px] tabular-nums">{tensionKg} kg</text>
              </g>

              <polygon points="85,120 97,120 91,106" fill="#e2e8f0" />
              {(() => {
                const bx = Math.min(410, 91 + bridgeLcm * 7.5);
                const amp = (resInfo.resonant ? 14 : 3 + strikePulse * 7) * Math.sin(phase * (resInfo.resonant ? 3 : 1));
                const midX = (91 + bx) / 2;
                const riderJumpY = resInfo.resonant ? -Math.abs(Math.sin(phase * 2)) * 26 : -strikePulse * 6;
                return (
                  <g>
                    <g className="cursor-ew-resize" onPointerDown={handlePointerDown}>
                      <rect x={bx - 14} y="100" width="28" height="32" fill="transparent" />
                      <polygon points={`${bx - 7},122 ${bx + 7},122 ${bx},105`} fill="#38bdf8" stroke="#bae6fd" strokeWidth="1" />
                      <text x={bx} y="136" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="monospace">
                        ‹B›
                      </text>
                    </g>
                    <path d={`M 91 106 Q ${midX} ${106 + amp} ${bx} 106`} fill="none" stroke="#34d399" strokeWidth="2.5" />
                    <path d={`M 91 106 Q ${midX} ${106 - amp} ${bx} 106`} fill="none" stroke="#34d399" strokeOpacity="0.45" strokeWidth="1.5" />
                    <polygon
                      points={`${midX - 5},${106 + riderJumpY} ${midX},${93 + riderJumpY} ${midX + 5},${106 + riderJumpY}`}
                      fill={resInfo.resonant ? '#f43f5e' : '#fef08a'}
                    />
                    <line x1={bx} y1="106" x2="456" y2="108" stroke="#94a3b8" strokeWidth="1.8" />
                  </g>
                );
              })()}
              <text x="250" y="42" textAnchor="middle" fill="#cbd5e1" className="font-mono text-[11px]">
                {resInfo.resonant
                  ? isSi
                    ? 'ප්‍රතිපෝෂයේදී කඩදාසි අශ්වයා වේගයෙන් ඉවතට විසි වේ!'
                    : 'Paper rider violently thrown off at antinode!'
                  : isSi
                    ? 'කඩදාසි අශ්වයා පනින තෙක් ‹B› සේතුව තිරස්ව ඇදගන්න'
                    : 'Drag bridge ‹B› horizontally until paper rider jumps'}
              </text>
            </>
          ) : (
            <>
              <rect x="235" y="28" width="38" height="150" rx="3" fill="url(#wavGlassTube)" stroke="#cbd5e1" strokeWidth="2" />
              {Array.from({ length: 10 }).map((_, idx) => (
                <line key={idx} x1="227" y1={35 + idx * 14} x2="235" y2={35 + idx * 14} stroke="#94a3b8" strokeWidth="1" />
              ))}
              <g className="cursor-ns-resize" onPointerDown={handlePointerDown}>
                <rect
                  x="237"
                  y={30 + Math.min(138, tubeLenCm * 2.2)}
                  width="34"
                  height={Math.max(8, 146 - Math.min(138, tubeLenCm * 2.2))}
                  fill="#0284c7"
                  fillOpacity="0.55"
                />
                <line
                  x1="232"
                  y1={30 + Math.min(138, tubeLenCm * 2.2)}
                  x2="278"
                  y2={30 + Math.min(138, tubeLenCm * 2.2)}
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                />
                <circle cx="282" cy={30 + Math.min(138, tubeLenCm * 2.2)} r="5" fill="#38bdf8" />
              </g>
              <path
                d={`M 254 30 Q ${254 + (resInfo.resonant ? 14 : 5 + strikePulse * 8) * Math.sin(phase * 2)} ${30 + Math.min(138, tubeLenCm * 2.2) * 0.5} 254 ${30 + Math.min(138, tubeLenCm * 2.2)}`}
                fill="none"
                stroke={resInfo.resonant ? '#34d399' : '#38bdf8'}
                strokeWidth="2"
              />
              {strikePulse > 0.05 && (
                <circle
                  cx="254"
                  cy="16"
                  r={14 + (1 - strikePulse) * 26}
                  fill="none"
                  stroke="#fbbf24"
                  strokeOpacity={strikePulse}
                  strokeWidth="1.8"
                />
              )}
              <path d="M 244 10 L 244 22 Q 254 26 264 22 L 264 10" fill="none" stroke="#f59e0b" strokeWidth="3" />
              <text x="296" y="100" fill="#7dd3fc" className="font-mono text-xs tabular-nums">
                l = {tubeLenCm.toFixed(1)} cm
              </text>
              <text x="296" y="118" fill="#94a3b8" className="font-mono text-[9.5px]">
                {isSi ? 'මට්ටම ඇදගන්න ↕' : 'Drag meniscus ↕'}
              </text>
              {resInfo.resonant && (
                <text x="296" y="138" fill="#34d399" className="font-mono text-xs font-bold">
                  {isSi ? 'ප්‍රබල ධ්වනි අනුනාදයක්!' : 'Loud Acoustic Resonance!'}
                </text>
              )}
            </>
          )}
        </svg>
      </div>

      <LabExampleBar examples={examples} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mode === 'sonometer_mass' && (
          <LabSlider
            label={isSi ? 'ආතති බර M' : 'Tension Mass M'}
            valueText={`${tensionKg} kg`}
            min={1}
            max={4}
            step={0.5}
            value={tensionKg}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setTensionKg(v);
            }}
          />
        )}

        {(mode === 'sonometer_freq' || mode === 'resonance_set') && (
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 flex justify-between text-xs font-medium text-slate-800 dark:text-slate-100">
              <span>{isSi ? 'සරසුල් සංඛ්‍යාතය' : 'Tuning Fork Frequency'}</span>
              <span className="font-mono font-semibold text-[var(--accent-hover)] tabular-nums">{forkHz} Hz</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[256, 320, 384, 426, 480, 512].map((f) => (
                <LabChip
                  key={f}
                  selected={forkHz === f}
                  onClick={() => {
                    onSetInteraction?.('interacted', true);
                    setForkHz(f);
                  }}
                  className="font-mono tabular-nums"
                >
                  {f}
                </LabChip>
              ))}
            </div>
          </div>
        )}

        {isSonometer ? (
          <LabSlider
            label={isSi ? 'සේතු දිග l' : 'Bridge Length l'}
            valueText={`${bridgeLcm.toFixed(1)} cm`}
            min={10}
            max={42}
            step={0.1}
            value={bridgeLcm}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setBridgeLcm(v);
            }}
          />
        ) : (
          <LabSlider
            label={isSi ? 'වායු කඳ දිග l' : 'Air Column Length l'}
            valueText={`${tubeLenCm.toFixed(1)} cm`}
            min={10}
            max={60}
            step={0.1}
            value={tubeLenCm}
            onChange={(v) => {
              onSetInteraction?.('interacted', true);
              setTubeLenCm(v);
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
        </LabButton>
        {isSonometer ? (
          <LabButton variant="emerald" onClick={() => setBridgeLcm(resInfo.exactLcm)}>
            {isSi ? `අනුනාදයට සුසර කරන්න (${resInfo.exactLcm} cm)` : `Tune to Resonance (${resInfo.exactLcm} cm)`}
          </LabButton>
        ) : (
          <>
            <LabButton variant="emerald" onClick={() => setTubeLenCm(resInfo.exactLcm)}>
              {isSi ? `l₁ වෙත යොමු කරන්න (${resInfo.exactLcm} cm)` : `Snap to l₁ (${resInfo.exactLcm} cm)`}
            </LabButton>
            {mode === 'resonance_one' && resInfo.l2Cm !== undefined && (
              <>
                <LabButton variant="emerald" onClick={() => setTubeLenCm(resInfo.l2Cm ?? 50)}>
                  {isSi ? `l₂ වෙත යොමු කරන්න (${resInfo.l2Cm} cm)` : `Snap to l₂ (${resInfo.l2Cm} cm)`}
                </LabButton>
                <LabButton
                  size="xs"
                  variant={lockedL1 !== null ? 'active' : 'secondary'}
                  onClick={() => setLockedL1(Number(tubeLenCm.toFixed(1)))}
                >
                  {lockedL1 !== null ? `l₁ = ${lockedL1} cm` : isSi ? 'l₁ අගුළුලන්න' : 'Lock l₁'}
                </LabButton>
                <LabButton
                  size="xs"
                  variant={lockedL2 !== null ? 'active' : 'secondary'}
                  onClick={() => setLockedL2(Number(tubeLenCm.toFixed(1)))}
                >
                  {lockedL2 !== null ? `l₂ = ${lockedL2} cm` : isSi ? 'l₂ අගුළුලන්න' : 'Lock l₂'}
                </LabButton>
              </>
            )}
          </>
        )}
        <LabButton onClick={() => setRunning((r) => !r)}>
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? t('lab.pauseWave') : t('lab.resumeWave')}
        </LabButton>
        <LabButton
          variant="amber"
          onClick={() => {
            setStrikePulse(1);
            setRunning(true);
            onSetInteraction?.('interacted', true);
          }}
        >
          {isSi ? 'සරසුලට පහර දෙන්න' : 'Strike Tuning Fork'}
        </LabButton>
        <LabButton variant={audioOn ? 'active' : 'secondary'} onClick={() => setAudioOn((v) => !v)}>
          {audioOn ? <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> : <VolumeX className="h-3.5 w-3.5" />}
          {isSi ? `නාදය (${currentFreq} Hz)` : `Tone (${currentFreq} Hz)`}
        </LabButton>
      </div>
    </div>
  );
};
