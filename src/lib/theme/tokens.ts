import { PALETTES } from '../config/palettes.ts';
import type { WorldConfig } from '../config/schema.ts';
import { darken, lighten, mix } from '../util/color.ts';
import type { ThemeMode } from './mode.ts';

/** Concrete colors for one render: palette × mode × user overrides. */
export interface ThemeTokens {
  mode: ThemeMode;
  accent: string;
  accent2: string;
  skyTop: string;
  skyBottom: string;
  solid: string;
  text: string;
  textMuted: string;
  grid: string;
  sun: string;
  moon: string;
  star: string;
  cloud: string;
  landNear: string;
  landFar: string;
  ground: string;
  groundText: string;
  snow: string;
  tree: string;
  treeShade: string;
  buildings: string[];
  windowsLit: string[];
  road: string;
  lot: string;
  park: string;
  /** 0–1 light/shade contrast. */
  lighting: number;
}

export function resolveTokens(config: WorldConfig, mode: ThemeMode): ThemeTokens {
  const p = PALETTES[config.palette];
  const m = mode === 'day' ? p.day : p.night;
  const accent = config.accent ?? p.accent;
  const day = mode === 'day';
  const lighting = config.lighting / 100;
  return {
    mode,
    accent,
    accent2: p.accent2,
    skyTop: m.skyTop,
    skyBottom: m.skyBottom,
    solid: day ? lighten(m.skyBottom, 0.35) : darken(m.skyTop, 0.1),
    text: day ? '#0f1b33' : '#eef2ff',
    textMuted: day ? '#3a4a68' : '#9fb0d8',
    grid: day ? 'rgba(15,27,51,0.22)' : 'rgba(200,215,255,0.18)',
    sun: '#fff4c7',
    moon: '#eef3ff',
    star: '#ffffff',
    cloud: day ? '#ffffff' : '#9aa9cf',
    landNear: m.landNear,
    landFar: m.landFar,
    ground: day ? darken(m.landNear, 0.35) : darken(m.landNear, 0.45),
    groundText: day ? '#f4f7ff' : '#c9d4f2',
    snow: day ? '#fbfdff' : '#d7e3ff',
    tree: day ? mix('#1f6b45', m.landNear, 0.25) : mix('#08201d', m.landNear, 0.35),
    treeShade: day ? '#164d33' : '#051311',
    buildings: m.buildings,
    windowsLit: p.windows,
    road: day ? m.ground : m.ground,
    lot: day ? lighten(m.ground, 0.35) : lighten(m.ground, 0.08),
    park: day ? '#5fae5a' : '#173a2c',
    lighting,
  };
}
