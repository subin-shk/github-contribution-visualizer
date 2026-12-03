import { lighten } from '../util/color.ts';
import { parseIsoDate } from '../util/dates.ts';
import { dateTicks } from './axis.ts';
import type { RenderContext, Rect } from './frame.ts';
import { niceTicks } from './scale.ts';
import { el, path, text, type PathBuilder } from './svg.ts';
import type { HitTarget } from './types.ts';

/**
 * A plain line/area chart of daily contributions. Unlike the scenic styles it always uses a linear
 * y-axis, so its tick labels read true, and it skips sun, moon, clouds and lighting.
 */

export interface GraphPoint {
  x: number;
  y: number;
  date: string;
  count: number;
}

/** Plot area inside the frame, leaving room for y labels and axis titles. */
export function graphArea(ctx: RenderContext): Rect {
  const { plot, fontSize, config } = ctx;
  const left = config.showAxes ? fontSize * 3.4 : fontSize * 0.6;
  const right = fontSize * 0.8;
  const top = fontSize * 0.9;
  const bottom = config.showAxes ? fontSize * 1.2 : fontSize * 0.4;
  return { x: plot.x + left, y: plot.y + top, w: Math.max(40, plot.w - left - right), h: Math.max(30, plot.h - top - bottom) };
}

/** Top of the y-axis: a round number at or above the busiest day. */
export function graphMax(max: number): number {
  if (max <= 0) return 4;
  const ticks = niceTicks(max, 5);
  const step = ticks.length > 1 ? ticks[1]! - ticks[0]! : Math.max(1, ticks[0] ?? 1);
  return Math.ceil(max / step) * step;
}

export function graphPoints(ctx: RenderContext): GraphPoint[] {
  const area = graphArea(ctx);
  const { series } = ctx;
  const n = series.days.length;
  const top = graphMax(series.max);
  const baseline = area.y + area.h;
  return series.days.map((d, i) => ({
    x: n > 1 ? area.x + (i / (n - 1)) * area.w : area.x + area.w / 2,
    y: baseline - (Math.min(d.count, top) / top) * area.h,
    date: d.date,
    count: d.count,
  }));
}

/**
 * Monotone cubic (Fritsch–Carlson) curve through the points. It never overshoots, so a zero day
 * stays on the axis. `k` scales the tangents: 0 gives straight segments, 1 the full curve.
 */
export function appendMonotone(p: PathBuilder, pts: ReadonlyArray<{ x: number; y: number }>, k: number): void {
  const n = pts.length;
  if (n < 2 || k <= 0.001) {
    pts.forEach((q, i) => (i === 0 ? null : p.L(q.x, q.y)));
    return;
  }
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) slopes.push((pts[i + 1]!.y - pts[i]!.y) / (pts[i + 1]!.x - pts[i]!.x || 1));
  const tangents = pts.map((_, i) => {
    if (i === 0) return slopes[0]!;
    if (i === n - 1) return slopes[n - 2]!;
    const a = slopes[i - 1]!;
    const b = slopes[i]!;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b); // harmonic mean keeps monotonicity
  });
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = (b.x - a.x) / 3;
    p.C(a.x + dx, a.y + tangents[i]! * dx * k, b.x - dx, b.y - tangents[i + 1]! * dx * k, b.x, b.y);
  }
}

export function renderGraph(ctx: RenderContext): { svg: string; targets: HitTarget[] } {
  const { config, tokens, series, fontSize, height } = ctx;
  const area = graphArea(ctx);
  const pts = graphPoints(ctx);
  const n = pts.length;
  const baseline = area.y + area.h;
  const top = graphMax(series.max);
  const k = config.graph.curve / 100;
  const line = tokens.accent;
  const night = tokens.mode === 'night';
  const defs: string[] = [];
  const out: string[] = [];

  // Horizontal grid with count labels; vertical lines at date ticks.
  const yTicks = [0, ...niceTicks(top, 5).filter((v) => v <= top)];
  const ticks = n > 60 ? dateTicks(series.days.map((d) => d.date), config.range) : [];
  if (config.showGrid) {
    const lines = yTicks.map((v) => {
      const y = baseline - (v / top) * area.h;
      return el('line', { x1: area.x, x2: area.x + area.w, y1: y, y2: y });
    });
    out.push(el('g', { class: 'grid', stroke: tokens.grid, 'stroke-dasharray': '3 4' }, lines));
  }
  if (config.showDateMarkers) {
    const marks = (n > 60 ? ticks.map((t) => pts[t.index]) : pts).filter((p) => p !== undefined);
    out.push(
      el(
        'g',
        { class: 'markers', stroke: tokens.grid, 'stroke-dasharray': '2 4' },
        marks.map((p) => el('line', { x1: p!.x, x2: p!.x, y1: area.y, y2: baseline })),
      ),
    );
  }

  if (n > 0) {
    const first = pts[0]!;
    const last = pts[n - 1]!;
    const curve = path().M(first.x, first.y);
    appendMonotone(curve, pts, k);
    const lineD = curve.toString();

    if (config.graph.area) {
      const fillId = ctx.id('area');
      defs.push(
        el('linearGradient', { id: fillId, x1: 0, y1: 0, x2: 0, y2: 1 }, [
          el('stop', { offset: 0, 'stop-color': line, 'stop-opacity': night ? 0.35 : 0.3 }),
          el('stop', { offset: 1, 'stop-color': line, 'stop-opacity': 0.02 }),
        ]),
      );
      out.push(el('path', { d: `${lineD}L${last.x} ${baseline}L${first.x} ${baseline}Z`, fill: `url(#${fillId})` }));
    }
    out.push(el('path', { d: lineD, fill: 'none', stroke: line, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));

    // Points only where days are far enough apart to read as dots.
    if (config.graph.points && n > 1 && area.w / (n - 1) >= 9) {
      out.push(
        el(
          'g',
          { class: 'points', fill: lighten(line, 0.45), stroke: night ? tokens.skyTop : '#ffffff', 'stroke-width': 1.2 },
          pts.map((p) => el('circle', { cx: p.x, cy: p.y, r: 3.6 })),
        ),
      );
    }
  }

  if (config.showAxes) {
    const axisColor = tokens.textMuted;
    const parts: string[] = [el('line', { x1: area.x, x2: area.x + area.w, y1: baseline, y2: baseline, stroke: tokens.grid })];
    for (const v of yTicks) {
      parts.push(text(String(v), { x: area.x - fontSize * 0.5, y: baseline - (v / top) * area.h + fontSize * 0.3, 'text-anchor': 'end', 'font-size': fontSize * 0.72, fill: axisColor }));
    }
    // Day-of-month under every day when there is room, else every other day, else month starts.
    const labelY = baseline + fontSize * 1.15;
    if (n <= 60) {
      const every = Math.max(1, Math.ceil((fontSize * 1.7) / (area.w / Math.max(1, n - 1))));
      pts.forEach((p, i) => {
        if ((n - 1 - i) % every === 0) {
          parts.push(text(String(parseIsoDate(p.date).getUTCDate()), { x: p.x, y: labelY, 'text-anchor': 'middle', 'font-size': fontSize * 0.72, fill: axisColor }));
        }
      });
    } else {
      for (const t of ticks) {
        const p = pts[t.index];
        if (p) parts.push(text(t.label, { x: p.x, y: labelY, 'text-anchor': 'middle', 'font-size': fontSize * 0.72, fill: axisColor }));
      }
    }
    const cy = area.y + area.h / 2;
    const cx = ctx.plot.x + fontSize * 0.7;
    parts.push(text('Contributions', { x: cx, y: cy, 'text-anchor': 'middle', 'font-size': fontSize * 0.68, fill: axisColor, transform: `rotate(-90 ${cx.toFixed(1)} ${cy.toFixed(1)})` }));
    out.push(el('g', { class: 'axis' }, parts));
  }

  // Annotate the busiest day.
  if (config.showTitle && series.max > 0 && n > 0) {
    const peak = pts.reduce((best, p) => (p.count > best.count ? p : best), pts[0]!);
    out.push(text(`${peak.count}`, { x: peak.x, y: peak.y - 9, 'text-anchor': 'middle', 'font-size': fontSize * 0.75, 'font-weight': 700, fill: tokens.text }));
  }

  const half = n > 1 ? area.w / (n - 1) / 2 : area.w / 2;
  const targets: HitTarget[] = pts.map((p, i) => ({
    index: i,
    date: p.date,
    count: p.count,
    polygon: [
      [p.x - half, area.y - fontSize],
      [p.x + half, area.y - fontSize],
      [p.x + half, height],
      [p.x - half, height],
    ],
  }));
  return { svg: (defs.length ? el('defs', {}, defs) : '') + el('g', { class: 'graph' }, out), targets };
}
