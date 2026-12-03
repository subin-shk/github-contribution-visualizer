import { describe, expect, it } from 'vitest';
import { cloneDefaults, configFromParams, configToParams, type WorldConfig } from '../src/lib/config/schema.ts';
import { GALLERY } from '../src/lib/config/presets.ts';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { cardStats } from '../src/lib/render/card.ts';
import { createContext } from '../src/lib/render/frame.ts';
import { gaussian, ridgeHeights } from '../src/lib/render/mountains-modern.ts';
import { appendMonotone, graphArea, graphMax, graphPoints } from '../src/lib/render/graph.ts';
import { renderWorld } from '../src/lib/render/index.ts';
import { path } from '../src/lib/render/svg.ts';
import { generatorReducer, initialState } from '../src/lib/state/generator.ts';
import { resolveClock } from '../src/lib/theme/mode.ts';
import { resolveTokens } from '../src/lib/theme/tokens.ts';
import { assertWellFormedXml, sampleYear, seriesFrom } from './helpers.ts';

const NOW = new Date('2026-12-03T12:00:00Z');
const cfg = (patch: Partial<WorldConfig> = {}): WorldConfig => ({ ...cloneDefaults(), ...patch });

function assertSafeSvg(svg: string) {
  assertWellFormedXml(svg);
  expect(svg).not.toMatch(/NaN|Infinity|undefined/);
  expect(svg).not.toMatch(/<script|<foreignObject|<iframe|<image/i);
  expect(svg).not.toMatch(/\son[a-z]+=/i);
  expect(svg).not.toMatch(/url\((?!#)/);
}

describe('graph style', () => {
  const counts = [0, 3, 0, 0, 12, 7, 1, 0, 25, 4, 0, 0, 2, 9, 0, 18, 3, 0, 0, 6, 1, 1, 0, 14, 5, 0, 2, 8, 0, 3];
  const series = seriesFrom(counts);
  const config = cfg({ style: 'graph', range: '30d' });
  const ctx = createContext(series, config, resolveTokens(config, 'night'), resolveClock(config, NOW));

  it('rounds the y-axis top up to a nice number at or above the busiest day', () => {
    expect(graphMax(0)).toBeGreaterThan(0);
    for (const max of [1, 7, 25, 43, 99, 1317]) {
      const top = graphMax(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(top).toBeLessThan(max * 2.5 + 2);
    }
  });

  it('maps counts linearly and puts zero days on the baseline', () => {
    const area = graphArea(ctx);
    const baseline = area.y + area.h;
    const top = graphMax(series.max);
    const pts = graphPoints(ctx);
    expect(pts).toHaveLength(30);
    pts.forEach((p, i) => {
      expect(p.y).toBeCloseTo(baseline - (counts[i]! / top) * area.h, 6);
      if (counts[i] === 0) expect(p.y).toBeCloseTo(baseline, 6);
    });
    expect(pts[0]!.x).toBeCloseTo(area.x, 6);
    expect(pts.at(-1)!.x).toBeCloseTo(area.x + area.w, 6);
  });

  it('smooths without overshooting: every curve stays between its endpoints', () => {
    const pts = graphPoints(ctx);
    const p = path().M(pts[0]!.x, pts[0]!.y);
    appendMonotone(p, pts, 1);
    const segments = [...p.toString().matchAll(/C([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)/g)];
    expect(segments).toHaveLength(pts.length - 1);
    segments.forEach((m, i) => {
      const lo = Math.min(pts[i]!.y, pts[i + 1]!.y) - 0.01;
      const hi = Math.max(pts[i]!.y, pts[i + 1]!.y) + 0.01;
      // A cubic Bézier lies inside the hull of its control points.
      for (const y of [Number(m[2]), Number(m[4])]) {
        expect(y).toBeGreaterThanOrEqual(lo);
        expect(y).toBeLessThanOrEqual(hi);
      }
    });
  });

  it('draws straight segments at zero smoothing', () => {
    const pts = graphPoints(ctx);
    const p = path().M(pts[0]!.x, pts[0]!.y);
    appendMonotone(p, pts, 0);
    expect(p.toString()).not.toContain('C');
  });

  it.each([
    ['30d night', { range: '30d', theme: 'night' }],
    ['1y day', { range: '1y', theme: 'day' }],
    ['bare', { range: '30d', showAxes: false, showGrid: false, showTitle: false, background: 'transparent' }],
  ] as const)('%s renders safe SVG with one hit target per day', (_label, patch) => {
    const { svg, targets } = renderWorld({ series: seriesFrom(sampleYear()), config: cfg({ style: 'graph', ...patch }), now: NOW });
    assertSafeSvg(svg);
    expect(targets).toHaveLength(patch.range === '30d' ? 30 : 365);
  });

  it('renders an all-zero month without dividing by zero', () => {
    const { svg } = renderWorld({ series: seriesFrom(new Array(30).fill(0)), config: cfg({ style: 'graph', range: '30d' }), now: NOW });
    assertSafeSvg(svg);
  });
});

describe('modern look (mountains and city)', () => {
  const counts = sampleYear();
  const active = counts.filter((c) => c > 0).length;
  const styles = ['mountains', 'city'] as const;

  it('is the default look', () => {
    expect(cloneDefaults().look).toBe('modern');
    expect(cloneDefaults().animate).toBe(true);
  });

  it('city draws one tower per active day, in both looks', () => {
    for (const look of ['modern', 'scenic'] as const) {
      const { svg } = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'city', look }), now: NOW });
      expect(svg.match(/<g class="b">/g)?.length).toBe(active);
    }
  });

  it.each(
    styles.flatMap((style) => [
      [`${style} night 1y`, { style, theme: 'night' }],
      [`${style} day 30d`, { style, theme: 'day', range: '30d' }],
      [`${style} bare`, { style, background: 'transparent', showTitle: false, showAxes: false, celestial: false, animate: false }],
      [`${style} tiny`, { style, width: 400, height: 200 }],
      [`${style} huge`, { style, width: 1600, height: 900 }],
    ]) as Array<[string, Partial<WorldConfig>]>,
  )('%s renders safe SVG with one target per day', (_label, patch) => {
    const { svg, targets } = renderWorld({ series: seriesFrom(counts), config: cfg(patch), now: NOW });
    assertSafeSvg(svg);
    expect(targets).toHaveLength(patch.range === '30d' ? 30 : 365);
  });

  it('computes header stats from the data', () => {
    const series = seriesFrom([0, 2, 5, 0, 1, 1, 1, 9, 0, 3]);
    expect(cardStats(series)).toEqual({ total: 22, busiest: { date: series.days[7]!.date, count: 9 }, active: 7, streak: 4 });
    expect(cardStats(seriesFrom([0, 0, 0]))).toEqual({ total: 0, busiest: null, active: 0, streak: 0 });
  });

  it.each(styles)('%s shows the stats, handle and busiest day', (style) => {
    const series = seriesFrom(counts);
    const s = cardStats(series);
    const { svg } = renderWorld({ series, config: cfg({ style }), now: NOW });
    expect(svg).toContain(`>${series.total.toLocaleString('en-US')}</text>`);
    expect(svg).toContain(`>${s.active}</text>`);
    expect(svg).toContain(`>${s.streak}d</text>`);
    expect(svg).toContain('~/octocat');
    expect(svg).toContain(`· ${s.busiest!.count}</text>`);
  });

  it.each(styles)('%s escapes a hostile login', (style) => {
    const { svg } = renderWorld({ series: seriesFrom(counts, { login: '<script>x</script>' }), config: cfg({ style }), now: NOW });
    assertSafeSvg(svg);
    expect(svg).toContain('&lt;script&gt;');
  });

  it.each(styles)('%s stamps demo data and never real data', (style) => {
    const demo = renderWorld({ series: createDemoSeries(NOW), config: cfg({ style }), now: NOW }).svg;
    expect(demo).toContain('DEMO DATA');
    expect(demo).toContain('demo-world');
    const real = renderWorld({ series: seriesFrom(counts), config: cfg({ style }), now: NOW }).svg;
    expect(real).not.toContain('DEMO DATA');
  });

  it('replaces the shared title block; scenic keeps it', () => {
    const modern = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'city' }), now: NOW }).svg;
    expect(modern).not.toContain('taller towers = more contributions');
    const scenic = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'city', look: 'scenic' }), now: NOW }).svg;
    expect(scenic).toContain('taller towers = more contributions');
  });

  it('animates only when enabled, and respects reduced motion', () => {
    const on = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'city' }), now: NOW }).svg;
    expect(on).toContain('<style>');
    expect(on).toContain('prefers-reduced-motion');
    expect(on).toMatch(/class="cw-(tw|flk|pulse)/);
    const off = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'city', animate: false }), now: NOW }).svg;
    expect(off).not.toContain('<style>');
    expect(off).not.toMatch(/class="cw-/);
  });

  it.each(['mountains', 'city'] as const)('scenic %s animates too, and stays still when off', (style) => {
    const night = cfg({ style, look: 'scenic', theme: 'night' });
    const on = renderWorld({ series: seriesFrom(counts), config: night, now: NOW }).svg;
    assertSafeSvg(on);
    expect(on.match(/<style>/g)).toHaveLength(1);
    expect(on).toMatch(/class="cw-(tw|drift)/);
    if (style === 'city') expect(on).toContain('cw-flk');
    const off = renderWorld({ series: seriesFrom(counts), config: { ...night, animate: false }, now: NOW }).svg;
    expect(off).not.toContain('<style>');
    expect(off).not.toMatch(/class="cw-/);
  });

  it('the graph is never animated', () => {
    const { svg } = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'graph' }), now: NOW });
    expect(svg).not.toContain('<style>');
  });

  it('ridges: busiest day reaches the top, quiet days stay near the floor', () => {
    const c = new Array(60).fill(0);
    c[30] = 40;
    c[10] = 5;
    const { front, back, trendDays } = ridgeHeights(c, 40, 'linear', 50);
    expect(Math.max(...front)).toBeCloseTo(1, 6);
    expect(front.indexOf(Math.max(...front))).toBe(30);
    expect(front[0]!).toBeLessThan(0.05);
    expect(trendDays).toBe(7);
    for (const v of [...front, ...back]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(ridgeHeights(new Array(365).fill(0), 0, 'sqrt', 50).trendDays).toBe(28);
  });

  it.each(styles)('%s carries a small credit, hidden with the labels', (style) => {
    const on = renderWorld({ series: seriesFrom(counts), config: cfg({ style }), now: NOW }).svg;
    expect(on).toMatch(/opacity="0.5" class="credit">GitHub Contribution Visualizer</);
    const off = renderWorld({ series: seriesFrom(counts), config: cfg({ style, showTitle: false }), now: NOW }).svg;
    expect(off).not.toContain('GitHub Contribution Visualizer');
  });

  it('gaussian smoothing preserves a constant series', () => {
    expect(gaussian([3, 3, 3, 3], 2).every((v) => Math.abs(v - 3) < 1e-9)).toBe(true);
  });
});

describe('graph and look settings', () => {
  it('round-trip through URL params', () => {
    const g = cfg({ style: 'graph', range: '30d' });
    g.graph = { curve: 0, points: false, area: false };
    expect(configFromParams(configToParams(g))).toEqual(g);
    const c = cfg({ style: 'city', look: 'scenic', animate: false });
    expect(configToParams(c).get('look')).toBe('scenic');
    expect(configToParams(c).get('anim')).toBe('0');
    expect(configFromParams(configToParams(c))).toEqual(c);
    // The first modern city was called "blueprint"; old URLs keep working.
    expect(configFromParams(new URLSearchParams('style=city&look=blueprint')).look).toBe('modern');
  });

  it('leaves graph-irrelevant scenery keys out of graph URLs', () => {
    const g = cfg({ style: 'graph', look: 'scenic', animate: false, celestial: false, clouds: false, scale: 'log' });
    const p = configToParams(g);
    for (const k of ['look', 'anim', 'scale', 'celestial', 'clouds', 'light', 'lightdir']) expect(p.has(k)).toBe(false);
  });

  it('reducer patches graph settings and keeps them across style switches', () => {
    let s = generatorReducer(initialState(), { type: 'patch', patch: { style: 'graph' } });
    s = generatorReducer(s, { type: 'patchGraph', patch: { curve: 20, points: false } });
    s = generatorReducer(s, { type: 'patch', patch: { style: 'city' } });
    s = generatorReducer(s, { type: 'patch', patch: { style: 'graph' } });
    expect(s.config.graph).toMatchObject({ curve: 20, points: false, area: true });
  });

  it('clearError dismisses a validation error without touching data', () => {
    let s = generatorReducer(initialState(), { type: 'loadError', code: 'INVALID_USERNAME', message: 'bad' });
    expect(s.error?.code).toBe('INVALID_USERNAME');
    const series = s.series;
    s = generatorReducer(s, { type: 'clearError' });
    expect(s.error).toBeNull();
    expect(s.status).not.toBe('error');
    expect(s.series).toBe(series);
  });

  it('every gallery preset parses to its declared style', () => {
    for (const preset of GALLERY) {
      const params = new URLSearchParams(preset.params);
      const config = configFromParams(params);
      expect(config.style).toBe(params.get('style'));
      if (params.has('look')) expect(config.look).toBe(params.get('look'));
    }
  });
});
