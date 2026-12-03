import type { ContributionSeries } from '../contributions/types.ts';
import type { WorldConfig } from '../config/schema.ts';
import type { ClockState } from '../theme/mode.ts';
import type { ThemeTokens } from '../theme/tokens.ts';
import { formatLongDate } from '../util/dates.ts';
import { createRng, range } from '../util/random.ts';
import { el, esc, path, text } from './svg.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RenderContext {
  width: number;
  height: number;
  config: WorldConfig;
  tokens: ThemeTokens;
  clock: ClockState;
  series: ContributionSeries;
  /** Drawing area for the visualization itself. */
  plot: Rect;
  /** Base font size, scaled with the image width. */
  fontSize: number;
  /** Seed shared by decoration generators: stable for a given user + range. */
  seed: string;
  /** Prefix for element ids so several SVGs can coexist inline. */
  id: (name: string) => string;
}

export function createContext(
  series: ContributionSeries,
  config: WorldConfig,
  tokens: ThemeTokens,
  clock: ClockState,
  idPrefix = 'cw',
): RenderContext {
  const width = config.width;
  const height = config.height;
  const fontSize = Math.round(Math.min(18, Math.max(11, width / 64)));
  const pad = Math.round(Math.max(10, width * 0.018));
  const titleH = config.showTitle || series.source === 'demo' ? Math.round(fontSize * 3.6) : pad;
  const axisH = config.showAxes ? Math.round(fontSize * 2.1) : Math.round(pad * 0.6);
  return {
    width,
    height,
    config,
    tokens,
    clock,
    series,
    plot: { x: pad, y: titleH, w: width - pad * 2, h: Math.max(40, height - titleH - axisH) },
    fontSize,
    seed: `${series.login}:${series.start}:${series.days.length}`,
    id: (name) => `${idPrefix}-${name}`,
  };
}

/** Sky gradient / solid / transparent background. */
export function background(ctx: RenderContext): string {
  const { width, height, tokens, config } = ctx;
  if (config.background === 'transparent') return '';
  if (config.background === 'solid') return el('rect', { width, height, fill: tokens.solid });
  const id = ctx.id('sky');
  return (
    el('defs', {}, [
      el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, [
        el('stop', { offset: 0, 'stop-color': tokens.skyTop }),
        el('stop', { offset: 1, 'stop-color': tokens.skyBottom }),
      ]),
    ]) + el('rect', { width, height, fill: `url(#${ctx.id('sky')})` })
  );
}

/** Sun or moon along an arc driven by the clock, plus stars at night. */
export function celestial(ctx: RenderContext, band?: { top: number; bottom: number }): string {
  const { config, tokens, clock, width, plot } = ctx;
  if (!config.celestial || config.background === 'transparent') return '';
  const out: string[] = [];
  const night = tokens.mode === 'night';
  const rng = createRng(`${ctx.seed}:sky`);

  if (night) {
    const count = Math.round((width * plot.h) / 2600);
    const stars: string[] = [];
    for (let i = 0; i < count; i++) {
      const x = rng() * width;
      const y = rng() * (plot.y + plot.h * 0.75);
      const r = range(rng, 0.4, 1.35);
      stars.push(el('circle', { cx: x, cy: y, r, opacity: range(rng, 0.35, 0.95), class: config.animate && i % 3 === 0 ? `cw-tw cw-d${i % 4}` : undefined }));
    }
    out.push(el('g', { fill: tokens.star, 'aria-hidden': 'true' }, stars));
  }

  const p = Math.min(0.94, Math.max(0.06, clock.progress));
  const cx = plot.x + plot.w * p;
  const r = Math.max(9, Math.min(26, ctx.height * 0.055));
  const top = (band?.top ?? plot.y + plot.h * 0.06) + r * 0.6;
  const span = Math.max(0, (band ? band.bottom - band.top : plot.h * 0.42 + r) - r * 1.6);
  const cy = top + (1 - Math.sin(p * Math.PI)) * span;
  const glowId = ctx.id('glow');
  const body = night ? tokens.moon : tokens.sun;
  const glowColor = night ? tokens.accent : '#fff1b8';
  out.push(
    el('defs', {}, [
      el('radialGradient', { id: glowId }, [
        el('stop', { offset: 0, 'stop-color': glowColor, 'stop-opacity': night ? 0.35 : 0.6 }),
        el('stop', { offset: 1, 'stop-color': glowColor, 'stop-opacity': 0 }),
      ]),
    ]),
    el('circle', { cx, cy, r: r * 4, fill: `url(#${glowId})`, class: config.animate ? 'cw-glow' : undefined }),
    el('circle', { cx, cy, r, fill: body }),
  );
  if (night) {
    // A few soft craters make the disc read as a moon rather than a second sun.
    out.push(
      el('g', { fill: '#c7d2ee', opacity: 0.55 }, [
        el('circle', { cx: cx - r * 0.3, cy: cy - r * 0.2, r: r * 0.22 }),
        el('circle', { cx: cx + r * 0.32, cy: cy + r * 0.25, r: r * 0.15 }),
        el('circle', { cx: cx + r * 0.05, cy: cy + r * 0.45, r: r * 0.1 }),
      ]),
    );
  }
  return el('g', { class: 'celestial' }, out);
}

/** Soft cumulus clouds by day, faint wisps at night. */
export function clouds(ctx: RenderContext): string {
  const { config, tokens, width, plot } = ctx;
  if (!config.clouds || config.background === 'transparent') return '';
  const rng = createRng(`${ctx.seed}:clouds`);
  const n = Math.max(2, Math.round(width / 260));
  const night = tokens.mode === 'night';
  const shapes: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = ((i + rng() * 0.8) / n) * width;
    const y = plot.y + plot.h * range(rng, 0.02, 0.32);
    const s = range(rng, 0.7, 1.3) * Math.max(0.7, ctx.fontSize / 13);
    const d = path()
      .M(x - 30 * s, y)
      .C(x - 34 * s, y - 12 * s, x - 18 * s, y - 16 * s, x - 10 * s, y - 10 * s)
      .C(x - 6 * s, y - 24 * s, x + 18 * s, y - 24 * s, x + 20 * s, y - 10 * s)
      .C(x + 32 * s, y - 14 * s, x + 40 * s, y - 2 * s, x + 32 * s, y)
      .Z();
    shapes.push(el('path', { d: d.toString(), class: config.animate ? `cw-drift cw-d${i % 4}` : undefined }));
  }
  return el('g', { fill: tokens.cloud, opacity: night ? 0.1 : 0.85, 'aria-hidden': 'true' }, shapes);
}

const numberFormat = new Intl.NumberFormat('en-US');

/** Title, subtitle and date range. Escapes the (untrusted) display name and login. */
export function titleBlock(ctx: RenderContext, subtitle: string): string {
  const { config, series, tokens, fontSize, width, plot } = ctx;
  const out: string[] = [];
  const halo = {
    'paint-order': 'stroke',
    stroke: config.background === 'transparent' ? 'none' : tokens.mode === 'day' ? tokens.skyBottom : tokens.skyTop,
    'stroke-width': 3,
    'stroke-linejoin': 'round',
  };
  const baseY = Math.round(fontSize * 1.75);
  if (config.showTitle) {
    const handle = series.source === 'demo' ? 'Demo world' : `@${series.login}`;
    const rangeLabel = config.range === '30d' ? 'in the last 30 days' : 'in the last year';
    out.push(
      el('text', { x: plot.x, y: baseY, 'font-size': fontSize * 1.15, 'font-weight': 700, fill: tokens.text, ...halo }, [
        esc(handle),
        el(
          'tspan',
          { 'font-weight': 400, fill: tokens.textMuted, dx: fontSize * 0.5 },
          esc(`${numberFormat.format(series.total)} contributions ${rangeLabel}`),
        ),
      ]),
      text(subtitle, { x: plot.x, y: baseY + fontSize * 1.35, 'font-size': fontSize * 0.82, fill: tokens.textMuted, ...halo }),
    );
    if (series.source !== 'demo' && series.days.length > 0) {
      out.push(
        text(`${formatLongDate(series.start)} – ${formatLongDate(series.end)}`, {
          x: width - plot.x,
          y: baseY,
          'text-anchor': 'end',
          'font-size': fontSize * 0.82,
          fill: tokens.textMuted,
          ...halo,
        }),
      );
    }
  }
  if (series.source === 'demo') out.push(demoStamp(ctx, baseY));
  return el('g', { class: 'labels' }, out);
}

/** Always-on marker for synthetic data. It cannot be disabled by any setting. */
export function demoStamp(ctx: RenderContext, baseY: number): string {
  const { fontSize, width, plot, tokens } = ctx;
  const label = 'DEMO DATA · not real GitHub activity';
  const fs = fontSize * 0.78;
  const w = label.length * fs * 0.6 + fs * 1.6;
  const h = fs * 1.9;
  const x = width - plot.x - w;
  const y = baseY - h * 0.72;
  return el('g', { class: 'demo-stamp' }, [
    el('rect', { x, y, width: w, height: h, rx: h / 2, fill: tokens.mode === 'day' ? '#0f1b33' : '#000000', 'fill-opacity': 0.72, stroke: tokens.accent, 'stroke-width': 1.2 }),
    text(label, { x: x + w / 2, y: y + h * 0.66, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, fill: '#ffffff', 'letter-spacing': 0.6 }),
  ]);
}

/** Accessible <title>/<desc> describing the data, not the decoration. */
export function describe(series: ContributionSeries, style: string): { title: string; desc: string } {
  const who = series.source === 'demo' ? 'Demo data (not real GitHub activity)' : `GitHub contributions for @${series.login}`;
  const busiest = series.days.reduce<{ date: string; count: number } | null>(
    (best, d) => (d.count > (best?.count ?? 0) ? d : best),
    null,
  );
  const desc =
    series.days.length === 0
      ? 'No days in range.'
      : `${numberFormat.format(series.total)} contributions from ${formatLongDate(series.start)} to ${formatLongDate(series.end)}` +
        (busiest ? `; busiest day ${formatLongDate(busiest.date)} with ${busiest.count}.` : '; no contributions in this period.');
  return { title: `${who}, drawn as a ${style}`, desc };
}
