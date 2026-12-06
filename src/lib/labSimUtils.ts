/**
 * Pure TypeScript scientific simulation utilities:
 * - Deterministic seeded PRNG (Mulberry32) & Box-Muller Gaussian sampling
 * - Instrument least-count quantization with realistic random error
 * - Fixed-timestep 4th-order Runge-Kutta (RK4) solvers for oscillatory systems
 */

export function hashSeed(seed: string | number): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return (Math.floor(seed) >>> 0) || 1;
  }
  const s = String(seed);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createSeededRng(seed: string | number): () => number {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleGaussian(rng: () => number, mean = 0, sigma = 1): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * sigma;
}

export function roundToLeastCount(value: number, leastCount: number): number {
  if (leastCount <= 0 || !Number.isFinite(leastCount)) return value;
  const inv = 1 / leastCount;
  const rounded = Math.round(value * inv) / inv;
  const decimals = Math.max(0, Math.ceil(-Math.log10(leastCount)));
  return Number(rounded.toFixed(Math.min(6, decimals)));
}

export function quantizeWithNoise(
  rng: () => number,
  trueValue: number,
  leastCount: number,
  sigmaInLeastCounts = 0.4
): number {
  const noisy = trueValue + sampleGaussian(rng, 0, leastCount * sigmaInLeastCounts);
  return roundToLeastCount(noisy, leastCount);
}

export interface OscillatorState {
  x: number; // angle (rad) for pendulum, or displacement from equilibrium (m) for spring
  v: number; // angular velocity (rad/s) or linear velocity (m/s)
}

/**
 * Generic 4th-order Runge-Kutta step for a 2D state { x, v }.
 */
export function stepOscillatorRK4(
  state: OscillatorState,
  dt: number,
  accelFn: (x: number, v: number) => number
): OscillatorState {
  const k1x = state.v;
  const k1v = accelFn(state.x, state.v);

  const x2 = state.x + 0.5 * dt * k1x;
  const v2 = state.v + 0.5 * dt * k1v;
  const k2x = v2;
  const k2v = accelFn(x2, v2);

  const x3 = state.x + 0.5 * dt * k2x;
  const v3 = state.v + 0.5 * dt * k2v;
  const k3x = v3;
  const k3v = accelFn(x3, v3);

  const x4 = state.x + dt * k3x;
  const v4 = state.v + dt * k3v;
  const k4x = v4;
  const k4v = accelFn(x4, v4);

  return {
    x: state.x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    v: state.v + (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
  };
}

/**
 * Fixed-substep RK4 integration for simple pendulum:
 *   theta'' = -(g / L) * sin(theta) - damping * theta'
 * Preserves nonlinear large-angle period increase and achieves <0.1% period accuracy.
 */
export function stepPendulumRK4(
  state: OscillatorState,
  frameDt: number,
  lengthM: number,
  gMs2: number,
  damping = 0.015
): OscillatorState {
  const safeL = Math.max(0.1, lengthM);
  const substeps = Math.max(2, Math.ceil(frameDt / 0.004));
  const h = frameDt / substeps;
  let cur = state;
  const accel = (theta: number, omega: number) =>
    -(gMs2 / safeL) * Math.sin(theta) - damping * omega;
  for (let i = 0; i < substeps; i++) {
    cur = stepOscillatorRK4(cur, h, accel);
  }
  return cur;
}

/**
 * Fixed-substep RK4 integration for vertical mass-spring SHM:
 *   y'' = -(k / m_total) * y - damping * y'
 */
export function stepSpringRK4(
  state: OscillatorState,
  frameDt: number,
  stiffnessNm: number,
  effectiveMassKg: number,
  damping = 0.04
): OscillatorState {
  const safeM = Math.max(0.02, effectiveMassKg);
  const omega2 = stiffnessNm / safeM;
  const substeps = Math.max(2, Math.ceil(frameDt / 0.004));
  const h = frameDt / substeps;
  let cur = state;
  const accel = (y: number, vy: number) => -omega2 * y - damping * vy;
  for (let i = 0; i < substeps; i++) {
    cur = stepOscillatorRK4(cur, h, accel);
  }
  return cur;
}
