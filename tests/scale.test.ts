import { describe, expect, it } from 'vitest';
import {
  BUILDING_MIN_HEIGHT,
  buildingHeight,
  countAtIntensity,
  intensity,
  MOUNTAIN_FLOOR,
  MOUNTAIN_MIN_PEAK,
  mountainHeight,
  movingAverage,
  niceTicks,
} from '../src/lib/render/scale.ts';

const SCALES = ['linear', 'sqrt', 'log'] as const;

describe('intensity', () => {
  it.each(SCALES)('%s maps 0 → 0 and max → 1', (scale) => {
    expect(intensity(0, 40, scale)).toBe(0);
    expect(intensity(40, 40, scale)).toBe(1);
  });

  it.each(SCALES)('%s is strictly increasing between 0 and max', (scale) => {
    let prev = -1;
    for (let c = 0; c <= 50; c++) {
      const v = intensity(c, 50, scale);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });

  it('handles zero max, negatives, NaN and Infinity without producing NaN', () => {
    for (const scale of SCALES) {
      expect(intensity(5, 0, scale)).toBe(0);
      expect(intensity(-3, 10, scale)).toBe(0);
      expect(intensity(Number.NaN, 10, scale)).toBe(0);
      expect(intensity(Infinity, 10, scale)).toBe(1);
      expect(intensity(10, Infinity, scale)).toBe(0);
    }
  });

  it('clamps values above max', () => {
    expect(intensity(1_000_000, 10, 'linear')).toBe(1);
  });

  it.each(SCALES)('%s countAtIntensity inverts intensity', (scale) => {
    for (const c of [1, 3, 17, 99]) expect(countAtIntensity(intensity(c, 100, scale), 100, scale)).toBeCloseTo(c, 6);
  });
});

describe('mountainHeight', () => {
  const H = 200;
  it('puts zero-contribution days on the valley floor', () => {
    expect(mountainHeight(0, 30, 'sqrt', H)).toBe(H * MOUNTAIN_FLOOR);
  });
  it('lifts any activity visibly above the floor', () => {
    expect(mountainHeight(1, 10_000, 'linear', H)).toBeGreaterThanOrEqual(H * MOUNTAIN_MIN_PEAK);
    expect(mountainHeight(1, 10_000, 'linear', H)).toBeGreaterThan(mountainHeight(0, 10_000, 'linear', H));
  });
  it('makes the busiest day exactly full height', () => {
    expect(mountainHeight(30, 30, 'linear', H)).toBe(H);
    expect(mountainHeight(30, 30, 'log', H)).toBe(H);
  });
  it('orders peaks by count', () => {
    const hs = [0, 1, 2, 5, 10, 30].map((c) => mountainHeight(c, 30, 'sqrt', H));
    expect([...hs].sort((a, b) => a - b)).toEqual(hs);
  });
  it('survives extreme counts', () => {
    expect(mountainHeight(1e12, 1e12, 'log', H)).toBe(H);
    expect(Number.isFinite(mountainHeight(1, 1e12, 'log', H))).toBe(true);
  });
});

describe('buildingHeight', () => {
  it('leaves zero-contribution lots empty', () => {
    expect(buildingHeight(0, 20, 'sqrt', 6)).toBe(0);
  });
  it('gives a single contribution a small but real building', () => {
    const h = buildingHeight(1, 1000, 'linear', 6);
    expect(h).toBeGreaterThanOrEqual(BUILDING_MIN_HEIGHT);
    expect(h).toBeLessThan(0.5);
  });
  it('makes the busiest day the tallest tower', () => {
    expect(buildingHeight(20, 20, 'sqrt', 6)).toBe(6);
  });
  it('is monotonic in count', () => {
    const hs = [1, 2, 4, 8, 16].map((c) => buildingHeight(c, 16, 'linear', 6));
    for (let i = 1; i < hs.length; i++) expect(hs[i]!).toBeGreaterThan(hs[i - 1]!);
  });
  it('never returns less than the minimum for active days even with a tiny max height', () => {
    expect(buildingHeight(5, 5, 'linear', 0.1)).toBe(BUILDING_MIN_HEIGHT);
  });
});

describe('niceTicks & movingAverage', () => {
  it('produces round ticks within range', () => {
    expect(niceTicks(47)).toEqual([10, 20, 30, 40]);
    expect(niceTicks(3)).toEqual([1, 2, 3]);
    expect(niceTicks(0)).toEqual([]);
  });
  it('averages a centered window', () => {
    expect(movingAverage([0, 0, 9, 0, 0], 1)).toEqual([0, 3, 3, 3, 0]);
    expect(movingAverage([1, 2, 3], 0)).toEqual([1, 2, 3]);
  });
});
