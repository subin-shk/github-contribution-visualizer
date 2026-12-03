import { describe, expect, it } from 'vitest';
import { configFromParams, configToParams, cloneDefaults } from '../src/lib/config/schema.ts';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { renderWorld } from '../src/lib/render/index.ts';
import { resolveSeason } from '../src/lib/render/season.ts';

const now = new Date('2026-12-03T12:00:00Z');
const series = createDemoSeries(now);
const render = (params: string) => renderWorld({ series, config: configFromParams(new URLSearchParams(params)), now }).svg;

describe('resolveSeason', () => {
  it('is off by default', () => {
    expect(resolveSeason(cloneDefaults(), '2026-12-03')).toBeNull();
  });

  it('follows the month of the latest day in the north', () => {
    const at = (date: string) => resolveSeason({ season: 'auto', hemisphere: 'north' }, date);
    expect(at('2026-12-03')).toBe('winter');
    expect(at('2026-02-28')).toBe('winter');
    expect(at('2026-04-10')).toBe('spring');
    expect(at('2026-07-01')).toBe('summer');
    expect(at('2026-10-31')).toBe('autumn');
  });

  it('flips for the southern hemisphere', () => {
    expect(resolveSeason({ season: 'auto', hemisphere: 'south' }, '2026-12-03')).toBe('summer');
    expect(resolveSeason({ season: 'auto', hemisphere: 'south' }, '2026-04-10')).toBe('autumn');
  });

  it('uses a fixed season as given', () => {
    expect(resolveSeason({ season: 'spring', hemisphere: 'south' }, '2026-12-03')).toBe('spring');
  });
});

describe('season config', () => {
  it('round-trips through the URL and drops hemi unless auto', () => {
    const config = configFromParams(new URLSearchParams('style=mountains&season=auto&hemi=south'));
    expect(config.season).toBe('auto');
    expect(config.hemisphere).toBe('south');
    expect(configToParams(config).get('hemi')).toBe('south');
    expect(configToParams({ ...config, season: 'winter' }).has('hemi')).toBe(false);
  });

  it('rejects unknown seasons and is ignored by the graph', () => {
    expect(configFromParams(new URLSearchParams('season=monsoon')).season).toBe('off');
    const graph = configFromParams(new URLSearchParams('style=graph&season=winter'));
    expect(configToParams(graph).has('season')).toBe(false);
  });
});

describe('seasonLayer', () => {
  it('adds nothing when off', () => {
    expect(render('style=mountains')).not.toContain('class="season');
  });

  it.each(['winter', 'spring', 'summer', 'autumn'])('draws %s over mountains and city', (season) => {
    for (const style of ['mountains', 'city']) {
      for (const look of ['modern', 'scenic']) {
        const svg = render(`style=${style}&look=${look}&season=${season}`);
        expect(svg).toContain(`class="season season-${season}"`);
        expect(svg).toContain('clip-path="url(#cw-season-clip)"');
        expect(svg).toContain('@keyframes cw-season-near');
        expect(svg).toContain('prefers-reduced-motion');
      }
    }
  });

  it('never draws on the graph', () => {
    expect(render('style=graph&season=winter')).not.toContain('season');
  });

  it('is still and style-free without animation', () => {
    const svg = render('style=mountains&season=winter&anim=0');
    expect(svg).toContain('season-winter');
    expect(svg).not.toContain('cw-season-near');
  });

  it('loops seamlessly: the travel distance equals the clip height', () => {
    const svg = render('style=mountains&season=winter');
    const clip = /<clipPath id="cw-season-clip"><rect[^>]*height="([\d.]+)"/.exec(svg);
    const travel = /@keyframes cw-season-near\{from\{transform:translateY\(0\)\}to\{transform:translateY\(([\d.-]+)px\)/.exec(svg);
    expect(clip && travel).toBeTruthy();
    expect(Math.abs(Number(travel![1]) - Number(clip![1]))).toBeLessThan(0.02);
  });

  it('auto shows snow in December demo data', () => {
    expect(render('style=mountains&season=auto')).toContain('season-winter');
  });
});
