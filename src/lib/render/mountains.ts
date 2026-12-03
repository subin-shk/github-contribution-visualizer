import { darken, lighten, mix } from '../util/color.ts';
import { formatShortDate } from '../util/dates.ts';
import { createRng, range } from '../util/random.ts';
import { dateTicks } from './axis.ts';
import { celestial, clouds, type RenderContext } from './frame.ts';
import { intensity, MOUNTAIN_FLOOR, mountainHeight, niceTicks } from './scale.ts';
import { el, path, text } from './svg.ts';
import type { HitTarget } from './types.ts';

/**
 * Mountains are drawn as the envelope of one rounded cone per day. Each day's apex sits exactly
 * at the height mapped from its count; slopes give busy days broad bases, and runs of quiet days
 * become valleys. "Smoothness" widens the slopes and rounds the summits.
 */

export interface RidgePoint {
  x: number;
  /** Apex y of this day's peak (screen coordinates). */
  y: number;
  date: string;
  count: number;
}

export interface Peak {
  x: number;
  /** Height above the baseline in px. */
  h: number;
}

export interface ConeShape {
  /** Height lost per px of horizontal distance. */
  slope: number;
  /** Summit rounding radius in px. */
  round: number;
  /** Minimum height (valley floor) in px. */
  floor: number;
}

/** Fraction of the plot height above which peaks carry snow. */
export const SNOWLINE = 0.62;

/** Vertical space kept free above the tallest peak for its label. */
function headroom(ctx: RenderContext): number {
  return ctx.config.showTitle ? ctx.fontSize * 1.4 : 0;
}

/** Plot height actually available to peaks. */
export function peakSpace(ctx: RenderContext): number {
  return Math.max(20, ctx.plot.h - headroom(ctx));
}

/** One apex per day; its height is the day's count mapped through the shared scale. */
export function mountainRidge(ctx: RenderContext): RidgePoint[] {
  const { plot, series, config } = ctx;
  const n = series.days.length;
  const baseline = plot.y + plot.h;
  const space = peakSpace(ctx);
  const step = n > 1 ? plot.w / (n - 1) : 0;
  return series.days.map((d, i) => ({
    x: n > 1 ? plot.x + i * step : plot.x + plot.w / 2,
    y: baseline - mountainHeight(d.count, series.max, config.scale, space),
    date: d.date,
    count: d.count,
  }));
}

/** Height of a rounded cone at horizontal distance `d` from its apex. */
function cone(h: number, d: number, shape: ConeShape): number {
  return h - shape.slope * (Math.sqrt(d * d + shape.round * shape.round) - shape.round);
}

/** Envelope height (px above baseline) at x. `peaks` must be sorted by x. */
export function envelopeAt(peaks: readonly Peak[], x: number, shape: ConeShape): number {
  let best = shape.floor;
  for (const p of peaks) {
    const v = cone(p.h, Math.abs(x - p.x), shape);
    if (v > best) best = v;
  }
  return best;
}

/**
 * Sample the envelope across [x0, x1] on a regular grid plus every apex, so summits are exact.
 * Uses a sliding window over sorted peaks, so it stays linear in practice.
 */
export function sampleEnvelope(peaks: readonly Peak[], shape: ConeShape, x0: number, x1: number, step: number): Peak[] {
  const xs = new Set<number>();
  for (let x = x0; x < x1; x += step) xs.add(Math.round(x * 100) / 100);
  xs.add(x1);
  for (const p of peaks) if (p.x >= x0 && p.x <= x1) xs.add(p.x);
  const sorted = [...xs].sort((a, b) => a - b);
  const tallest = peaks.reduce((m, p) => Math.max(m, p.h), 0);
  const reach = shape.slope > 0 ? (tallest - shape.floor) / shape.slope + shape.round * 2 + 1 : Infinity;
  const out: Peak[] = [];
  let lo = 0;
  for (const x of sorted) {
    while (lo < peaks.length && peaks[lo]!.x < x - reach) lo++;
    let best = shape.floor;
    for (let i = lo; i < peaks.length && peaks[i]!.x <= x + reach; i++) {
      const v = cone(peaks[i]!.h, Math.abs(x - peaks[i]!.x), shape);
      if (v > best) best = v;
    }
    out.push({ x, h: best });
  }
  return out;
}

function closedPath(ctx: RenderContext, samples: readonly Peak[], baseline: number): string {
  const p = path().M(0, ctx.height);
  for (const s of samples) p.L(s.x, baseline - s.h);
  return p.L(ctx.width, ctx.height).Z().toString();
}

function openPath(samples: readonly Peak[], baseline: number): string {
  const p = path();
  samples.forEach((s, i) => (i === 0 ? p.M(s.x, baseline - s.h) : p.L(s.x, baseline - s.h)));
  return p.toString();
}

/** A jagged snow mask above `snowY`, clipped later by a mountain silhouette. */
function snowShape(ctx: RenderContext, snowY: number, seed: string): string {
  const rng = createRng(seed);
  const p = path().M(-2, -2).L(ctx.width + 2, -2).L(ctx.width + 2, snowY);
  const step = Math.max(5, ctx.width / 160);
  for (let x = ctx.width; x >= -step; x -= step) p.L(x, snowY + (rng() - 0.35) * step * 1.6);
  return p.Z().toString();
}

/** Front-layer cone shape derived from the smoothness setting and day spacing. */
export function frontShape(ctx: RenderContext): ConeShape {
  const n = ctx.series.days.length;
  const k = ctx.config.mountains.smoothness / 100;
  const step = n > 1 ? ctx.plot.w / (n - 1) : ctx.plot.w;
  const halfBase = Math.max(step * (1.7 + 2.2 * k), ctx.plot.w * (0.016 + 0.05 * k));
  const space = peakSpace(ctx);
  return { slope: space / halfBase, round: halfBase * 0.45 * k, floor: space * MOUNTAIN_FLOOR };
}

/** Distant ranges: fewer, broader peaks whose heights follow the data averaged over their span. */
function distantPeaks(ctx: RenderContext, layer: number, values: readonly number[]): { peaks: Peak[]; shape: ConeShape } {
  const { width, plot } = ctx;
  const rng = createRng(`${ctx.seed}:range:${layer}`);
  const count = Math.max(3, Math.round(width / (70 + 38 * layer)));
  const spacing = width / count;
  const n = values.length;
  const lift = 0.2 + 0.1 * layer;
  const peaks: Peak[] = [];
  for (let j = -1; j <= count; j++) {
    const x = (j + 0.5 + (rng() - 0.5) * 0.7) * spacing;
    const a = Math.max(0, Math.floor(((x - spacing / 2 - plot.x) / plot.w) * n));
    const b = Math.min(n, Math.ceil(((x + spacing / 2 - plot.x) / plot.w) * n));
    let v = 0;
    for (let i = a; i < b; i++) v += values[i] ?? 0;
    v = b > a ? v / (b - a) : 0;
    const h = plot.h * Math.min(0.95, lift + 0.55 * v + rng() * 0.12);
    peaks.push({ x, h });
    // Shoulders make each summit read as part of a massif rather than a lone cone.
    peaks.push({ x: x - spacing * range(rng, 0.25, 0.45), h: h * range(rng, 0.72, 0.9) });
    peaks.push({ x: x + spacing * range(rng, 0.25, 0.45), h: h * range(rng, 0.72, 0.9) });
  }
  peaks.sort((p, q) => p.x - q.x);
  const halfBase = spacing * 0.85;
  return { peaks, shape: { slope: (plot.h * 0.9) / halfBase, round: halfBase * 0.22, floor: plot.h * 0.15 } };
}

export function renderMountains(ctx: RenderContext): { svg: string; targets: HitTarget[] } {
  const { config, tokens, plot, width, height, series, fontSize } = ctx;
  const opts = config.mountains;
  const night = tokens.mode === 'night';
  const baseline = plot.y + plot.h;
  const ridge = mountainRidge(ctx);
  const n = ridge.length;
  const lighting = tokens.lighting;
  const glow = opts.glow / 100;
  const layers = Math.max(1, Math.min(5, opts.layers));
  const sampleStep = Math.max(2, width / 420);
  const defs: string[] = [];
  const out: string[] = [celestial(ctx), clouds(ctx)];

  // --- Distant ranges, hazier the farther they are. ---
  const values = series.days.map((d) => intensity(d.count, series.max, config.scale));
  for (let layer = layers - 1; layer >= 1; layer--) {
    const { peaks, shape } = distantPeaks(ctx, layer, values);
    const samples = sampleEnvelope(peaks, shape, 0, width, sampleStep * 1.5);
    const depth = layer / Math.max(1, layers - 1);
    const fill = mix(mix(tokens.landNear, tokens.landFar, 0.35 + 0.65 * depth), tokens.skyBottom, 0.08 * layer);
    const d = closedPath(ctx, samples, baseline);
    out.push(el('path', { d, fill }));
    if (opts.snowcaps && layer <= 2) {
      const snowY = baseline - plot.h * 0.74;
      if (samples.some((s) => baseline - s.h < snowY)) {
        const clip = ctx.id(`clip-l${layer}`);
        defs.push(el('clipPath', { id: clip }, el('path', { d })));
        out.push(el('path', { d: snowShape(ctx, snowY, `${ctx.seed}:snow${layer}`), fill: tokens.snow, opacity: (night ? 0.4 : 0.75) / layer, 'clip-path': `url(#${clip})` }));
      }
    }
    if (night && glow > 0) {
      out.push(el('path', { d: openPath(samples, baseline), fill: 'none', stroke: tokens.accent2, 'stroke-opacity': 0.22 * glow, 'stroke-width': 1 }));
    }
  }

  // --- Atmospheric haze settling in front of the far ranges. ---
  if (glow > 0 && layers > 1 && config.background !== 'transparent') {
    const hazeId = ctx.id('haze');
    defs.push(
      el('linearGradient', { id: hazeId, x1: 0, y1: 0, x2: 0, y2: 1 }, [
        el('stop', { offset: 0, 'stop-color': tokens.skyBottom, 'stop-opacity': 0 }),
        el('stop', { offset: 1, 'stop-color': night ? tokens.accent : tokens.skyBottom, 'stop-opacity': (night ? 0.2 : 0.5) * glow }),
      ]),
    );
    out.push(el('rect', { x: 0, y: baseline - plot.h * 0.6, width, height: plot.h * 0.6, fill: `url(#${hazeId})` }));
  }

  // --- Grid lines sit behind the data range so peaks read against them. ---
  const space = peakSpace(ctx);
  // Count labels show with the axes; full-width lines only with the grid, short ticks otherwise.
  if ((config.showGrid || config.showAxes) && series.max > 0) {
    const lines: string[] = [];
    for (const v of niceTicks(series.max, 4)) {
      const y = baseline - mountainHeight(v, series.max, config.scale, space);
      lines.push(el('line', { x1: plot.x, x2: config.showGrid ? plot.x + plot.w : plot.x + fontSize * 0.5, y1: y, y2: y }));
      lines.push(text(String(v), { x: plot.x + 2, y: y - 3, 'font-size': fontSize * 0.7, fill: tokens.textMuted, stroke: 'none' }));
    }
    out.push(el('g', { class: 'grid', stroke: tokens.grid, 'stroke-dasharray': config.showGrid ? '3 4' : undefined }, lines));
  }

  // --- The data range. ---
  const shape = frontShape(ctx);
  const apexes: Peak[] = ridge.map((p) => ({ x: p.x, h: baseline - p.y }));
  const samples = sampleEnvelope(apexes, shape, 0, width, sampleStep);
  const front = closedPath(ctx, samples, baseline);
  const frontFill = ctx.id('front');
  const top = night ? mix(tokens.landNear, tokens.accent, 0.22 * lighting) : lighten(tokens.landNear, 0.2 * lighting);
  defs.push(
    el('linearGradient', { id: frontFill, x1: 0, y1: 0, x2: 0, y2: 1 }, [
      el('stop', { offset: 0, 'stop-color': top }),
      el('stop', { offset: 0.7, 'stop-color': tokens.landNear }),
      el('stop', { offset: 1, 'stop-color': tokens.ground }),
    ]),
  );
  const frontClip = ctx.id('clip-front');
  defs.push(el('clipPath', { id: frontClip }, el('path', { d: front })));
  out.push(el('path', { d: front, fill: `url(#${frontFill})` }));

  // Directional light across the range, from the side the sun or moon sits on.
  if (lighting > 0) {
    const lightId = ctx.id('light');
    const fromLeft = ctx.clock.progress < 0.5;
    defs.push(
      el('linearGradient', { id: lightId, x1: fromLeft ? 0 : 1, y1: 0, x2: fromLeft ? 1 : 0, y2: 0 }, [
        el('stop', { offset: 0, 'stop-color': night ? tokens.accent : '#fff6d8', 'stop-opacity': (night ? 0.12 : 0.22) * lighting }),
        el('stop', { offset: 1, 'stop-color': '#000000', 'stop-opacity': (night ? 0.25 : 0.12) * lighting }),
      ]),
    );
    out.push(el('rect', { width, height, fill: `url(#${lightId})`, 'clip-path': `url(#${frontClip})` }));
  }

  if (opts.snowcaps) {
    const snowY = baseline - space * SNOWLINE;
    if (ridge.some((p) => p.y < snowY)) {
      out.push(el('path', { d: snowShape(ctx, snowY, `${ctx.seed}:snow0`), fill: tokens.snow, opacity: night ? 0.8 : 0.95, 'clip-path': `url(#${frontClip})` }));
    }
  }

  const surfaceY = (x: number) => baseline - envelopeAt(apexes, x, shape);

  if (opts.forest > 0 && n > 0) out.push(forest(ctx, surfaceY, defs));

  // --- Ridgeline and its glow. ---
  const ridgeLine = openPath(samples, baseline);
  if (glow > 0) {
    const blur = ctx.id('blur');
    defs.push(el('filter', { id: blur, x: '-5%', y: '-50%', width: '110%', height: '200%' }, el('feGaussianBlur', { stdDeviation: 1.5 + glow * 3.5 })));
    out.push(
      el('path', {
        d: ridgeLine,
        fill: 'none',
        stroke: night ? tokens.accent : '#fffbe8',
        'stroke-width': 2 + glow * 3,
        'stroke-opacity': (night ? 0.7 : 0.35) * glow,
        filter: `url(#${blur})`,
      }),
    );
  }
  out.push(el('path', { d: ridgeLine, fill: 'none', stroke: night ? lighten(tokens.accent, 0.25) : lighten(tokens.landNear, 0.55), 'stroke-width': 1.2, 'stroke-opacity': night ? 0.9 : 0.75, 'stroke-linejoin': 'round' }));

  // --- Floor shade, date markers, axis labels and the peak annotation. ---
  if (config.showAxes) {
    out.push(el('rect', { x: 0, y: baseline, width, height: Math.max(0, height - baseline), fill: darken(tokens.ground, 0.2), 'fill-opacity': 0.35 }));
  }
  const ticks = dateTicks(series.days.map((d) => d.date), config.range);
  if (config.showDateMarkers) {
    const marks: string[] = [];
    for (const t of ticks) {
      const p = ridge[t.index];
      if (!p) continue;
      const sy = surfaceY(p.x);
      marks.push(el('line', { x1: p.x, x2: p.x, y1: sy + 4, y2: baseline }));
      marks.push(el('circle', { cx: p.x, cy: sy, r: 2, fill: tokens.groundText, stroke: 'none' }));
    }
    out.push(el('g', { class: 'markers', stroke: tokens.groundText, 'stroke-opacity': 0.35, 'stroke-dasharray': '2 3' }, marks));
  }
  if (config.showAxes) {
    const labels = ticks.map((t) => {
      const p = ridge[t.index];
      return p ? text(t.label, { x: p.x, y: baseline + fontSize * 1.3, 'text-anchor': 'middle', 'font-size': fontSize * 0.75, fill: tokens.groundText }) : '';
    });
    out.push(el('g', { class: 'axis' }, [el('line', { x1: plot.x, x2: plot.x + plot.w, y1: baseline + 0.5, y2: baseline + 0.5, stroke: tokens.groundText, 'stroke-opacity': 0.3 }), ...labels]));
  }
  if (config.showTitle && series.max > 0 && n > 0) {
    const peak = ridge.reduce((best, p) => (p.count > best.count ? p : best), ridge[0]!);
    const label = `${peak.count} on ${formatShortDate(peak.date)}`;
    const half = (label.length * fontSize * 0.75 * 0.55) / 2 + 4;
    const x = Math.min(plot.x + plot.w - half, Math.max(plot.x + half, peak.x));
    out.push(
      el('g', { class: 'peak' }, [
        el('circle', { cx: peak.x, cy: peak.y, r: 3, fill: tokens.accent, stroke: night ? tokens.skyTop : '#ffffff', 'stroke-width': 1.5 }),
        text(label, { x, y: peak.y - 8, 'text-anchor': 'middle', 'font-size': fontSize * 0.75, 'font-weight': 600, fill: tokens.text, 'paint-order': 'stroke', stroke: night ? tokens.skyTop : tokens.skyBottom, 'stroke-width': 3 }),
      ]),
    );
  }

  const half = n > 1 ? plot.w / (n - 1) / 2 : plot.w / 2;
  const targets: HitTarget[] = ridge.map((p, i) => ({
    index: i,
    date: p.date,
    count: p.count,
    polygon: [
      [p.x - half, plot.y],
      [p.x + half, plot.y],
      [p.x + half, height],
      [p.x - half, height],
    ],
  }));
  return { svg: (defs.length ? el('defs', {}, defs) : '') + el('g', { class: 'mountains' }, out), targets };
}

function forest(ctx: RenderContext, surfaceY: (x: number) => number, defs: string[]): string {
  const { plot, tokens, config, width } = ctx;
  const rng = createRng(`${ctx.seed}:forest`);
  const baseline = plot.y + plot.h;
  const treeLine = baseline - peakSpace(ctx) * (SNOWLINE - 0.06);
  const pine = ctx.id('pine');
  defs.push(
    el('path', {
      id: pine,
      d: 'M0 -1L0.3 -0.52L0.16 -0.52L0.4 -0.12L0.06 -0.12L0.06 0L-0.06 0L-0.06 -0.12L-0.4 -0.12L-0.16 -0.52L-0.3 -0.52Z',
    }),
  );
  const count = Math.round((config.mountains.forest / 100) * (width / 6));
  const trees: Array<{ x: number; y: number; s: number; c: string }> = [];
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const top = Math.max(surfaceY(x) + 3, treeLine);
    if (top >= baseline + 2) continue;
    // Bias toward the lower slopes, where real tree lines sit.
    const t = Math.sqrt(rng());
    const y = top + (baseline + 3 - top) * t;
    const s = plot.h * range(rng, 0.04, 0.07) * (0.7 + 0.5 * t);
    trees.push({ x, y, s, c: rng() < 0.35 ? tokens.treeShade : tokens.tree });
  }
  trees.sort((a, b) => a.y - b.y);
  return el(
    'g',
    { class: 'forest' },
    trees.map((t) => el('use', { href: `#${pine}`, transform: `translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) scale(${t.s.toFixed(2)})`, fill: t.c })),
  );
}
