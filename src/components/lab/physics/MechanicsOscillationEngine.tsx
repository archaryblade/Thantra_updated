import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Konva from 'konva';
import { Eye, EyeOff, Plus, RotateCcw, Scale } from 'lucide-react';
import type { SimEngineProps } from './types.ts';
import { useI18n } from '../../../hooks/useI18n.ts';
import { KonvaCanvas } from '../KonvaStage.tsx';
import { LabViewportTabs } from '../LabViewportTabs.tsx';
import { BenchStopwatch } from '../BenchStopwatch.tsx';
import { TripleBeamBalance } from '../TripleBeamBalance.tsx';
import {
  createSeededRng,
  quantizeWithNoise,
  stepPendulumRK4,
  stepSpringRK4,
} from '../../../lib/labSimUtils.ts';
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

export const MechanicsOscillationEngine: React.FC<SimEngineProps> = ({
  practical,
  onCaptureRow,
  benchState,
  onSetInteraction,
  onSetInteractions,
  resetSignal,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const mode = String(practical.simParams.mode || 'pendulum');

  // Interactive parameters (sliders + Konva dragging + test examples)
  const [mass1G, setMass1G] = useState(175);
  const [mass2G, setMass2G] = useState(200);
  const [paraUnknownG, setParaUnknownG] = useState(
    Number(practical.simParams.unknownMassG || 250)
  );
  const [pulleyLX, setPulleyLX] = useState(108);
  const [pulleyRX, setPulleyRX] = useState(432);

  const [xCm, setXCm] = useState(21);
  const [yCm, setYCm] = useState(15);
  const [momentsUnknownG, setMomentsUnknownG] = useState(
    Number(practical.simParams.unknownMassG || 140)
  );

  const [pendLenM, setPendLenM] = useState(0.7);
  const [gravityG, setGravityG] = useState(Number(practical.simParams.g || 9.78));

  const [springMassKg, setSpringMassKg] = useState(0.2);
  const [springKVal, setSpringKVal] = useState(Number(practical.simParams.k || 24.5));

  const [youngLoadKg, setYoungLoadKg] = useState(3);
  const [youngGpaVal, setYoungGpaVal] = useState(
    Number(practical.simParams.trueYGpa || 200)
  );

  const [showVectors, setShowVectors] = useState(true);
  const [revealUnknown, setRevealUnknown] = useState(false);
  const [running, setRunning] = useState(true);
  const [releaseDeg, setReleaseDeg] = useState(8);
  const [showBalance, setShowBalance] = useState(false);
  const [timedT20Sec, setTimedT20Sec] = useState<number | null>(null);

  const attemptSeed = benchState?.attemptSeed ?? 55;
  const knownMassG = Number(practical.simParams.knownMassG || 100);
  const springEffM = Number(practical.simParams.effMassKg || 0.008);
  const youngAreaMm2 = Number(practical.simParams.areaMm2 || 0.385);
  const youngLenM = Number(practical.simParams.lengthM || 3);

  useEffect(() => {
    setRevealUnknown(false);
    setRunning(true);
    setReleaseDeg(8);
    setXCm(21);
    setYCm(15);
    setMass1G(175);
    setMass2G(200);
    setPulleyLX(108);
    setPulleyRX(432);
    setPendLenM(0.7);
    setSpringMassKg(0.2);
    setYoungLoadKg(3);
    setShowVectors(true);
    setParaUnknownG(Number(practical.simParams.unknownMassG || 250));
    setMomentsUnknownG(Number(practical.simParams.unknownMassG || 140));
    setGravityG(Number(practical.simParams.g || 9.78));
    setSpringKVal(Number(practical.simParams.k || 24.5));
    setYoungGpaVal(Number(practical.simParams.trueYGpa || 200));
    setShowBalance(false);
    setTimedT20Sec(null);
  }, [practical.id, practical.simParams, resetSignal]);

  useEffect(() => {
    if (mode === 'pendulum') {
      onSetInteractions?.({
        largeAngle: Math.abs(releaseDeg) > 15,
      });
    } else {
      onSetInteraction?.('largeAngle', false);
    }
  }, [mode, releaseDeg, onSetInteractions, onSetInteraction]);

  const computed = useMemo(() => {
    if (mode === 'parallelogram') {
      const m1 = mass1G;
      const m2 = mass2G;
      const w3 = paraUnknownG;
      const validTriangle = m1 + m2 > w3 && Math.abs(m1 - m2) < w3;
      if (!validTriangle) {
        return {
          valid: false,
          angle: m1 + m2 <= w3 ? 0 : 180,
          res: m1 + m2 <= w3 ? m1 + m2 : Math.abs(m1 - m2),
          eqX: (pulleyLX + pulleyRX) / 2,
          eqY: 142,
        };
      }
      const cosAlpha = clamp((w3 * w3 + m1 * m1 - m2 * m2) / (2 * w3 * m1), -0.999, 0.999);
      const cosBeta = clamp((w3 * w3 + m2 * m2 - m1 * m1) / (2 * w3 * m2), -0.999, 0.999);
      const alpha = Math.acos(cosAlpha);
      const beta = Math.acos(cosBeta);
      const theta = alpha + beta;

      const py = 42;
      const tanA = Math.tan(alpha);
      const tanB = Math.tan(beta);
      const denom = Math.max(0.15, tanA + tanB);
      const dy = (pulleyRX - pulleyLX) / denom;
      const rawKx = pulleyLX + dy * tanA;
      const rawKy = py + dy;

      const eqX = clamp(rawKx, pulleyLX + 35, pulleyRX - 35);
      const eqY = clamp(rawKy, 72, 145);
      const angle = Number(((theta * 180) / Math.PI).toFixed(1));
      const res = Number(
        Math.sqrt(m1 * m1 + m2 * m2 + 2 * m1 * m2 * Math.cos(theta)).toFixed(1)
      );
      return { valid: true, angle, res, eqX, eqY };
    }
    if (mode === 'moments') {
      const balancedY = Number(((knownMassG * xCm) / momentsUnknownG).toFixed(2));
      const netTorque = knownMassG * xCm - momentsUnknownG * yCm;
      const isBalanced = Math.abs(netTorque) <= 45;
      const targetAngle = isBalanced ? 0 : clamp(-netTorque * 0.00024, -0.24, 0.24);
      return { yCm: balancedY, netTorque, isBalanced, targetAngle };
    }
    if (mode === 'pendulum') {
      const rng = createSeededRng(`pend-${attemptSeed}-${pendLenM}-${gravityG}-${releaseDeg}`);
      const theta0 = (releaseDeg * Math.PI) / 180;
      // Nonlinear finite-amplitude correction: T ≈ T0 * (1 + θ0² / 16)
      const T = 2 * Math.PI * Math.sqrt(pendLenM / gravityG) * (1 + (theta0 * theta0) / 16);
      const t20 = quantizeWithNoise(rng, 20 * T, 0.1, 0.45);
      const tSingle = t20 / 20;
      return {
        T: tSingle,
        t20,
        T2: Number((tSingle * tSingle).toFixed(3)),
      };
    }
    if (mode === 'spring') {
      const rng = createSeededRng(`spr-${attemptSeed}-${springMassKg}-${springKVal}`);
      const T = 2 * Math.PI * Math.sqrt((springMassKg + springEffM) / springKVal);
      const t20 = quantizeWithNoise(rng, 20 * T, 0.1, 0.45);
      const tSingle = t20 / 20;
      return {
        T: tSingle,
        t20,
        T2: Number((tSingle * tSingle).toFixed(3)),
      };
    }
    const F = youngLoadKg * 9.81;
    const YPa = youngGpaVal * 1e9;
    const Am2 = youngAreaMm2 * 1e-6;
    const extMm = Number((((F * youngLenM) / (YPa * Am2)) * 1000).toFixed(2));
    return { extMm };
  }, [
    attemptSeed,
    mode,
    mass1G,
    mass2G,
    paraUnknownG,
    pulleyLX,
    pulleyRX,
    knownMassG,
    xCm,
    yCm,
    momentsUnknownG,
    pendLenM,
    gravityG,
    releaseDeg,
    springMassKg,
    springEffM,
    springKVal,
    youngLoadKg,
    youngGpaVal,
    youngAreaMm2,
    youngLenM,
  ]);

  // Keep live refs so Konva stage RK4 loop reads latest React state without rebuilding canvas
  const liveRef = useRef({
    running: true,
    isSi: false,
    mode,
    mass1G,
    mass2G,
    paraUnknownG,
    pulleyLX,
    pulleyRX,
    xCm,
    yCm,
    knownMassG,
    momentsUnknownG,
    pendLenM,
    gravityG,
    springMassKg,
    springEffM,
    springKVal,
    youngLoadKg,
    youngGpaVal,
    showVectors,
    revealUnknown,
    computed,
    // Fixed-timestep RK4 oscillator state
    pendTheta: (8 * Math.PI) / 180,
    pendOmega: 0,
    pendCycles: 0,
    springY: 0.025,
    springV: 0,
    springCycles: 0,
    draggingPendulum: false,
    draggingSpring: false,
    draggingKnot: false,
    knotCurX: 270,
    knotCurY: 112,
    beamAngleCur: 0,
    beamAngleVel: 0,
    accumDt: 0,
  });

  liveRef.current.running = running;
  liveRef.current.isSi = isSi;
  liveRef.current.mode = mode;
  liveRef.current.mass1G = mass1G;
  liveRef.current.mass2G = mass2G;
  liveRef.current.paraUnknownG = paraUnknownG;
  liveRef.current.pulleyLX = pulleyLX;
  liveRef.current.pulleyRX = pulleyRX;
  liveRef.current.xCm = xCm;
  liveRef.current.yCm = yCm;
  liveRef.current.knownMassG = knownMassG;
  liveRef.current.momentsUnknownG = momentsUnknownG;
  liveRef.current.pendLenM = pendLenM;
  liveRef.current.gravityG = gravityG;
  liveRef.current.springMassKg = springMassKg;
  liveRef.current.springEffM = springEffM;
  liveRef.current.springKVal = springKVal;
  liveRef.current.youngLoadKg = youngLoadKg;
  liveRef.current.youngGpaVal = youngGpaVal;
  liveRef.current.showVectors = showVectors;
  liveRef.current.revealUnknown = revealUnknown;
  liveRef.current.computed = computed;

  const handleReset = useCallback(() => {
    const L = liveRef.current;
    L.pendTheta = (8 * Math.PI) / 180;
    L.pendOmega = 0;
    L.pendCycles = 0;
    L.springY = 0.025;
    L.springV = 0;
    L.springCycles = 0;
    setReleaseDeg(8);
    if (mode === 'moments') {
      setXCm(21);
      setYCm(15);
      setMomentsUnknownG(Number(practical.simParams.unknownMassG || 140));
    } else if (mode === 'parallelogram') {
      setMass1G(175);
      setMass2G(200);
      setPulleyLX(108);
      setPulleyRX(432);
      setParaUnknownG(Number(practical.simParams.unknownMassG || 250));
    } else if (mode === 'youngs') {
      setYoungLoadKg(3);
      setYoungGpaVal(Number(practical.simParams.trueYGpa || 200));
    }
  }, [mode, practical.simParams]);

  // Build interactive Konva + fixed-timestep RK4 stage for current mode
  const buildKonvaStage = useCallback(
    (stage: Konva.Stage, layer: Konva.Layer) => {
      const L = liveRef.current;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      // Studio dark slate lab wall + grounded wooden workbench surface
      const bg = new Konva.Rect({
        x: 0,
        y: 0,
        width: 540,
        height: 204,
        fill: '#0b1220',
        cornerRadius: [8, 8, 0, 0],
      });
      const benchWood = new Konva.Rect({
        x: 0,
        y: 204,
        width: 540,
        height: 36,
        fill: '#111827',
        cornerRadius: [0, 0, 8, 8],
      });
      const benchEdge = new Konva.Line({
        points: [0, 204, 540, 204],
        stroke: '#334155',
        strokeWidth: 1.5,
      });
      layer.add(bg, benchWood, benchEdge);

      const setCursor = (c: string) => {
        stage.container().style.cursor = c;
      };

      // --- MODE: PENDULUM (Fixed-Timestep RK4) ---
      let anim: Konva.Animation | null = null;
      if (mode === 'pendulum') {
        const pivot = { x: 270, y: 28 };
        const getLenPx = () => 45 + L.pendLenM * 95;
        const initLen = getLenPx();
        const initX = pivot.x + initLen * Math.sin(L.pendTheta);
        const initY = pivot.y + initLen * Math.cos(L.pendTheta);

        layer.add(
          new Konva.Rect({ x: 210, y: 14, width: 120, height: 12, cornerRadius: 3, fill: '#475569', stroke: '#64748b', strokeWidth: 1 }),
          new Konva.Line({ points: [270, 28, 270, 208], stroke: '#334155', dash: [4, 4], strokeWidth: 1.3 }),
          new Konva.Circle({ x: 270, y: 28, radius: 4, fill: '#94a3b8' })
        );
        const stringLine = new Konva.Line({ points: [270, 28, initX, initY], stroke: '#cbd5e1', strokeWidth: 2.3 });
        const bobGroup = new Konva.Group({
          x: initX,
          y: initY,
          draggable: true,
        });
        const halo = new Konva.Circle({
          radius: 22,
          fill: '#38bdf8',
          opacity: 0.14,
          stroke: '#38bdf8',
          strokeWidth: 1.2,
          dash: [3, 3],
        });
        const core = new Konva.Circle({ radius: 14, fill: '#0284c7', stroke: '#7dd3fc', strokeWidth: 2 });
        bobGroup.add(halo, core);

        const cycleBadge = new Konva.Text({
          x: 16,
          y: 16,
          fill: '#34d399',
          fontSize: 11,
          fontFamily: 'monospace',
          text: '0 cycles',
        });

        const caption = new Konva.Text({
          x: 16,
          y: 216,
          width: 508,
          align: 'center',
          fill: '#cbd5e1',
          fontSize: 11,
          fontFamily: 'monospace',
          text: '',
        });

        bobGroup.on('mouseenter', () => setCursor('grab'));
        bobGroup.on('mouseleave', () => setCursor('default'));
        bobGroup.on('dragstart', () => {
          L.draggingPendulum = true;
          setCursor('grabbing');
          halo.opacity(0.32);
          onSetInteraction?.('interacted', true);
        });
        bobGroup.on('dragmove', () => {
          const dx = bobGroup.x() - 270;
          const dy = Math.max(18, bobGroup.y() - 28);
          const theta = clamp(Math.atan2(dx, dy), -0.65, 0.65);
          const len = getLenPx();
          const nx = 270 + len * Math.sin(theta);
          const ny = 28 + len * Math.cos(theta);
          bobGroup.position({ x: nx, y: ny });
          L.pendTheta = theta;
          L.pendOmega = 0;
        });
        bobGroup.on('dragend', () => {
          L.draggingPendulum = false;
          setCursor('grab');
          halo.opacity(0.14);
          setReleaseDeg(Math.round((Math.abs(L.pendTheta) * 180) / Math.PI));
        });

        layer.add(stringLine, bobGroup, cycleBadge, caption);

        const FIXED_DT = 1 / 120;
        anim = new Konva.Animation((frame) => {
          const hidden = typeof document !== 'undefined' && document.hidden;
          const dtRaw = frame ? Math.min(0.05, frame.timeDiff / 1000) : 1 / 60;
          if (L.running && !L.draggingPendulum && !hidden && !reducedMotion) {
            L.accumDt += dtRaw;
            let steps = 0;
            while (L.accumDt >= FIXED_DT && steps < 6) {
              const prevTheta = L.pendTheta;
              const next = stepPendulumRK4(
                { x: L.pendTheta, v: L.pendOmega },
                FIXED_DT,
                L.pendLenM,
                L.gravityG,
                0.008
              );
              L.pendTheta = next.x;
              L.pendOmega = next.v;
              if (prevTheta < 0 && L.pendTheta >= 0) {
                L.pendCycles += 1;
              }
              L.accumDt -= FIXED_DT;
              steps++;
            }
          }
          const len = getLenPx();
          const bx = L.draggingPendulum ? bobGroup.x() : 270 + len * Math.sin(L.pendTheta);
          const by = L.draggingPendulum ? bobGroup.y() : 28 + len * Math.cos(L.pendTheta);
          bobGroup.position({ x: clamp(bx, 42, 498), y: clamp(by, 40, 206) });
          stringLine.points([270, 28, bobGroup.x(), bobGroup.y()]);
          cycleBadge.text(
            `${L.pendCycles} ${L.isSi ? 'දෝලන' : 'cycles'} · θ₀ ≈ ${Math.round((Math.abs(L.pendTheta) * 180) / Math.PI)}°`
          );
          caption.text(
            L.isSi
              ? `l = ${L.pendLenM.toFixed(2)} m · g = ${L.gravityG.toFixed(2)} m/s² · බෝලය ඇදගෙන නිදහස් කරන්න`
              : `l = ${L.pendLenM.toFixed(2)} m · g = ${L.gravityG.toFixed(2)} m/s² · Grab & release bob (<10° for SHM)`
          );
        }, layer);
        anim.start();
      }

      // --- MODE: SPRING (Fixed-Timestep RK4) ---
      if (mode === 'spring') {
        layer.add(
          new Konva.Rect({ x: 205, y: 14, width: 130, height: 12, cornerRadius: 3, fill: '#475569', stroke: '#64748b', strokeWidth: 1 }),
          new Konva.Line({ points: [350, 30, 350, 205], stroke: '#64748b', strokeWidth: 2 })
        );
        [40, 80, 120, 160, 198].forEach((yt, idx) => {
          layer.add(
            new Konva.Line({ points: [343, yt, 354, yt], stroke: '#94a3b8', strokeWidth: 1.2 }),
            new Konva.Text({ x: 360, y: yt - 5, fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace', text: `${idx * 5} cm` })
          );
        });

        const getEqY = () => clamp(92 + (L.springMassKg * 9.81 / Math.max(10, L.springKVal)) * 320, 96, 164);
        const springLine = new Konva.Line({ points: [270, 26, 270, 120], stroke: '#38bdf8', strokeWidth: 2.6 });
        const ptrLine = new Konva.Line({ points: [292, 120, 344, 120], stroke: '#34d399', dash: [3, 2], strokeWidth: 1.5 });
        const massGroup = new Konva.Group({
          x: 270,
          y: getEqY() + L.springY * 900,
          draggable: true,
          dragBoundFunc: (pos) => {
            const s = stage.scaleX() || 1;
            return { x: 270 * s, y: clamp(pos.y, 78 * s, 194 * s) };
          },
        });
        const halo = new Konva.Rect({ x: -26, y: -19, width: 52, height: 38, cornerRadius: 6, fill: '#fbbf24', opacity: 0.14, stroke: '#fde047', dash: [3, 2], strokeWidth: 1 });
        const block = new Konva.Rect({ x: -20, y: -14, width: 40, height: 28, cornerRadius: 4, fill: '#f59e0b', stroke: '#fde68a', strokeWidth: 1.5 });
        const blockTxt = new Konva.Text({ x: -20, y: -6, width: 40, align: 'center', fill: '#0f172a', fontSize: 11, fontStyle: 'bold', fontFamily: 'monospace', text: '200g' });
        massGroup.add(halo, block, blockTxt);

        const cycleBadge = new Konva.Text({
          x: 16,
          y: 16,
          fill: '#34d399',
          fontSize: 11,
          fontFamily: 'monospace',
          text: '0 cycles',
        });

        const caption = new Konva.Text({
          x: 16,
          y: 218,
          width: 508,
          align: 'center',
          fill: '#cbd5e1',
          fontSize: 11,
          fontFamily: 'monospace',
          text: '',
        });

        massGroup.on('mouseenter', () => setCursor('ns-resize'));
        massGroup.on('mouseleave', () => setCursor('default'));
        massGroup.on('dragstart', () => {
          L.draggingSpring = true;
          halo.opacity(0.3);
          onSetInteraction?.('interacted', true);
        });
        massGroup.on('dragmove', () => {
          const ny = clamp(massGroup.y(), 78, 194);
          massGroup.position({ x: 270, y: ny });
          L.springY = (ny - getEqY()) / 900;
          L.springV = 0;
        });
        massGroup.on('dragend', () => {
          L.draggingSpring = false;
          halo.opacity(0.14);
        });

        layer.add(springLine, ptrLine, massGroup, cycleBadge, caption);

        const FIXED_DT = 1 / 120;
        anim = new Konva.Animation((frame) => {
          const hidden = typeof document !== 'undefined' && document.hidden;
          const dtRaw = frame ? Math.min(0.05, frame.timeDiff / 1000) : 1 / 60;
          const eqY = getEqY();
          if (L.running && !L.draggingSpring && !hidden && !reducedMotion) {
            L.accumDt += dtRaw;
            let steps = 0;
            while (L.accumDt >= FIXED_DT && steps < 6) {
              const prevY = L.springY;
              const next = stepSpringRK4(
                { x: L.springY, v: L.springV },
                FIXED_DT,
                L.springKVal,
                L.springMassKg + L.springEffM,
                0.025
              );
              L.springY = next.x;
              L.springV = next.v;
              if (prevY < 0 && L.springY >= 0) {
                L.springCycles += 1;
              }
              L.accumDt -= FIXED_DT;
              steps++;
            }
            massGroup.position({ x: 270, y: clamp(eqY + L.springY * 900, 74, 196) });
          }
          const my = massGroup.y();
          const bottom = Math.max(72, my - 14);
          const pts: number[] = [270, 26];
          const coils = 10;
          for (let i = 1; i < coils; i++) {
            pts.push(i % 2 === 0 ? 254 : 286, 26 + ((bottom - 26) * i) / coils);
          }
          pts.push(270, bottom);
          springLine.points(pts);
          ptrLine.points([292, my, 344, my]);
          blockTxt.text(`${Math.round(L.springMassKg * 1000)}g`);
          cycleBadge.text(`${L.springCycles} ${L.isSi ? 'දෝලන' : 'cycles'}`);
          caption.text(
            L.isSi
              ? `k = ${L.springKVal.toFixed(1)} N/m · ස්කන්ධය පහළට ඇද අතහරින්න`
              : `k = ${L.springKVal.toFixed(1)} N/m · Pull mass down & release to oscillate`
          );
        }, layer);
        anim.start();
      }

      // --- MODE: PARALLELOGRAM ---
      if (mode === 'parallelogram') {
        layer.add(
          new Konva.Rect({ x: 36, y: 12, width: 468, height: 214, cornerRadius: 8, fill: '#0b1325', stroke: '#1e293b', strokeWidth: 2 }),
          new Konva.Rect({ x: 64, y: 20, width: 412, height: 152, cornerRadius: 4, fill: '#111c33', stroke: '#334155', dash: [4, 4], strokeWidth: 1.2 }),
          new Konva.Line({ points: [64, 42, 476, 42], stroke: '#475569', strokeWidth: 3 })
        );

        const dropL = new Konva.Line({ points: [], stroke: '#38bdf8', strokeWidth: 2.3 });
        const dropR = new Konva.Line({ points: [], stroke: '#38bdf8', strokeWidth: 2.3 });
        const strL = new Konva.Line({ points: [], stroke: '#38bdf8', strokeWidth: 2.6 });
        const strR = new Konva.Line({ points: [], stroke: '#38bdf8', strokeWidth: 2.6 });
        const strC = new Konva.Line({ points: [], stroke: '#f59e0b', strokeWidth: 2.6 });

        // Vector overlay group
        const vecGroup = new Konva.Group();
        const vecP = new Konva.Line({ points: [], stroke: '#fde047', strokeWidth: 2.2 });
        const vecQ = new Konva.Line({ points: [], stroke: '#fde047', strokeWidth: 2.2 });
        const dashP = new Konva.Line({ points: [], stroke: '#fbbf24', dash: [4, 3], strokeWidth: 1.4 });
        const dashQ = new Konva.Line({ points: [], stroke: '#fbbf24', dash: [4, 3], strokeWidth: 1.4 });
        const diagR = new Konva.Line({ points: [], stroke: '#34d399', strokeWidth: 2.5 });
        const diagTip = new Konva.Circle({ radius: 3.5, fill: '#34d399' });
        const resLbl = new Konva.Text({ fill: '#34d399', fontSize: 10.5, fontFamily: 'monospace', text: '' });
        const angLbl = new Konva.Text({ fill: '#fde047', fontSize: 10.5, fontFamily: 'monospace', text: '' });
        vecGroup.add(vecP, vecQ, dashP, dashQ, diagR, diagTip, resLbl, angLbl);

        // Draggable Pulleys P1 & P2 along top rail
        const makePulley = (initX: number, label: string, minX: number, maxX: number, onMoveX: (nx: number) => void) => {
          const g = new Konva.Group({
            x: initX,
            y: 42,
            draggable: true,
            dragBoundFunc: (pos) => {
              const s = stage.scaleX() || 1;
              return { x: clamp(pos.x, minX * s, maxX * s), y: 42 * s };
            },
          });
          g.add(
            new Konva.Circle({ radius: 15, fill: '#1e293b', stroke: '#7dd3fc', strokeWidth: 2.2 }),
            new Konva.Circle({ radius: 4, fill: '#cbd5e1' }),
            new Konva.Text({ x: -15, y: -27, width: 30, align: 'center', fill: '#7dd3fc', fontSize: 9.5, fontFamily: 'monospace', text: label })
          );
          g.on('mouseenter', () => setCursor('ew-resize'));
          g.on('mouseleave', () => setCursor('default'));
          g.on('dragmove', () => onMoveX(Math.round(clamp(g.x(), minX, maxX))));
          return g;
        };

        const pulleyLeftNode = makePulley(L.pulleyLX, '‹P₁›', 68, 200, (nx) => {
          L.pulleyLX = nx;
          setPulleyLX(nx);
        });
        const pulleyRightNode = makePulley(L.pulleyRX, '‹P₂›', 340, 472, (nx) => {
          L.pulleyRX = nx;
          setPulleyRX(nx);
        });

        // Draggable Equilibrium Knot
        const knotNode = new Konva.Group({
          x: L.computed.eqX ?? 270,
          y: L.computed.eqY ?? 112,
          draggable: true,
          dragBoundFunc: (pos) => {
            const s = stage.scaleX() || 1;
            return { x: clamp(pos.x, 120 * s, 420 * s), y: clamp(pos.y, 68 * s, 152 * s) };
          },
        });
        knotNode.add(
          new Konva.Circle({ radius: 14, fill: '#34d399', opacity: 0.16, stroke: '#34d399', dash: [3, 2], strokeWidth: 1 }),
          new Konva.Circle({ radius: 6.5, fill: '#34d399', stroke: '#ecfdf5', strokeWidth: 1.5 })
        );
        knotNode.on('mouseenter', () => setCursor('grab'));
        knotNode.on('mouseleave', () => setCursor('default'));
        knotNode.on('dragstart', () => {
          L.draggingKnot = true;
          setCursor('grabbing');
        });
        knotNode.on('dragmove', () => {
          L.knotCurX = knotNode.x();
          L.knotCurY = knotNode.y();
        });
        knotNode.on('dragend', () => {
          L.draggingKnot = false;
          setCursor('grab');
        });

        // Draggable mass hangers m1 & m2 (vertical drag modifies weight!)
        const makeWeight = (initMass: number, onSetMass: (m: number) => void) => {
          const g = new Konva.Group({
            x: 108,
            y: 148,
            draggable: true,
            dragBoundFunc: (pos) => {
              const s = stage.scaleX() || 1;
              return { x: g.x() * s, y: clamp(pos.y, 120 * s, 178 * s) };
            },
          });
          const box = new Konva.Rect({ x: -22, y: 0, width: 44, height: 24, cornerRadius: 4, fill: '#0284c7', stroke: '#7dd3fc', strokeWidth: 1.4 });
          const txt = new Konva.Text({ x: -22, y: 6, width: 44, align: 'center', fill: '#ffffff', fontSize: 10.5, fontStyle: 'bold', fontFamily: 'monospace', text: `${initMass}g` });
          g.add(box, txt);
          g.on('mouseenter', () => setCursor('ns-resize'));
          g.on('mouseleave', () => setCursor('default'));
          g.on('dragmove', () => {
            const frac = clamp((g.y() - 120) / 58, 0, 1);
            const next = Math.round((100 + frac * 200) / 5) * 5;
            onSetMass(next);
          });
          return { g, txt };
        };

        const m1Node = makeWeight(L.mass1G, (m) => setMass1G(m));
        const m2Node = makeWeight(L.mass2G, (m) => setMass2G(m));

        // Center unknown W3 block
        const w3Group = new Konva.Group({ x: 270, y: 178 });
        const w3Rect = new Konva.Rect({ x: -32, y: 0, width: 64, height: 25, cornerRadius: 4, fill: '#d97706', stroke: '#fde68a', strokeWidth: 1.4 });
        const w3Txt = new Konva.Text({ x: -32, y: 7, width: 64, align: 'center', fill: '#ffffff', fontSize: 10.5, fontStyle: 'bold', fontFamily: 'monospace', text: 'W₃ (?)' });
        w3Group.add(w3Rect, w3Txt);

        const hintTxt = new Konva.Text({
          x: 16,
          y: 222,
          width: 508,
          align: 'center',
          fill: '#94a3b8',
          fontSize: 10,
          fontFamily: 'monospace',
          text: '',
        });

        layer.add(dropL, dropR, strL, strR, strC, vecGroup, pulleyLeftNode, pulleyRightNode, knotNode, m1Node.g, m2Node.g, w3Group, hintTxt);

        anim = new Konva.Animation(() => {
          const pLx = L.pulleyLX;
          const pRx = L.pulleyRX;
          pulleyLeftNode.x(pLx);
          pulleyRightNode.x(pRx);

          if (!L.draggingKnot && L.running) {
            const tx = L.computed.eqX ?? 270;
            const ty = L.computed.eqY ?? 112;
            L.knotCurX += (tx - L.knotCurX) * 0.16;
            L.knotCurY += (ty - L.knotCurY) * 0.16;
            knotNode.position({ x: L.knotCurX, y: L.knotCurY });
          } else {
            L.knotCurX = knotNode.x();
            L.knotCurY = knotNode.y();
          }

          const kx = L.knotCurX;
          const ky = L.knotCurY;

          const m1Y = 120 + ((L.mass1G - 100) / 200) * 58;
          const m2Y = 120 + ((L.mass2G - 100) / 200) * 58;
          m1Node.g.position({ x: pLx - 14, y: m1Y });
          m2Node.g.position({ x: pRx + 14, y: m2Y });
          m1Node.txt.text(`${L.mass1G}g`);
          m2Node.txt.text(`${L.mass2G}g`);

          dropL.points([pLx - 14, 42, pLx - 14, m1Y]);
          dropR.points([pRx + 14, 42, pRx + 14, m2Y]);
          strL.points([pLx, 42, kx, ky]);
          strR.points([pRx, 42, kx, ky]);
          strC.points([kx, ky, kx, 178]);
          w3Group.position({ x: kx, y: 178 });
          w3Txt.text(L.revealUnknown ? `W₃=${L.paraUnknownG}g` : 'W₃ (?)');

          vecGroup.visible(L.showVectors && Boolean(L.computed.valid));
          if (L.showVectors && L.computed.valid) {
            const dLx = pLx - kx;
            const dLy = 42 - ky;
            const lenL = Math.hypot(dLx, dLy) || 1;
            const dRx = pRx - kx;
            const dRy = 42 - ky;
            const lenR = Math.hypot(dRx, dRy) || 1;
            const vs = 0.25;
            const vPx = (dLx / lenL) * L.mass1G * vs;
            const vPy = (dLy / lenL) * L.mass1G * vs;
            const vQx = (dRx / lenR) * L.mass2G * vs;
            const vQy = (dRy / lenR) * L.mass2G * vs;
            const dx = kx + vPx + vQx;
            const dy = ky + vPy + vQy;

            vecP.points([kx, ky, kx + vPx, ky + vPy]);
            vecQ.points([kx, ky, kx + vQx, ky + vQy]);
            dashP.points([kx + vPx, ky + vPy, dx, dy]);
            dashQ.points([kx + vQx, ky + vQy, dx, dy]);
            diagR.points([kx, ky, dx, dy]);
            diagTip.position({ x: dx, y: dy });
            resLbl.position({ x: dx + 6, y: dy - 4 });
            resLbl.text(`R=${L.computed.res}g`);
            angLbl.position({ x: kx - 22, y: ky - 18 });
            angLbl.text(`θ=${L.computed.angle}°`);
          }

          hintTxt.text(
            L.isSi
              ? 'කප්පි P₁/P₂ (↔), ගැටය, සහ ස්කන්ධ m₁/m₂ (↕) කැන්වසය තුළ ඇදගෙන යන්න'
              : 'Drag pulleys ‹P₁›/‹P₂› (↔), center knot, or hangers m₁/m₂ (↕) directly'
          );
        }, layer);
        anim.start();
      }

      // --- MODE: MOMENTS ---
      if (mode === 'moments') {
        layer.add(
          new Konva.Line({ points: [250, 192, 290, 192, 270, 126, 250, 192], closed: true, fill: '#475569', stroke: '#94a3b8', strokeWidth: 1.5 }),
          new Konva.Line({ points: [65, 120, 475, 120], stroke: '#334155', dash: [3, 3], strokeWidth: 1 })
        );

        const beamGroup = new Konva.Group({ x: 270, y: 120 });
        const ruler = new Konva.Rect({ x: -205, y: -6, width: 410, height: 12, cornerRadius: 2, fill: '#eab308', stroke: '#fef08a', strokeWidth: 1.2 });
        beamGroup.add(ruler);
        [-4, -3, -2, -1, 0, 1, 2, 3, 4].forEach((idx) => {
          beamGroup.add(new Konva.Line({ points: [idx * 45, -6, idx * 45, 0], stroke: '#0f172a', strokeWidth: 1.2 }));
        });
        beamGroup.add(new Konva.Circle({ x: 0, y: 0, radius: 3.5, fill: '#0f172a' }));

        const leftMass = new Konva.Group({
          x: -L.xCm * 4.2,
          y: 6,
          draggable: true,
          dragBoundFunc: (pos) => {
            const s = stage.scaleX() || 1;
            const localX = clamp(pos.x / s - 270, -168, -28);
            return { x: (270 + localX) * s, y: (120 + 6) * s };
          },
        });
        leftMass.add(
          new Konva.Line({ points: [0, 0, 0, 38], stroke: '#cbd5e1', strokeWidth: 2 }),
          new Konva.Rect({ x: -24, y: 36, width: 48, height: 26, cornerRadius: 4, fill: '#0284c7', stroke: '#7dd3fc', strokeWidth: 1.3 }),
          new Konva.Text({ x: -24, y: 44, width: 48, align: 'center', fill: '#ffffff', fontSize: 10.5, fontStyle: 'bold', fontFamily: 'monospace', text: `${L.knownMassG}g` })
        );
        leftMass.on('mouseenter', () => setCursor('ew-resize'));
        leftMass.on('mouseleave', () => setCursor('default'));
        leftMass.on('dragmove', () => {
          const dist = clamp(-leftMass.x() / 4.2, 8, 38);
          leftMass.position({ x: -dist * 4.2, y: 6 });
          setXCm(Number((Math.round(dist * 2) / 2).toFixed(1)));
        });

        const rightMass = new Konva.Group({
          x: L.yCm * 4.2,
          y: 6,
          draggable: true,
          dragBoundFunc: (pos) => {
            const s = stage.scaleX() || 1;
            const localX = clamp(pos.x / s - 270, 21, 168);
            return { x: (270 + localX) * s, y: (120 + 6) * s };
          },
        });
        const rightTxt = new Konva.Text({ x: -20, y: 44, width: 40, align: 'center', fill: '#ffffff', fontSize: 10.5, fontStyle: 'bold', fontFamily: 'monospace', text: 'W' });
        rightMass.add(
          new Konva.Line({ points: [0, 0, 0, 38], stroke: '#cbd5e1', strokeWidth: 2 }),
          new Konva.Circle({ x: 0, y: 50, radius: 17, fill: '#d97706', stroke: '#fde68a', strokeWidth: 1.5 }),
          rightTxt
        );
        rightMass.on('mouseenter', () => setCursor('ew-resize'));
        rightMass.on('mouseleave', () => setCursor('default'));
        rightMass.on('dragmove', () => {
          const dist = clamp(rightMass.x() / 4.2, 5, 38);
          rightMass.position({ x: dist * 4.2, y: 6 });
          setYCm(Number((Math.round(dist * 2) / 2).toFixed(1)));
        });

        beamGroup.add(leftMass, rightMass);

        const caption = new Konva.Text({
          x: 16,
          y: 214,
          width: 508,
          align: 'center',
          fill: '#cbd5e1',
          fontSize: 10.5,
          fontFamily: 'monospace',
          text: '',
        });

        layer.add(beamGroup, caption);

        anim = new Konva.Animation(() => {
          const targetA = L.computed.targetAngle ?? 0;
          if (L.running) {
            const force = (targetA - L.beamAngleCur) * 0.09;
            L.beamAngleVel = (L.beamAngleVel + force) * 0.84;
            L.beamAngleCur += L.beamAngleVel;
          }
          beamGroup.rotation((L.beamAngleCur * 180) / Math.PI);
          ruler.fill(L.computed.isBalanced ? '#22c55e' : '#eab308');
          leftMass.position({ x: -L.xCm * 4.2, y: 6 });
          rightMass.position({ x: clamp(L.yCm * 4.2, 21, 168), y: 6 });
          rightTxt.text(L.revealUnknown ? `${L.momentsUnknownG}g` : 'W');
          caption.fill(L.computed.isBalanced ? '#34d399' : '#cbd5e1');
          caption.text(
            L.computed.isBalanced
              ? L.isSi
                ? `සමතුලිතයි! x = ${L.xCm.toFixed(1)} cm · y = ${L.yCm.toFixed(1)} cm`
                : `LEVEL BALANCE! x = ${L.xCm.toFixed(1)} cm · y = ${L.yCm.toFixed(1)} cm`
              : L.isSi
                ? `තුලනය කිරීමට ${L.knownMassG}g හෝ W වමට/දකුණට ඇදගෙන යන්න (ඉලක්ක y = ${L.computed.yCm} cm)`
                : `Drag ${L.knownMassG}g or W horizontally to balance (Target y = ${L.computed.yCm} cm)`
          );
        }, layer);
        anim.start();
      }

      // --- MODE: YOUNGS ---
      if (mode === 'youngs') {
        layer.add(
          new Konva.Rect({ x: 135, y: 14, width: 270, height: 12, cornerRadius: 2, fill: '#475569', stroke: '#64748b', strokeWidth: 1 }),
          new Konva.Line({ points: [220, 26, 220, 180], stroke: '#94a3b8', strokeWidth: 2 }),
          new Konva.Rect({ x: 204, y: 180, width: 32, height: 24, cornerRadius: 3, fill: '#64748b' }),
          new Konva.Text({ x: 204, y: 187, width: 32, align: 'center', fill: '#ffffff', fontSize: 10, fontFamily: 'monospace', text: L.isSi ? 'මුල්' : 'Ref' }),
          new Konva.Rect({ x: 211, y: 106, width: 18, height: 42, fill: '#1e293b', stroke: '#38bdf8', strokeWidth: 1.2 })
        );

        const extPx = Math.min(26, (L.computed.extMm ?? 0) * 10);
        const testWire = new Konva.Line({ points: [310, 26, 310, 162 + extPx], stroke: '#38bdf8', strokeWidth: 2.3 });
        const vernierScale = new Konva.Rect({ x: 301, y: 106 + extPx, width: 18, height: 28, fill: '#0f172a', stroke: '#34d399', strokeWidth: 1.3 });

        const hanger = new Konva.Group({ x: 310, y: 162 + extPx });
        hanger.add(
          new Konva.Rect({ x: -28, y: 0, width: 56, height: 26, cornerRadius: 4, fill: '#d97706', stroke: '#fde68a', strokeWidth: 1.3 }),
          new Konva.Text({ x: -28, y: 7, width: 56, align: 'center', fill: '#ffffff', fontSize: 10.5, fontStyle: 'bold', fontFamily: 'monospace', text: `${L.youngLoadKg} kg +` })
        );
        hanger.on('mouseenter', () => setCursor('pointer'));
        hanger.on('mouseleave', () => setCursor('default'));
        hanger.on('click tap', () => {
          setYoungLoadKg((k) => (k >= 5 ? 1 : k + 1));
        });

        const caption = new Konva.Text({
          x: 16,
          y: 218,
          width: 508,
          align: 'center',
          fill: '#cbd5e1',
          fontSize: 10.5,
          fontFamily: 'monospace',
          text: L.isSi
            ? `බර එල්ලුම ක්ලික් කර 1 kg එක් කරන්න · Y = ${L.youngGpaVal} GPa · විතතිය e = ${L.computed.extMm} mm`
            : `Click hanger to step +1 kg · Y = ${L.youngGpaVal} GPa · Extension e = ${L.computed.extMm} mm`,
        });

        layer.add(testWire, vernierScale, hanger, caption);
      }

      return () => {
        if (anim) anim.stop();
      };
    },
    [mode, onSetInteraction]
  );

  // Interactive Test Examples per mode
  const examples: LabExamplePreset[] = useMemo(() => {
    if (mode === 'parallelogram') {
      return [
        {
          id: 'std',
          label: 'Standard (W₃=250g)',
          labelSi: 'සම්මත (W₃=250g)',
          active: paraUnknownG === 250 && pulleyLX === 108 && pulleyRX === 432,
          onSelect: () => {
            setParaUnknownG(250);
            setMass1G(175);
            setMass2G(200);
            setPulleyLX(108);
            setPulleyRX(432);
          },
        },
        {
          id: 'light',
          label: 'Light Test W₃=180g',
          labelSi: 'සැහැල්ලු W₃=180g',
          active: paraUnknownG === 180,
          onSelect: () => {
            setParaUnknownG(180);
            setMass1G(125);
            setMass2G(150);
          },
        },
        {
          id: 'heavy',
          label: 'Heavy Test W₃=320g',
          labelSi: 'බර W₃=320g',
          active: paraUnknownG === 320,
          onSelect: () => {
            setParaUnknownG(320);
            setMass1G(225);
            setMass2G(250);
          },
        },
        {
          id: 'wide',
          label: 'Wide Pulleys',
          labelSi: 'පුළුල් කප්පි',
          active: pulleyLX === 76 && pulleyRX === 464,
          onSelect: () => {
            setPulleyLX(76);
            setPulleyRX(464);
          },
        },
      ];
    }
    if (mode === 'moments') {
      return [
        {
          id: 'std',
          label: 'Standard W=140g',
          labelSi: 'සම්මත W=140g',
          active: momentsUnknownG === 140,
          onSelect: () => {
            setMomentsUnknownG(140);
            setXCm(21);
            setYCm(15);
          },
        },
        {
          id: 'heavy',
          label: 'Heavy Rock W=210g',
          labelSi: 'බර ගල W=210g',
          active: momentsUnknownG === 210,
          onSelect: () => {
            setMomentsUnknownG(210);
            setXCm(31.5);
            setYCm(15);
          },
        },
        {
          id: 'light',
          label: 'Light Sample W=90g',
          labelSi: 'සැහැල්ලු W=90g',
          active: momentsUnknownG === 90,
          onSelect: () => {
            setMomentsUnknownG(90);
            setXCm(18);
            setYCm(20);
          },
        },
      ];
    }
    if (mode === 'pendulum') {
      return [
        {
          id: 'earth',
          label: 'Earth (9.78 m/s²)',
          labelSi: 'පෘථිවිය (9.78)',
          active: Math.abs(gravityG - 9.78) < 0.05,
          onSelect: () => setGravityG(9.78),
        },
        {
          id: 'moon',
          label: 'Moon (1.62 m/s²)',
          labelSi: 'චන්ද්‍රයා (1.62)',
          active: Math.abs(gravityG - 1.62) < 0.05,
          onSelect: () => setGravityG(1.62),
        },
        {
          id: 'jupiter',
          label: 'High-g (15.0 m/s²)',
          labelSi: 'අධි-g (15.0)',
          active: Math.abs(gravityG - 15.0) < 0.05,
          onSelect: () => setGravityG(15.0),
        },
      ];
    }
    if (mode === 'spring') {
      return [
        {
          id: 'soft',
          label: 'Soft (15 N/m)',
          labelSi: 'මෘදු දුන්න (15)',
          active: springKVal === 15,
          onSelect: () => setSpringKVal(15),
        },
        {
          id: 'std',
          label: 'Standard (24.5 N/m)',
          labelSi: 'සම්මත (24.5)',
          active: springKVal === 24.5,
          onSelect: () => setSpringKVal(24.5),
        },
        {
          id: 'stiff',
          label: 'Stiff (45 N/m)',
          labelSi: 'දැඩි දුන්න (45)',
          active: springKVal === 45,
          onSelect: () => setSpringKVal(45),
        },
      ];
    }
    return [
      {
        id: 'steel',
        label: 'Steel (200 GPa)',
        labelSi: 'වානේ (200 GPa)',
        active: youngGpaVal === 200,
        onSelect: () => setYoungGpaVal(200),
      },
      {
        id: 'copper',
        label: 'Copper (117 GPa)',
        labelSi: 'තඹ (117 GPa)',
        active: youngGpaVal === 117,
        onSelect: () => setYoungGpaVal(117),
      },
      {
        id: 'brass',
        label: 'Brass (100 GPa)',
        labelSi: 'පිත්තල (100 GPa)',
        active: youngGpaVal === 100,
        onSelect: () => setYoungGpaVal(100),
      },
    ];
  }, [mode, paraUnknownG, pulleyLX, pulleyRX, momentsUnknownG, gravityG, springKVal, youngGpaVal]);

  const handleCapture = () => {
    onSetInteraction?.('interacted', true);
    if (mode === 'parallelogram') {
      onCaptureRow({ m1: mass1G, m2: mass2G, angle: computed.angle ?? 90, resultant: computed.res ?? paraUnknownG });
    } else if (mode === 'moments') {
      onCaptureRow({ x: xCm, y: Number(yCm.toFixed(2)) });
    } else if (mode === 'pendulum') {
      const t20Used = timedT20Sec ?? computed.t20 ?? 28;
      const tSingle = t20Used / 20;
      onCaptureRow({ l: pendLenM, t20: Number(t20Used.toFixed(2)), T2: Number((tSingle * tSingle).toFixed(3)) });
    } else if (mode === 'spring') {
      const t20Used = timedT20Sec ?? computed.t20 ?? 10;
      const tSingle = t20Used / 20;
      onCaptureRow({ m: springMassKg, t20: Number(t20Used.toFixed(2)), T2: Number((tSingle * tSingle).toFixed(3)) });
    } else {
      onCaptureRow({ M: youngLoadKg, e: computed.extMm ?? 0.5 });
    }
  };

  const readoutText = useMemo(() => {
    if (mode === 'pendulum') {
      return `l = ${pendLenM.toFixed(2)} m · θ₀ = ${releaseDeg}° · t₂₀ = ${computed.t20} s · T² = ${computed.T2} s²`;
    }
    if (mode === 'spring') {
      return `m = ${springMassKg.toFixed(2)} kg · t₂₀ = ${computed.t20} s · T² = ${computed.T2} s²`;
    }
    if (mode === 'parallelogram') {
      return computed.valid
        ? `θ = ${computed.angle}° · R = ${computed.res} g-wt`
        : isSi
          ? `m₁ + m₂ (${mass1G + mass2G}g) > W₃ විය යුතුය`
          : `m₁ + m₂ (${mass1G + mass2G}g) must exceed W₃`;
    }
    if (mode === 'moments') {
      const tiltTxt = isSi
        ? (computed.netTorque ?? 0) > 0 ? 'වම බරයි' : 'දකුණ බරයි'
        : (computed.netTorque ?? 0) > 0 ? 'Left Heavy' : 'Right Heavy';
      return `x = ${xCm.toFixed(1)} cm · y = ${yCm.toFixed(1)} cm · ${
        computed.isBalanced ? (isSi ? 'තුලිතයි!' : 'BALANCED!') : tiltTxt
      }`;
    }
    return `M = ${youngLoadKg} kg · e = ${computed.extMm} mm`;
  }, [mode, pendLenM, releaseDeg, computed, isSi, springMassKg, mass1G, mass2G, xCm, yCm, youngLoadKg]);

  const hasContinuousMotion = mode !== 'youngs';

  const modeLabelSi: Record<string, string> = {
    parallelogram: 'බල සමාන්තරාස්‍ර නියමය',
    moments: 'ඝූර්ණ මූලධර්මය',
    pendulum: 'සරල අවලම්බය',
    spring: 'හෙලික්සීය දුන්න',
    youngs: 'යං මාපාංකය',
  };

  const modeLabelEn: Record<string, string> = {
    parallelogram: 'Parallelogram of Forces',
    moments: 'Principle of Moments',
    pendulum: 'Simple Pendulum',
    spring: 'Helical Spring',
    youngs: "Young's Modulus",
  };

  const stageNode = (
      <div className="rounded-xl border border-slate-200/80 bg-slate-950 p-4 text-slate-100 dark:border-white/10">
        <LabCanvasHeader
          title={isSi ? (modeLabelSi[mode] || mode) : (modeLabelEn[mode] || mode)}
          hint={t('lab.dragHint')}
          readout={readoutText}
        />

        <KonvaCanvas
          logicalWidth={540}
          logicalHeight={240}
          onBuildStage={buildKonvaStage}
          deps={[mode, youngLoadKg, youngGpaVal, isSi]}
        />
      </div>
  );

  return (
    <div className="space-y-4">
      {mode === 'pendulum' ? (
        <LabViewportTabs
          preset="pendulum_3d"
          liquidLevel={(pendLenM - 0.35) / 0.75}
          angleDeg={releaseDeg}
          caption3d={readoutText}
        >
          {stageNode}
        </LabViewportTabs>
      ) : (
        stageNode
      )}

      {/* Interactive Test Examples */}
      <LabExampleBar examples={examples} />

      {/* Sliders (Radix UI Slider) */}
      <div className={`grid grid-cols-1 gap-3 ${mode === 'pendulum' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {mode === 'pendulum' && (
          <>
            <LabSlider
              label={isSi ? 'අවලම්බ දිග l' : 'Pendulum Length l'}
              valueText={`${pendLenM.toFixed(2)} m`}
              min={0.4}
              max={1.0}
              step={0.05}
              value={pendLenM}
              onChange={(v) => {
                setPendLenM(v);
                onSetInteraction?.('interacted', true);
              }}
            />
            <LabSlider
              label={isSi ? 'නිදහස් කෝණය θ₀' : 'Release Angle θ₀'}
              valueText={`${releaseDeg}°`}
              min={4}
              max={30}
              step={1}
              value={releaseDeg}
              onChange={(v) => {
                setReleaseDeg(v);
                liveRef.current.pendTheta = (v * Math.PI) / 180;
                liveRef.current.pendOmega = 0;
                onSetInteraction?.('interacted', true);
              }}
            />
            <LabSlider
              label={isSi ? 'ගුරුත්වජ ත්වරණය g' : 'Gravity g'}
              valueText={`${gravityG.toFixed(2)} m/s²`}
              min={1.5}
              max={16.0}
              step={0.1}
              value={gravityG}
              onChange={(v) => {
                setGravityG(v);
                onSetInteraction?.('interacted', true);
              }}
            />
          </>
        )}

        {mode === 'spring' && (
          <>
            <LabSlider
              label={isSi ? 'එල්ලූ ස්කන්ධය m' : 'Suspended Mass m'}
              valueText={`${springMassKg.toFixed(2)} kg`}
              min={0.1}
              max={0.5}
              step={0.05}
              value={springMassKg}
              onChange={setSpringMassKg}
            />
            <LabSlider
              label={isSi ? 'දුනු නියතය k' : 'Spring Stiffness k'}
              valueText={`${springKVal.toFixed(1)} N/m`}
              min={15}
              max={45}
              step={1}
              value={springKVal}
              onChange={setSpringKVal}
            />
          </>
        )}

        {mode === 'parallelogram' && (
          <>
            <LabSlider
              label={isSi ? 'වම් ස්කන්ධය m₁' : 'Left Mass m₁'}
              valueText={`${mass1G} g`}
              min={100}
              max={300}
              step={5}
              value={mass1G}
              onChange={setMass1G}
            />
            <LabSlider
              label={isSi ? 'දකුණු ස්කන්ධය m₂' : 'Right Mass m₂'}
              valueText={`${mass2G} g`}
              min={100}
              max={300}
              step={5}
              value={mass2G}
              onChange={setMass2G}
            />
            <LabSlider
              label={isSi ? 'පරීක්ෂණ නොදන්නා භාරය W₃' : 'Unknown Test Weight W₃'}
              valueText={`${paraUnknownG} g`}
              min={150}
              max={350}
              step={10}
              value={paraUnknownG}
              onChange={setParaUnknownG}
              className="sm:col-span-2"
            />
          </>
        )}

        {mode === 'moments' && (
          <>
            <LabSlider
              label={isSi ? `දන්නා ${knownMassG}g දුර x` : `Known ${knownMassG}g Distance x`}
              valueText={`${xCm.toFixed(1)} cm`}
              min={8}
              max={38}
              step={0.5}
              value={xCm}
              onChange={setXCm}
            />
            <LabSlider
              label={isSi ? 'නොදන්නා W දුර y' : 'Unknown W Distance y'}
              valueText={`${yCm.toFixed(1)} cm`}
              min={5}
              max={38}
              step={0.5}
              value={yCm}
              onChange={setYCm}
            />
            <LabSlider
              label={isSi ? 'පරීක්ෂණ නොදන්නා ස්කන්ධය W' : 'Test Object Mass W'}
              valueText={`${momentsUnknownG} g`}
              min={80}
              max={240}
              step={10}
              value={momentsUnknownG}
              onChange={setMomentsUnknownG}
              className="sm:col-span-2"
            />
          </>
        )}

        {mode === 'youngs' && (
          <LabSlider
            label={isSi ? 'යෙදූ භාරය M' : 'Slotted Load M'}
            valueText={`${youngLoadKg} kg`}
            min={1}
            max={5}
            step={1}
            value={youngLoadKg}
            onChange={setYoungLoadKg}
            className="sm:col-span-2"
          />
        )}
      </div>

      {/* Studio Bench Stopwatch for Timing Oscillations (Pendulum / Helical Spring) */}
      {(mode === 'pendulum' || mode === 'spring') && (
        <BenchStopwatch
          cyclePeriodSec={computed.T}
          targetCycles={20}
          onCaptureTime={(sec, cyc) => {
            const normalized20 = cyc > 0 ? Number(((sec / cyc) * 20).toFixed(2)) : sec;
            setTimedT20Sec(normalized20);
            onSetInteraction?.('interacted', true);
          }}
        />
      )}

      {/* Optional Triple-Beam Balance Verification for Unknown Mass (Moments / Parallelogram) */}
      {(mode === 'moments' || mode === 'parallelogram') && showBalance && (
        <TripleBeamBalance
          targetMassG={mode === 'moments' ? momentsUnknownG : paraUnknownG}
          panItemKind="solid"
          panItemLabel={isSi ? 'නොදන්නා භාරය W' : 'Unknown Specimen W'}
        />
      )}

      {/* Unified Theme-Safe Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <LabButton variant="primary" onClick={handleCapture}>
          <Plus className="h-3.5 w-3.5" />
          {t('lab.recordReading')}
          {timedT20Sec !== null && (mode === 'pendulum' || mode === 'spring')
            ? ` (${timedT20Sec.toFixed(1)}s)`
            : ''}
        </LabButton>

        {(mode === 'moments' || mode === 'parallelogram') && (
          <LabButton
            size="xs"
            variant={showBalance ? 'active' : 'secondary'}
            onClick={() => setShowBalance((b) => !b)}
          >
            <Scale className="h-3.5 w-3.5" />
            {showBalance
              ? isSi ? 'තුලාව සඟවන්න' : 'Hide Balance'
              : isSi ? 'තුලාවෙන් බර කිරන්න' : 'Check Mass on Balance'}
          </LabButton>
        )}

        {mode === 'moments' && (
          <>
            <LabButton
              variant="amber"
              onClick={() => setRevealUnknown((v) => !v)}
            >
              {revealUnknown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {revealUnknown
                ? isSi ? 'සැබෑ W සඟවන්න' : 'Hide True W'
                : isSi ? 'සැබෑ W පෙන්වන්න' : 'Reveal True W'}
            </LabButton>
            <LabButton
              variant="emerald"
              onClick={() => setYCm(Number(((knownMassG * xCm) / momentsUnknownG).toFixed(1)))}
            >
              {t('lab.autoBalance')} ({computed.yCm} cm)
            </LabButton>
          </>
        )}

        {mode === 'parallelogram' && (
          <>
            <LabButton
              variant={showVectors ? 'active' : 'secondary'}
              onClick={() => setShowVectors((v) => !v)}
            >
              {showVectors ? t('lab.hideVectors') : t('lab.showVectors')}
            </LabButton>
            <LabButton
              variant="amber"
              onClick={() => setRevealUnknown((v) => !v)}
            >
              {revealUnknown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {revealUnknown ? t('lab.hideW3') : t('lab.revealW3')}
            </LabButton>
          </>
        )}

        {hasContinuousMotion && (
          <LabButton variant="secondary" onClick={() => setRunning((r) => !r)}>
            {running ? t('lab.pauseMotion') : t('lab.resumeMotion')}
          </LabButton>
        )}

        <LabButton variant="secondary" onClick={handleReset}>
          <RotateCcw className="h-3.5 w-3.5" />
          {t('common.reset')}
        </LabButton>
      </div>
    </div>
  );
};
