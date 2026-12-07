import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Droplets, Flame, Plus, Power, RotateCw, Scale, ShieldAlert, ShieldCheck, Thermometer } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { getSvgCoords } from '../svgPointer.ts';
import { useLabRaf } from '../useLabRaf.ts';
import { LabViewportTabs } from '../LabViewportTabs.tsx';
import { ScaleLoupe } from '../ScaleLoupe.tsx';
import { TripleBeamBalance } from '../TripleBeamBalance.tsx';
import {
  createSeededRng,
  quantizeWithNoise,
} from '../../../lib/labSimUtils.ts';
import {
  computeCalorimetrySolid,
  computeLatentVap,
  computeSearlesBar,
} from '../../../lib/labSolvers.ts';
import {
  computeStudentLatentFusion,
  createLatentFusionAttempt,
  simulateLatentFusionWorld,
} from '../../../lib/labThermalModel.ts';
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

export const ThermalGasEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  benchState,
  onSetInteraction,
  onSetInteractions,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'charles');
  const attemptSeed = benchState?.attemptSeed ?? 42;

  // Shared thermal mode states
  const [tempC, setTempC] = useState(40);
  const [coolMin, setCoolMin] = useState(4);
  const [steamG, setSteamG] = useState(5);
  const [solidG, setSolidG] = useState(120);
  const [etherC, setEtherC] = useState(25);
  const [flowMlMin, setFlowMlMin] = useState(2.5);
  const [trueCOverride, setTrueCOverride] = useState<number>(Number(practical.simParams.trueC || 380));
  const [dewOverride, setDewOverride] = useState<number>(Number(practical.simParams.dewC || 22.8));
  const [p30Override, setP30Override] = useState<number>(Number(practical.simParams.p30Kpa || 101.3));
  const [running, setRunning] = useState(true);
  const [timeSec, setTimeSec] = useState(0);
  const [trialCount, setTrialCount] = useState(1);

  // Reference phy-27 (latent_fusion) realistic bench state
  const [lfTheta1, setLfTheta1] = useState(34.0);
  const [lfIceG, setLfIceG] = useState(18.0);
  const [lfBlotted, setLfBlotted] = useState(true);
  const [lfStirred, setLfStirred] = useState(false);
  const [lfMixed, setLfMixed] = useState(false);
  const [lfJacketOn, setLfJacketOn] = useState(true);
  const [meltProgress, setMeltProgress] = useState(0);
  const [loupeStage, setLoupeStage] = useState<'theta1' | 'theta2'>('theta1');
  const [parallaxLevel, setParallaxLevel] = useState(0);
  const [studentLfInput, setStudentLfInput] = useState('');
  const [studentLfStatus, setStudentLfStatus] = useState<'idle' | 'ok' | 'forgot_cc' | 'mismatch'>('idle');

  // Unified Studio Bench state (Balance pan item, animated water pouring, ON/OFF electric kettle/heater, dual-range thermometer)
  const [panTarget, setPanTarget] = useState<'empty' | 'cup_water' | 'final' | 'solid'>('empty');
  const [pourAnim, setPourAnim] = useState(0);
  const [heaterOn, setHeaterOn] = useState(false);
  const [kettleTempC, setKettleTempC] = useState(28);
  const [thermRange, setThermRange] = useState<'0-50' | '0-100'>('0-50');
  const [blindTherm, setBlindTherm] = useState(false);
  const [showBalance, setShowBalance] = useState(true);
  const [verifiedMasses, setVerifiedMasses] = useState<{ mc?: number; mcw?: number; mfinal?: number; msolid?: number }>({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragActiveRef = useRef(false);

  const lfAttempt = useMemo(() => createLatentFusionAttempt(attemptSeed), [attemptSeed]);

  // Reset local engine state cleanly on practical switch or Reset Bench
  useEffect(() => {
    setTempC(40);
    setCoolMin(4);
    setSteamG(5);
    setSolidG(120);
    setEtherC(25);
    setFlowMlMin(2.5);
    setTrueCOverride(Number(practical.simParams.trueC || 380));
    setDewOverride(Number(practical.simParams.dewC || 22.8));
    setP30Override(Number(practical.simParams.p30Kpa || 101.3));
    setRunning(true);
    setTrialCount(1);
    setLfTheta1(34.0);
    setLfIceG(18.0);
    setLfBlotted(true);
    setLfStirred(false);
    setLfMixed(false);
    setLfJacketOn(true);
    setMeltProgress(0);
    setLoupeStage('theta1');
    setParallaxLevel(0);
    setStudentLfInput('');
    setStudentLfStatus('idle');
    setPanTarget('empty');
    setPourAnim(0);
    setHeaterOn(false);
    setKettleTempC(Number(practical.simParams.roomC || 28));
    setThermRange(mode === 'charles' || mode === 'pressure_law' ? '0-100' : '0-50');
    setBlindTherm(false);
    setShowBalance(mode === 'latent_fusion' || mode === 'mixtures_solid' || mode === 'latent_vap');
    setVerifiedMasses({});
  }, [practical.id, practical.simParams, resetSignal, mode]);

  const jacketOn = mode === 'latent_fusion' ? lfJacketOn : true;

  const lfObs = useMemo(() => {
    return simulateLatentFusionWorld(
      {
        attemptSeed,
        calMassG: lfAttempt.calMassG,
        calSpecHeatJkgK: lfAttempt.calSpecHeatJkgK,
        waterMassG: lfAttempt.waterMassG,
        roomTempC: lfAttempt.roomTempC,
        dewPointC: lfAttempt.dewPointC,
        initialWaterC: lfTheta1,
        iceAddedG: lfIceG,
        iceBlotted: lfBlotted,
        jacketOn,
        stirred: lfStirred,
        parallaxOffsetDegC: parallaxLevel * 0.25,
      },
      lfAttempt.trueLfKjKg
    );
  }, [attemptSeed, lfAttempt, lfTheta1, lfIceG, lfBlotted, jacketOn, lfStirred, parallaxLevel]);

  // Sync phy-27 interactions into WorkbenchShell context so Guided steps & Sandbox rules react immediately
  useEffect(() => {
    if (mode !== 'latent_fusion' || !onSetInteractions) return;
    onSetInteractions({
      theta1: lfTheta1,
      theta2: lfObs.theta2ObservedC,
      iceBlotted: lfBlotted,
      stirred: lfStirred,
      iceMixed: lfMixed,
      heatCompensated: lfObs.heatCompensated,
      parallaxOffset: parallaxLevel * 0.25,
      jacketPlaced: lfJacketOn,
      theta1Read: loupeStage === 'theta1' || lfMixed,
      theta2Read: lfMixed && loupeStage === 'theta2',
    });
  }, [
    mode,
    onSetInteractions,
    lfTheta1,
    lfObs.theta2ObservedC,
    lfObs.heatCompensated,
    lfBlotted,
    lfStirred,
    lfMixed,
    lfJacketOn,
    parallaxLevel,
    loupeStage,
  ]);

  // Smooth melting, pouring & electric kettle heating animations respecting document.hidden & reduced-motion
  useLabRaf(running, (dt) => {
    setTimeSec((s) => (s + dt) % 600);
    if (mode === 'latent_fusion' && lfMixed) {
      setMeltProgress((p) => (p < 1 ? Math.min(1, p + dt * 0.65) : 1));
    }
    if (pourAnim > 0 && pourAnim < 1) {
      setPourAnim((p) => (p + dt * 1.15 >= 1 ? 1 : p + dt * 1.15));
    }
    if (heaterOn) {
      if (mode === 'charles' || mode === 'pressure_law') {
        setTempC((cur) => (cur < 90 ? Number(Math.min(90, cur + dt * 6).toFixed(1)) : 90));
      } else {
        setKettleTempC((cur) => (cur < 100 ? Number(Math.min(100, cur + dt * 12).toFixed(1)) : 100));
      }
    }
  });

  const l0Cm = Number(practical.simParams.l0Cm || 16.4);
  const p30Kpa = p30Override;
  const dewC = dewOverride;
  const roomC = Number(practical.simParams.roomC || 28);
  const trueC = trueCOverride;

  const res = useMemo(() => {
    const rng = createSeededRng(`${practical.id}-${attemptSeed}-${tempC}-${coolMin}-${solidG}-${steamG}-${etherC}-${flowMlMin}`);
    if (mode === 'charles') {
      const ideal = l0Cm * (1 + tempC / 273.15);
      const lenCm = quantizeWithNoise(rng, ideal, 0.05, 0.35);
      return { lenCm };
    }
    if (mode === 'pressure_law') {
      const ideal = p30Kpa * ((273.15 + tempC) / 303.15);
      const pKpa = quantizeWithNoise(rng, ideal, 0.1, 0.45);
      return { pKpa };
    }
    if (mode === 'mixtures_solid') {
      const sol = computeCalorimetrySolid({ solidG, trueC, roomC });
      const theta3Noisy = quantizeWithNoise(rng, sol.theta3, 0.1, 0.4);
      const csDerived = computeCalorimetrySolid({
        solidG,
        trueC,
        roomC,
      }).derivedCs;
      return { theta3: theta3Noisy, cs: csDerived };
    }
    if (mode === 'cooling') {
      const wIdeal = 28 + 37 * Math.exp(-0.075 * coolMin);
      const lIdeal = 28 + 37 * Math.exp(-0.125 * coolMin);
      return {
        tempW: quantizeWithNoise(rng, wIdeal, 0.1, 0.4),
        tempL: quantizeWithNoise(rng, lIdeal, 0.1, 0.4),
      };
    }
    if (mode === 'latent_fusion') {
      const curTheta = lfMixed
        ? Number((lfObs.theta1ObservedC - (lfObs.theta1ObservedC - lfObs.theta2ObservedC) * meltProgress).toFixed(1))
        : lfObs.theta1ObservedC;
      return {
        theta2: curTheta,
        Lf: lfObs.studentExpectedLfKjKg,
      };
    }
    if (mode === 'latent_vap') {
      const trueLv = Number(practical.simParams.trueL || 2260);
      const vap = computeLatentVap({ steamG, trueLv, roomC });
      const theta2Noisy = quantizeWithNoise(rng, vap.theta2, 0.2, 0.35);
      return { theta2: theta2Noisy, Lv: vap.derivedLv };
    }
    if (mode === 'dew_point') {
      const misted = etherC <= dewC;
      const svp = (tC: number) => 0.6108 * Math.exp((17.27 * tC) / (tC + 237.3));
      const rh = Number(((svp(dewC) / svp(roomC)) * 100).toFixed(1));
      return { misted, rh };
    }
    const trueK = Number(practical.simParams.trueK || 385);
    const searle = computeSearlesBar({ flowMlMin, trueK });
    const dTwNoisy = quantizeWithNoise(rng, searle.dTwater, 0.1, 0.35);
    return { dTbar: searle.dTbar, dTwater: dTwNoisy, k: searle.derivedK };
  }, [
    practical.id,
    practical.simParams,
    attemptSeed,
    mode,
    l0Cm,
    tempC,
    p30Kpa,
    solidG,
    trueC,
    roomC,
    coolMin,
    lfMixed,
    lfObs.theta1ObservedC,
    lfObs.theta2ObservedC,
    lfObs.studentExpectedLfKjKg,
    meltProgress,
    steamG,
    etherC,
    dewC,
    flowMlMin,
  ]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const pt = getSvgCoords(svgRef.current, clientX, clientY, 540, 205);
    const fracY = clamp((165 - pt.y) / 110, 0, 1);
    const fracX = clamp((pt.x - 135) / 250, 0, 1);

    onSetInteraction?.('interacted', true);
    if (mode === 'charles' || mode === 'pressure_law') {
      setTempC(Math.round((30 + fracY * 60) / 5) * 5);
    } else if (mode === 'dew_point') {
      setEtherC(Number((18 + fracY * 10).toFixed(1)));
    } else if (mode === 'cooling') {
      setCoolMin(Math.round((fracX * 16) / 2) * 2);
    } else if (mode === 'mixtures_solid') {
      setSolidG(Math.round((80 + fracX * 80) / 10) * 10);
    } else if (mode === 'latent_fusion') {
      setLfIceG(Math.round((10 + fracX * 16) / 1) * 1);
      setLfMixed(false);
      setMeltProgress(0);
    } else if (mode === 'latent_vap') {
      setSteamG(Number((Math.round((3 + fracX * 4) * 2) / 2).toFixed(1)));
    } else if (mode === 'searles') {
      setFlowMlMin(Number((Math.round((1.5 + fracY * 2.5) * 2) / 2).toFixed(1)));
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

  const handleCheckStudentLf = () => {
    const parsed = Number(studentLfInput.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setStudentLfStatus('mismatch');
      return;
    }
    const expected = lfObs.studentExpectedLfKjKg;
    const withoutCc = computeStudentLatentFusion(
      0,
      lfObs.waterMassWeighedG,
      lfAttempt.calSpecHeatJkgK,
      lfObs.theta1ObservedC,
      lfObs.theta2ObservedC,
      lfObs.mIceWeighedG
    );
    if (Math.abs(parsed - expected) <= 9) {
      setStudentLfStatus('ok');
      return;
    }
    if (Math.abs(parsed - withoutCc) <= 9) {
      setStudentLfStatus('forgot_cc');
      return;
    }
    setStudentLfStatus('mismatch');
  };

  const handleMixIce = () => {
    setLfMixed(true);
    setMeltProgress(0.05);
    setLoupeStage('theta2');
    setStudentLfStatus('idle');
    onSetInteraction?.('interacted', true);
  };

  const handleCapture = () => {
    onSetInteraction?.('interacted', true);
    if (mode === 'charles') {
      onCaptureRow({ T: tempC, l: res.lenCm ?? 18 });
    } else if (mode === 'pressure_law') {
      onCaptureRow({ T: tempC, p: res.pKpa ?? 105 });
    } else if (mode === 'mixtures_solid') {
      onCaptureRow({ trial: String(trialCount), ms: solidG, theta3: res.theta3 ?? 32, cs: res.cs ?? 380 });
      setTrialCount((c) => c + 1);
    } else if (mode === 'cooling') {
      onCaptureRow({ time: coolMin, tempW: res.tempW ?? 55, tempL: res.tempL ?? 48 });
    } else if (mode === 'latent_fusion') {
      const parsedStudent = Number(studentLfInput.trim());
      const loggedLf =
        Number.isFinite(parsedStudent) && parsedStudent > 50
          ? Number(parsedStudent.toFixed(1))
          : lfObs.studentExpectedLfKjKg;
      onCaptureRow({
        trial: String(trialCount),
        mIce: lfObs.mIceWeighedG,
        theta2: lfObs.theta2ObservedC,
        Lf: loggedLf,
      });
      setTrialCount((c) => c + 1);
    } else if (mode === 'latent_vap') {
      onCaptureRow({ trial: String(trialCount), mSteam: steamG, theta2: res.theta2 ?? 43, Lv: res.Lv ?? 2260 });
      setTrialCount((c) => c + 1);
    } else if (mode === 'dew_point') {
      onCaptureRow({
        roomT: roomC,
        t1: Number((dewC - 0.3).toFixed(1)),
        t2: Number((dewC + 0.3).toFixed(1)),
        rh: res.rh ?? 73.5,
      });
    } else {
      onCaptureRow({
        flow: flowMlMin,
        dTbar: res.dTbar ?? 23,
        dTwater: res.dTwater ?? 11.4,
        k: res.k ?? 385,
      });
    }
  };

  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'latent_fusion') {
      return [
        {
          id: 'ideal_nie',
          label: 'Ideal NIE Setup (34 °C, 18 g Dry Ice)',
          labelSi: 'නිවැරදි NIE සැකසුම (34 °C, 18 g වියළි අයිස්)',
          active: Math.abs(lfTheta1 - 34) < 0.6 && lfIceG === 18 && lfBlotted,
          onSelect: () => {
            setLfTheta1(34);
            setLfIceG(18);
            setLfBlotted(true);
            setParallaxLevel(0);
            setLfMixed(false);
            setMeltProgress(0);
          },
        },
        {
          id: 'wet_ice_demo',
          label: 'Wet Ice Error Demo',
          labelSi: 'තෙත් අයිස් දෝෂ උදාහරණය',
          active: !lfBlotted,
          onSelect: () => {
            setLfTheta1(34);
            setLfIceG(18);
            setLfBlotted(false);
            setLfStirred(true);
            setLfMixed(true);
            setMeltProgress(1);
            setLoupeStage('theta2');
          },
        },
        {
          id: 'dew_demo',
          label: 'Too Much Ice (Dew Condensation)',
          labelSi: 'අධික අයිස් (තුෂාර ඝනීභවනය)',
          active: lfIceG >= 25 && lfTheta1 <= 30,
          onSelect: () => {
            setLfTheta1(29);
            setLfIceG(25);
            setLfBlotted(true);
            setLfStirred(true);
            setLfMixed(true);
            setMeltProgress(1);
            setLoupeStage('theta2');
          },
        },
      ];
    }
    if (mode === 'mixtures_solid') {
      return [
        {
          id: 'brass',
          label: 'Brass (c = 380 J/kgK)',
          labelSi: 'පිත්තල (c = 380)',
          active: trueC === 380,
          onSelect: () => setTrueCOverride(380),
        },
        {
          id: 'copper',
          label: 'Copper (c = 390 J/kgK)',
          labelSi: 'තඹ (c = 390)',
          active: trueC === 390,
          onSelect: () => setTrueCOverride(390),
        },
        {
          id: 'alu',
          label: 'Aluminium (c = 900 J/kgK)',
          labelSi: 'ඇලුමිනියම් (c = 900)',
          active: trueC === 900,
          onSelect: () => setTrueCOverride(900),
        },
      ];
    }
    if (mode === 'dew_point') {
      return [
        {
          id: 'humid',
          label: 'Humid Day (Dew 24.5°C)',
          labelSi: 'තෙත් දිනය (තුෂාර 24.5°C)',
          active: Math.abs(dewC - 24.5) < 0.1,
          onSelect: () => {
            setDewOverride(24.5);
            setEtherC(25.2);
          },
        },
        {
          id: 'std_dew',
          label: 'Standard (Dew 22.8°C)',
          labelSi: 'සාමාන්‍ය (තුෂාර 22.8°C)',
          active: Math.abs(dewC - 22.8) < 0.1,
          onSelect: () => {
            setDewOverride(22.8);
            setEtherC(24);
          },
        },
        {
          id: 'dry',
          label: 'Dry Day (Dew 19.2°C)',
          labelSi: 'වියළි දිනය (තුෂාර 19.2°C)',
          active: Math.abs(dewC - 19.2) < 0.1,
          onSelect: () => {
            setDewOverride(19.2);
            setEtherC(22);
          },
        },
      ];
    }
    if (mode === 'pressure_law') {
      return [
        {
          id: 'sea',
          label: 'Sea Level (101.3 kPa)',
          labelSi: 'මුහුදු මට්ටම (101.3 kPa)',
          active: Math.abs(p30Kpa - 101.3) < 0.5,
          onSelect: () => setP30Override(101.3),
        },
        {
          id: 'hill',
          label: 'Nuwara Eliya (81.0 kPa)',
          labelSi: 'නුවරඑළිය (81.0 kPa)',
          active: Math.abs(p30Kpa - 81) < 0.5,
          onSelect: () => setP30Override(81.0),
        },
      ];
    }
    return [
      {
        id: 'low',
        label: 'Low Setting',
        labelSi: 'අඩු මට්ටම',
        onSelect: () => {
          setTempC(35);
          setCoolMin(2);
          setSteamG(3.5);
          setFlowMlMin(2.0);
        },
      },
      {
        id: 'mid',
        label: 'Mid Setting',
        labelSi: 'මධ්‍යම මට්ටම',
        onSelect: () => {
          setTempC(60);
          setCoolMin(8);
          setSteamG(5);
          setFlowMlMin(2.5);
        },
      },
      {
        id: 'high',
        label: 'High Setting',
        labelSi: 'ඉහළ මට්ටම',
        onSelect: () => {
          setTempC(85);
          setCoolMin(14);
          setSteamG(6.5);
          setFlowMlMin(3.5);
        },
      },
    ];
  }, [mode, lfTheta1, lfIceG, lfBlotted, trueC, dewC, p30Kpa]);

  const currentTemp =
    mode === 'cooling'
      ? res.tempW ?? 55
      : mode === 'mixtures_solid'
        ? res.theta3 ?? 32
        : mode === 'latent_fusion'
          ? res.theta2 ?? lfTheta1
          : mode === 'latent_vap'
            ? res.theta2 ?? 43
            : mode === 'dew_point'
              ? etherC
              : tempC;
  const mercuryTopY = clamp(128 - (currentTemp / 100) * 86, 36, 128);

  const readoutText =
    mode === 'charles'
      ? `θ = ${tempC} °C · l = ${res.lenCm} cm`
      : mode === 'pressure_law'
        ? `θ = ${tempC} °C · P = ${res.pKpa} kPa`
        : mode === 'mixtures_solid'
          ? `m_s = ${solidG} g · θ₃ = ${res.theta3} °C`
          : mode === 'cooling'
            ? `t = ${coolMin} min · W ${res.tempW}°C · L ${res.tempL}°C`
            : mode === 'latent_fusion'
              ? `θ₁ = ${lfObs.theta1ObservedC}°C · m_ice = ${lfObs.mIceWeighedG}g · θ₂ = ${lfMixed ? lfObs.theta2ObservedC.toFixed(1) : '—'}°C`
              : mode === 'latent_vap'
                ? `${isSi ? 'හුමාලය' : 'Steam'} = ${steamG} g · θ₂ = ${res.theta2} °C`
                : mode === 'dew_point'
                  ? `θ = ${etherC.toFixed(1)} °C · ${res.misted ? (isSi ? 'පින්න දිස්වේ' : 'MISTED') : (isSi ? 'පැහැදිලියි' : 'Clear')} · RH = ${res.rh}%`
                  : `${isSi ? 'ප්‍රවාහය' : 'Flow'} = ${flowMlMin} cm³/s · ΔT = ${res.dTwater} °C`;

  const stirrerBob = mode === 'latent_fusion' && !lfStirred ? 0 : Math.sin(timeSec * 4) * 9;

  const kettleOrSteamActive = heaterOn && (mode === 'charles' || mode === 'pressure_law' || mode === 'mixtures_solid' || mode === 'latent_vap');
  const stageNode = (
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? 'තාප භෞතික හා වායු නියම උපකරණ' : 'Thermal Physics & Gas Law Apparatus'}
          hint={t('lab.dragHint')}
          readout={readoutText}
          running={running}
          onToggleRun={() => setRunning((r) => !r)}
          pauseLabel={t('lab.pauseHeat')}
          playLabel={t('lab.resumeHeat')}
        />

        <svg
          ref={svgRef}
          viewBox="0 0 540 225"
          fill="currentColor"
          className="h-auto w-full select-none touch-none"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Studio Lab Backdrop: Slate Wall + Warm Wooden Workbench Surface */}
          <defs>
            <linearGradient id="thermalWallGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0b1220" />
              <stop offset="100%" stopColor="#162238" />
            </linearGradient>
            <linearGradient id="thermalBenchWood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#92400e" />
              <stop offset="40%" stopColor="#78350f" />
              <stop offset="100%" stopColor="#451a03" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="540" height="178" fill="url(#thermalWallGrad)" />
          <rect x="0" y="178" width="540" height="47" fill="url(#thermalBenchWood)" />
          <line x1="0" y1="178" x2="540" y2="178" stroke="#d97706" strokeWidth="2.2" />
          <line x1="0" y1="194" x2="540" y2="194" stroke="#92400e" strokeOpacity="0.45" strokeWidth="1" />

          {(mode === 'charles' || mode === 'pressure_law') && (
            <>
              <rect
                x="135"
                y="54"
                width="250"
                height="118"
                rx="6"
                fill="#0284c7"
                fillOpacity="0.24"
                stroke="#38bdf8"
                strokeWidth="2"
                className="cursor-ns-resize"
                onPointerDown={handlePointerDown}
              />
              {[0, 1, 2, 3, 4].map((idx) => {
                const bx = 160 + idx * 48 + Math.sin(timeSec * 2 + idx) * 5;
                const by = 165 - ((timeSec * (26 + idx * 5) + idx * 24) % 98);
                return <circle key={idx} cx={bx} cy={by} r={2.2 + (idx % 2)} fill="#7dd3fc" fillOpacity="0.45" className="pointer-events-none" />;
              })}
              <line x1="150" y1="180" x2="370" y2="180" stroke="#f97316" strokeWidth="3" />
              {[0, 1, 2, 3, 4].map((idx) => {
                const fx = 175 + idx * 42;
                const fh = 8 + Math.sin(timeSec * 8 + idx) * 2.5;
                return <polygon key={idx} points={`${fx - 5},180 ${fx + 5},180 ${fx},${180 - fh}`} fill="#fb923c" />;
              })}

              {mode === 'charles' ? (
                <>
                  <rect x="252" y="24" width="16" height="138" rx="3" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.5" />
                  <rect
                    x="254"
                    y={clamp(160 - (res.lenCm ?? 18) * 5.0, 34, 148)}
                    width="12"
                    height={clamp((res.lenCm ?? 18) * 5.0, 10, 126)}
                    fill="#38bdf8"
                    fillOpacity="0.18"
                  />
                  <rect
                    x="253"
                    y={clamp(155 - (res.lenCm ?? 18) * 5.0, 30, 145)}
                    width="14"
                    height="9"
                    rx="2"
                    fill="#fbbf24"
                    className="cursor-ns-resize"
                    onPointerDown={handlePointerDown}
                  />
                  <text x="278" y={clamp(162 - (res.lenCm ?? 18) * 5.0, 38, 152)} fill="#fcd34d" fontSize="10.5" fontFamily="monospace">
                    H₂SO₄ · l = {res.lenCm} cm
                  </text>
                  <text x="260" y="196" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="monospace">
                    {isSi ? `ජල තාපකය ඇදගන්න ↕ (${tempC} °C)` : `Drag water bath ↕ (${tempC} °C)`}
                  </text>
                </>
              ) : (
                <>
                  <circle cx="240" cy="112" r="36" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" className="cursor-ns-resize" onPointerDown={handlePointerDown} />
                  <polyline points="240,76 240,52 365,52" fill="none" stroke="#94a3b8" strokeWidth="3" />
                  <circle cx="402" cy="64" r="36" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
                  {[...Array(7)].map((_, idx) => {
                    const ang = ((-135 + idx * 45) * Math.PI) / 180;
                    return (
                      <line
                        key={idx}
                        x1={402 + Math.cos(ang) * 26}
                        y1={64 + Math.sin(ang) * 26}
                        x2={402 + Math.cos(ang) * 32}
                        y2={64 + Math.sin(ang) * 32}
                        stroke="#64748b"
                        strokeWidth="1.5"
                      />
                    );
                  })}
                  <line
                    x1="402"
                    y1="64"
                    x2={402 + Math.cos(((-135 + clamp(((res.pKpa ?? 101) - 75) * 3.8, 0, 270)) * Math.PI) / 180) * 24}
                    y2={64 + Math.sin(((-135 + clamp(((res.pKpa ?? 101) - 75) * 3.8, 0, 270)) * Math.PI) / 180) * 24}
                    stroke="#f43f5e"
                    strokeWidth="2.5"
                  />
                  <circle cx="402" cy="64" r="3.5" fill="#e2e8f0" />
                  <text x="402" y="116" textAnchor="middle" fill="#7dd3fc" fontSize="10.5" fontFamily="monospace">
                    {res.pKpa} kPa
                  </text>
                </>
              )}
            </>
          )}

          {(mode === 'mixtures_solid' || mode === 'cooling' || mode === 'latent_fusion' || mode === 'latent_vap') && (
            <>
              {/* Wooden Insulating Jacket */}
              {jacketOn ? (
                <rect
                  x="175"
                  y="52"
                  width="160"
                  height="122"
                  rx="8"
                  fill="#451a03"
                  fillOpacity="0.6"
                  stroke="#b45309"
                  strokeWidth="2.2"
                  className="cursor-ew-resize"
                  onPointerDown={handlePointerDown}
                />
              ) : (
                <rect
                  x="175"
                  y="52"
                  width="160"
                  height="122"
                  rx="8"
                  fill="none"
                  stroke="#ef4444"
                  strokeDasharray="5 4"
                  strokeWidth="1.5"
                  className="cursor-ew-resize"
                  onPointerDown={handlePointerDown}
                />
              )}
              {/* Copper Calorimeter Vessel */}
              <rect x="192" y="64" width="126" height="102" rx="4" fill="#1e293b" stroke="#d97706" strokeWidth="2.2" className="pointer-events-none" />
              <rect x="196" y="84" width="118" height="78" rx="3" fill="#0284c7" fillOpacity="0.48" className="pointer-events-none" />

              {/* Outer wall dew condensation droplets when cooled below dew point */}
              {mode === 'latent_fusion' && lfMixed && lfObs.dewCondensed && (
                <g className="pointer-events-none">
                  {[72, 92, 114, 138, 152].map((dy, i) => (
                    <React.Fragment key={dy}>
                      <circle cx={190} cy={dy + (i % 2) * 3} r="2.2" fill="#bae6fd" fillOpacity="0.85" />
                      <circle cx={320} cy={dy - (i % 2) * 3} r="2.2" fill="#bae6fd" fillOpacity="0.85" />
                    </React.Fragment>
                  ))}
                  <text x="166" y="112" textAnchor="end" fill="#fb7185" fontSize="9.5" fontFamily="monospace">
                    {isSi ? 'තුෂාර බිඳිති!' : 'DEW MIST!'}
                  </text>
                </g>
              )}

              {/* Copper Stirrer */}
              <line x1="226" y1={42 + stirrerBob} x2="226" y2={138 + stirrerBob} stroke="#cbd5e1" strokeWidth="2" />
              <ellipse cx="226" cy={138 + stirrerBob} rx="16" ry="3" fill="none" stroke="#cbd5e1" strokeWidth="2" />

              {mode === 'mixtures_solid' && <rect x="275" y="132" width="24" height="20" rx="3" fill="#d97706" stroke="#fde047" strokeWidth="1.5" />}
              {mode === 'latent_fusion' && (
                <g opacity={lfMixed ? Math.max(0.18, 1 - meltProgress * 0.8) : 0.92}>
                  {(() => {
                    const scale = lfMixed ? Math.max(0.25, 1 - meltProgress * 0.75) : 1;
                    const cx = 286;
                    const cy = 94;
                    const w = 18 * scale;
                    const h = 14 * scale;
                    return (
                      <>
                        <rect
                          x={cx - w / 2}
                          y={cy - h / 2}
                          width={w}
                          height={h}
                          rx="3"
                          fill="#e0f2fe"
                          stroke={lfBlotted ? '#7dd3fc' : '#38bdf8'}
                          strokeWidth="1.6"
                        />
                        {!lfBlotted && (
                          <circle cx={cx} cy={cy + h / 2 + 5} r="2.5" fill="#38bdf8" />
                        )}
                      </>
                    );
                  })()}
                </g>
              )}
              {(mode === 'latent_vap' || mode === 'cooling') && (
                <g>
                  {[0, 1, 2].map((idx) => (
                    <path
                      key={idx}
                      d={`M ${245 + idx * 18} ${80 - ((timeSec * 22 + idx * 14) % 34)} Q ${250 + idx * 18} ${70 - ((timeSec * 22 + idx * 14) % 34)} ${242 + idx * 18} ${60 - ((timeSec * 22 + idx * 14) % 34)}`}
                      fill="none"
                      stroke="#cbd5e1"
                      strokeOpacity="0.45"
                      strokeWidth="1.6"
                    />
                  ))}
                </g>
              )}

              {/* Thermometer Stem */}
              <rect x="255" y="24" width="10" height="114" rx="5" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
              <rect x="258" y={mercuryTopY} width="4" height={134 - mercuryTopY} fill="#ef4444" />
              <circle cx="260" cy="136" r="8" fill="#ef4444" />
              <text x="348" y="88" fill="#34d399" fontSize="11" fontFamily="monospace">
                {currentTemp.toFixed(1)} °C
              </text>
              <text x="348" y="106" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                {mode === 'latent_fusion'
                  ? jacketOn
                    ? (isSi ? 'ආවරණය: ඇත' : 'Jacket: ON')
                    : (isSi ? 'ආවරණය: නැත!' : 'Jacket: OFF!')
                  : null}
              </text>

              {/* Animated Pouring Beaker Stream when pouring water into calorimeter */}
              {pourAnim > 0 && pourAnim < 1 && (
                <g className="pointer-events-none">
                  <g transform={`translate(${108 - pourAnim * 10}, ${38}) rotate(${36 * Math.sin(pourAnim * Math.PI)})`}>
                    <rect x="-18" y="-20" width="36" height="44" rx="4" fill="#0ea5e9" fillOpacity="0.28" stroke="#7dd3fc" strokeWidth="1.8" />
                    <rect x="-15" y="-2" width="30" height="24" rx="2" fill="#38bdf8" fillOpacity="0.65" />
                  </g>
                  <path
                    d={`M 122 48 Q 186 58 232 ${95 + (1 - pourAnim) * 18}`}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeOpacity="0.85"
                  />
                </g>
              )}

              {/* Electric Kettle / Heater Stand on Right Side of Studio Bench */}
              {(mode === 'mixtures_solid' || mode === 'latent_vap') && (
                <g className="cursor-pointer" onClick={() => setHeaterOn((h) => !h)}>
                  {/* Tripod Stand */}
                  <line x1="418" y1="138" x2="404" y2="178" stroke="#94a3b8" strokeWidth="2.5" />
                  <line x1="472" y1="138" x2="486" y2="178" stroke="#94a3b8" strokeWidth="2.5" />
                  <rect x="412" y="134" width="66" height="5" rx="2" fill="#64748b" />
                  {/* Electric Kettle / Boiler Body */}
                  <rect x="420" y="66" width="50" height="68" rx="6" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1.8" />
                  <rect x="424" y="84" width="42" height="46" rx="3" fill={kettleOrSteamActive ? '#f97316' : '#0284c7'} fillOpacity="0.38" />
                  {/* Kettle Handle & Spout */}
                  <path d="M 470 78 L 484 78 L 484 114 L 470 114" fill="none" stroke="#94a3b8" strokeWidth="3" />
                  <polygon points="420,76 408,70 420,86" fill="#7dd3fc" />
                  {/* Boiling Bubbles & Steam when Heater ON */}
                  {kettleOrSteamActive && (
                    <g>
                      {[0, 1, 2].map((idx) => (
                        <circle
                          key={idx}
                          cx={432 + idx * 12}
                          cy={124 - ((timeSec * 36 + idx * 18) % 36)}
                          r="2.4"
                          fill="#fde047"
                          fillOpacity="0.8"
                        />
                      ))}
                      <path
                        d={`M 438 ${60 - (timeSec * 14) % 16} Q 446 ${48 - (timeSec * 14) % 16} 440 ${38 - (timeSec * 14) % 16}`}
                        fill="none"
                        stroke="#e2e8f0"
                        strokeOpacity="0.6"
                        strokeWidth="1.8"
                      />
                    </g>
                  )}
                  {/* Tactile ON/OFF Toggle Badge on Bench */}
                  <rect
                    x="414"
                    y="152"
                    width="62"
                    height="20"
                    rx="4"
                    fill={heaterOn ? '#dc2626' : '#1e293b'}
                    stroke={heaterOn ? '#fca5a5' : '#64748b'}
                    strokeWidth="1.2"
                  />
                  <text x="445" y="165" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="bold" fontFamily="monospace">
                    {heaterOn ? 'HEATER ON' : 'HEATER OFF'}
                  </text>
                  <text x="445" y="54" textAnchor="middle" fill={heaterOn ? '#fb923c' : '#94a3b8'} fontSize="10" fontFamily="monospace">
                    {kettleTempC.toFixed(0)} °C
                  </text>
                </g>
              )}

              <text x="270" y="206" textAnchor="middle" fill="#fde68a" fontSize="10.5" fontFamily="monospace">
                {isSi ? 'කැලරිමීටරය හරහා ↔ ඇදගන්න · තාපකය ක්ලික් කරන්න' : 'Drag calorimeter ↔ or toggle Heater ON/OFF on the bench'}
              </text>
            </>
          )}

          {mode === 'dew_point' && (
            <>
              <rect
                x="185"
                y="42"
                width="170"
                height="128"
                rx="10"
                fill={res.misted ? '#cbd5e1' : '#1e293b'}
                fillOpacity={res.misted ? 0.42 : 0.9}
                stroke="#e2e8f0"
                strokeWidth="2.5"
                className="cursor-ns-resize"
                onPointerDown={handlePointerDown}
              />
              {[0, 1, 2, 3].map((idx) => (
                <circle
                  key={idx}
                  cx={210 + idx * 36}
                  cy={152 - ((timeSec * 35 + idx * 22) % 85)}
                  r="2.4"
                  fill={res.misted ? '#334155' : '#38bdf8'}
                  fillOpacity="0.6"
                  className="pointer-events-none"
                />
              ))}
              {res.misted && (
                <ellipse cx="270" cy="106" rx="64" ry="38" fill="#f8fafc" fillOpacity={0.35 + Math.sin(timeSec * 2) * 0.08} className="pointer-events-none" />
              )}
              <text x="270" y="102" textAnchor="middle" fill={res.misted ? '#0f172a' : '#7dd3fc'} fontSize="11.5" fontWeight="bold" fontFamily="monospace" className="pointer-events-none">
                {res.misted
                  ? isSi
                    ? 'රිදී පෘෂ්ඨය මත පින්න බැඳී ඇත'
                    : 'SILVERED SURFACE TARNISHED'
                  : isSi
                    ? 'ඔප දැමූ පෘෂ්ඨය පැහැදිලියි'
                    : 'POLISHED MIRROR CLEAR'}
              </text>
              <text x="270" y="128" textAnchor="middle" fill={res.misted ? '#1e293b' : '#fcd34d'} fontSize="11" fontFamily="monospace" className="pointer-events-none">
                θ = {etherC.toFixed(1)} °C · {isSi ? 'තුෂාර' : 'Dew'} = {dewC} °C
              </text>
              <text x="270" y="190" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                {isSi ? `ඊතර් සිසිල් කිරීමට ↕ ඇදගන්න (RH = ${res.rh}%)` : `Drag mirror ↕ to cool ether (RH = ${res.rh}%)`}
              </text>
            </>
          )}

          {mode === 'searles' && (
            <>
              <rect x="115" y="88" width="290" height="32" rx="4" fill="#b45309" stroke="#f59e0b" strokeWidth="2" />
              <rect x="75" y="68" width="44" height="72" rx="4" fill="#ef4444" fillOpacity="0.45" stroke="#fca5a5" strokeWidth="1.5" />
              <rect
                x="401"
                y="68"
                width="48"
                height="72"
                rx="4"
                fill="#0284c7"
                fillOpacity="0.45"
                stroke="#7dd3fc"
                strokeWidth="1.5"
                className="cursor-ns-resize"
                onPointerDown={handlePointerDown}
              />
              {[0, 1, 2].map((idx) => {
                const hx = 130 + ((timeSec * 55 + idx * 90) % 260);
                return <circle key={idx} cx={hx} cy="104" r="3.5" fill="#fde047" fillOpacity="0.85" />;
              })}
              <circle cx="425" cy={142 + ((timeSec * flowMlMin * 16) % 34)} r="3" fill="#38bdf8" />
              <text x="260" y="66" textAnchor="middle" fill="#fcd34d" fontSize="11" fontFamily="monospace">
                {isSi ? 'පරිවරණය කළ තඹ දණ්ඩ · Δθ = 23.0 °C' : 'Lagged Copper Bar · Δθ = 23.0 °C across d = 10 cm'}
              </text>
              <text x="260" y="186" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                {isSi ? `ප්‍රවාහය වෙනස් කිරීමට නිල් දඟරය ↕ ඇදගන්න (${flowMlMin} cm³/s)` : `Drag blue coil ↕ to vary flow (${flowMlMin} cm³/s)`}
              </text>
            </>
          )}
        </svg>
      </div>
  );

  const can3d = mode === 'latent_fusion' || mode === 'mixtures_solid' || mode === 'cooling';
  return (
    <div className="space-y-4">
      {can3d ? (
        <LabViewportTabs
          preset="calorimeter_3d"
          accentColor={currentTemp > 45 ? 0xf97316 : 0x38bdf8}
          jacketOn={jacketOn}
          caption3d={readoutText}
        >
          {stageNode}
        </LabViewportTabs>
      ) : (
        stageNode
      )}

      <LabExampleBar examples={examples} />

      {mode === 'latent_fusion' ? (
        <div className="space-y-3">
          {/* Controls Row */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <LabSlider
              label={isSi ? 'ආරම්භක ජල උෂ්ණත්වය θ₁' : 'Initial Water Temp θ₁'}
              valueText={`${lfTheta1.toFixed(1)} °C`}
              min={26}
              max={40}
              step={0.5}
              value={lfTheta1}
              onChange={(v) => {
                setLfTheta1(v);
                setLfMixed(false);
                setMeltProgress(0);
                setLoupeStage('theta1');
                onSetInteraction?.('interacted', true);
              }}
            />
            <LabSlider
              label={isSi ? 'එක් කරන අයිස් ස්කන්ධය' : 'Crushed Ice Added'}
              valueText={`${lfIceG.toFixed(0)} g`}
              min={10}
              max={26}
              step={1}
              value={lfIceG}
              onChange={(v) => {
                setLfIceG(v);
                setLfMixed(false);
                setMeltProgress(0);
                onSetInteraction?.('interacted', true);
              }}
            />
          </div>

          {/* Action Toggles: Blot Ice, Jacket, Mix, Stir */}
          <div className="flex flex-wrap items-center gap-2">
            <LabButton
              variant={lfBlotted ? 'emerald' : 'amber'}
              onClick={() => {
                setLfBlotted((b) => !b);
                onSetInteraction?.('interacted', true);
              }}
            >
              <Droplets className="h-3.5 w-3.5" />
              {lfBlotted
                ? isSi ? 'අයිස් පිසදමා ඇත (වියළි)' : 'Ice Blotted Dry (Filter Paper)'
                : isSi ? 'තෙත් අයිස් (පිසදමා නැත!)' : 'Wet Ice (Unblotted!)'}
            </LabButton>

            <LabButton
              variant={lfJacketOn ? 'emerald' : 'amber'}
              onClick={() => {
                setLfJacketOn((j) => !j);
                onSetInteraction?.('interacted', true);
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {lfJacketOn
                ? isSi ? 'ලී ආවරණය: සක්‍රීයයි' : 'Wooden Jacket: ON'
                : isSi ? 'ලී ආවරණය: නැත' : 'Wooden Jacket: OFF'}
            </LabButton>

            <LabButton
              variant={lfMixed ? 'active' : 'primary'}
              onClick={handleMixIce}
            >
              <Flame className="h-3.5 w-3.5" />
              {lfMixed
                ? isSi ? 'අයිස් මිශ්‍ර කර ඇත' : 'Re-Mix Ice'
                : isSi ? 'අයිස් දමා මිශ්‍ර කරන්න' : 'Drop Ice & Melt'}
            </LabButton>

            <LabButton
              variant={lfStirred ? 'emerald' : 'secondary'}
              onClick={() => {
                setLfStirred((s) => !s);
                onSetInteraction?.('interacted', true);
              }}
            >
              <RotateCw className="h-3.5 w-3.5" />
              {lfStirred
                ? isSi ? 'කලතනය ක්‍රියාත්මකයි' : 'Stirring Gently'
                : isSi ? 'මෘදුව කලතන්න' : 'Stir Gently'}
            </LabButton>
          </div>

          {/* Studio Bench Action Strip: Pour Water, Triple-Beam Balance Toggle, Thermometer Range */}
          <div className="flex flex-wrap items-center gap-2">
            <LabButton
              size="xs"
              variant="secondary"
              onClick={() => {
                setPourAnim(0.05);
                setPanTarget('cup_water');
                onSetInteraction?.('interacted', true);
              }}
            >
              <Droplets className="h-3.5 w-3.5 text-sky-400" />
              {isSi ? 'සිසිල් ජලය වත් කරන්න' : 'Pour Cool Water'}
            </LabButton>

            <LabButton
              size="xs"
              variant={showBalance ? 'active' : 'secondary'}
              onClick={() => setShowBalance((b) => !b)}
            >
              <Scale className="h-3.5 w-3.5" />
              {showBalance
                ? isSi ? 'ත්‍රිත්ව දණ්ඩ තුලාව සඟවන්න' : 'Hide Triple-Beam Balance'
                : isSi ? 'ත්‍රිත්ව දණ්ඩ තුලාව පෙන්වන්න' : 'Weigh on Triple-Beam Balance'}
            </LabButton>

            <LabButton
              size="xs"
              variant={thermRange === '0-50' ? 'emerald' : 'amber'}
              onClick={() => setThermRange((r) => (r === '0-50' ? '0-100' : '0-50'))}
            >
              <Thermometer className="h-3.5 w-3.5" />
              {thermRange === '0-50' ? '(0–50) °C' : '(0–100) °C'}
            </LabButton>
          </div>

          {showBalance && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['empty', isSi ? '1. හිස් කැලරිමීටරය (m_c)' : '1. Weigh Empty Cup (m_c)', lfObs.mCalG],
                    ['cup_water', isSi ? '2. කෝප්පය + ජලය (m_2)' : '2. Weigh Cup + Water (m_(c+w))', lfObs.mCalWaterG],
                    ['final', isSi ? '3. අයිස් දියවූ පසු (m_3)' : '3. Weigh Final Mixture (m_final)', lfObs.mFinalG],
                  ] as const
                ).map(([key, label, massVal]) => (
                  <LabButton
                    key={key}
                    size="xs"
                    disabled={key === 'final' && !lfMixed}
                    variant={panTarget === key ? 'active' : 'secondary'}
                    onClick={() => setPanTarget(key)}
                  >
                    {label} ({verifiedMasses[key === 'empty' ? 'mc' : key === 'cup_water' ? 'mcw' : 'mfinal']
                      ? `${verifiedMasses[key === 'empty' ? 'mc' : key === 'cup_water' ? 'mcw' : 'mfinal']?.toFixed(1)}g ✓`
                      : `${massVal.toFixed(1)}g`})
                  </LabButton>
                ))}
              </div>
              <TripleBeamBalance
                targetMassG={
                  panTarget === 'empty'
                    ? lfObs.mCalG
                    : panTarget === 'cup_water'
                      ? lfObs.mCalWaterG
                      : lfObs.mFinalG
                }
                panItemKind={
                  panTarget === 'empty'
                    ? 'empty_cup'
                    : panTarget === 'cup_water'
                      ? 'cup_water'
                      : 'cup_water_ice'
                }
                panItemLabel={
                  panTarget === 'empty'
                    ? isSi ? 'හිස් තඹ කෝප්පය' : 'Empty Copper Cup'
                    : panTarget === 'cup_water'
                      ? isSi ? 'කෝප්පය + ජලය' : 'Cup + Cool Water'
                      : isSi ? 'කෝප්පය + ජලය + අයිස්' : 'Final Mixture'
                }
                verifiedValueG={
                  panTarget === 'empty'
                    ? verifiedMasses.mc ?? null
                    : panTarget === 'cup_water'
                      ? verifiedMasses.mcw ?? null
                      : verifiedMasses.mfinal ?? null
                }
                onVerified={(measured) => {
                  setVerifiedMasses((prev) => ({
                    ...prev,
                    [panTarget === 'empty' ? 'mc' : panTarget === 'cup_water' ? 'mcw' : 'mfinal']: measured,
                  }));
                  onSetInteraction?.('interacted', true);
                }}
              />
            </div>
          )}

          {/* Real Laboratory Balance Readouts + Scale Loupe */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="glass-subtle rounded-xl p-3 lg:col-span-5">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                <span>{isSi ? '0.1 g තුලා පාඨාංක' : 'Balance Summary (0.1 g)'}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[11px] tabular-nums">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isSi ? 'm_c (කෝප්පය+කලතනය)' : 'm_c (cup+stirrer)'}
                </dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-white">{lfObs.mCalG.toFixed(1)} g</dd>
                <dt className="text-slate-500 dark:text-slate-400">m_(c+w)</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-white">{lfObs.mCalWaterG.toFixed(1)} g</dd>
                <dt className="text-slate-500 dark:text-slate-400">m_w = m₂ − m₁</dt>
                <dd className="text-right font-semibold text-sky-600 dark:text-sky-400">{lfObs.waterMassWeighedG.toFixed(1)} g</dd>
                <dt className="text-slate-500 dark:text-slate-400">
                  {isSi ? 'c_c (තඹ)' : 'c_c (copper)'}
                </dt>
                <dd className="text-right text-slate-700 dark:text-slate-300">390 J/(kg·K)</dd>
                <dt className="text-slate-500 dark:text-slate-400">
                  {isSi ? 'm_අවසන්' : 'm_final'}
                </dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-white">
                  {lfMixed ? `${lfObs.mFinalG.toFixed(1)} g` : '—'}
                </dd>
                <dt className="text-slate-500 dark:text-slate-400">m_ice = m₃ − m₂</dt>
                <dd className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
                  {lfMixed ? `${lfObs.mIceWeighedG.toFixed(1)} g` : '—'}
                </dd>
              </dl>
            </div>

            <div className="lg:col-span-7">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <LabButton
                  size="xs"
                  variant={loupeStage === 'theta1' ? 'active' : 'secondary'}
                  onClick={() => setLoupeStage('theta1')}
                >
                  {isSi ? 'θ₁ ආරම්භක පරීක්ෂාව' : 'Inspect θ₁ (Initial)'}
                </LabButton>
                <LabButton
                  size="xs"
                  variant={loupeStage === 'theta2' ? 'active' : 'secondary'}
                  disabled={!lfMixed}
                  onClick={() => setLoupeStage('theta2')}
                >
                  {isSi ? 'θ₂ අවසන් පරීක්ෂාව' : 'Inspect θ₂ (Final)'}
                </LabButton>
                <LabButton
                  size="xs"
                  variant={blindTherm ? 'amber' : 'secondary'}
                  onClick={() => setBlindTherm((b) => !b)}
                >
                  {blindTherm
                    ? isSi ? 'අභියෝග මාදිලිය: සක්‍රීයයි' : 'Blind Scale Read: ON'
                    : isSi ? 'අභියෝග මාදිලිය' : 'Practice Reading'}
                </LabButton>
              </div>
              <ScaleLoupe
                kind="thermometer"
                rangeLabel={thermRange === '0-50' ? '(0–50) °C' : '(0–100) °C'}
                blindReadout={blindTherm}
                enableReadingCheck={blindTherm}
                value={loupeStage === 'theta1' ? lfObs.theta1ObservedC : lfObs.theta2ObservedC}
                unit="°C"
                leastCount={thermRange === '0-50' ? 0.2 : 1.0}
                parallaxLevel={parallaxLevel}
                onParallaxChange={setParallaxLevel}
                stepUnit={0.5}
                onNudgeStep={
                  loupeStage === 'theta1'
                    ? (delta) => {
                        setLfTheta1((v) => clamp(Number((v + delta).toFixed(1)), 26, 40));
                        setLfMixed(false);
                        setMeltProgress(0);
                        onSetInteraction?.('interacted', true);
                      }
                    : undefined
                }
              />
            </div>
          </div>

          {/* Student Derivation & Check (No Hidden Constant Leakage) */}
          <div className="glass-subtle rounded-xl p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">
                {isSi
                  ? 'ඔබේ පාඨාංකවලින් L_f ගණනය කරන්න (kJ/kg):'
                  : 'Derive L_f from your noisy balance & thermometer readings (kJ/kg):'}
              </span>
              <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                L_f = [(m_c c_c + m_w c_w)(θ₁−θ₂) − m_ice c_w θ₂] / m_ice
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                step="0.1"
                value={studentLfInput}
                onChange={(e) => {
                  setStudentLfInput(e.target.value);
                  setStudentLfStatus('idle');
                }}
                placeholder={isSi ? 'උදා: 334.0' : 'e.g. 334.0'}
                className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-900 dark:text-white"
              />
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">kJ/kg</span>
              <LabButton size="xs" variant="active" disabled={!lfMixed} onClick={handleCheckStudentLf}>
                {isSi ? 'ගණනය පරීක්ෂා කරන්න' : 'Check Calculation'}
              </LabButton>
              <LabButton
                size="xs"
                variant="secondary"
                disabled={!lfMixed}
                onClick={() => {
                  setStudentLfInput(String(lfObs.studentExpectedLfKjKg));
                  setStudentLfStatus('ok');
                }}
              >
                {isSi ? 'මිනුම් සූත්‍රයෙන් පුරවන්න' : 'Compute From My Readings'}
              </LabButton>
              <LabButton variant="primary" disabled={!lfMixed} onClick={handleCapture}>
                <Plus className="h-3.5 w-3.5" />
                {t('lab.recordReading')}
              </LabButton>
            </div>
            <div className="mt-2 flex min-h-[24px] items-center text-[11px]">
              {studentLfStatus === 'ok' ? (
                <p className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {isSi
                    ? `ඔබේ මිනුම් අනුව L_f ≈ ${lfObs.studentExpectedLfKjKg} kJ/kg නිවැරදියි!`
                    : `Consistent with your measured observations (${lfObs.studentExpectedLfKjKg} kJ/kg)!`}
                </p>
              ) : studentLfStatus === 'forgot_cc' ? (
                <p className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  {isSi
                    ? 'තඹ කැලරිමීටරයේ තාප ධාරිතාව (m_c c_c) අමතක වී ඇති බව පෙනේ!'
                    : 'Looks like you omitted the copper calorimeter heat capacity m_c c_c!'}
                </p>
              ) : studentLfStatus === 'mismatch' ? (
                <p className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  {isSi
                    ? 'c_w = 4.186 kJ/(kg·K) හා කිලෝග්‍රෑම් ඒකක භාවිතයෙන් නැවත පරීක්ෂා කරන්න.'
                    : 'Re-check units (convert g to kg, use c_w = 4.186 and c_c = 0.390 kJ/(kg·K)).'}
                </p>
              ) : (
                <p className="text-slate-400 dark:text-slate-500">
                  {isSi
                    ? 'ඉහත සූත්‍රය භාවිතයෙන් L_f ගණනය කර ඇතුළත් කරන්න'
                    : 'Calculate L_f from your readings above and verify'}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(mode === 'charles' || mode === 'pressure_law') && (
              <LabSlider
                label={isSi ? 'ජල තාපක උෂ්ණත්වය θ' : 'Bath Temperature θ'}
                valueText={`${tempC} °C`}
                min={30}
                max={90}
                step={10}
                value={tempC}
                onChange={(v) => {
                  setTempC(v);
                  onSetInteraction?.('interacted', true);
                }}
              />
            )}
            {mode === 'cooling' && (
              <LabSlider
                label={isSi ? 'ගත වූ සිසිලන කාලය' : 'Elapsed Cooling Time'}
                valueText={`${coolMin} min`}
                min={0}
                max={16}
                step={2}
                value={coolMin}
                onChange={(v) => {
                  setCoolMin(v);
                  onSetInteraction?.('interacted', true);
                }}
              />
            )}
            {mode === 'mixtures_solid' && (
              <LabSlider
                label={isSi ? 'ඝන ද්‍රව්‍ය ස්කන්ධය m_s' : 'Solid Specimen Mass m_s'}
                valueText={`${solidG} g`}
                min={80}
                max={160}
                step={10}
                value={solidG}
                onChange={(v) => {
                  setSolidG(v);
                  onSetInteraction?.('interacted', true);
                }}
              />
            )}
            {mode === 'latent_vap' && (
              <LabSlider
                label={isSi ? 'ඝනීභවනය වූ හුමාල ස්කන්ධය' : 'Condensed Steam Mass'}
                valueText={`${steamG} g`}
                min={3}
                max={7}
                step={0.5}
                value={steamG}
                onChange={(v) => {
                  setSteamG(v);
                  onSetInteraction?.('interacted', true);
                }}
              />
            )}
            {mode === 'dew_point' && (
              <LabSlider
                label={isSi ? 'ඊතර් සිසිලන උෂ්ණත්වය θ' : 'Air-Pump Ether Cooling θ'}
                valueText={`${etherC.toFixed(1)} °C`}
                min={18}
                max={28}
                step={0.2}
                value={etherC}
                onChange={(v) => {
                  setEtherC(v);
                  onSetInteraction?.('interacted', true);
                }}
              />
            )}
            {mode === 'searles' && (
              <LabSlider
                label={isSi ? 'සිසිලන ජල ප්‍රවාහ ශීඝ්‍රතාව' : 'Cooling Water Flow Rate'}
                valueText={`${flowMlMin} cm³/s`}
                min={1.5}
                max={4.0}
                step={0.5}
                value={flowMlMin}
                onChange={(v) => {
                  setFlowMlMin(v);
                  onSetInteraction?.('interacted', true);
                }}
              />
            )}
          </div>

          {/* Studio Heater + Pour + Triple-Beam Balance + Thermometer Loupe for Mixtures / Steam / Cooling / Gas Laws */}
          {(mode === 'mixtures_solid' || mode === 'latent_vap' || mode === 'charles' || mode === 'pressure_law') && (
            <div className="flex flex-wrap items-center gap-2">
              <LabButton
                size="xs"
                variant={heaterOn ? 'amber' : 'emerald'}
                onClick={() => {
                  setHeaterOn((h) => !h);
                  onSetInteraction?.('interacted', true);
                }}
              >
                <Power className="h-3.5 w-3.5" />
                {heaterOn
                  ? isSi ? 'තාපකය නිවන්න (OFF)' : 'Heater: ON (Turn OFF)'
                  : isSi ? 'තාපකය දල්වන්න (ON)' : 'Heater: OFF (Turn ON)'}
              </LabButton>

              {(mode === 'mixtures_solid' || mode === 'latent_vap') && (
                <>
                  <LabButton
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setPourAnim(0.05);
                      setPanTarget('cup_water');
                      onSetInteraction?.('interacted', true);
                    }}
                  >
                    <Droplets className="h-3.5 w-3.5 text-sky-400" />
                    {isSi ? 'ජලය වත් කරන්න' : 'Pour Cool Water'}
                  </LabButton>
                  <LabButton
                    size="xs"
                    variant={showBalance ? 'active' : 'secondary'}
                    onClick={() => setShowBalance((b) => !b)}
                  >
                    <Scale className="h-3.5 w-3.5" />
                    {showBalance
                      ? isSi ? 'තුලාව සඟවන්න' : 'Hide Triple-Beam Balance'
                      : isSi ? 'තුලාව පෙන්වන්න' : 'Weigh on Triple-Beam Balance'}
                  </LabButton>
                </>
              )}
            </div>
          )}

          {(mode === 'mixtures_solid' || mode === 'latent_vap') && showBalance && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['empty', isSi ? 'හිස් කෝප්පය' : 'Empty Cup (68.0g)', 68.0],
                    ['cup_water', isSi ? 'කෝප්පය + ජලය' : 'Cup + Water (168.0g)', 168.0],
                    ['solid', mode === 'mixtures_solid' ? (isSi ? 'ඝන ද්‍රව්‍ය (m_s)' : `Solid (${solidG}g)`) : (isSi ? 'හුමාලය + මිශ්‍රණය' : `Final (${(168 + steamG).toFixed(1)}g)`), mode === 'mixtures_solid' ? solidG : Number((168 + steamG).toFixed(1))],
                  ] as const
                ).map(([key, label]) => (
                  <LabButton
                    key={key}
                    size="xs"
                    variant={panTarget === key ? 'active' : 'secondary'}
                    onClick={() => setPanTarget(key)}
                  >
                    {label}
                  </LabButton>
                ))}
              </div>
              <TripleBeamBalance
                targetMassG={
                  panTarget === 'empty'
                    ? 68.0
                    : panTarget === 'cup_water'
                      ? 168.0
                      : mode === 'mixtures_solid'
                        ? solidG
                        : Number((168 + steamG).toFixed(1))
                }
                panItemKind={panTarget === 'empty' ? 'empty_cup' : panTarget === 'cup_water' ? 'cup_water' : mode === 'mixtures_solid' ? 'solid' : 'cup_water'}
                panItemLabel={
                  panTarget === 'empty'
                    ? isSi ? 'හිස් කෝප්පය' : 'Empty Calorimeter'
                    : panTarget === 'cup_water'
                      ? isSi ? 'කෝප්පය + ජලය' : 'Cup + Cool Water'
                      : mode === 'mixtures_solid'
                        ? isSi ? 'ලෝහ ඝන ද්‍රව්‍ය' : 'Metal Specimen'
                        : isSi ? 'මිශ්‍රණය + ඝනීභූත හුමාලය' : 'Cup + Condensed Steam'
                }
              />
            </div>
          )}

          {(mode === 'mixtures_solid' || mode === 'cooling' || mode === 'latent_vap' || mode === 'dew_point') && (
            <ScaleLoupe
              kind="thermometer"
              rangeLabel={thermRange === '0-50' ? '(0–50) °C' : '(0–100) °C'}
              value={currentTemp}
              unit="°C"
              leastCount={thermRange === '0-50' ? 0.2 : 1.0}
              parallaxLevel={parallaxLevel}
              onParallaxChange={setParallaxLevel}
              blindReadout={blindTherm}
              enableReadingCheck={blindTherm}
            />
          )}

          <LabButton variant="primary" onClick={handleCapture}>
            <Plus className="h-3.5 w-3.5" />
            {t('lab.recordReading')}
          </LabButton>
        </>
      )}
    </div>
  );
};
