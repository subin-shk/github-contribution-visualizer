import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContributionError } from '../src/lib/contributions/errors.ts';
import { fetchPublicSeries, seriesFromPublicApi } from '../src/lib/contributions/public-api.ts';
import { addDays } from '../src/lib/util/dates.ts';

/** A response like the service's: whole weeks (369 days here) ending on `end`. */
function body(end: string, n = 369, count = (i: number) => i % 5) {
  return {
    total: { lastYear: 0 },
    contributions: Array.from({ length: n }, (_, i) => ({ date: addDays(end, i - (n - 1)), count: count(i), level: 0 })),
  };
}

describe('public contributions API adapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the latest 365 days, ending on the last day returned', () => {
    const s = seriesFromPublicApi('octocat', body('2026-12-03'));
    expect(s.days).toHaveLength(365);
    expect(s.end).toBe('2026-12-03');
    expect(s.start).toBe('2025-12-04');
    expect(s.source).toBe('github');
    expect(s.login).toBe('octocat');
    expect(s.filledDays).toBe(0);
  });

  it('sanitizes counts and ignores malformed entries', () => {
    const b = body('2026-12-03', 3, () => 1);
    b.contributions.push({ date: 'nope', count: 9, level: 0 }, null as never, { date: '2026-12-02', count: -4, level: 0 });
    const s = seriesFromPublicApi('octocat', b);
    expect(s.days.at(-2)).toMatchObject({ date: '2026-12-02', count: 1 });
    expect(s.days.every((d) => Number.isInteger(d.count) && d.count >= 0)).toBe(true);
  });

  it('rejects responses without a contributions list', () => {
    expect(() => seriesFromPublicApi('octocat', { error: 'x' })).toThrow(ContributionError);
    expect(() => seriesFromPublicApi('octocat', { contributions: [] })).toThrow(ContributionError);
    expect(() => seriesFromPublicApi('octocat', null)).toThrow(ContributionError);
  });

  it.each([
    [404, 'NOT_FOUND'],
    [429, 'RATE_LIMITED'],
    [500, 'UPSTREAM_ERROR'],
  ])('maps HTTP %d to %s', async (status, code) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status })));
    await expect(fetchPublicSeries('octocat')).rejects.toMatchObject({ code });
  });

  it('reports network failures and encodes the username', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('offline');
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchPublicSeries('a-b')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe('https://github-contributions-api.jogruber.de/v4/a-b?y=last');
  });
});
