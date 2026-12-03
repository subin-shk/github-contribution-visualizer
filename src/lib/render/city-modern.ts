import { darken, lighten, mix } from '../util/color.ts';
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
  type CardTheme,
} from './card.ts';
import { boxFaces, cityLayout, depth, heightRuler, lotTargets, project, SLAB_DEPTH, windowOverlay, windowPatterns, type Face } from './city.ts';
import type { RenderContext } from './frame.ts';
import { el, points, text } from './svg.ts';
import type { HitTarget } from './types.ts';

/** Tower color for a share of the busiest day, in [0, 1]. */
export function towerColor(th: CardTheme, t: number): string {
  return mix(mix(th.deep, th.accent, 0.35), lighten(th.accent, 0.12), Math.pow(Math.min(1, Math.max(0, t)), 0.75));
}

/**
 * Modern city: the GitHub grid as an isometric district. A year keeps GitHub's weeks × weekdays
 * layout; a month stretches into one row of days. Each active day is a slim tower whose color and
 * height follow its count; the busiest one is pinned and labeled.
 */
export function renderModernCity(ctx: RenderContext): { svg: string; targets: HitTarget[] } {
  const { config, series, fontSize: fs, tokens } = ctx;
  const th = cardTheme(ctx);
  const L = cardLayout(ctx);
  const body = L.body;
  const night = tokens.mode === 'night';
  const showMoon = config.celestial && config.background !== 'transparent';
  const moonR = Math.max(9, Math.min(fs * 1.35, body.h * 0.11));

  // Fit the district between the labels, leaving room for the moon on the right.
  const area = {
    x: body.x,
    y: body.y + fs * 1.6,
    w: body.w - (showMoon ? moonR * 3.6 : 0),
    h: Math.max(40, body.h - fs * 1.6 - (config.showAxes ? fs * 1.3 : 0)),
  };
  const fitCtx: RenderContext = { ...ctx, plot: area };
  const { P, lots, rows, cols, calendar } = cityLayout(fitCtx, 1);

  const defs: string[] = [];
  const out: string[] = [];
  const bg = cardBackground(ctx, th);
  defs.push(...bg.defs);

  const moon = cardMoon(ctx, th, body.x + body.w - moonR * 1.7, body.y + body.h * 0.42, moonR, true);
  defs.push(...moon.defs);
  out.push(cardStars(ctx, th, { x: body.x, y: body.y, w: body.w, h: body.h * 0.7 }), moon.svg);

  // Slab under the whole grid, then one tile per lot.
  const m = 0.3;
  const slabFaces = boxFaces(P, -m, -m, cols + m, rows + m, -SLAB_DEPTH, 0);
  out.push(
    el(
      'g',
      { class: 'slab' },
      slabFaces.map((f) => el('polygon', { points: points(f.pts, 1), fill: !f.n ? th.slab : darken(th.slab, f.n[0] + f.n[1] > 0 ? 0.35 : 0.2) })),
    ),
  );
  const tile = (c: number, r: number, inset: number) =>
    points([project(P, c + inset, r + inset, 0), project(P, c + 1 - inset, r + inset, 0), project(P, c + 1 - inset, r + 1 - inset, 0), project(P, c + inset, r + 1 - inset, 0)], 1);
  out.push(el('g', { class: 'lots', fill: th.tile }, lots.map((lot) => el('polygon', { points: tile(lot.col, lot.row, 0.07) }))));

  // Windows: warm lit squares at night only, on taller towers.
  const winCtx: RenderContext = {
    ...fitCtx,
    config: { ...config, city: { ...config.city, windows: config.city.windows * 0.45 } },
    tokens: { ...tokens, windowsLit: [th.window, lighten(th.window, 0.3), '#fcd34d'] },
  };
  const win = night ? windowPatterns(winCtx, P, 0) : null;
  if (win) defs.push(...win.defs);

  const busiest = series.max > 0 ? lots.reduce((b, l) => (l.count > b.count ? l : b), lots[0]!) : null;
  const inset = 0.16 + (1 - config.city.density / 100) * 0.3;
  const minWindowH = Math.max(0.9, (lots.reduce((mx, l) => Math.max(mx, l.height), 0) || 1) * 0.3);
  const towers = lots
    .filter((lot) => lot.height > 0)
    .map((lot) => {
      const t = series.max > 0 ? lot.count / series.max : 0;
      const isPeak = lot === busiest;
      const color = isPeak ? mix('#ffffff', th.accent, 0.45) : towerColor(th, t);
      const faces: Face[] = boxFaces(P, lot.col + inset, lot.row + inset, lot.col + 1 - inset, lot.row + 1 - inset, 0, lot.height);
      const parts: string[] = [];
      for (const f of faces) {
        const fill = !f.n ? lighten(color, 0.28) : f.n[0] < 0 || f.n[1] < 0 ? color : darken(color, night ? 0.42 : 0.25);
        parts.push(el('polygon', { points: points(f.pts, 1), fill, 'fill-opacity': isPeak ? 0.82 : undefined }));
      }
      if (win && lot.height >= minWindowH && (lot.index * 7919) % 5 < 3) {
        const overlays = faces.filter((f) => f.n).map((f) => windowOverlay(f, win.id(f.axis, lot.index)));
        const flicker = config.animate && lot.index % 4 === 0 ? `cw-flk cw-d${lot.index % 3}` : undefined;
        parts.push(el('g', { class: flicker }, overlays));
      }
      return { depth: depth(P, lot.col + 0.5, lot.row + 0.5), svg: el('g', { class: 'b' }, parts) };
    })
    .sort((a, b) => a.depth - b.depth);
  out.push(el('g', { class: 'city' }, towers.map((b) => b.svg)));

  // Axis labels: months along the front edge, weekdays down the left end.
  if (config.showAxes) {
    const labels: string[] = [];
    const size = fs * 0.62;
    for (const tk of dateTicks(series.days.map((d) => d.date), config.range)) {
      const lot = lots[tk.index];
      if (!lot) continue;
      const [x, y] = project(P, lot.col + 0.5, rows + m + 0.2, -SLAB_DEPTH);
      labels.push(text(tk.label.toUpperCase(), { x, y: y + fs * 1.05, 'text-anchor': 'middle', 'font-size': size, 'letter-spacing': size * 0.12, fill: th.muted }));
    }
    if (calendar) {
      for (const [row, label] of [[1, 'MON'], [3, 'WED'], [5, 'FRI']] as const) {
        const [x, y] = project(P, -m - 0.5, row + 0.5, 0);
        labels.push(text(label, { x: x - fs * 0.4, y: y + fs * 0.3, 'text-anchor': 'end', 'font-size': size, 'letter-spacing': size * 0.12, fill: th.muted }));
      }
    }
    out.push(el('g', { class: 'axis' }, labels));
  }
  out.push(heightRuler(fitCtx, P, cols, rows, th.muted, rows === 1 ? 'left' : 'right'));

  // Pin on the tallest tower.
  if (busiest) {
    const [x, yTop] = project(P, busiest.col + 0.5, busiest.row + 0.5, busiest.height);
    const pinY = Math.max(body.y + fs * 0.5, yTop - fs * 1.8);
    const r = Math.max(2.2, fs * 0.2);
    out.push(
      el('g', { class: 'peak' }, [
        el('line', { x1: x, x2: x, y1: yTop, y2: pinY, stroke: th.text, 'stroke-opacity': 0.7, 'stroke-width': 1 }),
        config.animate ? el('circle', { cx: x, cy: pinY, r, fill: th.pin, class: 'cw-pulse' }) : '',
        el('circle', { cx: x, cy: pinY, r, fill: th.pin }),
        peakText(busiest.date, busiest.count, x - fs * 0.55, pinY + fs * 0.27, fs * 0.74, th.text, 'end'),
      ]),
    );
  }

  const caption = calendar ? 'Laid out like the GitHub grid — weeks run left→right, weekdays front→back' : 'One tower per day — oldest on the left, today on the right';
  const ramp = accentRamp(th, 5);
  const chrome = [
    cardHeader(ctx, th, 'city', `Last ${series.days.length} days · one tower per day`),
    cardFooter(ctx, th, caption, { from: 'empty lot', to: 'skyscraper', colors: [th.tile, ...[0.1, 0.35, 0.6, 0.8, 1].map((t) => towerColor({ ...th, deep: ramp[0]! }, t))] }),
    series.source === 'demo' ? cardDemoPill(ctx, th, body.x + body.w, body.y) : '',
    cardCredit(ctx, th),
  ];

  return {
    svg: cardAnimationStyle(ctx) + el('defs', {}, defs) + bg.svg + el('g', { class: 'city-modern' }, out) + chrome.join(''),
    targets: lotTargets(P, lots),
  };
}
