import { describe, expect, it } from 'vitest';
import { cloneDefaults, CONFIG_KEYS, configFromParams, configToParams, DEFAULT_CONFIG, normalizeHexColor, sanitizeConfig } from '../src/lib/config/schema.ts';

describe('config serialization', () => {
  it('writes only style for the defaults', () => {
    expect(configToParams(cloneDefaults()).toString()).toBe('style=mountains');
  });

  it('round-trips a fully customized config', () => {
    const c = cloneDefaults();
    Object.assign(c, { style: 'city', range: '30d', theme: 'auto', timeZone: 'Asia/Kathmandu', dayStart: 7, nightStart: 19, palette: 'neon', accent: '#ff00aa', background: 'solid', width: 1200, height: 420, showGrid: true });
    c.city = { ...c.city, shape: 'towers', windows: 90, rotation: 15, tilt: 50, parks: false };
    expect(configFromParams(configToParams(c))).toEqual(c);
  });

  it('omits settings of the other style and auto-only keys from URLs', () => {
    const c = cloneDefaults();
    c.city.windows = 10;
    c.timeZone = 'Asia/Tokyo';
    const p = configToParams(c);
    expect(p.has('windows')).toBe(false);
    expect(p.has('tz')).toBe(false);
  });

  it('complete mode includes every key (for persistence)', () => {
    expect([...configToParams(cloneDefaults(), { complete: true }).keys()].sort()).toEqual([...CONFIG_KEYS].sort());
  });

  it('clamps numbers and ignores invalid values', () => {
    const c = configFromParams(
      new URLSearchParams({ w: '99999', h: '-5', layers: '9', day: '30', light: 'abc', style: '<script>', theme: 'dusk', tz: 'Not/AZone', accent: 'red', snow: 'maybe', rot: '-90' }),
    );
    expect(c.width).toBe(1600);
    expect(c.height).toBe(200);
    expect(c.mountains.layers).toBe(5);
    expect(c.dayStart).toBe(23);
    expect(c.lighting).toBe(DEFAULT_CONFIG.lighting);
    expect(c.style).toBe('mountains');
    expect(c.theme).toBe(DEFAULT_CONFIG.theme);
    expect(c.timeZone).toBe('UTC');
    expect(c.accent).toBeNull();
    expect(c.mountains.snowcaps).toBe(true);
    expect(c.city.rotation).toBe(-40);
  });

  it('ignores oversized values and unknown keys', () => {
    const c = configFromParams(new URLSearchParams({ palette: 'a'.repeat(5000), evil: '1' }));
    expect(c).toEqual(cloneDefaults());
  });

  it('accepts a plain record too', () => {
    expect(configFromParams({ style: 'city' }).style).toBe('city');
  });

  it('normalizes hex colors', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('22d3ee')).toBe('#22d3ee');
    expect(normalizeHexColor('url(#x)')).toBeNull();
    expect(normalizeHexColor('#12345')).toBeNull();
  });

  it('sanitizeConfig repairs garbage', () => {
    expect(sanitizeConfig(null)).toEqual(cloneDefaults());
    const c = sanitizeConfig({ width: 1e9, style: 'nope', city: { tilt: 5 }, accent: 12 });
    expect(c.width).toBe(1600);
    expect(c.style).toBe('mountains');
    expect(c.city.tilt).toBe(20);
  });
});
