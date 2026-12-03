import { describe, expect, it } from 'vitest';
import { configFromParams } from '../src/lib/config/schema.ts';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { renderWorld } from '../src/lib/render/index.ts';
import { countTicks, peakEnvelope, ridgeHeights, RIDGE_FLOOR } from '../src/lib/render/mountains-modern.ts';
import { intensity } from '../src/lib/render/scale.ts';

const now = new Date('2026-12-03T12:00:00Z');
const series = createDemoSeries(now);
const render = (params: string) => renderWorld({ series, config: configFromParams(new URLSearchParams(params)), now }).svg;

describe('modern mountains: summits sit at their counts', () => {
  it('each isolated day reaches exactly its own height', () => {
    const counts = new Array(30).fill(0);
    counts[5] = 4;
    counts[15] = 16;
    counts[25] = 9;
    const { front } = ridgeHeights(counts, 16, 'sqrt', 50);
    for (const i of [5, 15, 25]) {
      expect(front[i]).toBeCloseTo(RIDGE_FLOOR + (1 - RIDGE_FLOOR) * intensity(counts[i], 16, 'sqrt'), 9);
    }
    expect(front[0]).toBeCloseTo(RIDGE_FLOOR, 9);
  });

  it('the envelope never lowers a day below its own value', () => {
    const values = [0.2, 0.9, 0.1, 0.5, 0.5, 0];
    peakEnvelope(values, 1.2).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(values[i]!));
  });

  it('labels the busiest count and keeps ticks apart', () => {
    const ticks = countTicks(30, 'sqrt', 200, 14);
    expect(ticks.at(-1)).toBe(30);
    expect(ticks.length).toBeGreaterThan(1);
    expect(countTicks(1, 'linear', 200, 14)).toEqual([1]);
  });

  it('draws a y-axis with the axes and hides it without', () => {
    const svg = render('style=mountains&range=30d');
    expect(svg).toContain('class="y-axis"');
    expect(svg).toMatch(/class="y-axis".*>21</);
    expect(render('style=mountains&range=30d&axes=0')).not.toContain('class="y-axis"');
  });
});

describe('count scale on every style', () => {
  it.each(['modern', 'scenic'])('%s city has a height ruler topped by the busiest count', (look) => {
    for (const range of ['30d', '1y']) {
      const svg = render(`style=city&look=${look}&range=${range}`);
      const ruler = /<g class="ruler"[^]*?<\/g>/.exec(svg)?.[0] ?? '';
      expect(ruler).toContain(range === '30d' ? '>21<' : '>30<');
      expect(render(`style=city&look=${look}&range=${range}&axes=0`)).not.toContain('class="ruler"');
    }
  });

  it('scenic mountains label counts with the axes even without grid lines', () => {
    const svg = render('style=mountains&look=scenic');
    expect(svg).toMatch(/class="grid"[^]*>10</);
  });
});
