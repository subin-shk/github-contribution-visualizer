import { describe, expect, it, vi } from 'vitest';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { ContributionError } from '../src/lib/contributions/errors.ts';
import { fetchGitHubContributions, GITHUB_GRAPHQL_URL } from '../src/lib/contributions/github.ts';
import { normalizeSeries, sanitizeCount, sliceRange, yearWindow } from '../src/lib/contributions/normalize.ts';
import { normalizeUsername } from '../src/lib/contributions/username.ts';
import { seriesFrom } from './helpers.ts';

describe('normalizeSeries', () => {
  it('fills missing days with zero and flags them, keeping real zeros unflagged', () => {
    const s = normalizeSeries({
      login: 'a',
      name: null,
      source: 'github',
      start: '2026-01-01',
      end: '2026-01-05',
      days: [
        { date: '2026-01-01', count: 3 },
        { date: '2026-01-02', count: 0 },
        { date: '2026-01-05', count: 7 },
      ],
    });
    expect(s.days.map((d) => d.count)).toEqual([3, 0, 0, 0, 7]);
    expect(s.days.map((d) => Boolean(d.filled))).toEqual([false, false, true, true, false]);
    expect(s.filledDays).toBe(2);
    expect(s.total).toBe(10);
    expect(s.max).toBe(7);
  });

  it('drops out-of-window and malformed dates, sanitizes counts, keeps max of duplicates', () => {
    const s = normalizeSeries({
      login: 'a',
      name: null,
      source: 'github',
      start: '2026-01-01',
      end: '2026-01-02',
      days: [
        { date: '2025-12-31', count: 99 },
        { date: 'not-a-date', count: 5 },
        { date: '2026-01-01', count: -4 },
        { date: '2026-01-02', count: '6' },
        { date: '2026-01-02', count: 2 },
        { date: '2026-02-30', count: 1 },
      ],
    });
    expect(s.days).toEqual([
      { date: '2026-01-01', count: 0 },
      { date: '2026-01-02', count: 6 },
    ]);
  });

  it('rejects an inverted window', () => {
    expect(() => normalizeSeries({ login: 'a', name: null, source: 'github', start: '2026-02-01', end: '2026-01-01', days: [] })).toThrow(RangeError);
  });

  it('sanitizeCount floors and zeroes junk', () => {
    expect([sanitizeCount(2.9), sanitizeCount(-1), sanitizeCount(NaN), sanitizeCount('x'), sanitizeCount(Infinity)]).toEqual([2, 0, 0, 0, 0]);
  });
});

describe('ranges', () => {
  it('yearWindow covers exactly 365 days ending today (UTC)', () => {
    expect(yearWindow(new Date('2026-12-03T23:59:00Z'))).toEqual({ start: '2025-12-04', end: '2026-12-03' });
  });

  it('sliceRange keeps the most recent 30 days and recomputes totals', () => {
    const counts = Array.from({ length: 365 }, (_, i) => (i >= 335 ? 2 : 100));
    const s = sliceRange(seriesFrom(counts), '30d');
    expect(s.days).toHaveLength(30);
    expect(s.total).toBe(60);
    expect(s.max).toBe(2);
    expect(s.end).toBe('2026-12-03');
    expect(s.start).toBe('2026-11-04');
  });

  it('sliceRange returns 1y untouched', () => {
    const s = seriesFrom(new Array(365).fill(1));
    expect(sliceRange(s, '1y')).toBe(s);
  });
});

describe('demo data', () => {
  it('is deterministic, a full year, and always labeled as demo', () => {
    const now = new Date('2026-12-03T00:00:00Z');
    const a = createDemoSeries(now);
    const b = createDemoSeries(now);
    expect(a).toEqual(b);
    expect(a.source).toBe('demo');
    expect(a.days).toHaveLength(365);
    expect(a.days.some((d) => d.count === 0)).toBe(true);
  });
});

describe('normalizeUsername', () => {
  it.each([
    ['octocat', 'octocat'],
    ['  @Octo-Cat ', 'Octo-Cat'],
    ['a', 'a'],
    ['x'.repeat(39), 'x'.repeat(39)],
  ])('accepts %j', (raw, expected) => expect(normalizeUsername(raw)).toBe(expected));

  it.each(['', '-octo', 'octo-', 'oc to', 'x'.repeat(40), '<script>', 'a/b', '../etc', 'émile', null, 42])('rejects %j', (raw) => {
    expect(normalizeUsername(raw)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// GitHub provider with a mocked fetch
// ---------------------------------------------------------------------------

const NOW = new Date('2026-12-03T12:00:00Z');

function okBody(days: Array<{ date: string; contributionCount: number }>, login = 'octocat') {
  return {
    data: {
      user: {
        login,
        name: 'The Octocat',
        contributionsCollection: { contributionCalendar: { totalContributions: 0, weeks: [{ contributionDays: days }] } },
      },
    },
  };
}

function mockFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  return vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers }));
}

describe('fetchGitHubContributions', () => {
  it('queries GraphQL with a bearer token and normalizes the calendar', async () => {
    const fetchImpl = mockFetch(200, okBody([{ date: '2026-12-02', contributionCount: 4 }, { date: '2026-12-03', contributionCount: 0 }]));
    const s = await fetchGitHubContributions('octocat', { token: 'secret-token', now: NOW, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(GITHUB_GRAPHQL_URL);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    const body = JSON.parse(init.body as string);
    expect(body.variables).toMatchObject({ login: 'octocat', from: '2025-12-04T00:00:00Z' });
    expect(s.source).toBe('github');
    expect(s.days).toHaveLength(365);
    expect(s.days.at(-2)).toEqual({ date: '2026-12-02', count: 4 });
    expect(s.days.at(-1)).toEqual({ date: '2026-12-03', count: 0 });
    expect(JSON.stringify(s)).not.toContain('secret-token');
  });

  it('refuses invalid usernames without calling GitHub', async () => {
    const fetchImpl = mockFetch(200, {});
    await expect(fetchGitHubContributions('bad name!', { token: 't', fetchImpl })).rejects.toMatchObject({ code: 'INVALID_USERNAME', status: 400 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports a missing token as NOT_CONFIGURED without calling GitHub', async () => {
    const fetchImpl = mockFetch(200, {});
    await expect(fetchGitHubContributions('octocat', { token: undefined, fetchImpl })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown user (GraphQL NOT_FOUND)', mockFetch(200, { data: { user: null }, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve' }] }), 'NOT_FOUND'],
    ['unknown user (null user)', mockFetch(200, { data: { user: null } }), 'NOT_FOUND'],
    ['bad token', mockFetch(401, { message: 'Bad credentials' }), 'AUTH_FAILED'],
    ['rate limit 403', mockFetch(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(NOW.getTime() / 1000 + 120) }), 'RATE_LIMITED'],
    ['secondary rate limit 429', mockFetch(429, {}, { 'retry-after': '30' }), 'RATE_LIMITED'],
    ['GraphQL RATE_LIMITED', mockFetch(200, { errors: [{ type: 'RATE_LIMITED' }] }), 'RATE_LIMITED'],
    ['forbidden (no rate headers)', mockFetch(403, {}), 'AUTH_FAILED'],
    ['server error', mockFetch(502, 'Bad gateway'), 'UPSTREAM_ERROR'],
    ['invalid JSON', mockFetch(200, '<html>'), 'UPSTREAM_ERROR'],
    ['missing calendar', mockFetch(200, { data: { user: { login: 'x', name: null } } }), 'UPSTREAM_ERROR'],
  ])('maps %s to %s', async (_label, fetchImpl, code) => {
    const err = await fetchGitHubContributions('octocat', { token: 't', now: NOW, fetchImpl }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ContributionError);
    expect((err as ContributionError).code).toBe(code);
  });

  it('exposes retry-after for rate limits', async () => {
    const err = (await fetchGitHubContributions('octocat', { token: 't', now: NOW, fetchImpl: mockFetch(429, {}, { 'retry-after': '30' }) }).catch((e: unknown) => e)) as ContributionError;
    expect(err.retryAfter).toBe(30);
    expect(err.status).toBe(429);
  });

  it('maps network failures to NETWORK_ERROR', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(fetchGitHubContributions('octocat', { token: 't', fetchImpl })).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('never leaks the token in error messages', async () => {
    const err = (await fetchGitHubContributions('octocat', { token: 'ghp_SECRET', now: NOW, fetchImpl: mockFetch(401, {}) }).catch((e: unknown) => e)) as ContributionError;
    expect(JSON.stringify(err.toJSON())).not.toContain('ghp_SECRET');
    expect(err.message).not.toContain('ghp_SECRET');
  });
});
