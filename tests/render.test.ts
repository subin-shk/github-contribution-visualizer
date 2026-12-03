import { describe, expect, it } from 'vitest';
import { cloneDefaults, type WorldConfig } from '../src/lib/config/schema.ts';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { cityLayout, maxBuildingUnits } from '../src/lib/render/city.ts';
import { createContext } from '../src/lib/render/frame.ts';
import { renderMessage, renderWorld } from '../src/lib/render/index.ts';
import { mountainRidge, peakSpace } from '../src/lib/render/mountains.ts';
import { buildingHeight, mountainHeight } from '../src/lib/render/scale.ts';
import { attrs, el, esc, num, text } from '../src/lib/render/svg.ts';
import { resolveClock } from '../src/lib/theme/mode.ts';
import { resolveTokens } from '../src/lib/theme/tokens.ts';
import { assertWellFormedXml, sampleYear, seriesFrom } from './helpers.ts';

const NOW = new Date('2026-12-03T12:00:00Z');
const cfg = (patch: Partial<WorldConfig> = {}): WorldConfig => ({ ...cloneDefaults(), ...patch });

function assertSafeSvg(svg: string) {
  assertWellFormedXml(svg);
  expect(svg.startsWith('<svg')).toBe(true);
  expect(svg).not.toMatch(/NaN|Infinity|undefined/);
  expect(svg).not.toMatch(/<script|<foreignObject|<iframe|<image|<a[\s>]/i);
  expect(svg).not.toMatch(/\son[a-z]+=/i);
  expect(svg).not.toMatch(/(href|src)="(?!#)/);
  expect(svg).not.toMatch(/url\((?!#)/);
}

describe('SVG primitives', () => {
  it('escapes markup-significant characters and strips control characters', () => {
    expect(esc(`<a href="x">'&'</a>\u0007`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
  it('rejects event handlers, foreign hrefs and dangerous tags', () => {
    expect(() => attrs({ onload: 'x' })).toThrow();
    expect(() => attrs({ 'bad name': 'x' })).toThrow();
    expect(() => attrs({ href: 'https://evil.example' })).toThrow();
    expect(() => attrs({ href: 'javascript:alert(1)' })).toThrow();
    expect(() => el('script')).toThrow();
    expect(() => el('foreignObject')).toThrow();
    expect(attrs({ href: '#ok', fill: '"><script>' })).toBe(' href="#ok" fill="&quot;&gt;&lt;script&gt;"');
  });
  it('formats numbers safely', () => {
    expect([num(NaN), num(Infinity), num(-0.001), num(1.23456), num(2.5, 0)]).toEqual(['0', '0', '0', '1.23', '3']);
  });
  it('escapes text content', () => {
    expect(text('</text><script>', { x: 1 })).toBe('<text x="1">&lt;/text&gt;&lt;script&gt;</text>');
  });
});

describe('renderWorld', () => {
  const year = seriesFrom(sampleYear());
  const variants: Array<[string, Partial<WorldConfig>]> = [
    ['mountains night 1y', { style: 'mountains', theme: 'night' }],
    ['mountains day 30d', { style: 'mountains', theme: 'day', range: '30d' }],
    ['mountains bare', { style: 'mountains', showTitle: false, showAxes: false, celestial: false, clouds: false, background: 'transparent', mountains: { layers: 1, smoothness: 0, snowcaps: false, forest: 0, glow: 0 } }],
    ['mountains grid', { style: 'mountains', showGrid: true, scale: 'log' }],
    ['city night 1y', { style: 'city', theme: 'night' }],
    ['city day 30d', { style: 'city', theme: 'day', range: '30d' }],
    ['city solid bg', { style: 'city', background: 'solid', showGrid: true }],
  ];

  it.each(variants)('%s produces safe, well-formed SVG', (_label, patch) => {
    const { svg, targets } = renderWorld({ series: year, config: cfg(patch), now: NOW });
    assertSafeSvg(svg);
    expect(targets).toHaveLength(patch.range === '30d' ? 30 : 365);
  });

  it.each([
    [400, 200],
    [960, 360],
    [1600, 900],
    [400, 900],
    [1600, 200],
  ])('renders at %dx%d with a matching viewBox and no invalid numbers', (width, height) => {
    for (const style of ['mountains', 'city'] as const) {
      const { svg } = renderWorld({ series: year, config: cfg({ style, width, height }), now: NOW });
      expect(svg).toContain(`viewBox="0 0 ${width} ${height}"`);
      assertSafeSvg(svg);
    }
  });

  it('is deterministic for identical input', () => {
    const a = renderWorld({ series: year, config: cfg({ style: 'city' }), now: NOW }).svg;
    const b = renderWorld({ series: year, config: cfg({ style: 'city' }), now: NOW }).svg;
    expect(a).toBe(b);
  });

  it('escapes hostile names and logins', () => {
    const hostile = seriesFrom([1, 2, 3], { login: '"><script>alert(1)</script>', name: '<img src=x onerror=alert(1)>' });
    for (const style of ['mountains', 'city'] as const) {
      const { svg } = renderWorld({ series: hostile, config: cfg({ style, range: '30d' }), now: NOW });
      assertSafeSvg(svg);
      expect(svg).toContain('@&quot;&gt;&lt;script&gt;');
    }
  });

  it('handles all-zero, single-day and single-spike series', () => {
    for (const counts of [new Array(365).fill(0), [5], [...new Array(364).fill(0), 100000]]) {
      for (const style of ['mountains', 'city'] as const) {
        const { svg } = renderWorld({ series: seriesFrom(counts), config: cfg({ style }), now: NOW });
        assertSafeSvg(svg);
      }
    }
  });

  it('stamps demo data and never stamps real data', () => {
    const demo = renderWorld({ series: createDemoSeries(NOW), config: cfg({ showTitle: false }), now: NOW }).svg;
    expect(demo).toContain('DEMO DATA');
    expect(demo).toContain('Demo data (not real GitHub activity)');
    expect(renderWorld({ series: year, config: cfg(), now: NOW }).svg).not.toContain('DEMO DATA');
  });

  it('uses day and night palettes, and resolves Auto from the clock', () => {
    const day = renderWorld({ series: year, config: cfg({ theme: 'day' }), now: NOW }).svg;
    const night = renderWorld({ series: year, config: cfg({ theme: 'night' }), now: NOW }).svg;
    expect(day).not.toBe(night);
    const autoCfg = cfg({ theme: 'auto', timeZone: 'Asia/Kathmandu', dayStart: 6, nightStart: 18 });
    expect(renderWorld({ series: year, config: autoCfg, now: NOW, hourOverride: 10 }).clock.mode).toBe('day');
    expect(renderWorld({ series: year, config: autoCfg, now: NOW, hourOverride: 22 }).clock.mode).toBe('night');
    // 12:00Z is 17:45 in Kathmandu: still day.
    expect(renderWorld({ series: year, config: autoCfg, now: NOW }).clock.mode).toBe('day');
  });

  it('switching visualization keeps the same underlying data', () => {
    const m = renderWorld({ series: year, config: cfg({ style: 'mountains' }), now: NOW });
    const c = renderWorld({ series: year, config: cfg({ style: 'city' }), now: NOW });
    const summary = (t: typeof m.targets) => t.map((x) => `${x.date}:${x.count}`).sort();
    expect(summary(c.targets)).toEqual(summary(m.targets));
  });

  it('renders a safe message card', () => {
    const svg = renderMessage('Oops <b>', 'User "<x>" & co not found');
    assertSafeSvg(svg);
    expect(svg).toContain('&lt;x&gt;');
  });
});

describe('mountain geometry', () => {
  it('places each day apex at the height mapped from its count', () => {
    const series = seriesFrom([0, 1, 5, 20, 0, 3]);
    const config = cfg({ range: '30d' });
    const ctx = createContext(series, config, resolveTokens(config, 'night'), resolveClock(config, NOW));
    const ridge = mountainRidge(ctx);
    const baseline = ctx.plot.y + ctx.plot.h;
    const space = peakSpace(ctx);
    ridge.forEach((p, i) => {
      expect(baseline - p.y).toBeCloseTo(mountainHeight(series.days[i]!.count, series.max, 'sqrt', space), 6);
    });
    expect(Math.min(...ridge.map((p) => p.y))).toBe(ridge[3]!.y); // busiest day is the highest peak
    expect(ridge[0]!.y).toBe(ridge[4]!.y); // both zero days sit on the floor
  });
});

describe('city geometry', () => {
  it('maps counts to building heights and zero days to empty lots', () => {
    const series = seriesFrom([0, 1, 4, 16, 0, 2, 8]);
    const config = cfg({ style: 'city', range: '30d' });
    const ctx = createContext(series, config, resolveTokens(config, 'day'), resolveClock(config, NOW));
    const { lots } = cityLayout(ctx);
    const max = maxBuildingUnits(series.days.length, config.city.heightScale);
    lots.forEach((lot) => expect(lot.height).toBeCloseTo(buildingHeight(lot.count, 16, 'sqrt', max), 9));
    expect(lots.filter((l) => l.height === 0).map((l) => l.count)).toEqual([0, 0]);
    expect(Math.max(...lots.map((l) => l.height))).toBe(max);
  });

  it('draws one building per active day', () => {
    const counts = sampleYear();
    const { svg } = renderWorld({ series: seriesFrom(counts), config: cfg({ style: 'city' }), now: NOW });
    expect(svg.match(/<g class="b">/g)?.length).toBe(counts.filter((c) => c > 0).length);
  });

  it('uses the GitHub calendar layout (weeks × weekdays) for a year', () => {
    const series = seriesFrom(sampleYear());
    const config = cfg({ style: 'city' });
    const ctx = createContext(series, config, resolveTokens(config, 'day'), resolveClock(config, NOW));
    const fit = cityLayout(ctx);
    expect(fit.rows).toBe(7);
    expect(fit.calendar).toBe(true);
    // 2025-12-04 is a Thursday → first lot in row 4.
    expect(fit.lots[0]).toMatchObject({ col: 0, row: 4 });
  });

  it('scales building height with the height setting', () => {
    expect(maxBuildingUnits(365, 200)).toBe(2 * maxBuildingUnits(365, 100));
  });
});
