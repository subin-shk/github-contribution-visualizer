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
import { intensity, movingAverage } from './scale.ts';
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

const normalize = (values: number[]) => {
  const max = Math.max(0, ...values);
  return max > 0 ? values.map((v) => v / max) : values.map(() => 0);
};

export interface Ridges {
  /** Daily ridge heights, 0–1 of the plot, busiest day at 1. */
  front: number[];
  /** Trend ridge heights, 0–1. */
  back: number[];
  /** Days averaged by the trend (28 for a year, 7 for a month). */
  trendDays: number;
}

export function ridgeHeights(counts: readonly number[], max: number, scale: Parameters<typeof intensity>[2], smoothness: number): Ridges {
  const n = counts.length;
  const long = n > 60;
  const t = counts.map((c) => intensity(c, max, scale));
  const sigma = (long ? 0.6 : 0.25) + (smoothness / 100) * (long ? 1.6 : 0.55);
  const front = normalize(gaussian(t, sigma)).map((v) => 0.025 + 0.975 * v);
  const trendDays = long ? 28 : 7;
  const back = normalize(gaussian(movingAverage(t, Math.floor(trendDays / 2)), long ? 2.5 : 1)).map((v) => 0.12 + 0.8 * v);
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
  const xAt = (i: number) => (n > 1 ? body.x + (i / (n - 1)) * body.w : body.x + body.w / 2);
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
  const moon = cardMoon(ctx, th, body.x + body.w * 0.1, top + H * 0.2, moonR, false);
  defs.push(...moon.defs);
  out.push(cardStars(ctx, th, { x: body.x, y: body.y, w: body.w, h: H * 0.75 }), moon.svg);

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
      out.push(el('rect', { x: body.x, y: top - fs, width: body.w, height: snowY - top + fs, fill: th.snow, opacity: 0.96, 'clip-path': `url(#${clip})` }));
    }
    out.push(el('path', { d: lineOnly(frontPts), fill: 'none', stroke: lighten(th.accent, 0.3), 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  }

  // Ground band with month labels.
  if (config.showAxes) {
    const labels = ticks.map((tk) => {
      // Month names sit mid-month; weekly dates sit on their day.
      const half = (tk.label.length * fs * 0.66 * 0.7) / 2 + fs * 0.3;
      const raw = n > 60 ? xAt(tk.index) + (body.w / n) * 15 : xAt(tk.index);
      const x = Math.min(body.x + body.w - half, Math.max(body.x + half, raw));
      return text(tk.label.toUpperCase(), { x, y: baseline + axisH * 0.68, 'text-anchor': 'middle', 'font-size': fs * 0.66, 'letter-spacing': fs * 0.08, fill: th.muted });
    });
    out.push(el('rect', { x: body.x, y: baseline, width: body.w, height: axisH, fill: th.band }), el('g', { class: 'axis' }, labels));
  }

  // Flag on the busiest day.
  if (series.max > 0 && n > 0) {
    const i = series.days.reduce((b, d, k) => (d.count > series.days[b]!.count ? k : b), 0);
    const p = frontPts[i]!;
    const poleTop = Math.max(body.y + fs * 0.2, p.y - fs * 1.9);
    const fw = fs * 0.85;
    const anchor = p.x > body.x + body.w - fs * 7 ? 'end' : 'start';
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

  const half = n > 1 ? body.w / (n - 1) / 2 : body.w / 2;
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
