import type { HeightScale } from '../config/schema.ts';

/**
 * Map a contribution count to an intensity in [0, 1] relative to the series maximum.
 * Zero, negative and non-finite counts map to 0; counts above `max` clamp to 1.
 * `sqrt` and `log` keep one huge day from flattening everything else.
 */
export function intensity(count: number, max: number, scale: HeightScale): number {
  if (!(count > 0) || !(max > 0) || !Number.isFinite(max)) return 0;
  const c = Math.min(Number.isFinite(count) ? count : max, max);
  switch (scale) {
    case 'linear':
      return c / max;
    case 'sqrt':
      return Math.sqrt(c / max);
    case 'log':
      return Math.log1p(c) / Math.log1p(max);
  }
}

/** Inverse of `intensity`: the count at which a given intensity is reached. */
export function countAtIntensity(t: number, max: number, scale: HeightScale): number {
  const k = Math.min(1, Math.max(0, t));
  switch (scale) {
    case 'linear':
      return k * max;
    case 'sqrt':
      return k * k * max;
    case 'log':
      return Math.expm1(k * Math.log1p(max));
  }
}

/** Valley floor as a fraction of the plot height; non-zero days always rise above it. */
export const MOUNTAIN_FLOOR = 0.05;
export const MOUNTAIN_MIN_PEAK = 0.12;

/**
 * Mountain height in pixels. Zero → the valley floor; any activity → at least MOUNTAIN_MIN_PEAK so
 * a single contribution is visibly different from none; the busiest day → the full plot height.
 */
export function mountainHeight(count: number, max: number, scale: HeightScale, plotHeight: number): number {
  const t = intensity(count, max, scale);
  if (t === 0) return plotHeight * MOUNTAIN_FLOOR;
  return plotHeight * (MOUNTAIN_MIN_PEAK + (1 - MOUNTAIN_MIN_PEAK) * t);
}

/** Smallest building, in lot units, so a one-contribution day is still a building. */
export const BUILDING_MIN_HEIGHT = 0.35;

/** Building height in lot units. Zero → 0 (an empty lot or park); the busiest day → maxUnits. */
export function buildingHeight(count: number, max: number, scale: HeightScale, maxUnits: number): number {
  const t = intensity(count, max, scale);
  if (t === 0) return 0;
  const top = Math.max(maxUnits, BUILDING_MIN_HEIGHT);
  return BUILDING_MIN_HEIGHT + (top - BUILDING_MIN_HEIGHT) * t;
}

/** Round, human-friendly axis ticks between 0 and max (exclusive of 0). */
export function niceTicks(max: number, target = 4): number[] {
  if (!(max > 0)) return [];
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  // The candidate step closest (in ratio) to the ideal one.
  const step = [1, 2, 5, 10]
    .map((m) => m * mag)
    .reduce((best, s) => (Math.abs(Math.log(s / raw)) < Math.abs(Math.log(best / raw)) ? s : best));
  const ticks: number[] = [];
  for (let v = Math.max(1, step); v <= max + 1e-9; v += Math.max(1, step)) ticks.push(Math.round(v));
  return [...new Set(ticks)];
}

/** Centered moving average with a half-window, used for distant mountain layers. */
export function movingAverage(values: readonly number[], half: number): number[] {
  if (half <= 0) return [...values];
  const out: number[] = [];
  let sum = 0;
  let lo = 0;
  let hi = -1;
  for (let i = 0; i < values.length; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(values.length - 1, i + half);
    while (hi < b) sum += values[++hi] ?? 0;
    while (lo < a) sum -= values[lo++] ?? 0;
    out.push(sum / (b - a + 1));
  }
  return out;
}
