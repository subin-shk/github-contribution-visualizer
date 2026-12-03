import type { WorldConfig } from '../config/schema.ts';
import { createRng, range } from '../util/random.ts';
import type { Rect, RenderContext } from './frame.ts';
import { el } from './svg.ts';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

const NORTH: Season[] = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const OPPOSITE: Record<Season, Season> = { winter: 'summer', spring: 'autumn', summer: 'winter', autumn: 'spring' };

/**
 * The season to draw, or null for none. `auto` follows the month of the latest day in the data
 * (not the clock), so a render is reproducible and the scene changes as the data moves on.
 */
export function resolveSeason(config: Pick<WorldConfig, 'season' | 'hemisphere'>, lastDate: string): Season | null {
  if (config.season === 'off') return null;
  if (config.season !== 'auto') return config.season;
  const month = Number(lastDate.slice(5, 7));
  if (!(month >= 1 && month <= 12)) return null;
  const north = NORTH[month - 1]!;
  return config.hemisphere === 'south' ? OPPOSITE[north] : north;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  color: string;
  opacity: number;
}

interface Kind {
  /** Particles per 10 000 px² for the near and far layers. */
  density: [number, number];
  size: [number, number];
  colors: (night: boolean) => string[];
  opacity: [number, number];
  /** Seconds for the near layer to cross the region; the far layer is slower. */
  seconds: number;
  /** Fall (1) or rise (-1). */
  direction: 1 | -1;
  /** Horizontal sway in px and rotation in degrees. */
  sway: number;
  spin: number;
  shape: (p: Particle) => string;
}

const leafPath = (s: number) => `M0 ${-s}C${s * 0.85} ${-s * 0.45} ${s * 0.85} ${s * 0.45} 0 ${s}C${-s * 0.85} ${s * 0.45} ${-s * 0.85} ${-s * 0.45} 0 ${-s}Z`;

const KINDS: Record<Season, Kind> = {
  winter: {
    density: [3, 3.4],
    size: [1.3, 3],
    colors: (night) => (night ? ['#ffffff', '#e0f2fe'] : ['#93c5fd', '#bfdbfe']),
    opacity: [0.55, 0.95],
    seconds: 11,
    direction: 1,
    sway: 7,
    spin: 0,
    shape: (p) => el('circle', { r: p.size, fill: p.color, opacity: p.opacity }),
  },
  spring: {
    density: [0.8, 1.0],
    size: [2.8, 4.4],
    colors: () => ['#f9a8d4', '#fbcfe8', '#f472b6', '#fda4af'],
    opacity: [0.7, 0.95],
    seconds: 13,
    direction: 1,
    sway: 14,
    spin: 70,
    shape: (p) => el('ellipse', { rx: p.size, ry: p.size * 0.55, fill: p.color, opacity: p.opacity }),
  },
  summer: {
    density: [0.55, 0.65],
    size: [1.1, 2],
    colors: (night) => (night ? ['#fde68a', '#d9f99d', '#fef08a'] : ['#f59e0b', '#fbbf24']),
    opacity: [0.6, 1],
    seconds: 22,
    direction: -1,
    sway: 16,
    spin: 0,
    shape: (p) =>
      el('g', {}, [el('circle', { r: p.size * 3.2, fill: p.color, opacity: p.opacity * 0.16 }), el('circle', { r: p.size, fill: p.color, opacity: p.opacity })]),
  },
  autumn: {
    density: [0.6, 0.75],
    size: [4, 6.2],
    colors: () => ['#f59e0b', '#ea580c', '#dc2626', '#d97706', '#b45309'],
    opacity: [0.8, 1],
    seconds: 12,
    direction: 1,
    sway: 18,
    spin: 160,
    shape: (p) => el('path', { d: leafPath(p.size), fill: p.color, opacity: p.opacity }),
  },
};

/**
 * Seasonal weather over the scene: snow, spring petals, summer fireflies (motes by day) or
 * autumn leaves. Each layer is drawn twice, one region-height apart, and the pair slides by
 * exactly that height, so the loop is seamless. Without animation the particles stay put.
 */
export function seasonLayer(ctx: RenderContext, region: Rect): string {
  const { config, series } = ctx;
  const season = resolveSeason(config, series.end);
  if (!season || region.w <= 0 || region.h <= 0) return '';
  const kind = KINDS[season];
  const night = ctx.tokens.mode === 'night';
  const colors = kind.colors(night);
  const rng = createRng(`${ctx.seed}:season:${season}`);
  const area = (region.w * region.h) / 10000;
  const animate = config.animate;
  const clip = ctx.id('season-clip');
  const name = ctx.id('season');
  const H = Math.round(region.h * 100) / 100;

  const css: string[] = [];
  const layers: string[] = [];
  // Far layer first (smaller, dimmer, slower), then near.
  const depths = [
    { key: 'far', n: Math.round(area * kind.density[1]), scale: 0.6, dim: 0.6, seconds: kind.seconds * 1.7 },
    { key: 'near', n: Math.round(area * kind.density[0]), scale: 1, dim: 1, seconds: kind.seconds },
  ];
  if (animate) {
    for (let v = 0; v < 4; v++) {
      const dur = 2.6 + v * 0.9;
      css.push(
        `.${name}-s${v}{animation:${name}-s${v} ${dur}s ease-in-out ${-v * 0.7}s infinite alternate;transform-box:fill-box;transform-origin:center}`,
        `@keyframes ${name}-s${v}{from{transform:translateX(${-kind.sway / 2}px) rotate(${-kind.spin / 2}deg)}to{transform:translateX(${kind.sway / 2}px) rotate(${kind.spin / 2}deg)}}`,
      );
    }
  }
  for (const d of depths) {
    const particles: Particle[] = Array.from({ length: d.n }, () => ({
      x: region.x + rng() * region.w,
      y: region.y + rng() * region.h,
      size: range(rng, kind.size[0], kind.size[1]) * d.scale,
      color: colors[Math.floor(rng() * colors.length)]!,
      opacity: range(rng, kind.opacity[0], kind.opacity[1]) * d.dim,
    }));
    const variant = particles.map(() => Math.floor(rng() * 4));
    const draw = (offset: number) =>
      particles.map((p, i) => {
        const shape = kind.shape(p);
        const inner = animate ? el('g', { class: `${name}-s${variant[i]}` }, shape) : shape;
        return el('g', { transform: `translate(${round(p.x)} ${round(p.y + offset)})` }, inner);
      });
    if (animate) {
      const cls = `${name}-${d.key}`;
      css.push(
        `.${cls}{animation:${cls} ${d.seconds}s linear infinite}`,
        `@keyframes ${cls}{from{transform:translateY(0)}to{transform:translateY(${kind.direction * H}px)}}`,
      );
      // The second copy sits one height behind the direction of travel and slides into view.
      layers.push(el('g', { class: cls }, [...draw(0), ...draw(-kind.direction * H)]));
    } else {
      layers.push(el('g', {}, draw(0)));
    }
  }
  if (animate) {
    const classes = [...depths.map((d) => `.${name}-${d.key}`), ...[0, 1, 2, 3].map((v) => `.${name}-s${v}`)].join(',');
    css.push(`@media (prefers-reduced-motion:reduce){${classes}{animation:none}}`);
  }

  return [
    css.length ? el('style', {}, css.join('')) : '',
    el('defs', {}, el('clipPath', { id: clip }, el('rect', { x: region.x, y: region.y, width: region.w, height: region.h }))),
    el('g', { class: `season season-${season}`, 'clip-path': `url(#${clip})`, 'pointer-events': 'none', 'aria-hidden': 'true' }, layers),
  ].join('');
}

const round = (v: number) => Math.round(v * 10) / 10;
