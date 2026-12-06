import { createSeededRng, quantizeWithNoise, sampleGaussian } from './labSimUtils.ts';

/**
 * Calorimetry & Thermal Physics World Models (pure TypeScript).
 * Hidden true constants drive the simulated temperature & mass equilibrium,
 * while observables returned to the student contain realistic least-count noise
 * and calorimeter heat capacity (m_c * c_c) effects — never leaking true constants.
 */

export interface LatentFusionWorldParams {
  attemptSeed: number;
  calMassG: number;
  calSpecHeatJkgK: number; // Copper ≈ 390 J/(kg·K)
  waterMassG: number;
  roomTempC: number;
  dewPointC: number;
  initialWaterC: number; // theta_1
  iceAddedG: number;
  iceBlotted: boolean;
  jacketOn: boolean;
  stirred: boolean;
  parallaxOffsetDegC?: number; // observer eye shift on thermometer
}

export interface LatentFusionObservable {
  mCalG: number; // mass of empty calorimeter + stirrer (0.1 g LC)
  mCalWaterG: number; // mass of calorimeter + warm water (0.1 g LC)
  waterMassWeighedG: number;
  theta1ObservedC: number; // 0.2 °C LC
  theta2TrueC: number;
  theta2ObservedC: number; // 0.2 °C LC (+ optional parallax)
  mFinalG: number; // mass of calorimeter + water + melted ice (+ clinging wet water)
  mIceWeighedG: number; // mFinal - mCalWater
  studentExpectedLfKjKg: number; // value computed ONLY from noisy mCal, mW, theta1, theta2, mIce
  dewCondensed: boolean;
  heatCompensated: boolean;
  activeMistakes: Array<'wet_ice' | 'no_jacket' | 'no_compensation' | 'below_dew_point' | 'unstirred'>;
}

export function createLatentFusionAttempt(attemptSeed: number): {
  trueLfKjKg: number;
  calMassG: number;
  calSpecHeatJkgK: number;
  waterMassG: number;
  roomTempC: number;
  dewPointC: number;
} {
  const rng = createSeededRng(`phy27-${attemptSeed}`);
  return {
    // Hidden true constant with slight batch variation around 334 kJ/kg
    trueLfKjKg: Number((334 + sampleGaussian(rng, 0, 1.2)).toFixed(2)),
    calMassG: Number((62.4 + sampleGaussian(rng, 0, 1.8)).toFixed(1)),
    calSpecHeatJkgK: 390, // Copper calorimeter
    waterMassG: Number((175 + sampleGaussian(rng, 0, 4.5)).toFixed(1)),
    roomTempC: 28.0,
    dewPointC: 20.6,
  };
}

export function simulateLatentFusionWorld(
  params: LatentFusionWorldParams,
  hiddenTrueLfKjKg: number
): LatentFusionObservable {
  const rng = createSeededRng(
    `phy27-obs-${params.attemptSeed}-${params.iceAddedG}-${params.initialWaterC}-${params.iceBlotted ? 1 : 0}-${params.jacketOn ? 1 : 0}-${params.stirred ? 1 : 0}`
  );

  const cw = 4.186; // kJ/(kg·K)
  const cc = params.calSpecHeatJkgK / 1000; // kJ/(kg·K)
  const mcKg = params.calMassG / 1000;
  const mwKg = params.waterMassG / 1000;
  const calWaterHeatCap = mcKg * cc + mwKg * cw; // kJ/K

  const mIceDryKg = Math.max(0.002, params.iceAddedG / 1000);
  // Wet unblotted ice carries ~11% clinging 0 °C liquid water that contributes to m_final without absorbing L_f
  const clingingFrac = params.iceBlotted ? 0 : 0.11;
  const mClingingKg = mIceDryKg * clingingFrac;
  const mTotalAddedKg = mIceDryKg + mClingingKg;

  // Ideal energy conservation for dry ice melting + liquid mixing:
  // (m_c c_c + m_w c_w)(theta1 - theta2) = m_ice_dry * L_f + (m_ice_dry + m_clinging) * c_w * theta2
  let theta2 =
    (calWaterHeatCap * params.initialWaterC - mIceDryKg * hiddenTrueLfKjKg) /
    (calWaterHeatCap + mTotalAddedKg * cw);

  // Newton cooling heat exchange with surroundings during mixing (~90 s)
  const meanTemp = (params.initialWaterC + theta2) / 2;
  const kExchange = params.jacketOn ? 0.085 : 0.24; // unlagged cup exchanges ~3x faster
  const ambientDrift = (params.roomTempC - meanTemp) * kExchange;
  theta2 += ambientDrift;

  // Unstirred pocket stratification lowers thermometer bulb equilibrium reading slightly
  if (!params.stirred) {
    theta2 -= 0.45;
  }

  // Condensation below room dew point releases L_v (~2260 kJ/kg) onto calorimeter exterior, warming cup
  const dewCondensed = theta2 < params.dewPointC;
  if (dewCondensed) {
    const dewSeverity = Math.min(1.5, (params.dewPointC - theta2) * 0.28);
    theta2 += dewSeverity;
  }

  theta2 = Math.max(1.5, Math.min(params.initialWaterC - 0.5, theta2));

  // Quantized instrument readings with realistic least-count noise (0.1 g balance, 0.2 °C thermometer)
  const mCalG = quantizeWithNoise(rng, params.calMassG, 0.1, 0.4);
  const mCalWaterTrueG = params.calMassG + params.waterMassG;
  const mCalWaterG = quantizeWithNoise(rng, mCalWaterTrueG, 0.1, 0.45);
  const waterMassWeighedG = Number((mCalWaterG - mCalG).toFixed(1));

  const mFinalTrueG = mCalWaterTrueG + mTotalAddedKg * 1000;
  const mFinalG = quantizeWithNoise(rng, mFinalTrueG, 0.1, 0.5);
  const mIceWeighedG = Number(Math.max(0.5, mFinalG - mCalWaterG).toFixed(1));

  const parallax = params.parallaxOffsetDegC ?? 0;
  const theta1ObservedC = quantizeWithNoise(rng, params.initialWaterC + parallax, 0.2, 0.4);
  const theta2ObservedC = quantizeWithNoise(rng, theta2 + parallax, 0.2, 0.45);

  const studentExpectedLfKjKg = computeStudentLatentFusion(
    mCalG,
    waterMassWeighedG,
    params.calSpecHeatJkgK,
    theta1ObservedC,
    theta2ObservedC,
    mIceWeighedG
  );

  const heatCompensated =
    params.initialWaterC >= params.roomTempC + 3 &&
    Math.abs(params.initialWaterC + theta2 - 2 * params.roomTempC) <= 4.5;

  const activeMistakes: LatentFusionObservable['activeMistakes'] = [];
  if (!params.iceBlotted) activeMistakes.push('wet_ice');
  if (!params.jacketOn) activeMistakes.push('no_jacket');
  if (params.initialWaterC < params.roomTempC + 2.5) activeMistakes.push('no_compensation');
  if (dewCondensed) activeMistakes.push('below_dew_point');
  if (!params.stirred) activeMistakes.push('unstirred');

  return {
    mCalG,
    mCalWaterG,
    waterMassWeighedG,
    theta1ObservedC,
    theta2TrueC: Number(theta2.toFixed(2)),
    theta2ObservedC,
    mFinalG,
    mIceWeighedG,
    studentExpectedLfKjKg,
    dewCondensed,
    heatCompensated,
    activeMistakes,
  };
}

/**
 * Computes L_f (kJ/kg) strictly from student-measured observable quantities.
 */
export function computeStudentLatentFusion(
  calMassG: number,
  waterMassG: number,
  calSpecHeatJkgK: number,
  theta1C: number,
  theta2C: number,
  iceMassG: number
): number {
  const mc = Math.max(0, calMassG) / 1000;
  const mw = Math.max(0.01, waterMassG) / 1000;
  const mIce = Math.max(0.0005, iceMassG) / 1000;
  const cw = 4.186;
  const cc = calSpecHeatJkgK / 1000;
  const totalCap = mc * cc + mw * cw;
  const lf = (totalCap * (theta1C - theta2C) - mIce * cw * theta2C) / mIce;
  return Number(Math.max(0, lf).toFixed(1));
}
