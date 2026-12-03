import type { RangeId } from '../contributions/types.ts';
import { isValidTimeZone } from '../theme/timezone.ts';
import { PALETTE_IDS, type PaletteId } from './palettes.ts';

export type VisualizationStyle = 'mountains' | 'city' | 'graph';
export type ThemeSetting = 'day' | 'night' | 'auto';
export type BackgroundStyle = 'sky' | 'solid' | 'transparent';
export type HeightScale = 'linear' | 'sqrt' | 'log';
export type BuildingShape = 'mixed' | 'blocks' | 'towers' | 'setbacks';
export type SkylineStyle = 'none' | 'silhouette' | 'layered';
/** modern = card with stats, legend and annotations (mountains + city); scenic = illustrated landscape. */
export type Look = 'modern' | 'scenic';
export type LightDirection = 'left' | 'right';
/** Seasonal weather: auto follows the month of the latest day in the data. */
export type SeasonSetting = 'off' | 'auto' | 'winter' | 'spring' | 'summer' | 'autumn';
export type Hemisphere = 'north' | 'south';

export interface MountainOptions {
  layers: number; // 1–5
  smoothness: number; // 0–100
  snowcaps: boolean;
  forest: number; // 0–100
  glow: number; // 0–100
}

export interface CityOptions {
  density: number; // 40–100, % of each lot covered by its building
  shape: BuildingShape;
  heightScale: number; // 50–200 %
  windows: number; // 0–100, % of windows lit at night
  skyline: SkylineStyle;
  streetDecor: boolean;
  parks: boolean;
  rotation: number; // -40–40 degrees
  tilt: number; // 20–60 degrees
}

export interface GraphOptions {
  curve: number; // 0–100, 0 = straight segments
  points: boolean; // a dot per day (shown when days are far enough apart)
  area: boolean; // gradient fill under the line
}

export interface WorldConfig {
  style: VisualizationStyle;
  /** Mountains and city only; the graph has a single design. */
  look: Look;
  /** Subtle looping motion (stars, windows, markers). Turned off for viewers who prefer reduced motion. */
  animate: boolean;
  /** Falling snow, spring petals, summer fireflies or autumn leaves over the scene (mountains + city). */
  season: SeasonSetting;
  /** Which months count as winter when `season` is auto. */
  hemisphere: Hemisphere;
  range: RangeId;
  theme: ThemeSetting;
  timeZone: string;
  dayStart: number; // 0–23
  nightStart: number; // 0–23
  palette: PaletteId;
  accent: string | null; // #rrggbb override
  background: BackgroundStyle;
  lighting: number; // 0–100
  lightDirection: LightDirection;
  width: number; // 400–1600
  height: number; // 200–900
  scale: HeightScale;
  showTitle: boolean;
  showAxes: boolean;
  showGrid: boolean;
  showDateMarkers: boolean;
  celestial: boolean; // sun / moon / stars
  clouds: boolean;
  mountains: MountainOptions;
  city: CityOptions;
  graph: GraphOptions;
}

export const DEFAULT_CONFIG: WorldConfig = Object.freeze({
  style: 'mountains',
  look: 'modern',
  animate: true,
  season: 'off',
  hemisphere: 'north',
  range: '1y',
  theme: 'night',
  timeZone: 'UTC',
  dayStart: 6,
  nightStart: 18,
  palette: 'aurora',
  accent: null,
  background: 'sky',
  lighting: 70,
  lightDirection: 'left',
  width: 960,
  height: 360,
  scale: 'sqrt',
  showTitle: true,
  showAxes: true,
  showGrid: false,
  showDateMarkers: true,
  celestial: true,
  clouds: true,
  mountains: Object.freeze({ layers: 3, smoothness: 55, snowcaps: true, forest: 45, glow: 50 }),
  city: Object.freeze({
    density: 78,
    shape: 'mixed',
    heightScale: 100,
    windows: 65,
    skyline: 'layered',
    streetDecor: true,
    parks: true,
    rotation: -22,
    tilt: 34,
  }),
  graph: Object.freeze({ curve: 60, points: true, area: true }),
}) as WorldConfig;

export const LIMITS = {
  width: [400, 1600],
  height: [200, 900],
  hour: [0, 23],
  lighting: [0, 100],
  layers: [1, 5],
  smoothness: [0, 100],
  forest: [0, 100],
  glow: [0, 100],
  density: [40, 100],
  heightScale: [50, 200],
  windows: [0, 100],
  rotation: [-40, 40],
  tilt: [20, 60],
  curve: [0, 100],
} as const satisfies Record<string, readonly [number, number]>;

export function cloneDefaults(): WorldConfig {
  return { ...DEFAULT_CONFIG, mountains: { ...DEFAULT_CONFIG.mountains }, city: { ...DEFAULT_CONFIG.city }, graph: { ...DEFAULT_CONFIG.graph } };
}

// ---------------------------------------------------------------------------
// Query-string (de)serialization. One flat key per setting; only non-defaults are written,
// so README URLs stay short. Parsing whitelists every value and clamps every number.
// ---------------------------------------------------------------------------

type Codec = {
  key: string;
  get: (c: WorldConfig) => string;
  set: (c: WorldConfig, raw: string) => void;
};

const bool = (v: boolean) => (v ? '1' : '0');
const parseBool = (raw: string): boolean | undefined =>
  raw === '1' || raw === 'true' ? true : raw === '0' || raw === 'false' ? false : undefined;

function clampInt(raw: string, [min, max]: readonly [number, number]): number | undefined {
  if (!/^-?\d{1,15}(\.\d+)?$/.test(raw.trim())) return undefined;
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
}

function oneOf<T extends string>(raw: string, options: readonly T[]): T | undefined {
  return (options as readonly string[]).includes(raw) ? (raw as T) : undefined;
}

export function normalizeHexColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(v)) return `#${v}`;
  if (/^[0-9a-f]{3}$/.test(v)) return `#${[...v].map((ch) => ch + ch).join('')}`;
  return null;
}

function enumCodec<T extends string>(
  key: string,
  options: readonly T[],
  get: (c: WorldConfig) => T,
  apply: (c: WorldConfig, v: T) => void,
): Codec {
  return {
    key,
    get,
    set: (c, raw) => {
      const v = oneOf(raw, options);
      if (v !== undefined) apply(c, v);
    },
  };
}

function intCodec(
  key: string,
  limits: readonly [number, number],
  get: (c: WorldConfig) => number,
  apply: (c: WorldConfig, v: number) => void,
): Codec {
  return {
    key,
    get: (c) => String(get(c)),
    set: (c, raw) => {
      const v = clampInt(raw, limits);
      if (v !== undefined) apply(c, v);
    },
  };
}

function boolCodec(key: string, get: (c: WorldConfig) => boolean, apply: (c: WorldConfig, v: boolean) => void): Codec {
  return {
    key,
    get: (c) => bool(get(c)),
    set: (c, raw) => {
      const v = parseBool(raw);
      if (v !== undefined) apply(c, v);
    },
  };
}

const CODECS: Codec[] = [
  enumCodec('style', ['mountains', 'city', 'graph'], (c) => c.style, (c, v) => (c.style = v)),
  enumCodec('range', ['30d', '1y'], (c) => c.range, (c, v) => (c.range = v)),
  enumCodec('theme', ['day', 'night', 'auto'], (c) => c.theme, (c, v) => (c.theme = v)),
  {
    key: 'tz',
    get: (c) => c.timeZone,
    set: (c, raw) => {
      if (raw.length <= 64 && isValidTimeZone(raw)) c.timeZone = raw;
    },
  },
  intCodec('day', LIMITS.hour, (c) => c.dayStart, (c, v) => (c.dayStart = v)),
  intCodec('night', LIMITS.hour, (c) => c.nightStart, (c, v) => (c.nightStart = v)),
  enumCodec('palette', PALETTE_IDS, (c) => c.palette, (c, v) => (c.palette = v)),
  {
    key: 'accent',
    get: (c) => (c.accent ? c.accent.slice(1) : ''),
    set: (c, raw) => {
      c.accent = normalizeHexColor(raw);
    },
  },
  enumCodec('bg', ['sky', 'solid', 'transparent'], (c) => c.background, (c, v) => (c.background = v)),
  intCodec('light', LIMITS.lighting, (c) => c.lighting, (c, v) => (c.lighting = v)),
  enumCodec('lightdir', ['left', 'right'], (c) => c.lightDirection, (c, v) => (c.lightDirection = v)),
  intCodec('w', LIMITS.width, (c) => c.width, (c, v) => (c.width = v)),
  intCodec('h', LIMITS.height, (c) => c.height, (c, v) => (c.height = v)),
  enumCodec('scale', ['linear', 'sqrt', 'log'], (c) => c.scale, (c, v) => (c.scale = v)),
  boolCodec('title', (c) => c.showTitle, (c, v) => (c.showTitle = v)),
  boolCodec('axes', (c) => c.showAxes, (c, v) => (c.showAxes = v)),
  boolCodec('grid', (c) => c.showGrid, (c, v) => (c.showGrid = v)),
  boolCodec('markers', (c) => c.showDateMarkers, (c, v) => (c.showDateMarkers = v)),
  boolCodec('celestial', (c) => c.celestial, (c, v) => (c.celestial = v)),
  boolCodec('clouds', (c) => c.clouds, (c, v) => (c.clouds = v)),
  intCodec('layers', LIMITS.layers, (c) => c.mountains.layers, (c, v) => (c.mountains.layers = v)),
  intCodec('smooth', LIMITS.smoothness, (c) => c.mountains.smoothness, (c, v) => (c.mountains.smoothness = v)),
  boolCodec('snow', (c) => c.mountains.snowcaps, (c, v) => (c.mountains.snowcaps = v)),
  intCodec('forest', LIMITS.forest, (c) => c.mountains.forest, (c, v) => (c.mountains.forest = v)),
  intCodec('glow', LIMITS.glow, (c) => c.mountains.glow, (c, v) => (c.mountains.glow = v)),
  {
    key: 'look',
    get: (c) => c.look,
    // "blueprint" was the name of the first modern city; old README URLs keep working.
    set: (c, raw) => {
      const v = raw === 'blueprint' ? 'modern' : oneOf(raw, ['modern', 'scenic'] as const);
      if (v) c.look = v;
    },
  },
  boolCodec('anim', (c) => c.animate, (c, v) => (c.animate = v)),
  enumCodec('season', ['off', 'auto', 'winter', 'spring', 'summer', 'autumn'], (c) => c.season, (c, v) => (c.season = v)),
  enumCodec('hemi', ['north', 'south'], (c) => c.hemisphere, (c, v) => (c.hemisphere = v)),
  intCodec('density', LIMITS.density, (c) => c.city.density, (c, v) => (c.city.density = v)),
  enumCodec('shape', ['mixed', 'blocks', 'towers', 'setbacks'], (c) => c.city.shape, (c, v) => (c.city.shape = v)),
  intCodec('bheight', LIMITS.heightScale, (c) => c.city.heightScale, (c, v) => (c.city.heightScale = v)),
  intCodec('windows', LIMITS.windows, (c) => c.city.windows, (c, v) => (c.city.windows = v)),
  enumCodec('skyline', ['none', 'silhouette', 'layered'], (c) => c.city.skyline, (c, v) => (c.city.skyline = v)),
  boolCodec('street', (c) => c.city.streetDecor, (c, v) => (c.city.streetDecor = v)),
  boolCodec('parks', (c) => c.city.parks, (c, v) => (c.city.parks = v)),
  intCodec('rot', LIMITS.rotation, (c) => c.city.rotation, (c, v) => (c.city.rotation = v)),
  intCodec('tilt', LIMITS.tilt, (c) => c.city.tilt, (c, v) => (c.city.tilt = v)),
  intCodec('curve', LIMITS.curve, (c) => c.graph.curve, (c, v) => (c.graph.curve = v)),
  boolCodec('points', (c) => c.graph.points, (c, v) => (c.graph.points = v)),
  boolCodec('area', (c) => c.graph.area, (c, v) => (c.graph.area = v)),
];

/** Keys owned by one visualization; omitted from URLs for the other style. */
const MOUNTAIN_KEYS = new Set(['layers', 'smooth', 'snow', 'forest', 'glow']);
const CITY_KEYS = new Set(['density', 'shape', 'bheight', 'windows', 'skyline', 'street', 'parks', 'rot', 'tilt']);
const GRAPH_KEYS = new Set(['curve', 'points', 'area']);
const STYLE_KEYS: Record<VisualizationStyle, Set<string>> = { mountains: MOUNTAIN_KEYS, city: CITY_KEYS, graph: GRAPH_KEYS };
/** Shared settings the graph ignores (it has no scenery, lighting or nonlinear scale). */
const GRAPH_IGNORES = new Set(['look', 'anim', 'season', 'hemi', 'scale', 'celestial', 'clouds', 'light', 'lightdir']);
const AUTO_KEYS = new Set(['tz', 'day', 'night']);

export const CONFIG_KEYS: readonly string[] = CODECS.map((c) => c.key);

/**
 * Serialize to URLSearchParams. By default only values that differ from the defaults and that
 * matter for the current style/theme are written, keeping README URLs short. `complete` writes
 * every setting (used for persistence, so switching styles never loses the other style's settings).
 */
export function configToParams(config: WorldConfig, options: { complete?: boolean } = {}): URLSearchParams {
  const params = new URLSearchParams();
  for (const codec of CODECS) {
    if (!options.complete) {
      const ownedByOtherStyle = Object.entries(STYLE_KEYS).some(([style, keys]) => style !== config.style && keys.has(codec.key));
      if (ownedByOtherStyle) continue;
      if (config.style === 'graph' && GRAPH_IGNORES.has(codec.key)) continue;
      if (config.theme !== 'auto' && AUTO_KEYS.has(codec.key)) continue;
      if (config.season !== 'auto' && codec.key === 'hemi') continue;
    }
    const value = codec.get(config);
    // `style` is always written so a URL is unambiguous even if defaults change.
    if (!options.complete && codec.key !== 'style' && value === codec.get(DEFAULT_CONFIG)) continue;
    params.set(codec.key, value);
  }
  return params;
}

/** Parse untrusted query parameters into a complete, valid config. Unknown keys are ignored. */
export function configFromParams(params: URLSearchParams | Record<string, string | undefined>): WorldConfig {
  const config = cloneDefaults();
  const lookup =
    params instanceof URLSearchParams ? (k: string) => params.get(k) : (k: string) => params[k] ?? null;
  for (const codec of CODECS) {
    const raw = lookup(codec.key);
    if (typeof raw === 'string' && raw.length <= 64) codec.set(config, raw);
  }
  return config;
}

/** Merge a partially-known object (e.g. from localStorage) by round-tripping through the validator. */
export function sanitizeConfig(candidate: unknown): WorldConfig {
  if (!candidate || typeof candidate !== 'object') return cloneDefaults();
  try {
    const merged = {
      ...cloneDefaults(),
      ...(candidate as Partial<WorldConfig>),
      mountains: { ...DEFAULT_CONFIG.mountains, ...((candidate as Partial<WorldConfig>).mountains ?? {}) },
      city: { ...DEFAULT_CONFIG.city, ...((candidate as Partial<WorldConfig>).city ?? {}) },
      graph: { ...DEFAULT_CONFIG.graph, ...((candidate as Partial<WorldConfig>).graph ?? {}) },
    } as WorldConfig;
    const params = new URLSearchParams();
    for (const codec of CODECS) {
      // One malformed field must not discard the rest, so each is read independently.
      try {
        const value = codec.get(merged);
        if (typeof value === 'string') params.set(codec.key, value);
      } catch {
        // keep the default for this field
      }
    }
    return configFromParams(params);
  } catch {
    return cloneDefaults();
  }
}
