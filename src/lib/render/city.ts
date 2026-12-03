import type { BuildingShape } from '../config/schema.ts';
import type { ThemeTokens } from '../theme/tokens.ts';
import { darken, lighten, mix } from '../util/color.ts';
import { createRng, hashString, range, type Rng } from '../util/random.ts';
import { weekday } from '../util/dates.ts';
import { dateTicks } from './axis.ts';
import { celestial, clouds, type RenderContext } from './frame.ts';
import { buildingHeight, intensity, movingAverage, niceTicks } from './scale.ts';
import { el, num, points, text } from './svg.ts';
import type { HitTarget, V2 } from './types.ts';

// ---------------------------------------------------------------------------
// Projection: plan coordinates (x = week/column, z = weekday/row) plus height h,
// rotated by `rotation` around the vertical axis and viewed from `tilt` degrees above.
// ---------------------------------------------------------------------------

export interface Projection {
  S: number;
  ox: number;
  oy: number;
  cosT: number;
  sinT: number;
  sinP: number;
  cosP: number;
}

function makeProjection(rotationDeg: number, tiltDeg: number): Projection {
  const t = (rotationDeg * Math.PI) / 180;
  const p = (tiltDeg * Math.PI) / 180;
  return { S: 1, ox: 0, oy: 0, cosT: Math.cos(t), sinT: Math.sin(t), sinP: Math.sin(p), cosP: Math.cos(p) };
}

export function project(P: Projection, x: number, z: number, h: number): V2 {
  return [
    P.ox + (x * P.cosT - z * P.sinT) * P.S,
    P.oy + ((x * P.sinT + z * P.cosT) * P.sinP - h * P.cosP) * P.S,
  ];
}

/** Distance toward the viewer; larger = nearer. Used for painter's ordering. */
export const depth = (P: Projection, x: number, z: number) => x * P.sinT + z * P.cosT;

/** A vertical face whose outward plan normal is (nx, nz) faces the viewer. */
const faceVisible = (P: Projection, nx: number, nz: number) => nx * P.sinT + nz * P.cosT > 1e-6;

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export interface Lot {
  index: number;
  date: string;
  count: number;
  col: number;
  row: number;
  /** Building height in lot units; 0 = empty lot / park. */
  height: number;
}

export const CITY_MARGIN = 0.35;
export const SLAB_DEPTH = 0.28;

/** Max building height in lot units at 100 % height scale. */
export function maxBuildingUnits(days: number, heightScale: number): number {
  return (days > 60 ? 6.5 : 3.4) * (heightScale / 100);
}

export function placeLots(ctx: RenderContext, rows: number, calendar: boolean): Lot[] {
  const { series, config } = ctx;
  const maxUnits = maxBuildingUnits(series.days.length, config.city.heightScale);
  const offset = calendar && series.days[0] ? weekday(series.days[0].date) : 0;
  return series.days.map((d, i) => {
    const slot = i + offset;
    return {
      index: i,
      date: d.date,
      count: d.count,
      col: Math.floor(slot / rows),
      row: slot % rows,
      height: buildingHeight(d.count, series.max, config.scale, maxUnits),
    };
  });
}

export interface Fit {
  P: Projection;
  lots: Lot[];
  cols: number;
  rows: number;
  calendar: boolean;
}

/** Scale and center the projected city inside the plot. */
export function fitInto(ctx: RenderContext, lots: Lot[], rows: number, calendar: boolean): Fit {
  const { config, plot, fontSize } = ctx;
  const P = makeProjection(config.city.rotation, config.city.tilt);
  const cols = lots.reduce((m, l) => Math.max(m, l.col + 1), 1);
  const m = CITY_MARGIN;
  const pts: V2[] = [];
  for (const [x, z] of [[-m, -m], [cols + m, -m], [cols + m, rows + m], [-m, rows + m]] as const) {
    pts.push(project(P, x, z, 0), project(P, x, z, -SLAB_DEPTH));
  }
  for (const l of lots) {
    const top = l.height + (l.height > 0 ? 0.5 : 0.4);
    pts.push(project(P, l.col, l.row, top), project(P, l.col + 1, l.row, top), project(P, l.col, l.row + 1, top), project(P, l.col + 1, l.row + 1, top));
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const leftReserve = config.showAxes && calendar ? fontSize * 2.4 : 0;
  const bottomReserve = config.showAxes ? fontSize * 0.4 : 0;
  const availW = plot.w - leftReserve;
  const availH = plot.h - bottomReserve;
  const S = Math.max(0.5, Math.min(availW / (maxX - minX || 1), availH / (maxY - minY || 1)));
  P.S = S;
  P.ox = plot.x + leftReserve + (availW - (maxX - minX) * S) / 2 - minX * S;
  P.oy = plot.y + (availH - (maxY - minY) * S) / 2 - minY * S;
  return { P, lots, cols, rows, calendar };
}

/**
 * A year uses GitHub's own calendar arrangement (weeks × weekdays). Short ranges pick the row
 * count that gives the largest buildings for the canvas.
 */
export function cityLayout(ctx: RenderContext, maxRows = 7): Fit {
  const n = ctx.series.days.length;
  if (n > 60) return fitInto(ctx, placeLots(ctx, 7, true), 7, true);
  let best: Fit | null = null;
  for (let rows = 1; rows <= Math.min(maxRows, Math.max(1, n)); rows++) {
    const fit = fitInto(ctx, placeLots(ctx, rows, false), rows, false);
    if (!best || fit.P.S > best.P.S * 1.02) best = fit;
  }
  return best!;
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

export interface Face {
  pts: V2[];
  /** Plan normal for side faces; null for the roof/top. */
  n: readonly [number, number] | null;
  axis: 'x' | 'z';
  /** Screen position of the face's lower-left corner (pattern origin). */
  origin: V2;
}

/** Visible faces of an axis-aligned box, back-to-front, top last. */
export function boxFaces(P: Projection, x0: number, z0: number, x1: number, z1: number, h0: number, h1: number): Face[] {
  const pr = (x: number, z: number, h: number) => project(P, x, z, h);
  const sides: Array<{ a: [number, number]; b: [number, number]; n: [number, number]; axis: 'x' | 'z' }> = [
    { a: [x0, z0], b: [x1, z0], n: [0, -1], axis: 'x' },
    { a: [x1, z0], b: [x1, z1], n: [1, 0], axis: 'z' },
    { a: [x0, z1], b: [x1, z1], n: [0, 1], axis: 'x' },
    { a: [x0, z0], b: [x0, z1], n: [-1, 0], axis: 'z' },
  ];
  const faces: Face[] = [];
  for (const s of sides) {
    if (!faceVisible(P, s.n[0], s.n[1])) continue;
    faces.push({
      pts: [pr(s.a[0], s.a[1], h0), pr(s.b[0], s.b[1], h0), pr(s.b[0], s.b[1], h1), pr(s.a[0], s.a[1], h1)],
      n: s.n,
      axis: s.axis,
      origin: pr(s.a[0], s.a[1], h0),
    });
  }
  faces.push({ pts: [pr(x0, z0, h1), pr(x1, z0, h1), pr(x1, z1, h1), pr(x0, z1, h1)], n: null, axis: 'x', origin: pr(x0, z0, h1) });
  return faces;
}

function lightVector(dir: 'left' | 'right'): readonly [number, number] {
  const v: [number, number] = dir === 'left' ? [-1, 0.55] : [1, 0.55];
  const len = Math.hypot(v[0], v[1]);
  return [v[0] / len, v[1] / len];
}

function shadeFace(color: string, n: readonly [number, number] | null, tokens: ThemeTokens, light: readonly [number, number]): string {
  const k = tokens.lighting;
  if (!n) return lighten(color, 0.06 + 0.12 * k);
  const b = n[0] * light[0] + n[1] * light[1];
  return b >= 0 ? lighten(color, 0.1 * b * k) : darken(color, 0.06 + 0.42 * -b * k);
}

const polygon = (pts: readonly V2[], fill: string, extra: Record<string, string | number> = {}) =>
  el('polygon', { points: points(pts, 1), fill, ...extra });

// ---------------------------------------------------------------------------
// Windows as face-aligned patterns: one pattern per face axis and lighting variant,
// anchored to each face via a translate so floors start at the building base.
// ---------------------------------------------------------------------------

const FLOOR = 0.26;
const WIN_COLS = 4;
const TILE_FLOORS = 5;
const VARIANTS = 3;

/** `unlitOpacity` 0 leaves dark panes out entirely (the blueprint look shows the wall color instead). */
export function windowPatterns(ctx: RenderContext, P: Projection, unlitOpacity = 0.45): { defs: string[]; id: (axis: 'x' | 'z', variant: number) => string } {
  const { tokens, config } = ctx;
  const night = tokens.mode === 'night';
  const rng = createRng(`${ctx.seed}:windows`);
  const defs: string[] = [];
  const lit = config.city.windows / 100;
  const axisVec: Record<'x' | 'z', V2> = {
    x: [P.cosT * P.S, P.sinT * P.sinP * P.S],
    z: [-P.sinT * P.S, P.cosT * P.sinP * P.S],
  };
  const tileH = FLOOR * TILE_FLOORS;
  const glass = mix(tokens.skyBottom, '#1b2a44', 0.45);
  const variants = night ? VARIANTS : 1;
  for (const axis of ['x', 'z'] as const) {
    const [ax, ay] = axisVec[axis];
    for (let v = 0; v < variants; v++) {
      const rects: string[] = [];
      for (let c = 0; c < WIN_COLS; c++) {
        for (let f = 0; f < TILE_FLOORS; f++) {
          const isLit = night && rng() < lit;
          if (night && !isLit && unlitOpacity <= 0) continue;
          const fill = night ? (isLit ? tokens.windowsLit[Math.floor(rng() * tokens.windowsLit.length)] ?? '#fde68a' : '#05070f') : glass;
          rects.push(
            el('rect', {
              x: c / WIN_COLS + 0.06,
              y: f * FLOOR + 0.07,
              width: 1 / WIN_COLS - 0.12,
              height: FLOOR * 0.48,
              fill,
              'fill-opacity': night ? (isLit ? 0.95 : unlitOpacity) : 0.55,
            }),
          );
        }
      }
      defs.push(
        el(
          'pattern',
          {
            id: ctx.id(`win-${axis}-${v}`),
            patternUnits: 'userSpaceOnUse',
            width: 1,
            height: tileH,
            patternTransform: `matrix(${num(ax)} ${num(ay)} 0 ${num(-P.cosP * P.S)} 0 0)`,
          },
          rects,
        ),
      );
    }
  }
  return { defs, id: (axis, variant) => ctx.id(`win-${axis}-${variant % variants}`) };
}

export function windowOverlay(face: Face, patternId: string): string {
  const [ox, oy] = face.origin;
  const rel = face.pts.map(([x, y]) => [x - ox, y - oy] as V2);
  return el('polygon', { points: points(rel, 1), transform: `translate(${num(ox, 1)} ${num(oy, 1)})`, fill: `url(#${patternId})`, stroke: 'none' });
}

// ---------------------------------------------------------------------------
// Scene objects
// ---------------------------------------------------------------------------

interface SceneObject {
  depth: number;
  svg: string;
}

function pickShape(shape: BuildingShape, t: number, rng: Rng): 'house' | 'block' | 'setback' | 'tower' {
  if (shape === 'blocks') return 'block';
  if (shape === 'towers') return t < 0.15 ? 'block' : 'tower';
  if (shape === 'setbacks') return t < 0.2 ? 'block' : 'setback';
  if (t < 0.22) return rng() < 0.65 ? 'house' : 'block';
  if (t < 0.55) return rng() < 0.7 ? 'block' : 'setback';
  return rng() < 0.55 ? 'tower' : 'setback';
}

interface BuildCtx {
  ctx: RenderContext;
  P: Projection;
  light: readonly [number, number];
  win: ReturnType<typeof windowPatterns>;
}

function drawBox(b: BuildCtx, color: string, x0: number, z0: number, x1: number, z1: number, h0: number, h1: number, variant: number): string[] {
  const out: string[] = [];
  for (const face of boxFaces(b.P, x0, z0, x1, z1, h0, h1)) {
    out.push(polygon(face.pts, shadeFace(color, face.n, b.ctx.tokens, b.light)));
    if (face.n && h1 - h0 >= FLOOR * 0.9) {
      const overlay = windowOverlay(face, b.win.id(face.axis, variant));
      // A few buildings' windows flicker at night.
      const flicker = b.ctx.config.animate && b.ctx.tokens.mode === 'night' && variant % 4 === 1;
      out.push(flicker ? el('g', { class: `cw-flk cw-d${variant % 3}` }, overlay) : overlay);
    }
  }
  return out;
}

function drawPyramid(b: BuildCtx, color: string, x0: number, z0: number, x1: number, z1: number, h: number, rise: number): string[] {
  const { P } = b;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const apex = project(P, cx, cz, h + rise);
  const tris = [
    { a: [x0, z0], b: [x1, z0], n: [0, -1] },
    { a: [x1, z0], b: [x1, z1], n: [1, 0] },
    { a: [x1, z1], b: [x0, z1], n: [0, 1] },
    { a: [x0, z1], b: [x0, z0], n: [-1, 0] },
  ] as const;
  const back: string[] = [];
  const front: string[] = [];
  for (const t of tris) {
    const pts = [project(P, t.a[0], t.a[1], h), project(P, t.b[0], t.b[1], h), apex];
    const svg = polygon(pts, shadeFace(color, t.n, b.ctx.tokens, b.light));
    (faceVisible(P, t.n[0], t.n[1]) ? front : back).push(svg);
  }
  return [...back, ...front];
}

function building(b: BuildCtx, lot: Lot, maxUnits: number): string {
  const { ctx, P } = b;
  const { tokens, config, series } = ctx;
  const rng = createRng(hashString(`${ctx.seed}:${lot.date}`));
  const t = intensity(lot.count, series.max, config.scale);
  const shape = pickShape(config.city.shape, t, rng);
  const palette = tokens.buildings;
  let color = palette[Math.floor(rng() * palette.length)] ?? '#888888';
  if (tokens.mode === 'night' && t > 0.6) color = mix(color, tokens.accent, 0.18);
  const variant = Math.floor(rng() * VARIANTS);

  const inset = 0.06 + (1 - config.city.density / 100) / 2;
  let x0 = lot.col + inset;
  let x1 = lot.col + 1 - inset;
  let z0 = lot.row + inset;
  let z1 = lot.row + 1 - inset;
  if (shape === 'tower') {
    const extra = Math.min(0.12, (x1 - x0) * 0.18);
    x0 += extra;
    x1 -= extra;
    z0 += extra;
    z1 -= extra;
  }
  const h = lot.height;
  const out: string[] = [];

  if (shape === 'house') {
    const wall = Math.max(0.2, h * 0.7);
    out.push(...drawBox(b, color, x0, z0, x1, z1, 0, wall, variant));
    const roof = tokens.mode === 'day' ? mix('#b4553f', tokens.accent, 0.15) : mix('#3a2340', tokens.accent, 0.12);
    out.push(...drawPyramid(b, roof, x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02, wall, Math.max(0.15, h * 0.3)));
  } else if (shape === 'setback') {
    const tiers = h > maxUnits * 0.35 ? 3 : 2;
    let h0 = 0;
    for (let i = 0; i < tiers; i++) {
      const h1 = h * [0.55, 0.82, 1][tiers === 3 ? i : i + 1]!;
      const s = i * Math.min(0.1, (x1 - x0) * 0.16);
      out.push(...drawBox(b, i === 0 ? color : lighten(color, 0.04 * i), x0 + s, z0 + s, x1 - s, z1 - s, h0, h1, variant));
      h0 = h1;
    }
  } else {
    out.push(...drawBox(b, color, x0, z0, x1, z1, 0, h, variant));
    if (shape === 'block' && h > 0.5 && rng() < 0.7) {
      // Rooftop unit (water tank / AC housing).
      const u = (x1 - x0) * 0.28;
      const ux = x0 + range(rng, 0.1, 0.55) * (x1 - x0);
      const uz = z0 + range(rng, 0.1, 0.55) * (z1 - z0);
      out.push(...drawBox(b, darken(color, 0.12), ux, uz, ux + u, uz + u, h, h + 0.14, 0));
    }
  }

  // Antenna + beacon on the tallest towers.
  if ((shape === 'tower' || shape === 'setback') && t > 0.7) {
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const [ax, ay] = project(P, cx, cz, h);
    const [bx, by] = project(P, cx, cz, h + 0.45);
    out.push(el('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: tokens.mode === 'day' ? '#4b5563' : '#94a3b8', 'stroke-width': 1 }));
    if (tokens.mode === 'night') out.push(el('circle', { cx: bx, cy: by, r: Math.max(2, P.S * 0.12), fill: `url(#${ctx.id('beacon')})` }));
    out.push(el('circle', { cx: bx, cy: by, r: 1.3, fill: tokens.mode === 'night' ? '#ff6b6b' : '#ef4444' }));
  }
  return el('g', { class: 'b' }, out);
}

function parkTrees(b: BuildCtx, lot: Lot): SceneObject[] {
  const { ctx, P } = b;
  const rng = createRng(hashString(`${ctx.seed}:park:${lot.date}`));
  const night = ctx.tokens.mode === 'night';
  const n = 1 + Math.floor(rng() * 3);
  const objs: SceneObject[] = [];
  for (let i = 0; i < n; i++) {
    const x = lot.col + range(rng, 0.25, 0.75);
    const z = lot.row + range(rng, 0.25, 0.75);
    const [gx, gy] = project(P, x, z, 0);
    const [cx, cy] = project(P, x, z, 0.32);
    const r = P.S * range(rng, 0.13, 0.19);
    const leaf = night ? '#16402f' : rng() < 0.5 ? '#3d8b4f' : '#2f7a45';
    objs.push({
      depth: depth(P, x, z),
      svg: el('g', {}, [
        el('line', { x1: gx, y1: gy, x2: cx, y2: cy, stroke: night ? '#2b1f1a' : '#6b4b35', 'stroke-width': Math.max(1, P.S * 0.05) }),
        el('circle', { cx, cy, r, fill: leaf }),
        el('circle', { cx: cx - r * 0.3, cy: cy - r * 0.3, r: r * 0.45, fill: lighten(leaf, night ? 0.08 : 0.18) }),
      ]),
    });
  }
  return objs;
}

function streetLamp(b: BuildCtx, x: number, z: number): SceneObject {
  const { ctx, P } = b;
  const night = ctx.tokens.mode === 'night';
  const [gx, gy] = project(P, x, z, 0);
  const [tx, ty] = project(P, x, z, 0.42);
  const parts = [el('line', { x1: gx, y1: gy, x2: tx, y2: ty, stroke: night ? '#64748b' : '#475569', 'stroke-width': Math.max(0.8, P.S * 0.035) })];
  if (night) parts.push(el('circle', { cx: tx, cy: ty, r: Math.max(5, P.S * 0.45), fill: `url(#${ctx.id('lamp')})` }));
  parts.push(el('circle', { cx: tx, cy: ty, r: Math.max(1, P.S * 0.06), fill: night ? '#fff1c1' : '#e2e8f0' }));
  return { depth: depth(P, x, z) + 0.001, svg: el('g', {}, parts) };
}

// ---------------------------------------------------------------------------
// Background skyline
// ---------------------------------------------------------------------------

/** Tallest skyline silhouette as a fraction of the plot height. */
const SKYLINE_MAX = 0.2;

function skyline(ctx: RenderContext, horizonY: number): string {
  const { config, tokens, width, plot, series } = ctx;
  if (config.city.skyline === 'none' || config.background === 'transparent') return '';
  const night = tokens.mode === 'night';
  const values = movingAverage(
    series.days.map((d) => intensity(d.count, series.max, config.scale)),
    Math.max(1, Math.round(series.days.length * 0.03)),
  );
  const layerCount = config.city.skyline === 'layered' ? 2 : 1;
  const out: string[] = [];
  for (let layer = layerCount - 1; layer >= 0; layer--) {
    const rng = createRng(`${ctx.seed}:skyline:${layer}`);
    const fill = night
      ? mix(tokens.skyBottom, layer ? tokens.landFar : tokens.landNear, layer ? 0.45 : 0.75)
      : mix(tokens.skyBottom, tokens.landFar, layer ? 0.35 : 0.6);
    const rects: string[] = [];
    const lights: string[] = [];
    let x = -rng() * 20;
    while (x < width) {
      const w = range(rng, 10, 30) * (layer ? 1.3 : 1);
      const v = values[Math.min(values.length - 1, Math.max(0, Math.floor((x / width) * values.length)))] ?? 0;
      const hgt = plot.h * SKYLINE_MAX * (layer ? 1 : 0.6) * Math.min(1, 0.3 + v * 0.6 + rng() * 0.25);
      rects.push(el('rect', { x, y: horizonY - hgt, width: w + 0.5, height: hgt }));
      if (night && layer === 0) {
        for (let i = 0; i < 3; i++) {
          if (rng() < 0.55) lights.push(el('rect', { x: x + range(rng, 2, w - 3), y: horizonY - hgt + range(rng, 3, hgt), width: 1.4, height: 1.4 }));
        }
      }
      x += w + (rng() < 0.2 ? range(rng, 2, 8) : 0);
    }
    out.push(el('g', { fill }, rects));
    if (lights.length) out.push(el('g', { fill: tokens.windowsLit[0] ?? '#fde68a', opacity: 0.7 }, lights));
  }
  // Distant land fading into haze below the skyline, so it never ends in a hard edge.
  const fadeId = ctx.id('skyline-fade');
  const land = night ? mix(tokens.skyBottom, tokens.landNear, 0.75) : mix(tokens.skyBottom, tokens.landFar, 0.6);
  out.push(
    el('defs', {}, el('linearGradient', { id: fadeId, x1: 0, y1: 0, x2: 0, y2: 1 }, [
      el('stop', { offset: 0, 'stop-color': land, 'stop-opacity': 1 }),
      el('stop', { offset: 1, 'stop-color': land, 'stop-opacity': 0 }),
    ])),
    el('rect', { x: 0, y: horizonY - 0.5, width, height: plot.h * 0.3, fill: `url(#${fadeId})` }),
  );
  return el('g', { class: 'skyline', opacity: night ? 0.95 : 0.8 }, out);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export function renderCity(ctx: RenderContext): { svg: string; targets: HitTarget[] } {
  const { config, tokens, fontSize } = ctx;
  const fit = cityLayout(ctx);
  const { P, lots, cols, rows } = fit;
  const night = tokens.mode === 'night';
  const light = lightVector(config.lightDirection);
  const win = windowPatterns(ctx, P);
  const b: BuildCtx = { ctx, P, light, win };
  const maxUnits = maxBuildingUnits(ctx.series.days.length, config.city.heightScale);
  const defs: string[] = [...win.defs];
  defs.push(
    el('radialGradient', { id: ctx.id('lamp') }, [
      el('stop', { offset: 0, 'stop-color': '#ffd98a', 'stop-opacity': 0.55 }),
      el('stop', { offset: 1, 'stop-color': '#ffd98a', 'stop-opacity': 0 }),
    ]),
    el('radialGradient', { id: ctx.id('beacon') }, [
      el('stop', { offset: 0, 'stop-color': '#ff6b6b', 'stop-opacity': 0.7 }),
      el('stop', { offset: 1, 'stop-color': '#ff6b6b', 'stop-opacity': 0 }),
    ]),
  );

  const m = CITY_MARGIN;
  const groundCorners = [project(P, -m, -m, 0), project(P, cols + m, -m, 0), project(P, cols + m, rows + m, 0), project(P, -m, rows + m, 0)];
  // The skyline sits on a fixed horizon behind the floating diorama, below the sun/moon band.
  const farY = Math.min(...groundCorners.map((p) => p[1]));
  const horizonY = Math.max(farY + P.S * 0.6, ctx.plot.y + ctx.plot.h * 0.5);

  const skyTop = Math.max(ctx.plot.y, horizonY - ctx.plot.h * SKYLINE_MAX);
  const out: string[] = [
    celestial(ctx, config.city.skyline === 'none' ? undefined : { top: ctx.plot.y, bottom: Math.max(ctx.plot.y + 40, skyTop) }),
    clouds(ctx),
    skyline(ctx, horizonY),
  ];

  // Ground slab: a floating diorama base.
  const road = tokens.road;
  for (const face of boxFaces(P, -m, -m, cols + m, rows + m, -SLAB_DEPTH, 0)) {
    out.push(polygon(face.pts, face.n ? shadeFace(darken(road, 0.15), face.n, tokens, light) : road));
  }

  // Lot plates (sidewalks / parks).
  const plates: string[] = [];
  for (const lot of lots) {
    const pts = [project(P, lot.col + 0.04, lot.row + 0.04, 0), project(P, lot.col + 0.96, lot.row + 0.04, 0), project(P, lot.col + 0.96, lot.row + 0.96, 0), project(P, lot.col + 0.04, lot.row + 0.96, 0)];
    const isPark = lot.height === 0 && config.city.parks;
    plates.push(polygon(pts, isPark ? tokens.park : tokens.lot, config.showGrid ? { stroke: tokens.grid, 'stroke-width': 0.6 } : {}));
  }
  out.push(el('g', { class: 'lots' }, plates));

  // Date markers: accent strips on the slab's front edge.
  const ticks = dateTicks(ctx.series.days.map((d) => d.date), config.range);
  const frontZ = rows + m;

  // Painter's order: far to near.
  const objects: SceneObject[] = [];
  for (const lot of lots) {
    if (lot.height > 0) {
      objects.push({ depth: depth(P, lot.col + 0.5, lot.row + 0.5), svg: building(b, lot, maxUnits) });
    } else if (config.city.parks) {
      objects.push(...parkTrees(b, lot));
    }
  }
  if (config.city.streetDecor) {
    const rng = createRng(`${ctx.seed}:lamps`);
    for (let c = 0; c <= cols; c++) {
      for (let r = 0; r <= rows; r++) {
        if ((c + r) % 3 === 0 && rng() < 0.6) objects.push(streetLamp(b, c - 0.02, r - 0.02));
      }
    }
    // A row of street trees along the front avenue.
    for (let c = 0; c < cols; c += 2) {
      const x = c + 0.5;
      const z = rows + m * 0.55;
      const [gx, gy] = project(P, x, z, 0);
      const [cx, cy] = project(P, x, z, 0.26);
      const r = P.S * 0.13;
      objects.push({
        depth: depth(P, x, z),
        svg: el('g', {}, [
          el('line', { x1: gx, y1: gy, x2: cx, y2: cy, stroke: night ? '#2b1f1a' : '#6b4b35', 'stroke-width': Math.max(0.8, P.S * 0.04) }),
          el('circle', { cx, cy, r, fill: night ? '#12352a' : '#3f8f52' }),
        ]),
      });
    }
  }
  objects.sort((a, c) => a.depth - c.depth);
  // Shared hairline edges for every building face, set once on the group to keep files small.
  out.push(
    el(
      'g',
      { class: 'city', stroke: night ? '#000000' : '#1e293b', 'stroke-opacity': night ? 0.35 : 0.22, 'stroke-width': 0.5, 'stroke-linejoin': 'round' },
      objects.map((o) => o.svg),
    ),
  );

  // Axis labels along the front edge and weekday labels on the left (calendar layout).
  if (config.showDateMarkers || config.showAxes) {
    const marks: string[] = [];
    for (const t of ticks) {
      const lot = lots[t.index];
      if (!lot) continue;
      const [x, y] = project(P, lot.col + 0.5, frontZ, -SLAB_DEPTH);
      if (config.showDateMarkers) {
        const [tx, ty] = project(P, lot.col + 0.5, frontZ, 0);
        marks.push(el('line', { x1: tx, y1: ty, x2: x, y2: y, stroke: tokens.accent, 'stroke-width': 2, 'stroke-linecap': 'round' }));
      }
      if (config.showAxes) {
        marks.push(text(t.label, { x, y: y + fontSize * 1.05, 'text-anchor': 'middle', 'font-size': fontSize * 0.72, fill: tokens.textMuted }));
      }
    }
    if (config.showAxes && fit.calendar) {
      for (const [row, label] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']] as const) {
        const [x, y] = project(P, -m, row + 0.5, 0);
        marks.push(text(label, { x: x - fontSize * 0.4, y: y + fontSize * 0.3, 'text-anchor': 'end', 'font-size': fontSize * 0.7, fill: tokens.textMuted }));
      }
    }
    out.push(el('g', { class: 'axis' }, marks));
  }
  out.push(heightRuler(ctx, P, cols, rows, tokens.textMuted, rows === 1 ? 'left' : 'right'));

  const targets = lotTargets(P, lots);

  return { svg: el('defs', {}, defs) + el('g', { class: 'city-scene' }, out), targets };
}

/**
 * A vertical scale standing beside the district (past its right end, or before its left end for
 * a single row, where that corner is free), drawn in the same
 * projection as the towers, so a tower's height reads against it like a ruler. Labels are
 * contribution counts; the busiest day is always marked.
 */
export function heightRuler(ctx: RenderContext, P: Projection, cols: number, rows: number, color: string, side: 'left' | 'right' = 'right'): string {
  const { series, config, fontSize: fs, width } = ctx;
  if (!config.showAxes || !(series.max > 0)) return '';
  const maxUnits = maxBuildingUnits(series.days.length, config.city.heightScale);
  const [bx, by] = side === 'right' ? project(P, cols + CITY_MARGIN + 0.75, rows + CITY_MARGIN, 0) : project(P, -CITY_MARGIN - 0.75, rows + CITY_MARGIN, 0);
  const unit = project(P, 0, 0, 0)[1] - project(P, 0, 0, 1)[1];
  const yAt = (count: number) => by - buildingHeight(count, series.max, config.scale, maxUnits) * unit;
  const ticks = [series.max];
  for (const c of niceTicks(series.max, 4).reverse()) {
    if (c < series.max && yAt(c) - yAt(ticks.at(-1)!) >= fs * 1.1 && by - yAt(c) >= fs * 0.9) ticks.push(c);
  }
  const size = fs * 0.66;
  const right = side === 'right' ? bx + fs * 2.6 < width - 4 : bx - fs * 2.6 < 4;
  const lx = right ? bx + fs * 0.5 : bx - fs * 0.5;
  return el('g', { class: 'ruler', 'aria-hidden': 'true' }, [
    el('line', { x1: bx, x2: bx, y1: by, y2: yAt(series.max), stroke: color, 'stroke-opacity': 0.55, 'stroke-width': 1 }),
    el('line', { x1: bx - 3, x2: bx + 3, y1: by, y2: by, stroke: color, 'stroke-opacity': 0.55 }),
    ...ticks.flatMap((c) => [
      el('line', { x1: bx - 3, x2: bx + 3, y1: yAt(c), y2: yAt(c), stroke: color, 'stroke-opacity': 0.8 }),
      text(String(c), { x: lx, y: yAt(c) + size * 0.35, 'font-size': size, fill: color, 'text-anchor': right ? 'start' : 'end' }),
    ]),
  ]);
}

/** Hover regions for the interactive preview: each lot's screen hull, nearest first. */
export function lotTargets(P: Projection, lots: Lot[]): HitTarget[] {
  return lots
    .map((lot) => {
      const top = Math.max(lot.height, 0.05);
      const hull = [
        project(P, lot.col, lot.row, 0),
        project(P, lot.col + 1, lot.row, 0),
        project(P, lot.col + 1, lot.row + 1, 0),
        project(P, lot.col, lot.row + 1, 0),
        project(P, lot.col, lot.row, top),
        project(P, lot.col + 1, lot.row, top),
        project(P, lot.col + 1, lot.row + 1, top),
        project(P, lot.col, lot.row + 1, top),
      ];
      return { index: lot.index, date: lot.date, count: lot.count, polygon: convexHull(hull), depth: depth(P, lot.col + 0.5, lot.row + 0.5) };
    })
    .sort((a, c) => c.depth - a.depth)
    .map((t) => ({ index: t.index, date: t.date, count: t.count, polygon: t.polygon }));
}

function convexHull(pts: V2[]): V2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: V2, a: V2, b: V2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: V2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: V2[] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
