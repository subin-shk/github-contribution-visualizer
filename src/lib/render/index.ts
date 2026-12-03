import { sliceRange } from '../contributions/normalize.ts';
import type { ContributionSeries } from '../contributions/types.ts';
import type { WorldConfig } from '../config/schema.ts';
import { resolveClock, type ClockState } from '../theme/mode.ts';
import { resolveTokens } from '../theme/tokens.ts';
import { renderCity } from './city.ts';
import { cardAnimationStyle, cardLayout } from './card.ts';
import { renderModernCity } from './city-modern.ts';
import { background, createContext, describe, titleBlock } from './frame.ts';
import { renderGraph } from './graph.ts';
import { renderMountains } from './mountains.ts';
import { renderModernMountains } from './mountains-modern.ts';
import { seasonLayer } from './season.ts';
import { attrs, el, esc, FONT_STACK, text } from './svg.ts';
import type { RenderResult } from './types.ts';

export interface RenderOptions {
  /** The full fetched series; it is sliced to `config.range` here. */
  series: ContributionSeries;
  config: WorldConfig;
  /** Moment used to resolve the automatic theme. */
  now?: Date;
  /** Preview a specific local hour (in config.timeZone) instead of `now`. */
  hourOverride?: number | null;
  idPrefix?: string;
}

/**
 * The single rendering pipeline. The browser preview, the downloadable SVG/PNG, the hosted
 * image endpoint and the CLI all call this, so they produce identical output for identical input.
 */
export function renderWorld(options: RenderOptions): RenderResult & { clock: ClockState } {
  const { config } = options;
  const series = sliceRange(options.series, config.range);
  const clock = resolveClock(config, options.now ?? new Date(), options.hourOverride);
  const tokens = resolveTokens(config, clock.mode);
  const ctx = createContext(series, config, tokens, clock, options.idPrefix ?? 'cw');

  // The modern look (mountains and city) is a self-contained card with its own header and stats.
  const modern = config.style !== 'graph' && config.look === 'modern';
  const scene =
    config.style === 'graph'
      ? renderGraph(ctx)
      : config.style === 'city'
        ? modern
          ? renderModernCity(ctx)
          : renderCity(ctx)
        : modern
          ? renderModernMountains(ctx)
          : renderMountains(ctx);
  const subtitle = SUBTITLES[config.style];
  const { title, desc } = describe(series, STYLE_NOUNS[config.style]);

  const ownChrome = modern;
  const body = [
    el('title', { id: ctx.id('title') }, esc(title)),
    el('desc', { id: ctx.id('desc') }, esc(desc)),
    // Modern renderers include their own animation styles; scenic ones share the same set.
    config.style !== 'graph' && !modern ? cardAnimationStyle(ctx) : '',
    ownChrome ? '' : background(ctx),
    scene.svg,
    // Seasonal weather sits over the scene but never over the header, stats or legend.
    config.style === 'graph' ? '' : seasonLayer(ctx, modern ? cardLayout(ctx).body : ctx.plot),
    ownChrome ? '' : titleBlock(ctx, subtitle),
  ].join('');

  return { svg: svgRoot(config.width, config.height, ctx.id('title'), ctx.id('desc'), body), targets: scene.targets, width: config.width, height: config.height, clock };
}

const SUBTITLES = {
  mountains: 'Each peak is one day · higher peaks = more contributions',
  city: 'Each building is one day · taller towers = more contributions',
  graph: 'Daily contributions',
} as const;

const STYLE_NOUNS = { mountains: 'mountain range', city: 'city', graph: 'line graph' } as const;

function svgRoot(width: number, height: number, titleId: string, descId: string, body: string): string {
  return `<svg${attrs({
    xmlns: 'http://www.w3.org/2000/svg',
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-labelledby': `${titleId} ${descId}`,
    'font-family': FONT_STACK,
  })}>${body}</svg>`;
}

/** A small self-explanatory card used when the hosted endpoint cannot render real data. */
export function renderMessage(heading: string, message: string, width = 720, height = 160): string {
  const lines = wrap(message, Math.floor((width - 48) / 7.4));
  const body = [
    el('title', { id: 'cw-msg-title' }, esc(heading)),
    el('desc', { id: 'cw-msg-desc' }, esc(message)),
    el('rect', { width, height, rx: 12, fill: '#0b1226', stroke: '#2dd4bf', 'stroke-opacity': 0.5 }),
    text(heading, { x: 24, y: 42, 'font-size': 18, 'font-weight': 700, fill: '#eef2ff' }),
    ...lines.slice(0, 4).map((line, i) => text(line, { x: 24, y: 72 + i * 20, 'font-size': 13, fill: '#9fb0d8' })),
  ].join('');
  return svgRoot(width, height, 'cw-msg-title', 'cw-msg-desc', body);
}

function wrap(value: string, max: number): string[] {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > max && line) {
      lines.push(line);
      line = w;
    } else {
      line = `${line} ${w}`.trim();
    }
  }
  if (line) lines.push(line);
  return lines;
}
