import { describe, expect, it } from 'vitest';
import { cloneDefaults } from '../src/lib/config/schema.ts';
import { errorFromResponse, generatorReducer, initialState, loadPersisted, persistState, STORAGE_KEY, type GeneratorState } from '../src/lib/state/generator.ts';
import { seriesFrom } from './helpers.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

const withData = (): GeneratorState => generatorReducer(initialState(), { type: 'loadSuccess', series: seriesFrom([1, 2, 3]) });

describe('generator reducer', () => {
  it('switching visualization keeps the loaded data and other settings', () => {
    let s = withData();
    s = generatorReducer(s, { type: 'patch', patch: { palette: 'ember', theme: 'day' } });
    const series = s.series;
    s = generatorReducer(s, { type: 'patch', patch: { style: 'city' } });
    expect(s.series).toBe(series);
    expect(s.config).toMatchObject({ style: 'city', palette: 'ember', theme: 'day' });
    s = generatorReducer(s, { type: 'patch', patch: { style: 'mountains' } });
    expect(s.series).toBe(series);
  });

  it('keeps style-specific settings across switches', () => {
    let s = withData();
    s = generatorReducer(s, { type: 'patchCity', patch: { windows: 12 } });
    s = generatorReducer(s, { type: 'patch', patch: { style: 'mountains' } });
    s = generatorReducer(s, { type: 'patchMountains', patch: { layers: 5 } });
    s = generatorReducer(s, { type: 'patch', patch: { style: 'city' } });
    expect(s.config.city.windows).toBe(12);
    expect(s.config.mountains.layers).toBe(5);
  });

  it('switches day/night/auto', () => {
    let s = initialState();
    for (const theme of ['day', 'night', 'auto'] as const) {
      s = generatorReducer(s, { type: 'patch', patch: { theme } });
      expect(s.config.theme).toBe(theme);
    }
  });

  it('sanitizes out-of-range patches', () => {
    const s = generatorReducer(initialState(), { type: 'patch', patch: { width: 10, timeZone: 'Nope/Nope' } });
    expect(s.config.width).toBe(400);
    expect(s.config.timeZone).toBe('UTC');
  });

  it('reset restores defaults but keeps data and time zone', () => {
    let s = withData();
    s = generatorReducer(s, { type: 'patch', patch: { timeZone: 'Asia/Kathmandu', palette: 'neon', width: 1500 } });
    s = generatorReducer(s, { type: 'reset' });
    expect(s.config).toEqual({ ...cloneDefaults(), timeZone: 'Asia/Kathmandu' });
    expect(s.series).not.toBeNull();
  });

  it('applying a preset keeps the user time zone and hours', () => {
    let s = generatorReducer(initialState(), { type: 'patch', patch: { timeZone: 'Asia/Tokyo', dayStart: 5 } });
    s = generatorReducer(s, { type: 'applyPreset', params: 'style=city&palette=neon&tz=UTC&day=9' });
    expect(s.config).toMatchObject({ style: 'city', palette: 'neon', timeZone: 'Asia/Tokyo', dayStart: 5 });
  });

  it('keeps showing previous data when a fetch fails', () => {
    let s = withData();
    s = generatorReducer(s, { type: 'loadStart' });
    s = generatorReducer(s, { type: 'loadError', code: 'NOT_FOUND', message: 'nope' });
    expect(s.status).toBe('error');
    expect(s.series?.login).toBe('octocat');
  });

  it('clamps the preview hour', () => {
    expect(generatorReducer(initialState(), { type: 'setPreviewHour', hour: 30 }).previewHour).toBe(23.99);
    expect(generatorReducer(initialState(), { type: 'setPreviewHour', hour: null }).previewHour).toBeNull();
  });

  it('maps API error bodies, falling back for unexpected ones', () => {
    expect(errorFromResponse(404, { error: { code: 'NOT_FOUND', message: 'No user' } })).toEqual({ type: 'loadError', code: 'NOT_FOUND', message: 'No user' });
    expect(errorFromResponse(500, '<html>')).toMatchObject({ code: 'CLIENT' });
  });
});

describe('persistence', () => {
  it('round-trips username and every setting, including the inactive style', () => {
    const storage = memoryStorage();
    const config = cloneDefaults();
    config.style = 'mountains';
    config.city.windows = 7;
    config.theme = 'night';
    config.timeZone = 'Asia/Kathmandu';
    persistState(storage, { username: 'octocat', config });
    expect(loadPersisted(storage)).toEqual({ username: 'octocat', config });
  });

  it('never stores contribution data', () => {
    const storage = memoryStorage();
    persistState(storage, withData());
    expect(storage.data.get(STORAGE_KEY)).not.toContain('2026-12-03');
  });

  it('survives corrupt or hostile storage', () => {
    expect(loadPersisted(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toBeNull();
    expect(loadPersisted(memoryStorage())).toBeNull();
    const loaded = loadPersisted(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ username: 5, params: 'w=1e9&style=<x>' }) }));
    expect(loaded?.username).toBe('');
    expect(loaded?.config.width).toBe(cloneDefaults().width);
  });

  it('ignores storage write failures', () => {
    expect(() =>
      persistState({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } }, { username: '', config: cloneDefaults() }),
    ).not.toThrow();
  });
});
