import { lighten, mix } from '../util/color.ts';
import { dateTicks } from './axis.ts';
import {
  accentRamp,
  cardAnimationStyle,
  cardBackground,
  cardCredit,
  cardDemoPill,
  cardFooter,
  cardHeader,
  cardLayout,
  cardMoon,
  cardStars,
  cardTheme,
  peakText,
} from './card.ts';
import type { RenderContext } from './frame.ts';
import { appendMonotone } from './graph.ts';
import { intensity, movingAverage, niceTicks } from './scale.ts';
import { el, path, text } from './svg.ts';
import type { HitTarget } from './types.ts';

/** Snow covers everything above this share of the tallest peak. */
export const SNOWLINE = 0.6;

/** Gaussian blur of a series (edges clamp). */
export function gaussian(values: readonly number[], sigma: number): number[] {
  if (sigma < 0.05) return [...values];
  const radius = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)));
  const n = values.length;
  return values.map((_, i) => {
    let sum = 0;
    let weight = 0;
    kernel.forEach((k, j) => {
      const idx = Math.min(n - 1, Math.max(0, i + j - radius));
      sum += (values[idx] ?? 0) * k;
      weight += k;
    });
    return sum / weight;
  });
}

/**
 * Upper envelope of one bell-shaped peak per value: each day keeps its exact height at its own
 * index (unless a taller neighbor's slope covers it), and the slopes between days form the ridge.
 */
export function peakEnvelope(values: readonly number[], sigma: number): number[] {
  if (sigma < 0.05) return [...values];
  const radius = Math.ceil(sigma * 3);
  const falloff = Array.from({ length: radius + 1 }, (_, d) => Math.exp(-(d * d) / (2 * sigma * sigma)));
  return values.map((_, i) => {
    let best = 0;
    for (let d = -radius; d <= radius; d++) {
      const v = values[i + d];
      if (v !== undefined) best = Math.max(best, v * falloff[Math.abs(d)]!);
    }
    return best;
  });
}

/** Ridge height (0–1 of the plot) of a day with intensity t; a little floor keeps empty days visible. */
export const RIDGE_FLOOR = 0.025;
const ridgeY = (t: number) => RIDGE_FLOOR + (1 - RIDGE_FLOOR) * t;

export interface Ridges {
  /** Daily ridge heights, 0–1 of the plot: each day's summit sits exactly at its count, busiest at 1. */
  front: number[];
  /** Trend ridge heights on the same scale: the average count over the trend window. */
  back: number[];
  /** Days averaged by the trend (28 for a year, 7 for a month). */
  trendDays: number;
}

export function ridgeHeights(counts: readonly number[], max: number, scale: Parameters<typeof intensity>[2], smoothness: number): Ridges {
  const n = counts.length;
  const long = n > 60;
  const t = counts.map((c) => intensity(c, max, scale));
  // Slope width: wider for a year so 365 peaks merge into ranges.
  const sigma = (long ? 1.6 : 0.55) + (smoothness / 100) * (long ? 4 : 0.7);
  const front = peakEnvelope(t, sigma).map(ridgeY);
  const trendDays = long ? 28 : 7;
  const avg = gaussian(movingAverage([...counts], Math.floor(trendDays / 2)), long ? 2.5 : 1);
  const back = avg.map((c) => ridgeY(intensity(c, max, scale)));
  return { front, back, trendDays };
}

export function renderModernMountains(ctx: RenderContext): { svg: string; targets: HitTarget[] } {
  const { config, series, fontSize: fs } = ctx;
  const th = cardTheme(ctx);
  const L = cardLayout(ctx);
  const body = L.body;
  const n = series.days.length;
  const axisH = config.showAxes ? fs * 1.9 : 0;
  const baseline = body.y + body.h - axisH;
  const top = body.y + fs * 1.9; // headroom for the flag label
  const H = Math.max(20, baseline - top);
  // Y-axis: contribution counts at round values, so each summit can be read off the scale.
  const yTicks = config.showAxes && series.max > 0 ? countTicks(series.max, config.scale, H, fs) : [];
  const gutter = yTicks.length ? Math.max(...yTicks.map((c) => String(c).length)) * fs * 0.62 * 0.62 + fs * 0.7 : 0;
  const plotX = body.x + gutter;
  const plotW = body.w - gutter;
  const yAt = (count: number) => baseline - ridgeY(intensity(count, series.max, config.scale)) * H;
  const xAt = (i: number) => (n > 1 ? plotX + (i / (n - 1)) * plotW : plotX + plotW / 2);
  const { front, back, trendDays } = ridgeHeights(
    series.days.map((d) => d.count),
    series.max,
    config.scale,
    config.mountains.smoothness,
  );
  const frontPts = front.map((v, i) => ({ x: xAt(i), y: baseline - v * H }));
  const backPts = back.map((v, i) => ({ x: xAt(i), y: baseline - v * H }));

  const defs: string[] = [];
  const out: string[] = [];
  const bg = cardBackground(ctx, th);
  defs.push(...bg.defs);

  // Sky: stars and a full moon high on the left.
  const moonR = Math.max(9, Math.min(fs * 1.3, H * 0.13));
  const moon = cardMoon(ctx, th, plotX + plotW * 0.1, top + H * 0.2, moonR, false);
  defs.push(...moon.defs);
  out.push(cardStars(ctx, th, { x: body.x, y: body.y, w: body.w, h: H * 0.75 }), moon.svg);

  if (yTicks.length) {
    out.push(
      el('g', { class: 'y-axis' }, [
        el('g', { stroke: th.muted, 'stroke-opacity': 0.3, 'stroke-dasharray': '2 4' }, yTicks.map((c) => el('line', { x1: plotX, x2: plotX + plotW, y1: yAt(c), y2: yAt(c) }))),
        el('g', { fill: th.muted, 'font-size': fs * 0.66, 'text-anchor': 'end' }, yTicks.map((c) => text(String(c), { x: plotX - fs * 0.35, y: yAt(c) + fs * 0.22 }))),
      ]),
    );
  }

  // Month markers behind the ridges.
  const ticks = dateTicks(series.days.map((d) => d.date), config.range);
  if (config.showDateMarkers) {
    out.push(el('g', { class: 'markers', stroke: th.faint, 'stroke-dasharray': '2 5' }, ticks.map((tk) => el('line', { x1: xAt(tk.index), x2: xAt(tk.index), y1: top, y2: baseline }))));
  }

  const ridgePath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return '';
    const p = path().M(pts[0]!.x, baseline).L(pts[0]!.x, pts[0]!.y);
    appendMonotone(p, pts, 1);
    return `${p.toString()}L${pts.at(-1)!.x} ${baseline}Z`;
  };
  const lineOnly = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return '';
    const p = path().M(pts[0]!.x, pts[0]!.y);
    appendMonotone(p, pts, 1);
    return p.toString();
  };

  if (n > 0) {
    // Back ridge: the trend, a flat slate-teal silhouette.
    const backId = ctx.id('mm-back');
    defs.push(
      el('linearGradient', { id: backId, x1: 0, y1: 0, x2: 0, y2: 1 }, [
        el('stop', { offset: 0, 'stop-color': mix(th.accent, th.bgBottom, th.night ? 0.72 : 0.6) }),
        el('stop', { offset: 1, 'stop-color': mix(th.accent, th.bgBottom, th.night ? 0.86 : 0.8) }),
      ]),
    );
    out.push(el('path', { d: ridgePath(backPts), fill: `url(#${backId})` }));

    // Front ridge: daily counts, accent fading into the valley.
    const frontD = ridgePath(frontPts);
    const frontId = ctx.id('mm-front');
    defs.push(
      el('linearGradient', { id: frontId, gradientUnits: 'userSpaceOnUse', x1: 0, y1: top, x2: 0, y2: baseline }, [
        el('stop', { offset: 0, 'stop-color': th.accent }),
        el('stop', { offset: 0.55, 'stop-color': mix(th.accent, th.bgBottom, 0.35) }),
        el('stop', { offset: 1, 'stop-color': mix(th.accent, th.bgBottom, th.night ? 0.7 : 0.55) }),
      ]),
    );
    out.push(el('path', { d: frontD, fill: `url(#${frontId})` }));

    // Snow: the part of the front ridge above the snowline.
    if (config.mountains.snowcaps && series.max > 0) {
      const clip = ctx.id('mm-snow');
      defs.push(el('clipPath', { id: clip }, el('path', { d: frontD })));
      const snowY = baseline - SNOWLINE * H;
      out.push(el('rect', { x: plotX, y: top - fs, width: plotW, height: snowY - top + fs, fill: th.snow, opacity: 0.96, 'clip-path': `url(#${clip})` }));
    }
    out.push(el('path', { d: lineOnly(frontPts), fill: 'none', stroke: lighten(th.accent, 0.3), 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  }

  // Ground band with month labels.
  if (config.showAxes) {
    const labels = ticks.map((tk) => {
      // Month names sit mid-month; weekly dates sit on their day.
      const half = (tk.label.length * fs * 0.66 * 0.7) / 2 + fs * 0.3;
      const raw = n > 60 ? xAt(tk.index) + (plotW / n) * 15 : xAt(tk.index);
      const x = Math.min(plotX + plotW - half, Math.max(plotX + half, raw));
      return text(tk.label.toUpperCase(), { x, y: baseline + axisH * 0.68, 'text-anchor': 'middle', 'font-size': fs * 0.66, 'letter-spacing': fs * 0.08, fill: th.muted });
    });
    out.push(el('rect', { x: plotX, y: baseline, width: plotW, height: axisH, fill: th.band }), el('g', { class: 'axis' }, labels));
  }

  // Flag on the busiest day.
  if (series.max > 0 && n > 0) {
    const i = series.days.reduce((b, d, k) => (d.count > series.days[b]!.count ? k : b), 0);
    const p = frontPts[i]!;
    const poleTop = Math.max(body.y + fs * 0.2, p.y - fs * 1.9);
    const fw = fs * 0.85;
    const anchor = p.x > plotX + plotW - fs * 7 ? 'end' : 'start';
    out.push(
      el('g', { class: 'peak' }, [
        el('line', { x1: p.x, x2: p.x, y1: p.y, y2: poleTop, stroke: th.text, 'stroke-width': 1.2 }),
        el('polygon', { points: `${p.x},${poleTop} ${p.x + fw},${poleTop + fw * 0.38} ${p.x},${poleTop + fw * 0.76}`, fill: th.accent, class: config.animate ? 'cw-wave' : undefined }),
        peakText(series.days[i]!.date, series.days[i]!.count, anchor === 'start' ? p.x + fw + fs * 0.4 : p.x - fs * 0.5, poleTop + fw * 0.6, fs * 0.74, th.text, anchor),
      ]),
    );
  }

  const caption = `Back ridge = ${trendDays === 28 ? '4-week' : '7-day'} trend · front ridge = daily${config.mountains.snowcaps ? ` · snow above ${SNOWLINE * 100}% of peak` : ''}`;
  const ramp = accentRamp(th, 3);
  const chrome = [
    cardHeader(ctx, th, 'mountains', `Last ${n} days · one ridge per day`),
    // The white swatch stands for snow, so it only appears when snowcaps are drawn.
    cardFooter(ctx, th, caption, { from: 'valley', to: 'summit', colors: config.mountains.snowcaps ? [ramp[0]!, ramp[1]!, ramp[2]!, th.snow] : accentRamp(th, 4) }),
    series.source === 'demo' ? cardDemoPill(ctx, th, body.x + body.w, body.y) : '',
    cardCredit(ctx, th),
  ];

  const half = n > 1 ? plotW / (n - 1) / 2 : plotW / 2;
  const targets: HitTarget[] = frontPts.map((p, i) => ({
    index: i,
    date: series.days[i]!.date,
    count: series.days[i]!.count,
    polygon: [
      [p.x - half, top],
      [p.x + half, top],
      [p.x + half, baseline + axisH],
      [p.x - half, baseline + axisH],
    ],
  }));

  return {
    svg: cardAnimationStyle(ctx) + el('defs', {}, defs) + bg.svg + el('g', { class: 'mountains-modern' }, out) + chrome.join(''),
    targets,
  };
}

/**
 * Round counts for the y-axis, kept far enough apart to read on a nonlinear scale. The busiest
 * count is always labeled, since it is the top of the scale.
 */
export function countTicks(max: number, scale: Parameters<typeof intensity>[2], H: number, fs: number): number[] {
  const y = (c: number) => ridgeY(intensity(c, max, scale)) * H;
  const minGap = fs * 1.15;
  const kept: number[] = [max];
  for (const c of niceTicks(max, 4).reverse()) {
    if (c >= max) continue;
    if (y(kept.at(-1)!) - y(c) >= minGap) kept.push(c);
  }
  return kept.reverse();
}
