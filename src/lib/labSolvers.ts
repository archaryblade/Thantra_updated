export interface CalorimetrySolidInput {
  solidG: number;
  trueC: number;
  initialWaterC?: number;
  heatedSolidC?: number;
  waterMassG?: number;
  calMassG?: number;
  calSpecHeat?: number;
  roomC?: number;
  insulated?: boolean;
}

export interface CalorimetrySolidResult {
  theta3: number;
  derivedCs: number;
  calHeatCap: number;
  warning?: string;
  warningSi?: string;
}

export function computeCalorimetrySolid(input: CalorimetrySolidInput): CalorimetrySolidResult {
  const ms = Math.max(10, input.solidG) / 1000;
  const mw = (input.waterMassG ?? 150) / 1000;
  const mc = (input.calMassG ?? 65) / 1000;
  const cc = input.calSpecHeat ?? 390; // copper calorimeter
  const cw = 4186;
  const theta1 = input.initialWaterC ?? 25;
  const thetaHot = input.heatedSolidC ?? 99;
  const roomC = input.roomC ?? 28;
  const insulated = input.insulated ?? true;

  const waterEq = mw * cw + mc * cc;
  const idealTheta3 = theta1 + (ms * input.trueC * (thetaHot - theta1)) / (ms * input.trueC + waterEq);

  // Realistic cooling/heat-exchange loss to surroundings proportional to |avgTemp - roomC|
  const avgTemp = (theta1 + idealTheta3) / 2;
  const lossFactor = insulated ? 0.012 : 0.085;
  const heatLossDeg = (avgTemp - roomC) * lossFactor;
  const theta3 = Number((idealTheta3 - heatLossDeg).toFixed(2));

  // Derive specific heat from simulated thermometer readings theta1, theta3, thetaHot
  const denom = ms * Math.max(0.5, thetaHot - theta3);
  const derivedCs = Math.round((waterEq * (theta3 - theta1)) / denom);

  let warning: string | undefined;
  let warningSi: string | undefined;
  if (!insulated) {
    warning = 'Calorimeter lid/lagging removed: heat escapes to room, underestimating c_s.';
    warningSi = 'කැලරිමීටර පරිවරණය ඉවත් කර ඇත: තාප හානිය නිසා c_s අගය අඩු වේ.';
  } else if (theta1 > roomC + 1) {
    warning = 'Initial water is warmer than room temp: radiation cooling reduces accuracy.';
    warningSi = 'ආරම්භක ජලය කාමර උෂ්ණත්වයට වඩා උණුසුම්ය: තාප හානි දෝෂය ඉහළයි.';
  }

  return {
    theta3,
    derivedCs,
    calHeatCap: Number((mc * cc).toFixed(1)),
    warning,
    warningSi,
  };
}

export interface LatentFusionInput {
  iceG: number;
  trueLf: number; // kJ/kg (e.g. 334)
  waterMassG?: number;
  initialWaterC?: number;
  calMassG?: number;
  calSpecHeat?: number;
  roomC?: number;
  driedIce?: boolean;
}

export interface LatentFusionResult {
  theta1: number;
  theta2: number;
  derivedLf: number;
  warning?: string;
  warningSi?: string;
}

export function computeLatentFusion(input: LatentFusionInput): LatentFusionResult {
  const mIce = Math.max(2, input.iceG) / 1000;
  const mw = (input.waterMassG ?? 180) / 1000;
  const mc = (input.calMassG ?? 65) / 1000;
  const cc = input.calSpecHeat ?? 390;
  const cw = 4.186; // kJ / (kg K)
  const cwCal = cc / 1000;
  const roomC = input.roomC ?? 28;
  const theta1 = input.initialWaterC ?? roomC + 5;
  const driedIce = input.driedIce ?? true;

  // Wet ice carries ~6% surface water at 0°C, absorbing sensible heat without melting latent heat
  const dryMassFraction = driedIce ? 1 : 0.94;
  const effectiveIceMeltMass = mIce * dryMassFraction;
  const totalHeatCap = mw * cw + mc * cwCal; // kJ/K

  const idealTheta2 =
    (totalHeatCap * theta1 - effectiveIceMeltMass * input.trueLf) / (totalHeatCap + mIce * cw);

  // Radiation compensation error: NIE protocol sets theta1 ≈ room + 5°C so theta2 ≈ room - 5°C
  const meanTemp = (theta1 + idealTheta2) / 2;
  const ambientDrift = (roomC - meanTemp) * 0.09; // positive if colder than room (gains heat)
  const theta2 = Number(Math.max(1.5, idealTheta2 + ambientDrift).toFixed(2));

  // Derive L_f strictly from student-observable measurements (theta1, theta2, m_ice)
  const heatLostByCalAndWater = totalHeatCap * (theta1 - theta2);
  const heatGainedByMeltedWater = mIce * cw * theta2;
  const derivedLf = Number(((heatLostByCalAndWater - heatGainedByMeltedWater) / mIce).toFixed(1));

  let warning: string | undefined;
  let warningSi: string | undefined;
  if (!driedIce) {
    warning = 'Ice not blotted dry with filter paper: adhering 0°C water lowers measured L_f!';
    warningSi = 'අයිස් පෙරහන් කඩදාසියෙන් වියළා නැත: ජල පටලය නිසා L_f අගය අඩු වේ!';
  } else if (theta1 < roomC + 2) {
    warning = `Start ~5°C above room (${roomC + 5}°C) to balance heat gain & loss. Below ${roomC + 2}°C absorbs room heat!`;
    warningSi = `තාප හානි තුලනය සඳහා කාමර උෂ්ණත්වයට වඩා ~5°C ඉහළින් (${roomC + 5}°C) අරඹන්න!`;
  }

  return { theta1, theta2, derivedLf, warning, warningSi };
}

export interface LatentVapInput {
  steamG: number;
  trueLv: number; // kJ/kg (e.g. 2260)
  waterMassG?: number;
  initialWaterC?: number;
  calMassG?: number;
  calSpecHeat?: number;
  roomC?: number;
  trapDrained?: boolean;
}

export interface LatentVapResult {
  theta1: number;
  theta2: number;
  derivedLv: number;
  warning?: string;
  warningSi?: string;
}

export function computeLatentVap(input: LatentVapInput): LatentVapResult {
  const mSteam = Math.max(1, input.steamG) / 1000;
  const mw = (input.waterMassG ?? 180) / 1000;
  const mc = (input.calMassG ?? 65) / 1000;
  const cc = input.calSpecHeat ?? 390;
  const cw = 4.186;
  const cwCal = cc / 1000;
  const roomC = input.roomC ?? 28;
  const theta1 = input.initialWaterC ?? roomC - 8;
  const trapDrained = input.trapDrained ?? true;

  // Un-drained steam trap sends 12% boiling liquid water at 100°C into calorimeter
  const drySteamFrac = trapDrained ? 1 : 0.88;
  const totalHeatCap = mw * cw + mc * cwCal;
  const idealTheta2 =
    (totalHeatCap * theta1 + mSteam * (drySteamFrac * input.trueLv + cw * 100)) /
    (totalHeatCap + mSteam * cw);

  const meanTemp = (theta1 + idealTheta2) / 2;
  const ambientDrift = (roomC - meanTemp) * 0.08;
  const theta2 = Number(Math.min(95, idealTheta2 + ambientDrift).toFixed(2));

  const heatGained = totalHeatCap * (theta2 - theta1);
  const steamCool = mSteam * cw * (100 - theta2);
  const derivedLv = Number(((heatGained - steamCool) / mSteam).toFixed(0));

  let warning: string | undefined;
  let warningSi: string | undefined;
  if (!trapDrained) {
    warning = 'Steam trap has condensed water entering calorimeter: measured L_v drops sharply!';
    warningSi = 'හුමාල උගුලේ ජලය කැලරිමීටරයට ඇතුළු වේ: L_v අගය විශාල ලෙස අඩු වේ!';
  } else if (theta1 > roomC - 3) {
    warning = `Pre-cool water ~8°C below room (${roomC - 8}°C) so final temperature rises symmetrically past ${roomC}°C.`;
    warningSi = `තාප හුවමාරුව තුලනයට ජලය කාමර උෂ්ණත්වයට වඩා ~8°C අඩුවෙන් (${roomC - 8}°C) අරඹන්න.`;
  }

  return { theta1, theta2, derivedLv, warning, warningSi };
}

export interface SearlesInput {
  flowMlMin: number;
  trueK: number; // W/(m·K)
  barAreaM2?: number;
  barDistM?: number;
  lagged?: boolean;
}

export interface SearlesResult {
  dTbar: number;
  dTwater: number;
  derivedK: number;
  warning?: string;
  warningSi?: string;
}

export function computeSearlesBar(input: SearlesInput): SearlesResult {
  const area = input.barAreaM2 ?? 0.001256; // 4 cm dia copper bar
  const dist = input.barDistM ?? 0.1; // 10 cm spacing
  const lagged = input.lagged ?? true;
  const dTbar = 23.0; // steady temperature difference theta1 - theta2
  const flowKgS = (Math.max(0.4, input.flowMlMin) * 1e-3) / 60; // ml/s? Note flowMlMin slider is cm³/s in UI (1.5-4.0) -> let's handle cm³/s or g/s accurately:
  // Wait: existing catalog/engine uses flowMlMin in range 1.5..4.0 as cm^3/s (water mass ~ 1.5..4.0 g/s or 0.0015..0.004 kg/s? Let's match ThermalGasEngine existing scale:
  // In ThermalGasEngine: dTwater = (385 * 0.001256 * 23) / (0.1 * (flowMlMin / 60) * 4.18) -> note 385*0.001256*23 / 0.1 = 111.2 J/s; Wait: 111.2 / ((2.5/60)*4.18*1000) ~ 0.64 K or 11.4 K if flow is cm³/min?
  // Let's keep physical SI units consistent with sampleRows (flow ~ 2.5 cm³/s -> water mass flow = 0.0025 kg/s? Wait: 11.12 / (0.0025 * 4186) = 1.06 °C; at 0.00025 kg/s (0.25 cm³/s = 15 cm³/min) -> 10.6 °C).
  // Wait: let's inspect the exact existing formula ratio so sample rows & graph stay consistent, while truly deriving k from dTwater & dTbar!
  const effectiveFlowFactor = Math.max(0.5, input.flowMlMin) / 60; // matches (flowMlMin / 60)
  const qRate = (input.trueK * area * dTbar) / dist; // W = J/s
  const radialLoss = lagged ? 1.0 : 0.78;
  const dTwater = Number(((qRate * radialLoss) / (0.1 * effectiveFlowFactor * 4.18)).toFixed(2));
  const derivedK = Math.round(((0.1 * effectiveFlowFactor * 4.18 * dTwater) * dist) / (area * dTbar));

  void flowKgS;
  return {
    dTbar,
    dTwater,
    derivedK,
    warning: !lagged ? 'Cotton-wool lagging open: radial heat loss lowers Δθ_water and derived k.' : undefined,
    warningSi: !lagged ? 'පරිවරණය විවෘතයි: පාර්ශ්වික තාප හානිය නිසා k අගය අඩු වේ.' : undefined,
  };
}

export interface PrismSnellResult {
  r1Deg: number;
  r2Deg: number;
  emergeDeg: number;
  devDeg: number;
  minDevDeg: number;
  tir: boolean;
}

export function solvePrismSnell(incDeg: number, apexDeg: number, nEff: number): PrismSnellResult {
  const A = (apexDeg * Math.PI) / 180;
  const i1 = (incDeg * Math.PI) / 180;
  const sinR1 = Math.max(-0.999, Math.min(0.999, Math.sin(i1) / Math.max(1.01, nEff)));
  const r1 = Math.asin(sinR1);
  const r2 = A - r1;
  const sinI2 = nEff * Math.sin(r2);
  const tir = Math.abs(sinI2) > 1;
  const i2 = tir ? Math.PI / 2 : Math.asin(sinI2);
  const devDeg = tir ? 90 : Number((((i1 + i2 - A) * 180) / Math.PI).toFixed(2));
  const sinHalf = Math.max(-0.999, Math.min(0.999, nEff * Math.sin(A / 2)));
  const minDevDeg = Number((((2 * Math.asin(sinHalf) - A) * 180) / Math.PI).toFixed(2));
  return {
    r1Deg: Number(((r1 * 180) / Math.PI).toFixed(2)),
    r2Deg: Number(((r2 * 180) / Math.PI).toFixed(2)),
    emergeDeg: Number(((i2 * 180) / Math.PI).toFixed(2)),
    devDeg,
    minDevDeg,
    tir,
  };
}

export interface DiodeNrResult {
  diodeV: number;
  currentMa: number;
  dynamicResOhm: number;
}

/**
 * Newton-Raphson solver for Shockley diode equation in series with load resistor R:
 * f(Vd) = Vd + R * Is * (exp(Vd / (n * Vt)) - 1) - Vs = 0
 */
export function solveDiodeNewtonRaphson(
  sourceV: number,
  kneeV = 0.68,
  seriesROhm = 12
): DiodeNrResult {
  const vt = 0.02585; // 300 K thermal voltage
  const nFactor = 1.65;
  // Choose saturation current calibrated so at Vd = kneeV, I ≈ 10 mA
  const isAmp = 0.01 / Math.exp(kneeV / (nFactor * vt));
  const nVt = nFactor * vt;

  if (sourceV <= 0) {
    return { diodeV: sourceV, currentMa: 0, dynamicResOhm: 1e6 };
  }

  let vd = Math.min(sourceV, kneeV);
  for (let iter = 0; iter < 30; iter++) {
    const expTerm = Math.exp(Math.min(42, vd / nVt));
    const current = isAmp * (expTerm - 1);
    const f = vd + seriesROhm * current - sourceV;
    const df = 1 + seriesROhm * (isAmp / nVt) * expTerm;
    const next = vd - f / df;
    if (Math.abs(next - vd) < 1e-6) {
      vd = next;
      break;
    }
    vd = Math.max(0, Math.min(sourceV, next));
  }

  const iAmp = Math.max(0, isAmp * (Math.exp(Math.min(42, vd / nVt)) - 1));
  const currentMa = Number((iAmp * 1000).toFixed(2));
  const dynamicResOhm = Number((nVt / Math.max(1e-7, iAmp)).toFixed(1));
  return {
    diodeV: Number(vd.toFixed(3)),
    currentMa,
    dynamicResOhm,
  };
}

/**
 * 2-Node MNA solver for Wheatstone / Metre-Bridge circuit with finite galvanometer resistance.
 * Node 1: ratio arm junction (R1 bottom / R2 top)
 * Node 2: jockey junction on wire (R_left / R_right)
 */
export function solveWheatstoneMna(
  r1: number,
  r2: number,
  wirePosCm: number,
  wireTotalOhm = 4.2,
  supplyV = 2.0,
  galvOhm = 50
): { galvMa: number; vNode1: number; vNode2: number; exactNullCm: number } {
  const posFrac = Math.max(0.01, Math.min(0.99, wirePosCm / 100));
  const rLeft = Math.max(0.02, posFrac * wireTotalOhm);
  const rRight = Math.max(0.02, (1 - posFrac) * wireTotalOhm);

  const g1 = 1 / Math.max(0.05, r1);
  const g2 = 1 / Math.max(0.05, r2);
  const g3 = 1 / rLeft;
  const g4 = 1 / rRight;
  const gg = 1 / Math.max(1, galvOhm);

  // [g1+g2+gg, -gg; -gg, g3+g4+gg] [v1; v2] = [g1*Vs; g3*Vs]
  const a11 = g1 + g2 + gg;
  const a12 = -gg;
  const a22 = g3 + g4 + gg;
  const b1 = g1 * supplyV;
  const b2 = g3 * supplyV;

  const det = a11 * a22 - a12 * a12;
  const vNode1 = (b1 * a22 - a12 * b2) / det;
  const vNode2 = (a11 * b2 - b1 * a12) / det;
  const galvMa = Number((((vNode2 - vNode1) / galvOhm) * 1000).toFixed(2));
  const exactNullCm = Number(((100 * r1) / (r1 + r2)).toFixed(1));

  return { galvMa, vNode1, vNode2, exactNullCm };
}
