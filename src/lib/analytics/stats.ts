import type { ProportionStat, TwoProportionZTestResult, WilsonInterval } from './types';

const Z_95 = 1.96;
const Z_90 = 1.645;
const MIN_TREND_DELTA_PP = 6.0;

export function safeDiv(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return numerator / denominator;
}

export function pct(numerator: number, denominator: number): number | null {
  const ratio = safeDiv(numerator, denominator);
  return ratio === null ? null : ratio * 100;
}

export function wilsonInterval95(
  successes: number,
  trials: number,
): WilsonInterval | null {
  if (!Number.isFinite(successes) || !Number.isFinite(trials) || trials <= 0) {
    return null;
  }

  const k = Math.min(trials, Math.max(0, successes));
  const p = k / trials;
  const z2 = Z_95 * Z_95;
  const denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const margin =
    (Z_95 * Math.sqrt((p * (1 - p)) / trials + z2 / (4 * trials * trials))) / denom;

  const lower = Math.max(0, center - margin);
  const upper = Math.min(1, center + margin);

  return {
    lower,
    upper,
    lowerPct: lower * 100,
    upperPct: upper * 100,
  };
}

export function buildProportion(
  numerator: number,
  denominator: number,
  minSample = 15,
): ProportionStat {
  const safeDenom = Number.isFinite(denominator) && denominator > 0 ? denominator : 0;
  const safeNum =
    Number.isFinite(numerator) && safeDenom > 0
      ? Math.min(safeDenom, Math.max(0, numerator))
      : 0;

  const ratio = safeDiv(safeNum, safeDenom);
  const pctVal = ratio === null ? null : ratio * 100;
  const ci95 = wilsonInterval95(safeNum, safeDenom);
  const lowSample = safeDenom > 0 && safeDenom < minSample;

  return {
    numerator: safeNum,
    denominator: safeDenom,
    ratio,
    pct: pctVal,
    ci95,
    lowSample,
    minSample,
  };
}

export function twoProportionZTest(
  k1: number,
  n1: number,
  k2: number,
  n2: number,
  minWindowPoints = 40,
): TwoProportionZTestResult {
  const p1 = safeDiv(k1, n1);
  const p2 = safeDiv(k2, n2);

  if (p1 === null || p2 === null) {
    return {
      z: null,
      p1,
      p2,
      deltaPct: null,
      significant: false,
    };
  }

  const deltaPct = (p1 - p2) * 100;
  const pooled = (k1 + k2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));

  let z: number | null;
  if (se === 0) {
    z = p1 === p2 ? 0 : null;
  } else {
    z = (p1 - p2) / se;
  }

  const significant =
    z !== null &&
    n1 >= minWindowPoints &&
    n2 >= minWindowPoints &&
    Math.abs(z) >= Z_90 &&
    Math.abs(deltaPct) >= MIN_TREND_DELTA_PP;

  return {
    z,
    p1,
    p2,
    deltaPct,
    significant,
  };
}
