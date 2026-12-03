import type { ContributionSeries } from '../contributions/types.ts';
import { darken, mix } from '../util/color.ts';
import { formatShortDate } from '../util/dates.ts';
import { createRng, range } from '../util/random.ts';
import type { Rect, RenderContext } from './frame.ts';
import { el, esc, text } from './svg.ts';

/**
 * The "modern" card shared by mountains and city: a rounded panel with a `~/login · style`
 * header, four stats, a caption and a legend. Everything here is decoration around the data;
 * each renderer draws its own scene into `CardLayout.body`.
 */

export const MONO = "ui-monospace, 'SF Mono', 'Cascadia Code', 'JetBrains Mono', Menlo, Consolas, monospace";

export interface CardTheme {
  night: boolean;
  bgTop: string;
  bgBottom: string;
  border: string;
  text: string;
  muted: string;
  faint: string;
  band: string;
  accent: string;
  /** Darkest tone of the accent ramp (valleys, small buildings). */
  deep: string;
  tile: string;
  slab: string;
  snow: string;
  pin: string;
  window: string;
}

export function cardTheme(ctx: RenderContext): CardTheme {
  const { tokens } = ctx;
  const accent = tokens.accent;
  if (tokens.mode === 'day') {
    const bg = '#f7f9fc';
    return {
      night: false,
      bgTop: '#ffffff',
      bgBottom: bg,
      border: 'rgba(15,23,42,0.10)',
      text: '#0f172a',
      muted: '#64748b',
      faint: 'rgba(15,23,42,0.07)',
      band: 'rgba(15,23,42,0.035)',
      accent: darken(accent, 0.18),
      deep: mix(accent, bg, 0.72),
      tile: '#e5eaf2',
      slab: '#d5dce7',
      snow: '#ffffff',
      pin: '#ef4444',
      window: '#fde68a',
    };
  }
  const bg = '#0c1220';
  return {
    night: true,
    bgTop: '#0f1626',
    bgBottom: bg,
    border: 'rgba(148,163,184,0.14)',
    text: '#eef2f8',
    muted: '#8391a7',
    faint: 'rgba(148,163,184,0.10)',
    band: 'rgba(148,163,184,0.04)',
    accent,
    deep: mix(accent, bg, 0.8),
    tile: '#161e2e',
    slab: '#111827',
    snow: '#eef6f7',
    pin: '#f87171',
    window: '#fde68a',
  };
}

export interface CardStats {
  total: number;
  busiest: { date: string; count: number } | null;
  active: number;
  /** Longest run of consecutive days with at least one contribution. */
  streak: number;
}

export function cardStats(series: ContributionSeries): CardStats {
  let busiest: CardStats['busiest'] = null;
  let active = 0;
  let streak = 0;
  let run = 0;
  for (const d of series.days) {
    if (d.count > 0) {
      active++;
      run++;
      streak = Math.max(streak, run);
      if (!busiest || d.count > busiest.count) busiest = { date: d.date, count: d.count };
    } else {
      run = 0;
    }
  }
  return { total: series.total, busiest, active, streak };
}

export interface CardLayout {
  pad: number;
  /** Area for the scene, between header and footer. */
  body: Rect;
  headerBottom: number;
  footerBaseline: number;
}

export function cardLayout(ctx: RenderContext): CardLayout {
  const { width, height, fontSize: fs, config } = ctx;
  const pad = Math.round(Math.max(14, width * 0.028));
  const headerBottom = config.showTitle ? pad + fs * 3.5 : pad;
  // Leaves room under the footer for the small credit line.
  const footerBaseline = height - pad * 1.05;
  const bodyBottom = config.showTitle ? footerBaseline - fs * 1.75 : height - pad;
  return { pad, headerBottom, footerBaseline, body: { x: pad, y: headerBottom + fs * 0.4, w: width - pad * 2, h: Math.max(40, bodyBottom - headerBottom - fs * 0.4) } };
}

/** Rough text width for layout decisions (no font metrics in SVG generation). */
const approxWidth = (s: string, size: number, k = 0.56) => s.length * size * k;

const numberFormat = new Intl.NumberFormat('en-US');

/** Card background: rounded panel with a soft vertical gradient. */
export function cardBackground(ctx: RenderContext, th: CardTheme): { defs: string[]; svg: string } {
  const { width, height, config } = ctx;
  if (config.background === 'transparent') return { defs: [], svg: '' };
  const rx = Math.min(22, Math.max(10, width * 0.014));
  const id = ctx.id('card-bg');
  const defs =
    config.background === 'sky'
      ? [el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, [el('stop', { offset: 0, 'stop-color': th.bgTop }), el('stop', { offset: 1, 'stop-color': th.bgBottom })])]
      : [];
  const fill = config.background === 'sky' ? `url(#${id})` : th.bgBottom;
  return { defs, svg: el('rect', { x: 0.5, y: 0.5, width: width - 1, height: height - 1, rx, fill, stroke: th.border }) };
}

/** `~/login · style`, a one-line subtitle, and up to four stats on the right. */
export function cardHeader(ctx: RenderContext, th: CardTheme, styleName: string, subtitle: string): string {
  const { config, series, width, fontSize: fs } = ctx;
  if (!config.showTitle) return '';
  const { pad } = cardLayout(ctx);
  const handle = series.source === 'demo' ? 'demo-world' : series.login;
  const titleSize = fs * 1.12;
  const titleY = pad + fs * 1.05;
  const out: string[] = [
    el('text', { x: pad, y: titleY, 'font-family': MONO, 'font-size': titleSize }, [
      el('tspan', { fill: th.text, 'font-weight': 700 }, esc(`~/${handle}`)),
      el('tspan', { fill: th.muted }, esc(`  ·  ${styleName}`)),
    ]),
    text(subtitle, { x: pad, y: titleY + fs * 1.5, 'font-size': fs * 0.86, fill: th.muted }),
  ];
  const leftW = Math.max(approxWidth(`~/${handle}  ·  ${styleName}`, titleSize, 0.62), approxWidth(subtitle, fs * 0.86, 0.5));

  // Stats, right-aligned columns, dropped from the end when the canvas is narrow.
  const s = cardStats(series);
  const stats: Array<{ value: string; label: string; accent?: boolean }> = [
    { value: numberFormat.format(s.total), label: 'Contributions', accent: true },
    { value: s.busiest ? `${formatShortDate(s.busiest.date)} · ${s.busiest.count}` : '—', label: 'Busiest day' },
    { value: String(s.active), label: 'Active days' },
    { value: `${s.streak}d`, label: 'Longest streak' },
  ];
  const valueSize = fs * 1.5;
  const labelSize = fs * 0.62;
  const gap = fs * 1.9;
  const colW = (st: (typeof stats)[number]) => Math.max(approxWidth(st.value, valueSize, 0.55), approxWidth(st.label.toUpperCase(), labelSize, 0.78));
  const available = width - pad * 2 - leftW - fs * 2;
  while (stats.length > 0 && stats.reduce((sum, st) => sum + colW(st), 0) + gap * (stats.length - 1) > available) stats.pop();
  let right = width - pad;
  const cols: string[] = [];
  for (const st of [...stats].reverse()) {
    cols.push(
      text(st.value, { x: right, y: pad + valueSize * 0.82, 'text-anchor': 'end', 'font-size': valueSize, 'font-weight': 600, fill: st.accent ? th.accent : th.text }),
      text(st.label.toUpperCase(), { x: right, y: pad + valueSize * 0.82 + fs * 1.15, 'text-anchor': 'end', 'font-size': labelSize, 'letter-spacing': labelSize * 0.14, fill: th.muted }),
    );
    right -= colW(st) + gap;
  }
  return el('g', { class: 'card-header' }, [...out, ...cols]);
}

/** Caption on the left, `from ▪▪▪ to` legend on the right. */
export function cardFooter(ctx: RenderContext, th: CardTheme, caption: string, legend: { from: string; to: string; colors: string[] }): string {
  const { config, width, fontSize: fs } = ctx;
  if (!config.showTitle) return '';
  const { pad, footerBaseline: y } = cardLayout(ctx);
  const size = fs * 0.74;
  const sq = fs * 0.66;
  const step = sq + fs * 0.28;
  const toW = approxWidth(legend.to, size, 0.52);
  const swatchesW = legend.colors.length * step - fs * 0.28;
  const swatchX = width - pad - toW - fs * 0.5 - swatchesW;
  const legendW = width - pad - (swatchX - fs * 0.5 - approxWidth(legend.from, size, 0.52));
  const out: string[] = [];
  // The caption gives way to the legend on narrow canvases.
  if (approxWidth(caption, size, 0.5) < width - pad * 2 - legendW - fs * 2) out.push(text(caption, { x: pad, y, 'font-size': size, fill: th.muted }));
  out.push(
    text(legend.from, { x: swatchX - fs * 0.5, y, 'text-anchor': 'end', 'font-size': size, fill: th.muted }),
    ...legend.colors.map((c, i) => el('rect', { x: swatchX + i * step + 0.5, y: y - sq * 0.88 + 0.5, width: sq - 1, height: sq - 1, rx: sq * 0.22, fill: c, stroke: th.night ? 'none' : 'rgba(15,23,42,0.18)' })),
    text(legend.to, { x: width - pad, y, 'text-anchor': 'end', 'font-size': size, fill: th.muted }),
  );
  return el('g', { class: 'card-footer' }, out);
}

/** Small, faded credit in the bottom-right corner, under the legend. */
export function cardCredit(ctx: RenderContext, th: CardTheme): string {
  const { config, width, height, fontSize: fs } = ctx;
  if (!config.showTitle) return '';
  const { pad } = cardLayout(ctx);
  return text('GitHub Contribution Visualizer', {
    x: width - pad,
    y: height - pad * 0.3,
    'text-anchor': 'end',
    'font-size': Math.max(7, fs * 0.52),
    'letter-spacing': 0.3,
    fill: th.muted,
    opacity: 0.5,
    class: 'credit',
  });
}

/** Labeled pill so demo data is never mistaken for real activity. */
export function cardDemoPill(ctx: RenderContext, th: CardTheme, x: number, y: number): string {
  const fs = ctx.fontSize * 0.72;
  const label = 'DEMO DATA · not real GitHub activity';
  const w = approxWidth(label, fs, 0.6) + fs * 1.6;
  const h = fs * 1.9;
  return el('g', { class: 'demo-stamp' }, [
    el('rect', { x: x - w, y, width: w, height: h, rx: h / 2, fill: th.night ? '#000000' : '#0f172a', 'fill-opacity': 0.72, stroke: th.accent, 'stroke-width': 1.1 }),
    text(label, { x: x - w / 2, y: y + h * 0.66, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 700, fill: '#ffffff', 'letter-spacing': 0.5 }),
  ]);
}

/** Scattered stars; a share of them twinkle when animation is on. */
export function cardStars(ctx: RenderContext, th: CardTheme, region: Rect, avoid: Rect[] = []): string {
  const { config } = ctx;
  if (!th.night || !config.celestial || config.background === 'transparent') return '';
  const rng = createRng(`${ctx.seed}:card-stars`);
  const n = Math.round((region.w * region.h) / 2400);
  const stars: string[] = [];
  for (let i = 0; i < n; i++) {
    const x = region.x + rng() * region.w;
    const y = region.y + rng() * region.h;
    const r = range(rng, 0.45, 1.15);
    const o = range(rng, 0.25, 0.8);
    if (avoid.some((a) => x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h)) continue;
    const twinkle = config.animate && i % 3 === 0 ? `cw-tw cw-d${i % 4}` : undefined;
    stars.push(el('circle', { cx: x, cy: y, r, opacity: o, class: twinkle }));
  }
  return el('g', { class: 'stars', fill: '#ffffff', 'aria-hidden': 'true' }, stars);
}

/** Full moon, crescent moon, or (by day) the sun, with a soft glow. */
export function cardMoon(ctx: RenderContext, th: CardTheme, cx: number, cy: number, r: number, crescent: boolean): { defs: string[]; svg: string } {
  const { config } = ctx;
  if (!config.celestial || config.background === 'transparent') return { defs: [], svg: '' };
  const glow = ctx.id('card-glow');
  const color = th.night ? '#ffffff' : '#fbbf24';
  const defs = [
    el('radialGradient', { id: glow }, [
      el('stop', { offset: 0, 'stop-color': color, 'stop-opacity': th.night ? 0.2 : 0.35 }),
      el('stop', { offset: 0.45, 'stop-color': color, 'stop-opacity': th.night ? 0.07 : 0.12 }),
      el('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 }),
    ]),
  ];
  const parts = [el('circle', { cx, cy, r: r * 3.4, fill: `url(#${glow})`, class: config.animate ? 'cw-glow' : undefined })];
  if (!th.night) {
    parts.push(el('circle', { cx, cy, r, fill: '#fbbf24' }));
  } else if (crescent) {
    const mask = ctx.id('card-crescent');
    defs.push(el('mask', { id: mask }, [el('rect', { x: cx - r * 2, y: cy - r * 2, width: r * 4, height: r * 4, fill: '#ffffff' }), el('circle', { cx: cx + r * 0.45, cy: cy - r * 0.3, r: r * 0.85, fill: '#000000' })]));
    parts.push(el('circle', { cx, cy, r, fill: '#f8fafc', mask: `url(#${mask})` }));
  } else {
    parts.push(el('circle', { cx, cy, r, fill: '#f8fafc' }));
  }
  return { defs, svg: el('g', { class: 'moon', 'aria-hidden': 'true' }, parts) };
}

/** Bold `Mon D · N` annotation. */
export function peakText(date: string, count: number, x: number, y: number, size: number, fill: string, anchor: 'start' | 'end' = 'start'): string {
  return text(`${formatShortDate(date)} · ${count}`, { x, y, 'font-size': size, 'font-weight': 600, fill, 'text-anchor': anchor });
}

/**
 * Looping motion, kept subtle. A README image can't run scripts, but browsers play CSS animation
 * inside an SVG <img>; viewers who ask for reduced motion get a still image.
 */
const ANIMATION_CSS = [
  '.cw-tw{animation:cw-tw 4.2s ease-in-out infinite}',
  '@keyframes cw-tw{0%,100%{opacity:.9}50%{opacity:.15}}',
  '.cw-d1{animation-delay:-1.1s}.cw-d2{animation-delay:-2.3s}.cw-d3{animation-delay:-3.4s}',
  '.cw-glow{animation:cw-glow 7s ease-in-out infinite}',
  '@keyframes cw-glow{0%,100%{opacity:1}50%{opacity:.6}}',
  '.cw-flk{animation:cw-flk 9s steps(1,end) infinite}',
  '@keyframes cw-flk{0%,100%{opacity:1}36%{opacity:.2}52%{opacity:1}74%{opacity:.45}82%{opacity:1}}',
  '.cw-pulse{animation:cw-pulse 2.6s ease-out infinite;transform-box:fill-box;transform-origin:center}',
  '@keyframes cw-pulse{0%{transform:scale(1);opacity:.75}100%{transform:scale(3.4);opacity:0}}',
  '.cw-wave{animation:cw-wave 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:0 50%}',
  '@keyframes cw-wave{0%,100%{transform:scaleX(1) skewY(0deg)}50%{transform:scaleX(.86) skewY(-7deg)}}',
  '.cw-drift{animation:cw-drift 26s ease-in-out infinite alternate}',
  '@keyframes cw-drift{from{transform:translateX(-14px)}to{transform:translateX(14px)}}',
  '@media (prefers-reduced-motion:reduce){.cw-tw,.cw-glow,.cw-flk,.cw-pulse,.cw-wave,.cw-drift{animation:none}}',
].join('');

export function cardAnimationStyle(ctx: RenderContext): string {
  return ctx.config.animate ? el('style', {}, ANIMATION_CSS) : '';
}

/** Ramp of `n` colors from the deep tone to the accent (and optionally on to a highlight). */
export function accentRamp(th: CardTheme, n: number, to = th.accent): string[] {
  return Array.from({ length: n }, (_, i) => mix(th.deep, to, n === 1 ? 1 : i / (n - 1)));
}

